import "server-only";

import Openrouteservice from "openrouteservice-js";
import type { Coordinates } from "@/shared/_types/delivery-zone.types";
import { toLngLat } from "@/shared/_utils/coordinates.utils";
import { DeliveryPricingError } from "@/shared/_utils/service-error.utils";
import {
  coordinatesSchema,
  routeErrorSchema,
  routeResponseSchema,
} from "../_schemas/routing.schema";

// The SDK's own default is the old host, which no longer answers.
// It adds /v2/directions/driving-car/json to this
const host = "https://api.heigit.org/openrouteservice";
const requestTimeout = 6_000;
// For reading why a request was refused
const errorBodyTimeout = 2_000;
// The same trip is priced again when the order is placed. Only this server instance remembers it
const cacheLifetime = 60 * 60 * 1000;
const maxCachedDistances = 500;

const cache = new Map<string, { distance: Promise<number>; expiresAt: number }>();

async function readProviderError(response: Response) {
  try {
    // The SDK's timeout is over by now, this one cancels a body that never ends
    const body = response.body?.pipeThrough(new TransformStream<Uint8Array, Uint8Array>(), {
      signal: AbortSignal.timeout(errorBodyTimeout),
    });
    return routeErrorSchema.safeParse(await new Response(body).json()).data?.error;
  } catch {
    return undefined;
  }
}

// The SDK's errors carry the provider's response, so only a code of our own leaves this file
async function toPricingError(error: unknown) {
  // The SDK's timeout aborted the request
  if (error instanceof Error && error.name === "AbortError") {
    return new DeliveryPricingError("ROUTING_TIMEOUT");
  }
  // An answer that isn't JSON
  if (error instanceof SyntaxError) return new DeliveryPricingError("ROUTING_INVALID_RESPONSE");

  const response = error instanceof Error && "response" in error ? error.response : undefined;
  // No answer at all
  if (!(response instanceof Response)) return new DeliveryPricingError("ROUTING_UNAVAILABLE");

  const problem = await readProviderError(response);
  // 2009: no route between the two. 2010: no road near one of them
  if (typeof problem === "object" && (problem.code === 2009 || problem.code === 2010)) {
    return new DeliveryPricingError("NO_ROUTE");
  }

  const { status } = response;
  // A used up daily quota is a 403, like a bad key
  const isOutOfQuota =
    status === 403 && typeof problem === "string" && /quota exceeded/i.test(problem);
  if (status === 429 || isOutOfQuota) return new DeliveryPricingError("ROUTING_RATE_LIMITED");
  if (status === 401 || status === 403) return new DeliveryPricingError("ROUTING_ACCESS_DENIED");
  if (status >= 500) return new DeliveryPricingError("ROUTING_UNAVAILABLE");
  return new DeliveryPricingError("ROUTING_REQUEST_REJECTED");
}

// One try only. A retry would cost quota and make the customer wait twice
async function requestDistance(apiKey: string, origin: Coordinates, destination: Coordinates) {
  let answer: unknown;
  try {
    // A new client each time, it keeps the request it is working on
    const directions = new Openrouteservice.Directions({
      api_key: apiKey,
      host,
      timeout: requestTimeout,
    });
    answer = await directions.calculate({
      profile: "driving-car",
      format: "json",
      coordinates: [toLngLat(origin), toLngLat(destination)],
      units: "m",
      // Only the distance is needed
      geometry: false,
      instructions: false,
    });
  } catch (error) {
    throw await toPricingError(error);
  }

  const result = routeResponseSchema.safeParse(answer);
  if (!result.success) throw new DeliveryPricingError("ROUTING_INVALID_RESPONSE");
  const [route] = result.data.routes;
  if (!route) throw new DeliveryPricingError("NO_ROUTE");
  return route.summary.distance;
}

// Road distance in meters, from the restaurant to the customer.
// onNewRequest runs only before a request that uses quota, and can refuse it by throwing
export async function getDrivingDistance(
  origin: Coordinates,
  destination: Coordinates,
  onNewRequest?: () => void,
): Promise<number> {
  if (!coordinatesSchema.safeParse(origin).success) {
    throw new DeliveryPricingError("INVALID_RESTAURANT_LOCATION");
  }
  if (!coordinatesSchema.safeParse(destination).success) {
    throw new DeliveryPricingError("INVALID_CUSTOMER_LOCATION");
  }
  if (origin.latitude === destination.latitude && origin.longitude === destination.longitude) {
    return 0;
  }

  // Read here, so a missing key only breaks pricing and not the import
  const apiKey = process.env.OPENROUTESERVICE_API_KEY?.trim();
  if (!apiKey) throw new DeliveryPricingError("ROUTING_NOT_CONFIGURED");

  // Both ends, so moving the restaurant can't give back an old distance
  const key = [...toLngLat(origin), ...toLngLat(destination)].join();
  const saved = cache.get(key);
  // Also a request that is still running, so two callers share it
  if (saved && saved.expiresAt > Date.now()) return saved.distance;

  onNewRequest?.();
  const distance = requestDistance(apiKey, origin, destination);
  // Delete first, so the oldest entry stays at the front
  cache.delete(key);
  cache.set(key, { distance, expiresAt: Date.now() + cacheLifetime });
  if (cache.size > maxCachedDistances) {
    const [oldest] = cache.keys();
    cache.delete(oldest);
  }
  // A failure is not remembered
  distance.catch(() => {
    if (cache.get(key)?.distance === distance) cache.delete(key);
  });
  return distance;
}

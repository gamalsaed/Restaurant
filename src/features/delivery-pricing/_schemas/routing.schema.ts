import { z } from "zod";

export const coordinatesSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});

// Only what we read. A route without a distance is refused, never read as zero
export const routeResponseSchema = z.object({
  routes: z.array(z.object({ summary: z.object({ distance: z.number().nonnegative() }) })),
});

// The router answers { error: { code } }, the gateway in front of it { error: "text" }
export const routeErrorSchema = z.object({
  error: z.union([z.string(), z.object({ code: z.number() })]),
});

import type { DeliveryProblem } from "../_types/delivery-zone.types";

export type ServiceErrorCode = "not-found" | "conflict" | DeliveryProblem;

// An expected failure in a service. The API turns it into a status, the web into a translated message.
// Clients can see the message, so keep private details out of it
export class ServiceError extends Error {
  constructor(
    public readonly code: ServiceErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "ServiceError";
  }
}

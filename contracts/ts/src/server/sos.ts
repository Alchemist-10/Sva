import { z } from "zod";
import { AnyUuid, Instant, NonNegInt, ServerLocale } from "./common";

export const SosLocation = z.strictObject({
  lat: z.number().finite().min(-90).max(90),
  lng: z.number().finite().min(-180).max(180),
});

// location is present only when the user allowed it in that moment.
export const SosRequest = z.strictObject({
  clientEventId: AnyUuid,
  triggeredAt: Instant,
  location: SosLocation.nullable(),
  locale: ServerLocale,
});

export const SosStatus = z.enum(["pending", "sent", "cancelled"]);

export const SosResponse = z.strictObject({
  sosId: AnyUuid,
  status: SosStatus,
  sendAfter: Instant,
  recipientCount: NonNegInt,
});

export const SosCancelResponse = z
  .strictObject({ sosId: AnyUuid, status: SosStatus, cancelled: z.boolean() })
  .refine((r) => r.cancelled === (r.status === "cancelled"), "cancelled must match status");

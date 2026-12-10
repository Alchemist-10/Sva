import { z } from "zod";
import { AnyUuid, IndianMobile, Instant, NonNegInt, cpText } from "./common";
import { BloodComponentSchema, BloodGroupSchema, KeralaDistrictSchema } from "./donors";

export const BloodRequestStatus = z.enum(["open", "fulfilled", "closed", "expired"]);

const Units = z.number().int().min(1).max(6);

export const CreateBloodRequest = z
  .strictObject({
    bloodGroup: BloodGroupSchema,
    component: BloodComponentSchema,
    units: Units,
    hospital: cpText(2, 120),
    district: KeralaDistrictSchema,
    neededBy: Instant,
    neverPayAcknowledged: z.boolean(),
  })
  .refine((r) => r.neverPayAcknowledged === true, "the never-pay-for-blood notice must be acknowledged");

const MatchStatus = z.enum(["notified", "accepted", "declined", "expired"]);

// contact is revealed only after the donor accepts.
export const BloodRequestSummary = z
  .strictObject({
    id: AnyUuid,
    bloodGroup: BloodGroupSchema,
    component: BloodComponentSchema,
    units: Units,
    hospital: cpText(2, 120),
    district: KeralaDistrictSchema,
    neededBy: Instant,
    status: BloodRequestStatus,
    expiresAt: Instant,
    createdAt: Instant,
    notifiedCount: NonNegInt,
    myRole: z.enum(["requester", "donor"]),
    myResponse: MatchStatus.nullable(),
    contact: z.strictObject({ name: cpText(1, 80), phone: IndianMobile }).nullable(),
  })
  .refine((r) => r.contact === null || r.myRole === "requester" || r.myResponse === "accepted", "contact only after accept")
  .refine((r) => (r.myRole === "donor") === (r.myResponse !== null), "myResponse is set exactly for donors");

export const RespondBloodRequest = z.strictObject({ response: z.enum(["accepted", "declined"]) });

export const CloseBloodRequestResponse = z.strictObject({
  id: AnyUuid,
  status: z.enum(["fulfilled", "closed"]),
});

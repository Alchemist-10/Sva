import { z } from "zod";
import { IndianMobile, cpText } from "./common";
import { BloodGroupSchema } from "./donors";

export const EmergencyContactShareable = z.strictObject({
  name: cpText(1, 60),
  relationship: cpText(1, 40).nullable(),
  phone: IndianMobile,
});

// Allowlist of fields the owner marked "show on card". Labels as the user entered them;
// no transcripts, readings or interpretation.
export const EmergencyCardShareable = z.strictObject({
  schemaVersion: z.literal("1.0"),
  name: cpText(1, 60).nullable(),
  birthYear: z.number().int().min(1900).max(2100).nullable(),
  bloodGroup: BloodGroupSchema.nullable(),
  allergies: z.array(cpText(1, 120)).max(20),
  conditions: z.array(cpText(1, 120)).max(20),
  medicines: z.array(cpText(1, 120)).max(30),
  contacts: z.array(EmergencyContactShareable).max(4),
  preferredHospital: cpText(1, 120).nullable(),
  notes: cpText(1, 280).nullable(),
});

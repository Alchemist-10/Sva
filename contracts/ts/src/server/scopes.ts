import { z } from "zod";
import { uniqueValues } from "./common";

export const CARE_SCOPES = [
  "view_adherence",
  "view_summary",
  "receive_sos",
  "receive_missed_dose",
  "manage_reminders",
  "edit_emergency_card",
] as const;

export const CareScopeSchema = z.enum(CARE_SCOPES);
export type CareScope = z.infer<typeof CareScopeSchema>;

export const CareScopes = z
  .array(CareScopeSchema)
  .min(1)
  .max(CARE_SCOPES.length)
  .refine(uniqueValues, "scopes must be unique");

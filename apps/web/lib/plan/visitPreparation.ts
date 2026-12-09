import { z } from "zod";
import { isLocalDate } from "./dates";

export const VisitTask = z.strictObject({
  id: z.uuid(),
  text: z.string().trim().min(1).max(300),
  dueDate: z.string().refine(isLocalDate).nullable(),
  completed: z.boolean(),
  source: z.strictObject({
    consultationId: z.uuid(),
    revision: z.number().int().positive(),
    segmentId: z.uuid(),
  }).optional(),
});
export type VisitTask = z.infer<typeof VisitTask>;
export type VisitTaskChange = { kind: "add"; task: VisitTask } | { kind: "check"; id: string; completed: boolean } | { kind: "remove"; id: string };
export const VisitTasks = z.array(VisitTask).max(50);

export const EmergencyCardDetails = z.strictObject({
  showName: z.boolean(),
  bloodGroup: z.string().trim().max(20),
  allergies: z.string().trim().max(160),
  conditions: z.string().trim().max(160),
  contactName: z.string().trim().max(60),
  contactPhone: z.string().trim().max(40),
  medicationIds: z.array(z.string().min(1)).max(20),
});
export type EmergencyCardDetails = z.infer<typeof EmergencyCardDetails>;
export const EMPTY_EMERGENCY_CARD: EmergencyCardDetails = {
  showName: true, bloodGroup: "", allergies: "", conditions: "", contactName: "", contactPhone: "", medicationIds: [],
};
export const EmergencyCardRecord = EmergencyCardDetails.extend({ reviewedAt: z.iso.datetime() });

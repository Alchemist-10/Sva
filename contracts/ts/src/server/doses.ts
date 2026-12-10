import { z } from "zod";
import { Instant, LocalDate, LocalTime, ServerWeekday, Timezone, cpText, uniqueValues } from "./common";

// Only what missed-dose nudges need: the label the owner chose, slot and time. No
// strength or dose.
export const DoseScheduleItem = z.strictObject({
  planKey: cpText(1, 120),
  medicineLabel: cpText(1, 120),
  slotKey: cpText(1, 60),
  remindAtLocal: LocalTime,
  delayMinutes: z.number().int().min(30).max(180),
  daysOfWeek: z.array(ServerWeekday).min(1).max(7).refine(uniqueValues, "days must be unique").nullable(),
  muted: z.boolean(),
});

export const PutDoseScheduleRequest = z
  .strictObject({ timezone: Timezone, items: z.array(DoseScheduleItem).max(100) })
  .refine((r) => uniqueValues(r.items.map((i) => `${i.planKey}\u0000${i.slotKey}`)), "planKey and slotKey pairs must be unique");

export const DoseEventStatus = z.enum(["taken", "skipped"]);

export const DoseEventInput = z.strictObject({
  occurrenceId: cpText(1, 160),
  planKey: cpText(1, 120),
  slotKey: cpText(1, 60),
  localDate: LocalDate,
  status: DoseEventStatus,
  reportedAt: Instant,
});

export const PostDoseEventsRequest = z
  .strictObject({ events: z.array(DoseEventInput).min(1).max(200) })
  .refine((r) => uniqueValues(r.events.map((e) => e.occurrenceId)), "occurrenceId must be unique");

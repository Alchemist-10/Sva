import { z } from "zod";
import { AnyUuid, Instant, LocalDate, LocalTime, Timezone, cpText } from "./common";
import { EmergencyCardShareable } from "./emergencyCard";
import { CareScopes } from "./scopes";

// "not_reported", never "missed": Sva does not judge adherence.
export const SharedDoseStatus = z.enum(["taken", "skipped", "not_reported", "due", "upcoming"]);

export const SharedDoseSummary = z.strictObject({
  occurrenceId: cpText(1, 160),
  medicineLabel: cpText(1, 120),
  slotTime: LocalTime,
  status: SharedDoseStatus,
});

export const SharedFollowUp = z.strictObject({
  date: LocalDate,
  time: LocalTime.nullable(),
  facility: cpText(1, 120).nullable(),
});

// Value and unit exactly as entered; no range, flag or interpretation field exists.
export const SharedReading = z.strictObject({
  metric: cpText(1, 40),
  value: cpText(1, 40),
  unit: cpText(1, 20).nullable(),
  recordedAt: Instant,
});

export const SharedSummary = z.strictObject({
  schemaVersion: z.literal("1.0"),
  subjectId: AnyUuid,
  localDate: LocalDate,
  timezone: Timezone,
  generatedAt: Instant,
  doses: z.array(SharedDoseSummary).max(50),
  nextFollowUp: SharedFollowUp.nullable(),
  // null when the owner has not enabled "share readings".
  readings: z.array(SharedReading).max(20).nullable(),
  emergencyCard: EmergencyCardShareable.nullable(),
});

export const PutSummaryRequest = z.strictObject({ summary: SharedSummary });

export const CirclePerson = z.strictObject({
  subjectId: AnyUuid,
  displayName: cpText(1, 60),
  scopes: CareScopes,
  summary: SharedSummary.nullable(),
  publishedAt: Instant.nullable(),
  stale: z.boolean(),
  sosActive: z.boolean(),
});

export const CircleResponse = z.strictObject({ people: z.array(CirclePerson) });

import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  pgTable,
  smallint,
  text,
  time,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { subjects } from "./care";
import { inList, pk, tstz, updatedAt } from "./common";

// Only what the server needs to send missed-dose nudges: labels the owner chose to
// share, never strengths or doses.
export const doseSchedules = pgTable(
  "dose_schedules",
  {
    id: pk(),
    subjectId: uuid("subject_id")
      .notNull()
      .references(() => subjects.id),
    planKey: text("plan_key").notNull(),
    medicineLabel: text("medicine_label").notNull(),
    slotKey: text("slot_key").notNull(),
    remindAtLocal: time("remind_at_local").notNull(),
    timezone: text("timezone").notNull(),
    delayMinutes: smallint("delay_minutes").notNull().default(60),
    daysOfWeek: smallint("days_of_week").array(),
    muted: boolean("muted").notNull().default(false),
    updatedAt: updatedAt(),
  },
  (t) => [
    check("dose_schedules_delay_check", sql`${t.delayMinutes} BETWEEN 30 AND 180`),
    uniqueIndex("dose_schedules_subject_plan_slot").on(t.subjectId, t.planKey, t.slotKey),
  ],
);

export const DOSE_EVENT_STATUSES = ["taken", "skipped"] as const;

export const doseEvents = pgTable(
  "dose_events",
  {
    id: pk(),
    subjectId: uuid("subject_id")
      .notNull()
      .references(() => subjects.id),
    occurrenceId: text("occurrence_id").notNull(),
    planKey: text("plan_key").notNull(),
    slotKey: text("slot_key").notNull(),
    localDate: date("local_date").notNull(),
    status: text("status").notNull(),
    reportedAt: tstz("reported_at").notNull(),
    receivedAt: tstz("received_at").notNull().defaultNow(),
  },
  (t) => [
    check("dose_events_status_check", inList(`"status"`, DOSE_EVENT_STATUSES)),
    uniqueIndex("dose_events_subject_occurrence").on(t.subjectId, t.occurrenceId),
  ],
);

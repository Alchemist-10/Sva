import { z } from "zod";
import { StampFields } from "./idb";

// Snooze choices in minutes (#23). A snooze only delays when one occurrence shows as due again.
export const SNOOZE_MINUTES = [15, 30, 60] as const;
export type SnoozeMinutes = (typeof SNOOZE_MINUTES)[number];
// A preview older than this must be shown again before it can be saved.
export const SNOOZE_PREVIEW_MAX_MS = 5 * 60_000;

// One row per dose occurrence (key = occurrence id). Never touches the plan,
// its medical timing or the reminder preference.
export const StoredSnooze = z.strictObject({
  ...StampFields,
  id: z.string().min(1),
  profileId: z.uuid(),
  planId: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  slot: z.string().min(1),
  minutes: z.union([z.literal(15), z.literal(30), z.literal(60)]),
  until: z.iso.datetime(),
  createdAt: z.iso.datetime(),
});
export type StoredSnooze = z.infer<typeof StoredSnooze>;

export type SnoozeRejection =
  | "unknown dose"
  | "dose belongs to another profile"
  | "plan is no longer active"
  | "profile does not exist"
  | "profile is not the active profile"
  | "dose is not in today's schedule"
  | "dose is already reported"
  | "not a snooze choice"
  | "preview expired"
  | "snooze ends after midnight"
  | "snooze time does not match the preview";

export class SnoozeRejected extends Error {
  constructor(readonly reason: SnoozeRejection) {
    super(reason);
    this.name = "SnoozeRejected";
  }
}

export type SnoozeInput = { activeProfileId: string; occurrenceId: string; minutes: number; until: string; previewedAt: Date; now: Date };

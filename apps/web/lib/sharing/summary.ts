import { SharedDoseSummary, SharedFollowUp, SharedReading, SharedSummary } from "@sva/contracts";
import type { z } from "zod";
import { localDateIn } from "@/lib/plan/dates";
import type { Occurrence } from "@/lib/plan/occurrences";

// Pure: builds the only payload Sva may send to a caregiver. Everything it reads is
// passed in, so no transcript, symptom or document text can reach the output.
export type SummaryInput = {
  subjectId: string;
  now: Date;
  timeZone: string;
  occurrences: Occurrence[];
  medicineLabels: Record<string, string>;
  nextFollowUp: z.infer<typeof SharedFollowUp> | null;
  readings: z.infer<typeof SharedReading>[] | null;
  shareReadings: boolean;
};

const MAX_DOSES = 50;
const MAX_READINGS = 20;
const MAX_LABEL = 120;

// Lengths are counted in code points, as the contract does, so a multi-unit character is not split.
const cpLength = (s: string) => [...s].length;
const within = (s: string, min: number, max: number) => cpLength(s) >= min && cpLength(s) <= max;
const fitsReading = (r: z.infer<typeof SharedReading>) => within(r.metric, 1, 40) && within(r.value, 1, 40) && (r.unit === null || within(r.unit, 1, 20));

// "snoozed" is shown to the caregiver as due again; the contract has no snoozed state.
const doseStatus = (state: Occurrence["state"]): z.infer<typeof SharedDoseSummary>["status"] => (state === "snoozed" ? "due" : state);

export function buildSharedSummary(input: SummaryInput): z.infer<typeof SharedSummary> {
  // A dose with no medicine name is left out: a fallback word would be untranslated text.
  const doses = input.occurrences
    .flatMap((o) => {
      const label = input.medicineLabels[o.planId];
      if (!label) return [];
      return [{ occurrenceId: o.id, medicineLabel: [...label].slice(0, MAX_LABEL).join(""), slotTime: o.medicalTime ?? o.reminderTime, status: doseStatus(o.state) }];
    })
    .slice(0, MAX_DOSES);
  return SharedSummary.parse({
    schemaVersion: "1.0",
    subjectId: input.subjectId,
    localDate: localDateIn(input.now, input.timeZone),
    timezone: input.timeZone,
    generatedAt: input.now.toISOString(),
    doses,
    nextFollowUp: input.nextFollowUp,
    readings: input.shareReadings && input.readings ? input.readings.filter(fitsReading).slice(0, MAX_READINGS) : null,
    emergencyCard: null,
  });
}

// Keys are sorted at every level so the same content always gives the same bytes.
const sortKeys = (v: unknown): unknown => {
  if (Array.isArray(v)) return v.map(sortKeys);
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    return Object.fromEntries(Object.keys(o).sort().map((k) => [k, sortKeys(o[k])]));
  }
  return v;
};

// generatedAt is left out so that a repeated build of the same state has the same hash.
export async function summaryHash(summary: z.infer<typeof SharedSummary>): Promise<string> {
  const canonical = JSON.stringify(sortKeys({ ...summary, generatedAt: undefined }));
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonical));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

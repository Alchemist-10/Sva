// Turns a typed intent into Ayu's answer from the active profile's verified
// records (#19). Pure and read-only: `loadRecords` only calls list/read
// methods, and `answer` never touches storage. Captions are always shown; the
// spoken text is the same words, shortened only to fit the speech limit.
import type { IntentResult } from "@sva/contracts";
import type { DoseRepository } from "@/lib/db/doses";
import type { FollowUp, MedicationPlan, PlanRepository } from "@/lib/db/plans";
import { fmtDateLong, localDateIn } from "@/lib/plan/dates";
import { fmtMeal, fmtQty } from "@/lib/plan/format";
import { type DoseReport, type DoseSnooze, type DoseState, localTimeIn, type Occurrence, todaysOccurrences } from "@/lib/plan/occurrences";

export const MAX_SPOKEN_CHARS = 500;

export type Records = {
  profileId: string;
  plans: MedicationPlan[];
  reports: DoseReport[];
  prefs: Record<string, string>;
  snoozes: DoseSnooze[];
  followUps: FollowUp[];
};

export type DoseLine = { id: string; medicine: string; when: string; state: string };

export type Answer =
  | { kind: "today"; caption: string; spoken: string; lines: DoseLine[] }
  | { kind: "follow_up"; caption: string; spoken: string }
  | { kind: "refusal"; caption: string; spoken: string }
  | { kind: "clarify"; caption: string; spoken: string }
  | { kind: "urgent" };

export const SUPPORTED = ["What is due today?", "When is my next follow-up?"] as const;

const STATE_WORDS: Record<DoseState, string> = {
  upcoming: "upcoming",
  due: "due now",
  snoozed: "snoozed",
  not_reported: "not reported",
  taken: "reported taken",
  skipped: "reported skipped",
};

const DOSE_CHANGE =
  "I can read your verified care plan, but I can't change a dose or stop a medicine. A change needs your doctor and a verified prescription. Please contact your doctor or pharmacist. Nothing was changed.";
const CLINICAL = "I can't give medical advice. Please ask your doctor or pharmacist. Nothing was changed.";
const OUT_OF_SCOPE =
  "I can't do that by voice yet, and nothing was changed. To report or snooze a dose, use the buttons in Today's doses.";
const REPHRASE = `Sorry, I didn't understand that. Nothing was changed. You can ask: "${SUPPORTED[0]}" or "${SUPPORTED[1]}"`;

export async function loadRecords(profileId: string, plans: Pick<PlanRepository, "listActive" | "listFollowUps">, doses: Pick<DoseRepository, "reports" | "reminderPrefs" | "snoozes">): Promise<Records> {
  const [p, reports, prefs, snoozes, followUps] = await Promise.all([
    plans.listActive(profileId),
    doses.reports(profileId),
    doses.reminderPrefs(profileId),
    doses.snoozes(profileId),
    plans.listFollowUps(profileId),
  ]);
  return { profileId, plans: p, reports, prefs, snoozes, followUps };
}

const spoken = (caption: string, short: string) => (caption.length <= MAX_SPOKEN_CHARS ? caption : short);

function doseLine(o: Occurrence, p: MedicationPlan, timeZone: string): DoseLine {
  const medicine = `${p.nameRaw}${p.strength ? ` ${fmtQty(p.strength)}` : ""}, ${fmtQty(p.dose)}`;
  const when = o.medicalTime ? `at ${o.medicalTime}` : `${(fmtMeal(o.mealTiming) ?? "").toLowerCase()}, reminder ${o.reminderTime}`;
  const state = o.state === "snoozed" && o.snoozedUntil ? `snoozed until ${localTimeIn(new Date(o.snoozedUntil), timeZone)}` : STATE_WORDS[o.state];
  return { id: o.id, medicine, when, state };
}

function today(r: Records, name: string, now: Date, timeZone: string): Answer {
  const plans = r.plans.filter((p) => p.profileId === r.profileId && p.status === "active");
  const reports = r.reports.filter((x) => x.profileId === r.profileId);
  const byId = new Map(plans.map((p) => [p.id, p]));
  const lines = todaysOccurrences(plans, reports, r.prefs, now, timeZone, r.snoozes).map((o) => doseLine(o, byId.get(o.planId)!, timeZone));
  if (lines.length === 0) {
    const caption = `No doses are scheduled today for ${name} in the verified care plan.`;
    return { kind: "today", caption, spoken: caption, lines };
  }
  const head = lines.length === 1 ? `One dose today for ${name}.` : `${lines.length} doses today for ${name}.`;
  const caption = `${head} ${lines.map((l) => `${l.medicine}, ${l.when}: ${l.state}.`).join(" ")}`;
  return { kind: "today", caption, spoken: spoken(caption, `${head} The list is on the screen.`), lines };
}

function followUp(r: Records, name: string, now: Date, timeZone: string): Answer {
  const date = localDateIn(now, timeZone);
  const next = r.followUps.filter((f) => f.profileId === r.profileId && f.status !== "cancelled" && f.localDate >= date).sort((a, b) => a.localDate.localeCompare(b.localDate))[0];
  if (!next) {
    const caption = `No upcoming follow-up is recorded for ${name}.`;
    return { kind: "follow_up", caption, spoken: caption };
  }
  const time = next.localTime ? ` at ${next.localTime}` : ", no time given";
  const where = next.facility ? `, ${next.facility}` : "";
  const caption = `Next follow-up for ${name}: ${fmtDateLong(next.localDate)}${time}${where}. This is a follow-up reminder. The booking is not confirmed.`;
  return { kind: "follow_up", caption, spoken: spoken(caption, `Next follow-up for ${name}: ${fmtDateLong(next.localDate)}.`) };
}

export function answer(result: IntentResult, r: Records, name: string, now: Date, timeZone: string): Answer {
  switch (result.intent) {
    case "URGENT_HELP":
      return { kind: "urgent" };
    case "QUERY_TODAY":
      return today(r, name, now, timeZone);
    case "QUERY_NEXT_APPOINTMENT":
      return followUp(r, name, now, timeZone);
    case "UNSUPPORTED":
      if (result.slots.reason === "dose_change") return { kind: "refusal", caption: DOSE_CHANGE, spoken: DOSE_CHANGE };
      if (result.slots.reason === "clinical_advice") return { kind: "refusal", caption: CLINICAL, spoken: CLINICAL };
      if (result.slots.reason === "out_of_scope") return { kind: "refusal", caption: OUT_OF_SCOPE, spoken: OUT_OF_SCOPE };
      return { kind: "clarify", caption: REPHRASE, spoken: REPHRASE };
    default:
      // Any other proposal (a dose report, a snooze, a switch) is not handled by voice in this build.
      return { kind: "refusal", caption: OUT_OF_SCOPE, spoken: OUT_OF_SCOPE };
  }
}

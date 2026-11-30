// Turns a typed intent into Ayu's answer from the active profile's verified
// records (#19). Pure and read-only: `loadRecords` only calls list/read
// methods, and `answer` never touches storage. Captions are always shown; the
// spoken text is the same words, shortened only to fit the speech limit.
import type { IntentResult } from "@sva/contracts";
import { cpLen } from "@sva/contracts";
import type { ConsultationDraft, StoredRevision } from "@/lib/consultation/model";
import type { ConsultationRepository } from "@/lib/db/consultations";
import type { DoseRepository } from "@/lib/db/doses";
import type { FollowUp, MeasurementTask, MedicationPlan, PlanRepository } from "@/lib/db/plans";
import { fmtDateLong, localDateIn } from "@/lib/plan/dates";
import { fmtDay, fmtFreq, fmtMeal, fmtQty } from "@/lib/plan/format";
import { type DoseReport, type DoseSnooze, type DoseState, localTimeIn, type Occurrence, todaysOccurrences } from "@/lib/plan/occurrences";

export const MAX_SPOKEN_CHARS = 500;

export type Records = {
  profileId: string;
  plans: MedicationPlan[];
  reports: DoseReport[];
  prefs: Record<string, string>;
  snoozes: DoseSnooze[];
  followUps: FollowUp[];
  tasks: MeasurementTask[];
  // Retained consultation drafts with their latest revision (null if it could not be read).
  drafts: { draft: ConsultationDraft; latest: StoredRevision | null }[];
};

export type DoseLine = { id: string; medicine: string; when: string; state: string };

// One consultation the profile has a record of: a retained draft, or one known
// only from instructions applied from it (session-only transcript, not kept).
// `applied` means `date` is the day its instructions were applied, not a stated consultation date.
export type Consult = { id: string; label: string; date: string; time: string | null; at: string; kept: boolean; applied: boolean };

export type VerifiedItem = { id: string; title: string; detail: string; quotes: string[] };

export type Answer =
  | { kind: "today"; caption: string; spoken: string; lines: DoseLine[] }
  | { kind: "follow_up"; caption: string; spoken: string; quotes: string[] }
  | {
      kind: "consultation";
      caption: string;
      spoken: string;
      consultationId: string;
      verified: VerifiedItem[];
      // Doctor-labeled lines of the latest revision, exactly as stored; null when the transcript was not kept.
      heard: string[] | null;
      more: number;
    }
  | { kind: "choose"; caption: string; spoken: string; options: Consult[] }
  | { kind: "refusal"; caption: string; spoken: string }
  | { kind: "clarify"; caption: string; spoken: string }
  | { kind: "urgent" };

export const SUPPORTED = ["What is due today?", "When is my next follow-up?", "What did the doctor say?"] as const;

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
const REPHRASE = `Sorry, I didn't understand that. Nothing was changed. You can ask: "${SUPPORTED[0]}", "${SUPPORTED[1]}" or "${SUPPORTED[2]}"`;
export const NOT_KEPT = "The transcript was not kept. Only the verified instructions and their quoted words were saved.";
export const NOT_CONFIRMED = "This is a reminder. The booking is not confirmed.";
const MAX_HEARD = 3;
const MAX_HEARD_CHARS = 200;

export async function loadRecords(
  profileId: string,
  plans: Pick<PlanRepository, "listActive" | "listFollowUps" | "listMeasurementTasks">,
  doses: Pick<DoseRepository, "reports" | "reminderPrefs" | "snoozes">,
  consultations: Pick<ConsultationRepository, "list" | "revisions"> | null,
): Promise<Records> {
  const [p, reports, prefs, snoozes, followUps, tasks, list] = await Promise.all([
    plans.listActive(profileId),
    doses.reports(profileId),
    doses.reminderPrefs(profileId),
    doses.snoozes(profileId),
    plans.listFollowUps(profileId),
    plans.listMeasurementTasks(profileId),
    consultations ? consultations.list(profileId) : Promise.resolve([]),
  ]);
  const drafts = await Promise.all(
    list.map(async (draft) => {
      const revs = await consultations!.revisions(profileId, draft.id).catch(() => []);
      return { draft, latest: revs.find((v) => v.revision === draft.latestRevision) ?? null };
    }),
  );
  return { profileId, plans: p, reports, prefs, snoozes, followUps, tasks, drafts };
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

const uniq = (xs: string[]) => [...new Set(xs)];
const quotesOf = (x: { provenance: { quotes: { quote: string }[] } }) => uniq(x.provenance.quotes.map((q) => q.quote));
const quoted = (qs: string[]) => qs.map((q) => `"${q}"`).join(" ");

// Every consultation of this profile, most recent first. Retained drafts carry
// their own date; a consultation known only from applied instructions (the
// transcript was not kept) uses the stated consultation date of a relative
// follow-up if there is one, else the day its instructions were applied.
export function consultationsOf(r: Records, timeZone: string): Consult[] {
  const out = new Map<string, Consult>();
  for (const { draft } of r.drafts) {
    if (draft.profileId !== r.profileId) continue;
    const date = localDateIn(draft.createdAt, timeZone);
    const time = localTimeIn(new Date(draft.createdAt), timeZone);
    out.set(draft.id, { id: draft.id, label: `${fmtDateLong(date)}, ${time}`, date, time, at: draft.createdAt, kept: true, applied: false });
  }
  const applied = [...r.plans, ...r.followUps, ...r.tasks].filter((x) => x.profileId === r.profileId && !out.has(x.consultationId));
  for (const x of [...applied].sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
    if (out.has(x.consultationId)) continue;
    const stated = r.followUps.find((f) => f.profileId === r.profileId && f.consultationId === x.consultationId && f.resolvedFrom)?.resolvedFrom?.consultationDate;
    const date = stated ?? localDateIn(x.createdAt, timeZone);
    const label = stated ? `${fmtDateLong(date)} (transcript not kept)` : `instructions applied on ${fmtDateLong(date)} (transcript not kept)`;
    out.set(x.consultationId, { id: x.consultationId, label, date, time: null, at: x.createdAt, kept: false, applied: !stated });
  }
  return [...out.values()].sort((a, b) => b.at.localeCompare(a.at));
}

const sourceOf = (r: Records, consultationId: string, timeZone: string) => {
  const c = consultationsOf(r, timeZone).find((x) => x.id === consultationId);
  if (!c) return "From a consultation that is no longer on this device.";
  if (!c.applied) return `From the consultation on ${fmtDateLong(c.date)}.`;
  return `From a consultation whose transcript was not kept (instructions applied on ${fmtDateLong(c.date)}).`;
};

function followUp(r: Records, name: string, now: Date, timeZone: string): Answer {
  const date = localDateIn(now, timeZone);
  const next = r.followUps
    .filter((f) => f.profileId === r.profileId && (f.status === "reminder" || f.status === "confirmed_booking") && f.localDate >= date)
    .sort((a, b) => a.localDate.localeCompare(b.localDate) || a.createdAt.localeCompare(b.createdAt))[0];
  if (!next) {
    const caption = `No upcoming follow-up is recorded for ${name}.`;
    return { kind: "follow_up", caption, spoken: caption, quotes: [] };
  }
  const time = next.localTime ? `Time ${next.localTime}.` : "No time was given.";
  const where = next.facility ? `Place: ${next.facility}.` : "No place was given.";
  // No booking evidence is stored by this build: only "reminder" follow-ups are created.
  const booking = next.status === "confirmed_booking" ? "The record marks the booking as confirmed." : NOT_CONFIRMED;
  const quotes = quotesOf(next);
  const head = `Next follow-up for ${name}: ${fmtDateLong(next.localDate)}. ${time} ${where} ${booking}`;
  const source = `${sourceOf(r, next.consultationId, timeZone)}${quotes.length ? ` The doctor's words: ${quoted(quotes)}` : " No quote was saved."}`;
  const caption = `${head} ${source}`;
  return { kind: "follow_up", caption, spoken: spoken(caption, head), quotes };
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const ORDINALS = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"];

// Dates named in the text as "28 Nov", "28 November 2026", "November 28th" or "2026-11-28".
function namedDates(t: string): { y: string | null; m: string; d: string }[] {
  const out: { y: string | null; m: string; d: string }[] = [];
  const two = (n: string) => n.padStart(2, "0");
  const month = (w: string) => String(MONTHS.indexOf(w.slice(0, 3)) + 1).padStart(2, "0");
  const mon = "(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*";
  for (const x of t.matchAll(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)? (?:of )?${mon}\\.?(?:,? (\\d{4}))?`, "g"))) out.push({ y: x[3] ?? null, m: month(x[2]), d: two(x[1]) });
  for (const x of t.matchAll(new RegExp(`\\b${mon}\\.? (\\d{1,2})(?:st|nd|rd|th)?\\b(?:,? (\\d{4}))?`, "g"))) out.push({ y: x[3] ?? null, m: month(x[1]), d: two(x[2]) });
  for (const x of t.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b/g)) out.push({ y: x[1], m: x[2], d: x[3] });
  return out;
}

// Picks exactly one consultation from what the user said, or null. With
// `ordinals` (answering Ayu's "which one?") a number or "first"/"second" picks
// that option. A named date or "latest"/"last"/"most recent" works either way.
export function pickConsultation(text: string, options: Consult[], ordinals: boolean): Consult | null {
  const t = text.toLowerCase().replace(/\s+/g, " ").trim();
  if (options.length === 0) return null;
  const dates = namedDates(t);
  if (dates.length > 0) {
    const hits = options.filter((o) => dates.some((d) => o.date.slice(5) === `${d.m}-${d.d}` && (d.y === null || o.date.startsWith(d.y))));
    return hits.length === 1 ? hits[0] : null;
  }
  if (/\b(latest|last|most recent|newest)\b/.test(t)) return options[0];
  if (!ordinals) return null;
  const num = t.match(/^(?:number |option |the )?(\d{1,2})(?:st|nd|rd|th)?(?: one)?[.!]?$/);
  const word = ORDINALS.findIndex((w) => new RegExp(`\\b${w}\\b`).test(t));
  const i = num ? Number(num[1]) - 1 : word;
  return i >= 0 && i < options.length ? options[i] : null;
}

function verifiedOf(r: Records, id: string): VerifiedItem[] {
  const own = <T extends { profileId: string; consultationId: string }>(xs: T[]) => xs.filter((x) => x.profileId === r.profileId && x.consultationId === id);
  const meds = own(r.plans)
    .filter((p) => p.status === "active")
    .map((p) => {
      const when = [fmtFreq(p.frequency), fmtDay(p.weekday), fmtMeal(p.mealTiming)?.toLowerCase(), p.explicitTimes?.length ? `at ${p.explicitTimes.join(", ")}` : null];
      return {
        id: p.id,
        title: `Medicine: ${p.nameRaw}${p.strength ? ` ${fmtQty(p.strength)}` : ""}, ${fmtQty(p.dose)}`,
        detail: when.filter(Boolean).join(", "),
        quotes: quotesOf(p),
      };
    });
  const fus = own(r.followUps)
    .filter((f) => f.status === "reminder" || f.status === "confirmed_booking")
    .map((f) => ({
      id: f.id,
      title: `Follow-up: ${fmtDateLong(f.localDate)}`,
      detail: `${f.localTime ? `Time ${f.localTime}` : "No time was given"}. ${f.facility ? `Place: ${f.facility}` : "No place was given"}. ${f.status === "confirmed_booking" ? "The record marks the booking as confirmed." : NOT_CONFIRMED}`,
      quotes: quotesOf(f),
    }));
  const tasks = own(r.tasks).map((m) => ({
    id: m.id,
    title: `Measurement: ${m.metric}`,
    detail: `${[fmtFreq(m.frequency), m.timing].filter(Boolean).join(", ")}. No unit or target given.`,
    quotes: quotesOf(m),
  }));
  return [...meds, ...fus, ...tasks];
}

// The answer for one selected consultation: verified instructions with their
// quotes, then the doctor-labeled transcript lines exactly as stored (never
// paraphrased). Long lines are left in the transcript rather than cut short.
export function consultationAnswer(r: Records, c: Consult, name: string): Answer {
  const verified = verifiedOf(r, c.id);
  const draft = r.drafts.find((d) => d.draft.id === c.id && d.draft.profileId === r.profileId);
  const latest = c.kept && draft?.latest && draft.latest.profileId === r.profileId ? draft.latest : null;
  const doctor = latest ? latest.segments.filter((s) => s.speaker === "doctor").map((s) => s.text.trim()) : [];
  const heard = latest ? doctor.filter((x) => cpLen(x) <= MAX_HEARD_CHARS).slice(0, MAX_HEARD) : null;
  const more = heard ? doctor.length - heard.length : 0;
  const head = c.applied ? `A consultation with instructions applied on ${fmtDateLong(c.date)}, for ${name}.` : `The consultation on ${c.kept ? c.label : fmtDateLong(c.date)}, for ${name}.`;
  const parts = [head];
  if (!c.kept) parts.push(NOT_KEPT);
  else if (!latest) parts.push("The transcript could not be read on this device.");
  parts.push(verified.length ? `Verified instructions: ${verified.length}.` : "No verified instructions were saved from this consultation.");
  if (heard) parts.push(doctor.length ? `From the transcript, not verified: ${doctor.length} line${doctor.length === 1 ? "" : "s"} labeled as the doctor.` : "No transcript lines are labeled as the doctor.");
  const caption = parts.join(" ");
  const long = [
    caption,
    ...verified.map((v) => `${v.title}. ${v.detail}${v.detail.endsWith(".") ? "" : "."}${v.quotes.length ? ` Quoted: ${quoted(v.quotes)}` : ""}`),
    ...(heard?.length ? ["From the transcript, not verified:", ...heard.map((h) => `"${h}"`)] : []),
  ].join(" ");
  return { kind: "consultation", caption, spoken: spoken(long, `${caption} The details are on the screen.`), consultationId: c.id, verified, heard, more };
}

function consultation(r: Records, name: string, timeZone: string, question: string): Answer {
  const list = consultationsOf(r, timeZone);
  if (list.length === 0) {
    const caption = `No consultation is recorded for ${name}.`;
    return { kind: "consultation", caption, spoken: caption, consultationId: "", verified: [], heard: null, more: 0 };
  }
  const c = list.length === 1 ? list[0] : pickConsultation(question, list, false);
  if (c) return consultationAnswer(r, c, name);
  return chooseConsultation(list, name);
}

// Ayu's "which one?" belongs to the session and profile that asked it. A reply
// from any other session (after a profile switch or cancel) resolves nothing.
export type PendingChoice = { sessionId: string; profileId: string; options: Consult[] };

export function resolveChoice(p: PendingChoice | null, now: { id: string; profileId: string | null }, text: string): Consult | null {
  if (!p || p.sessionId !== now.id || p.profileId !== now.profileId) return null;
  return pickConsultation(text, p.options, true);
}

export function chooseConsultation(options: Consult[], name: string, retry = false): Answer {
  const lead = retry ? "That did not match one consultation." : `${name} has ${options.length} consultations.`;
  const caption = `${lead} Which one? ${options.map((o, i) => `${i + 1}: ${o.label}${i === 0 ? ", the most recent" : ""}.`).join(" ")} Tap one, or say its number or date.`;
  return { kind: "choose", caption, spoken: spoken(caption, `${lead} Which one? The list is on the screen.`), options };
}

export function answer(result: IntentResult, r: Records, name: string, now: Date, timeZone: string, question = ""): Answer {
  switch (result.intent) {
    case "URGENT_HELP":
      return { kind: "urgent" };
    case "QUERY_TODAY":
      return today(r, name, now, timeZone);
    case "QUERY_NEXT_APPOINTMENT":
      return followUp(r, name, now, timeZone);
    case "QUERY_CONSULTATION":
      return consultation(r, name, timeZone, question);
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

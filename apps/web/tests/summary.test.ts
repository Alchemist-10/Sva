import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import { buildExport } from "../lib/db/export";
import { openDb } from "../lib/db/idb";
import type { FollowUp, MeasurementTask, MedicationPlan } from "../lib/db/plans";
import { DEMO_PROFILES, ProfileRepository } from "../lib/db/profiles";
import { buildSummary, defaultRange, NONE, rangeProblem, type Summary, SUMMARY_NOTICE, summaryFileName, summaryRows, summaryText } from "../lib/plan/summary";

const [MEERA, ARJUN] = DEMO_PROFILES.map((p) => p.id);
const TZ = "Asia/Kolkata";
// 14:30 on 30 Nov 2026 in Kolkata.
const NOW = new Date("2026-11-30T09:00:00Z");
const u = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const verification = { method: "prescription_checked" as const, verifiedAt: "2026-11-10T04:00:00Z", attestedFields: ["name", "dose", "frequency"] };
const prov = { transcriptRetained: true, quotes: [] };
const CONS = u(900);

const plan = (profileId: string, n: number, extra: Partial<MedicationPlan> = {}): MedicationPlan => ({
  id: `${u(n)}:v1`,
  profileId,
  candidateId: u(n),
  candidateVersion: 1,
  consultationId: CONS,
  transcriptRevision: 1,
  nameRaw: "metformin",
  strength: { value: 500, unit: "mg", raw: "500 mg" },
  dose: { value: 1, unit: "tablet", raw: "1 tablet" },
  frequency: "daily",
  weekday: null,
  mealTiming: { relation: "after", meal: "breakfast" },
  explicitTimes: null,
  startDate: null,
  endDate: null,
  status: "active",
  verification,
  provenance: prov,
  createdAt: "2026-11-20T04:00:00Z",
  ...extra,
});

const followUp = (profileId: string, n: number, localDate: string): FollowUp => ({
  id: `${u(n)}:v1`,
  profileId,
  candidateId: u(n),
  candidateVersion: 1,
  consultationId: CONS,
  transcriptRevision: 1,
  localDate,
  localTime: null,
  facility: null,
  status: "reminder",
  resolvedFrom: null,
  verification,
  provenance: prov,
  createdAt: "2026-11-10T04:00:00Z",
});

const task = (profileId: string, n: number): MeasurementTask => ({
  id: `${u(n)}:v1`,
  profileId,
  candidateId: u(n),
  candidateVersion: 1,
  consultationId: CONS,
  transcriptRevision: 1,
  metric: "blood sugar",
  frequency: "daily",
  timing: "before breakfast",
  status: "active",
  verification,
  provenance: prov,
  createdAt: "2026-11-10T04:00:00Z",
});

const report = (profileId: string, planId: string, date: string, slot: string, status: "taken" | "skipped", carriedFrom?: string) => ({
  id: `${planId}:${date}:${slot}`,
  profileId,
  planId,
  date,
  slot,
  status,
  loggedAt: `${date}T04:00:00Z`,
  selfReported: true,
  source: "manual",
  ...(carriedFrom ? { carriedFrom } : {}),
});

const symptom = (profileId: string, n: number, description: string, recordedAt: string) => ({
  id: u(n),
  profileId,
  description,
  onset: { raw: "since yesterday", localDate: "2026-11-29" },
  recordedAt,
  source: "self_reported",
});

const observation = (profileId: string, n: number, o: { valueRaw: string; unit: string; measuredAt: string; measuredLocalDate: string; metric?: string; context?: string | null }) => ({
  id: u(n),
  profileId,
  metric: o.metric ?? "blood pressure",
  taskId: null,
  valueRaw: o.valueRaw,
  value: o.valueRaw.includes("/") ? null : Number(o.valueRaw),
  values: o.valueRaw.includes("/") ? o.valueRaw.split("/").map(Number) : null,
  unit: o.unit,
  measuredAt: o.measuredAt,
  measuredLocalDate: o.measuredLocalDate,
  context: o.context ?? null,
  source: "self_reported",
  recordedAt: o.measuredAt,
});

const ev = (quote: string) => ({ segmentId: u(800), revision: 1, startChar: 0, endChar: quote.length, quote });
const note = (profileId: string, n: number, text: string, state: "needs_review" | "rejected" = "needs_review") => ({
  profileId,
  consultationId: CONS,
  version: 1,
  state,
  attribution: "doctor",
  attributionSource: "user_labeled",
  proposal: { id: u(n), uncertainty: [], kind: "note", noteKind: "lifestyle", text, evidence: ev(text) },
  verification: null,
});
const missing = { status: "missing", origin: "extraction", evidence: null, value: null };
const pendingFollowUp = (profileId: string, n: number) => ({
  profileId,
  consultationId: CONS,
  version: 1,
  state: "needs_review",
  attribution: "doctor",
  attributionSource: "user_labeled",
  proposal: { id: u(n), uncertainty: [], kind: "follow_up", date: missing, time: missing, facility: missing },
  verification: null,
});

const put = (db: IDBDatabase, store: string, row: unknown) =>
  new Promise<void>((resolve, reject) => {
    const t = db.transaction(store, "readwrite");
    t.objectStore(store).put(row);
    t.oncomplete = () => resolve();
    t.onerror = () => reject(t.error);
  });

async function empty() {
  const db = await openDb(new IDBFactory());
  await new ProfileRepository(db).seedDemo();
  return db;
}

async function seed() {
  const db = await empty();
  await put(db, "consultations", {
    id: CONS,
    profileId: MEERA,
    source: "manual",
    fixtureId: null,
    locale: "en-IN",
    retained: true,
    consentId: null,
    status: "draft",
    createdAt: "2026-11-10T03:00:00Z",
    updatedAt: "2026-11-10T03:00:00Z",
    latestRevision: 1,
  });
  const a = plan(MEERA, 1);
  await put(db, "medicationPlans", a);
  // Superseded on 25 Nov (inside the range) by version 2.
  const b1 = plan(MEERA, 2, { nameRaw: "amlodipine", strength: { value: 5, unit: "mg", raw: "5 mg" }, frequency: "twice_daily", mealTiming: null, explicitTimes: ["08:00", "20:00"], createdAt: "2026-11-10T04:00:00Z", status: "superseded", supersededAt: "2026-11-25T05:00:00Z", supersededBy: `${u(2)}:v2` });
  const b2 = plan(MEERA, 2, { id: `${u(2)}:v2`, candidateVersion: 2, nameRaw: "amlodipine", strength: { value: 10, unit: "mg", raw: "10 mg" }, frequency: "daily", mealTiming: null, explicitTimes: ["08:00"], createdAt: "2026-11-25T05:00:00Z" });
  // Superseded before the range: not listed as a change.
  const c1 = plan(MEERA, 3, { nameRaw: "OLD-CHANGE", createdAt: "2026-10-01T04:00:00Z", status: "superseded", supersededAt: "2026-10-15T05:00:00Z", supersededBy: `${u(3)}:v2` });
  for (const p of [b1, b2, c1]) await put(db, "medicationPlans", p);
  for (const [n, d] of [[10, "2026-12-14"], [11, "2026-10-31"], [12, "2026-11-01"]] as const) await put(db, "followUps", followUp(MEERA, n, d));
  await put(db, "measurementTasks", task(MEERA, 13));
  for (const r of [
    report(MEERA, a.id, "2026-10-31", "after-breakfast", "taken"),
    report(MEERA, a.id, "2026-11-20", "after-breakfast", "taken"),
    report(MEERA, a.id, "2026-11-21", "after-breakfast", "skipped"),
    report(MEERA, a.id, "2026-11-30", "after-breakfast", "taken"),
    report(MEERA, b1.id, "2026-11-25", "08:00", "taken"),
    // Copy made by the correction on 25 Nov: counted once.
    report(MEERA, b2.id, "2026-11-25", "08:00", "taken", `${b1.id}:2026-11-25:08:00`),
  ])
    await put(db, "doseReports", r);
  // 18:29 UTC on 31 Oct is 23:59 in Kolkata (outside); 18:30 UTC is 00:00 on 1 Nov (inside).
  await put(db, "symptoms", symptom(MEERA, 20, "BEFORE-RANGE headache", "2026-10-31T18:29:00Z"));
  await put(db, "symptoms", symptom(MEERA, 21, "thalavedana since morning", "2026-10-31T18:30:00Z"));
  await put(db, "symptoms", symptom(MEERA, 22, "feeling dizzy", "2026-11-30T08:00:00Z"));
  await put(db, "observations", observation(MEERA, 30, { valueRaw: "120/80", unit: "mmHg", measuredAt: "2026-10-31T19:00:00Z", measuredLocalDate: "2026-11-01" }));
  await put(db, "observations", observation(MEERA, 31, { valueRaw: "130/85", unit: "mmHg", measuredAt: "2026-10-31T18:00:00Z", measuredLocalDate: "2026-10-31" }));
  await put(db, "observations", observation(MEERA, 32, { metric: "blood sugar", valueRaw: "6.20", unit: "mmol/L", measuredAt: "2026-11-30T02:00:00Z", measuredLocalDate: "2026-11-30", context: "fasting" }));
  await put(db, "candidates", note(MEERA, 40, "walk for 30 minutes"));
  await put(db, "candidates", note(MEERA, 41, "REJECTED-NOTE", "rejected"));
  await put(db, "candidates", pendingFollowUp(MEERA, 42));
  await put(db, "candidates", { profileId: MEERA, consultationId: CONS, version: 1, state: "needs_review", proposal: { id: u(43) } });

  await put(db, "medicationPlans", plan(ARJUN, 50, { nameRaw: "ARJUN-MED" }));
  await put(db, "doseReports", report(ARJUN, `${u(50)}:v1`, "2026-11-22", "after-breakfast", "taken"));
  await put(db, "symptoms", symptom(ARJUN, 51, "ARJUN-SYMPTOM", "2026-11-22T04:00:00Z"));
  await put(db, "observations", observation(ARJUN, 52, { valueRaw: "99", unit: "ARJUN-UNIT", measuredAt: "2026-11-22T04:00:00Z", measuredLocalDate: "2026-11-22" }));
  await put(db, "candidates", note(ARJUN, 53, "ARJUN-NOTE"));
  await put(db, "followUps", followUp(ARJUN, 54, "2026-11-23"));
  return db;
}

const summarize = async (db: IDBDatabase, who: string, from = "2026-11-01", to = "2026-11-30") =>
  buildSummary(summaryRows(await buildExport(db, who, NOW)), { from, to, timeZone: TZ, generatedAt: NOW });

const group = (s: Summary, heading: string) => s.sections.flatMap((x) => x.groups).find((g) => g.heading === heading)!;
const texts = (s: Summary, heading: string) => group(s, heading).items.map((i) => i.text);

describe("pre-visit summary", () => {
  it("lists verified instructions, with a change inside the range shown as changed", async () => {
    const s = await summarize(await seed(), MEERA);
    expect(s.sections.map((x) => x.heading)).toEqual(["Verified instructions", "Reported by the patient", "Still to review"]);
    expect(texts(s, "Medicines")).toEqual(["metformin 500 mg", "amlodipine 10 mg", "amlodipine 5 mg (Changed on 25 Nov 2026)"]);
    const met = group(s, "Medicines").items[0];
    expect(met.details).toEqual(["Dose: 1 tablet", "Frequency: Daily", "Timing: After breakfast", "Verified: Prescription checked on 10 Nov 2026", "Consultation: 10 Nov 2026"]);
    expect(group(s, "Medicines").items[1].details).toContain("Timing: At 08:00");
    expect(group(s, "Medicines").items[1].details).toContain("Version 2");
    expect(JSON.stringify(s)).not.toContain("OLD-CHANGE");
    // Follow-ups on or after the start date, including later ones; 31 Oct is outside.
    expect(texts(s, "Follow-ups")).toEqual(["Sunday, 1 Nov 2026", "Monday, 14 Dec 2026"]);
    expect(group(s, "Follow-ups").items[0].details).toEqual([
      "Time: Not specified",
      "Facility: Not specified",
      "Status: Follow-up reminder. Booking not confirmed.",
      "Verified: Prescription checked on 10 Nov 2026",
      "Consultation: 10 Nov 2026",
    ]);
    expect(texts(s, "Measurement tasks")).toEqual(["blood sugar"]);
    expect(group(s, "Measurement tasks").items[0].details).toContain("No unit or target given");
  });

  it("counts dose reports in the range, with plain not-reported counts and no 'missed'", async () => {
    const s = await summarize(await seed(), MEERA);
    const d = group(s, "Dose reports").items;
    // metformin from 20 Nov: 10 days before today, 2 reported; today's report counts as taken.
    expect(d.find((i) => i.text === "metformin 500 mg")!.details).toEqual(["Taken: 2", "Skipped: 1", "Not reported: 8"]);
    // Version 1 ran 10 to 24 Nov twice daily (30 doses); its 25 Nov report still counts.
    expect(d.find((i) => i.text === "amlodipine 5 mg (version 1)")!.details).toEqual(["Taken: 1", "Skipped: 0", "Not reported: 30"]);
    // Version 2 from 25 Nov: 5 days before today, 25 Nov covered by the carried report (not counted twice).
    expect(d.find((i) => i.text === "amlodipine 10 mg (version 2)")!.details).toEqual(["Taken: 0", "Skipped: 0", "Not reported: 4"]);
    expect(d.some((i) => i.text.includes("OLD-CHANGE"))).toBe(false);
    expect(summaryText(s).toLowerCase()).not.toContain("missed");
    expect(JSON.stringify(s).toLowerCase()).not.toMatch(/missed|adheren|%|high|normal/);
  });

  it("keeps symptoms and measurements exactly as stored, using local dates at the range edges", async () => {
    const s = await summarize(await seed(), MEERA);
    expect(texts(s, "Symptoms")).toEqual(["thalavedana since morning", "feeling dizzy"]);
    expect(group(s, "Symptoms").items[0].details).toEqual(["Onset: since yesterday (29 Nov 2026)", "Recorded: 1 Nov 2026 00:00"]);
    expect(texts(s, "Measurements")).toEqual(["blood pressure: 120/80 mmHg", "blood sugar: 6.20 mmol/L"]);
    expect(group(s, "Measurements").items[1].details).toEqual(["Measured: 30 Nov 2026 07:30", "Context: fasting"]);
    expect(JSON.stringify(s)).not.toContain("BEFORE-RANGE");
    expect(JSON.stringify(s)).not.toContain("130/85");
  });

  it("excludes a row one day after the end date (local, not UTC)", async () => {
    const db = await seed();
    await put(db, "symptoms", symptom(MEERA, 23, "LAST-MINUTE", "2026-11-29T18:29:00Z"));
    await put(db, "symptoms", symptom(MEERA, 24, "NEXT-DAY", "2026-11-29T18:30:00Z"));
    const s = await summarize(db, MEERA, "2026-11-01", "2026-11-29");
    expect(texts(s, "Symptoms")).toEqual(["thalavedana since morning", "LAST-MINUTE"]);
    expect(texts(s, "Measurements")).toEqual(["blood pressure: 120/80 mmHg"]);
    expect(group(s, "Dose reports").items.find((i) => i.text === "metformin 500 mg")!.details).toEqual(["Taken: 1", "Skipped: 1", "Not reported: 8"]);
  });

  it("lists open review items without the applied, rejected or invalid ones", async () => {
    const s = await summarize(await seed(), MEERA);
    expect(texts(s, "Notes kept for review")).toEqual(["walk for 30 minutes"]);
    expect(group(s, "Notes kept for review").items[0].details).toEqual(["Lifestyle advice", "Consultation: 10 Nov 2026"]);
    expect(texts(s, "Instructions not yet added")).toEqual(["Follow-up: Not specified"]);
    expect(JSON.stringify(s)).not.toContain("REJECTED-NOTE");
  });

  it("never includes another profile's rows", async () => {
    const db = await seed();
    const text = summaryText(await summarize(db, MEERA));
    for (const x of ["ARJUN-MED", "ARJUN-SYMPTOM", "ARJUN-UNIT", "ARJUN-NOTE", "Monday, 23 Nov 2026", "Arjun"]) expect(text).not.toContain(x);
    const arjun = summaryText(await summarize(db, ARJUN));
    expect(arjun).toContain("ARJUN-SYMPTOM");
    for (const x of ["metformin", "amlodipine", "thalavedana", "walk for 30", "120/80"]) expect(arjun).not.toContain(x);
  });

  it("says none recorded for every empty part when a profile has no data", async () => {
    const s = await summarize(await empty(), MEERA);
    for (const sec of s.sections) for (const g of sec.groups) expect(g.items).toEqual([]);
    const text = summaryText(s);
    expect(text.split("\n").filter((l) => l.trim() === NONE)).toHaveLength(8);
    expect(text).toContain("VERIFIED INSTRUCTIONS");
    expect(text).toContain("REPORTED BY THE PATIENT");
  });

  it("empties only the parts with nothing in the range", async () => {
    const s = await summarize(await seed(), MEERA, "2026-10-01", "2026-10-10");
    for (const h of ["Symptoms", "Measurements"]) expect(group(s, h).items, h).toEqual([]);
    // Only the plan that existed then: 1 to 10 Oct, no reports.
    expect(group(s, "Dose reports").items).toEqual([{ text: "OLD-CHANGE 500 mg (version 1)", details: ["Taken: 0", "Skipped: 0", "Not reported: 10"] }]);
    expect(texts(s, "Medicines")).toEqual(["metformin 500 mg", "amlodipine 10 mg"]);
  });

  it("writes a deterministic text file with range, generation time, notice and both sections", async () => {
    const db = await seed();
    const s = await summarize(db, MEERA);
    const text = summaryText(s);
    expect(summaryText(await summarize(db, MEERA))).toBe(text);
    const lines = text.split("\n");
    expect(lines.slice(0, 6)).toEqual([
      "Sva pre-visit summary",
      SUMMARY_NOTICE,
      "",
      "Profile: Meera",
      "Period: 1 Nov 2026 to 30 Nov 2026 (Asia/Kolkata)",
      "Generated 30 Nov 2026 14:30 (Asia/Kolkata)",
    ]);
    expect(SUMMARY_NOTICE).toBe("Demo prototype. Fictional records only.");
    expect(lines).toContain("VERIFIED INSTRUCTIONS");
    expect(lines).toContain("REPORTED BY THE PATIENT");
    expect(lines).toContain("STILL TO REVIEW");
    expect(lines).toContain("- blood pressure: 120/80 mmHg");
    expect(lines).toContain("    Not reported: 8");
    expect(lines.indexOf("VERIFIED INSTRUCTIONS")).toBeLessThan(lines.indexOf("REPORTED BY THE PATIENT"));
    expect(s.generatedAt).toBe("2026-11-30T09:00:00.000Z");
    expect(summaryFileName(s)).toBe("sva-summary-Meera-2026-11-01-to-2026-11-30.txt");
    expect(text).not.toMatch(/\u2014/);
  });

  it("defaults to the last 30 days in the profile time zone and validates the range", () => {
    // 20:00 UTC on 30 Nov is 1 Dec in Kolkata.
    expect(defaultRange(new Date("2026-11-30T20:00:00Z"), TZ)).toEqual({ from: "2026-11-02", to: "2026-12-01" });
    expect(defaultRange(NOW, TZ)).toEqual({ from: "2026-11-01", to: "2026-11-30" });
    expect(rangeProblem("2026-11-01", "2026-11-30", "2026-11-30")).toBeNull();
    expect(rangeProblem("2026-11-30", "2026-11-30", "2026-11-30")).toBeNull();
    expect(rangeProblem("2026-11-30", "2026-11-29", "2026-11-30")).toMatch(/on or before/);
    expect(rangeProblem("2026-11-01", "2026-12-01", "2026-11-30")).toMatch(/after today/);
    expect(rangeProblem("", "2026-11-30", "2026-11-30")).toMatch(/Choose/);
  });
});

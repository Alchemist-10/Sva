// Readback of the displayed medication proposal (#18). Pure and deterministic.
// The medicine name is copied exactly as in the source (never translated or
// transliterated); numbers, units, clock times and dates are read as displayed.
// Missing fields are read as "not given". No advice, no interpretation.
// Malayalam and Hindi templates: approved by @nidheerakesh on 2026-11-30.
import { cpLen } from "@sva/contracts";
import { fieldValue, fmtMeal, fmtQty } from "./format";
import { type MedField, MED_FIELDS, type MedicationProposal } from "./medication";

export type ReadbackLocale = "en-IN" | "ml-IN" | "hi-IN";
export type Readback = { text: string; locale: ReadbackLocale; key: string };

export const MAX_SPEAK_CHARS = 500;

type Meal = NonNullable<MedicationProposal["mealTiming"]["value"]>;
type Day = NonNullable<MedicationProposal["weekday"]["value"]>;
type Freq = NonNullable<MedicationProposal["frequency"]["value"]>;

type Template = {
  intro: string;
  labels: Record<MedField, string>;
  notGiven: string;
  unclear: string;
  freq: Record<Freq, string>;
  day: Record<Day, string>;
  meal: (m: Meal) => string;
  revision: (n: number) => string;
  stop: string;
};

const EN: Template = {
  intro: "Proposed medication, not verified yet. Check it against the prescription.",
  labels: {
    name: "Medicine name",
    strength: "Strength",
    dose: "Dose",
    frequency: "Frequency",
    weekday: "Day of the week",
    mealTiming: "Timing with meals",
    explicitTimes: "Clock times",
    startDate: "Start date",
  },
  notGiven: "not given",
  unclear: "unclear in the transcript",
  freq: { daily: "Daily", twice_daily: "Twice daily", weekly: "Weekly" },
  day: { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" },
  meal: (m) => fmtMeal(m) ?? "",
  revision: (n) => `Transcript revision ${n}.`,
  stop: ".",
};

const ML_WITH = { breakfast: "പ്രാതലിനൊപ്പം", lunch: "ഉച്ചഭക്ഷണത്തിനൊപ്പം", dinner: "അത്താഴത്തിനൊപ്പം", food: "ഭക്ഷണത്തിനൊപ്പം" } as const;
const ML_OF = { breakfast: "പ്രാതലിന്", lunch: "ഉച്ചഭക്ഷണത്തിന്", dinner: "അത്താഴത്തിന്", food: "ഭക്ഷണത്തിന്" } as const;

const ML: Template = {
  intro: "നിർദ്ദേശിച്ച മരുന്ന്, ഇതുവരെ സ്ഥിരീകരിച്ചിട്ടില്ല. കുറിപ്പടിയുമായി ഒത്തുനോക്കുക.",
  labels: {
    name: "മരുന്നിന്റെ പേര്",
    strength: "വീര്യം",
    dose: "ഡോസ്",
    frequency: "എത്ര തവണ",
    weekday: "ആഴ്ചയിലെ ദിവസം",
    mealTiming: "ഭക്ഷണവുമായുള്ള സമയം",
    explicitTimes: "സമയം",
    startDate: "തുടങ്ങുന്ന തീയതി",
  },
  notGiven: "നൽകിയിട്ടില്ല",
  unclear: "ട്രാൻസ്ക്രിപ്റ്റിൽ വ്യക്തമല്ല",
  freq: { daily: "ദിവസേന", twice_daily: "ദിവസം രണ്ടുതവണ", weekly: "ആഴ്ചയിൽ ഒരിക്കൽ" },
  day: { mon: "തിങ്കൾ", tue: "ചൊവ്വ", wed: "ബുധൻ", thu: "വ്യാഴം", fri: "വെള്ളി", sat: "ശനി", sun: "ഞായർ" },
  meal: (m) => (m.relation === "with" ? ML_WITH[m.meal] : `${ML_OF[m.meal]} ${m.relation === "before" ? "മുമ്പ്" : "ശേഷം"}`),
  revision: (n) => `ട്രാൻസ്ക്രിപ്റ്റ് പതിപ്പ് ${n}.`,
  stop: ".",
};

const HI_OF = { breakfast: "नाश्ते", lunch: "दोपहर के खाने", dinner: "रात के खाने", food: "खाने" } as const;
const HI_REL = { before: "से पहले", after: "के बाद", with: "के साथ" } as const;

const HI: Template = {
  intro: "प्रस्तावित दवा, अभी सत्यापित नहीं है। इसे पर्चे से मिलाकर देखें।",
  labels: {
    name: "दवा का नाम",
    strength: "स्ट्रेंथ",
    dose: "खुराक",
    frequency: "कितनी बार",
    weekday: "हफ़्ते का दिन",
    mealTiming: "भोजन के हिसाब से समय",
    explicitTimes: "घड़ी का समय",
    startDate: "शुरू करने की तारीख",
  },
  notGiven: "नहीं बताया गया",
  unclear: "ट्रांसक्रिप्ट में स्पष्ट नहीं",
  freq: { daily: "रोज़", twice_daily: "दिन में दो बार", weekly: "हफ़्ते में एक बार" },
  day: { mon: "सोमवार", tue: "मंगलवार", wed: "बुधवार", thu: "गुरुवार", fri: "शुक्रवार", sat: "शनिवार", sun: "रविवार" },
  meal: (m) => `${HI_OF[m.meal]} ${HI_REL[m.relation]}`,
  revision: (n) => `ट्रांसक्रिप्ट संस्करण ${n}।`,
  stop: "।",
};

export const TEMPLATES: Record<ReadbackLocale, Template> = { "en-IN": EN, "ml-IN": ML, "hi-IN": HI };

function value(p: MedicationProposal, k: MedField, t: Template): string | null {
  switch (k) {
    case "frequency":
      return p.frequency.value ? t.freq[p.frequency.value] : null;
    case "weekday":
      return p.weekday.value ? t.day[p.weekday.value] : null;
    case "mealTiming":
      return p.mealTiming.value ? t.meal(p.mealTiming.value) : null;
    case "strength":
      return fmtQty(p.strength.value);
    case "dose":
      return fmtQty(p.dose.value);
    default:
      return fieldValue(p, k);
  }
}

// Identifies the exact displayed values, their evidence and the transcript revision.
export function readbackKey(p: MedicationProposal, revision: number): string {
  return JSON.stringify([revision, MED_FIELDS.map((k) => [p[k].status, p[k].value, p[k].evidence])]);
}

export function readback(p: MedicationProposal, locale: ReadbackLocale, revision: number): Readback {
  const t = TEMPLATES[locale];
  const parts = MED_FIELDS.map((k) => {
    const v = p[k].status === "ambiguous" ? t.unclear : (value(p, k, t) ?? t.notGiven);
    return `${t.labels[k]}: ${v}${t.stop}`;
  });
  return { text: [t.intro, ...parts, t.revision(revision)].join(" "), locale, key: readbackKey(p, revision) };
}

export const tooLong = (r: Readback) => cpLen(r.text) > MAX_SPEAK_CHARS;

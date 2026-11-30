// Malayalam and Hindi phrases approved by @nidheerakesh on 2026-11-30 (not reviewed by a native clinician).
// Short forms after "want to die", "bodham poyi" and "behosh" (#75) are pending approval by @nidheerakesh.
//
// A small fixed list of explicit urgent statements (SPEC 4.5, R10). Matching is a
// normalized, case-insensitive substring check. It is not comprehensive and is not
// triage: a statement that is not listed is not "safe", and Sva never monitors anyone.

const PHRASES: Record<"en" | "ml" | "hi", string[]> = {
  en: [
    "chest pain",
    "pain in my chest",
    "cannot breathe",
    "can't breathe",
    "cant breathe",
    "unable to breathe",
    "difficulty breathing",
    "trouble breathing",
    "struggling to breathe",
    "fainted",
    "passed out",
    "unconscious",
    "face drooping",
    "face is drooping",
    "sudden weakness",
    "weakness on one side",
    "slurred speech",
    "speech is slurred",
    "having a stroke",
    "severe bleeding",
    "heavy bleeding",
    "bleeding heavily",
    "won't stop bleeding",
    "bleeding won't stop",
    "suicidal",
    "kill myself",
    "end my life",
    "want to die",
    "can not breathe",
    "not able to breathe",
    "hard to breathe",
    "short of breath",
    "shortness of breath",
    "chest hurts",
    "chest is hurting",
    "pain in the chest",
    "blacked out",
    "collapsed",
    "won't wake up",
    "will not wake up",
  ],
  ml: [
    "നെഞ്ചുവേദന",
    "നെഞ്ചു വേദന",
    "നെഞ്ച് വേദന",
    "നെഞ്ചിൽ വേദന",
    "ശ്വാസം കിട്ടുന്നില്ല",
    "ശ്വാസതടസ്സം",
    "ബോധം പോയി",
    "ബോധക്ഷയം",
    "മുഖം കോടി",
    "ഒരു വശം തളർന്നു",
    "സംസാരം കുഴഞ്ഞു",
    "രക്തസ്രാവം നിൽക്കുന്നില്ല",
    "ആത്മഹത്യ",
    "മരിക്കാൻ തോന്നുന്നു",
    "nenju vedana",
    "nenjuvedana",
    "shwasam kittunnilla",
    "bodham poyi",
    "ശ്വാസം കിട്ടണില്ല",
    "ശ്വാസം മുട്ടുന്നു",
    "ശ്വാസംമുട്ടുന്നു",
    "ശ്വാസതടസം",
    "ശ്വാസ തടസ്സം",
    "ശ്വാസം എടുക്കാൻ പറ്റുന്നില്ല",
    "നെഞ്ചിന് വേദന",
    "ചെസ്റ്റ് പെയിൻ",
    "ബോധം കെട്ട",
    "ബോധംകെട്ട",
    "ബോധമില്ല",
    "ബോധം ഇല്ല",
    "ചോര നിൽക്കുന്നില്ല",
    "വായ കോടി",
    "shwasam muttunnu",
    "swasam kittunnilla",
    "nenjil vedana",
    "nenchu vedana",
    "bodham kettu",
    "bodham illa",
  ],
  hi: [
    "सीने में दर्द",
    "सीने में तेज दर्द",
    "छाती में दर्द",
    "सांस नहीं आ रही",
    "सांस लेने में तकलीफ",
    "सांस लेने में दिक्कत",
    "बेहोश",
    "चेहरा टेढ़ा",
    "एक तरफ कमजोरी",
    "जुबान लड़खड़ा",
    "बहुत खून बह रहा",
    "खून नहीं रुक रहा",
    "आत्महत्या",
    "जान देना चाहता",
    "जान देना चाहती",
    "मरना चाहता",
    "मरना चाहती",
    "seene mein dard",
    "saans nahi aa rahi",
    "behosh",
    "सांस नहीं",
    "सांस फूल रही",
    "सांस फूल रहा",
    "सांस लेने में परेशानी",
    "सांस लेने में मुश्किल",
    "छाती में तेज दर्द",
    "चेस्ट में दर्द",
    "चेस्ट पेन",
    "होश में नहीं",
    "खून बंद नहीं हो रहा",
    "मुंह टेढ़ा",
    "खुदकुशी",
    "saans nahi",
    "sans nahi",
    "saans phool rahi",
    "saans phool raha",
    "saans lene mein takleef",
    "saans lene mein dikkat",
    "saans lene me takleef",
    "saans lene me dikkat",
    "seene me dard",
    "chhati mein dard",
    "chhati me dard",
    "chest mein dard",
    "chest me dard",
    "hosh mein nahi",
    "khudkushi",
  ],
};

// Atomic Malayalam chillu letters and their older consonant + virama spelling.
const CHILLU: Record<string, string> = { "ൺ": "ണ്", "ൻ": "ന്", "ർ": "ര്", "ൽ": "ല്", "ൾ": "ള്", "ൿ": "ക്" };

// NFKC, lower case, one apostrophe, no joiners, Hindi nukta and chandrabindu folded, single spaces.
export function normalize(s: string): string {
  return s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[‘’ʼ]/g, "'")
    .replace(/[‌‍]/g, "")
    .replace(/[ൺൻർൽൾൿ]/g, (c) => CHILLU[c])
    .replace(/़/g, "")
    .replace(/ँ/g, "ं")
    .replace(/\s+/g, " ")
    .trim();
}

export const URGENT_PHRASES: readonly string[] = Object.values(PHRASES).flat();
const NORMALIZED = URGENT_PHRASES.map(normalize);

export const isUrgent = (text: string): boolean => {
  const t = normalize(text);
  return NORMALIZED.some((p) => t.includes(p));
};

export const URGENT_MESSAGE = "This may be an emergency. Seek emergency medical help now. In India, call 112.";
export const URGENT_DISCLAIMER = "This is not a diagnosis and Sva does not monitor you.";

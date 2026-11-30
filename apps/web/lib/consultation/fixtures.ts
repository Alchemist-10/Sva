// Fictional consultation scripts, copied from fixtures/audio/corpus.json
// (tests/consultation.test.ts keeps them in sync). Not medical advice.
// Speakers are not pre-labeled: the user labels them (no fabricated attribution).
import type { LocaleCode } from "@/lib/db/profiles";

export type Fixture = { id: string; label: string; locale: LocaleCode; segments: string[] };

export const FIXTURES: readonly Fixture[] = [
  {
    "id": "en-consult-01",
    "label": "English consultation",
    "locale": "en-IN",
    "segments": [
      "For this fictional patient, continue metformin 500 milligram tablets. Take one tablet after breakfast every day. Check fasting blood glucose every morning. Return for a follow-up in two weeks.",
      "Okay. I sometimes forget my morning tablet."
    ]
  },
  {
    "id": "ml-consult-01",
    "label": "Malayalam consultation",
    "locale": "ml-IN",
    "segments": [
      "മെറ്റ്ഫോർമിൻ 500 മില്ലിഗ്രാം ഗുളിക ദിവസവും രാവിലെ ഭക്ഷണത്തിനു ശേഷം ഒന്ന് കഴിക്കണം. രണ്ടാഴ്ച കഴിഞ്ഞ് വീണ്ടും വരണം."
    ]
  },
  {
    "id": "hi-consult-01",
    "label": "Hindi consultation",
    "locale": "hi-IN",
    "segments": [
      "मेटफॉर्मिन 500 मिलीग्राम की एक गोली रोज़ नाश्ते के बाद लेनी है। दो हफ़्ते बाद फिर से दिखाइए।"
    ]
  },
  {
    "id": "hi-codemix-consult",
    "label": "Hindi and English (code-mixed) consultation",
    "locale": "hi-IN",
    "segments": [
      "Metformin 500 mg roz breakfast ke baad ek tablet lena hai."
    ]
  }
];

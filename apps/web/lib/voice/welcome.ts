import type { LocaleCode } from "@/lib/db/profiles";

// Spoken and shown verbatim: captions must always match the audio.
// Malayalam and Hindi wording needs fluent review before the demo.
export const WELCOME: Record<LocaleCode, { lang: string; text: string }> = {
  "en-IN": {
    lang: "en",
    text: "Hello, I am Ayu. Sva keeps your doctor's instructions as a care plan you can check. This demo uses fictional records only.",
  },
  "ml-IN": {
    lang: "ml",
    text: "നമസ്കാരം, ഞാൻ ആയു. ഡോക്ടറുടെ നിർദ്ദേശങ്ങൾ നിങ്ങൾക്ക് പരിശോധിക്കാവുന്ന ഒരു കെയർ പ്ലാനായി സ്വ സൂക്ഷിക്കുന്നു. ഈ ഡെമോയിൽ സാങ്കൽപ്പിക രേഖകൾ മാത്രമാണ് ഉപയോഗിക്കുന്നത്.",
  },
  "hi-IN": {
    lang: "hi",
    text: "नमस्ते, मैं आयु हूँ। स्व आपके डॉक्टर के निर्देशों को एक केयर प्लान के रूप में रखता है, जिसे आप जाँच सकते हैं। यह डेमो केवल काल्पनिक रिकॉर्ड इस्तेमाल करता है।",
  },
};

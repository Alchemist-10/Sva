import type { FeatureCatalog } from "../types";

const en = {
  "readings.title": "Readings",
  "readings.intro": "Your own entries, newest first. Values and units are shown exactly as you entered them.",
  "readings.series.heading": "{metric} ({unit})",
  "readings.chart.label": "Line chart of {metric} ({unit}), {count} entries from oldest to newest",
  "readings.chart.hint": "Add at least 3 entries to see a chart.",
  "readings.list.context": "Note: {context}",
  "readings.empty.heading": "No readings yet",
  "readings.empty.text": "Measurements you record on Today appear here, newest first.",
  "readings.empty.action": "Go to Today",
  "readings.loadError": "Couldn't read your readings. Try again.",
} as const;

type K = keyof typeof en;

export const readings: FeatureCatalog<K> = {
  en,
  ml: {
    "readings.title": { text: "റീഡിംഗുകൾ", reviewed: false },
    "readings.intro": { text: "നിങ്ങൾ തന്നെ രേഖപ്പെടുത്തിയ വിവരങ്ങൾ, ഏറ്റവും പുതിയത് ആദ്യം. മൂല്യങ്ങളും യൂണിറ്റുകളും നിങ്ങൾ നൽകിയ രീതിയിൽ തന്നെ കാണിക്കുന്നു.", reviewed: false },
    "readings.series.heading": { text: "{metric} ({unit})", reviewed: false },
    "readings.chart.label": { text: "{metric} ({unit}) യുടെ ലൈൻ ചാർട്ട്, {count} എൻട്രികൾ, പഴയത് മുതൽ പുതിയത് വരെ", reviewed: false },
    "readings.chart.hint": { text: "ചാർട്ട് കാണാൻ കുറഞ്ഞത് 3 എൻട്രികൾ ചേർക്കുക.", reviewed: false },
    "readings.list.context": { text: "കുറിപ്പ്: {context}", reviewed: false },
    "readings.empty.heading": { text: "ഇതുവരെ റീഡിംഗുകളൊന്നുമില്ല", reviewed: false },
    "readings.empty.text": { text: "ഇന്ന് പേജിൽ നിങ്ങൾ രേഖപ്പെടുത്തുന്ന അളവുകൾ ഇവിടെ ഏറ്റവും പുതിയത് ആദ്യം കാണാം.", reviewed: false },
    "readings.empty.action": { text: "ഇന്നിലേക്ക് പോകുക", reviewed: false },
    "readings.loadError": { text: "നിങ്ങളുടെ റീഡിംഗുകൾ വായിക്കാനായില്ല. വീണ്ടും ശ്രമിക്കുക.", reviewed: false },
  },
  hi: {
    "readings.title": { text: "रीडिंग", reviewed: false },
    "readings.intro": { text: "आपकी अपनी प्रविष्टियाँ, सबसे नई पहले। मान और इकाइयाँ वैसे ही दिखती हैं जैसे आपने लिखी थीं।", reviewed: false },
    "readings.series.heading": { text: "{metric} ({unit})", reviewed: false },
    "readings.chart.label": { text: "{metric} ({unit}) का लाइन चार्ट, {count} प्रविष्टियाँ, पुरानी से नई तक", reviewed: false },
    "readings.chart.hint": { text: "चार्ट देखने के लिए कम से कम 3 प्रविष्टियाँ जोड़ें।", reviewed: false },
    "readings.list.context": { text: "नोट: {context}", reviewed: false },
    "readings.empty.heading": { text: "अभी तक कोई रीडिंग नहीं है", reviewed: false },
    "readings.empty.text": { text: "आज के पेज पर आप जो माप दर्ज करेंगे, वे यहाँ सबसे नई पहले दिखेंगे।", reviewed: false },
    "readings.empty.action": { text: "आज पर जाएँ", reviewed: false },
    "readings.loadError": { text: "आपकी रीडिंग नहीं पढ़ी जा सकी। फिर से कोशिश करें।", reviewed: false },
  },
};

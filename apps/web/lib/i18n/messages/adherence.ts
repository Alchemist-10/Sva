import type { FeatureCatalog } from "../types";

const en = {
  "adherence.heading": "Last 14 days",
  "adherence.taken": "Reported taken",
  "adherence.skipped": "Reported skipped",
  "adherence.notReported": "Not reported",
  "adherence.notReportedYet": "Not reported yet",
  "adherence.cellLabel": "{date}: {state}",
  "adherence.planChanged": "Plan changed on {date}",
  "adherence.legend": "Each circle is one scheduled dose. Empty circles had no dose scheduled.",
  "adherence.noPlan": "No medicines to show yet.",
} as const;

type K = keyof typeof en;

export const adherence: FeatureCatalog<K> = {
  en,
  ml: {
    "adherence.heading": { text: "കഴിഞ്ഞ 14 ദിവസം", reviewed: false },
    "adherence.taken": { text: "രേഖപ്പെടുത്തിയത്: കഴിച്ചു", reviewed: false },
    "adherence.skipped": { text: "രേഖപ്പെടുത്തിയത്: ഒഴിവാക്കി", reviewed: false },
    "adherence.notReported": { text: "രേഖപ്പെടുത്തിയിട്ടില്ല", reviewed: false },
    "adherence.notReportedYet": { text: "ഇതുവരെ രേഖപ്പെടുത്തിയിട്ടില്ല", reviewed: false },
    "adherence.cellLabel": { text: "{date}: {state}", reviewed: false },
    "adherence.planChanged": { text: "{date} ന് മരുന്ന് ക്രമം മാറ്റി", reviewed: false },
    "adherence.legend": { text: "ഓരോ വൃത്തവും ഒരു നിശ്ചിത ഡോസാണ്. ശൂന്യമായ വൃത്തങ്ങളിൽ ഡോസ് നിശ്ചയിച്ചിരുന്നില്ല.", reviewed: false },
    "adherence.noPlan": { text: "ഇതുവരെ മരുന്നുകളൊന്നുമില്ല.", reviewed: false },
  },
  hi: {
    "adherence.heading": { text: "पिछले 14 दिन", reviewed: false },
    "adherence.taken": { text: "दर्ज के अनुसार ली गई", reviewed: false },
    "adherence.skipped": { text: "दर्ज के अनुसार छोड़ी गई", reviewed: false },
    "adherence.notReported": { text: "दर्ज नहीं", reviewed: false },
    "adherence.notReportedYet": { text: "अभी तक दर्ज नहीं", reviewed: false },
    "adherence.cellLabel": { text: "{date}: {state}", reviewed: false },
    "adherence.planChanged": { text: "{date} को योजना बदली गई", reviewed: false },
    "adherence.legend": { text: "हर गोला एक तय खुराक है। खाली गोले में कोई खुराक तय नहीं थी।", reviewed: false },
    "adherence.noPlan": { text: "अभी कोई दवा नहीं है।", reviewed: false },
  },
};

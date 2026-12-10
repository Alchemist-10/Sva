import type { TemplateTable } from "./types";

// Draft: needs native review.
export const hi: TemplateTable = {
  generic_update: { title: "Sva", text: "Sva: आपके लिए एक नई जानकारी है।", reviewed: false },
  missed_dose: { title: "खुराक रिपोर्ट नहीं हुई", text: "{name} की {time} की खुराक अभी तक रिपोर्ट नहीं की गई है।", reviewed: false },
  sos_alert: { title: "SOS", text: "{name} ने {time} पर SOS दबाया। कृपया उन्हें कॉल करें। आपात स्थिति में 112 पर कॉल करें।", reviewed: false },
  daily_digest: { title: "आज का सारांश", text: "{name}: आज {total} में से {taken} खुराक ली गई बताई गई।", reviewed: false },
  link_joined: { title: "केयर सर्कल", text: "{name} आपके केयर सर्कल से जुड़े।", reviewed: false },
};

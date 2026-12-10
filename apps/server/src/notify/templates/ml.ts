import type { TemplateTable } from "./types";

// Draft: needs native review.
export const ml: TemplateTable = {
  generic_update: { title: "Sva", text: "Sva: നിങ്ങൾക്ക് ഒരു പുതിയ വിവരം ഉണ്ട്.", reviewed: false },
  missed_dose: { title: "ഡോസ് റിപ്പോർട്ട് ചെയ്തിട്ടില്ല", text: "{name}-ന്റെ {time} ഡോസ് ഇതുവരെ റിപ്പോർട്ട് ചെയ്തിട്ടില്ല.", reviewed: false },
  sos_alert: { title: "SOS", text: "{name} {time}-ന് SOS അമർത്തി. ദയവായി അവരെ വിളിക്കൂ. അടിയന്തര സാഹചര്യത്തിൽ 112-ൽ വിളിക്കൂ.", reviewed: false },
  daily_digest: { title: "ഇന്നത്തെ സംഗ്രഹം", text: "{name}: ഇന്ന് {total}-ൽ {taken} ഡോസുകൾ കഴിച്ചതായി റിപ്പോർട്ട് ചെയ്തു.", reviewed: false },
  link_joined: { title: "കെയർ സർക്കിൾ", text: "{name} നിങ്ങളുടെ കെയർ സർക്കിളിൽ ചേർന്നു.", reviewed: false },
};

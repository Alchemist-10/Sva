import type { FeatureCatalog } from "../types";

const en = {
  "receipt.title": "Review",
  "receipt.common.selectInParagraph":
    "Select words inside one paragraph of the transcript above, then press the button again.",
  "receipt.common.suggestUnavailable": "Suggestions are unavailable right now.",
  "receipt.common.selectYourself":
    "{error} Select the words in the transcript yourself.",
  "receipt.common.useWords": "Use selected words",
  "receipt.common.remove": "Remove",
  "receipt.common.useWordsFor": "Use selected words for {label}",
  "receipt.common.removeWordsFor": "Remove words for {label}",
  "receipt.common.notSpecified": "Not specified",
  "receipt.common.notSaid": "Not said",
  "receipt.common.revision": "Revision {rev} · {speaker}",
  "receipt.common.checkEachField": "Check each field",
  "receipt.common.confirmSpeaker": "Confirm who said this before saving",
  "receipt.common.couldntSave": "Couldn't save. Nothing was added.",
  "receipt.common.alreadySaved":
    "Already in the care plan. Nothing was added twice.",
  "receipt.common.openTranscript": "Open transcript",
  "receipt.common.reading": "Reading the transcript",
  "receipt.common.suggest": "Suggest from transcript",
  "receipt.common.careReceipt": "Care Receipt",
  "receipt.common.labelValue": "{label}: {value}",
  "receipt.common.chooseHowConfirm":
    "Choose how you confirmed it and check every field.",
  "receipt.common.dropped": {
    one: "1 suggestion was left out because the quoted words do not match this revision of the transcript.",
    other:
      "{count} suggestions were left out because the quoted words do not match this revision of the transcript.",
  },
  "receipt.common.unused": {
    one: "Some words in paragraph {list} were not used for suggestions (not a supported instruction, or text addressed to the app). Read it yourself.",
    other:
      "Some words in paragraphs {list} were not used for suggestions (not a supported instruction, or text addressed to the app). Read them yourself.",
  },
  "receipt.method.legendVerify": "How did you verify it?",
  "receipt.method.legendConfirm": "How did you confirm it?",
  "receipt.method.prescriptionShort":
    "Checked against the written prescription",
  "receipt.method.prescriptionLong":
    "I checked it against the written note or prescription",
  "receipt.method.clinician": "The clinician confirmed it with me",
  "receipt.state.savedInVisits": "Saved in Visits",
  "receipt.state.readyToSave": "Verified · Ready to save",
  "receipt.state.needsConfirmation": "Needs confirmation",
  "receipt.state.needsVerification": "Needs verification",
  "receipt.field.name": "Medicine name",
  "receipt.field.strength": "Strength",
  "receipt.field.dose": "Dose",
  "receipt.field.frequency": "How often",
  "receipt.field.frequencyShort": "Frequency",
  "receipt.field.weekday": "Day of the week",
  "receipt.field.mealTiming": "Timing with meals",
  "receipt.field.explicitTimes": "Clock times",
  "receipt.field.startDate": "Start date",
  "receipt.field.fuDate": "Date",
  "receipt.field.fuTime": "Time",
  "receipt.field.fuFacility": "Place",
  "receipt.field.msMetric": "What to measure",
  "receipt.field.msTiming": "When",
  "receipt.missing.name": "medicine name",
  "receipt.missing.dose": "dose",
  "receipt.missing.frequency": "frequency",
  "receipt.missing.weekday": "day of the week",
  "receipt.missing.timing": "timing",
  "receipt.block.selectWords":
    "{field}: select the words in the transcript that say this.",
  "receipt.block.doctorVerify":
    "Label the paragraphs you selected as Doctor in the transcript. Only the clinician's instructions can be verified.",
  "receipt.block.doctorConfirm":
    "Label the paragraphs you selected as Doctor in the transcript. Only the clinician's instructions can be confirmed.",
  "receipt.block.keepLimit": "Keep each value under 200 characters.",
  "receipt.explain.attested":
    "Check every field, including the ones marked Not specified.",
  "receipt.explain.medMissing":
    "Medicine name, dose and frequency are required. A weekly medicine also needs the day.",
  "receipt.explain.twiceSlots":
    "Twice daily needs the two clock times from the prescription.",
  "receipt.explain.timesMatch":
    "The number of clock times must match the frequency (1 for daily or weekly, 2 for twice daily).",
  "receipt.explain.timingRequired":
    "Add the timing with meals or the clock time from the prescription.",
  "receipt.explain.ambiguous":
    "A field is ambiguous. Correct it before verifying.",
  "receipt.explain.unsupported":
    "This schedule is not supported. Keep it pending and ask the clinician.",
  "receipt.explain.doctorOnly":
    "Only text labeled as the Doctor can support a verified instruction.",
  "receipt.explain.staleText":
    "The selected text no longer matches the transcript. Select it again.",
  "receipt.explain.revisionChanged":
    "The transcript changed after this was selected. Select the words again.",
  "receipt.explain.versionStale":
    "This version is out of date. Nothing was changed.",
  "receipt.explain.profileChanged":
    "The active profile changed. Nothing was saved.",
  "receipt.explain.medFallback":
    "This medication can't be verified yet. Check each field.",
  "receipt.explain.fuMissing": "The follow-up date is required.",
  "receipt.explain.fuRelative":
    "The date does not match the consultation date plus the stated interval. Check both.",
  "receipt.explain.fuFallback":
    "This follow-up can't be confirmed yet. Check each field.",
  "receipt.explain.msMissing": "What to measure and how often are required.",
  "receipt.explain.msWeekly":
    "Weekly measurement tasks are not supported yet because the day of the week can't be recorded. Keep it pending and ask the clinician.",
  "receipt.explain.msFallback":
    "This measurement task can't be confirmed yet. Check each field.",
  "receipt.explain.notePatient":
    "Label the paragraph as Patient in the transcript to keep it as the patient's own statement.",
  "receipt.explain.noteOther":
    "This note belongs to another profile. Nothing was saved.",
  "receipt.explain.noteFallback":
    "This note couldn't be kept. Nothing was saved.",
  "receipt.med.heading": "Medicine to review",
  "receipt.med.section": "Medication",
  "receipt.med.possible": "{count} possible medicines",
  "receipt.med.inCarePlan": "In the care plan",
  "receipt.med.checking": "Checking the transcript…",
  "receipt.med.stillNeeded": "Still needed: {list}",
  "receipt.med.stillNeededFooter": "Still needed: {list}.",
  "receipt.med.chooseOne": "Choose one to review",
  "receipt.med.reviewOrAdd": "Review or add details from the transcript",
  "receipt.med.addMedicine": "Add medicine",
  "receipt.med.reviewMedicine": "Review medicine",
  "receipt.med.noMedication":
    "No medication was found. You can enter the details and link the transcript words.",
  "receipt.med.chooseToReview": "Choose a medicine to review.",
  "receipt.med.suggestedCheck":
    "Suggested from the transcript. Check every field.",
  "receipt.med.unnamed": "Unnamed medicine {n}",
  "receipt.med.unclear":
    "{field} is unclear in the transcript ({quote}). It was left empty. Check the prescription.",
  "receipt.med.editDetails": "Edit medicine details",
  "receipt.med.enterMissing":
    "Enter missing details and link the exact words in the transcript.",
  "receipt.med.nameLabel": "Medicine name, exactly as said",
  "receipt.med.namePlaceholder": "Metformin",
  "receipt.med.strengthAmount": "Strength amount",
  "receipt.med.strengthUnit": "Strength unit",
  "receipt.med.unitMg": "mg",
  "receipt.med.unitTablet": "tablet",
  "receipt.med.doseEach": "Dose each time",
  "receipt.med.doseAmount": "Dose amount",
  "receipt.med.doseUnit": "Dose unit",
  "receipt.med.withMeals": "With meals",
  "receipt.med.mealTimingAria": "Before, after or with",
  "receipt.med.mealAria": "Meal",
  "receipt.med.clockTimes": "Clock times, if given",
  "receipt.med.startDate": "Start date, if given",
  "receipt.med.notStated": "Not stated",
  "receipt.med.inPlan": "In {name}'s care plan",
  "receipt.med.inThisProfile": "In this profile's care plan",
  "receipt.med.appearsNow": "It now appears on Today and in Medicines.",
  "receipt.med.versionLine": "In the care plan · version {version}",
  "receipt.med.tickNote":
    "Tick each value only after you match it to the prescription or the clinician confirms it.",
  "receipt.med.correctionWarn":
    "This corrects an applied medication. Saving creates version {next} and retires version {applied}. Check every field again.",
  "receipt.med.saveCorrection": "Save correction as version {version}",
  "receipt.med.addToPlan": "Add to {name}'s care plan",
  "receipt.med.addToThisPlan": "Add to this profile's care plan",
  "receipt.med.correctThis": "Correct this medication",
  "receipt.med.confirmFirst":
    "Confirm each field and choose how you verified it before adding this medicine.",
  "receipt.med.added": "1 medication added to {name}'s care plan.",
  "receipt.med.version":
    "Version {version} is now active. Version {prev} is kept in history.",
  "receipt.med.problemFallback":
    "Check the values: numbers must be positive, times like 08:00.",
  "receipt.med.suggestedDetails":
    "Suggested from the transcript. Check every field.",
  "receipt.weekday.mon": "Mon",
  "receipt.weekday.tue": "Tue",
  "receipt.weekday.wed": "Wed",
  "receipt.weekday.thu": "Thu",
  "receipt.weekday.fri": "Fri",
  "receipt.weekday.sat": "Sat",
  "receipt.weekday.sun": "Sun",
  "receipt.timing.before": "Before",
  "receipt.timing.after": "After",
  "receipt.timing.with": "With",
  "receipt.meal.breakfast": "Breakfast",
  "receipt.meal.lunch": "Lunch",
  "receipt.meal.dinner": "Dinner",
  "receipt.meal.food": "Food",
  "receipt.freq.daily": "Daily",
  "receipt.freq.twice": "Twice daily",
  "receipt.freq.weekly": "Weekly",
  "receipt.ms.heading": "Add a measurement task from this transcript",
  "receipt.ms.hint":
    "Use the doctor's own words. Leave out units and targets the doctor did not give; Sva never fills them in.",
  "receipt.ms.timingLabel": "When (as the doctor said it, if stated)",
  "receipt.ms.timingPlaceholder": "every morning",
  "receipt.ms.added": "Measurement task added to {name}'s care plan.",
  "receipt.ms.taskLine": "Measurement task · {state}",
  "receipt.ms.unitTarget": "Unit and target",
  "receipt.ms.notGiven": "Not given in the consultation",
  "receipt.ms.addTask": "Add measurement task",
  "receipt.ms.useWordsFor": "Use selected words for measurement {label}",
  "receipt.ms.removeWordsFor": "Remove words for measurement {label}",
  "receipt.fu.openTranscript":
    "Open the transcript and select words inside one paragraph, then press the button again.",
  "receipt.fu.saved":
    "Follow-up reminder saved for {name}: {date}. Not a booking.",
  "receipt.fu.alreadySaved": "Already saved. Nothing was added twice.",
  "receipt.fu.heading": "Follow-up",
  "receipt.fu.dateNeeds": "Date needs clarification",
  "receipt.fu.checkDate": "Check the date before saving a reminder",
  "receipt.fu.openVisits": "Open Visits",
  "receipt.fu.review": "Review follow-up",
  "receipt.fu.addFromTranscript": "Add a follow-up from this transcript",
  "receipt.fu.hint":
    "Enter when the doctor asked to come back. Select the exact words in the transcript for each value. This saves a reminder, not a booking.",
  "receipt.fu.suggestedFrom":
    "Suggested from the transcript. Dates said as an interval or a weekday were counted from the consultation on {date}. Check every field.",
  "receipt.fu.noneFound":
    "No follow-up was found. Select the words in the transcript yourself.",
  "receipt.fu.unclear":
    "{field} is unclear in the transcript ({quote}). It was left empty. Check the written note or ask the clinic.",
  "receipt.fu.howDate": "How was the date given?",
  "receipt.fu.intervalExample": "As an interval, for example “in two weeks”",
  "receipt.fu.asDate": "As a calendar date",
  "receipt.fu.interval": "Interval",
  "receipt.fu.intervalAmount": "Interval amount",
  "receipt.fu.intervalUnit": "Interval unit",
  "receipt.unit.days": "days",
  "receipt.unit.weeks": "weeks",
  "receipt.fu.consultDate": "Date of the consultation",
  "receipt.fu.intervalNote":
    "The interval counts calendar days from this date in {tz}. Change it if you typed the transcript later.",
  "receipt.fu.followUpDate": "Follow-up date",
  "receipt.fu.relative": "{amount} {unit} after {consultDate} is {date}.",
  "receipt.fu.timeOnly": "Time (only if the doctor gave one)",
  "receipt.fu.placeOnly": "Place (only if stated)",
  "receipt.fu.dateOnlyNote": "(date only)",
  "receipt.fu.problemFallback":
    "Check the values: the time must look like 10:30.",
  "receipt.fu.reminderLine": "Follow-up reminder · {state}",
  "receipt.fu.saveReminder": "Save follow-up reminder",
  "receipt.fu.useWordsFor": "Use selected words for follow-up {label}",
  "receipt.fu.removeWordsFor": "Remove words for follow-up {label}",
  "receipt.note.kept":
    "Note kept for review. Nothing was added to the care plan.",
  "receipt.note.alreadyKept":
    "This note was already kept. Nothing was saved twice.",
  "receipt.note.couldntKeep": "Couldn't save. Nothing was kept.",
  "receipt.note.heading": "Keep a note from this transcript",
  "receipt.note.hint":
    "For lifestyle advice, something the patient said, or an instruction that is unclear. The note keeps the exact words you select. {safe}",
  "receipt.note.safe":
    "Notes never change the care plan. They don't schedule a medicine, set a reminder or record a dose.",
  "receipt.note.wordsLabel": "Words from the transcript",
  "receipt.note.kindQuestion": "What kind of note is this?",
  "receipt.note.label": "Note",
  "receipt.note.kindNotChosen": "Kind not chosen",
  "receipt.note.keptNotAdded": "Kept for review, not added to the care plan",
  "receipt.note.keepNote": "Keep note",
  "receipt.note.keptList": "Notes kept for review",
  "receipt.note.keptBadge": "Kept for review",
  "receipt.note.selectButton":
    "Select the exact words in the transcript, then press Use selected words.",
  "receipt.note.maxChars": "Select {max} characters or fewer for one note.",
  "receipt.note.chooseKind": "Choose what kind of note this is.",
  "receipt.note.useWordsAria": "Use selected words for the note",
  "receipt.note.removeWordsAria": "Remove words for the note",
  "receipt.noteKind.lifestyle": "Lifestyle advice",
  "receipt.noteKind.patient_statement": "Patient's own statement",
  "receipt.noteKind.uncertain": "Uncertain or unresolved instruction",
  "receipt.read.loading": "Preparing Ayu's voice.",
  "receipt.read.playing": "Ayu is reading the proposal aloud.",
  "receipt.read.stop": "Stop",
  "receipt.read.play": "Play",
  "receipt.read.again": "Read aloud again",
  "receipt.read.readAloud": "Read aloud",
  "receipt.read.hintNamed":
    "Reading aloud is not verification. Check each field below.",
  "receipt.read.hintNoName": "Add the medicine name to read it aloud.",
  "receipt.read.changed": "Changed since read aloud. Read again.",
} as const;

type K = keyof typeof en;

export const receipt: FeatureCatalog<K> = {
  en,
  ml: {
    "receipt.title": { text: "പരിശോധന", reviewed: false },
    "receipt.common.selectInParagraph": {
      text: "മുകളിലുള്ള പകർപ്പിലെ ഒരു ഖണ്ഡികയ്ക്കുള്ളിലെ വാക്കുകൾ തിരഞ്ഞെടുത്ത ശേഷം ബട്ടൺ വീണ്ടും അമർത്തുക.",
      reviewed: false,
    },
    "receipt.common.suggestUnavailable": {
      text: "ഇപ്പോൾ നിർദ്ദേശങ്ങൾ ലഭ്യമല്ല.",
      reviewed: false,
    },
    "receipt.common.selectYourself": {
      text: "{error} ട്രാൻസ്ക്രിപ്റ്റിലെ വാക്കുകൾ നിങ്ങൾ തന്നെ തിരഞ്ഞെടുക്കുക.",
      reviewed: false,
    },
    "receipt.common.useWords": {
      text: "തിരഞ്ഞെടുത്ത വാക്കുകൾ ഉപയോഗിക്കുക",
      reviewed: false,
    },
    "receipt.common.remove": { text: "നീക്കുക", reviewed: false },
    "receipt.common.useWordsFor": {
      text: "{label} എന്നതിന് തിരഞ്ഞെടുത്ത വാക്കുകൾ ഉപയോഗിക്കുക",
      reviewed: false,
    },
    "receipt.common.removeWordsFor": {
      text: "{label} എന്നതിനുള്ള വാക്കുകൾ നീക്കുക",
      reviewed: false,
    },
    "receipt.common.notSpecified": {
      text: "വ്യക്തമാക്കിയിട്ടില്ല",
      reviewed: false,
    },
    "receipt.common.notSaid": { text: "പറഞ്ഞിട്ടില്ല", reviewed: false },
    "receipt.common.revision": {
      text: "പതിപ്പ് {rev} · {speaker}",
      reviewed: false,
    },
    "receipt.common.checkEachField": {
      text: "ഓരോ വിവരവും പരിശോധിക്കുക",
      reviewed: false,
    },
    "receipt.common.confirmSpeaker": {
      text: "സേവ് ചെയ്യുന്നതിന് മുമ്പ് ഇത് ആരാണ് പറഞ്ഞതെന്ന് ഉറപ്പാക്കുക",
      reviewed: false,
    },
    "receipt.common.couldntSave": {
      text: "സേവ് ചെയ്യാനായില്ല. ഒന്നും ചേർത്തില്ല.",
      reviewed: false,
    },
    "receipt.common.alreadySaved": {
      text: "ഇതിനകം പരിചരണ പദ്ധതിയിലുണ്ട്. രണ്ടുതവണ ചേർത്തിട്ടില്ല.",
      reviewed: false,
    },
    "receipt.common.openTranscript": {
      text: "ട്രാൻസ്ക്രിപ്റ്റ് തുറക്കുക",
      reviewed: false,
    },
    "receipt.common.reading": { text: "ട്രാൻസ്ക്രിപ്റ്റ് വായിക്കുന്നു", reviewed: false },
    "receipt.common.suggest": {
      text: "ട്രാൻസ്ക്രിപ്റ്റിൽ നിന്ന് നിർദ്ദേശിക്കുക",
      reviewed: false,
    },
    "receipt.common.careReceipt": { text: "പരിചരണ രസീത്", reviewed: false },
    "receipt.common.labelValue": { text: "{label}: {value}", reviewed: false },
    "receipt.common.chooseHowConfirm": {
      text: "ഇത് എങ്ങനെ ഉറപ്പാക്കിയെന്ന് തിരഞ്ഞെടുത്ത് ഓരോ വിവരവും പരിശോധിക്കുക.",
      reviewed: false,
    },
    "receipt.common.dropped": {
      one: "ട്രാൻസ്ക്രിപ്റ്റിന്റെ ഈ പതിപ്പുമായി ഉദ്ധരിച്ച വാക്കുകൾ യോജിക്കാത്തതിനാൽ 1 നിർദ്ദേശം ഒഴിവാക്കി.",
      other:
        "ട്രാൻസ്ക്രിപ്റ്റിന്റെ ഈ പതിപ്പുമായി ഉദ്ധരിച്ച വാക്കുകൾ യോജിക്കാത്തതിനാൽ {count} നിർദ്ദേശങ്ങൾ ഒഴിവാക്കി.",
      reviewed: false,
    },
    "receipt.common.unused": {
      one: "ഖണ്ഡിക {list} യിലെ ചില വാക്കുകൾ നിർദ്ദേശങ്ങൾക്ക് ഉപയോഗിച്ചില്ല (പിന്തുണയ്ക്കുന്ന നിർദ്ദേശമല്ല, അല്ലെങ്കിൽ ആപ്പിനോട് പറഞ്ഞ വാചകം). അത് നിങ്ങൾ തന്നെ വായിക്കുക.",
      other:
        "ഖണ്ഡികകൾ {list} യിലെ ചില വാക്കുകൾ നിർദ്ദേശങ്ങൾക്ക് ഉപയോഗിച്ചില്ല (പിന്തുണയ്ക്കുന്ന നിർദ്ദേശമല്ല, അല്ലെങ്കിൽ ആപ്പിനോട് പറഞ്ഞ വാചകം). അവ നിങ്ങൾ തന്നെ വായിക്കുക.",
      reviewed: false,
    },
    "receipt.method.legendVerify": {
      text: "ഇത് എങ്ങനെ പരിശോധിച്ചു?",
      reviewed: false,
    },
    "receipt.method.legendConfirm": {
      text: "ഇത് എങ്ങനെ ഉറപ്പാക്കി?",
      reviewed: false,
    },
    "receipt.method.prescriptionShort": {
      text: "എഴുതിയ കുറിപ്പടിയുമായി ഒത്തുനോക്കി",
      reviewed: false,
    },
    "receipt.method.prescriptionLong": {
      text: "എഴുതിയ കുറിപ്പോ കുറിപ്പടിയോ നോക്കി ഞാൻ ഉറപ്പാക്കി",
      reviewed: false,
    },
    "receipt.method.clinician": {
      text: "ഡോക്ടർ എന്നോടൊപ്പം ഇത് ഉറപ്പാക്കി",
      reviewed: false,
    },
    "receipt.state.savedInVisits": {
      text: "സന്ദർശനങ്ങളിൽ സേവ് ചെയ്തു",
      reviewed: false,
    },
    "receipt.state.readyToSave": {
      text: "തയ്യാർ · സേവ് ചെയ്യാം",
      reviewed: false,
    },
    "receipt.state.needsConfirmation": {
      text: "ഉറപ്പാക്കേണ്ടതുണ്ട്",
      reviewed: false,
    },
    "receipt.state.needsVerification": {
      text: "പരിശോധന ആവശ്യമാണ്",
      reviewed: false,
    },
    "receipt.field.name": { text: "മരുന്നിന്റെ പേര്", reviewed: false },
    "receipt.field.strength": { text: "ശക്തി", reviewed: false },
    "receipt.field.dose": { text: "ഡോസ്", reviewed: false },
    "receipt.field.frequency": { text: "എത്ര തവണ", reviewed: false },
    "receipt.field.frequencyShort": { text: "ആവൃത്തി", reviewed: false },
    "receipt.field.weekday": { text: "ആഴ്ചയിലെ ദിവസം", reviewed: false },
    "receipt.field.mealTiming": { text: "ഭക്ഷണവുമായുള്ള സമയം", reviewed: false },
    "receipt.field.explicitTimes": { text: "സമയങ്ങൾ", reviewed: false },
    "receipt.field.startDate": { text: "തുടങ്ങുന്ന തീയതി", reviewed: false },
    "receipt.field.fuDate": { text: "തീയതി", reviewed: false },
    "receipt.field.fuTime": { text: "സമയം", reviewed: false },
    "receipt.field.fuFacility": { text: "സ്ഥലം", reviewed: false },
    "receipt.field.msMetric": { text: "എന്താണ് അളക്കേണ്ടത്", reviewed: false },
    "receipt.field.msTiming": { text: "എപ്പോൾ", reviewed: false },
    "receipt.missing.name": { text: "മരുന്നിന്റെ പേര്", reviewed: false },
    "receipt.missing.dose": { text: "ഡോസ്", reviewed: false },
    "receipt.missing.frequency": { text: "എത്ര തവണ", reviewed: false },
    "receipt.missing.weekday": { text: "ആഴ്ചയിലെ ദിവസം", reviewed: false },
    "receipt.missing.timing": { text: "സമയം", reviewed: false },
    "receipt.block.selectWords": {
      text: "{field}: ഇത് പറയുന്ന വാക്കുകൾ ട്രാൻസ്ക്രിപ്റ്റിൽ തിരഞ്ഞെടുക്കുക.",
      reviewed: false,
    },
    "receipt.block.doctorVerify": {
      text: "നിങ്ങൾ തിരഞ്ഞെടുത്ത ഖണ്ഡികകളെ ട്രാൻസ്ക്രിപ്റ്റിൽ ഡോക്ടർ എന്ന് ലേബൽ ചെയ്യുക. ഡോക്ടറുടെ നിർദ്ദേശങ്ങൾ മാത്രമേ ഉറപ്പാക്കാനാകൂ.",
      reviewed: false,
    },
    "receipt.block.doctorConfirm": {
      text: "നിങ്ങൾ തിരഞ്ഞെടുത്ത ഖണ്ഡികകളെ ട്രാൻസ്ക്രിപ്റ്റിൽ ഡോക്ടർ എന്ന് ലേബൽ ചെയ്യുക. ഡോക്ടറുടെ നിർദ്ദേശങ്ങൾ മാത്രമേ ഉറപ്പാക്കാനാകൂ.",
      reviewed: false,
    },
    "receipt.block.keepLimit": {
      text: "ഓരോ വിവരവും 200 അക്ഷരങ്ങളിൽ താഴെ നിർത്തുക.",
      reviewed: false,
    },
    "receipt.explain.attested": {
      text: "'വ്യക്തമാക്കിയിട്ടില്ല' എന്ന് അടയാളപ്പെടുത്തിയവ ഉൾപ്പെടെ ഓരോ വിവരവും പരിശോധിക്കുക.",
      reviewed: false,
    },
    "receipt.explain.medMissing": {
      text: "മരുന്നിന്റെ പേര്, ഡോസ്, എത്ര തവണ എന്നിവ നിർബന്ധമാണ്. ആഴ്ചയിലൊരിക്കലുള്ള മരുന്നിന് ദിവസവും വേണം.",
      reviewed: false,
    },
    "receipt.explain.twiceSlots": {
      text: "ദിവസം രണ്ടുതവണയ്ക്ക് കുറിപ്പടിയിലെ രണ്ട് സമയങ്ങൾ വേണം.",
      reviewed: false,
    },
    "receipt.explain.timesMatch": {
      text: "സമയങ്ങളുടെ എണ്ണം തവണകളുമായി യോജിക്കണം (ദിവസവും ആഴ്ചയിലും 1, ദിവസം രണ്ടുതവണ 2).",
      reviewed: false,
    },
    "receipt.explain.timingRequired": {
      text: "ഭക്ഷണവുമായുള്ള സമയമോ കുറിപ്പടിയിലെ സമയമോ ചേർക്കുക.",
      reviewed: false,
    },
    "receipt.explain.ambiguous": {
      text: "ഒരു വിവരം അവ്യക്തമാണ്. ഉറപ്പാക്കുന്നതിന് മുമ്പ് അത് ശരിയാക്കുക.",
      reviewed: false,
    },
    "receipt.explain.unsupported": {
      text: "ഈ ഷെഡ്യൂൾ പിന്തുണയ്ക്കുന്നില്ല. ഇത് തീർപ്പാക്കാതെ വെച്ച് ഡോക്ടറോട് ചോദിക്കുക.",
      reviewed: false,
    },
    "receipt.explain.doctorOnly": {
      text: "ഡോക്ടർ എന്ന് ലേബൽ ചെയ്ത വാചകത്തിന് മാത്രമേ നിർദ്ദേശം ഉറപ്പാക്കാനാകൂ.",
      reviewed: false,
    },
    "receipt.explain.staleText": {
      text: "തിരഞ്ഞെടുത്ത വാചകം ഇപ്പോൾ ട്രാൻസ്ക്രിപ്റ്റുമായി യോജിക്കുന്നില്ല. വീണ്ടും തിരഞ്ഞെടുക്കുക.",
      reviewed: false,
    },
    "receipt.explain.revisionChanged": {
      text: "ഇത് തിരഞ്ഞെടുത്ത ശേഷം ട്രാൻസ്ക്രിപ്റ്റ് മാറി. വാക്കുകൾ വീണ്ടും തിരഞ്ഞെടുക്കുക.",
      reviewed: false,
    },
    "receipt.explain.versionStale": {
      text: "ഈ പതിപ്പ് പഴയതാണ്. ഒന്നും മാറ്റിയിട്ടില്ല.",
      reviewed: false,
    },
    "receipt.explain.profileChanged": {
      text: "സജീവ പ്രൊഫൈൽ മാറി. ഒന്നും സേവ് ചെയ്തിട്ടില്ല.",
      reviewed: false,
    },
    "receipt.explain.medFallback": {
      text: "ഈ മരുന്ന് ഇതുവരെ ഉറപ്പാക്കാനായിട്ടില്ല. ഓരോ വിവരവും പരിശോധിക്കുക.",
      reviewed: false,
    },
    "receipt.explain.fuMissing": {
      text: "ഫോളോ-അപ്പ് തീയതി നിർബന്ധമാണ്.",
      reviewed: false,
    },
    "receipt.explain.fuRelative": {
      text: "തീയതി, കൺസൾട്ടേഷൻ തീയതിയും പറഞ്ഞ ഇടവേളയും ചേർന്നതുമായി യോജിക്കുന്നില്ല. രണ്ടും പരിശോധിക്കുക.",
      reviewed: false,
    },
    "receipt.explain.fuFallback": {
      text: "ഈ ഫോളോ-അപ്പ് ഇതുവരെ ഉറപ്പാക്കാനായിട്ടില്ല. ഓരോ വിവരവും പരിശോധിക്കുക.",
      reviewed: false,
    },
    "receipt.explain.msMissing": {
      text: "എന്ത് അളക്കണം, എത്ര തവണ എന്നിവ നിർബന്ധമാണ്.",
      reviewed: false,
    },
    "receipt.explain.msWeekly": {
      text: "ആഴ്ചയിലാഴ്ചയുള്ള അളവെടുപ്പ് ഇതുവരെ പിന്തുണയ്ക്കുന്നില്ല, കാരണം ആഴ്ചയിലെ ദിവസം രേഖപ്പെടുത്താനാവില്ല. ഇത് തീർപ്പാക്കാതെ വെച്ച് ഡോക്ടറോട് ചോദിക്കുക.",
      reviewed: false,
    },
    "receipt.explain.msFallback": {
      text: "ഈ അളവെടുപ്പ് ജോലി ഇതുവരെ ഉറപ്പാക്കാനായിട്ടില്ല. ഓരോ വിവരവും പരിശോധിക്കുക.",
      reviewed: false,
    },
    "receipt.explain.notePatient": {
      text: "ഇത് രോഗിയുടെ സ്വന്തം പ്രസ്താവനയായി സൂക്ഷിക്കാൻ ട്രാൻസ്ക്രിപ്റ്റിൽ ഈ ഖണ്ഡികയെ രോഗി എന്ന് ലേബൽ ചെയ്യുക.",
      reviewed: false,
    },
    "receipt.explain.noteOther": {
      text: "ഈ കുറിപ്പ് മറ്റൊരു പ്രൊഫൈലിന്റേതാണ്. ഒന്നും സേവ് ചെയ്തിട്ടില്ല.",
      reviewed: false,
    },
    "receipt.explain.noteFallback": {
      text: "ഈ കുറിപ്പ് സൂക്ഷിക്കാനായില്ല. ഒന്നും സേവ് ചെയ്തിട്ടില്ല.",
      reviewed: false,
    },
    "receipt.med.heading": { text: "പരിശോധിക്കേണ്ട മരുന്ന്", reviewed: false },
    "receipt.med.section": { text: "മരുന്ന്", reviewed: false },
    "receipt.med.possible": {
      text: "{count} സാധ്യതയുള്ള മരുന്നുകൾ",
      reviewed: false,
    },
    "receipt.med.inCarePlan": { text: "പരിചരണ പദ്ധതിയിൽ", reviewed: false },
    "receipt.med.checking": {
      text: "ട്രാൻസ്ക്രിപ്റ്റ് പരിശോധിക്കുന്നു…",
      reviewed: false,
    },
    "receipt.med.stillNeeded": { text: "ഇനിയും വേണ്ടത്: {list}", reviewed: false },
    "receipt.med.stillNeededFooter": {
      text: "ഇനിയും വേണ്ടത്: {list}.",
      reviewed: false,
    },
    "receipt.med.chooseOne": {
      text: "പരിശോധിക്കാൻ ഒന്ന് തിരഞ്ഞെടുക്കുക",
      reviewed: false,
    },
    "receipt.med.reviewOrAdd": {
      text: "ട്രാൻസ്ക്രിപ്റ്റിൽ നിന്ന് വിവരങ്ങൾ പരിശോധിക്കുകയോ ചേർക്കുകയോ ചെയ്യുക",
      reviewed: false,
    },
    "receipt.med.addMedicine": { text: "മരുന്ന് ചേർക്കുക", reviewed: false },
    "receipt.med.reviewMedicine": { text: "മരുന്ന് പരിശോധിക്കുക", reviewed: false },
    "receipt.med.noMedication": {
      text: "ഒരു മരുന്നും കണ്ടെത്തിയില്ല. വിവരങ്ങൾ നൽകി ട്രാൻസ്ക്രിപ്റ്റിലെ വാക്കുകളുമായി ബന്ധിപ്പിക്കാം.",
      reviewed: false,
    },
    "receipt.med.chooseToReview": {
      text: "പരിശോധിക്കാൻ ഒരു മരുന്ന് തിരഞ്ഞെടുക്കുക.",
      reviewed: false,
    },
    "receipt.med.suggestedCheck": {
      text: "ട്രാൻസ്ക്രിപ്റ്റിൽ നിന്ന് നിർദ്ദേശിച്ചത്. ഓരോ വിവരവും പരിശോധിക്കുക.",
      reviewed: false,
    },
    "receipt.med.unnamed": { text: "പേരില്ലാത്ത മരുന്ന് {n}", reviewed: false },
    "receipt.med.unclear": {
      text: "{field} ട്രാൻസ്ക്രിപ്റ്റിൽ വ്യക്തമല്ല ({quote}). അത് ശൂന്യമായി വിട്ടു. കുറിപ്പടി പരിശോധിക്കുക.",
      reviewed: false,
    },
    "receipt.med.editDetails": {
      text: "മരുന്നിന്റെ വിവരങ്ങൾ തിരുത്തുക",
      reviewed: false,
    },
    "receipt.med.enterMissing": {
      text: "ഇല്ലാത്ത വിവരങ്ങൾ നൽകി ട്രാൻസ്ക്രിപ്റ്റിലെ കൃത്യമായ വാക്കുകളുമായി ബന്ധിപ്പിക്കുക.",
      reviewed: false,
    },
    "receipt.med.nameLabel": {
      text: "മരുന്നിന്റെ പേര്, പറഞ്ഞതുപോലെ",
      reviewed: false,
    },
    "receipt.med.namePlaceholder": { text: "Metformin", reviewed: false },
    "receipt.med.strengthAmount": { text: "ശക്തിയുടെ അളവ്", reviewed: false },
    "receipt.med.strengthUnit": { text: "ശക്തിയുടെ യൂണിറ്റ്", reviewed: false },
    "receipt.med.unitMg": { text: "mg", reviewed: false },
    "receipt.med.unitTablet": { text: "tablet", reviewed: false },
    "receipt.med.doseEach": { text: "ഓരോ തവണയും ഡോസ്", reviewed: false },
    "receipt.med.doseAmount": { text: "ഡോസിന്റെ അളവ്", reviewed: false },
    "receipt.med.doseUnit": { text: "ഡോസിന്റെ യൂണിറ്റ്", reviewed: false },
    "receipt.med.withMeals": { text: "ഭക്ഷണത്തോടൊപ്പം", reviewed: false },
    "receipt.med.mealTimingAria": {
      text: "മുമ്പ്, ശേഷം അല്ലെങ്കിൽ ഒപ്പം",
      reviewed: false,
    },
    "receipt.med.mealAria": { text: "ഭക്ഷണം", reviewed: false },
    "receipt.med.clockTimes": {
      text: "സമയങ്ങൾ, നൽകിയിട്ടുണ്ടെങ്കിൽ",
      reviewed: false,
    },
    "receipt.med.startDate": {
      text: "തുടങ്ങുന്ന തീയതി, നൽകിയിട്ടുണ്ടെങ്കിൽ",
      reviewed: false,
    },
    "receipt.med.notStated": { text: "പറഞ്ഞിട്ടില്ല", reviewed: false },
    "receipt.med.inPlan": {
      text: "{name}-ന്റെ പരിചരണ പദ്ധതിയിൽ",
      reviewed: false,
    },
    "receipt.med.inThisProfile": {
      text: "ഈ പ്രൊഫൈലിന്റെ പരിചരണ പദ്ധതിയിൽ",
      reviewed: false,
    },
    "receipt.med.appearsNow": {
      text: "ഇത് ഇപ്പോൾ ഇന്നത്തെ പട്ടികയിലും മരുന്നുകളിലും കാണിക്കും.",
      reviewed: false,
    },
    "receipt.med.versionLine": {
      text: "പരിചരണ പദ്ധതിയിൽ · പതിപ്പ് {version}",
      reviewed: false,
    },
    "receipt.med.tickNote": {
      text: "കുറിപ്പടിയുമായി ഒത്തുനോക്കിയതിനോ ഡോക്ടർ ഉറപ്പാക്കിയതിനോ ശേഷം മാത്രം ഓരോ വിവരവും ടിക്ക് ചെയ്യുക.",
      reviewed: false,
    },
    "receipt.med.correctionWarn": {
      text: "ഇത് നിലവിലുള്ള മരുന്നിന്റെ തിരുത്താണ്. സേവ് ചെയ്യുമ്പോൾ പതിപ്പ് {next} ഉണ്ടാകും, പതിപ്പ് {applied} ഒഴിവാക്കും. ഓരോ വിവരവും വീണ്ടും പരിശോധിക്കുക.",
      reviewed: false,
    },
    "receipt.med.saveCorrection": {
      text: "തിരുത്ത് പതിപ്പ് {version} ആയി സേവ് ചെയ്യുക",
      reviewed: false,
    },
    "receipt.med.addToPlan": {
      text: "{name}-ന്റെ പരിചരണ പദ്ധതിയിൽ ചേർക്കുക",
      reviewed: false,
    },
    "receipt.med.addToThisPlan": {
      text: "ഈ പ്രൊഫൈലിന്റെ പരിചരണ പദ്ധതിയിൽ ചേർക്കുക",
      reviewed: false,
    },
    "receipt.med.correctThis": { text: "ഈ മരുന്ന് തിരുത്തുക", reviewed: false },
    "receipt.med.confirmFirst": {
      text: "ഓരോ വിവരവും ഉറപ്പാക്കി, ഇത് എങ്ങനെ പരിശോധിച്ചെന്ന് തിരഞ്ഞെടുത്ത ശേഷമേ ഈ മരുന്ന് ചേർക്കാവൂ.",
      reviewed: false,
    },
    "receipt.med.added": {
      text: "{name}-ന്റെ പരിചരണ പദ്ധതിയിൽ 1 മരുന്ന് ചേർത്തു.",
      reviewed: false,
    },
    "receipt.med.version": {
      text: "പതിപ്പ് {version} ഇപ്പോൾ സജീവമാണ്. പതിപ്പ് {prev} ചരിത്രത്തിൽ സൂക്ഷിച്ചു.",
      reviewed: false,
    },
    "receipt.med.problemFallback": {
      text: "മൂല്യങ്ങൾ പരിശോധിക്കുക: സംഖ്യകൾ പോസിറ്റീവ് ആയിരിക്കണം, സമയം 08:00 പോലെയാകണം.",
      reviewed: false,
    },
    "receipt.med.suggestedDetails": {
      text: "ട്രാൻസ്ക്രിപ്റ്റിൽ നിന്ന് നിർദ്ദേശിച്ചത്. ഓരോ വിവരവും പരിശോധിക്കുക.",
      reviewed: false,
    },
    "receipt.weekday.mon": { text: "തിങ്കൾ", reviewed: false },
    "receipt.weekday.tue": { text: "ചൊവ്വ", reviewed: false },
    "receipt.weekday.wed": { text: "ബുധൻ", reviewed: false },
    "receipt.weekday.thu": { text: "വ്യാഴം", reviewed: false },
    "receipt.weekday.fri": { text: "വെള്ളി", reviewed: false },
    "receipt.weekday.sat": { text: "ശനി", reviewed: false },
    "receipt.weekday.sun": { text: "ഞായർ", reviewed: false },
    "receipt.timing.before": { text: "മുമ്പ്", reviewed: false },
    "receipt.timing.after": { text: "ശേഷം", reviewed: false },
    "receipt.timing.with": { text: "ഒപ്പം", reviewed: false },
    "receipt.meal.breakfast": { text: "പ്രാതൽ", reviewed: false },
    "receipt.meal.lunch": { text: "ഉച്ചഭക്ഷണം", reviewed: false },
    "receipt.meal.dinner": { text: "അത്താഴം", reviewed: false },
    "receipt.meal.food": { text: "ഭക്ഷണം", reviewed: false },
    "receipt.freq.daily": { text: "ദിവസവും", reviewed: false },
    "receipt.freq.twice": { text: "ദിവസം രണ്ടുതവണ", reviewed: false },
    "receipt.freq.weekly": { text: "ആഴ്ചയിലൊരിക്കൽ", reviewed: false },
    "receipt.ms.heading": {
      text: "ഈ ട്രാൻസ്ക്രിപ്റ്റിൽ നിന്ന് ഒരു അളവെടുപ്പ് ജോലി ചേർക്കുക",
      reviewed: false,
    },
    "receipt.ms.hint": {
      text: "ഡോക്ടറുടെ സ്വന്തം വാക്കുകൾ ഉപയോഗിക്കുക. ഡോക്ടർ നൽകാത്ത യൂണിറ്റുകളും ലക്ഷ്യങ്ങളും ഒഴിവാക്കുക; Sva ഒരിക്കലും അവ നിറയ്ക്കില്ല.",
      reviewed: false,
    },
    "receipt.ms.timingLabel": {
      text: "എപ്പോൾ (ഡോക്ടർ പറഞ്ഞതുപോലെ, പറഞ്ഞിട്ടുണ്ടെങ്കിൽ)",
      reviewed: false,
    },
    "receipt.ms.timingPlaceholder": { text: "എല്ലാ രാവിലെയും", reviewed: false },
    "receipt.ms.added": {
      text: "{name}-ന്റെ പരിചരണ പദ്ധതിയിൽ അളവെടുപ്പ് ജോലി ചേർത്തു.",
      reviewed: false,
    },
    "receipt.ms.taskLine": { text: "അളവെടുപ്പ് ജോലി · {state}", reviewed: false },
    "receipt.ms.unitTarget": { text: "യൂണിറ്റും ലക്ഷ്യവും", reviewed: false },
    "receipt.ms.notGiven": { text: "കൺസൾട്ടേഷനിൽ നൽകിയിട്ടില്ല", reviewed: false },
    "receipt.ms.addTask": { text: "അളവെടുപ്പ് ജോലി ചേർക്കുക", reviewed: false },
    "receipt.ms.useWordsFor": {
      text: "അളവെടുപ്പിന് ({label}) തിരഞ്ഞെടുത്ത വാക്കുകൾ ഉപയോഗിക്കുക",
      reviewed: false,
    },
    "receipt.ms.removeWordsFor": {
      text: "അളവെടുപ്പിന് ({label}) ഉള്ള വാക്കുകൾ നീക്കുക",
      reviewed: false,
    },
    "receipt.fu.openTranscript": {
      text: "ട്രാൻസ്ക്രിപ്റ്റ് തുറന്ന് ഒരു ഖണ്ഡികയ്ക്കുള്ളിലെ വാക്കുകൾ തിരഞ്ഞെടുത്ത ശേഷം ബട്ടൺ വീണ്ടും അമർത്തുക.",
      reviewed: false,
    },
    "receipt.fu.saved": {
      text: "{name}-ന് ഫോളോ-അപ്പ് ഓർമ്മപ്പെടുത്തൽ സേവ് ചെയ്തു: {date}. ഇത് ബുക്കിംഗ് അല്ല.",
      reviewed: false,
    },
    "receipt.fu.alreadySaved": {
      text: "ഇതിനകം സേവ് ചെയ്തു. രണ്ടുതവണ ചേർത്തിട്ടില്ല.",
      reviewed: false,
    },
    "receipt.fu.heading": { text: "ഫോളോ-അപ്പ്", reviewed: false },
    "receipt.fu.dateNeeds": { text: "തീയതി വ്യക്തമാക്കേണ്ടതുണ്ട്", reviewed: false },
    "receipt.fu.checkDate": {
      text: "ഓർമ്മപ്പെടുത്തൽ സേവ് ചെയ്യുന്നതിന് മുമ്പ് തീയതി പരിശോധിക്കുക",
      reviewed: false,
    },
    "receipt.fu.openVisits": { text: "സന്ദർശനങ്ങൾ തുറക്കുക", reviewed: false },
    "receipt.fu.review": { text: "ഫോളോ-അപ്പ് പരിശോധിക്കുക", reviewed: false },
    "receipt.fu.addFromTranscript": {
      text: "ഈ ട്രാൻസ്ക്രിപ്റ്റിൽ നിന്ന് ഫോളോ-അപ്പ് ചേർക്കുക",
      reviewed: false,
    },
    "receipt.fu.hint": {
      text: "ഡോക്ടർ തിരിച്ചുവരാൻ പറഞ്ഞത് എപ്പോഴെന്ന് നൽകുക. ഓരോ വിവരത്തിനും ട്രാൻസ്ക്രിപ്റ്റിലെ കൃത്യമായ വാക്കുകൾ തിരഞ്ഞെടുക്കുക. ഇത് ഒരു ഓർമ്മപ്പെടുത്തലാണ്, ബുക്കിംഗ് അല്ല.",
      reviewed: false,
    },
    "receipt.fu.suggestedFrom": {
      text: "ട്രാൻസ്ക്രിപ്റ്റിൽ നിന്ന് നിർദ്ദേശിച്ചത്. ഇടവേളയോ ആഴ്ചദിവസമോ ആയി പറഞ്ഞ തീയതികൾ {date} ലെ കൺസൾട്ടേഷൻ മുതൽ കണക്കാക്കി. ഓരോ വിവരവും പരിശോധിക്കുക.",
      reviewed: false,
    },
    "receipt.fu.noneFound": {
      text: "ഫോളോ-അപ്പ് കണ്ടെത്തിയില്ല. ട്രാൻസ്ക്രിപ്റ്റിലെ വാക്കുകൾ നിങ്ങൾ തന്നെ തിരഞ്ഞെടുക്കുക.",
      reviewed: false,
    },
    "receipt.fu.unclear": {
      text: "{field} ട്രാൻസ്ക്രിപ്റ്റിൽ വ്യക്തമല്ല ({quote}). അത് ശൂന്യമായി വിട്ടു. എഴുതിയ കുറിപ്പ് പരിശോധിക്കുക അല്ലെങ്കിൽ ക്ലിനിക്കിനോട് ചോദിക്കുക.",
      reviewed: false,
    },
    "receipt.fu.howDate": { text: "തീയതി എങ്ങനെയാണ് പറഞ്ഞത്?", reviewed: false },
    "receipt.fu.intervalExample": {
      text: "ഇടവേളയായി, ഉദാഹരണത്തിന് “രണ്ടാഴ്ച കഴിഞ്ഞ്”",
      reviewed: false,
    },
    "receipt.fu.asDate": { text: "കലണ്ടർ തീയതിയായി", reviewed: false },
    "receipt.fu.interval": { text: "ഇടവേള", reviewed: false },
    "receipt.fu.intervalAmount": { text: "ഇടവേളയുടെ അളവ്", reviewed: false },
    "receipt.fu.intervalUnit": { text: "ഇടവേളയുടെ യൂണിറ്റ്", reviewed: false },
    "receipt.unit.days": { text: "ദിവസം", reviewed: false },
    "receipt.unit.weeks": { text: "ആഴ്ച", reviewed: false },
    "receipt.fu.consultDate": { text: "കൺസൾട്ടേഷൻ തീയതി", reviewed: false },
    "receipt.fu.intervalNote": {
      text: "ഇടവേള ഈ തീയതി മുതൽ {tz} സമയമേഖലയിലെ കലണ്ടർ ദിവസങ്ങളായി കണക്കാക്കുന്നു. ട്രാൻസ്ക്രിപ്റ്റ് പിന്നീട് ടൈപ്പ് ചെയ്തതാണെങ്കിൽ ഇത് മാറ്റുക.",
      reviewed: false,
    },
    "receipt.fu.followUpDate": { text: "ഫോളോ-അപ്പ് തീയതി", reviewed: false },
    "receipt.fu.relative": {
      text: "{consultDate} മുതൽ {amount} {unit} കഴിഞ്ഞ് {date}.",
      reviewed: false,
    },
    "receipt.fu.timeOnly": {
      text: "സമയം (ഡോക്ടർ നൽകിയിട്ടുണ്ടെങ്കിൽ മാത്രം)",
      reviewed: false,
    },
    "receipt.fu.placeOnly": {
      text: "സ്ഥലം (പറഞ്ഞിട്ടുണ്ടെങ്കിൽ മാത്രം)",
      reviewed: false,
    },
    "receipt.fu.dateOnlyNote": { text: "(തീയതി മാത്രം)", reviewed: false },
    "receipt.fu.problemFallback": {
      text: "മൂല്യങ്ങൾ പരിശോധിക്കുക: സമയം 10:30 പോലെയാകണം.",
      reviewed: false,
    },
    "receipt.fu.reminderLine": {
      text: "ഫോളോ-അപ്പ് ഓർമ്മപ്പെടുത്തൽ · {state}",
      reviewed: false,
    },
    "receipt.fu.saveReminder": {
      text: "ഫോളോ-അപ്പ് ഓർമ്മപ്പെടുത്തൽ സേവ് ചെയ്യുക",
      reviewed: false,
    },
    "receipt.fu.useWordsFor": {
      text: "ഫോളോ-അപ്പിന്റെ ({label}) തിരഞ്ഞെടുത്ത വാക്കുകൾ ഉപയോഗിക്കുക",
      reviewed: false,
    },
    "receipt.fu.removeWordsFor": {
      text: "ഫോളോ-അപ്പിന്റെ ({label}) വാക്കുകൾ നീക്കുക",
      reviewed: false,
    },
    "receipt.note.kept": {
      text: "കുറിപ്പ് പരിശോധനയ്ക്കായി സൂക്ഷിച്ചു. പരിചരണ പദ്ധതിയിൽ ഒന്നും ചേർത്തിട്ടില്ല.",
      reviewed: false,
    },
    "receipt.note.alreadyKept": {
      text: "ഈ കുറിപ്പ് നേരത്തെ സൂക്ഷിച്ചതാണ്. രണ്ടുതവണ സേവ് ചെയ്തിട്ടില്ല.",
      reviewed: false,
    },
    "receipt.note.couldntKeep": {
      text: "സേവ് ചെയ്യാനായില്ല. ഒന്നും സൂക്ഷിച്ചില്ല.",
      reviewed: false,
    },
    "receipt.note.heading": {
      text: "ഈ ട്രാൻസ്ക്രിപ്റ്റിൽ നിന്ന് ഒരു കുറിപ്പ് സൂക്ഷിക്കുക",
      reviewed: false,
    },
    "receipt.note.hint": {
      text: "ജീവിതശൈലി ഉപദേശം, രോഗി പറഞ്ഞ കാര്യം, അല്ലെങ്കിൽ വ്യക്തമല്ലാത്ത നിർദ്ദേശം എന്നിവയ്ക്ക്. നിങ്ങൾ തിരഞ്ഞെടുക്കുന്ന കൃത്യമായ വാക്കുകൾ കുറിപ്പ് സൂക്ഷിക്കും. {safe}",
      reviewed: false,
    },
    "receipt.note.safe": {
      text: "കുറിപ്പുകൾ പരിചരണ പദ്ധതി ഒരിക്കലും മാറ്റില്ല. അവ മരുന്ന് ഷെഡ്യൂൾ ചെയ്യുകയോ ഓർമ്മപ്പെടുത്തൽ വെക്കുകയോ ഡോസ് രേഖപ്പെടുത്തുകയോ ചെയ്യില്ല.",
      reviewed: false,
    },
    "receipt.note.wordsLabel": {
      text: "ട്രാൻസ്ക്രിപ്റ്റിലെ വാക്കുകൾ",
      reviewed: false,
    },
    "receipt.note.kindQuestion": {
      text: "ഇത് ഏത് തരം കുറിപ്പാണ്?",
      reviewed: false,
    },
    "receipt.note.label": { text: "കുറിപ്പ്", reviewed: false },
    "receipt.note.kindNotChosen": {
      text: "തരം തിരഞ്ഞെടുത്തിട്ടില്ല",
      reviewed: false,
    },
    "receipt.note.keptNotAdded": {
      text: "പരിശോധനയ്ക്കായി സൂക്ഷിച്ചു, പരിചരണ പദ്ധതിയിൽ ചേർത്തിട്ടില്ല",
      reviewed: false,
    },
    "receipt.note.keepNote": { text: "കുറിപ്പ് സൂക്ഷിക്കുക", reviewed: false },
    "receipt.note.keptList": {
      text: "പരിശോധനയ്ക്കായി സൂക്ഷിച്ച കുറിപ്പുകൾ",
      reviewed: false,
    },
    "receipt.note.keptBadge": { text: "പരിശോധനയ്ക്കായി സൂക്ഷിച്ചു", reviewed: false },
    "receipt.note.selectButton": {
      text: "ട്രാൻസ്ക്രിപ്റ്റിലെ കൃത്യമായ വാക്കുകൾ തിരഞ്ഞെടുക്കുക, തുടർന്ന് തിരഞ്ഞെടുത്ത വാക്കുകൾ ഉപയോഗിക്കുക അമർത്തുക.",
      reviewed: false,
    },
    "receipt.note.maxChars": {
      text: "ഒരു കുറിപ്പിന് {max} അക്ഷരങ്ങളോ അതിൽ കുറവോ തിരഞ്ഞെടുക്കുക.",
      reviewed: false,
    },
    "receipt.note.chooseKind": {
      text: "ഇത് ഏത് തരം കുറിപ്പാണെന്ന് തിരഞ്ഞെടുക്കുക.",
      reviewed: false,
    },
    "receipt.note.useWordsAria": {
      text: "ഈ കുറിപ്പിന് തിരഞ്ഞെടുത്ത വാക്കുകൾ ഉപയോഗിക്കുക",
      reviewed: false,
    },
    "receipt.note.removeWordsAria": {
      text: "ഈ കുറിപ്പിനുള്ള വാക്കുകൾ നീക്കുക",
      reviewed: false,
    },
    "receipt.noteKind.lifestyle": { text: "ജീവിതശൈലി ഉപദേശം", reviewed: false },
    "receipt.noteKind.patient_statement": {
      text: "രോഗിയുടെ സ്വന്തം പ്രസ്താവന",
      reviewed: false,
    },
    "receipt.noteKind.uncertain": {
      text: "വ്യക്തമല്ലാത്ത അല്ലെങ്കിൽ തീരാത്ത നിർദ്ദേശം",
      reviewed: false,
    },
    "receipt.read.loading": {
      text: "Ayu-യുടെ ശബ്ദം തയ്യാറാക്കുന്നു.",
      reviewed: false,
    },
    "receipt.read.playing": {
      text: "Ayu ഈ നിർദ്ദേശം ഉറക്കെ വായിക്കുന്നു.",
      reviewed: false,
    },
    "receipt.read.stop": { text: "നിർത്തുക", reviewed: false },
    "receipt.read.play": { text: "പ്ലേ ചെയ്യുക", reviewed: false },
    "receipt.read.again": { text: "വീണ്ടും ഉറക്കെ വായിക്കുക", reviewed: false },
    "receipt.read.readAloud": { text: "ഉറക്കെ വായിക്കുക", reviewed: false },
    "receipt.read.hintNamed": {
      text: "ഉറക്കെ വായിക്കുന്നത് പരിശോധനയല്ല. താഴെയുള്ള ഓരോ വിവരവും പരിശോധിക്കുക.",
      reviewed: false,
    },
    "receipt.read.hintNoName": {
      text: "ഉറക്കെ വായിക്കാൻ മരുന്നിന്റെ പേര് ചേർക്കുക.",
      reviewed: false,
    },
    "receipt.read.changed": {
      text: "ഉറക്കെ വായിച്ചതിന് ശേഷം മാറ്റം വന്നു. വീണ്ടും വായിക്കുക.",
      reviewed: false,
    },
  },
  hi: {
    "receipt.title": { text: "समीक्षा", reviewed: false },
    "receipt.common.selectInParagraph": {
      text: "ऊपर दिए गए ट्रांसक्रिप्ट के एक पैराग्राफ़ के अंदर के शब्द चुनें, फिर बटन दोबारा दबाएँ।",
      reviewed: false,
    },
    "receipt.common.suggestUnavailable": {
      text: "अभी सुझाव उपलब्ध नहीं हैं।",
      reviewed: false,
    },
    "receipt.common.selectYourself": {
      text: "{error} ट्रांसक्रिप्ट के शब्द खुद चुनें।",
      reviewed: false,
    },
    "receipt.common.useWords": { text: "चुने गए शब्द इस्तेमाल करें", reviewed: false },
    "receipt.common.remove": { text: "हटाएँ", reviewed: false },
    "receipt.common.useWordsFor": {
      text: "{label} के लिए चुने गए शब्द इस्तेमाल करें",
      reviewed: false,
    },
    "receipt.common.removeWordsFor": {
      text: "{label} के लिए शब्द हटाएँ",
      reviewed: false,
    },
    "receipt.common.notSpecified": { text: "बताया नहीं गया", reviewed: false },
    "receipt.common.notSaid": { text: "कहा नहीं गया", reviewed: false },
    "receipt.common.revision": {
      text: "संशोधन {rev} · {speaker}",
      reviewed: false,
    },
    "receipt.common.checkEachField": {
      text: "हर जानकारी जाँचें",
      reviewed: false,
    },
    "receipt.common.confirmSpeaker": {
      text: "सेव करने से पहले पक्का करें कि यह किसने कहा",
      reviewed: false,
    },
    "receipt.common.couldntSave": {
      text: "सेव नहीं हो सका। कुछ नहीं जोड़ा गया।",
      reviewed: false,
    },
    "receipt.common.alreadySaved": {
      text: "यह पहले से देखभाल योजना में है। दोबारा नहीं जोड़ा गया।",
      reviewed: false,
    },
    "receipt.common.openTranscript": { text: "ट्रांसक्रिप्ट खोलें", reviewed: false },
    "receipt.common.reading": {
      text: "ट्रांसक्रिप्ट पढ़ा जा रहा है",
      reviewed: false,
    },
    "receipt.common.suggest": { text: "ट्रांसक्रिप्ट से सुझाएँ", reviewed: false },
    "receipt.common.careReceipt": { text: "देखभाल रसीद", reviewed: false },
    "receipt.common.labelValue": { text: "{label}: {value}", reviewed: false },
    "receipt.common.chooseHowConfirm": {
      text: "इसे कैसे पक्का किया, यह चुनें और हर जानकारी जाँचें।",
      reviewed: false,
    },
    "receipt.common.dropped": {
      one: "ट्रांसक्रिप्ट के इस संस्करण से उद्धृत शब्द मेल नहीं खाते, इसलिए 1 सुझाव छोड़ा गया।",
      other:
        "ट्रांसक्रिप्ट के इस संस्करण से उद्धृत शब्द मेल नहीं खाते, इसलिए {count} सुझाव छोड़े गए।",
      reviewed: false,
    },
    "receipt.common.unused": {
      one: "पैराग्राफ़ {list} के कुछ शब्द सुझावों के लिए इस्तेमाल नहीं हुए (समर्थित निर्देश नहीं है, या ऐप को कहा गया पाठ है)। इसे खुद पढ़ें।",
      other:
        "पैराग्राफ़ {list} के कुछ शब्द सुझावों के लिए इस्तेमाल नहीं हुए (समर्थित निर्देश नहीं है, या ऐप को कहा गया पाठ है)। इन्हें खुद पढ़ें।",
      reviewed: false,
    },
    "receipt.method.legendVerify": { text: "इसे कैसे जाँचा?", reviewed: false },
    "receipt.method.legendConfirm": {
      text: "इसे कैसे पक्का किया?",
      reviewed: false,
    },
    "receipt.method.prescriptionShort": {
      text: "लिखे हुए नुस्खे से मिलान किया",
      reviewed: false,
    },
    "receipt.method.prescriptionLong": {
      text: "मैंने लिखे हुए नोट या नुस्खे से मिलान किया",
      reviewed: false,
    },
    "receipt.method.clinician": {
      text: "डॉक्टर ने मेरे साथ इसकी पुष्टि की",
      reviewed: false,
    },
    "receipt.state.savedInVisits": {
      text: "विज़िट में सहेजा गया",
      reviewed: false,
    },
    "receipt.state.readyToSave": {
      text: "तैयार · सहेजा जा सकता है",
      reviewed: false,
    },
    "receipt.state.needsConfirmation": { text: "पुष्टि ज़रूरी है", reviewed: false },
    "receipt.state.needsVerification": { text: "जाँच ज़रूरी है", reviewed: false },
    "receipt.field.name": { text: "दवा का नाम", reviewed: false },
    "receipt.field.strength": { text: "ताकत", reviewed: false },
    "receipt.field.dose": { text: "खुराक", reviewed: false },
    "receipt.field.frequency": { text: "कितनी बार", reviewed: false },
    "receipt.field.frequencyShort": { text: "आवृत्ति", reviewed: false },
    "receipt.field.weekday": { text: "हफ़्ते का दिन", reviewed: false },
    "receipt.field.mealTiming": { text: "खाने के साथ का समय", reviewed: false },
    "receipt.field.explicitTimes": { text: "घड़ी का समय", reviewed: false },
    "receipt.field.startDate": { text: "शुरू होने की तारीख", reviewed: false },
    "receipt.field.fuDate": { text: "तारीख", reviewed: false },
    "receipt.field.fuTime": { text: "समय", reviewed: false },
    "receipt.field.fuFacility": { text: "जगह", reviewed: false },
    "receipt.field.msMetric": { text: "क्या मापना है", reviewed: false },
    "receipt.field.msTiming": { text: "कब", reviewed: false },
    "receipt.missing.name": { text: "दवा का नाम", reviewed: false },
    "receipt.missing.dose": { text: "खुराक", reviewed: false },
    "receipt.missing.frequency": { text: "कितनी बार", reviewed: false },
    "receipt.missing.weekday": { text: "हफ़्ते का दिन", reviewed: false },
    "receipt.missing.timing": { text: "समय", reviewed: false },
    "receipt.block.selectWords": {
      text: "{field}: ट्रांसक्रिप्ट में वे शब्द चुनें जो यह कहते हैं।",
      reviewed: false,
    },
    "receipt.block.doctorVerify": {
      text: "आपने जो पैराग्राफ़ चुने हैं, उन्हें ट्रांसक्रिप्ट में डॉक्टर के रूप में चिह्नित करें। केवल डॉक्टर के निर्देशों की जाँच हो सकती है।",
      reviewed: false,
    },
    "receipt.block.doctorConfirm": {
      text: "आपने जो पैराग्राफ़ चुने हैं, उन्हें ट्रांसक्रिप्ट में डॉक्टर के रूप में चिह्नित करें। केवल डॉक्टर के निर्देशों की पुष्टि हो सकती है।",
      reviewed: false,
    },
    "receipt.block.keepLimit": {
      text: "हर मान 200 अक्षरों से कम रखें।",
      reviewed: false,
    },
    "receipt.explain.attested": {
      text: "'बताया नहीं गया' चिह्नित जानकारी समेत हर जानकारी जाँचें।",
      reviewed: false,
    },
    "receipt.explain.medMissing": {
      text: "दवा का नाम, खुराक और कितनी बार, ये ज़रूरी हैं। हफ़्ते में एक बार वाली दवा के लिए दिन भी चाहिए।",
      reviewed: false,
    },
    "receipt.explain.twiceSlots": {
      text: "दिन में दो बार के लिए नुस्खे के दो समय चाहिए।",
      reviewed: false,
    },
    "receipt.explain.timesMatch": {
      text: "समय की संख्या बार से मेल खानी चाहिए (रोज़ या हफ़्ते में 1, दिन में दो बार 2)।",
      reviewed: false,
    },
    "receipt.explain.timingRequired": {
      text: "खाने के साथ का समय या नुस्खे का समय जोड़ें।",
      reviewed: false,
    },
    "receipt.explain.ambiguous": {
      text: "एक जानकारी अस्पष्ट है। पक्का करने से पहले उसे सुधारें।",
      reviewed: false,
    },
    "receipt.explain.unsupported": {
      text: "यह समय-सारणी समर्थित नहीं है। इसे लंबित रखें और डॉक्टर से पूछें।",
      reviewed: false,
    },
    "receipt.explain.doctorOnly": {
      text: "केवल डॉक्टर के रूप में चिह्नित पाठ ही किसी निर्देश की पुष्टि कर सकता है।",
      reviewed: false,
    },
    "receipt.explain.staleText": {
      text: "चुना गया पाठ अब ट्रांसक्रिप्ट से मेल नहीं खाता। उसे फिर से चुनें।",
      reviewed: false,
    },
    "receipt.explain.revisionChanged": {
      text: "चुनने के बाद ट्रांसक्रिप्ट बदल गया। शब्द फिर से चुनें।",
      reviewed: false,
    },
    "receipt.explain.versionStale": {
      text: "यह संस्करण पुराना है। कुछ नहीं बदला गया।",
      reviewed: false,
    },
    "receipt.explain.profileChanged": {
      text: "सक्रिय प्रोफ़ाइल बदल गई। कुछ सहेजा नहीं गया।",
      reviewed: false,
    },
    "receipt.explain.medFallback": {
      text: "यह दवा अभी पक्की नहीं हो सकती। हर जानकारी जाँचें।",
      reviewed: false,
    },
    "receipt.explain.fuMissing": {
      text: "फ़ॉलो-अप की तारीख ज़रूरी है।",
      reviewed: false,
    },
    "receipt.explain.fuRelative": {
      text: "तारीख, परामर्श की तारीख और बताए गए अंतराल के जोड़ से मेल नहीं खाती। दोनों जाँचें।",
      reviewed: false,
    },
    "receipt.explain.fuFallback": {
      text: "यह फ़ॉलो-अप अभी पक्का नहीं हो सकता। हर जानकारी जाँचें।",
      reviewed: false,
    },
    "receipt.explain.msMissing": {
      text: "क्या मापना है और कितनी बार, ये ज़रूरी हैं।",
      reviewed: false,
    },
    "receipt.explain.msWeekly": {
      text: "हफ़्ते में एक बार वाले मापन कार्य अभी समर्थित नहीं हैं, क्योंकि हफ़्ते का दिन दर्ज नहीं हो सकता। इसे लंबित रखें और डॉक्टर से पूछें।",
      reviewed: false,
    },
    "receipt.explain.msFallback": {
      text: "यह मापन कार्य अभी पक्का नहीं हो सकता। हर जानकारी जाँचें।",
      reviewed: false,
    },
    "receipt.explain.notePatient": {
      text: "इसे मरीज़ के अपने कथन के रूप में रखने के लिए ट्रांसक्रिप्ट में इस पैराग्राफ़ को मरीज़ के रूप में चिह्नित करें।",
      reviewed: false,
    },
    "receipt.explain.noteOther": {
      text: "यह नोट किसी दूसरी प्रोफ़ाइल का है। कुछ सहेजा नहीं गया।",
      reviewed: false,
    },
    "receipt.explain.noteFallback": {
      text: "यह नोट नहीं रखा जा सका। कुछ सहेजा नहीं गया।",
      reviewed: false,
    },
    "receipt.med.heading": { text: "जाँचने वाली दवा", reviewed: false },
    "receipt.med.section": { text: "दवा", reviewed: false },
    "receipt.med.possible": { text: "{count} संभावित दवाएँ", reviewed: false },
    "receipt.med.inCarePlan": { text: "देखभाल योजना में", reviewed: false },
    "receipt.med.checking": {
      text: "ट्रांसक्रिप्ट जाँचा जा रहा है…",
      reviewed: false,
    },
    "receipt.med.stillNeeded": { text: "अभी ज़रूरी: {list}", reviewed: false },
    "receipt.med.stillNeededFooter": {
      text: "अभी ज़रूरी: {list}।",
      reviewed: false,
    },
    "receipt.med.chooseOne": { text: "जाँचने के लिए एक चुनें", reviewed: false },
    "receipt.med.reviewOrAdd": {
      text: "ट्रांसक्रिप्ट से विवरण देखें या जोड़ें",
      reviewed: false,
    },
    "receipt.med.addMedicine": { text: "दवा जोड़ें", reviewed: false },
    "receipt.med.reviewMedicine": { text: "दवा देखें", reviewed: false },
    "receipt.med.noMedication": {
      text: "कोई दवा नहीं मिली। आप विवरण लिख सकते हैं और ट्रांसक्रिप्ट के शब्द जोड़ सकते हैं।",
      reviewed: false,
    },
    "receipt.med.chooseToReview": {
      text: "जाँचने के लिए एक दवा चुनें।",
      reviewed: false,
    },
    "receipt.med.suggestedCheck": {
      text: "ट्रांसक्रिप्ट से सुझाया गया। हर जानकारी जाँचें।",
      reviewed: false,
    },
    "receipt.med.unnamed": { text: "बिना नाम की दवा {n}", reviewed: false },
    "receipt.med.unclear": {
      text: "{field} ट्रांसक्रिप्ट में अस्पष्ट है ({quote})। उसे खाली छोड़ा गया। नुस्खा जाँचें।",
      reviewed: false,
    },
    "receipt.med.editDetails": { text: "दवा का विवरण बदलें", reviewed: false },
    "receipt.med.enterMissing": {
      text: "छूटे हुए विवरण भरें और ट्रांसक्रिप्ट के सटीक शब्द जोड़ें।",
      reviewed: false,
    },
    "receipt.med.nameLabel": {
      text: "दवा का नाम, जैसा कहा गया",
      reviewed: false,
    },
    "receipt.med.namePlaceholder": { text: "Metformin", reviewed: false },
    "receipt.med.strengthAmount": { text: "ताकत की मात्रा", reviewed: false },
    "receipt.med.strengthUnit": { text: "ताकत की यूनिट", reviewed: false },
    "receipt.med.unitMg": { text: "mg", reviewed: false },
    "receipt.med.unitTablet": { text: "tablet", reviewed: false },
    "receipt.med.doseEach": { text: "हर बार की खुराक", reviewed: false },
    "receipt.med.doseAmount": { text: "खुराक की मात्रा", reviewed: false },
    "receipt.med.doseUnit": { text: "खुराक की यूनिट", reviewed: false },
    "receipt.med.withMeals": { text: "खाने के साथ", reviewed: false },
    "receipt.med.mealTimingAria": {
      text: "पहले, बाद में या साथ",
      reviewed: false,
    },
    "receipt.med.mealAria": { text: "भोजन", reviewed: false },
    "receipt.med.clockTimes": {
      text: "घड़ी का समय, अगर दिया गया हो",
      reviewed: false,
    },
    "receipt.med.startDate": {
      text: "शुरू होने की तारीख, अगर दी गई हो",
      reviewed: false,
    },
    "receipt.med.notStated": { text: "बताया नहीं गया", reviewed: false },
    "receipt.med.inPlan": { text: "{name} की देखभाल योजना में", reviewed: false },
    "receipt.med.inThisProfile": {
      text: "इस प्रोफ़ाइल की देखभाल योजना में",
      reviewed: false,
    },
    "receipt.med.appearsNow": {
      text: "यह अब आज और दवाइयों में दिखेगा।",
      reviewed: false,
    },
    "receipt.med.versionLine": {
      text: "देखभाल योजना में · संस्करण {version}",
      reviewed: false,
    },
    "receipt.med.tickNote": {
      text: "नुस्खे से मिलान करने या डॉक्टर की पुष्टि के बाद ही हर मान पर निशान लगाएँ।",
      reviewed: false,
    },
    "receipt.med.correctionWarn": {
      text: "यह लागू दवा में सुधार है। सहेजने पर संस्करण {next} बनेगा और संस्करण {applied} हटेगा। हर जानकारी फिर से जाँचें।",
      reviewed: false,
    },
    "receipt.med.saveCorrection": {
      text: "सुधार को संस्करण {version} के रूप में सहेजें",
      reviewed: false,
    },
    "receipt.med.addToPlan": {
      text: "{name} की देखभाल योजना में जोड़ें",
      reviewed: false,
    },
    "receipt.med.addToThisPlan": {
      text: "इस प्रोफ़ाइल की देखभाल योजना में जोड़ें",
      reviewed: false,
    },
    "receipt.med.correctThis": { text: "यह दवा सुधारें", reviewed: false },
    "receipt.med.confirmFirst": {
      text: "हर जानकारी पक्की करें, और यह दवा जोड़ने से पहले चुनें कि इसे कैसे जाँचा गया।",
      reviewed: false,
    },
    "receipt.med.added": {
      text: "{name} की देखभाल योजना में 1 दवा जोड़ी गई।",
      reviewed: false,
    },
    "receipt.med.version": {
      text: "संस्करण {version} अब सक्रिय है। संस्करण {prev} इतिहास में रखा गया है।",
      reviewed: false,
    },
    "receipt.med.problemFallback": {
      text: "मान जाँचें: संख्याएँ धनात्मक होनी चाहिए, समय 08:00 जैसा हो।",
      reviewed: false,
    },
    "receipt.med.suggestedDetails": {
      text: "ट्रांसक्रिप्ट से सुझाया गया। हर जानकारी जाँचें।",
      reviewed: false,
    },
    "receipt.weekday.mon": { text: "सोम", reviewed: false },
    "receipt.weekday.tue": { text: "मंगल", reviewed: false },
    "receipt.weekday.wed": { text: "बुध", reviewed: false },
    "receipt.weekday.thu": { text: "गुरु", reviewed: false },
    "receipt.weekday.fri": { text: "शुक्र", reviewed: false },
    "receipt.weekday.sat": { text: "शनि", reviewed: false },
    "receipt.weekday.sun": { text: "रवि", reviewed: false },
    "receipt.timing.before": { text: "पहले", reviewed: false },
    "receipt.timing.after": { text: "बाद में", reviewed: false },
    "receipt.timing.with": { text: "साथ", reviewed: false },
    "receipt.meal.breakfast": { text: "नाश्ता", reviewed: false },
    "receipt.meal.lunch": { text: "दोपहर का खाना", reviewed: false },
    "receipt.meal.dinner": { text: "रात का खाना", reviewed: false },
    "receipt.meal.food": { text: "खाना", reviewed: false },
    "receipt.freq.daily": { text: "रोज़", reviewed: false },
    "receipt.freq.twice": { text: "दिन में दो बार", reviewed: false },
    "receipt.freq.weekly": { text: "हफ़्ते में एक बार", reviewed: false },
    "receipt.ms.heading": {
      text: "इस ट्रांसक्रिप्ट से मापन कार्य जोड़ें",
      reviewed: false,
    },
    "receipt.ms.hint": {
      text: "डॉक्टर के अपने शब्द इस्तेमाल करें। जो यूनिट या लक्ष्य डॉक्टर ने नहीं बताए, उन्हें छोड़ दें; Sva उन्हें कभी नहीं भरता।",
      reviewed: false,
    },
    "receipt.ms.timingLabel": {
      text: "कब (जैसा डॉक्टर ने कहा, अगर बताया गया हो)",
      reviewed: false,
    },
    "receipt.ms.timingPlaceholder": { text: "हर सुबह", reviewed: false },
    "receipt.ms.added": {
      text: "{name} की देखभाल योजना में मापन कार्य जोड़ा गया।",
      reviewed: false,
    },
    "receipt.ms.taskLine": { text: "मापन कार्य · {state}", reviewed: false },
    "receipt.ms.unitTarget": { text: "यूनिट और लक्ष्य", reviewed: false },
    "receipt.ms.notGiven": { text: "परामर्श में नहीं दिया गया", reviewed: false },
    "receipt.ms.addTask": { text: "मापन कार्य जोड़ें", reviewed: false },
    "receipt.ms.useWordsFor": {
      text: "मापन ({label}) के लिए चुने गए शब्द इस्तेमाल करें",
      reviewed: false,
    },
    "receipt.ms.removeWordsFor": {
      text: "मापन ({label}) के लिए शब्द हटाएँ",
      reviewed: false,
    },
    "receipt.fu.openTranscript": {
      text: "ट्रांसक्रिप्ट खोलें, एक पैराग्राफ़ के अंदर के शब्द चुनें, फिर बटन दोबारा दबाएँ।",
      reviewed: false,
    },
    "receipt.fu.saved": {
      text: "{name} के लिए फ़ॉलो-अप रिमाइंडर सहेजा गया: {date}। यह बुकिंग नहीं है।",
      reviewed: false,
    },
    "receipt.fu.alreadySaved": {
      text: "पहले से सहेजा गया है। दोबारा नहीं जोड़ा गया।",
      reviewed: false,
    },
    "receipt.fu.heading": { text: "फ़ॉलो-अप", reviewed: false },
    "receipt.fu.dateNeeds": { text: "तारीख स्पष्ट करनी होगी", reviewed: false },
    "receipt.fu.checkDate": {
      text: "रिमाइंडर सहेजने से पहले तारीख जाँचें",
      reviewed: false,
    },
    "receipt.fu.openVisits": { text: "विज़िट खोलें", reviewed: false },
    "receipt.fu.review": { text: "फ़ॉलो-अप देखें", reviewed: false },
    "receipt.fu.addFromTranscript": {
      text: "इस ट्रांसक्रिप्ट से फ़ॉलो-अप जोड़ें",
      reviewed: false,
    },
    "receipt.fu.hint": {
      text: "डॉक्टर ने कब वापस आने को कहा, वह दर्ज करें। हर जानकारी के लिए ट्रांसक्रिप्ट के सटीक शब्द चुनें। इससे रिमाइंडर सहेजा जाता है, बुकिंग नहीं।",
      reviewed: false,
    },
    "receipt.fu.suggestedFrom": {
      text: "ट्रांसक्रिप्ट से सुझाया गया। अंतराल या हफ़्ते के दिन के रूप में बताई गई तारीखें {date} के परामर्श से गिनी गईं। हर जानकारी जाँचें।",
      reviewed: false,
    },
    "receipt.fu.noneFound": {
      text: "कोई फ़ॉलो-अप नहीं मिला। ट्रांसक्रिप्ट के शब्द खुद चुनें।",
      reviewed: false,
    },
    "receipt.fu.unclear": {
      text: "{field} ट्रांसक्रिप्ट में अस्पष्ट है ({quote})। उसे खाली छोड़ा गया। लिखा हुआ नोट जाँचें या क्लिनिक से पूछें।",
      reviewed: false,
    },
    "receipt.fu.howDate": { text: "तारीख कैसे बताई गई?", reviewed: false },
    "receipt.fu.intervalExample": {
      text: "अंतराल के रूप में, जैसे “दो हफ़्ते में”",
      reviewed: false,
    },
    "receipt.fu.asDate": { text: "कैलेंडर तारीख के रूप में", reviewed: false },
    "receipt.fu.interval": { text: "अंतराल", reviewed: false },
    "receipt.fu.intervalAmount": { text: "अंतराल की मात्रा", reviewed: false },
    "receipt.fu.intervalUnit": { text: "अंतराल की यूनिट", reviewed: false },
    "receipt.unit.days": { text: "दिन", reviewed: false },
    "receipt.unit.weeks": { text: "हफ़्ते", reviewed: false },
    "receipt.fu.consultDate": { text: "परामर्श की तारीख", reviewed: false },
    "receipt.fu.intervalNote": {
      text: "अंतराल इसी तारीख से {tz} समय-क्षेत्र में कैलेंडर दिन गिनता है। अगर ट्रांसक्रिप्ट बाद में टाइप किया गया था तो इसे बदलें।",
      reviewed: false,
    },
    "receipt.fu.followUpDate": { text: "फ़ॉलो-अप की तारीख", reviewed: false },
    "receipt.fu.relative": {
      text: "{consultDate} से {amount} {unit} बाद {date} है।",
      reviewed: false,
    },
    "receipt.fu.timeOnly": {
      text: "समय (अगर डॉक्टर ने दिया हो तभी)",
      reviewed: false,
    },
    "receipt.fu.placeOnly": {
      text: "जगह (अगर बताई गई हो तभी)",
      reviewed: false,
    },
    "receipt.fu.dateOnlyNote": { text: "(सिर्फ़ तारीख)", reviewed: false },
    "receipt.fu.problemFallback": {
      text: "मान जाँचें: समय 10:30 जैसा हो।",
      reviewed: false,
    },
    "receipt.fu.reminderLine": {
      text: "फ़ॉलो-अप रिमाइंडर · {state}",
      reviewed: false,
    },
    "receipt.fu.saveReminder": { text: "फ़ॉलो-अप रिमाइंडर सहेजें", reviewed: false },
    "receipt.fu.useWordsFor": {
      text: "फ़ॉलो-अप ({label}) के लिए चुने गए शब्द इस्तेमाल करें",
      reviewed: false,
    },
    "receipt.fu.removeWordsFor": {
      text: "फ़ॉलो-अप ({label}) के लिए शब्द हटाएँ",
      reviewed: false,
    },
    "receipt.note.kept": {
      text: "नोट समीक्षा के लिए रखा गया। देखभाल योजना में कुछ नहीं जोड़ा गया।",
      reviewed: false,
    },
    "receipt.note.alreadyKept": {
      text: "यह नोट पहले से रखा गया है। दोबारा नहीं सहेजा गया।",
      reviewed: false,
    },
    "receipt.note.couldntKeep": {
      text: "सेव नहीं हो सका। कुछ नहीं रखा गया।",
      reviewed: false,
    },
    "receipt.note.heading": {
      text: "इस ट्रांसक्रिप्ट से एक नोट रखें",
      reviewed: false,
    },
    "receipt.note.hint": {
      text: "जीवनशैली की सलाह, मरीज़ ने जो कहा, या कोई अस्पष्ट निर्देश, इनके लिए। नोट में वही सटीक शब्द रहेंगे जो आप चुनेंगे। {safe}",
      reviewed: false,
    },
    "receipt.note.safe": {
      text: "नोट देखभाल योजना को कभी नहीं बदलते। वे दवा तय नहीं करते, रिमाइंडर नहीं लगाते और खुराक दर्ज नहीं करते।",
      reviewed: false,
    },
    "receipt.note.wordsLabel": { text: "ट्रांसक्रिप्ट के शब्द", reviewed: false },
    "receipt.note.kindQuestion": {
      text: "यह किस तरह का नोट है?",
      reviewed: false,
    },
    "receipt.note.label": { text: "नोट", reviewed: false },
    "receipt.note.kindNotChosen": {
      text: "प्रकार नहीं चुना गया",
      reviewed: false,
    },
    "receipt.note.keptNotAdded": {
      text: "समीक्षा के लिए रखा गया, देखभाल योजना में नहीं जोड़ा गया",
      reviewed: false,
    },
    "receipt.note.keepNote": { text: "नोट रखें", reviewed: false },
    "receipt.note.keptList": {
      text: "समीक्षा के लिए रखे गए नोट",
      reviewed: false,
    },
    "receipt.note.keptBadge": { text: "समीक्षा के लिए रखा गया", reviewed: false },
    "receipt.note.selectButton": {
      text: "ट्रांसक्रिप्ट के सटीक शब्द चुनें, फिर चुने गए शब्द इस्तेमाल करें दबाएँ।",
      reviewed: false,
    },
    "receipt.note.maxChars": {
      text: "एक नोट के लिए {max} अक्षर या उससे कम चुनें।",
      reviewed: false,
    },
    "receipt.note.chooseKind": {
      text: "यह किस तरह का नोट है, चुनें।",
      reviewed: false,
    },
    "receipt.note.useWordsAria": {
      text: "इस नोट के लिए चुने हुए शब्द उपयोग करें",
      reviewed: false,
    },
    "receipt.note.removeWordsAria": {
      text: "इस नोट के लिए शब्द हटाएँ",
      reviewed: false,
    },
    "receipt.noteKind.lifestyle": { text: "जीवनशैली की सलाह", reviewed: false },
    "receipt.noteKind.patient_statement": {
      text: "मरीज़ का अपना कथन",
      reviewed: false,
    },
    "receipt.noteKind.uncertain": {
      text: "अस्पष्ट या अनसुलझा निर्देश",
      reviewed: false,
    },
    "receipt.read.loading": {
      text: "Ayu की आवाज़ तैयार की जा रही है।",
      reviewed: false,
    },
    "receipt.read.playing": {
      text: "Ayu यह प्रस्ताव ज़ोर से पढ़ रही है।",
      reviewed: false,
    },
    "receipt.read.stop": { text: "रोकें", reviewed: false },
    "receipt.read.play": { text: "चलाएँ", reviewed: false },
    "receipt.read.again": { text: "फिर से ज़ोर से पढ़ें", reviewed: false },
    "receipt.read.readAloud": { text: "ज़ोर से पढ़ें", reviewed: false },
    "receipt.read.hintNamed": {
      text: "ज़ोर से पढ़ना जाँच नहीं है। नीचे हर जानकारी जाँचें।",
      reviewed: false,
    },
    "receipt.read.hintNoName": {
      text: "ज़ोर से पढ़ने के लिए दवा का नाम जोड़ें।",
      reviewed: false,
    },
    "receipt.read.changed": {
      text: "ज़ोर से पढ़ने के बाद बदलाव हुआ। फिर से पढ़ें।",
      reviewed: false,
    },
  },
};

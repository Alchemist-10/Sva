import type { FeatureCatalog } from "../types";

const en = {
  "consultation.title": "Consultation",
  "consultation.answer.checking": "Checking…",
  "consultation.answer.checkingTranscript": "Checking the transcript…",
  "consultation.answer.choose": "Choose a possible answer",
  "consultation.answer.confirmDoctor": "Confirm the doctor said this",
  "consultation.answer.confirmed": "Confirmed",
  "consultation.answer.confirmSpeaker": "Confirm who said this before saving",
  "consultation.answer.mark": "Mark answered",
  "consultation.answer.none": "No answer selected",
  "consultation.answer.notFound": "No clear answer found.",
  "consultation.answer.open": "Still open",
  "consultation.answer.quote": "Transcript quote",
  "consultation.answer.reopen": "Reopen question",
  "consultation.answer.speakerConfirmed": "Speaker confirmed for this answer",
  "consultation.answer.suggested": "Suggested",
  "consultation.answer.unavailable":
    "Automatic matching is unavailable. You can still review the transcript.",
  "consultation.backToTranscripts": "Back to transcripts",
  "consultation.chooseProfile": "Choose a profile first.",
  "consultation.discard.confirm": {
    one: "Discard this transcript and all {count} revision? This cannot be undone.",
    other:
      "Discard this transcript and all {count} revisions? This cannot be undone.",
  },
  "consultation.discard.confirm.no": "Keep it",
  "consultation.discard.confirm.yes": "Discard",
  "consultation.discard.transcript": "Discard transcript",
  "consultation.edit.cancel": "Cancel edit",
  "consultation.edit.save": "Save as revision {n}",
  "consultation.edit.speaker": "Paragraph {n} speaker",
  "consultation.edit.start": "Edit transcript",
  "consultation.edit.text": "Paragraph {n} text",
  "consultation.enter.hint":
    "Paste what was said or try a fictional consultation.",
  "consultation.enter.title": "Enter a transcript",
  "consultation.enter.toggle": "Type or use a demo",
  "consultation.error.discard": "Couldn't discard this transcript.",
  "consultation.error.emptyParagraph":
    "A paragraph is empty. Add text or keep the original wording.",
  "consultation.error.load": "Couldn't load this transcript.",
  "consultation.error.save":
    "Couldn't save this revision. Your edits are still here.",
  "consultation.form.addError":
    "Couldn't add the transcript. Nothing was saved.",
  "consultation.form.demoHint":
    "Fictional script for testing. Not a real consultation and not medical advice.",
  "consultation.form.demoLabel": "Demo consultation",
  "consultation.form.hint":
    "Type what was said, or open a fictional demo consultation. Nothing reaches the care plan until you verify it.",
  "consultation.form.language": "Language of the transcript",
  "consultation.form.source": "Source",
  "consultation.form.sourceDemo": "Demo consultation (fictional script)",
  "consultation.form.sourceTyped": "Type or paste what was said",
  "consultation.form.submit": "Add the transcript",
  "consultation.form.transcript": "Transcript",
  "consultation.form.transcriptHint":
    "Leave a blank line between speakers or topics. You can label who said what afterwards.",
  "consultation.goToToday": "Go to Today",
  "consultation.group.followUp": "Follow-up",
  "consultation.group.medicineCourse": "Medicine course",
  "consultation.group.medicines": "Medicines",
  "consultation.group.nextSteps": "Next steps",
  "consultation.group.testToArrange": "Test to arrange",
  "consultation.item.followUp": "Follow-up",
  "consultation.item.measurement": "Measurement task",
  "consultation.item.medicine": "Medicine",
  "consultation.item.note": "Note",
  "consultation.keep.label": "Keep on this device",
  "consultation.keep.offHint":
    "Off: discarded when you reload or leave this page.",
  "consultation.keep.onHint":
    "Saved for this profile until you discard it. Not encrypted.",
  "consultation.loadError": "Couldn't load transcripts.",
  "consultation.loading": "Loading.",
  "consultation.more.toggle": "Add another item",
  "consultation.question.add": "Add question",
  "consultation.question.back": "Back to consultation",
  "consultation.question.cancel": "Cancel recording",
  "consultation.question.full": "Added {max} questions.",
  "consultation.question.keptHint":
    "Added questions stay on this device for this profile until you remove them. After the visit, review them with the transcript.",
  "consultation.question.notice.added": "Question saved.",
  "consultation.question.notice.canceled": "Recording canceled.",
  "consultation.question.notice.heard":
    "Check the transcribed question, then add it.",
  "consultation.question.notice.removed": "Question removed.",
  "consultation.question.notice.saveFailed":
    "Couldn't save the change. Try again.",
  "consultation.question.notice.transcribeFailed":
    "Couldn't transcribe the question. Try again or type it.",
  "consultation.question.notice.tryShorter":
    "Try a shorter question, or type it here.",
  "consultation.question.paused": "Recording paused.",
  "consultation.question.preparing": "Preparing your question.",
  "consultation.question.recording": "Recording your question.",
  "consultation.question.remove": "Remove",
  "consultation.question.removeAria": "Remove question {n}",
  "consultation.question.saving": "Saving…",
  "consultation.question.speak": "Speak question in {language}",
  "consultation.question.speechHint":
    "If you speak, Sva sends the recording to the Sva speech service to transcribe it.",
  "consultation.question.stop": "Stop and transcribe question",
  "consultation.question.title": "Questions for the doctor",
  "consultation.question.yours": "Your question",
  "consultation.record.again": "Record again",
  "consultation.record.announce.attesting":
    "Confirm that everyone agreed before recording.",
  "consultation.record.announce.cancelled":
    "Recording cancelled. The audio was discarded.",
  "consultation.record.announce.done": "Transcript ready.",
  "consultation.record.announce.error": "Recording stopped. See the message.",
  "consultation.record.announce.listening": "Recording.",
  "consultation.record.announce.paused": "Recording paused.",
  "consultation.record.announce.requesting":
    "Waiting for microphone permission.",
  "consultation.record.announce.stopping":
    "Recording stopped. Preparing your transcript.",
  "consultation.record.announce.transcribing": "Preparing your transcript.",
  "consultation.record.cancel": "Cancel",
  "consultation.record.cancelAria": "Cancel and discard the audio",
  "consultation.record.checkAgain": "Check again",
  "consultation.record.checking": "Checking speech recognition.",
  "consultation.record.consent.audio": "Audio",
  "consultation.record.consent.audioValue":
    "Held in this page's memory, discarded after transcription. Never saved.",
  "consultation.record.consent.close": "Cancel",
  "consultation.record.consent.demoNote":
    "The microphone is requested only after you confirm. This is a demo consent record, not legal proof.",
  "consultation.record.consent.destination": "Where audio goes",
  "consultation.record.consent.destinationCloud":
    "Sent once to Sarvam cloud (Sarvam AI, India). Not to any other service.",
  "consultation.record.consent.destinationLocal":
    "Sent once to the Sva speech service. Not to any other service.",
  "consultation.record.consent.eyebrow": "Before recording",
  "consultation.record.consent.heading":
    "Does everyone present agree to be recorded?",
  "consultation.record.consent.keepHint":
    "After reload or leaving the page. Not encrypted.",
  "consultation.record.consent.keepLabel": "Keep the transcript on this device",
  "consultation.record.consent.language": "Language spoken in this visit",
  "consultation.record.consent.languageHint":
    "For mixed speech, choose the main language.",
  "consultation.record.consent.limit": "Limit",
  "consultation.record.consent.limitValue":
    "2:00, then it stops and transcribes",
  "consultation.record.consent.notNow": "Not now",
  "consultation.record.consent.profile": "Profile",
  "consultation.record.consent.purpose": "Purpose",
  "consultation.record.consent.purposeValue":
    "An editable transcript for you to review",
  "consultation.record.consent.start": "Everyone agreed, start recording",
  "consultation.record.discardAgain": "Discard and record again",
  "consultation.record.failure.denied":
    "Microphone access was blocked. To record, allow the microphone for this site in your browser's site settings, then choose Record again. Choose Type or use a demo to add the transcript manually.",
  "consultation.record.failure.invalidReply":
    "Sva sent an unexpected reply. Nothing was opened.",
  "consultation.record.failure.noMic":
    "No working microphone was found. Check that one is connected and not in use by another app. Choose Type or use a demo to add the transcript manually.",
  "consultation.record.failure.noSpeech":
    "No speech was heard in the recording. The audio was discarded. Choose Type or use a demo to add the transcript manually.",
  "consultation.record.failure.recorder":
    "Recording failed and nothing was kept. Choose Type or use a demo to add the transcript manually.",
  "consultation.record.failure.rejected":
    "Sva could not use this recording. The audio was discarded. Choose Type or use a demo to add the transcript manually.",
  "consultation.record.failure.tooLarge":
    "The recording got too large and was discarded. Choose Type or use a demo to add the transcript manually.",
  "consultation.record.failure.tooLong":
    "The recording was longer than 2 minutes and was discarded. Record a shorter clip. Choose Type or use a demo to add the transcript manually.",
  "consultation.record.failure.unavailable":
    "Voice processing is unavailable. Your saved records are still on this device.",
  "consultation.record.failure.unsupported":
    "This browser can't record audio here. Recording needs a recent browser over a secure connection. Choose Type or use a demo to add the transcript manually.",
  "consultation.record.hint":
    "Up to 2:00 from this device's microphone. You review the transcript before anything reaches the care plan.",
  "consultation.record.openFailed":
    "Couldn't open the transcript. Nothing was saved.",
  "consultation.record.openInvalid":
    "The transcript could not be opened. Choose Type or use a demo to add the transcript manually.",
  "consultation.record.pause": "Pause",
  "consultation.record.prepareQuestions": "Prepare questions for the doctor",
  "consultation.record.questionsCount": "Questions for the doctor ({n})",
  "consultation.record.resume": "Resume",
  "consultation.record.start": "Start recording",
  "consultation.record.status.autoStopped":
    "Recording stopped at the 2:00 limit. This can take up to 2 minutes.",
  "consultation.record.status.left":
    "{left} left. Your transcript appears when recording ends.",
  "consultation.record.status.limitOf": "of {limit}",
  "consultation.record.status.paused": "Recording paused",
  "consultation.record.status.preparing": "Preparing your transcript",
  "consultation.record.status.recording": "Recording",
  "consultation.record.status.takeUp": "This can take up to 2 minutes.",
  "consultation.record.status.waiting": "Waiting for microphone permission",
  "consultation.record.stop": "Stop and transcribe",
  "consultation.record.sttOff":
    "Speech recognition is not available right now, so recording is off. Choose Type or use a demo to add the transcript manually.",
  "consultation.record.sttOffWith":
    "Speech recognition is not available right now, so recording is off. {status} Choose Type or use a demo to add the transcript manually.",
  "consultation.record.title": "Record consultation",
  "consultation.record.tryAgain": "Try again",
  "consultation.retention.discarded":
    "Not kept: discarded when you reload or leave this page",
  "consultation.retention.kept": "Kept on this device, not encrypted",
  "consultation.review.count": {
    one: "Review {count} item",
    other: "Review {count} items",
  },
  "consultation.review.followUpNext": "Review follow-up next",
  "consultation.review.medicine": "Review medicine",
  "consultation.review.needed": "Needs your review",
  "consultation.review.play": "Play question",
  "consultation.review.questionsTitle": "Your questions",
  "consultation.review.readAloud": "Read my question aloud",
  "consultation.review.stopReading": "Stop reading",
  "consultation.review.title": "Visit review",
  "consultation.review.updateFailed":
    "Couldn't update that question. Reopen the transcript and try again.",
  "consultation.revision": "Revision {n}",
  "consultation.revision.history": "Revision history",
  "consultation.revision.meta": "Revision {shown} of {latest} · Saved {time}",
  "consultation.revision.metaOriginal":
    "Revision {shown} of {latest} · Original source · Saved {time}",
  "consultation.revision.original": "Revision {n} · Original",
  "consultation.saved.delete": "Delete this consultation",
  "consultation.saved.empty":
    "No saved transcripts for {name} yet. Turn on “Keep on this device” when adding one.",
  "consultation.saved.meta": "{retention} · Updated {time}",
  "consultation.saved.title": "Saved transcripts",
  "consultation.source.cloud": "Recording, transcribed by Sarvam (cloud)",
  "consultation.source.fixture": "Demo fixture (fictional script)",
  "consultation.source.local": "Recording, transcribed by Sva",
  "consultation.source.manual": "Manual entry",
  "consultation.speaker.doctor": "Doctor",
  "consultation.speaker.labeled": "{who} (labeled by you)",
  "consultation.speaker.patient": "Patient",
  "consultation.speaker.unknown": "Unknown speaker",
  "consultation.storageUnavailable":
    "This browser could not open local storage. Try a normal (not private) window.",
  "consultation.summary.added": "Added to checklist",
  "consultation.summary.confirm": "Confirm and add",
  "consultation.summary.confirmAria":
    "Confirm clinician instruction and add: {text}",
  "consultation.summary.confirmSpeaker": "Confirm who said this before saving",
  "consultation.summary.finding": "Finding key quotes…",
  "consultation.summary.none": "No clear highlights found.",
  "consultation.summary.openTranscript": "Open transcript",
  "consultation.summary.taskFailed":
    "Couldn’t add the task. Check your checklist in Visits.",
  "consultation.summary.taskSaved": "Task added to Before your next visit.",
  "consultation.summary.tasksHint":
    "Confirm that the clinician gave the instruction to add these exact words to your checklist.",
  "consultation.summary.tasksTitle": "Suggested tasks for your next visit",
  "consultation.summary.title": "Visit summary",
  "consultation.summary.unavailable":
    "The summary is unavailable. You can still open the transcript.",
  "consultation.task.added": "Added to Before your next visit.",
  "consultation.task.addSelected": "Add selected words to visit checklist",
  "consultation.task.failed":
    "Couldn’t add the task. Check the list in Visits.",
  "consultation.task.select":
    "Select up to 300 characters from one paragraph labeled Doctor.",
  "consultation.transcript.backLatest": "Back to latest revision",
  "consultation.transcript.loading": "Loading transcript.",
  "consultation.transcript.title": "Transcript",
} as const;

type K = keyof typeof en;

export const consultation: FeatureCatalog<K> = {
  en,
  ml: {
    "consultation.title": { text: "കൺസൾട്ടേഷൻ", reviewed: false },
    "consultation.answer.checking": { text: "പരിശോധിക്കുന്നു…", reviewed: false },
    "consultation.answer.checkingTranscript": {
      text: "ട്രാൻസ്ക്രിപ്റ്റ് പരിശോധിക്കുന്നു…",
      reviewed: false,
    },
    "consultation.answer.choose": {
      text: "സാധ്യതയുള്ള ഉത്തരം തിരഞ്ഞെടുക്കുക",
      reviewed: false,
    },
    "consultation.answer.confirmDoctor": {
      text: "ഡോക്ടർ ഇത് പറഞ്ഞു എന്ന് ഉറപ്പാക്കുക",
      reviewed: false,
    },
    "consultation.answer.confirmed": { text: "ഉറപ്പിച്ചത്", reviewed: false },
    "consultation.answer.confirmSpeaker": {
      text: "സേവ് ചെയ്യുന്നതിന് മുൻപ് ഇത് ആരാണ് പറഞ്ഞതെന്ന് ഉറപ്പാക്കുക",
      reviewed: false,
    },
    "consultation.answer.mark": {
      text: "ഉത്തരം നൽകിയതായി അടയാളപ്പെടുത്തുക",
      reviewed: false,
    },
    "consultation.answer.none": {
      text: "ഉത്തരം തിരഞ്ഞെടുത്തിട്ടില്ല",
      reviewed: false,
    },
    "consultation.answer.notFound": {
      text: "വ്യക്തമായ ഉത്തരം കണ്ടെത്തിയില്ല.",
      reviewed: false,
    },
    "consultation.answer.open": { text: "ഇപ്പോഴും തുറന്നിരിക്കുന്നു", reviewed: false },
    "consultation.answer.quote": {
      text: "ട്രാൻസ്ക്രിപ്റ്റിലെ ഭാഗം",
      reviewed: false,
    },
    "consultation.answer.reopen": {
      text: "ചോദ്യം വീണ്ടും തുറക്കുക",
      reviewed: false,
    },
    "consultation.answer.speakerConfirmed": {
      text: "ഈ ഉത്തരത്തിന്റെ സംസാരിച്ചയാൾ ഉറപ്പാക്കി",
      reviewed: false,
    },
    "consultation.answer.suggested": { text: "നിർദേശിച്ചത്", reviewed: false },
    "consultation.answer.unavailable": {
      text: "സ്വയമേവയുള്ള പൊരുത്തപ്പെടുത്തൽ ലഭ്യമല്ല. ട്രാൻസ്ക്രിപ്റ്റ് ഇപ്പോഴും പരിശോധിക്കാം.",
      reviewed: false,
    },
    "consultation.backToTranscripts": {
      text: "ട്രാൻസ്ക്രിപ്റ്റുകളിലേക്ക് മടങ്ങുക",
      reviewed: false,
    },
    "consultation.chooseProfile": {
      text: "ആദ്യം ഒരു പ്രൊഫൈൽ തിരഞ്ഞെടുക്കുക.",
      reviewed: false,
    },
    "consultation.discard.confirm": {
      one: "ഈ ട്രാൻസ്ക്രിപ്റ്റും {count} പതിപ്പും ഒഴിവാക്കണോ? ഇത് തിരികെ എടുക്കാനാവില്ല.",
      other:
        "ഈ ട്രാൻസ്ക്രിപ്റ്റും എല്ലാ {count} പതിപ്പുകളും ഒഴിവാക്കണോ? ഇത് തിരികെ എടുക്കാനാവില്ല.",
      reviewed: false,
    },
    "consultation.discard.confirm.no": {
      text: "വേണ്ട, സൂക്ഷിക്കുക",
      reviewed: false,
    },
    "consultation.discard.confirm.yes": { text: "ഒഴിവാക്കുക", reviewed: false },
    "consultation.discard.transcript": {
      text: "ട്രാൻസ്ക്രിപ്റ്റ് ഒഴിവാക്കുക",
      reviewed: false,
    },
    "consultation.edit.cancel": { text: "എഡിറ്റ് റദ്ദാക്കുക", reviewed: false },
    "consultation.edit.save": {
      text: "പതിപ്പ് {n} ആയി സേവ് ചെയ്യുക",
      reviewed: false,
    },
    "consultation.edit.speaker": {
      text: "ഖണ്ഡിക {n}-ലെ സംസാരിക്കുന്നയാൾ",
      reviewed: false,
    },
    "consultation.edit.start": {
      text: "ട്രാൻസ്ക്രിപ്റ്റ് എഡിറ്റ് ചെയ്യുക",
      reviewed: false,
    },
    "consultation.edit.text": { text: "ഖണ്ഡിക {n}-ലെ വാചകം", reviewed: false },
    "consultation.enter.hint": {
      text: "പറഞ്ഞത് ഒട്ടിക്കുക, അല്ലെങ്കിൽ സാങ്കൽപ്പിക കൺസൾട്ടേഷൻ പരീക്ഷിക്കുക.",
      reviewed: false,
    },
    "consultation.enter.title": {
      text: "ഒരു ട്രാൻസ്ക്രിപ്റ്റ് നൽകുക",
      reviewed: false,
    },
    "consultation.enter.toggle": {
      text: "ടൈപ്പ് ചെയ്യുക, അല്ലെങ്കിൽ ഡെമോ ഉപയോഗിക്കുക",
      reviewed: false,
    },
    "consultation.error.discard": {
      text: "ഈ ട്രാൻസ്ക്രിപ്റ്റ് ഒഴിവാക്കാനായില്ല.",
      reviewed: false,
    },
    "consultation.error.emptyParagraph": {
      text: "ഒരു ഖണ്ഡിക ശൂന്യമാണ്. വാചകം ചേർക്കുക, അല്ലെങ്കിൽ യഥാർഥ വാക്കുകൾ നിലനിർത്തുക.",
      reviewed: false,
    },
    "consultation.error.load": {
      text: "ഈ ട്രാൻസ്ക്രിപ്റ്റ് ലോഡ് ചെയ്യാനായില്ല.",
      reviewed: false,
    },
    "consultation.error.save": {
      text: "ഈ പതിപ്പ് സേവ് ചെയ്യാനായില്ല. നിങ്ങളുടെ മാറ്റങ്ങൾ ഇപ്പോഴും ഇവിടെയുണ്ട്.",
      reviewed: false,
    },
    "consultation.form.addError": {
      text: "ട്രാൻസ്ക്രിപ്റ്റ് ചേർക്കാനായില്ല. ഒന്നും സേവ് ചെയ്തിട്ടില്ല.",
      reviewed: false,
    },
    "consultation.form.demoHint": {
      text: "പരീക്ഷണത്തിനുള്ള സാങ്കൽപ്പിക സംഭാഷണം. യഥാർഥ കൺസൾട്ടേഷനോ വൈദ്യോപദേശമോ അല്ല.",
      reviewed: false,
    },
    "consultation.form.demoLabel": { text: "ഡെമോ കൺസൾട്ടേഷൻ", reviewed: false },
    "consultation.form.hint": {
      text: "പറഞ്ഞത് ടൈപ്പ് ചെയ്യുക, അല്ലെങ്കിൽ ഒരു സാങ്കൽപ്പിക ഡെമോ കൺസൾട്ടേഷൻ തുറക്കുക. നിങ്ങൾ ഉറപ്പാക്കുന്നതുവരെ ഒന്നും ചികിത്സാ പദ്ധതിയിൽ എത്തില്ല.",
      reviewed: false,
    },
    "consultation.form.language": {
      text: "ട്രാൻസ്ക്രിപ്റ്റിന്റെ ഭാഷ",
      reviewed: false,
    },
    "consultation.form.source": { text: "ഉറവിടം", reviewed: false },
    "consultation.form.sourceDemo": {
      text: "ഡെമോ കൺസൾട്ടേഷൻ (സാങ്കൽപ്പിക സ്ക്രിപ്റ്റ്)",
      reviewed: false,
    },
    "consultation.form.sourceTyped": {
      text: "പറഞ്ഞത് ടൈപ്പ് ചെയ്യുക അല്ലെങ്കിൽ ഒട്ടിക്കുക",
      reviewed: false,
    },
    "consultation.form.submit": { text: "ട്രാൻസ്ക്രിപ്റ്റ് ചേർക്കുക", reviewed: false },
    "consultation.form.transcript": { text: "ട്രാൻസ്ക്രിപ്റ്റ്", reviewed: false },
    "consultation.form.transcriptHint": {
      text: "സംസാരിക്കുന്നവർക്കോ വിഷയങ്ങൾക്കോ ഇടയിൽ ഒരു ശൂന്യവരി ഇടുക. ആരാണ് എന്ത് പറഞ്ഞതെന്ന് പിന്നീട് അടയാളപ്പെടുത്താം.",
      reviewed: false,
    },
    "consultation.goToToday": { text: "ഇന്നത്തേക്ക് പോകുക", reviewed: false },
    "consultation.group.followUp": { text: "തുടർപരിശോധന", reviewed: false },
    "consultation.group.medicineCourse": {
      text: "മരുന്നിന്റെ കോഴ്സ്",
      reviewed: false,
    },
    "consultation.group.medicines": { text: "മരുന്നുകൾ", reviewed: false },
    "consultation.group.nextSteps": { text: "അടുത്ത ഘട്ടങ്ങൾ", reviewed: false },
    "consultation.group.testToArrange": {
      text: "ഏർപ്പാടാക്കേണ്ട പരിശോധന",
      reviewed: false,
    },
    "consultation.item.followUp": { text: "തുടർപരിശോധന", reviewed: false },
    "consultation.item.measurement": { text: "അളവെടുക്കൽ ജോലി", reviewed: false },
    "consultation.item.medicine": { text: "മരുന്ന്", reviewed: false },
    "consultation.item.note": { text: "കുറിപ്പ്", reviewed: false },
    "consultation.keep.label": { text: "ഈ ഉപകരണത്തിൽ സൂക്ഷിക്കുക", reviewed: false },
    "consultation.keep.offHint": {
      text: "ഓഫ്: പേജ് റീലോഡ് ചെയ്യുമ്പോഴോ വിട്ടുപോകുമ്പോഴോ ഒഴിവാക്കപ്പെടും.",
      reviewed: false,
    },
    "consultation.keep.onHint": {
      text: "നിങ്ങൾ ഒഴിവാക്കുന്നതുവരെ ഈ പ്രൊഫൈലിനായി സേവ് ചെയ്തിരിക്കും. എൻക്രിപ്റ്റ് ചെയ്തിട്ടില്ല.",
      reviewed: false,
    },
    "consultation.loadError": {
      text: "ട്രാൻസ്ക്രിപ്റ്റുകൾ ലോഡ് ചെയ്യാനായില്ല.",
      reviewed: false,
    },
    "consultation.loading": { text: "ലോഡ് ചെയ്യുന്നു.", reviewed: false },
    "consultation.more.toggle": { text: "മറ്റൊരു ഇനം ചേർക്കുക", reviewed: false },
    "consultation.question.add": { text: "ചോദ്യം ചേർക്കുക", reviewed: false },
    "consultation.question.back": {
      text: "കൺസൾട്ടേഷനിലേക്ക് മടങ്ങുക",
      reviewed: false,
    },
    "consultation.question.cancel": {
      text: "റെക്കോർഡിങ് റദ്ദാക്കുക",
      reviewed: false,
    },
    "consultation.question.full": {
      text: "{max} ചോദ്യങ്ങൾ ചേർത്തു.",
      reviewed: false,
    },
    "consultation.question.keptHint": {
      text: "നിങ്ങൾ നീക്കുന്നതുവരെ ചേർത്ത ചോദ്യങ്ങൾ ഈ പ്രൊഫൈലിനായി ഈ ഉപകരണത്തിൽ തന്നെയുണ്ടാകും. സന്ദർശനത്തിനു ശേഷം ട്രാൻസ്ക്രിപ്റ്റിനൊപ്പം അവ പരിശോധിക്കുക.",
      reviewed: false,
    },
    "consultation.question.notice.added": {
      text: "ചോദ്യം സേവ് ചെയ്തു.",
      reviewed: false,
    },
    "consultation.question.notice.canceled": {
      text: "റെക്കോർഡിങ് റദ്ദാക്കി.",
      reviewed: false,
    },
    "consultation.question.notice.heard": {
      text: "ട്രാൻസ്ക്രിപ്റ്റ് ചെയ്ത ചോദ്യം പരിശോധിച്ച ശേഷം ചേർക്കുക.",
      reviewed: false,
    },
    "consultation.question.notice.removed": {
      text: "ചോദ്യം നീക്കി.",
      reviewed: false,
    },
    "consultation.question.notice.saveFailed": {
      text: "മാറ്റം സേവ് ചെയ്യാനായില്ല. വീണ്ടും ശ്രമിക്കുക.",
      reviewed: false,
    },
    "consultation.question.notice.transcribeFailed": {
      text: "ചോദ്യം ട്രാൻസ്ക്രിപ്റ്റ് ചെയ്യാനായില്ല. വീണ്ടും ശ്രമിക്കുക, അല്ലെങ്കിൽ ടൈപ്പ് ചെയ്യുക.",
      reviewed: false,
    },
    "consultation.question.notice.tryShorter": {
      text: "ചെറിയ ചോദ്യം പറയുക, അല്ലെങ്കിൽ ഇവിടെ ടൈപ്പ് ചെയ്യുക.",
      reviewed: false,
    },
    "consultation.question.paused": {
      text: "റെക്കോർഡിങ് താൽക്കാലികമായി നിർത്തി.",
      reviewed: false,
    },
    "consultation.question.preparing": {
      text: "നിങ്ങളുടെ ചോദ്യം തയ്യാറാക്കുന്നു.",
      reviewed: false,
    },
    "consultation.question.recording": {
      text: "നിങ്ങളുടെ ചോദ്യം റെക്കോർഡ് ചെയ്യുന്നു.",
      reviewed: false,
    },
    "consultation.question.remove": { text: "നീക്കുക", reviewed: false },
    "consultation.question.removeAria": {
      text: "ചോദ്യം {n} നീക്കുക",
      reviewed: false,
    },
    "consultation.question.saving": { text: "സേവ് ചെയ്യുന്നു…", reviewed: false },
    "consultation.question.speak": {
      text: "{language} ഭാഷയിൽ ചോദ്യം പറയുക",
      reviewed: false,
    },
    "consultation.question.speechHint": {
      text: "നിങ്ങൾ സംസാരിച്ചാൽ, അത് ട്രാൻസ്ക്രിപ്റ്റ് ചെയ്യാൻ Sva സ്പീച്ച് സേവനത്തിലേക്ക് റെക്കോർഡിങ് അയയ്ക്കും.",
      reviewed: false,
    },
    "consultation.question.stop": {
      text: "നിർത്തി ചോദ്യം ട്രാൻസ്ക്രിപ്റ്റ് ചെയ്യുക",
      reviewed: false,
    },
    "consultation.question.title": {
      text: "ഡോക്ടറോടുള്ള ചോദ്യങ്ങൾ",
      reviewed: false,
    },
    "consultation.question.yours": { text: "നിങ്ങളുടെ ചോദ്യം", reviewed: false },
    "consultation.record.again": {
      text: "വീണ്ടും റെക്കോർഡ് ചെയ്യുക",
      reviewed: false,
    },
    "consultation.record.announce.attesting": {
      text: "റെക്കോർഡ് ചെയ്യുന്നതിന് മുൻപ് എല്ലാവരും സമ്മതിച്ചെന്ന് ഉറപ്പാക്കുക.",
      reviewed: false,
    },
    "consultation.record.announce.cancelled": {
      text: "റെക്കോർഡിങ് റദ്ദാക്കി. ശബ്ദം ഒഴിവാക്കി.",
      reviewed: false,
    },
    "consultation.record.announce.done": {
      text: "ട്രാൻസ്ക്രിപ്റ്റ് തയ്യാർ.",
      reviewed: false,
    },
    "consultation.record.announce.error": {
      text: "റെക്കോർഡിങ് നിലച്ചു. സന്ദേശം കാണുക.",
      reviewed: false,
    },
    "consultation.record.announce.listening": {
      text: "റെക്കോർഡ് ചെയ്യുന്നു.",
      reviewed: false,
    },
    "consultation.record.announce.paused": {
      text: "റെക്കോർഡിങ് താൽക്കാലികമായി നിർത്തി.",
      reviewed: false,
    },
    "consultation.record.announce.requesting": {
      text: "മൈക്രോഫോൺ അനുമതിക്കായി കാത്തിരിക്കുന്നു.",
      reviewed: false,
    },
    "consultation.record.announce.stopping": {
      text: "റെക്കോർഡിങ് നിലച്ചു. ട്രാൻസ്ക്രിപ്റ്റ് തയ്യാറാക്കുന്നു.",
      reviewed: false,
    },
    "consultation.record.announce.transcribing": {
      text: "നിങ്ങളുടെ ട്രാൻസ്ക്രിപ്റ്റ് തയ്യാറാക്കുന്നു.",
      reviewed: false,
    },
    "consultation.record.cancel": { text: "റദ്ദാക്കുക", reviewed: false },
    "consultation.record.cancelAria": {
      text: "റദ്ദാക്കി ശബ്ദം ഒഴിവാക്കുക",
      reviewed: false,
    },
    "consultation.record.checkAgain": {
      text: "വീണ്ടും പരിശോധിക്കുക",
      reviewed: false,
    },
    "consultation.record.checking": {
      text: "സംസാരം തിരിച്ചറിയൽ പരിശോധിക്കുന്നു.",
      reviewed: false,
    },
    "consultation.record.consent.audio": { text: "ഓഡിയോ", reviewed: false },
    "consultation.record.consent.audioValue": {
      text: "ഈ പേജിന്റെ മെമ്മറിയിൽ മാത്രം, ട്രാൻസ്ക്രിപ്ഷന് ശേഷം ഒഴിവാക്കും. ഒരിക്കലും സേവ് ചെയ്യില്ല.",
      reviewed: false,
    },
    "consultation.record.consent.close": { text: "റദ്ദാക്കുക", reviewed: false },
    "consultation.record.consent.demoNote": {
      text: "നിങ്ങൾ ഉറപ്പാക്കിയ ശേഷം മാത്രമേ മൈക്രോഫോൺ അനുമതി ചോദിക്കൂ. ഇത് ഒരു ഡെമോ സമ്മതരേഖയാണ്, നിയമപരമായ തെളിവല്ല.",
      reviewed: false,
    },
    "consultation.record.consent.destination": {
      text: "ഓഡിയോ എവിടേക്ക് പോകുന്നു",
      reviewed: false,
    },
    "consultation.record.consent.destinationCloud": {
      text: "ഒരിക്കൽ മാത്രം Sarvam ക്ലൗഡിലേക്ക് (Sarvam AI, ഇന്ത്യ) അയയ്ക്കുന്നു. മറ്റൊരു സേവനത്തിലേക്കും അയയ്ക്കില്ല.",
      reviewed: false,
    },
    "consultation.record.consent.destinationLocal": {
      text: "ഒരിക്കൽ മാത്രം Sva സ്പീച്ച് സേവനത്തിലേക്ക് അയയ്ക്കുന്നു. മറ്റൊരു സേവനത്തിലേക്കും അയയ്ക്കില്ല.",
      reviewed: false,
    },
    "consultation.record.consent.eyebrow": {
      text: "റെക്കോർഡ് ചെയ്യുന്നതിന് മുൻപ്",
      reviewed: false,
    },
    "consultation.record.consent.heading": {
      text: "ഇവിടെയുള്ള എല്ലാവരും റെക്കോർഡ് ചെയ്യാൻ സമ്മതിക്കുന്നുണ്ടോ?",
      reviewed: false,
    },
    "consultation.record.consent.keepHint": {
      text: "പേജ് റീലോഡ് ചെയ്ത ശേഷമോ വിട്ടുപോയ ശേഷമോ. എൻക്രിപ്റ്റ് ചെയ്തിട്ടില്ല.",
      reviewed: false,
    },
    "consultation.record.consent.keepLabel": {
      text: "ട്രാൻസ്ക്രിപ്റ്റ് ഈ ഉപകരണത്തിൽ സൂക്ഷിക്കുക",
      reviewed: false,
    },
    "consultation.record.consent.language": {
      text: "ഈ സന്ദർശനത്തിൽ സംസാരിക്കുന്ന ഭാഷ",
      reviewed: false,
    },
    "consultation.record.consent.languageHint": {
      text: "മിശ്ര ഭാഷയാണെങ്കിൽ പ്രധാന ഭാഷ തിരഞ്ഞെടുക്കുക.",
      reviewed: false,
    },
    "consultation.record.consent.limit": { text: "പരിധി", reviewed: false },
    "consultation.record.consent.limitValue": {
      text: "2:00, അതിനുശേഷം നിലച്ച് ട്രാൻസ്ക്രിപ്റ്റ് ചെയ്യും",
      reviewed: false,
    },
    "consultation.record.consent.notNow": {
      text: "ഇപ്പോൾ വേണ്ട",
      reviewed: false,
    },
    "consultation.record.consent.profile": { text: "പ്രൊഫൈൽ", reviewed: false },
    "consultation.record.consent.purpose": { text: "ഉദ്ദേശ്യം", reviewed: false },
    "consultation.record.consent.purposeValue": {
      text: "നിങ്ങൾക്ക് പരിശോധിക്കാനും തിരുത്താനും കഴിയുന്ന ട്രാൻസ്ക്രിപ്റ്റ്",
      reviewed: false,
    },
    "consultation.record.consent.start": {
      text: "എല്ലാവരും സമ്മതിച്ചു, റെക്കോർഡ് തുടങ്ങുക",
      reviewed: false,
    },
    "consultation.record.discardAgain": {
      text: "ഒഴിവാക്കി വീണ്ടും റെക്കോർഡ് ചെയ്യുക",
      reviewed: false,
    },
    "consultation.record.failure.denied": {
      text: "മൈക്രോഫോൺ ആക്‌സസ് തടഞ്ഞിരിക്കുന്നു. റെക്കോർഡ് ചെയ്യാൻ, ബ്രൗസറിന്റെ സൈറ്റ് ക്രമീകരണങ്ങളിൽ ഈ സൈറ്റിന് മൈക്രോഫോൺ അനുവദിക്കുക, പിന്നെ വീണ്ടും റെക്കോർഡ് ചെയ്യുക തിരഞ്ഞെടുക്കുക. ട്രാൻസ്ക്രിപ്റ്റ് സ്വമേധയാ ചേർക്കാൻ ടൈപ്പ് ചെയ്യുക അല്ലെങ്കിൽ ഡെമോ ഉപയോഗിക്കുക തിരഞ്ഞെടുക്കുക.",
      reviewed: false,
    },
    "consultation.record.failure.invalidReply": {
      text: "Sva അപ്രതീക്ഷിത മറുപടി അയച്ചു. ഒന്നും തുറന്നിട്ടില്ല.",
      reviewed: false,
    },
    "consultation.record.failure.noMic": {
      text: "പ്രവർത്തിക്കുന്ന മൈക്രോഫോൺ കണ്ടെത്തിയില്ല. ഒന്ന് കണക്ട് ചെയ്തിട്ടുണ്ടെന്നും മറ്റൊരു ആപ്പ് ഉപയോഗിക്കുന്നില്ലെന്നും ഉറപ്പാക്കുക. ട്രാൻസ്ക്രിപ്റ്റ് സ്വമേധയാ ചേർക്കാൻ ടൈപ്പ് ചെയ്യുക അല്ലെങ്കിൽ ഡെമോ ഉപയോഗിക്കുക തിരഞ്ഞെടുക്കുക.",
      reviewed: false,
    },
    "consultation.record.failure.noSpeech": {
      text: "റെക്കോർഡിങ്ങിൽ സംസാരം കേട്ടില്ല. ശബ്ദം ഒഴിവാക്കി. ട്രാൻസ്ക്രിപ്റ്റ് സ്വമേധയാ ചേർക്കാൻ ടൈപ്പ് ചെയ്യുക അല്ലെങ്കിൽ ഡെമോ ഉപയോഗിക്കുക തിരഞ്ഞെടുക്കുക.",
      reviewed: false,
    },
    "consultation.record.failure.recorder": {
      text: "റെക്കോർഡിങ് പരാജയപ്പെട്ടു, ഒന്നും സൂക്ഷിച്ചില്ല. ട്രാൻസ്ക്രിപ്റ്റ് സ്വമേധയാ ചേർക്കാൻ ടൈപ്പ് ചെയ്യുക അല്ലെങ്കിൽ ഡെമോ ഉപയോഗിക്കുക തിരഞ്ഞെടുക്കുക.",
      reviewed: false,
    },
    "consultation.record.failure.rejected": {
      text: "ഈ റെക്കോർഡിങ് Sva-ക്ക് ഉപയോഗിക്കാനായില്ല. ശബ്ദം ഒഴിവാക്കി. ട്രാൻസ്ക്രിപ്റ്റ് സ്വമേധയാ ചേർക്കാൻ ടൈപ്പ് ചെയ്യുക അല്ലെങ്കിൽ ഡെമോ ഉപയോഗിക്കുക തിരഞ്ഞെടുക്കുക.",
      reviewed: false,
    },
    "consultation.record.failure.tooLarge": {
      text: "റെക്കോർഡിങ് വളരെ വലുതായി, ഒഴിവാക്കി. ട്രാൻസ്ക്രിപ്റ്റ് സ്വമേധയാ ചേർക്കാൻ ടൈപ്പ് ചെയ്യുക അല്ലെങ്കിൽ ഡെമോ ഉപയോഗിക്കുക തിരഞ്ഞെടുക്കുക.",
      reviewed: false,
    },
    "consultation.record.failure.tooLong": {
      text: "റെക്കോർഡിങ് 2 മിനിറ്റിൽ കൂടുതലായിരുന്നതിനാൽ ഒഴിവാക്കി. ചെറിയ ക്ലിപ്പ് റെക്കോർഡ് ചെയ്യുക. ട്രാൻസ്ക്രിപ്റ്റ് സ്വമേധയാ ചേർക്കാൻ ടൈപ്പ് ചെയ്യുക അല്ലെങ്കിൽ ഡെമോ ഉപയോഗിക്കുക തിരഞ്ഞെടുക്കുക.",
      reviewed: false,
    },
    "consultation.record.failure.unavailable": {
      text: "വോയ്സ് പ്രോസസിങ് ലഭ്യമല്ല. നിങ്ങളുടെ സേവ് ചെയ്ത രേഖകൾ ഇപ്പോഴും ഈ ഉപകരണത്തിലുണ്ട്.",
      reviewed: false,
    },
    "consultation.record.failure.unsupported": {
      text: "ഈ ബ്രൗസറിന് ഇവിടെ ഓഡിയോ റെക്കോർഡ് ചെയ്യാനാകില്ല. റെക്കോർഡിങ്ങിന് സുരക്ഷിത കണക്ഷനിലുള്ള പുതിയ ബ്രൗസർ വേണം. ട്രാൻസ്ക്രിപ്റ്റ് സ്വമേധയാ ചേർക്കാൻ ടൈപ്പ് ചെയ്യുക അല്ലെങ്കിൽ ഡെമോ ഉപയോഗിക്കുക തിരഞ്ഞെടുക്കുക.",
      reviewed: false,
    },
    "consultation.record.hint": {
      text: "ഈ ഉപകരണത്തിന്റെ മൈക്രോഫോണിൽ നിന്ന് 2:00 വരെ. ഒന്നും ചികിത്സാ പദ്ധതിയിൽ എത്തുന്നതിന് മുൻപ് നിങ്ങൾ ട്രാൻസ്ക്രിപ്റ്റ് പരിശോധിക്കും.",
      reviewed: false,
    },
    "consultation.record.openFailed": {
      text: "ട്രാൻസ്ക്രിപ്റ്റ് തുറക്കാനായില്ല. ഒന്നും സേവ് ചെയ്തിട്ടില്ല.",
      reviewed: false,
    },
    "consultation.record.openInvalid": {
      text: "ട്രാൻസ്ക്രിപ്റ്റ് തുറക്കാനായില്ല. ട്രാൻസ്ക്രിപ്റ്റ് സ്വമേധയാ ചേർക്കാൻ ടൈപ്പ് ചെയ്യുക അല്ലെങ്കിൽ ഡെമോ ഉപയോഗിക്കുക തിരഞ്ഞെടുക്കുക.",
      reviewed: false,
    },
    "consultation.record.pause": {
      text: "താൽക്കാലികമായി നിർത്തുക",
      reviewed: false,
    },
    "consultation.record.prepareQuestions": {
      text: "ഡോക്ടറോടുള്ള ചോദ്യങ്ങൾ തയ്യാറാക്കുക",
      reviewed: false,
    },
    "consultation.record.questionsCount": {
      text: "ഡോക്ടറോടുള്ള ചോദ്യങ്ങൾ ({n})",
      reviewed: false,
    },
    "consultation.record.resume": { text: "തുടരുക", reviewed: false },
    "consultation.record.start": { text: "റെക്കോർഡ് തുടങ്ങുക", reviewed: false },
    "consultation.record.status.autoStopped": {
      text: "2:00 പരിധിയിൽ റെക്കോർഡിങ് നിലച്ചു. ഇതിന് 2 മിനിറ്റ് വരെ എടുക്കാം.",
      reviewed: false,
    },
    "consultation.record.status.left": {
      text: "{left} ബാക്കി. റെക്കോർഡിങ് അവസാനിക്കുമ്പോൾ നിങ്ങളുടെ ട്രാൻസ്ക്രിപ്റ്റ് വരും.",
      reviewed: false,
    },
    "consultation.record.status.limitOf": {
      text: "{limit} ൽ",
      reviewed: false,
    },
    "consultation.record.status.paused": {
      text: "റെക്കോർഡിങ് താൽക്കാലികമായി നിർത്തി",
      reviewed: false,
    },
    "consultation.record.status.preparing": {
      text: "നിങ്ങളുടെ ട്രാൻസ്ക്രിപ്റ്റ് തയ്യാറാക്കുന്നു",
      reviewed: false,
    },
    "consultation.record.status.recording": {
      text: "റെക്കോർഡ് ചെയ്യുന്നു",
      reviewed: false,
    },
    "consultation.record.status.takeUp": {
      text: "ഇതിന് 2 മിനിറ്റ് വരെ എടുക്കാം.",
      reviewed: false,
    },
    "consultation.record.status.waiting": {
      text: "മൈക്രോഫോൺ അനുമതിക്കായി കാത്തിരിക്കുന്നു",
      reviewed: false,
    },
    "consultation.record.stop": {
      text: "നിർത്തി ട്രാൻസ്ക്രിപ്റ്റ് ചെയ്യുക",
      reviewed: false,
    },
    "consultation.record.sttOff": {
      text: "സംസാരം തിരിച്ചറിയൽ ഇപ്പോൾ ലഭ്യമല്ല, അതിനാൽ റെക്കോർഡിങ് ഓഫാണ്. ട്രാൻസ്ക്രിപ്റ്റ് സ്വമേധയാ ചേർക്കാൻ ടൈപ്പ് ചെയ്യുക അല്ലെങ്കിൽ ഡെമോ ഉപയോഗിക്കുക തിരഞ്ഞെടുക്കുക.",
      reviewed: false,
    },
    "consultation.record.sttOffWith": {
      text: "സംസാരം തിരിച്ചറിയൽ ഇപ്പോൾ ലഭ്യമല്ല, അതിനാൽ റെക്കോർഡിങ് ഓഫാണ്. {status} ട്രാൻസ്ക്രിപ്റ്റ് സ്വമേധയാ ചേർക്കാൻ ടൈപ്പ് ചെയ്യുക അല്ലെങ്കിൽ ഡെമോ ഉപയോഗിക്കുക തിരഞ്ഞെടുക്കുക.",
      reviewed: false,
    },
    "consultation.record.title": {
      text: "കൺസൾട്ടേഷൻ റെക്കോർഡ് ചെയ്യുക",
      reviewed: false,
    },
    "consultation.record.tryAgain": { text: "വീണ്ടും ശ്രമിക്കുക", reviewed: false },
    "consultation.retention.discarded": {
      text: "സൂക്ഷിച്ചിട്ടില്ല: പേജ് റീലോഡ് ചെയ്യുമ്പോഴോ വിട്ടുപോകുമ്പോഴോ ഒഴിവാക്കും",
      reviewed: false,
    },
    "consultation.retention.kept": {
      text: "ഈ ഉപകരണത്തിൽ സൂക്ഷിച്ചിരിക്കുന്നു, എൻക്രിപ്റ്റ് ചെയ്തിട്ടില്ല",
      reviewed: false,
    },
    "consultation.review.count": {
      one: "{count} ഇനം പരിശോധിക്കുക",
      other: "{count} ഇനങ്ങൾ പരിശോധിക്കുക",
      reviewed: false,
    },
    "consultation.review.followUpNext": {
      text: "അടുത്തതായി തുടർപരിശോധന പരിശോധിക്കുക",
      reviewed: false,
    },
    "consultation.review.medicine": {
      text: "മരുന്ന് പരിശോധിക്കുക",
      reviewed: false,
    },
    "consultation.review.needed": {
      text: "നിങ്ങളുടെ പരിശോധന ആവശ്യമാണ്",
      reviewed: false,
    },
    "consultation.review.play": { text: "ചോദ്യം പ്ലേ ചെയ്യുക", reviewed: false },
    "consultation.review.questionsTitle": {
      text: "നിങ്ങളുടെ ചോദ്യങ്ങൾ",
      reviewed: false,
    },
    "consultation.review.readAloud": {
      text: "എന്റെ ചോദ്യം ഉറക്കെ വായിക്കുക",
      reviewed: false,
    },
    "consultation.review.stopReading": { text: "വായന നിർത്തുക", reviewed: false },
    "consultation.review.title": { text: "സന്ദർശന പരിശോധന", reviewed: false },
    "consultation.review.updateFailed": {
      text: "ആ ചോദ്യം അപ്‌ഡേറ്റ് ചെയ്യാനായില്ല. ട്രാൻസ്ക്രിപ്റ്റ് വീണ്ടും തുറന്ന് ശ്രമിക്കുക.",
      reviewed: false,
    },
    "consultation.revision": { text: "പതിപ്പ് {n}", reviewed: false },
    "consultation.revision.history": { text: "പതിപ്പ് ചരിത്രം", reviewed: false },
    "consultation.revision.meta": {
      text: "പതിപ്പ് {latest}-ൽ {shown} · സേവ് ചെയ്തത് {time}",
      reviewed: false,
    },
    "consultation.revision.metaOriginal": {
      text: "പതിപ്പ് {latest}-ൽ {shown} · യഥാർഥ ഉറവിടം · സേവ് ചെയ്തത് {time}",
      reviewed: false,
    },
    "consultation.revision.original": {
      text: "പതിപ്പ് {n} · യഥാർഥം",
      reviewed: false,
    },
    "consultation.saved.delete": {
      text: "ഈ കൺസൾട്ടേഷൻ ഒഴിവാക്കുക",
      reviewed: false,
    },
    "consultation.saved.empty": {
      text: "{name}-ന് ഇതുവരെ സേവ് ചെയ്ത ട്രാൻസ്ക്രിപ്റ്റുകളൊന്നുമില്ല. ഒന്ന് ചേർക്കുമ്പോൾ “ഈ ഉപകരണത്തിൽ സൂക്ഷിക്കുക” ഓൺ ചെയ്യുക.",
      reviewed: false,
    },
    "consultation.saved.meta": {
      text: "{retention} · അപ്‌ഡേറ്റ് ചെയ്തത് {time}",
      reviewed: false,
    },
    "consultation.saved.title": {
      text: "സേവ് ചെയ്ത ട്രാൻസ്ക്രിപ്റ്റുകൾ",
      reviewed: false,
    },
    "consultation.source.cloud": {
      text: "റെക്കോർഡിങ്, Sarvam (ക്ലൗഡ്) ട്രാൻസ്ക്രിപ്റ്റ് ചെയ്തത്",
      reviewed: false,
    },
    "consultation.source.fixture": {
      text: "ഡെമോ മാതൃക (സാങ്കൽപ്പിക സ്ക്രിപ്റ്റ്)",
      reviewed: false,
    },
    "consultation.source.local": {
      text: "റെക്കോർഡിങ്, Sva ട്രാൻസ്ക്രിപ്റ്റ് ചെയ്തത്",
      reviewed: false,
    },
    "consultation.source.manual": { text: "സ്വമേധയാ നൽകിയത്", reviewed: false },
    "consultation.speaker.doctor": { text: "ഡോക്ടർ", reviewed: false },
    "consultation.speaker.labeled": {
      text: "{who} (നിങ്ങൾ അടയാളപ്പെടുത്തിയത്)",
      reviewed: false,
    },
    "consultation.speaker.patient": { text: "രോഗി", reviewed: false },
    "consultation.speaker.unknown": {
      text: "അജ്ഞാത സംസാരിക്കുന്നയാൾ",
      reviewed: false,
    },
    "consultation.storageUnavailable": {
      text: "ഈ ബ്രൗസറിന് ലോക്കൽ സ്റ്റോറേജ് തുറക്കാനായില്ല. സാധാരണ (സ്വകാര്യമല്ലാത്ത) വിൻഡോ പരീക്ഷിക്കുക.",
      reviewed: false,
    },
    "consultation.summary.added": {
      text: "ചെക്ക്‌ലിസ്റ്റിൽ ചേർത്തു",
      reviewed: false,
    },
    "consultation.summary.confirm": {
      text: "ഉറപ്പാക്കി ചേർക്കുക",
      reviewed: false,
    },
    "consultation.summary.confirmAria": {
      text: "ഡോക്ടറുടെ നിർദേശം ഉറപ്പാക്കി ചേർക്കുക: {text}",
      reviewed: false,
    },
    "consultation.summary.confirmSpeaker": {
      text: "സേവ് ചെയ്യുന്നതിന് മുൻപ് ഇത് ആരാണ് പറഞ്ഞതെന്ന് ഉറപ്പാക്കുക",
      reviewed: false,
    },
    "consultation.summary.finding": {
      text: "പ്രധാന വാക്യങ്ങൾ കണ്ടെത്തുന്നു…",
      reviewed: false,
    },
    "consultation.summary.none": {
      text: "വ്യക്തമായ പ്രധാന ഭാഗങ്ങളൊന്നും കണ്ടെത്തിയില്ല.",
      reviewed: false,
    },
    "consultation.summary.openTranscript": {
      text: "ട്രാൻസ്ക്രിപ്റ്റ് തുറക്കുക",
      reviewed: false,
    },
    "consultation.summary.taskFailed": {
      text: "ജോലി ചേർക്കാനായില്ല. സന്ദർശനങ്ങളിലെ നിങ്ങളുടെ ചെക്ക്‌ലിസ്റ്റ് പരിശോധിക്കുക.",
      reviewed: false,
    },
    "consultation.summary.taskSaved": {
      text: "അടുത്ത സന്ദർശനത്തിന് മുൻപുള്ളതിൽ ജോലി ചേർത്തു.",
      reviewed: false,
    },
    "consultation.summary.tasksHint": {
      text: "ഡോക്ടർ ഈ വാക്കുകൾ അതേപടി നിങ്ങളുടെ ചെക്ക്‌ലിസ്റ്റിൽ ചേർക്കാൻ നിർദേശിച്ചതാണെന്ന് ഉറപ്പാക്കുക.",
      reviewed: false,
    },
    "consultation.summary.tasksTitle": {
      text: "അടുത്ത സന്ദർശനത്തിനുള്ള നിർദിഷ്ട ജോലികൾ",
      reviewed: false,
    },
    "consultation.summary.title": { text: "സന്ദർശന സംഗ്രഹം", reviewed: false },
    "consultation.summary.unavailable": {
      text: "സംഗ്രഹം ലഭ്യമല്ല. ട്രാൻസ്ക്രിപ്റ്റ് ഇപ്പോഴും തുറക്കാം.",
      reviewed: false,
    },
    "consultation.task.added": {
      text: "അടുത്ത സന്ദർശനത്തിന് മുൻപുള്ളതിൽ ചേർത്തു.",
      reviewed: false,
    },
    "consultation.task.addSelected": {
      text: "തിരഞ്ഞെടുത്ത വാക്കുകൾ സന്ദർശന ചെക്ക്‌ലിസ്റ്റിൽ ചേർക്കുക",
      reviewed: false,
    },
    "consultation.task.failed": {
      text: "ജോലി ചേർക്കാനായില്ല. സന്ദർശനങ്ങളിലെ പട്ടിക പരിശോധിക്കുക.",
      reviewed: false,
    },
    "consultation.task.select": {
      text: "ഡോക്ടർ എന്ന് അടയാളപ്പെടുത്തിയ ഒരു ഖണ്ഡികയിൽ നിന്ന് 300 അക്ഷരം വരെ തിരഞ്ഞെടുക്കുക.",
      reviewed: false,
    },
    "consultation.transcript.backLatest": {
      text: "ഏറ്റവും പുതിയ പതിപ്പിലേക്ക് മടങ്ങുക",
      reviewed: false,
    },
    "consultation.transcript.loading": {
      text: "ട്രാൻസ്ക്രിപ്റ്റ് ലോഡ് ചെയ്യുന്നു.",
      reviewed: false,
    },
    "consultation.transcript.title": { text: "ട്രാൻസ്ക്രിപ്റ്റ്", reviewed: false },
  },
  hi: {
    "consultation.title": { text: "परामर्श", reviewed: false },
    "consultation.answer.checking": { text: "जाँच हो रही है…", reviewed: false },
    "consultation.answer.checkingTranscript": {
      text: "ट्रांसक्रिप्ट की जाँच हो रही है…",
      reviewed: false,
    },
    "consultation.answer.choose": { text: "संभावित उत्तर चुनें", reviewed: false },
    "consultation.answer.confirmDoctor": {
      text: "पुष्टि करें कि डॉक्टर ने यह कहा था",
      reviewed: false,
    },
    "consultation.answer.confirmed": { text: "पुष्टि की गई", reviewed: false },
    "consultation.answer.confirmSpeaker": {
      text: "सहेजने से पहले पुष्टि करें कि यह किसने कहा",
      reviewed: false,
    },
    "consultation.answer.mark": {
      text: "उत्तर दिया गया चिह्नित करें",
      reviewed: false,
    },
    "consultation.answer.none": {
      text: "कोई उत्तर चुना नहीं गया",
      reviewed: false,
    },
    "consultation.answer.notFound": {
      text: "कोई स्पष्ट उत्तर नहीं मिला।",
      reviewed: false,
    },
    "consultation.answer.open": { text: "अभी खुला है", reviewed: false },
    "consultation.answer.quote": {
      text: "ट्रांसक्रिप्ट का उद्धरण",
      reviewed: false,
    },
    "consultation.answer.reopen": { text: "प्रश्न फिर से खोलें", reviewed: false },
    "consultation.answer.speakerConfirmed": {
      text: "इस उत्तर के लिए बोलने वाले की पुष्टि हो गई",
      reviewed: false,
    },
    "consultation.answer.suggested": { text: "सुझाया गया", reviewed: false },
    "consultation.answer.unavailable": {
      text: "अपने-आप मिलान उपलब्ध नहीं है। आप फिर भी ट्रांसक्रिप्ट देख सकते हैं।",
      reviewed: false,
    },
    "consultation.backToTranscripts": {
      text: "ट्रांसक्रिप्ट पर वापस जाएँ",
      reviewed: false,
    },
    "consultation.chooseProfile": {
      text: "पहले एक प्रोफ़ाइल चुनें।",
      reviewed: false,
    },
    "consultation.discard.confirm": {
      one: "यह ट्रांसक्रिप्ट और {count} संशोधन हटाएँ? यह वापस नहीं होगा।",
      other: "यह ट्रांसक्रिप्ट और सभी {count} संशोधन हटाएँ? यह वापस नहीं होगा।",
      reviewed: false,
    },
    "consultation.discard.confirm.no": { text: "रहने दें", reviewed: false },
    "consultation.discard.confirm.yes": { text: "हटाएँ", reviewed: false },
    "consultation.discard.transcript": {
      text: "ट्रांसक्रिप्ट हटाएँ",
      reviewed: false,
    },
    "consultation.edit.cancel": { text: "संपादन रद्द करें", reviewed: false },
    "consultation.edit.save": { text: "संशोधन {n} के रूप में सहेजें", reviewed: false },
    "consultation.edit.speaker": {
      text: "अनुच्छेद {n} का बोलने वाला",
      reviewed: false,
    },
    "consultation.edit.start": { text: "ट्रांसक्रिप्ट संपादित करें", reviewed: false },
    "consultation.edit.text": { text: "अनुच्छेद {n} का पाठ", reviewed: false },
    "consultation.enter.hint": {
      text: "जो कहा गया उसे चिपकाएँ, या एक काल्पनिक परामर्श आज़माएँ।",
      reviewed: false,
    },
    "consultation.enter.title": {
      text: "एक ट्रांसक्रिप्ट दर्ज करें",
      reviewed: false,
    },
    "consultation.enter.toggle": {
      text: "टाइप करें या डेमो इस्तेमाल करें",
      reviewed: false,
    },
    "consultation.error.discard": {
      text: "यह ट्रांसक्रिप्ट हटाया नहीं जा सका।",
      reviewed: false,
    },
    "consultation.error.emptyParagraph": {
      text: "एक अनुच्छेद खाली है। पाठ जोड़ें, या मूल शब्द रखें।",
      reviewed: false,
    },
    "consultation.error.load": {
      text: "यह ट्रांसक्रिप्ट लोड नहीं हो सका।",
      reviewed: false,
    },
    "consultation.error.save": {
      text: "यह संशोधन सहेजा नहीं जा सका। आपके बदलाव अब भी यहीं हैं।",
      reviewed: false,
    },
    "consultation.form.addError": {
      text: "ट्रांसक्रिप्ट नहीं जोड़ा जा सका। कुछ भी सहेजा नहीं गया।",
      reviewed: false,
    },
    "consultation.form.demoHint": {
      text: "परीक्षण के लिए काल्पनिक संवाद। यह असली परामर्श नहीं है और चिकित्सा सलाह नहीं है।",
      reviewed: false,
    },
    "consultation.form.demoLabel": { text: "डेमो परामर्श", reviewed: false },
    "consultation.form.hint": {
      text: "जो कहा गया वह टाइप करें, या एक काल्पनिक डेमो परामर्श खोलें। आपकी पुष्टि होने तक कुछ भी देखभाल योजना तक नहीं पहुँचेगा।",
      reviewed: false,
    },
    "consultation.form.language": {
      text: "ट्रांसक्रिप्ट की भाषा",
      reviewed: false,
    },
    "consultation.form.source": { text: "स्रोत", reviewed: false },
    "consultation.form.sourceDemo": {
      text: "डेमो परामर्श (काल्पनिक संवाद)",
      reviewed: false,
    },
    "consultation.form.sourceTyped": {
      text: "जो कहा गया वह टाइप करें या चिपकाएँ",
      reviewed: false,
    },
    "consultation.form.submit": { text: "ट्रांसक्रिप्ट जोड़ें", reviewed: false },
    "consultation.form.transcript": { text: "ट्रांसक्रिप्ट", reviewed: false },
    "consultation.form.transcriptHint": {
      text: "बोलने वालों या विषयों के बीच एक खाली पंक्ति छोड़ें। बाद में बता सकते हैं कि किसने क्या कहा।",
      reviewed: false,
    },
    "consultation.goToToday": { text: "आज पर जाएँ", reviewed: false },
    "consultation.group.followUp": { text: "फ़ॉलो-अप", reviewed: false },
    "consultation.group.medicineCourse": {
      text: "दवा का कोर्स",
      reviewed: false,
    },
    "consultation.group.medicines": { text: "दवाएँ", reviewed: false },
    "consultation.group.nextSteps": { text: "अगले कदम", reviewed: false },
    "consultation.group.testToArrange": {
      text: "करवाने वाला टेस्ट",
      reviewed: false,
    },
    "consultation.item.followUp": { text: "फ़ॉलो-अप", reviewed: false },
    "consultation.item.measurement": { text: "माप का काम", reviewed: false },
    "consultation.item.medicine": { text: "दवा", reviewed: false },
    "consultation.item.note": { text: "नोट", reviewed: false },
    "consultation.keep.label": { text: "इस डिवाइस पर रखें", reviewed: false },
    "consultation.keep.offHint": {
      text: "बंद: पेज रीलोड करने या छोड़ने पर हट जाएगा।",
      reviewed: false,
    },
    "consultation.keep.onHint": {
      text: "आपके हटाने तक इस प्रोफ़ाइल के लिए सहेजा रहेगा। एन्क्रिप्टेड नहीं है।",
      reviewed: false,
    },
    "consultation.loadError": {
      text: "ट्रांसक्रिप्ट लोड नहीं हो सके।",
      reviewed: false,
    },
    "consultation.loading": { text: "लोड हो रहा है।", reviewed: false },
    "consultation.more.toggle": { text: "एक और आइटम जोड़ें", reviewed: false },
    "consultation.question.add": { text: "प्रश्न जोड़ें", reviewed: false },
    "consultation.question.back": {
      text: "परामर्श पर वापस जाएँ",
      reviewed: false,
    },
    "consultation.question.cancel": {
      text: "रिकॉर्डिंग रद्द करें",
      reviewed: false,
    },
    "consultation.question.full": {
      text: "{max} प्रश्न जोड़े गए।",
      reviewed: false,
    },
    "consultation.question.keptHint": {
      text: "आप हटाने तक जोड़े गए प्रश्न इस प्रोफ़ाइल के लिए इसी डिवाइस पर रहेंगे। मुलाकात के बाद इन्हें ट्रांसक्रिप्ट के साथ देखें।",
      reviewed: false,
    },
    "consultation.question.notice.added": {
      text: "प्रश्न सहेजा गया।",
      reviewed: false,
    },
    "consultation.question.notice.canceled": {
      text: "रिकॉर्डिंग रद्द की गई।",
      reviewed: false,
    },
    "consultation.question.notice.heard": {
      text: "लिखा गया प्रश्न जाँचें, फिर जोड़ें।",
      reviewed: false,
    },
    "consultation.question.notice.removed": {
      text: "प्रश्न हटाया गया।",
      reviewed: false,
    },
    "consultation.question.notice.saveFailed": {
      text: "बदलाव सहेजा नहीं जा सका। फिर से कोशिश करें।",
      reviewed: false,
    },
    "consultation.question.notice.transcribeFailed": {
      text: "प्रश्न को लिखा नहीं जा सका। फिर कोशिश करें या टाइप करें।",
      reviewed: false,
    },
    "consultation.question.notice.tryShorter": {
      text: "छोटा प्रश्न आज़माएँ, या यहाँ टाइप करें।",
      reviewed: false,
    },
    "consultation.question.paused": {
      text: "रिकॉर्डिंग रुकी हुई है।",
      reviewed: false,
    },
    "consultation.question.preparing": {
      text: "आपका प्रश्न तैयार हो रहा है।",
      reviewed: false,
    },
    "consultation.question.recording": {
      text: "आपका प्रश्न रिकॉर्ड हो रहा है।",
      reviewed: false,
    },
    "consultation.question.remove": { text: "हटाएँ", reviewed: false },
    "consultation.question.removeAria": {
      text: "प्रश्न {n} हटाएँ",
      reviewed: false,
    },
    "consultation.question.saving": { text: "सहेजा जा रहा है…", reviewed: false },
    "consultation.question.speak": {
      text: "{language} में प्रश्न बोलें",
      reviewed: false,
    },
    "consultation.question.speechHint": {
      text: "अगर आप बोलते हैं, तो उसे लिखने के लिए Sva स्पीच सेवा को रिकॉर्डिंग भेजी जाएगी।",
      reviewed: false,
    },
    "consultation.question.stop": { text: "रोकें और प्रश्न लिखें", reviewed: false },
    "consultation.question.title": {
      text: "डॉक्टर के लिए प्रश्न",
      reviewed: false,
    },
    "consultation.question.yours": { text: "आपका प्रश्न", reviewed: false },
    "consultation.record.again": { text: "फिर से रिकॉर्ड करें", reviewed: false },
    "consultation.record.announce.attesting": {
      text: "रिकॉर्ड करने से पहले पुष्टि करें कि सभी सहमत हैं।",
      reviewed: false,
    },
    "consultation.record.announce.cancelled": {
      text: "रिकॉर्डिंग रद्द की गई। ऑडियो हटा दिया गया।",
      reviewed: false,
    },
    "consultation.record.announce.done": {
      text: "ट्रांसक्रिप्ट तैयार है।",
      reviewed: false,
    },
    "consultation.record.announce.error": {
      text: "रिकॉर्डिंग रुक गई। संदेश देखें।",
      reviewed: false,
    },
    "consultation.record.announce.listening": {
      text: "रिकॉर्ड हो रहा है।",
      reviewed: false,
    },
    "consultation.record.announce.paused": {
      text: "रिकॉर्डिंग रुकी हुई है।",
      reviewed: false,
    },
    "consultation.record.announce.requesting": {
      text: "माइक्रोफ़ोन की अनुमति का इंतज़ार है।",
      reviewed: false,
    },
    "consultation.record.announce.stopping": {
      text: "रिकॉर्डिंग रुक गई। आपका ट्रांसक्रिप्ट तैयार हो रहा है।",
      reviewed: false,
    },
    "consultation.record.announce.transcribing": {
      text: "आपका ट्रांसक्रिप्ट तैयार हो रहा है।",
      reviewed: false,
    },
    "consultation.record.cancel": { text: "रद्द करें", reviewed: false },
    "consultation.record.cancelAria": {
      text: "रद्द करें और ऑडियो हटाएँ",
      reviewed: false,
    },
    "consultation.record.checkAgain": { text: "फिर से जाँचें", reviewed: false },
    "consultation.record.checking": {
      text: "बोलने की पहचान जाँची जा रही है।",
      reviewed: false,
    },
    "consultation.record.consent.audio": { text: "ऑडियो", reviewed: false },
    "consultation.record.consent.audioValue": {
      text: "इस पेज की मेमोरी में रहता है, ट्रांसक्रिप्शन के बाद हटा दिया जाता है। कभी सहेजा नहीं जाता।",
      reviewed: false,
    },
    "consultation.record.consent.close": { text: "रद्द करें", reviewed: false },
    "consultation.record.consent.demoNote": {
      text: "आपकी पुष्टि के बाद ही माइक्रोफ़ोन की अनुमति माँगी जाएगी। यह एक डेमो सहमति रिकॉर्ड है, कानूनी प्रमाण नहीं।",
      reviewed: false,
    },
    "consultation.record.consent.destination": {
      text: "ऑडियो कहाँ जाता है",
      reviewed: false,
    },
    "consultation.record.consent.destinationCloud": {
      text: "एक बार Sarvam क्लाउड (Sarvam AI, भारत) को भेजा जाता है। किसी और सेवा को नहीं।",
      reviewed: false,
    },
    "consultation.record.consent.destinationLocal": {
      text: "एक बार Sva स्पीच सेवा को भेजा जाता है। किसी और सेवा को नहीं।",
      reviewed: false,
    },
    "consultation.record.consent.eyebrow": {
      text: "रिकॉर्ड करने से पहले",
      reviewed: false,
    },
    "consultation.record.consent.heading": {
      text: "क्या यहाँ मौजूद सभी लोग रिकॉर्ड होने के लिए सहमत हैं?",
      reviewed: false,
    },
    "consultation.record.consent.keepHint": {
      text: "पेज रीलोड करने या छोड़ने के बाद। एन्क्रिप्टेड नहीं है।",
      reviewed: false,
    },
    "consultation.record.consent.keepLabel": {
      text: "ट्रांसक्रिप्ट इस डिवाइस पर रखें",
      reviewed: false,
    },
    "consultation.record.consent.language": {
      text: "इस मुलाकात में बोली गई भाषा",
      reviewed: false,
    },
    "consultation.record.consent.languageHint": {
      text: "मिली-जुली भाषा हो तो मुख्य भाषा चुनें।",
      reviewed: false,
    },
    "consultation.record.consent.limit": { text: "सीमा", reviewed: false },
    "consultation.record.consent.limitValue": {
      text: "2:00, फिर रुककर ट्रांसक्रिप्ट बनेगा",
      reviewed: false,
    },
    "consultation.record.consent.notNow": { text: "अभी नहीं", reviewed: false },
    "consultation.record.consent.profile": { text: "प्रोफ़ाइल", reviewed: false },
    "consultation.record.consent.purpose": { text: "उद्देश्य", reviewed: false },
    "consultation.record.consent.purposeValue": {
      text: "आपके देखने और संपादित करने के लिए एक ट्रांसक्रिप्ट",
      reviewed: false,
    },
    "consultation.record.consent.start": {
      text: "सभी सहमत हैं, रिकॉर्डिंग शुरू करें",
      reviewed: false,
    },
    "consultation.record.discardAgain": {
      text: "हटाकर फिर से रिकॉर्ड करें",
      reviewed: false,
    },
    "consultation.record.failure.denied": {
      text: "माइक्रोफ़ोन की पहुँच रोकी गई है। रिकॉर्ड करने के लिए ब्राउज़र की साइट सेटिंग में इस साइट के लिए माइक्रोफ़ोन चालू करें, फिर फिर से रिकॉर्ड करें चुनें। ट्रांसक्रिप्ट हाथ से जोड़ने के लिए टाइप करें या डेमो इस्तेमाल करें चुनें।",
      reviewed: false,
    },
    "consultation.record.failure.invalidReply": {
      text: "Sva ने अप्रत्याशित जवाब भेजा। कुछ भी नहीं खुला।",
      reviewed: false,
    },
    "consultation.record.failure.noMic": {
      text: "काम करता माइक्रोफ़ोन नहीं मिला। जाँचें कि एक जुड़ा है और कोई दूसरा ऐप उसे इस्तेमाल नहीं कर रहा। ट्रांसक्रिप्ट हाथ से जोड़ने के लिए टाइप करें या डेमो इस्तेमाल करें चुनें।",
      reviewed: false,
    },
    "consultation.record.failure.noSpeech": {
      text: "रिकॉर्डिंग में कोई आवाज़ नहीं सुनाई दी। ऑडियो हटा दिया गया। ट्रांसक्रिप्ट हाथ से जोड़ने के लिए टाइप करें या डेमो इस्तेमाल करें चुनें।",
      reviewed: false,
    },
    "consultation.record.failure.recorder": {
      text: "रिकॉर्डिंग विफल रही और कुछ भी नहीं रखा गया। ट्रांसक्रिप्ट हाथ से जोड़ने के लिए टाइप करें या डेमो इस्तेमाल करें चुनें।",
      reviewed: false,
    },
    "consultation.record.failure.rejected": {
      text: "Sva इस रिकॉर्डिंग का उपयोग नहीं कर सका। ऑडियो हटा दिया गया। ट्रांसक्रिप्ट हाथ से जोड़ने के लिए टाइप करें या डेमो इस्तेमाल करें चुनें।",
      reviewed: false,
    },
    "consultation.record.failure.tooLarge": {
      text: "रिकॉर्डिंग बहुत बड़ी हो गई और हटा दी गई। ट्रांसक्रिप्ट हाथ से जोड़ने के लिए टाइप करें या डेमो इस्तेमाल करें चुनें।",
      reviewed: false,
    },
    "consultation.record.failure.tooLong": {
      text: "रिकॉर्डिंग 2 मिनट से लंबी थी और हटा दी गई। छोटी क्लिप रिकॉर्ड करें। ट्रांसक्रिप्ट हाथ से जोड़ने के लिए टाइप करें या डेमो इस्तेमाल करें चुनें।",
      reviewed: false,
    },
    "consultation.record.failure.unavailable": {
      text: "वॉइस प्रोसेसिंग उपलब्ध नहीं है। आपके सहेजे गए रिकॉर्ड अब भी इसी डिवाइस पर हैं।",
      reviewed: false,
    },
    "consultation.record.failure.unsupported": {
      text: "यह ब्राउज़र यहाँ ऑडियो रिकॉर्ड नहीं कर सकता। रिकॉर्डिंग के लिए सुरक्षित कनेक्शन पर नया ब्राउज़र चाहिए। ट्रांसक्रिप्ट हाथ से जोड़ने के लिए टाइप करें या डेमो इस्तेमाल करें चुनें।",
      reviewed: false,
    },
    "consultation.record.hint": {
      text: "इस डिवाइस के माइक्रोफ़ोन से 2:00 तक। कुछ भी देखभाल योजना तक पहुँचने से पहले आप ट्रांसक्रिप्ट देखते हैं।",
      reviewed: false,
    },
    "consultation.record.openFailed": {
      text: "ट्रांसक्रिप्ट नहीं खुल सका। कुछ भी नहीं सहेजा गया।",
      reviewed: false,
    },
    "consultation.record.openInvalid": {
      text: "ट्रांसक्रिप्ट नहीं खोला जा सका। ट्रांसक्रिप्ट हाथ से जोड़ने के लिए टाइप करें या डेमो इस्तेमाल करें चुनें।",
      reviewed: false,
    },
    "consultation.record.pause": { text: "रोकें", reviewed: false },
    "consultation.record.prepareQuestions": {
      text: "डॉक्टर के लिए प्रश्न तैयार करें",
      reviewed: false,
    },
    "consultation.record.questionsCount": {
      text: "डॉक्टर के लिए प्रश्न ({n})",
      reviewed: false,
    },
    "consultation.record.resume": { text: "फिर शुरू करें", reviewed: false },
    "consultation.record.start": { text: "रिकॉर्डिंग शुरू करें", reviewed: false },
    "consultation.record.status.autoStopped": {
      text: "2:00 की सीमा पर रिकॉर्डिंग रुक गई। इसमें 2 मिनट तक लग सकते हैं।",
      reviewed: false,
    },
    "consultation.record.status.left": {
      text: "{left} बाकी। रिकॉर्डिंग खत्म होने पर आपका ट्रांसक्रिप्ट दिखेगा।",
      reviewed: false,
    },
    "consultation.record.status.limitOf": {
      text: "{limit} में",
      reviewed: false,
    },
    "consultation.record.status.paused": {
      text: "रिकॉर्डिंग रुकी हुई है",
      reviewed: false,
    },
    "consultation.record.status.preparing": {
      text: "आपका ट्रांसक्रिप्ट तैयार हो रहा है",
      reviewed: false,
    },
    "consultation.record.status.recording": {
      text: "रिकॉर्ड हो रहा है",
      reviewed: false,
    },
    "consultation.record.status.takeUp": {
      text: "इसमें 2 मिनट तक लग सकते हैं।",
      reviewed: false,
    },
    "consultation.record.status.waiting": {
      text: "माइक्रोफ़ोन की अनुमति का इंतज़ार है",
      reviewed: false,
    },
    "consultation.record.stop": {
      text: "रोकें और ट्रांसक्रिप्ट बनाएँ",
      reviewed: false,
    },
    "consultation.record.sttOff": {
      text: "बोलने की पहचान अभी उपलब्ध नहीं है, इसलिए रिकॉर्डिंग बंद है। ट्रांसक्रिप्ट हाथ से जोड़ने के लिए टाइप करें या डेमो इस्तेमाल करें चुनें।",
      reviewed: false,
    },
    "consultation.record.sttOffWith": {
      text: "बोलने की पहचान अभी उपलब्ध नहीं है, इसलिए रिकॉर्डिंग बंद है। {status} ट्रांसक्रिप्ट हाथ से जोड़ने के लिए टाइप करें या डेमो इस्तेमाल करें चुनें।",
      reviewed: false,
    },
    "consultation.record.title": { text: "परामर्श रिकॉर्ड करें", reviewed: false },
    "consultation.record.tryAgain": { text: "फिर कोशिश करें", reviewed: false },
    "consultation.retention.discarded": {
      text: "नहीं रखा गया: पेज रीलोड करने या छोड़ने पर हट जाएगा",
      reviewed: false,
    },
    "consultation.retention.kept": {
      text: "इस डिवाइस पर रखा गया है, एन्क्रिप्टेड नहीं है",
      reviewed: false,
    },
    "consultation.review.count": {
      one: "{count} आइटम देखें",
      other: "{count} आइटम देखें",
      reviewed: false,
    },
    "consultation.review.followUpNext": {
      text: "अगला फ़ॉलो-अप देखें",
      reviewed: false,
    },
    "consultation.review.medicine": { text: "दवा देखें", reviewed: false },
    "consultation.review.needed": {
      text: "आपकी समीक्षा ज़रूरी है",
      reviewed: false,
    },
    "consultation.review.play": { text: "प्रश्न चलाएँ", reviewed: false },
    "consultation.review.questionsTitle": { text: "आपके प्रश्न", reviewed: false },
    "consultation.review.readAloud": {
      text: "मेरा प्रश्न ज़ोर से पढ़ें",
      reviewed: false,
    },
    "consultation.review.stopReading": { text: "पढ़ना रोकें", reviewed: false },
    "consultation.review.title": { text: "मुलाकात की समीक्षा", reviewed: false },
    "consultation.review.updateFailed": {
      text: "वह प्रश्न अपडेट नहीं हो सका। ट्रांसक्रिप्ट फिर से खोलकर कोशिश करें।",
      reviewed: false,
    },
    "consultation.revision": { text: "संशोधन {n}", reviewed: false },
    "consultation.revision.history": { text: "संशोधन इतिहास", reviewed: false },
    "consultation.revision.meta": {
      text: "संशोधन {latest} में से {shown} · सहेजा गया {time}",
      reviewed: false,
    },
    "consultation.revision.metaOriginal": {
      text: "संशोधन {latest} में से {shown} · मूल स्रोत · सहेजा गया {time}",
      reviewed: false,
    },
    "consultation.revision.original": {
      text: "संशोधन {n} · मूल",
      reviewed: false,
    },
    "consultation.saved.delete": { text: "यह परामर्श हटाएँ", reviewed: false },
    "consultation.saved.empty": {
      text: "{name} के लिए अभी कोई सहेजा गया ट्रांसक्रिप्ट नहीं है। एक जोड़ते समय “इस डिवाइस पर रखें” चालू करें।",
      reviewed: false,
    },
    "consultation.saved.meta": {
      text: "{retention} · अपडेट किया गया {time}",
      reviewed: false,
    },
    "consultation.saved.title": { text: "सहेजे गए ट्रांसक्रिप्ट", reviewed: false },
    "consultation.source.cloud": {
      text: "रिकॉर्डिंग, Sarvam (क्लाउड) द्वारा ट्रांसक्रिप्ट की गई",
      reviewed: false,
    },
    "consultation.source.fixture": {
      text: "डेमो नमूना (काल्पनिक संवाद)",
      reviewed: false,
    },
    "consultation.source.local": {
      text: "रिकॉर्डिंग, Sva द्वारा ट्रांसक्रिप्ट की गई",
      reviewed: false,
    },
    "consultation.source.manual": { text: "हाथ से दर्ज", reviewed: false },
    "consultation.speaker.doctor": { text: "डॉक्टर", reviewed: false },
    "consultation.speaker.labeled": {
      text: "{who} (आपके द्वारा चिह्नित)",
      reviewed: false,
    },
    "consultation.speaker.patient": { text: "मरीज़", reviewed: false },
    "consultation.speaker.unknown": { text: "अज्ञात वक्ता", reviewed: false },
    "consultation.storageUnavailable": {
      text: "इस ब्राउज़र में लोकल स्टोरेज नहीं खुल सका। सामान्य (निजी नहीं) विंडो आज़माएँ।",
      reviewed: false,
    },
    "consultation.summary.added": {
      text: "चेकलिस्ट में जोड़ा गया",
      reviewed: false,
    },
    "consultation.summary.confirm": { text: "पुष्टि करें और जोड़ें", reviewed: false },
    "consultation.summary.confirmAria": {
      text: "डॉक्टर का निर्देश पुष्टि करें और जोड़ें: {text}",
      reviewed: false,
    },
    "consultation.summary.confirmSpeaker": {
      text: "सहेजने से पहले पुष्टि करें कि यह किसने कहा",
      reviewed: false,
    },
    "consultation.summary.finding": {
      text: "मुख्य उद्धरण खोजे जा रहे हैं…",
      reviewed: false,
    },
    "consultation.summary.none": {
      text: "कोई स्पष्ट मुख्य बातें नहीं मिलीं।",
      reviewed: false,
    },
    "consultation.summary.openTranscript": {
      text: "ट्रांसक्रिप्ट खोलें",
      reviewed: false,
    },
    "consultation.summary.taskFailed": {
      text: "काम नहीं जोड़ा जा सका। मुलाकातों में अपनी चेकलिस्ट देखें।",
      reviewed: false,
    },
    "consultation.summary.taskSaved": {
      text: "काम “अगली मुलाकात से पहले” में जोड़ा गया।",
      reviewed: false,
    },
    "consultation.summary.tasksHint": {
      text: "पुष्टि करें कि डॉक्टर ने ये ठीक-ठीक शब्द आपकी चेकलिस्ट में जोड़ने का निर्देश दिया था।",
      reviewed: false,
    },
    "consultation.summary.tasksTitle": {
      text: "अगली मुलाकात के लिए सुझाए गए काम",
      reviewed: false,
    },
    "consultation.summary.title": { text: "मुलाकात का सारांश", reviewed: false },
    "consultation.summary.unavailable": {
      text: "सारांश उपलब्ध नहीं है। आप फिर भी ट्रांसक्रिप्ट खोल सकते हैं।",
      reviewed: false,
    },
    "consultation.task.added": {
      text: "काम “अगली मुलाकात से पहले” में जोड़ा गया।",
      reviewed: false,
    },
    "consultation.task.addSelected": {
      text: "चुने गए शब्द मुलाकात की चेकलिस्ट में जोड़ें",
      reviewed: false,
    },
    "consultation.task.failed": {
      text: "काम नहीं जोड़ा जा सका। मुलाकातों की सूची देखें।",
      reviewed: false,
    },
    "consultation.task.select": {
      text: "“डॉक्टर” चिह्नित एक अनुच्छेद से अधिकतम 300 अक्षर चुनें।",
      reviewed: false,
    },
    "consultation.transcript.backLatest": {
      text: "नवीनतम संशोधन पर वापस जाएँ",
      reviewed: false,
    },
    "consultation.transcript.loading": {
      text: "ट्रांसक्रिप्ट लोड हो रहा है।",
      reviewed: false,
    },
    "consultation.transcript.title": { text: "ट्रांसक्रिप्ट", reviewed: false },
  },
};

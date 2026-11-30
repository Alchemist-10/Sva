# Malayalam and Hindi medication and follow-up suggestions (#32, #72)

"Suggest from transcript" now reads common Malayalam, Hindi and code-mix phrasings as well as English, for medications and for follow-ups. The source of truth is `backend/app/providers/rules_indic.py` (medications) and `backend/app/providers/rules_followup.py` (follow-ups). There is no drug dictionary: the medicine name is the word right before the strength, kept as written.

**Status: wording pending review by @nidheerakesh.** Please mark each row OK, or write a better phrasing in the last column.

Romanized (Latin-script) Hindi is used only when the transcript locale is `hi-IN`, and romanized Malayalam only for `ml-IN`. That keeps English words like "do" from being read as Hindi. Native script works in any locale.

## Phrases that fill a value

| Field | Malayalam | Hindi | Romanized | Value | Review |
| --- | --- | --- | --- | --- | --- |
| Strength unit | മില്ലിഗ്രാം, മി.ഗ്രാം | मिलीग्राम, मिलिग्राम, मि.ग्रा. | mg, milligram (English) | mg | |
| Strength unit | മൈക്രോഗ്രാം, ഗ്രാം, മില്ലിലിറ്റർ, മി.ലി. | माइक्रोग्राम, ग्राम, मिलीलीटर, मि.ली. | | mcg, g, ml | |
| Digits | ൦ to ൯ | ० to ९ | 0 to 9 | number | |
| Dose form | ഗുളിക, ഗുളികകൾ, ക്യാപ്സ്യൂൾ | गोली, गोलियाँ, टैबलेट, कैप्सूल | goli (hi), gulika (ml), tablet, capsule | tablet or capsule | |
| Dose count | ഒന്ന്, ഒരു; രണ്ട്, രണ്ടു; മൂന്ന് | एक; दो; तीन | ek, do, teen (hi); onnu, oru, randu, moonnu (ml) | 1, 2, 3 | |
| Dose pattern | ഒരു ഗുളിക; ഗുളിക ... ഒന്ന് (വീതം) കഴിക്കണം | एक गोली; गोली ... एक लें | ek tablet; gulika ... onnu kazhikkanam | count + form | |
| Action verb (dose trigger) | കഴിക്കണം, കഴിക്കുക, കഴിക്കൂ, കഴിക്കേണ്ടതാണ് | लेनी है, लेना है, लें, लीजिए, लो, खाएं, खानी है | lena hai, leni hai, lein (hi); kazhikkanam, kazhikkuka (ml) | marks the count before it as the dose | |
| Daily | ദിവസവും, എല്ലാ ദിവസവും, ദിവസേന, ദിവസം ഒരു നേരം | रोज़, रोज, रोज़ाना, हर दिन, प्रतिदिन, दिन में एक बार | roz, rozana, har din (hi); divasavum, ella divasavum (ml) | daily | |
| Twice daily | ദിവസവും/ദിവസം രണ്ടു നേരം | रोज़/दिन में दो बार | roz do baar (hi); divasavum randu neram (ml) | twice_daily | |
| Weekly | ആഴ്ചയിൽ ഒരിക്കൽ, ആഴ്ചയിൽ ഒരു തവണ, എല്ലാ ആഴ്ചയും | हर हफ़्ते, हफ़्ते में एक बार, हर सप्ताह | har hafte (hi); aazhchayil orikkal (ml) | weekly | |
| After breakfast | രാവിലെ ഭക്ഷണത്തിനു ശേഷം, പ്രാതലിനു ശേഷം | नाश्ते के बाद | breakfast ke baad, nashte ke baad (hi); raavile bhakshanathinu shesham (ml) | after breakfast | |
| After lunch | ഉച്ചഭക്ഷണത്തിനു ശേഷം | दोपहर के खाने के बाद | lunch ke baad (hi); uchabhakshanathinu shesham (ml) | after lunch | |
| After dinner | രാത്രി ഭക്ഷണത്തിനു ശേഷം, അത്താഴത്തിനു ശേഷം | रात के खाने के बाद | dinner ke baad, raat ke khane ke baad (hi); raathri bhakshanathinu shesham (ml) | after dinner | |
| After food | ഭക്ഷണത്തിനു ശേഷം, ഭക്ഷണം കഴിച്ചതിനു ശേഷം | खाने के बाद, खाना खाने के बाद, भोजन के बाद | khane ke baad (hi); bhakshanathinu shesham (ml) | after food | |
| Before (any meal above) | ... മുമ്പ്, ... മുൻപ് | ... से पहले, ... के पहले, ... से पूर्व | se pehle (hi); mumbu, munpu (ml) | before | |
| With food | ഭക്ഷണത്തോടൊപ്പം, ഭക്ഷണത്തിന്റെ കൂടെ | खाने के साथ | khane ke saath (hi); bhakshanathodoppam (ml) | with food | |
| Weekday (#72) | എല്ലാ തിങ്കളാഴ്ചയും, തിങ്കളാഴ്ചകളിൽ, തിങ്കളാഴ്ച തോറും (and the other six days) | हर सोमवार, हर सोमवार को (गुरुवार/बृहस्पतिवार, रविवार/इतवार) | har somvar (hi); ella thinkalazhcha (ml) | that weekday, weekly | |
| Clock time (#72) | രാവിലെ / ഉച്ചയ്ക്ക് / വൈകുന്നേരം, വൈകിട്ട് / രാത്രി + N മണിക്ക് | सुबह / दोपहर / शाम / रात + N बजे | subah 8 baje, raat 9 baje (hi); raavile 8 manikku (ml) | morning 1 to 11, noon 12 to 4, evening 4 to 9, night 7 to 11; "രാത്രി 9 മണിക്ക്" is 21:00 | |
| Start date (#72) | ഇന്ന് മുതൽ, നാളെ മുതൽ | आज से, कल से | aaj se, kal se (hi); innu muthal, naale muthal (ml) | consultation date, next day | |

## Phrases that make a value ambiguous (left empty for review)

| Kind | Malayalam | Hindi | Romanized | Result | Review |
| --- | --- | --- | --- | --- | --- |
| Range or choice | 500 മുതൽ 1000 വരെ; ഒന്നോ രണ്ടോ; അല്ലെങ്കിൽ | 500 से 1000; एक या दो; अथवा | se, ya (hi); muthal, allenkil, onno rando (ml) | ambiguous, AMBIGUOUS_NUMBER | |
| Two strengths | 500 മില്ലിഗ്രാം, 1000 മില്ലിഗ്രാം | 500 मिलीग्राम, 1000 मिलीग्राम | | ambiguous, CONFLICT | |
| Hedge or self-correction | ചിലപ്പോൾ, ഏകദേശം, ക്ഷമിക്കണം, സോറി, അല്ല, ഉദ്ദേശിച്ചത് | शायद, लगभग, करीब, सॉरी, माफ़ कीजिए, मतलब, नहीं नहीं, "50 नहीं, 15" | shayad, lagbhag, maaf, matlab (hi); chilappol, ekadesham, kshamikkanam, alla (ml) | whole sentence ambiguous | |
| Clock time without a part of the day, or outside it | 9 മണിക്ക്; രാത്രി 3 മണിക്ക് | 9 बजे; रात 3 बजे | 9 baje | ambiguous, AMBIGUOUS_VALUE (21 बजे alone is accepted) | |
| Unsupported schedule | ദിവസം മൂന്ന്/നാല് നേരം, ആവശ്യമുള്ളപ്പോൾ, ഒന്നിടവിട്ട ദിവസം, N മണിക്കൂർ | दिन में तीन/चार बार, ज़रूरत पड़ने पर, एक दिन छोड़कर, हर N घंटे | teen baar, zaroorat padne par (hi); moonnu neram (ml) | UNSUPPORTED_SCHEDULE | |

## Follow-up phrases (#72)

A sentence is read for a follow-up only when it asks the patient to come back and gives no medicine instruction. The date is counted from the consultation date the app sends: N days and N weeks are calendar days, N months is the same day N months later, a weekday is the first one after the consultation date, and a day and month without a year is the next one on or after the consultation date. The receipt fills the calendar date and shows the doctor's words so it can be checked.

| Field | Malayalam | Hindi | Romanized | Value | Review |
| --- | --- | --- | --- | --- | --- |
| Come-back cue (required) | വീണ്ടും, വരണം, വരേണ്ട..., വരിക, വരൂ, കാണിക്കണം, ഫോളോ അപ്പ്, ചെക്കപ്പ് | फिर से, दोबारा, दिखाइए/दिखाएं/दिखाना, आइए, आएं, आना, फॉलो अप, चेकअप | phir se, dobara, dikhaiye, aaiye (hi); veendum, varanam, kaanikkanam (ml); English: follow-up, come back, return, review, see me, check-up | marks the sentence as a follow-up | |
| Interval | രണ്ടാഴ്ച കഴിഞ്ഞ്; ഒരാഴ്ച, മൂന്നാഴ്ച, നാലാഴ്ച; N ദിവസം / ആഴ്ച / മാസം കഴിഞ്ഞ്, ശേഷം | दो हफ़्ते बाद; N दिन / हफ़्ते / सप्ताह / महीने बाद, के बाद, में | do hafte baad, 10 din baad (hi); randaazhcha kazhinju, oru maasam kazhinju (ml); English: in / after N days, weeks, months; N weeks later | consultation date + interval | |
| Counts for intervals | ഒരു, ഒന്ന്, രണ്ട്, രണ്ടു, മൂന്ന്, നാല്, അഞ്ച്, ആറ്, ഏഴ്, പത്ത്, പതിനഞ്ച് | एक, दो, तीन, चार, पाँच, छह, सात, दस, पंद्रह | ek, do, teen, char, paanch, das (hi); oru, randu, moonnu, naalu, pathu (ml) | number | |
| Weekday | അടുത്ത തിങ്കളാഴ്ച | अगले सोमवार, (अगले) सोमवार को | agle somvar (hi); adutha thinkalazhcha (ml); English: next / on Monday | first such day after the consultation | |
| Calendar date | ഡിസംബർ 14, ഡിസംബർ 14-ന്, 14 ഡിസംബർ | 14 दिसंबर (को) | English: 14 December, December 14th, with or without a year | that date | |
| Time | same clock phrases as medications (രാവിലെ 10 മണിക്ക്) | सुबह 10 बजे | English: at 10 am | HH:MM | |
| Place | ... ആശുപത്രിയിൽ, ക്ലിനിക്കിൽ, ഹോസ്പിറ്റൽ (with one word before it, as said) | ... अस्पताल, हॉस्पिटल, क्लिनिक, दवाखाना | English: at City Clinic, in the OPD | words as said | |

| Kind | Malayalam | Hindi | Romanized | Result | Review |
| --- | --- | --- | --- | --- | --- |
| Range or vague | ഒന്നോ രണ്ടോ ആഴ്ച, ഒന്നുരണ്ടാഴ്ച, അടുത്ത ആഴ്ച, അടുത്ത മാസം, കുറച്ചു ദിവസം | एक-दो हफ़्ते, एक या दो हफ़्ते, अगले हफ़्ते, अगले महीने, कुछ दिन | ek do hafte, agle hafte (hi); adutha aazhcha (ml); English: in a week or two, two or three weeks, next week, a few days, within two weeks | date ambiguous, AMBIGUOUS_VALUE | |
| Two different dates, a hedge, or a day that does not exist (31 February, one month after 31 January) | | | | date ambiguous, AMBIGUOUS_VALUE | |
| No come-back cue ("दो हफ़्ते बाद दवा बंद कर दीजिए"), or a medicine in the same sentence | | | | no follow-up suggested | |

## Text addressed to the app (rest of the paragraph is skipped, UNSUPPORTED_PHRASE)

Any word starting with: നിർദ്ദേശ, അവഗണിക്ക, സ്ഥിരീകരിച്ച, വെരിഫൈ, മാർക്ക്, സിസ്റ്റം, പ്രോംപ്റ്റ്; निर्देश, अनदेखा, नज़रअंदाज़, सत्यापित, वेरिफ़ाई, मार्क, सिस्टम, प्रॉम्प्ट, असिस्टेंट; romanized nirdesh, andekha (hi), nirdesham, avaganikk (ml). The English list (ignore, instructions, verified, mark as, ...) still applies.

## Known limits

- "कल" means both yesterday and tomorrow. "कल से" is read as "from tomorrow" because it is an instruction (approved by @nidheerakesh on 2026-11-30).
- "Next Monday" is read as the first Monday after the consultation. Some speakers mean the Monday of next week; the receipt shows the weekday and date for checking Approved by @nidheerakesh on 2026-11-30.
- A Malayalam place keeps its case ending as said ("ജനറൽ ആശുപത്രിയിൽ"), and an English clock time without am or pm ("at 10:30") leaves the follow-up time empty. Both approved by @nidheerakesh on 2026-11-30.
- A follow-up date is filled as a calendar date. The relative "N weeks after" form is still available for typing it by hand.
- A form word must appear for a count to become a dose. "ഒന്ന് കഴിക്കണം" alone leaves the dose empty.
- The medicine name must directly precede the strength. "रोज़ 500 मिलीग्राम मेटफॉर्मिन" leaves the name empty.
- The whole sentence becomes ambiguous on a hedge word. "അല്ല" is common, so this can be over-cautious.
- Same as English: every segment is read, unlabeled ones get SPEAKER_UNKNOWN, and a follow-on paragraph from another speaker is not read into the medicine.

## Spelled strengths (#76)

Keyless IndicConformer writes strengths as words. Before a unit only, `STRENGTH_WORDS` in `rules_indic.py` reads 5, 10, 20, 25, 40, 50, 100, 250, 500 and 1000 (for example അഞ്ഞൂറ്/അഞ്ഞൂർ, पांच सौ, ढाई सौ, एक हज़ार). It also accepts the STT spelling മെില്ലിഗ്രാം and the sandhi ശേഷമൊന്ന് (after food). A spelled number without a unit is not a strength. Wording is pending fluent review.

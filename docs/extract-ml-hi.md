# Malayalam and Hindi medication suggestions (#32)

"Suggest from transcript" now reads common Malayalam, Hindi and code-mix phrasings as well as English. The source of truth is `backend/app/providers/rules_indic.py`. There is no drug dictionary: the medicine name is the word right before the strength, kept as written.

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

## Phrases that make a value ambiguous (left empty for review)

| Kind | Malayalam | Hindi | Romanized | Result | Review |
| --- | --- | --- | --- | --- | --- |
| Range or choice | 500 മുതൽ 1000 വരെ; ഒന്നോ രണ്ടോ; അല്ലെങ്കിൽ | 500 से 1000; एक या दो; अथवा | se, ya (hi); muthal, allenkil, onno rando (ml) | ambiguous, AMBIGUOUS_NUMBER | |
| Two strengths | 500 മില്ലിഗ്രാം, 1000 മില്ലിഗ്രാം | 500 मिलीग्राम, 1000 मिलीग्राम | | ambiguous, CONFLICT | |
| Hedge or self-correction | ചിലപ്പോൾ, ഏകദേശം, ക്ഷമിക്കണം, സോറി, അല്ല, ഉദ്ദേശിച്ചത് | शायद, लगभग, करीब, सॉरी, माफ़ कीजिए, मतलब, नहीं नहीं, "50 नहीं, 15" | shayad, lagbhag, maaf, matlab (hi); chilappol, ekadesham, kshamikkanam, alla (ml) | whole sentence ambiguous | |
| Unsupported schedule | ദിവസം മൂന്ന്/നാല് നേരം, ആവശ്യമുള്ളപ്പോൾ, ഒന്നിടവിട്ട ദിവസം, N മണിക്കൂർ | दिन में तीन/चार बार, ज़रूरत पड़ने पर, एक दिन छोड़कर, हर N घंटे | teen baar, zaroorat padne par (hi); moonnu neram (ml) | UNSUPPORTED_SCHEDULE | |

## Text addressed to the app (rest of the paragraph is skipped, UNSUPPORTED_PHRASE)

Any word starting with: നിർദ്ദേശ, അവഗണിക്ക, സ്ഥിരീകരിച്ച, വെരിഫൈ, മാർക്ക്, സിസ്റ്റം, പ്രോംപ്റ്റ്; निर्देश, अनदेखा, नज़रअंदाज़, सत्यापित, वेरिफ़ाई, मार्क, सिस्टम, प्रॉम्प्ट, असिस्टेंट; romanized nirdesh, andekha (hi), nirdesham, avaganikk (ml). The English list (ignore, instructions, verified, mark as, ...) still applies.

## Known limits

- Weekday names, clock times and start dates are English only.
- A form word must appear for a count to become a dose. "ഒന്ന് കഴിക്കണം" alone leaves the dose empty.
- The medicine name must directly precede the strength. "रोज़ 500 मिलीग्राम मेटफॉर्मिन" leaves the name empty.
- The whole sentence becomes ambiguous on a hedge word. "അല്ല" is common, so this can be over-cautious.
- Same as English: every segment is read, unlabeled ones get SPEAKER_UNKNOWN, and a follow-on paragraph from another speaker is not read into the medicine.

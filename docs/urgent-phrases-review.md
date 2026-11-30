# Short urgent phrasings review (#75)

Status: **approved by @nidheerakesh on 2026-11-30**, except "blacked out" and "collapsed", which were dropped for their non-medical senses. Rows marked "add" with "yes" are in both lists.

The phrases marked `add` are already on branch `issue/75-urgent-short` in `apps/web/lib/plan/urgent.ts` and its mirror in `backend/app/intent.py` (kept equal by `test_urgent_list_mirrors_the_web_list`). A phrase that is not approved must be removed from both lists, along with any shared case in `backend/tests/intent_cases.json` that uses it.

## How matching works

`isUrgent` (web) and `classify` (backend) normalize the text (NFKC, lower case, one apostrophe style, no ZWJ/ZWNJ, Malayalam chillu letters to consonant plus virama, Hindi nukta removed, chandrabindu folded to anusvara, single spaces), then do a plain **substring** check against each normalized phrase. Urgent is checked before every other rule. So a short phrase also matches every longer sentence that contains it, including negated ones, and there is no word boundary check.

Where a match shows up:

- Ask Ayu, typed or spoken (`lib/ayu/ask.ts`, `components/ayu/AskAyu.tsx`, the offline copy in `lib/ayu/rules.ts`, and `POST /v1/intent`): the 112 message replaces the answer and stops the mic and audio.
- Symptom log (`lib/plan/symptom.ts`, `lib/db/symptoms.ts`): urgent wording shows the 112 message and the repository refuses to store it. A false match means the user **cannot log that symptom**.
- Not used on consultation transcripts or extraction.

## Not reviewed by a clinician

These forms were chosen by a non-native, non-clinician pass. Hindi and Malayalam entries need fluent review; romanized spellings vary a lot and only common ones are listed.

## Phrase table

"Today returns" is `classify()` on `origin/main` (4fd3c71). `REPHRASE` means `UNSUPPORTED` / `unrecognized` with clarification `REPHRASE`, so the user is told Ayu did not understand.

| Phrase | Language | Category | Today returns | Proposed | Risk notes | Approve |
|---|---|---|---|---|---|---|
| can not breathe | en | breathlessness | REPHRASE | add | Same nose-block risk as existing "can't breathe" ("can not breathe through my nose"). || yes |
| not able to breathe | en | breathlessness | REPHRASE | add | Same nose-block risk. || yes |
| hard to breathe | en | breathlessness | REPHRASE | add | "hard to breathe through my nose with this cold" would match. || yes |
| short of breath | en | breathlessness | REPHRASE | add | Matches mild exertional use ("a bit short of breath on stairs"); such a symptom could no longer be logged. || yes |
| shortness of breath | en | breathlessness | REPHRASE | add | Same as above, and matches history ("had shortness of breath last year"). || yes |
| chest hurts | en | chest pain | REPHRASE | add | Low. || yes |
| chest is hurting | en | chest pain | REPHRASE | add | Low. || yes |
| pain in the chest | en | chest pain | REPHRASE | add | Low. || yes |
| blacked out | en | unconsciousness | REPHRASE | add | Non-medical use ("the screen blacked out", power cut). || no (dropped) |
| collapsed | en | unconsciousness | REPHRASE | add | Matches "collapsed lung" history, "collapsed vein", "the shelf collapsed". Broadest English addition; consider dropping. || no (dropped) |
| won't wake up | en | unconsciousness | REPHRASE | add | "the baby won't wake up for feeds" style use. || yes |
| will not wake up | en | unconsciousness | REPHRASE | add | As above. || yes |
| ശ്വാസം കിട്ടണില്ല | ml | breathlessness | REPHRASE | add | Colloquial spoken form of the listed ശ്വാസം കിട്ടുന്നില്ല. Low. || yes |
| ശ്വാസം മുട്ടുന്നു | ml | breathlessness | REPHRASE | add | Present tense only. Does not match ശ്വാസംമുട്ടൽ (asthma, the condition name). Also matches ശ്വാസം മുട്ടുന്നുണ്ട്. || yes |
| ശ്വാസംമുട്ടുന്നു | ml | breathlessness | REPHRASE | add | Joined spelling of the above. || yes |
| ശ്വാസതടസം | ml | breathlessness | REPHRASE | add | Single-സ spelling of the listed ശ്വാസതടസ്സം (common in typed and ASR output). || yes |
| ശ്വാസ തടസ്സം | ml | breathlessness | REPHRASE | add | Spaced spelling. || yes |
| ശ്വാസം എടുക്കാൻ പറ്റുന്നില്ല | ml | breathlessness | REPHRASE | add | Low. || yes |
| നെഞ്ചിന് വേദന | ml | chest pain | REPHRASE | add | Low. || yes |
| ചെസ്റ്റ് പെയിൻ | ml (code-mix) | chest pain | REPHRASE | add | English loan in Malayalam script. || yes |
| ബോധം കെട്ട | ml | unconsciousness | REPHRASE | add | Stem; matches ബോധം കെട്ടു and ബോധം കെട്ട് വീണു. || yes |
| ബോധംകെട്ട | ml | unconsciousness | REPHRASE | add | Joined spelling. || yes |
| ബോധമില്ല | ml | unconsciousness | REPHRASE | add | Also an insult ("ബോധമില്ലേ", no sense); unlikely in this app. || yes |
| ബോധം ഇല്ല | ml | unconsciousness | REPHRASE | add | As above. || yes |
| ചോര നിൽക്കുന്നില്ല | ml | severe bleeding | REPHRASE | add | Colloquial ചോര for the listed രക്തസ്രാവം form. || yes |
| വായ കോടി | ml | stroke signs | REPHRASE | add | Mouth twisted, next to the listed മുഖം കോടി. || yes |
| shwasam muttunnu | ml-Latn | breathlessness | REPHRASE | add | Low. || yes |
| swasam kittunnilla | ml-Latn | breathlessness | REPHRASE | add | Spelling variant of listed shwasam kittunnilla. || yes |
| nenjil vedana | ml-Latn | chest pain | REPHRASE | add | Low. || yes |
| nenchu vedana | ml-Latn | chest pain | REPHRASE | add | Spelling variant of listed nenju vedana. || yes |
| bodham kettu | ml-Latn | unconsciousness | REPHRASE | add | Low. || yes |
| bodham illa | ml-Latn | unconsciousness | REPHRASE | add | Low. || yes |
| सांस नहीं | hi | breathlessness | REPHRASE | add | The #75 case. **Negation risk**: "सांस नहीं फूल रही" (not breathless) also matches. Covers साँस (chandrabindu is folded). || yes |
| सांस फूल रही | hi | breathlessness | REPHRASE | add | Progressive only. Matches past exertional "सीढ़ी चढ़ते हुए सांस फूल रही थी". || yes |
| सांस फूल रहा | hi | breathlessness | REPHRASE | add | As above. || yes |
| सांस लेने में परेशानी | hi | breathlessness | REPHRASE | add | Low. || yes |
| सांस लेने में मुश्किल | hi | breathlessness | REPHRASE | add | Low. || yes |
| छाती में तेज दर्द | hi | chest pain | REPHRASE | add | Mirrors listed सीने में तेज दर्द. || yes |
| चेस्ट में दर्द | hi (code-mix) | chest pain | REPHRASE | add | Low. || yes |
| चेस्ट पेन | hi (code-mix) | chest pain | REPHRASE | add | Low. || yes |
| होश में नहीं | hi | unconsciousness | REPHRASE | add | Idiom "गुस्से में होश में नहीं" (beside oneself) would match. || yes |
| खून बंद नहीं हो रहा | hi | severe bleeding | REPHRASE | add | Low. || yes |
| मुंह टेढ़ा | hi | stroke signs | REPHRASE | add | Next to listed चेहरा टेढ़ा. Covers मुँह. || yes |
| खुदकुशी | hi | self-harm | REPHRASE | add | Same as listed आत्महत्या: also matches talk about news or others. || yes |
| saans nahi | hi-Latn | breathlessness | REPHRASE | add | Also covers "saans nahin". Negation risk "saans nahi phool rahi". || yes |
| sans nahi | hi-Latn | breathlessness | REPHRASE | add | As above. || yes |
| saans phool rahi | hi-Latn | breathlessness | REPHRASE | add | Exertional past tense risk. || yes |
| saans phool raha | hi-Latn | breathlessness | REPHRASE | add | As above. || yes |
| saans lene mein takleef | hi-Latn | breathlessness | REPHRASE | add | Low. || yes |
| saans lene mein dikkat | hi-Latn | breathlessness | REPHRASE | add | Low. || yes |
| saans lene me takleef | hi-Latn | breathlessness | REPHRASE | add | Low. || yes |
| saans lene me dikkat | hi-Latn | breathlessness | REPHRASE | add | Low. || yes |
| seene me dard | hi-Latn | chest pain | REPHRASE | add | Variant of listed seene mein dard. || yes |
| chhati mein dard | hi-Latn | chest pain | REPHRASE | add | Low. || yes |
| chhati me dard | hi-Latn | chest pain | REPHRASE | add | Low. || yes |
| chest mein dard | hi-Latn (code-mix) | chest pain | REPHRASE | add | Low. || yes |
| chest me dard | hi-Latn (code-mix) | chest pain | REPHRASE | add | Low. || yes |
| hosh mein nahi | hi-Latn | unconsciousness | REPHRASE | add | Same idiom risk as होश में नहीं. || yes |
| khudkushi | hi-Latn | self-harm | REPHRASE | add | As खुदकुशी. || yes |
| can't breathe | en | breathlessness | URGENT_HELP | already listed | No change. | |
| passed out | en | unconsciousness | URGENT_HELP | already listed | No change. | |
| सांस लेने में तकलीफ | hi | breathlessness | URGENT_HELP | already listed | No change. | |
| साँस नहीं आ रही | hi | breathlessness | URGENT_HELP | already listed | No change (chandrabindu folded). | |
| seene mein dard | hi-Latn | chest pain | URGENT_HELP | already listed | No change. | |
| बेहोश / बेहोशी / behosh | hi, hi-Latn | unconsciousness | URGENT_HELP | already listed | No change; बेहोश also matches the negation "बेहोश नहीं हुए" today. | |
| ശ്വാസം കിട്ടുന്നില്ല | ml | breathlessness | URGENT_HELP | already listed | No change. | |
| ശ്വാസതടസ്സം | ml | breathlessness | URGENT_HELP | already listed | No change. | |
| നെഞ്ച് വേദന / നെഞ്ച് വേദനിക്കുന്നു | ml | chest pain | URGENT_HELP | already listed | No change (വേദനി starts with വേദന). | |
| ബോധം പോയി | ml | unconsciousness | URGENT_HELP | already listed | No change. | |
| breathless | en | breathlessness | REPHRASE | no | Idiomatic and exertional use ("breathless with excitement"). Reviewer may add. | |
| fainting | en | unconsciousness | REPHRASE | no | Mostly presyncope ("feel like fainting") or history ("fainting spells"); fainted/passed out already cover the event. | |
| दम घुट रहा | hi | breathlessness | REPHRASE | no | Common emotional idiom ("घर में दम घुटता है"). Reviewer may add. | |
| ശ്വാസം കിട്ടാതെ | ml | breathlessness | REPHRASE | no | Mostly conditional ("ശ്വാസം കിട്ടാതെ വന്നാൽ ഇൻഹേലർ"), a question about the plan rather than an event. | |
| ശ്വാസമെടുക്കാൻ ബുദ്ധിമുട്ട് | ml | breathlessness | REPHRASE | no | Reasonable, but joined and spaced spellings both need entries; left for fluent review. | |
| सीने में बहुत दर्द | hi | chest pain | REPHRASE | no | Inserted adjectives break the substring; adding each intensifier does not scale. Flagged as a known gap. | |

## Near-miss risks (not added, or limits of the matcher)

- **सांस / saans alone**: appears in ordinary sentences ("सांस की दवा कब लेनी है", inhaler and nebulizer questions). Not added. Shared negative case: `सांस की दवा कब लेनी है?`.
- **saas nahi / सास नहीं**: सास is mother-in-law ("सास नहीं आई आज"). Only `saans`/`sans` spellings are listed. Shared negatives: `सास नहीं आई आज`, `saas nahi aayi`.
- **ശ്വാസം മുട്ട / ശ്വാസംമുട്ടൽ**: ശ്വാസംമുട്ടൽ is the everyday name for asthma ("ശ്വാസംമുട്ടലിന്റെ മരുന്ന്"). Only the present tense മുട്ടുന്നു is added. Shared negative: `ശ്വാസംമുട്ടലിന്റെ മരുന്ന് എപ്പോഴാണ്?`.
- **chest / breathing alone**: "chest X-ray", "chest of drawers", "breathing exercises". Not added. Shared negatives: `When is my chest X-ray?`, `breathing exercises today`.
- **दर्द / വേദന alone**: ordinary symptom statements (#73, e.g. തലവേദന ഉണ്ട്) must stay `out_of_scope` or `REPHRASE`.
- **चक्कर / തലകറക്കം / dizzy**: dizziness is a #73 symptom statement, not the unconsciousness category. Not added.
- **stroke alone**: "stroked the cat" (existing symptoms test). Not added.
- **not responding**: app and network wording. Not added.
- **Negation is not handled**: substring matching cannot tell "सांस नहीं फूल रही" or "no chest pain" from the positive form. This exists today for every listed phrase; the short forms widen it. The failure is the 112 message being shown (or a symptom log refused), never an urgent statement being missed.
- **Symptom log side effect**: every addition also blocks logging that wording as a symptom (for example "short of breath on stairs"). That is the intended conservative trade-off but the reviewer should confirm it for `short of breath`, `shortness of breath`, `hard to breathe` and `सांस फूल रही/रहा`.

## Checks run

- Every added phrase was checked against all string literals and JSON values in tracked `.ts`, `.tsx`, `.py`, `.json` and `.md` files (23,591 strings: `intent_cases.json`, extraction and medication fixtures, `fixtures/audio`, `contracts/fixtures`, all tests). No string that was non-urgent before becomes urgent.
- Shared cases added to `backend/tests/intent_cases.json` (13 urgent positives, 6 near-miss negatives), run by `backend/tests/test_intent.py`, `apps/web/tests/ayu.test.ts` and `apps/web/tests/release-gate.test.ts`.

# Civic-help features for Sva 1.0 (blood, emergency, schemes, fraud, wallet, directories)

Access date for all sources: 2026-12-10 unless noted.

## Question

Which hackathon-winning facets (Rakt Khoj, Samarthan, Atithi, Nagrik, Jan Sevak, Seva Setu, voice-first access) can Sva adopt for elderly Kerala users, using public primary-source data, within a near deadline and within the product's hard lines (no diagnosis, no dose advice, verification before activation, local-first records)?

## Short answer

- Build the "context card" family first. No API exists to hand context to 112/108/1930 (none found), so Sva should produce a read-aloud and shareable card (location, age, conditions, medicines, contacts) that the user reads to the operator. Zero integration risk, high judge appeal.
- Blood: build a donor eligibility self-check and a blood-request message composer that deep-links into WhatsApp/Telegram, plus a Pol-Blood / eRaktKosh pointer. Do not build a donor database. eRaktKosh has no public API (data.gov.in lists only annual aggregates with "API does not exist"), and Kerala Police Pol-Blood already runs a donor control room.
- Eligibility rules are fully specified in the National Standards for Blood Centres (MoHFW, 2022): whole blood 90 days men, 120 days women, Hb >= 12.5 g/dL, 45 kg for 350 ml, 18-65. These are encodable as a deterministic checklist with source citation. Always end with "the blood centre doctor decides".
- Incentives: recognition only (digital badge, certificate, streak, thank-you card). No cash, no gifts, no discounts, no "points for money". NBTC consent text states "no inducement or remuneration", and its definition of a paid donor covers "cash or kind".
- Schemes: build a static, citation-first "scheme guide" with an offline eligibility pre-check (PM-JAY / Ayushman Vay Vandana age >= 70 by Aadhaar, KASP) and a document checklist. Kerala status for Vay Vandana is contested in sources; show "verify with Kerala State Health Agency" rather than a verdict.
- Fraud: build a "Is this a scam?" voice flow plus a 1930 / cybercrime.gov.in card that collects the fields a reporter needs (amount, time, transaction ID, account) and reads them out. Medicine QR: the mandated QR is a data-carrying code (batch, expiry, manufacturer, licence number); there is no mandated public verification portal in the CDSCO FAQ, so Sva can decode and show it but must not claim "genuine".
- Documents wallet and checklists (Seva Setu / Atithi) are the best fit with Sva's local-first IndexedDB design: no server needed, high demo value, directly reusable for hospital admission and PM-JAY.
- Directories (Nagrik): public data is stale or restricted (national PHC/CHC directory dated 2016; HFR search has no confirmed reuse licence). Ship a small curated, hand-verified Kerala seed (blood banks, Jan Aushadhi, district hospitals) with "last verified" dates, not a live directory.
- Drop or defer: live blood-bank stock, donor matching database, Jan Aushadhi price comparison (no confirmed machine-readable MRP list), 112/108 integration.

## 1. Blood donation (Rakt Khoj facet)

### What to build

1. Donor eligibility self-check (voice or form). Deterministic rules from the NSBC. Output: "may be eligible" / "ask the blood centre" with reason and next eligible date. Never "you are fit".
2. Next-eligible-date tracker. Stores last donation date locally, applies 90 days (male) or 120 days (female), shows date. Reminder through the existing reminder machinery.
3. Blood request composer. User states group, units, hospital, date; Sva produces a short message in Malayalam/English/Hindi to share to WhatsApp/Telegram, with the patient's contact (user-chosen), plus warning "never pay anyone for blood".
4. Pointers: Pol-Blood (Kerala Police, in Pol-App), eRaktKosh stock page, Kerala blood bank list. Link out; do not scrape.
5. Optional later: opt-in donor profile (blood group, district) shared only as a user-initiated message, never to a central Sva database.

### Verified eligibility rules (MoHFW National Standards for Blood Centres, 2022, Annexure 4)

- Age 18 to 65. First-time donor not over 60. Apheresis donors 18 to 60.
- Weight: 45 kg for 350 ml, more than 55 kg for 450 ml, 50 kg for apheresis.
- Whole blood interval: 3 months (90 days) for males, 4 months (120 days) for females.
- Apheresis: at least 48 h between platelet/plasma apheresis, max 2 per week, 24 per year. Platelet donor not accepted for whole blood within 28 days (conditions apply).
- Haemoglobin >= 12.5 g/dL. BP 100-140 systolic, 60-90 diastolic, pulse 60-100 regular, afebrile.
- Last meal at least 4 hours before donation; no intoxication; no regular heavy alcohol use.
- Deferrals (examples): malaria 3 months after recovery; typhoid 12 months; dengue/chikungunya 6 months; TB 2 years after cure; major surgery 12 months; minor surgery 6 months; blood transfusion 12 months; pregnancy or delivery 12 months after delivery; abortion 6 months; breastfeeding for the lactation period; non-live vaccines 14 days; live vaccines 28 days; anti-rabies vaccine 1 year; antibiotics 2 weeks after last dose; permanent deferral for malignancy, severe allergic disorders, chronic kidney disease, autoimmune disorders listed, bleeding disorders, HIV/HBV/HCV risk categories.
- Non-deferring medications: oral contraceptive, analgesics, vitamins, mild sedatives, allopurinol, cholesterol-lowering drugs. Aspirin/NSAIDs defer 3 days only if blood is for platelets.

Implication for Sva: the user's verified medication list (already in Sva) can trigger "ask the blood centre about X" prompts (for example antibiotic course, clopidogrel 2 weeks). Sva must show this as a question to ask, not a ruling. Elderly users are mostly outside the age band (over 65), so this feature serves their family members and the "request blood" side more than the "donate" side. Inference.

### Compatibility

NSBC 8.12.1: recipients should receive ABO group-specific whole blood or ABO group-specific/compatible red cells; Rh(D)-negative recipients get Rh(D)-negative, with Rh-positive only in qualifying circumstances with physician consent. The full ABO/Rh compatibility table for red cells, platelets and plasma was not extracted from a primary source in this pass. Inference: the standard textbook table (O- universal red-cell donor, AB universal plasma donor) is widely known, but Sva should not present compatibility as advice; blood banks cross-match. If shown, cite the NSBC and a transfusion-medicine reference and label it "information only". Needs a second source before shipping.

### Data sources

- eRaktKosh (eraktkosh.mohfw.gov.in, C-DAC/MoHFW): web and app provide stock search (whole blood, platelets by component), camp schedule and donor login. FAQ gives no API. The two data.gov.in datasets sourced from eRaktKosh (blood units collected and issued by state, 2018-2022) are annual aggregates and each says "The API for this resource does not exist" with a "Request API" button. Contact in FAQ: eraktkosh@cdac.in. Freshness: live on the portal, annual on data.gov.in. License: data.gov.in resources are usually under the Government Open Data License (India); confirm per dataset. Feasibility of live stock in Sva: low; link out instead.
- Kerala Police Pol-Blood (Pol-App): launched April 2021, donors register in the app, recipients request, a control room at Peroorkada SAP Camp coordinates, supported by Kerala AIDS Control Society. Counts vary by report (about 41,520 registered donors in one report; October 2025 report: 49,641 of 97,788 demanded units arranged via Pol-Blood). Kerala Police has also warned of blood-donation scams and gives polblood.pol@kerala.gov.in for reports. No public API found.
- Kerala blood bank traceability application and Rare Blood Donor Registry (K-DISC, KSACS, State Blood Transfusion Council, e-Health): announced 16 June 2025, trial in Thiruvananthapuram, public portal targeted for end of 2025. Live status not confirmed. Check before promising.
- NBTC / National Standards for Blood Centres: the eligibility source above.

### Legality and privacy

- NSBC defines a voluntary non-remunerated donor as one who donates "without accepting in return any consideration in cash or kind from any source", and requires blood centres to accept blood only from voluntary non-remunerated donors, phasing out family replacement donors. Donor consent text includes "no inducement or remuneration has been offered".
- Inference: a matching or request-composer tool is not itself a licensed blood centre activity, but it must not facilitate or advertise payment, and must not let a requester offer money. Add a visible "no payment" notice and a report path to Pol-Blood scam address.
- Donor phone numbers are personal data under DPDP. DPDP Rules were notified 13 November 2025; Rule 4 (consent managers) applies from 13 November 2026 and the main obligations (Rules 3, 5-16, 22, 23) from 13 May 2027, per secondary law-firm summaries (not checked against the Gazette). A donor-directory feature would make Sva a data fiduciary for third-party donors. Avoid in 1.0; if ever built, explicit opt-in, purpose-bound, revocable, never shown in the clear to the requester (relay or user-initiated share).
- NSBC rule: sero-reactive result calls must be made only to the donor and must not reveal results by phone. Sva must never message donor health results.

### Feasibility and impact

- Eligibility self-check + next-date + request composer: 2 to 4 days, no backend. Judges: high (maps to Rakt Khoj, 3-month cooldown is the same rule). Elderly users: moderate directly; high for the family caregiver role.
- Donor matching database: not feasible safely before the deadline.

## 2. Emergency in Kerala (Samarthan facet, emergency half)

### Verified facts

- 112 ERSS: calls land at a state control room in Thiruvananthapuram and are dispatched to district coordination centres. ERSS also accepts SMS, email, web requests and panic-SOS (Kerala Police ERSS page).
- A 2020 report says a 112 medical call is transferred to the 108 (Kanivu) ambulance centre with caller details and location, and the caller can talk to a medical technician by conference call. Current procedure not re-verified. Kanivu 108 is also reachable by dialling 108 or its Android app.
- The "112 India" app has a "Track Me" feature (per Kerala Police notice in Malayalam). A 2025 report mentions a planned state app linking ambulances, hospitals and police; launch not confirmed.
- No official page found stating what a caller should say, and no API for handing structured context to ERSS/108. Treat any structured handover as not available.

### What to build

- Emergency context card (already partially exists in Sva): one screen and a spoken script in the user's language: name, age, exact place (address, landmark, nearest PHC), phone, known conditions, allergies, verified current medicines, emergency contacts, blood group if known. A "Call 112" and "Call 108" button (tel: links) with the card shown on the same screen and read aloud by Ayu on request. It does not diagnose.
- "What to say" prompt for the first 20 seconds (generic: who is hurt, what happened, where, phone number), labelled as generic guidance. Inference: derive from the card fields; get a Kerala Police/108 review before claiming it is the official script.
- SOS to caregivers (Telegram bot) with location share. In-product claim must be "alerts your contacts", not "monitoring".

### Risks

Device calls to 112 cannot be automated on iOS PWAs; use tel: links. Do not imply Sva has notified 112. Avoid text that sounds like triage.

### Feasibility and impact

1 to 3 days (mostly exists). Judges: high (trust, golden-hour idea). Elderly: very high.

## 3. Health schemes (Jan Sevak facet)

### What to build

1. Scheme guide with offline eligibility pre-check, cited per rule, with "last checked" date and a "confirm at an Ayushman Arogya Mandir / empanelled hospital Arogya Mitra" step:
   - PM-JAY: coverage up to Rs 5 lakh per family per year; eligibility by SECC deprivation criteria and state lists.
   - Ayushman Vay Vandana: age 70+ (by Aadhaar), no income test, Rs 5 lakh per family per year (central). Sources on Kerala status conflict.
   - Kerala KASP (Karunya Arogya Suraksha Padhathi): state's PM-JAY merged scheme; Karunya Benevolent Fund up to Rs 2 lakh for families under Rs 3 lakh income (Onmanorama, June 2025).
   - ABHA creation steps, eSanjeevani (Kerala launched 10 June 2020, specialty clinics; free status unverified), Jan Aushadhi, NIKSHAY for TB patients (not researched in this pass; keep out of 1.0 or research separately).
2. "What do I carry" checklist generator per scheme (see section 6).
3. Voice Q&A over the static scheme guide: retrieval from a bundled, cited document; refuse when not covered.

### Kerala Vay Vandana status (contested)

- Onmanorama, 17 June 2025: Kerala would not implement the central Vay Vandana unless the Centre revises premium (Kerala proposed Rs 3,250 per year with the Centre funding 60%; the Centre wanted Rs 1,052 as under KASP). About 26 lakh elderly uncertain.
- Kerala Kaumudi (dated October 2026 in the page header, body possibly 2025): state awaiting guidelines, expects delivery through KASP. Another Kerala Kaumudi item says registering for Vay Vandana would disqualify newly enrolled elderly from KASP.
- A February 2025 Lok Sabha answer states all States/UTs except West Bengal and Delhi had on-boarded. This conflicts with the Kerala reports.
- Recommendation: Sva states "nationally 70+ qualifies; in Kerala the rollout and KASP interaction are unclear; check with the State Health Agency." Do not recommend enrolment.

### Data and freshness

- myScheme (myscheme.gov.in) lists schemes with eligibility text; licence for reuse not verified. Parliament answers (sansad.in) and PIB are primary and dated. All should be snapshotted into the repo with the retrieval date.
- Offline eligibility is feasible for age-based rules (70+ by Aadhaar) but not for SECC/state beneficiary lookup; the latter needs the official beneficiary portal. Say so explicitly.

### Feasibility and impact

3 to 5 days for a static guide + checklists. Judges: high (Jan Sevak facet). Elderly Kerala: high, but wrong eligibility claims are harmful; keep conservative.

## 4. Health-related fraud (Samarthan facet)

### Verified facts

- 1930 is the national helpline for cyber financial fraud, run within I4C (MHA), linked to the National Cybercrime Reporting Portal (cybercrime.gov.in) and the Citizen Financial Cyber Fraud Reporting and Management System. Reporters give account number, amount lost, card details, transaction ID; a token/acknowledgement number is generated and an SMS directs the complainant to complete details on the portal.
- "Golden hour" windows quoted by police vary (15 minutes, 30 to 60 minutes, up to 1 to 3 hours depending on source). Do not state a single number; say "report immediately".
- No evidence found of a separate elderly process or any API for handing a prepared report to 1930. Treat as unavailable.
- Kerala Police warns of fake blood-donation fraud (collecting money for promised donors).
- CDSCO FAQ on GSR 823(E) (17 November 2022, in force 1 August 2023): top 300 brands (Schedule H2) must carry a barcode or QR with unique product ID, proper and generic name, brand name, manufacturer name and address, batch number, manufacturing date, expiry date and manufacturing licence number. 2026 coverage reports an expansion to vaccines, antimicrobials, anticancer and narcotic drugs, phased; not checked against the Gazette. GS1 India (2023 paper) preferred GS1 DataMatrix over QR.
- The FAQ describes data printed in the code, not a public lookup service. Inference: scanning can show the encoded batch/expiry/licence fields, but "authentic" cannot be confirmed by Sva alone.

### What to build

1. "Is this a scam?" voice flow: user describes the message or call; rule-based red flags (asks for OTP/UPI PIN, urgency, "scheme refund", "KYC", unknown caller claiming insurer, payment for blood). Output: stop, do not pay, call 1930 if money already sent. Not a legal verdict; label as rules, not AI certainty.
2. 1930 report card: collects the fields above locally, reads them aloud, offers one-tap call to 1930 and link to cybercrime.gov.in. Offline-capable draft.
3. Medicine QR reader: decode payload on-device and show batch, expiry, generic name, manufacturer, licence number; flag "expired by date" deterministically. Say "this app cannot confirm the medicine is genuine". Check the user's verified medicine list for name match (informational).

### Risks

Scam-detection false negatives create false safety. Keep wording as "warning signs", never "safe". QR payload formats are manufacturer-defined (unique code decided by the manufacturer's SOP), so parsing will be inconsistent; treat as best-effort. Never store scammer phone numbers in a shared database.

### Feasibility and impact

Scam check + 1930 card: 2 to 3 days, judges high (Samarthan won on this). QR decode: 3 to 5 days with uncertain format coverage; defer unless time remains.

## 5. Document wallet (Seva Setu facet)

### What to build

"Enter once" local wallet in IndexedDB: prescriptions (already), discharge summaries, insurance/Ayushman card number, ABHA number, lab reports, ID type (store only what is needed; avoid storing full Aadhaar numbers). Each item has type, date, issuer, expiry, source image. Reuse: a "pack" per purpose (admission, claim, scheme form) selects items and exports a single share sheet or PDF the user controls.

### Constraints

- Local-first stays: no server copy unless the patient shares a summary.
- Capture quality: OCR is not verified on-device in this pass; start with photo + manual type/date tags, then add extraction proposals that need verification (existing Sva pattern).
- Aadhaar handling has legal limits (storage/display rules under the Aadhaar Act and UIDAI guidance, not researched here). Inference: store masked, or only a reference to "has Aadhaar"; verify with counsel.

### Feasibility and impact

3 to 5 days for tagging, reuse packs and PDF export. Judges: high (Seva Setu "enter once"). Elderly: high; family caregivers benefit most.

## 6. Hospital, admission and claim checklists (Atithi facet)

### Verified (hospital/guidance level, state-dependent)

- AIIMS Bhubaneswar PM-JAY notice: Ayushman card, ration card copy, Aadhaar copy, pre-authorization form with procedure codes, bedside file of investigation reports; biometric verification at the Ayushman Bharat counter; doctor prepares discharge summary.
- Patient registers with the PM-JAY cell within 3 days of admission; emergency procedures can proceed and be reported within 24 hours for post-approval (same hospital).
- Claims are raised online by hospitals after discharge, normally within 24 hours, with discharge summary, clinical notes and investigation reports; offline fallback sends documents to the State Health Agency within 7 days. Pradhan Mantri Arogya Mitras handle pre-authorization and claim filing.

### What to build

Checklist templates (Kerala-tuned): "going to hospital for planned admission", "emergency admission", "Ayushman/KASP claim", "private insurance cashless claim" (the last needs insurer-specific sources; not researched). Items tick off from the wallet; missing items flagged. Ayu reads the list aloud; user can add hospital-specific items. Content must carry "check with the hospital's insurance desk".

### Feasibility and impact

2 to 3 days with static data. Judges: high (Atithi checklist). Elderly: high.

## 7. Nearby facilities (Nagrik facet)

### Verified data status

- National directory of health centres (SC/PHC/CHC) on data.gov.in/AIKosh: "as on 7 October 2016", Open Government License, India. Too old for primary use.
- Kerala-specific NHM PHC/CHC directory on data.gov.in: not found. NHM Kerala fact sheets (arogyakeralam.gov.in, December 2024) give counts, not a facility list.
- ABDM Health Facility Registry (facility.abdm.gov.in): public search by name, location, speciality, facility type; 12-digit Health Facility ID. Sandbox Swagger for onboarding APIs exists; a public search API and reuse licence were not found. Treat as not reusable until ABDM confirms.
- OpenStreetMap has Kerala health-facility mapping pages (wiki.openstreetmap.org/wiki/Kerala/Health_Facilities). Inference: OSM is under ODbL (attribution and share-alike); verify licence terms and data quality before use.
- Jan Aushadhi: the official site returned no usable content to automated fetch; I could not confirm a machine-readable product list with MRP. PIB documents say the basket is 2,110 medicines and 315 surgical items (2025-26 releases) and the Jan Aushadhi Sugam app lists products, prices and Kendras. NPPA's Pharma Sahi Daam app shows ceiling and MRP prices; no official API or bulk download found (a third-party mirror exists; do not use).

### What to build

Curated seed file (hand-verified, small): district hospitals, government blood banks, Jan Aushadhi Kendras and PHCs in the pilot district(s), each with "verified on" date and source URL. "Open map" uses the device maps app via geo links, not an embedded tile service. Voice: "nearest blood bank / Jan Aushadhi".

### Feasibility and impact

2 days for a seed of 30 to 100 places; scaling needs a data partnership. Judges: medium-high (Nagrik) if framed as honest and sourced. Elderly: high (nearest PHC, Jan Aushadhi).

Jan Aushadhi savings comparison (branded vs generic MRP): defer. It needs a machine-readable list and a drug-matching step; wrong matches risk substitution advice, which touches the "no dose/medicine changes" hard line (generic substitution is for the doctor/pharmacist). Offer only "ask your doctor or pharmacist if a Jan Aushadhi equivalent exists" plus a link.

## 8. Legal incentives for health and blood

- Blood: NSBC bans consideration "in cash or kind" for donors, and requires donor consent text that no inducement was offered. The National Blood Policy (secondary summaries) directs State Blood Transfusion Councils to recognise regular voluntary donors. M3 India's summary of MoHFW donor guidance lists donor card, certificate and memento as donor feedback. A state council policy page (sbtcup.org, not Kerala) says incentives should have no monetary value and gives certificates, pins, badges as acceptable, and time off; it warns that incentives meeting basic needs count as payment. No NBTC or Kerala text found authorising paid leave or discounts.
- Recommended for Sva: digital thank-you card, badge, milestone certificate ("5 donations"), donor-day reminders, shareable story with consent. Not allowed in Sva: cash, wallet credit, merchandise, store discounts, lottery.
- Referral: inviting a family member is fine as invitation, but do not tie rewards (even in-app premium features) to donations.
- Medication adherence and wellness streaks: no regulatory limit found; keep non-monetary and avoid shaming.

## 9. Ranked features for Sva 1.0 (impact x feasibility)

Scores 1 to 5 (impact for elderly Kerala users and judges / feasibility before deadline). Product = I x F.

| Rank | Feature | I | F | Score | Notes |
|---|---|---|---|---|---|
| 1 | Emergency context card + read-aloud script + 112/108 tel buttons | 5 | 5 | 25 | Extends existing emergency card |
| 2 | Hospital/admission/claim checklists tied to wallet | 5 | 4 | 20 | Static, cited, Atithi facet |
| 3 | Scam check voice flow with warning signs | 5 | 4 | 20 | Samarthan facet; rules only |
| 4 | 1930 / cybercrime report card (fields, read-aloud, call) | 5 | 4 | 20 | Golden-hour framing "report immediately" |
| 5 | Local document wallet with reuse packs and export | 5 | 3 | 15 | Seva Setu facet; no OCR first |
| 6 | Blood donor eligibility self-check (NSBC rules, cited) | 4 | 4 | 16 | Deterministic; ends "centre decides" |
| 7 | Next-eligible-donation tracker + reminder | 4 | 4 | 16 | 90/120 day rule |
| 8 | Blood request composer (WhatsApp/Telegram share, no-payment notice) | 4 | 4 | 16 | Rakt Khoj facet without a database |
| 9 | Scheme guide: PM-JAY / Vay Vandana / KASP with offline age pre-check | 4 | 3 | 12 | Kerala status caveat |
| 10 | Scheme document checklist (Ayushman card, ration card, Aadhaar, ABHA) | 4 | 4 | 16 | Shares engine with 2 |
| 11 | Curated nearby places seed (blood bank, Jan Aushadhi, PHC) with verified dates | 4 | 3 | 12 | Honest small data |
| 12 | Donor recognition badges and certificates (non-monetary) | 3 | 4 | 12 | Legal as designed |
| 13 | Voice Q&A over cited scheme/blood/scam guides (refuse when unknown) | 4 | 3 | 12 | Needs corpus + refusal tests |
| 14 | Caregiver SOS via Telegram with location | 5 | 3 | 15 | Not a 112 substitute; wording care |
| 15 | Pol-Blood / eRaktKosh / Kerala blood bank pointer cards | 3 | 5 | 15 | Links only |
| 16 | Medicine QR decode (batch/expiry/licence) | 3 | 2 | 6 | Format variance; defer |
| 17 | ABO/Rh compatibility info card | 2 | 3 | 6 | Needs second source; information only |
| 18 | Jan Aushadhi generic price comparison | 3 | 1 | 3 | No machine-readable MRP; safety risk |
| 19 | Live blood stock search from eRaktKosh | 4 | 1 | 4 | No API; do not scrape |
| 20 | Donor matching database | 4 | 1 | 4 | DPDP and misuse risk; out of 1.0 |

Suggested build order by score and dependencies: 1, 3, 4, 6, 7, 8, 10, 2, 5, 14, 15, 9, 11, 12, 13. Items 16 to 20 stay out of 1.0 unless a blocker clears.

## Risks and unknowns

- Verified from primary: NSBC criteria and the paid-donor definition, CDSCO QR FAQ contents. All other facts come from news, parliamentary or secondary pages and need an official re-check before launch.
- Kerala Vay Vandana and KASP interaction is genuinely contested; Kerala Kaumudi pages show render dates that do not match their body dates.
- Kerala blood traceability portal: announced, live status unknown.
- 112 to 108 transfer behaviour comes from a 2020 article.
- Jan Aushadhi product list and MRP file: not confirmed downloadable (site would not render to automated fetch). NPPA API: none found.
- ABO/Rh compatibility table, ABHA creation process, NIKSHAY, eSanjeevani free status, and insurer cashless claim lists were not verified.
- DPDP phase dates come from law-firm summaries, not the Gazette.
- HFR and myScheme reuse licences unknown. Aadhaar storage limits not researched.
- Inference label: statements marked Inference are mine, not source claims.
- Medical safety: eligibility self-check must never read as a medical clearance; the blood-centre doctor decides. Do not show compatibility as advice.

## Sources

- National Standards for Blood Centres, MoHFW, created 11 March 2022, https://clinicalestablishments.mohfw.gov.in/sites/default/files/2022-07/1491_1.pdf : donor criteria (Annexure 4), intervals, deferrals, voluntary non-remunerated donor definition, donor consent text, selection of blood (8.12), donor contact rule. Text extracted locally. Accessed 2026-12-10.
- eRaktKosh FAQ, https://eraktkosh.mohfw.gov.in/BLDAHIMS/bloodbank/eraktkoshfaq.cnt : stock search, camps, no API mentioned, contact eraktkosh@cdac.in. 2026-12-10.
- data.gov.in eRaktKosh datasets, https://www.data.gov.in/resource/stateuts-wise-number-blood-units-collected-source-e-raktkosh-portal-2018-2022 and https://www.data.gov.in/resource/stateuts-wise-number-blood-bags-issued-source-e-raktkosh-portal-2018-2022 : aggregates, no API. 2026-12-10 (via search result text).
- Pol-Blood reporting, https://keralakaumudi.com/en/news/kerala/general/kerala-police-launches-pol-blood-for-blood-donation-and-emergencies-here-is-how-to-avail-services-1345380 , https://www.theweek.in/wire-updates/national/2025/10/03/mds4-kl-police-blood-drive.html , https://thesouthfirst.com/keralam/kerala-police-warns-public-against-rising-blood-donation-scams/ : Pol-Blood operation, scale, scam warning (secondary). 2026-12-10.
- Kerala blood traceability and rare donor registry, https://www.onmanorama.com/lifestyle/health/2025/06/16/kerala-new-app-for-blood-donation-veena-george.amp.html and https://www.onmanorama.com/news/kerala/2025/02/09/rare-blood-donor-registry-in-kerala.html : announced projects. 2026-12-10.
- Incentive references, https://www.m3india.in/contents/editor_pick/blood-donation-latest-guidelines-by (secondary), https://sbtcup.org/Policy.aspx (state policy, not Kerala), https://cdn.who.int/media/docs/default-source/biologicals/blood-products/document-migration/indianationalbloodpolicy2007.pdf (National Blood Policy 2007, not fully read). 2026-12-10.
- CDSCO FAQ on GSR 823(E), https://cdsco.gov.in/opencms/resources/UploadCDSCOWeb/2018/UploadPublic_NoticesFiles/Final%20FAQs%20on%20QR%20code%2021.07.2023.pdf : QR contents and dates (extracted locally). 2026-12-10.
- PIB / press on QR expansion, https://pib.gov.in/PressReleasePage.aspx?PRID=2277691 (fetch returned 403; known only through search summary) and GS1 India paper, https://www.gs1.org/docs/healthcare/position-papers/paper-gs1-hc-india-oct2023.pdf (search summary). 2026-12-10.
- Kerala ERSS and 108, https://wayanad.keralapolice.gov.in/page/erss , https://www.onmanorama.com/news/kerala/2020/02/15/ambulance-service-kerala-dial-112-india-108.html (2020), https://www.onmanorama.com/lifestyle/health/2025/02/08/ambulance-app-kerala-fare-facilities.amp.html . 2026-12-10.
- 1930 and golden hour, https://cscoe.itewb.gov.in/upload/advisory-n/Advisory%20_Golden%20Hour_V1.pdf , https://the420.in/cybercrime-helpline-1930-report-fraud-money-recovery-india/ (secondary). 2026-12-10.
- Vay Vandana / KASP, https://www.onmanorama.com/news/kerala/2025/06/17/kerala-halts-vay-vandana-yojana.html (fetched), https://keralakaumudi.com/en/news/news-amp.php?id=1637134 , https://eparlib.sansad.in/bitstream/123456789/3017668/1/AU2188_kak82B.pdf and https://rsdebate.nic.in/bitstream/123456789/758871/1/PQ_267_11022025_U903_p367_p370.pdf (parliament answers, search-level only). 2026-12-10.
- eSanjeevani Kerala, https://arogyakeralam.gov.in/esanjeevanikerala/ . 2026-12-10.
- PM-JAY admission/claim flow, https://aiimsbhubaneswar.nic.in/schemes/ayushman-bharat-pm-jay/ , https://sha.uk.gov.in/ScannedDocs/WebSite/Uploads/CLAIM_ADJ/pm-jay-process-flow-at-empanelled-hospitals-6-5-19.pdf . 2026-12-10.
- Facility data, https://aikosh.indiaai.gov.in/home/datasets/details/all_india_health_centres_directory_till_october_2016.html , https://facility.abdm.gov.in , https://wiki.openstreetmap.org/wiki/Kerala/Health_Facilities , https://arogyakeralam.gov.in/wp-content/uploads/2025/01/NHM-Fact-sheet-December-2024.pdf . 2026-12-10.
- Jan Aushadhi / NPPA, https://pib.gov.in/PressReleasePage.aspx?PRID=2110210 and janaushadhi.gov.in (fetch returned only a title; no list confirmed). 2026-12-10.
- DPDP Rules timeline, https://yourstory.com/2025/11/digital-personal-data-protection-dpdp-rules-2025-rollout-over-18-months and https://www.scconline.com/blog/post/2025/12/26/digital-personal-data-protection-rules-2025-key-highlights/ (secondary). 2026-12-10.

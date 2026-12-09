# Market landscape: Indian health apps, ABDM, caregiver patterns

Question: What do incumbent Indian health apps, ABDM, blood-donation rules, caregiver features and DPDP imply for Sva 1.0?
Accessed: 2026-12-10. Sources for incumbents are thin (app-store listings, vendor pages).

## Short answer

- Table stakes for a personal health record app in India: records vault, medication reminders, family profiles, ABHA link, vitals logging (Eka Care, Tata 1mg, Apollo 24|7, Practo).
- No incumbent patient app was found with confirmed spoken, regional-language-first use. Eka's voice product (EkaScribe) targets doctors. Inference: a patient-side, spoken, Malayalam-first flow is an open gap.
- Caregiver pattern to copy: Medisafe "Medfriend": invite by code, view-only, missed-dose alerts, one-directional unless reciprocated.
- ABDM PHR certification is unclear: community docs say milestones M1 (ABHA creation), M2 (health information provider, FHIR, consent) and M3 (health information user); official forum replies conflict. Show only a labelled mock for 1.0.
- Blood: paid donation is banned; no public donor API exists; e-RaktKosh offers a public blood-bank directory and stock search only.
- DPDP Rules notified Nov 2025; most obligations apply from about May 2027 (secondary sources). Server-side health data plus caregiver sharing require consent notices, security safeguards, breach process, erasure, processor contracts.

## Details

### Incumbents
- Eka Care: ABHA-linked records, reminders, BP/sugar logging, Apple Health sync, multi-language UI. https://apps.apple.com/app/id1561621558, https://www.eka.care/s/for-patients/health-tracking-features
- Tata 1mg: family records, pill reminder; App Store listing English only. https://apps.apple.com/app/id554578419
- Apollo 24|7: records inside Apollo ecosystem. https://apps.apple.com/in/app/id1496740273
- Not researched: PharmEasy, MediBuddy, Aarogya Setu.

### ABDM
- Community milestone guide: https://kiranma72.github.io/abdm-docs/1-basics/making_your_app_abdm_compliant
- Conflicting forum guidance: https://devforum.abdm.gov.in/t/difference-between-phr-app-and-m1/6415
- Sandbox portal: https://sandbox.nha.gov.in/ (no go-live details retrieved; support 14477)

### Blood donation (see civic-health-features.md for depth)
- National Blood Policy 2007: https://cdn.who.int/media/docs/default-source/biologicals/blood-products/document-migration/indianationalbloodpolicy2007.pdf
- Rajya Sabha reply 2025 on paid donors: https://rsdebate.nic.in/bitstream/123456789/757895/1/PQ_267_04022025_U275_p428_p430.pdf
- e-RaktKosh: https://eraktkosh.mohfw.gov.in/BLDAHIMS/bloodbank/about.cnt
- Directory dataset: https://aikosh.indiaai.gov.in/home/datasets/details/blood_bank_directory_updated_till_last_month.html

### Caregiver
- https://help-center.medisafe.com/en/articles/8097832-how-do-i-add-a-medfriend
- https://help-center.medisafe.com/en/articles/8395236-all-about-medfriends

### DPDP (secondary sources only; not legal advice)
- https://www.dsci.in/files/content/knowledge-centre/2025/Insight-Brief-on-DPDP-Rules.pdf
- https://www.scconline.com/blog/post/2025/12/26/digital-personal-data-protection-rules-2025-key-highlights/
- https://pib.gov.in/PressReleasePage.aspx?PRID=2190655

## Feature ideas surfaced (inference)

Spoken next-dose query in ml/hi/en; low-stock refill nudge (no ordering); visit prep + emergency card; view-only caregiver link with missed-dose alert; voice-logged BP/sugar stored without interpretation; large-text pictorial pill cards; labelled mock ABHA import; FHIR-shaped export; voice dose confirmation with weekly adherence summary; WhatsApp share of care plan.

## Risks and unknowns

DPDP rule numbers and dates come from secondary summaries; ABDM requirements conflict; incumbents' voice/vernacular features unverified.

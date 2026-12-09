# Glossary

Canonical terms for Sva. Use these words in issues, code names, UI copy and tests. Implementation detail lives in `SPEC.md` and ADRs, not here.

## People and roles

- **Account**: a person's sign-in identity on the Sva server. One account can hold several roles.
- **Patient**: the person whose health records a profile holds. A patient may or may not have an account (an older parent's profile is often run by a caregiver).
- **Profile**: one patient's set of health records on a device. A device can hold several profiles (self, mother, father). Profiles never share records.
- **Caregiver**: an account that a patient (or the patient's profile owner) has linked to a profile with explicit, revocable permissions. Not "family member", not "guardian".
- **Care circle**: the patient plus every caregiver linked to their profile.
- **Admin**: an operator account that manages invites, testers and service health. An admin never sees health records.
- **Invited tester**: a real person using Sva with synthetic or self-entered non-clinical data during the showcase period.
- **Donor**: an account that has opted in to receive blood donation requests.

## Care records

- **Consultation**: one consented recording or typed account of a visit with a clinician.
- **Transcript**: the text of a consultation, with revisions. Source text is never paraphrased.
- **Proposal**: an instruction suggested from a transcript, document or message, with evidence. A proposal is never active. (Code name: candidate.)
- **Evidence**: the exact span of source text or document region that supports a proposed value.
- **Verification**: the user's explicit attestation, field by field, that a proposal matches a prescription or what a clinician confirmed.
- **Care plan**: the set of verified, active instructions for a profile: medication plans, follow-ups, measurement tasks.
- **Medication plan**: a verified instruction to take a medicine, versioned. Corrections create a new version.
- **Dose**: one scheduled occurrence of a medication plan on a local date and slot.
- **Self-reported**: a record the patient or caregiver entered (dose taken or skipped, reading, symptom). Never "missed"; a dose with no report is "not reported".
- **Follow-up reminder**: a date the clinician asked the patient to return. Not a booking.
- **Reading**: a measurement value with its unit as entered (blood pressure, sugar). Never interpreted.
- **Symptom note**: the patient's own words about how they feel, with onset.
- **Document**: an image or PDF the user added (prescription, lab report, bill, discharge summary, insurance card), with OCR text as a proposal source.
- **Document wallet**: the profile's documents, entered once and reused (Seva Setu idea).

## Safety and sharing

- **Emergency card**: a printable and shareable summary of blood group, allergies, conditions, current medicines and emergency contacts, chosen field by field by the patient.
- **Emergency contact**: a person (with a phone number) the patient wants called in an emergency. May or may not be a caregiver.
- **SOS**: the patient's explicit action that tells their care circle they need help now and shows the emergency card. SOS never replaces calling 112.
- **Shared summary**: a minimal, consented snapshot pushed to caregivers (for example today's doses: taken, skipped, not reported). Never the full record.
- **Status pill**: the small caregiver view of a patient's shared summary.
- **Channel**: a way Sva reaches a person: in-app, web push, Telegram, WhatsApp, SMS link.
- **Blood request**: a time-bound ask for a blood group and units near a place, sent to eligible donors.
- **Cooldown**: the minimum interval after a donation before a donor receives requests again.

## Processing

- **On-device**: computation on the user's phone or laptop. Data does not leave the device.
- **Sva server**: computation on Sva's own host. Audio is discarded after processing; nothing is sold or used for training.
- **External provider**: a third-party API (for example Sarvam). Used only after explicit per-feature consent.
- **Processing place**: which of the three above handled a request. Always shown to the user.
- **Synthetic data**: fictional records made for demos and tests. Real patient data is out of scope until the clinical and legal gates in `SPEC.md` pass.

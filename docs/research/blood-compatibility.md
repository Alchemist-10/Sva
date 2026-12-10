# Blood component compatibility (donor matching data)

This is matching data only, not advice. Sva uses it to decide which opted-in donors to notify for a blood request. Blood banks cross-match every unit, and the blood centre decides what is transfused. Exceptions (emergency O-negative, Rh-positive to Rh-negative with physician consent, out-of-group platelets in shortage, low-titre plasma) are physician decisions and are not encoded.

Encoded in `contracts/ts/src/blood/compatibility.ts`.

## Sources

Source ids (must match `COMPATIBILITY_SOURCES`): `nsbc-2022`, `lifeblood-compat`.

1. `nsbc-2022`: National Standards for Blood Centres, MoHFW, Government of India, 2022. https://clinicalestablishments.mohfw.gov.in/sites/default/files/2022-07/1491_1.pdf , clause 8.12 "Selection of blood and components for transfusion". Accessed 2026-12-10.
2. `lifeblood-compat`: Component compatibility, Australian Red Cross Lifeblood (national blood service). https://www.lifeblood.com.au/health-professionals/products/component-compatibility , red cell, platelet and plasma tables. Accessed 2026-12-10.

The UK Transfusion Handbook (JPAC) was tried first; its pages redirected and the table could not be read on 2026-12-10.

## Whole blood

NSBC 8.12.1: ABO group-specific whole blood; Rh(D)-negative recipients get Rh(D)-negative; Rh(D)-positive recipients can get either. [src:nsbc-2022]

| Patient | Donors |
| --- | --- |
| X+ | X+, X- (same ABO) |
| X- | X- |

Lifeblood has no whole blood table, so this row has one source. It is the narrower of the plausible readings (same ABO only).

## Red cells

ABO: O gets O; A gets A, O; B gets B, O; AB gets AB, A, B, O. [src:nsbc-2022] (8.12.1 "group-specific/compatible") [src:lifeblood-compat] (Red cells, "Best option" and "OK to use"). RhD: negative gets negative only; positive gets either. [src:nsbc-2022] [src:lifeblood-compat] (Lifeblood lists Rh-positive for Rh-negative as "avoid if possible"; not encoded.)

| Patient | Donors |
| --- | --- |
| A+ | A+, A-, O+, O- |
| A- | A-, O- |
| B+ | B+, B-, O+, O- |
| B- | B-, O- |
| AB+ | all eight |
| AB- | AB-, A-, B-, O- |
| O+ | O+, O- |
| O- | O- |

## Platelets

NSBC 8.12.4: ABO and Rh(D) type-specific as far as possible; other groups only in shortage. [src:nsbc-2022] Lifeblood: same ABO is "best option", same RhD is "ideal". [src:lifeblood-compat] Encoded: exact ABO and RhD match only.

## Plasma

NSBC 8.12.3: plasma ABO group-specific or compatible with the recipient's red cells. [src:nsbc-2022] Lifeblood: O gets O, A, B, AB; A gets A, AB; B gets B, AB; AB gets AB; any RhD type regardless of recipient. [src:lifeblood-compat] (Low-titre A plasma for B and AB patients is not encoded.)

| Patient ABO | Donor ABO (any RhD) |
| --- | --- |
| O | O, A, B, AB |
| A | A, AB |
| B | B, AB |
| AB | AB |

## Where the sources differ

- Platelets: Lifeblood lists ABO-mismatched alternatives as "OK to use"; NSBC allows them only in shortage. Narrower set chosen: exact match.
- Plasma: Lifeblood allows low-titre group A plasma for B and AB patients; NSBC does not mention it. Narrower set chosen: excluded.
- Whole blood: only NSBC covers it.

## Encoding decisions

- Order: exact match first, then donor groups usable by the fewest patients, ties in `ABO_RH_GROUPS` order, so the matcher reaches scarce universal donors last.
- The issue's step 4 example for plasma ("an AB patient accepts any ABO plasma, an O patient only O plasma") is reversed relative to both sources and the issue's own "ABO-reverse" rule. The sources were followed: an O patient accepts any ABO plasma, an AB patient only AB.

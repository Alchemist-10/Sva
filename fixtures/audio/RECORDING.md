# Recording staged human clips

Synthetic clips in `clips/` exercise the pipeline but cannot measure Malayalam or Hindi recognition (see `OBSERVATIONS.md`). Add staged human recordings as follows.

## Rules

- Only consenting teammates or volunteers, reading the fictional scripts in `corpus.json`. No real patients, real names, real medicines from a person's history, or identifying details.
- Before recording, each speaker confirms in writing (issue comment or signed note kept by the lead, not in the repo): they agree to the clip being stored in this public repository and used in a public demo, and they can ask for removal.
- Record in a normal room on a phone or laptop. No studio processing. Do not edit words.
- Keep each clip under 120 s (consultation) or 30 s (command).

## Steps

1. Pick an item id from `corpus.json` and read the script as written. A fluent speaker may adjust wording to sound natural; record the change in the review notes.
2. Save as `human/<item-id>.<speaker-initials>.webm` (browser recording) or `.ogg` / `.m4a`.
3. Add an entry to `human/manifest.json` with: `id`, `file`, `sha256`, `locale`, `speakerConsent: "confirmed <date> by <lead handle>"`, `recordedWith` (device/browser), `scriptChanges`, and `reviewer`.
4. A fluent reviewer checks the script and the expected fields in `corpus.json`, then sets the item's review fields (regenerate the manifest after editing `corpus.json`).

## Fluent review checklist

- Is the sentence natural for a Kerala (Malayalam) or Hindi speaker in a clinic?
- Is the medicine name in the form a doctor would actually say? (Keep the source form; never translate it.)
- Do the expected fields match exactly what was said, with no invented unit, time or date?

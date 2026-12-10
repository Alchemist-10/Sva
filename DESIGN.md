# Sva / Design specification

> Your health, in your words.
>
> A quiet place to keep track of care. Ayu listens; Sva keeps things in order.

| Field | Value |
| --- | --- |
| Status | Implementation contract for Sva 1.0 |
| Version | 1.0.0-early-access |
| Date | 2026-12-10 (IST) |
| Product / companion | Sva / Ayu |
| Design direction | The living care notebook |
| Platform | Mobile-first web application, with a considered desktop experience |
| Primary references | `SPEC.md`, `AGENTS.md` |
| Priority | P0 = build now; P1 = polish if all release gates pass; P2 = later |

**Change (2026-12-10, lead, ADR 0011, ADR 0012):** this file was written for the November hackathon (version 1.0.0-hackathon, 2026-11-29). It now covers the Sva 1.0 surfaces: animated Ayu, readings, adherence strip, SOS and emergency card, care circle status pill, inbox, documents, hands-free voice and the three-language interface. Hackathon wording that no longer contradicts 1.0 is kept as history.

## 0. Instructions to the designer and implementation agent

Read this file in full before creating screens, choosing components, generating imagery or changing styling. Read `SPEC.md` and `AGENTS.md` first for product scope, safety, architecture and engineering workflow. This file is the source of truth for visual and interaction design. The specification remains authoritative for product behavior, data contracts and safety. Never trade away a safety invariant or keyless Docker requirement for aesthetics.

**Do not produce a generic AI-generated interface.** This is a hard requirement, not an aspirational style note. Sva must look and behave like a deliberately designed consumer healthcare product, not a generic SaaS dashboard, ChatGPT clone, shadcn example application or AI hackathon landing page. Do not use the visual clichés listed in section 3. If existing components default to such patterns, restyle or replace their presentation while retaining accessible behavior.

Do not copy a reference product pixel-for-pixel. Use the ideas and system below to make a coherent, original design. Design the real workflows and failure states before decorative polish. Avoid introducing new backend services, models, external assets, account requirements or paid dependencies to implement this document.

## 1. Design exploration and decision

### 1.1 Directions considered

| Direction | Character | Decision |
| --- | --- | --- |
| Clinical instrument | Precise grids, measurement displays, cool medical colors | Reject as primary identity. Risks making Sva feel like a clinician's tool and implying medical monitoring. |
| Conversational assistant | Full-screen chat, colorful voice orb, AI-first onboarding | Reject. Makes the assistant the product instead of the care plan; poor visibility into verified records. |
| Indian wellness brand | Soft organic imagery, botanical motifs, decorative cultural references | Reject as primary identity. Risks implying alternative medicine or reducing a diverse audience to an aesthetic. |
| Living care notebook | Warm paper, ordered entries, annotated source notes, calm voice actions, daily routine | Select. Familiar, functional, personal, distinctive and achievable in the available time. |

### 1.2 Selected concept: the living care notebook

A patient leaves a consultation with spoken instructions, a prescription and a few things to remember. Sva should feel like the place where all of that becomes clear. The design takes inspiration from well-organized personal notebooks, appointment slips, prescriptions and the everyday act of recording important things, without imitating handwriting or reproducing a hospital form.

The core metaphor is an **ordered record of care**, not an artificial intelligence. Use date headings, ruled lists, carefully aligned numbers, source references, and simple, useful actions. The interface feels human through its language, pacing, editorial typography and respect for the patient's attention, rather than through mascots or illustrations. The one exception is Ayu, the SVG axolotl, recorded in the #61 change note in section 3 and ADR 0011.

Indian identity comes from the name, language, real patterns of care, culturally natural speech, local date/time conventions and support for shared family responsibilities. It does not require tricolour branding, mandalas, lotus patterns, stereotypical stock images or ornamental scripts.

### 1.3 Three signature elements

1. **The day sheet:** Today is a readable, chronological plan. It answers what comes next, what needs checking and what has already been recorded. It is not a wall of metric cards.
2. **The listening strip:** Ayu lives in a persistent, purposeful action surface. A voice session displays what is heard, a concise spoken response and the concrete next action. It never defaults to an endless chatbot transcript.
3. **The care receipt:** At consultation review, every proposed instruction is visibly attached to its source. A simple before/after summary makes the transformation from conversation to verified plan tangible. This is the product's most distinctive screen.

These are the minimum recognizable design ideas. Protect them when cutting scope.

**Change (2026-12-10, lead, ADR 0011):** the listening strip now carries the animated Ayu axolotl (#61 note in section 3, section 4.4, ADR 0011). Ayu is still a companion character, never a human or doctor persona.

### 1.4 Experience principles

- Clarity before cleverness. A patient should understand the next action immediately.
- Voice is the shortest path, not the only path. Visible controls remain usable without hearing or speaking.
- The patient is in control. Ayu prepares, explains and asks; the patient verifies and acts.
- Calm does not mean low contrast. Large, legible type and explicit status are more important than delicate aesthetics.
- Trust through evidence, not reassurance. Show why a record exists and what has not been confirmed.
- Every screen has a purpose. Do not add a card, graph, animation, or statistic solely to make a screen look finished.
- The interface is fixed. Content changes after consultation; layout and navigation remain familiar.

## 2. Brand identity

### 2.1 Naming

Use **Sva** in text, page titles, accessibility labels and metadata. The display wordmark may be lowercase `sva.` with a small full stop. Do not render the dot as part of the accessible name. Use **Ayu** for the assistant. Do not call it Sva AI, Dr. Ayu, Doctor AI, or a medical expert.

Primary line: **Your health, in your words.**

Supporting line when context requires it: **Turn your doctor's instructions into a care plan you can follow.**

Use the primary line on welcome, pitch and demo materials, not repeatedly throughout the application. The app itself should get directly to the user's care.

### 2.2 Wordmark and mark

P0: a text-based lowercase wordmark, dark ink, medium-to-semibold weight, slightly tightened Latin letter spacing, optically spaced full stop in the primary accent. No need for a custom font or logo generator. The wordmark is typically 24–28 px in the app header, 48–56 px on welcome.

P1: a small vector mark based on a single continuous line forming an open notebook or speech fold. Keep it one color and recognizable at 24 px. A plain lowercase `s` on a solid green tile is an acceptable app icon until a custom mark is genuinely good. Do not use a medical cross, heart-with-ECG, robot head, AI sparkle, neural-network graph or a glowing orb as the identity. Avoid any symbol that implies a clinical or government affiliation.

Ayu has no human face and no fabricated doctor persona.

**Change (2026-12-10, lead, ADR 0011):** Ayu is the SVG axolotl approved in the #61 note (section 3) and may animate by state under section 4.4. It is never drawn as a human, a doctor or a robot. Outside the Ayu panel and strip, its identifying icon is a simple microphone or real audio-level bars inside a clearly labeled control. A small microphone icon may be repeated where it indicates an actual audio action, not as decoration.

### 2.3 Voice and personality

Ayu sounds like a competent, respectful helper. Speak at an unhurried pace and use short, direct sentences. Do not overuse honorifics, terms of endearment, exclamation marks or emotional encouragement. Do not imitate a doctor, assert that everything is safe, or celebrate health outcomes. Use the patient's or profile's name only where it resolves ambiguity. Do not repeatedly greet the user.

| Context | Use | Avoid |
| --- | --- | --- |
| Greeting | What would you like to do? | Your AI-powered wellness journey starts here! |
| Recording | Recording consultation | Ayu is magically understanding your health |
| Processing | Preparing your review | Thinking deeply about your well-being... |
| Pending review | Check this against your prescription. | AI-verified medication |
| Adherence | Recorded as taken at 8:15 am. | Great job staying healthy! |
| Unknown | I didn't catch the medicine name. Could you repeat it? | I think you probably meant... |
| Failure | I couldn't process the audio. Your care plan has not changed. | Oops! Something magical went wrong. |
| Clinical question | I can read your verified instructions. Please ask your doctor about changing them. | Here's what I recommend. |

No emoji in primary product UI, developer documentation or clinical status labels. Localized text should be checked by fluent speakers, not merely transliterated or presented as machine-perfect.

## 3. Explicit anti-generic-AI design policy

The following patterns MUST NOT appear in P0 or P1 unless the maintainer explicitly changes this design contract for a justified functional reason.

| Avoid | Use instead |
| --- | --- |
| Purple/blue/pink AI gradients, gradient text, aurora backgrounds, glowing blobs | Solid warm paper canvas, dark green ink and restrained single accent |
| Glassmorphism, frosted floating panels, decorative blur, neon outlines | Opaque surfaces, fine rules, clear hierarchy and simple focus rings |
| Generic landing hero with centered heading, buzzwords, two CTAs, floating app mockup and feature grid | Direct product welcome with purpose, language, demo entry and consent information |
| AI sparkles, robot faces, decorative waveform loops, any animated avatar, mascot or character other than Ayu | Labeled microphone, actual recording status, honest audio meter; Ayu's state motion per section 4.4 |
| Full-screen chatbot, message bubbles for every event, prompt suggestions occupying the whole dashboard | Short Ayu session with transcript, readback and structured action preview; normal records outside it |
| Excessive pill badges, giant rounded cards, card-in-card layouts, bento grids | Editorial headings, grouped rows, fine separators and occasional purposeful panels |
| Sidebar with a dozen icons, breadcrumbs and redundant top bars | Four stable main destinations and a profile/settings control |
| KPI cards, invented percentages, health scores, streaks, gamified adherence | Verifiable schedule, patient-reported status, records and concrete next action; the adherence strip (section 6.6) uses only Taken, Skipped and Not reported, with no totals |
| Decorative charts, fake ECG lines, medical illustrations, stock doctor avatars | Useful text and data, actual evidence, and no chart unless a real user task demands it; exception: the readings view may draw a plain line of the user's own entries (F-DASH-2) under section 6.10 |
| Generic generated illustrations or portraits of patients | Initials/profile name and locally bundled line icons; no imagery needed for MVP |
| Shadcn defaults used unchanged, all labels in tiny uppercase, gray-on-gray text | Custom tokens, distinct typography, readable labels and high contrast |
| Trendy split-word slogans, AI buzzwords, placeholder copy, repeated marketing taglines | Plain language about the current task |
| Heavy shadows, animated gradient buttons, continuous pulsing, parallax, reveal-on-scroll | Minimal motion tied to a real state transition, static alternative |
| Fake confidence percentages or unverified medical status shown as green checkmarks | Explicit pending/verified source status and field-level uncertainty |

**Change (2026-11-30, lead, #61):** translucent "liquid glass" surfaces are now allowed for the app shell, cards, sheets and toasts: opaque-enough fills (60-90% white), a soft ambient light behind them, a specular rim and neutral shadows. Hue gradients, gradient text, neon and decorative blobs on content stay banned, and text contrast rules in §4.1 still apply. Icons are lucide (`lucide-react`), toasts are `sonner`. Tokens and patterns live in `apps/web/app/globals.css`. The lead also approved an Ayu avatar, a cute axolotl (`components/ayu/AyuAvatar.tsx`), overriding §2.2's no-face rule. Its states mirror real app states only (listening while the mic is live, thinking while processing, speaking while audio plays); it never stands in for an audio-level meter or implies clinical skill.

**Change (2026-12-10, lead, ADR 0011):** Ayu, the SVG axolotl, may animate by state (section 4.4, Ayu motion). Every animation maps to a real app state; there is no idle motion that signals activity that is not happening. No other avatar, mascot or character may animate. The table rows on animated avatars, charts and adherence were narrowed on this date; sparkles, robot faces, decorative waveform loops, decorative and fake charts stay banned.

**Component rule:** using shadcn/ui is allowed and encouraged where it saves engineering time, but it is a primitive library, not the design language. Customize spacing, typography, surfaces, borders, radius, states and content. Do not import a prebuilt dashboard template and change its colors. Prefer native buttons, forms, lists and accessible dialogs wherever they are simpler.

Review test: remove the wordmark and screenshots should still be identifiable by the day sheet, listening strip and care receipt. If a screen could equally be a CRM, finance dashboard or generic AI assistant, simplify and redesign it.

## 4. Visual system and implementation tokens

### 4.1 Palette

Light-first. Use porcelain as the default page surface; white is reserved for editing, review surfaces and focused controls. The dark ink is a deep navy, not pure black. Use navy as the single brand accent for primary actions, active navigation and meaningful selected state. Never communicate status by color alone.

**Official palette: Porcelain & Navy.** This replaces the earlier green-led direction.

| Token | Hex | Purpose |
| --- | --- | --- |
| `canvas` | `#F1F3F6` | Porcelain app background |
| `surface` | `#FFFFFF` | Forms, review and dialogs |
| `ink` | `#172B40` | Main text, headings, wordmark |
| `ink-secondary` | `#52667C` | Secondary text, metadata |
| `primary` | `#2E4A67` | Main action, focus, links |
| `primary-hover` | `#243B53` | Hover/pressed action |
| `primary-soft` | `#E6EBF1` | Subtle selected/confirmed surface |
| `rule` | `#D9E0E8` | Decorative dividers, not sole control boundary |
| `control-border` | `#7D8B99` | Visible control outlines |
| `warning` | `#9A5B16` | Pending, needs verification |
| `warning-soft` | `#FBF1E3` | Warning surface |
| `danger` | `#B03A3E` | Recording indicator, destructive/urgent status with label |
| `danger-soft` | `#FDF0F1` | Destructive/urgent surface |
| `on-primary` | `#FFFFFF` | Primary button text |

Approximate WCAG contrast ratios computed from these hex pairs: ink/canvas 12.97:1, secondary/canvas 5.32:1, white/primary 9.16:1, primary/primary-soft 7.64:1, warning/warning-soft 4.84:1, danger/danger-soft 5.37:1, control-border/canvas 3.14:1. These are token checks, not an accessibility audit. Test actual rendered states and all text pairings. Decorative rules may be faint, but input boundaries, focus indicators and essential graphics must be distinguishable. Do not use `control-border` as small body text. Do not reduce opacity on meaningful content.

### 4.2 Typography

The goal is a quiet, editorial, legible system with one consistent sans-serif family stack. Avoid relying on a fashion font or remote font server. Use installed system UI fonts and, if needed, locally bundled licensed Noto Sans, Noto Sans Malayalam and Noto Sans Devanagari. Include their licenses with the repository. Do not load Google Fonts over the network at runtime. No typeface is mandatory if it threatens offline delivery.

| Role | Mobile size / line height | Desktop size / line height | Weight |
| --- | --- | --- | --- |
| Welcome headline | 36 / 44 | 48 / 56 | 600–650 |
| Page heading | 28 / 36 | 32 / 40 | 600 |
| Section heading | 20 / 28 | 22 / 30 | 600 |
| Main care instruction | 18 / 26 | 18 / 26 | 500 |
| Body and controls | 16 / 24 | 16 / 24 | 400–500 |
| Essential metadata | 14 / 20 | 14 / 20 | 400–500 |
| Minor source annotation | 14 / 20 | 14 / 20 | 400 |
| Timer / measurement | 32 / 40 | 36 / 44 | 500, tabular numerals if supported |

Use tight letter spacing only for Latin display headings (approximately -0.025em). Never track Malayalam or Devanagari glyphs artificially. Allow 1.5–1.7 line height where local scripts need it; never clip ascenders or vowel marks. Do not uppercase local languages or set small all-caps labels throughout. Use sentence case. Align schedules and numeric values using tabular numerals, not a monospace font for all content. Drug names, strengths, doses and units must remain legible and distinguishable. Never shrink important information to fit one line.

### 4.3 Spacing, grid and surface hierarchy

- Base spacing: 4 px. Use 4, 8, 12, 16, 20, 24, 32, 40 and 48 px.
- Mobile page gutter: 20 px at 360–430 px, 16 px below 360 px. Tablet: 24–32 px. Desktop: 32–48 px.
- Section gap: 28–32 px; row padding: 14–16 px; within-row gap: 8–12 px.
- Buttons: minimum height 48 px; secondary controls at least 44 px. Icon-only interactive area at least 44 × 44 px. Main voice action 56–64 px high or wide as appropriate.
- Radius: 6 px small controls, 10 px buttons/fields, 12 px focused panels, 16 px dialogs. Full rounding only for microphone/icon buttons or true compact status chips. Do not round every list item.
- Border: 1 px; use horizontal rules in records. Elevation only for overlay, if necessary (`0 8px 24px rgba(23,43,64,.10)`). No heavy shadows on ordinary sections.
- Desktop content max width: about 1080 px excluding navigation. Reading/review text max line width around 68 characters where practical. Never stretch medication rows across an ultrawide screen.

Example CSS contract (adapt to existing Tailwind/shadcn token setup; these are source values, not a requirement to add another styling framework):

```css
:root {
  color-scheme: light;
  --sva-canvas: #f1f3f6;
  --sva-surface: #ffffff;
  --sva-ink: #172b40;
  --sva-muted: #52667c;
  --sva-primary: #2e4a67;
  --sva-primary-hover: #243b53;
  --sva-primary-soft: #e6ebf1;
  --sva-rule: #d9e0e8;
  --sva-control-border: #7d8b99;
  --sva-warning: #9a5b16;
  --sva-warning-soft: #fbf1e3;
  --sva-danger: #b03a3e;
  --sva-danger-soft: #fdf0f1;
  --sva-on-primary: #ffffff;
  --sva-radius: 10px;
  --sva-font: system-ui, -apple-system, BlinkMacSystemFont,
    'Segoe UI', 'Noto Sans Malayalam', 'Noto Sans Devanagari', sans-serif;
}
:focus-visible {
  outline: 3px solid var(--sva-primary);
  outline-offset: 3px;
}
```

Ensure a white or offset focus ring is distinguishable on navy/dark controls. Use `:lang(ml)` and `:lang(hi)` rules if script fonts require different line heights or stack ordering. Dark mode is P2; do not spend hackathon time inventing a second palette.

### 4.4 Iconography and motion

Use one line icon family (Lucide if already available) at 20–24 px, consistent stroke weight. Use labels with navigation and important actions. No emoji, mixed icon sets or illustrations. Use familiar icons for mic, calendar, medication list, history, check, pause, stop and warning. Use a recording dot only when recording; accompany it with text. A static icon is better than decorative animation.

Transitions: 120–180 ms opacity/color for controls, at most 220 ms for sheets. No animation required to understand a state. Respect `prefers-reduced-motion`. No sound effects, autoplay music, haptic simulation, persistent bouncing or decorative waveform. If an audio-level meter is included, it reflects actual input RMS/level, not an invented listening animation. No level reading is acceptable if an accurate one is unavailable.

**Change (2026-12-10, lead, ADR 0011, F-AYU-1): Ayu motion.** The Ayu axolotl animates by state. Each state mirrors a real controller or app state:

| Ayu state | When | Motion |
| --- | --- | --- |
| `idle` | Panel open, nothing in progress | Slow breathing |
| `listening` | Microphone is actually capturing | Gills and body respond to the mic level, `--level` 0 to 1 |
| `thinking` | Transcribing or checking a request | Gentle, steady motion; no fake progress |
| `speaking` | Audio is actually playing | Mouth driven by the playback level |
| `happy` | Once, after a confirmed action | At most 1.2 s, then back to `idle` |
| `concerned` | Only in the urgent flow | Calm and still; no alarm motion, no shaking, no flashing |
| `sleeping` | Offline or voice service unavailable | Still, eyes closed |

Rules:

- CSS transforms and opacity only. No new animation runtime.
- `--level` comes from a real `AnalyserNode` on the mic (listening) or on playback (speaking). When no real level is available, the avatar shows the static pose of the state, never an invented level.
- `prefers-reduced-motion` gives a static pose per state.
- No sound effects.
- The avatar is never larger than the panel needs; it never pushes the transcript, answer or action preview below the fold.
- The avatar is never the only indicator of a state. The text label and the `aria-live` status from section 7.1 remain.
- Existing code in `apps/web/components/ayu/AyuAvatar.tsx` also defines `error` for non-urgent failures; keep it calm and still, and reserve `concerned` for the urgent flow.
- No other avatar, mascot or character animates.

## 5. Information architecture and responsive shell

### 5.1 Fixed navigation

| Destination | Route suggestion | Job |
| --- | --- | --- |
| Today | `/` | Know what's next and act on it |
| Medications | `/medications` | Review verified instructions and adherence |
| Appointments | `/appointments` | See follow-up reminders, not implied bookings |
| History | `/history` | Find consultations, observations and summaries |
| Profiles and settings | `/settings` | Switch profile, language, processing, privacy, export/delete |

**Change (2026-12-10, lead, SPEC F-DASH-2, F-DOC-1, F-VOX-7, F-CARE-3, F-SOS-2):** 1.0 keeps four main destinations plus Settings; there is no new top-level destination. New surfaces live here:

- Readings (6.10) and Documents (6.14): under History.
- Inbox, "Add by voice note or file" (6.13): an action in the Ayu panel and an entry in History.
- Care circle and notifications: under Settings.
- SOS (6.11): a button on Today and in the Ayu panel.

If a feature ticket needs another entry point, it asks the lead.

Consultation and review are task routes, e.g. `/consultation` and `/consultation/[id]/review`; route names are suggestions, not a requirement to expose unneeded IDs. Ayu is a shared session surface, not a fifth main destination. Use stable navigation; never reorganize the app depending on a medical condition. Ensure app shell routes and offline behavior follow SPEC.md.

Mobile: compact header with wordmark and active profile, content, persistent voice access and four labeled bottom destinations. The listening strip can sit above the navigation, but use reserved layout space rather than overlaying content. Hide ordinary navigation during recording/verification only if the task still exposes explicit cancel/back and the profile is clear. Respect safe area insets and keyboard height; avoid two stacked sticky bars when vertical space is constrained.

Desktop: 216–240 px sidebar, content workspace, optional contextual Ayu side panel when open. No permanent right rail of suggestions. At >= 1024 px, review may use two columns (proposal list and source); preserve a logical single-column reading order on narrow layouts. Keep the same navigation terms across devices. At 768–1023 px choose the simpler mobile shell or compact sidebar, never both.

### 5.2 Mobile wireframe: Today

Illustrative structure, not fixed pixel artwork. Sample content is synthetic.

```text
┌─────────────────────────────────────┐
│ sva.                     Meera   ▾ │
│                         Demo profile│
│ Sunday, 29 November                 │
│ Today                               │
│                                     │
│ NEXT IN YOUR CARE PLAN              │
│ After breakfast                     │
│ Metformin                           │
│ 500 mg strength · 1 tablet          │
│ Daily · Verified instruction        │
│ [ Mark as taken ]   [ Details ]     │
│ ─────────────────────────────────── │
│ Rest of your day                    │
│ Morning  Fasting glucose · Log      │
│ Later    No other scheduled doses   │
│                                     │
│ Coming up                           │
│ 13 Dec   Follow-up reminder         │
│          Time not specified         │
│ ─────────────────────────────────── │
│ 1 instruction needs review     >    │
│ + Start a consultation              │
│                                     │
│ [ mic    Talk to Ayu            ]   │
│ Today  Medicines  Visits  History   │
└─────────────────────────────────────┘
```

Use actual current date/time in app; fixture tests freeze the clock. Example copy is not a schedule for real use. Do not show invented clock time for meal-relative instructions. The example navigation abbreviations are illustrative; use full labels where space allows and localized accessible names always. Prefer a clear wrapping label over tiny text.

### 5.3 Desktop composition

Use an editorial asymmetric layout: sidebar, main column (approximately 60–65% of workspace) for today's schedule, secondary column for upcoming follow-ups and unresolved review. At narrow desktop widths, stack secondary content rather than compressing the main column. When Ayu opens, the main content remains visible if space permits; otherwise switch to a modal/sheet. One dominant primary action per context. No dashboard tiles with equal visual weight.

## 6. Screen specifications (P0 unless noted)

### 6.1 Welcome and language

A compact, functional entry screen. Wordmark, one headline, one short description, language choices written in their own scripts (English, മലയാളം, हिन्दी), and a primary `Try the demo` action. Secondary local profile setup if supported. State clearly: this prototype uses fictional records; not for real medical decisions. Show the processing mode in concise plain language. Do not put a giant decorative image above the primary action. No account, email, phone or OTP gate. Do not require microphone permission before a user requests voice.

Voice onboarding: after a deliberate action, Ayu asks which language the user prefers and whose care they are managing. Show the transcript and selected language/profile; correct before proceeding. If speech is unavailable, visible controls achieve the same outcome. No mandatory multi-step tour. Demo profile opens the real workflow with clearly labeled synthetic data.

### 6.2 Today: the day sheet

Order of information:

1. Active profile, local date, page heading.
2. Next actionable verified instruction (if any). Show medicine name, strength separately from dose, timing and a direct action. Do not imply a recommendation from Ayu.
3. Remaining daily tasks as ordered rows, with date/time or meal-relative schedule, meaningful status and appropriate action.
4. Coming up: next follow-up and measurement task if relevant.
5. Pending review notice linking directly to the review; visually separate from active instructions. If urgent verification is necessary for completing a task, show the notice before the affected action.
6. Start consultation and persistent Talk to Ayu.

**Change (2026-12-10, lead, SPEC F-DASH-1):** in 1.0 the order is:

1. Active profile, local date, page heading.
2. SOS area (6.11), hidden until SOS ships.
3. Caregiver status pill (6.12), only when a circle link exists.
4. Next dose with today's doses (items 2 and 3 above).
5. Next follow-up (item 4 above).
6. A "since yesterday" line: new readings, symptoms and inbox items.
7. Ayu (item 6 above). The pending review notice (item 5 above) keeps its rule.

Reserve the SOS and circle areas in the layout so adding them later does not move content. Each empty state gives one concrete action; reuse the sentence below for the care plan.

Empty state: `No care plan yet. Start a consultation or try the fictional example.` Never display fake medications or invented data as a generic placeholder. When everything is recorded, say `No more scheduled tasks today` only if true; do not imply health is good or care is complete. Show unknown/unreported doses as such, not as missed unless the data supports it.

### 6.3 Consultation: consent and recording

Consent appears before recording, with purpose, selected profile, where audio is processed, temporary audio handling and explicit all-participants attestation. Cloud processing has its own separate opt-in when available. Do not preselect either consent. Consent is not implied by tapping a generic Continue button. The recording button is disabled until required consent is provided; explain why.

Recording mode uses a task-focused screen: `Consultation` heading, active profile, prominent elapsed time, text `Recording` or `Paused`, recording dot only when capture is active, optional real audio-level indicator, and explicit `Pause` / `Resume` and `Stop recording` buttons. Present the clip time limit per SPEC.md. `Cancel` is a separate secondary action with discard confirmation if needed. No unrelated Ayu mic while recording. On interruption, navigation or profile switch stop tracks as specified; explain whether audio was discarded or retained, without implying recovery if unavailable.

Post-stop state: use `Preparing your transcript` with an indeterminate indicator unless real progress exists; do not fake a percentage. Show `Cancel`, and retry if supported. No claim of real-time transcription if only post-stop transcription is implemented. In post-stop mode, show `Your transcript will appear when recording ends` while capturing. Keep the recording/processing screen usable at 200% zoom and with reduced motion.

### 6.4 Consultation review: the care receipt

This is the hero experience of Sva and the strongest place to invest visual polish.

Header: `Review your consultation` with profile, date, mode/source (real local processing, cloud, manual or demo fixture), and summary of pending/verified proposals. Use plain numbers for proposal counts, not a confidence score. Explain `Nothing is added to your care plan until you verify it.`

Each proposal is an accessible section, not a decorative card. Use a small left-side numbered marker or simple heading to associate it with the evidence. Include:

- Type and state: e.g. `Medication · Needs verification`.
- Clear separate fields for medicine name, strength, dose amount/unit, frequency, timing and other required fields; use a labeled `Not specified` for missing fields rather than em dashes alone.
- An evidence block showing exact source text, source revision where relevant, and `Unknown speaker` when attribution is not established. Provide a link/action to inspect full transcript. Do not fabricate a timecode or highlight a guessed span.
- Editable values with explicit correction and invalidation of previous verification.
- `Read back` action, followed by independent verification against the prescription or clinician confirmation. Provide field-level controls required by SPEC.md; a whole-card green check or general yes is not sufficient.
- Reject/leave pending actions, plus what remains unresolved.

Use subtle paper-tinted evidence blocks, a narrow accent rule and readable source quotation. Pending labels use amber with text; verified labels use green with a check and text; rejected/cancelled are neutral. Never present unverified proposals in the active plan style. Show a small note when an edited field differs from source; retain provenance under the data contract.

```text
Review your consultation
Meera · Fictional demo · Local processing
2 instructions ready to check
Nothing changes until you verify.

01  Medication                 Needs verification
    Metformin                   [ Edit ]
    Strength        500 mg
    Dose            1 tablet
    Frequency       Daily
    Timing          After breakfast

    From the consultation
    | "Take one tablet after breakfast every day."
    | [ View source transcript ]

    [ Read back ]
    [ Verify against prescription / clinician ]
    [ Leave pending ]   [ Reject ]

02  Follow-up                   Needs verification
    Date            13 December
    Time            Not specified
    [ Review details ]

[ Add verified items ]
Only verified items will be added.
```

This wireframe abbreviates the real verification controls; do not implement a single checkbox in place of required field-by-field checks. Evidence must cover each critical value, not only the excerpt shown above. The final action displays exact items and selected profile before commit, then a concise result receipt: `1 medication and 1 follow-up added. 1 item still needs review.` Use actual results. Idempotent confirmation and atomic write are domain responsibilities. When nothing qualifies, disable commit and explain what to resolve. On mobile use normal scroll or a single sticky footer with sufficient reserved space; desktop may place the transcript alongside proposals. No modal nested in another modal.

### 6.5 Ayu: the listening strip and session

Ayu is a tool for talking to Sva, not a chatbot destination. Closed state: a prominent single `Talk to Ayu` control with microphone icon and optional subtitle `Ask about your care plan`. Open state: bottom sheet on mobile, side panel or centered dialog on desktop. Show active profile and clear close/cancel control. Avoid conversation bubbles and generic prompts; Ayu's avatar follows section 4.4. Prefer a short transcript, Ayu's answer and a structured action preview. Allow expanding recent session context only when useful; durable medical records live in History.

**Change (2026-12-10, lead, ADR 0011, SPEC F-VOX-1, F-VOX-2, F-VOX-6, F-VOX-7, F-SOS-2):** the strip shows the animated Ayu (4.4). Hands-free: a visible `Listening` state ends by itself when the user stops speaking, and a `Stop` button is always present. Barge-in: while Ayu speaks, the user can interrupt by speaking or by `Stop`; the setting "Let me interrupt Ayu" turns this off. Suggestion chips come only from the user's real data and supported intents. A `?` help sheet lists what can be asked, per language, with tap to ask. First run shows three dismissible coach marks, never repeated after dismissal. The panel also offers "Add by voice note or file" (6.13) and the SOS entry (6.11). The transcript, answer and action preview structure is unchanged.

Example layout:

```text
Ayu                              Close  ?
Meera · Local processing

[ Ayu ]  Listening
         Stop speaking when ready.
         [ Stop ]

You said
"Morning tablet kazhichu."

Ayu
"Do you mean your morning metformin dose?"
[ Hear again ]

Proposed action
Mark morning metformin as taken
[ Confirm ]  [ Not this one ]

[ What do I take this evening? ]
[ Type instead ]
```

Show `Listening` only if the actual microphone is active; do not use a continuously animated waveform in idle. If user gesture is needed to start audio playback, show `Play response`. Always show spoken response as text. Do not automatically listen again while Ayu speaks, except through barge-in (F-VOX-2) when that setting is on. Provide stop playback and an explicit continue-speaking action. High-risk confirmation follows SPEC.md, not this simplified sketch. All pending actions carry selected profile and explicit confirmation as required; cancelling clears them. Never auto-submit a transcript as a clinical decision.

### 6.6 Medications

Chronological schedule grouped by time or meal context; do not invent hours. A secondary view or section for adherence history and source details. Use simple rows with name, strength, dose, timing, frequency and verification state. Distinguish instructions from reported events. `Mark as taken` creates a patient-reported event after required confirmation; `Remind me later` changes reminder timing, not the prescribed schedule. Do not offer dose increase/decrease shortcuts, treatment suggestions or catch-up instructions. Pending changes must not masquerade as active medication. Record edits and supersession follow the specification's review rules.

**Change (2026-12-10, lead, SPEC F-DASH-3): adherence strip.** 14 days, one row per medicine. Each day uses shape plus text: a filled mark for `Taken`, a dash or cross for `Skipped`, an empty ring for `Not reported`. When a plan was corrected, a version boundary marker with the date sits between the days. No colour-only states, no counts, no percentages, no streaks, no totals, and never the word "missed". The accessible name of each day states the date and the status in words.

### 6.7 Appointments

Use a list by date, not a large month calendar for one or two follow-ups. Date blocks may use a prominent day number, short month and a readable full date in the row. Show facility/time only if known. Label `Follow-up reminder` and `Booking not confirmed` where appropriate. Do not offer a booking button unless a real integration exists. The absence of a booking is not an error if the record is only a reminder. Include upcoming/past sections and meaningful empty state.

### 6.8 History and pre-visit summary

Use a reverse chronological record with date headings and grouped entries: consultation, self-reported symptom, measurement, adherence or follow-up. Keep event type, source and reported/verified distinction explicit. Offer detail expansion and original source when retained. Measurements are numbers with units and recorded context, not health scores or clinical interpretations. No charts for the MVP; a simple list is more truthful and usable. **Change (2026-12-10, lead, SPEC F-DASH-2):** 1.0 adds the readings view under History with a plain chart under section 6.10; the list stays the primary view. Export/print a pre-visit summary in a document-like layout: profile, date range, verified instructions, reported observations, unresolved items and follow-ups, following SPEC.md. Avoid medical interpretation and avoid adding invented values to make the printout look complete.

### 6.9 Profiles and settings

Always show selected profile at a place consistent across screens and in any action confirmation. Use initials or plain names, no stock portrait. Profile switch is explicit; pending session is cancelled per domain rules. Language choice, voice/provider availability, local storage, recording policy, consent, export, delete and demo reset are organized in simple labeled groups. Explain difference between local browser storage, local host processing and external processing. Do not claim data is encrypted if not implemented. Delete/reset uses a specific consequence statement and explicit confirmation; no deceptive button order. No remote caregiver sharing in MVP. Settings must remain accessible without voice.

**Change (2026-12-10, lead, SPEC F-CARE-3, F-NOTIF-2):** 1.0 adds Care circle and Notifications groups in Settings. Sharing needs explicit consent and states what is shared and with whom.

### 6.10 Readings

Added 2026-12-10 (SPEC F-DASH-2). Lives under History.

- One view per metric and unit, exactly as entered. Never merge or convert across units.
- A newest-first list with values exactly as entered, date and time, and any note. The list is the accessible alternative to the chart and is always present.
- A line chart appears only with 3 or more single-number entries for that metric and unit. Paired values (for example blood pressure) stay list-only unless a ticket defines otherwise with the lead.
- The chart uses one ink colour, labels only the first and last date, and labels min and max from the data. No gridline labels beyond those.
- No reference ranges, thresholds, target bands, trend arrows, colour coding of values, or words like `high`, `low`, `normal`, `better` or `worse`.

### 6.11 SOS and emergency card

Added 2026-12-10 (SPEC F-SOS-1 to F-SOS-3).

- Trigger: hold the SOS button for 2 seconds (a visible fill shows the hold), or say an urgent phrase and confirm. A tap alone does nothing except explain how to hold.
- Cancel window: 5 seconds with a large `Cancel` that is the most prominent control. Alerts are sent only after the cancel window. Offline, alerts queue and the screen says `Will send when online`.
- Then a full-screen card: plain, high-contrast layout with the card fields, and large `Call 112` and `Call 108` buttons.
- A read-aloud context script, on screen and spoken by Ayu on request, built from card fields only.
- The card works offline. Print sizes: A6 and wallet.
- Calm, not alarming: no flashing, no siren colours beyond the existing `danger` token, no countdown that races the user. Ayu shows `concerned` (4.4).
- Copy states that Sva does not monitor anyone and never says help is coming.

### 6.12 Care circle status pill

Added 2026-12-10 (SPEC F-CARE-3). On the caregiver's Today, one pill per linked person: name, a count such as `2 of 3 taken today`, last update time, and a dot with a text label for SOS or unreported doses. Tapping opens the shared summary. Data older than 24 hours shows a stale label (for example `Last update over a day ago`). The pill reports; it never judges or alarms. Pixel layout belongs to the feature ticket.

### 6.13 Voice note and file inbox

Added 2026-12-10 (SPEC F-VOX-7). One surface, "Add by voice note or file": record a voice note, upload an audio file, or paste or type text. Each inbox item shows its state in words: `Received`, `Transcribing`, `Ready to route`. Routing choices: consultation review, symptom note, question to Ayu, or discard. Discard asks for confirmation and states what is deleted. Consultation audio follows the consent rules in 6.3. Items are scoped to the active profile, which stays visible.

### 6.14 Documents, bills and checklists

Added 2026-12-10 (SPEC F-DOC-1). Principles only; layout belongs to the feature tickets.

- A wallet list of documents by type and date, with capture by camera, photo library or file.
- Documents are stored on the device; the processing place is shown before any external OCR.
- A document shows `Not read automatically` until OCR proposals exist and are reviewed. OCR output is a proposal with evidence, reviewed like the care receipt (6.4).
- Bills and checklists keep the same separation of proposed and verified values. No total or status is shown as verified until the user verifies it.

## 7. Interaction, safety and reliability states

### 7.1 Voice state design

Bind UI to actual controller state; no decorative timer or fake provider result. Use the implementation's canonical state machine (names below align with AGENTS.md; adapt substate names without duplicating domain state).

| State | Visible UI | Audio / next action |
| --- | --- | --- |
| Idle | `Talk to Ayu`, profile | No mic or playback |
| Permission | `Allow microphone access to speak` | Browser permission from user gesture; text fallback |
| Listening | `Listening` or `Recording`, elapsed time if consultation, stop | Actual input only; stop/pause/cancel |
| Paused | `Recording paused`, resume/stop | No active capture of speech while paused, as implemented and tested |
| Processing | `Preparing your transcript` or `Checking your request` | No mic, cancel/retry as supported |
| Review | Transcript, uncertainty and proposed action | Read back / edit / confirm / cancel |
| Speaking | `Ayu is speaking`, visible captions | Stop playback; mic off |
| Error | Specific failure and recovery | Retry or manual path; no unverified changes |

A status is not a medical confidence signal. If providers do not supply reliable confidence, say what is missing or ambiguous rather than inventing percentages. Do not conflate silence with user consent. If TTS fails, show the exact response and offer retry; do not mark a voice response as heard. If microphone is denied, provide browser permission guidance and manual fallback. Do not re-prompt automatically.

### 7.2 Key failure states and copy

| Condition | Required presentation / recovery |
| --- | --- |
| Noise/silence | `I couldn't hear that clearly. Try again in a quieter spot, or type it.` Keep reliable content when possible. |
| Mixed language or uncertain word | Show what was understood; ask only about unclear phrase. Preserve source-language text and medical terms. |
| Unknown dose/unit/date | Field labeled `Needs clarification`; no active mutation. Ask targeted question, e.g. `Was that mg/dL or mmol/L?` |
| Speaker unknown | `Speaker not confirmed`; require attribution/verification, not automatic doctor label. |
| Network/host unreachable | `Voice processing is unavailable. Your saved records are still on this device.` Offer manual path if available. Distinguish internet failure from local host failure. |
| Local model starting | `Voice service is starting` only if readiness indicates it; retry and ordinary navigation remain available. |
| Cloud failure | `External voice service is unavailable`; no silent switch to a different privacy mode. Offer explicit permitted local choice. |
| Fixture mode | `Demo transcript (not live speech)` at input, review and relevant evidence displays. Never disguise a fixture as real speech. |
| Duplicate/stale action | Explain already recorded or profile changed; refresh state, do not repeat mutation. |
| Storage failure | `Couldn't save this change`; preserve draft where possible and offer retry/export. Do not show success. |
| Unsupported clinical request | Explain scope briefly; refer to clinician/pharmacist; no speculative recommendation. |
| Explicit urgent statement | Prominent readable urgent-care message and emergency number per SPEC.md; stop normal task flow. Do not claim continuous monitoring or detection. |

Use inline status near the affected control; transient toast may supplement successful routine actions but must never be the only record of a medication or consent outcome. No hidden critical warning behind a tooltip. Do not use an error icon alone.

### 7.3 Status vocabulary

- `Needs verification`: extracted proposal not active.
- `Verified instruction`: patient/authorized user confirmed against clinician/prescription under the specified flow; does not mean clinical certification or AI validation.
- `Reported taken`: user-reported adherence, not observed ingestion.
- `Taken` / `Skipped`: user-reported adherence in the adherence strip (6.6); same meaning as `Reported taken` and a reported skip. Added 2026-12-10.
- `Shared with <name>`: a record or summary the user chose to share with a care circle member. Added 2026-12-10.
- `Not reported`: unknown adherence, not a judgment.
- `Follow-up reminder`: not a confirmed booking.
- `Local processing`: on the Docker host, not necessarily on the phone.
- `Saved on this device`: local browser record if actually persisted.
- `Demo data` / `Demo transcript`: fictional or fixture source.

Do not replace these with vague labels such as `AI verified`, `Healthy`, `Optimized`, `100% accurate`, `Secure` or `All good`. Do not use decorative completion rings for health.

## 8. Accessibility, language and real-world use

Sva is intended for people with a wide range of ages, literacy, hearing, vision, motor ability and technology familiarity. Voice-first is not permission to make other interaction modes unusable. Aim for WCAG 2.2 AA; record the actual checks performed and do not claim certification.

### 8.1 Accessibility requirements

- Use semantic landmarks, ordered headings, labeled controls, native buttons and input elements, and logical DOM order. Every action has a meaningful accessible name. An icon is never the sole way to identify a medication or safety action.
- Keyboard users can open/close Ayu, start/stop a session, navigate review fields, verify actions and dismiss dialogs. Manage focus after sheet open/close and validation failures; restore to the initiating control. Do not auto-focus a text input on mobile if it obscures the voice workflow with a keyboard.
- Use `role="status"` or appropriately scoped polite live announcements for processing/completion; assertive announcements only for urgent errors. Do not announce every transcript chunk, timer tick or meter change. Do not make screen readers read the same TTS response repeatedly.
- Visible controls and captions are always available. Audio is never the only carrier of medication details, consent, warnings or verification. Do not require a spoken response for an accessibility fallback.
- Verify actual text contrast (at least 4.5:1 for normal text, 3:1 for qualifying large text) and meaningful control boundaries/icons/focus. Use text alongside color. Maintain readable font sizes, enlarged tap targets and spacing even in dense review layouts.
- Test at 360 px and 320 px narrow width, 200% text zoom, keyboard-only and Android Chrome. No horizontal page scroll for ordinary content, clipped labels, overlapping sticky controls, or inaccessible actions. Let compound medication rows wrap rather than truncate their clinical fields.
- Respect reduced-motion and avoid flashing or pulsing recording dots. Timers are helpful, not a requirement to race the interface. Preserve review drafts when possible without weakening privacy or the source/verification contract.

### 8.2 Indic-language implementation

**Change (2026-12-10, lead, ADR 0012):** strings live in typed catalogs per feature (`apps/web/lib/i18n/messages/<feature>.ts`, locales `en`, `ml`, `hi`) read through `t()`. Each catalog entry carries a `reviewed` flag. The interface language and Ayu's language are stored per profile. Unreviewed `ml` and `hi` text is allowed in builds but tracked until a fluent reviewer approves it; the fluent-reviewer requirement below stands. Design for Malayalam strings up to 60 percent longer than English: let labels wrap, never truncate.

Use localized string catalogs (`en-IN`, `ml-IN`, `hi-IN`) for interface labels, prompts, validation, error states, consent text, review and TTS templates. No English string construction with hard-coded word order around variables in translated text; interpolate named values in whole localized sentences. Use Intl date/number formatting where appropriate and preserve exact source-language text. Set document `lang` to active locale; annotate known different-language segments where helpful for screen readers. Do not assume language can be identified for every mixed utterance.

P0 localization order: recording/consent, medication review and confirmation, Ayu's supported intents, Today, navigation and recovery errors. Then other sections. If full coverage is not ready, use a visible honest English fallback rather than malformed or invented translations. Test actual audio and script rendering independently. Localized UI text and TTS quality are separate capabilities.

Example intent/copy pairs (illustrative; have fluent teammates verify final phrasing):

| User utterance | Ayu's response intent |
| --- | --- |
| `Morning tablet kazhichu.` | Ask which verified morning medication if necessary; confirm before recording the event. |
| `എന്റെ അടുത്ത അപ്പോയിന്റ്മെന്റ് എന്നാണ്?` | Read the confirmed follow-up date and say if time or booking is unknown. |
| `आज सुबह की दवा ले ली।` | Identify the medication, confirm the report and record adherence. |
| `My sugar was 130.` | Clarify measurement type, unit and time; no interpretation. |

Never translate or normalize away medication names, numbers, dose units or exact evidence text. Use unambiguous date formats such as `13 Dec 2026` rather than relying on `13/12` or `12/13`; localize date display without changing its stored meaning. Do not fabricate times for meal-relative or date-only plans. Prefer simple words over medical jargon; if source uses a clinical term, show it faithfully and provide clarification only when supported by the verified record or safe nonclinical context.

### 8.3 Privacy in visible design

Shared-device use is a primary setting. Always indicate the selected profile before accessing or changing records. Avoid putting sensitive details in notification previews, URLs where avoidable, public demo screenshots, browser titles or logs. The prototype is synthetic-only, not a production access-control system; don't use a padlock illustration or reassuring claim to disguise that limitation. Consent and delete/export actions must be findable, not buried under decorative settings tabs. No consent dark patterns or misleading green security labels.

## 9. Frontend implementation contract

### 9.1 Suggested primitives

Reuse actual repository conventions and existing UI primitives. Do not restructure the entire project for this design. Suggested components (names are illustrative):

```text
components/
  shell/
    AppShell.tsx
    ProfileSwitcher.tsx
    PrimaryNavigation.tsx
  design/
    Wordmark.tsx
    PageHeader.tsx
    SectionHeading.tsx
    StatusLabel.tsx
    RecordRow.tsx
    EmptyState.tsx
    InlineNotice.tsx
  today/
    DaySheet.tsx
    NextCareItem.tsx
  consultation/
    ConsentPanel.tsx
    RecordingControls.tsx
    ReviewProposal.tsx
    EvidenceExcerpt.tsx
    VerificationFields.tsx
    CareReceipt.tsx
  ayu/
    ListeningStrip.tsx
    AyuSession.tsx
    VoiceStatus.tsx
    ActionPreview.tsx
```

Only extract shared primitives when actual reuse exists. Avoid one-line wrappers, a separate design-system package, runtime component generation or a generic page-builder. A status label should receive a typed domain state, not arbitrary text/color that can turn a pending proposal green. The evidence component renders plain escaped text, never model-generated HTML. All action components call the validated domain/voice controller interfaces from SPEC.md; styling code must not duplicate healthcare business rules.

### 9.2 CSS and integration rules

- One token source mapped into the existing global CSS/Tailwind setup. Audit default shadcn theme tokens, focus, dialog and input styles. Do not scatter hard-coded colors across routes.
- Use responsive CSS grid/flex and semantic HTML. Use CSS logical properties where appropriate. No viewport detection library for simple layout. Use normal content flow and safe-area padding. Avoid stacking z-index layers of floating actions.
- Use local icons/fonts, no remote asset fetches or unnecessary animation packages. Keep bundle impact small. No new dependencies merely for decorative charts or illustrations.
- If a font is bundled, check language glyph coverage and licenses, include fallback and avoid blocking rendering. Test with internet disabled; no font or icon disappearance.
- Use controlled form state, explicit validation, accessible errors and loading/disabled states. Disable only actions that cannot be performed; explain why where not obvious. Do not disable the whole dashboard because voice is unavailable.
- Keep medical and profile state canonical in the existing domain/repository. Derived presentation comes from actual records. Never hardcode synthetic data into ordinary components; load fixtures through the labeled demo path.
- Follow AGENTS.md file ownership and shared contracts. Frontend agent owns visual tokens and presentation; domain and voice agents own business state. Coordinator reviews screenshots, consistency and release gates. Do not let multiple agents independently invent competing theme systems.

## 10. Delivery priorities for the remaining hackathon time

The existing deadline and release gates remain authoritative. Do not block core engineering on pixel-perfect work. Work in parallel with backend and domain lanes using their frozen contracts; use clearly labeled fixtures for UI development, then connect the real implementation.

| Sequence | Priority | Design deliverable | Stop condition |
| --- | --- | --- | --- |
| D0 | P0 | Define tokens, shell, navigation, profile context and reusable basic controls | Mobile and desktop skeleton readable; no template styling left |
| D1 | P0 | Today day sheet and consultation consent/capture | Clear primary actions and actual controller states |
| D2 | P0 | Care receipt, field verification and source evidence | Integrated real consultation review and committed plan |
| D3 | P0 | Ayu listening strip and session, captions, action preview, recovery | Real voice loop and manual fallback pass |
| D4 | P0 | Medications, appointments, history, settings and essential localized copy | Functional, consistent, accessible supporting screens |
| D5 | P0 | Mobile/desktop, keyboard, zoom and failure-state review; real demo flow | Visual gates and SPEC.md release gates recorded |
| D6 | P1 | Refine wordmark, spacing, optional actual level meter, print styles, installable icon | Only after all P0 gates and submission artifacts are secure |
| D7 | P2 | Tested dark mode, professional identity, native design, real-patient usability research | Post-hackathon only |

Suggested time allocation for the UI lane, if time permits: 20 minutes for tokens/shell, 45 minutes for Today and recording, 60 minutes for review, 45 minutes for Ayu, 45 minutes for supporting screens, 30 minutes for responsive/accessibility/demo verification. These are planning estimates, not promises. Use actual remaining time. When constrained, retain the day sheet, listening strip, care receipt and safe recovery; cut custom mark, audio meter, decorative detail and advanced print first.

## 11. Design acceptance and anti-generic review gates

The frontend/QA agents should record actual results in `docs/validation.md` alongside SPEC.md tests. Screenshots are evidence of presentation, not proof of working voice or safety. Use synthetic records only. A gate that was not tested is `not tested`, never passed by assumption.

| ID | Gate | Acceptance criteria |
| --- | --- | --- |
| UX-01 | Distinct design | No prohibited generic AI visual patterns from section 3; day sheet, listening strip and care receipt visibly present; no unchanged template page. |
| UX-02 | First useful action | User can identify active profile and start consultation or speak to Ayu from Today without navigating menus. |
| UX-03 | Consent and recording | Consent precedes actual capture; profile, processing mode, recording/paused status and stop control are visible; no fake waveform. |
| UX-04 | Evidence and safety | Pending versus verified is clear even in grayscale; source evidence and separate critical fields are legible; no unverified item appears active. |
| UX-05 | Voice loop | Real listening/processing/speaking states map to controller; transcript/captions and cancel/manual options accessible; no capture during playback. |
| UX-06 | Responsive layout | Test 320, 360, 390, 768 and 1440 CSS px where available; no overlapping navigation, cut-off verification actions or ordinary horizontal overflow. |
| UX-07 | Accessibility | Keyboard flow, focus restoration, labels, 200% text zoom, meaningful contrast, reduced motion; document any gaps. |
| UX-08 | Indic support | Hindi and Malayalam display without broken glyphs/clipping; key localized flows and mixed-language corrections tested with available providers; limitations disclosed. |
| UX-09 | Error recovery | Mic denial, silence/noise, unclear fields, offline/host failure, storage failure and cancel have actionable visible states; no false success. |
| UX-10 | Trust | Demo/mock/local/cloud labels truthful, profile visible during mutations, explicit delete/reset, no invented clinical data or capability claims. |
| UX-11 | Keyless/offline presentation | App assets render after initial build without external font/CDN dependency; normal record views and manual fallback behave per SPEC.md. |
| UX-12 | Consistency | One palette and type system, stable navigation, common row/status styles, no competing design languages or excessive card nesting. |
| UX-13 | Ayu motion | Every Ayu animation maps to a real app state (4.4); levels come from real audio; reduced motion gives static poses per state; text status remains. Added 2026-12-10. |
| UX-14 | Readings and adherence | Readings follow 6.10 and the adherence strip follows 6.6; no ranges, `high`/`low`, `missed`, percentages, streaks or totals. Added 2026-12-10. |
| UX-15 | Three-language Today | Today in English, Malayalam and Hindi at 360 px with no clipping, truncation or overflow. Added 2026-12-10. |

### 11.1 Screenshot review procedure

Capture real browser screenshots of the following states using the actual app and available tools (Playwright if present). Do not build a separate static mock just to get better screenshots.

```text
artifacts/screenshots/          # optional, synthetic content only
  today-mobile.png
  consultation-recording.png
  review-pending-mobile.png
  review-confirmed-desktop.png
  ayu-action-preview.png
  language-malayalam.png
  voice-unavailable.png
```

Keep review artifacts out of the production bundle and avoid committing large screenshots unless intentionally needed for README/demo. Inspect screenshots at normal size, not only zoomed out. Check spacing, line wraps, focus and actual content. Ask: what is the user's next action, whose record is this, what has been verified, and what does the system actually know? If any answer is unclear, change the layout/copy before decorative polish. Prefer a small user walkthrough with a consenting teammate unfamiliar with the build if time allows; do not present it as a clinical usability study.

### 11.2 Final visual audit questions

- Does this look like a personal care notebook or another generic AI dashboard?
- Is the most important action apparent without reading a paragraph?
- Could an older user read the medication details and recover from an error without assistance?
- Does the interface preserve uncertainty rather than smoothing it over for visual symmetry?
- Does every panel earn its place? Can decorative content be removed to improve clarity?
- Does the design still work without audio, without external internet and without a large screen, within the capabilities stated in SPEC.md?
- Are screenshots and demo footage honest representations of implemented behavior?

## 12. Presentation and demo direction

Carry the same identity into the required PDF pitch deck and video: warm paper, dark ink, restrained green, clear typography and real UI screenshots. No AI-generated patient portraits, stock photos of doctors, fake testimonials, invented metrics or decorative 3D mockups. The pitch deck is evaluated on its words, so preserve readable selectable text and cover the problem, users, dependencies, risks and launch plan per SPEC.md. Use the wordmark consistently; distinguish hypothetical impact targets from results.

Show the real interaction, not an extended product tour. In the three-minute recording, emphasize the audible user input, consented consultation, extracted evidence, verification, updated day sheet and a follow-up spoken interaction. Show a brief correction or uncertainty state to demonstrate trust. If using fixture material, label it on screen and in narration. Use captions where practical, and avoid music that obscures the voice-first experience. No need for a polished marketing site or elaborate video intro.

## 13. Definition of done

A design implementation is complete when a coherent Sva interface supports the real end-to-end P0 workflows, the visual acceptance gates above have been checked and documented, the anti-generic policy is satisfied, and the user sees accurate status and controls in all safety-sensitive states. A visually polished mockup alone is not done. The engineering release decision remains governed by SPEC.md and AGENTS.md.

After implementation, record deviations from this document in `docs/decisions.md` with reason, affected screens and trade-offs. If a design choice conflicts with functional requirements or accessibility, favor safety, clarity and a working submission. Do not add a decorative feature that costs the team the opportunity to ship.

---

**Design north star:** Sva is a record of care that happens to understand speech. Ayu listens and helps; Sva gives the patient a clear place to act. Build that experience, not the appearance of artificial intelligence.

---

## Pattern appendix: Experience kit

Primitives in `apps/web/components/ui/` (shared states and flows). Use them instead of ad hoc markup so every screen follows the same navigation, state and interaction rules.

- **StepFlow** (`Steps.tsx`): one decision per step, a visible "Step X of Y" count, optional "Read this step aloud", Back, and Next or Confirm. The final step shows a review summary before confirming. Use it for multi-step capture; keep the existing `Steps` progress bar for sheets that already use it.
- **EmptyState** (`StateView.tsx`): a plain title and body with one concrete primary action. Do not show an empty table or a bare "nothing here".
- **LoadingState**: skeleton lines with `aria-busy`. The text "Still loading..." appears only after 400 ms, so fast loads never flicker. Never use a bare spinner for a wait longer than 400 ms.
- **OfflineState**: say what still works offline and offer a retry. Saved records stay on the device; do not imply they are lost.
- **ErrorState**: "What happened" and "What to do" in plain words, with a retry. Raw codes, stacks and JSON never reach the screen; pass the caught error through `toPlainError` (`lib/ux/plainError.ts`).
- **CoachMark** (`CoachMark.tsx`): at most three tips per surface, non-blocking, dismissed with "Dismiss" or "Got it" or Escape. Dismissal is stored in the IndexedDB `meta` store (`lib/ux/coach.ts`), never in web storage, and stays dismissed until reset.
- **HelpSheet** (`HelpSheet.tsx`): the shared `Sheet` with a list of questions the area can answer. It restores focus on close like every sheet.
- **MeaningExplainer** (`HelpSheet.tsx`): an inline "What does this mean?" disclosure for verification, processing location and sharing. It expands in place and never opens a second dialog.
- **Tooltip** (`Tooltip.tsx`): extra detail on hover or focus, closed with Escape. Never put a warning or a required instruction in a tooltip; it is hidden on touch.
- **feedback** (`lib/ux/feedback.ts`): haptics and a short listen earcon. Both are silent by default and off under `prefers-reduced-motion`.

Motion tokens (`globals.css`): `--sva-dur-fast` 150 ms, `--sva-dur-base` 200 ms, `--sva-dur-sheet` 220 ms. Transitions and entrance animations are wrapped in `prefers-reduced-motion: no-preference`. Every tap target in the kit is at least 48 px.

Copy rules for every primitive: no interpretation of readings, no "high", "normal" or "missed" (use "not reported"), no streaks, percentages or scores.

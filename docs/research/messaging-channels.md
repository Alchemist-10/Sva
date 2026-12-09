# Messaging channels for Sva 1.0: WhatsApp, Telegram, SMS, push

Researched 2026-12-10. All "accessed" dates are 2026-12-10.

## Question

Which out-of-app channels should Sva use for (a) older-user voice-note help, (b) SOS to caregivers, (c) daily caregiver digest, (d) blood-donor requests? Specifically: is the lead's "openbot" idea (WhatsApp on a personal number) viable, what does the official WhatsApp Business Platform cost and require, what does Telegram offer, and what are the SMS/push fallbacks and security limits?

## Short answer

- "openbot" most likely means OpenClaw (formerly Clawdbot/Moltbot), a personal agent whose WhatsApp channel uses Baileys (unofficial WhatsApp Web protocol, QR link as a linked device). No product named "OpenBot" matched in search (the only well-known OpenBot is an unrelated smartphone-robot project; Inference). Other personal-bot stacks use whatsapp-web.js (same class of risk).
- Verdict on a personal number: **do not.** It violates WhatsApp ToS (reverse engineering, automated messaging), has real ban risk, and a ban kills the lead's personal number. It also cannot scale to the "send to many numbers" case. A health bot on a personal number is also the worst option for DPDP consent and audit.
- Official WhatsApp Cloud API is feasible for a demo: free test number, up to 5 allowlisted recipients, no business verification for test mode (per Meta sandbox page and provider guides; the Get Started page itself does not state the 5 limit). Production needs a number not already on WhatsApp, a Meta business portfolio, display-name approval, and in practice a registered business document (Udyam/GST/shop act) for verification.
- Pricing since 2026-10-01: India utility, authentication and service all about INR 0.115 per delivered message before GST (secondary sources; Meta page has no INR figures in text). Marketing about INR 0.8631. 1,000 free service messages per number per month. Utility inside the service window is no longer free.
- Biggest WhatsApp blocker is policy, not price: Meta's Business Messaging Policy (as fetched) says "Don't use WhatsApp for telemedicine or to send or request any health related information." Verify the exact wording before relying on it, but treat WhatsApp as unsuitable for health content.
- Telegram Bot API is free, has no ban risk for a normal bot, and fits our stack: voice notes arrive as Ogg Opus, and our backend already decodes `audio/ogg` via PyAV (fixtures are Opus). Limits: 20 MB download, ~30 msg/s broadcast, 1 msg/s per chat. Not E2E.
- **Showcase recommendation:** Telegram bot only (voice-note help, SOS, caregiver digest, donor requests), plus in-app and Web Push. Optionally a WhatsApp Cloud API test-number demo of content-free alerts to at most 5 invited testers, clearly labelled. No personal-number WhatsApp.
- **Post-showcase:** Telegram plus Web Push/FCM in the Android app as primary; SMS (DLT-registered) as the SOS fallback for caregivers without data; WhatsApp only as a content-free "open Sva" nudge via an approved utility template after counsel review.

## 1. "openbot" on a personal WhatsApp number

### What it refers to

- OpenClaw (earlier names Clawdbot, Moltbot) documents WhatsApp as "production-ready via WhatsApp Web (Baileys)", login "QR-only", run via `openclaw channels login --channel whatsapp`. Source: https://docs.openclaw.ai/channels/whatsapp.md
- It recommends "A separate WhatsApp number" but says personal-number/self-chat setups are supported (`selfChatMode: true`, `dmPolicy: "allowlist"`). Its page has no ban warning.
- Baileys (WhiskeySockets/Baileys, v7.x) states it is "not affiliated, associated, authorized, endorsed by, or in any way officially connected with WhatsApp", does "not condone" use that violates WhatsApp ToS, and discourages "bulk or automated messaging". Source: https://github.com/WhiskeySockets/Baileys
- Pairing adds the bot as another linked device on the same account, so it reads every message to that number unless filtered (self-chat or allowlist). Third-party guides report a malicious npm package mimicking Baileys that stole WhatsApp tokens and messages (single secondary report, unverified). Source: https://dev.to/thegdsks/openclaw-and-moltbook-3600month-whatsapp-bans-and-923-exposed-gateways-an-engineers-2jfn

### ToS and ban risk

- WhatsApp ToS (effective 2021-01-04): no "bulk messaging, auto-messaging, auto-dialing"; no "create software or APIs that function substantially the same as our Services"; no reverse engineering; WhatsApp "may modify, suspend, or terminate your access ... anytime for any reason." Governing law California; no India-specific section. Source: https://www.whatsapp.com/legal/terms-of-service
- WhatsApp FAQ: "Our products are not intended for bulk or automated messaging"; bans can come from "machine-learning classifiers", including off-platform signals. Source: https://faq.whatsapp.com/general/security-and-privacy/unauthorized-use-of-automated-or-bulk-messaging-on-whatsapp
- Community reports: bans on personal numbers after connecting OpenClaw are anecdotal; severity disputed ("low for light personal use" vs "permanent"). No official exemption exists. Sources: https://zenvanriel.com/ai-engineer-blog/openclaw-whatsapp-risks-engineers-guide/ , https://blink.new/blog/openclaw-whatsapp-setup-status-2026
- Stability: Baileys tracks an undocumented protocol; breaking changes need library upgrades (v7 migration guides exist). Multi-device linking limits (one bot session per link, re-QR after logout) apply (Inference from linked-device model).

### Verdict

| Scenario | Risk | Verdict |
| --- | --- | --- |
| Lead chats with his own bot, self-chat, low volume | Medium (ToS breach, ban possible) | Acceptable only as a private toy on a spare SIM, never in Sva's demo path |
| Bot messages invited testers or caregivers from personal number | High | No |
| Mass messaging, donor broadcasts | Very high | No |
| Any real health data | Policy and DPDP problem regardless of ban | No |

Concrete rule: if WhatsApp is demoed unofficially, use a disposable SIM number, never the lead's personal one, never in the judged flow, and never with health content. Inference: even then it is a ToS breach we would be showing to judges.

## 2. Official WhatsApp Business Platform / Cloud API (2026)

### Onboarding

Per Meta Get Started (https://developers.facebook.com/docs/whatsapp/cloud-api/get-started/):
1. Facebook/Meta account, developer registration, a business portfolio (create one in the flow).
2. Create an app with the WhatsApp use case; a test WhatsApp Business Account and test number are generated automatically.
3. Generate a temporary token (expires quickly), send a test message, set up a webhook.
4. For production-like use: system user plus permanent token with `whatsapp_business_messaging`, `whatsapp_business_management`, `business_management`.

Test number: free messages to up to 5 recipient numbers, each verified by OTP; sends to others fail with error 131030. Source (sandbox page, 5-recipient wording in search snippet): https://developers.facebook.com/documentation/business-messaging/whatsapp/calling/sandbox . Templates created on the test number do not carry over to a production number (provider docs, unverified). Hackathon demo with up to 5 recipients is feasible. Verification is not mentioned for test mode by Meta; provider blogs say it is not needed (secondary).

Production number rules (https://developers.facebook.com/documentation/business-messaging/whatsapp/business-phone-numbers/phone-numbers/):
- A number already on WhatsApp cannot be registered unless deleted first (so the lead's personal number is out, and a coexistence path is not documented there).
- New portfolios cap at 2 registered numbers, raised to 20 on verification or a 2,000 messaging limit.
- Display name must be approved.

Messaging limits (https://developers.facebook.com/documentation/business-messaging/whatsapp/messaging-limits.md): new portfolios start at 250 unique users per rolling 24 h outside the service window; scale to 2,000 by business verification, partner verification, or 2,000 delivered template messages to unique users in 30 days with good quality; tiers 250, 2k, 10k, 100k, unlimited.

Individual or sole proprietor in India: Inference/secondary only. Providers say verification needs a formal registration whose name matches the Business Manager account, most often Udyam (free, online), Shop and Establishment, or GST; a trading name alone is not enough. Sources: https://hyperleap.ai/whatsapp-business-api/apply , https://help.chakrahq.com/chat/faqs/can-i-register-for-the-whatsapp-business-api-without-a-gst-number . No official Meta statement found. A student team can stay in test mode without a company.

### Pricing (per-message since 2025-07-01)

Source: https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing.md
- Charged per delivered message by category and recipient country. User-to-business messages are free.
- Categories: marketing, utility, authentication (templates); service and Meta Business Agent (non-template, inside the 24 h customer service window).
- Service window: 24 h from the user's last message or call. Click-to-WhatsApp ad entry window: up to 7 days.
- Changes in 2026: 2026-01-01 India marketing rate up; 2026-10-01 service messages and utility-in-window became chargeable, with 1,000 free service messages per business phone number per month; government and non-profit organizations keep free service beyond the tier through 2027-12-31 (eligibility to check if Sva partners with an NGO). 2027-01-01: USD rates fall for India, INR unchanged.
- Volume tiers apply to utility and authentication only.
- India figures (secondary, before GST, add 18 percent GST and BSP markup of reportedly 10 to 30 percent): utility and authentication INR 0.115; service INR 0.115 after the free tier; marketing INR 0.8631. Sources: https://www.ibtimes.co.in/whatsapp-business-messages-become-paid-october-1-india-prices-rules-what-changes-906727 , https://myoperator.com/blog/whatsapp-business-api-pricing-india-2026 . Conflicting reports exist (utility INR 0.15 to 0.25); confirm against Meta's rate card CSV before budgeting.
- Rough cost (Inference): 1,000 caregiver digests per month as utility templates is about INR 115 plus GST, trivial. Cost is not the constraint.
- BSP free tiers: not verified; no source found. Cloud API direct use has no platform fee beyond message charges.

### Policy blocker for Sva

Meta WhatsApp Business Messaging Policy (https://whatsappbusiness.com/policy/, as fetched): "Don't use WhatsApp for telemedicine or to send or request any health related information", prohibited goods include "Medical and healthcare products", opt-in required per message category. Inference: reminders naming medicines, readings, symptoms or conditions are likely non-compliant; a generic "Ayu has an update, open Sva" nudge may be acceptable. Needs a read of the full current policy by someone qualified before production.

Encryption: Cloud API traffic is encrypted in transit and at rest, but Meta manages keys for the business; Meta's 2020 statement says vendor-operated Business API is not considered E2E; messages retained up to 30 days. Not E2E to the business. Sources: https://developers.facebook.com/documentation/business-messaging/whatsapp/data-privacy-and-security , https://about.fb.com/news/2020/10/privacy-matters-whatsapp-business-conversations/

## 3. Telegram Bot API

- Cost: free. No category pricing.
- Current Bot API: 10.5 (2026-11-22). 2026 additions include rich messages, ephemeral messages, guest mode, managed bots, `sendMessageDraft` for all bots, `date_time` entity, voice notes in rich messages. Nothing breaking for plain bots. Source: https://core.telegram.org/bots/api-changelog
- Files: `getFile` download max 20 MB; upload max 50 MB on the hosted server. A self-hosted Local Bot API server lifts download limit and allows 2,000 MB uploads; it serves HTTP only, so it needs a TLS proxy. Our voice notes are small; 20 MB is ample. Sources: https://core.telegram.org/bots/faq , https://core.telegram.org/bots/features
- Rate limits: about 1 message per second per chat, 20 per minute per group, about 30 per second for bulk notifications; paid broadcast above that needs 100,000 Stars and 100,000 MAU (irrelevant to us). 429 handling needed.
- Webhook vs long polling: webhook needs HTTPS (TLS 1.2+, IPv4 only, ports 443/80/88/8443, valid chain; self-signed allowed if public cert uploaded). Cannot use `getUpdates` while a webhook is set. Source: https://core.telegram.org/bots/webhooks . For one Azure VM, webhook behind Caddy or nginx on 443, or long polling in dev. Webhook secret header (`secret_token`) exists in the API but was not on the fetched page; verify in the Bot API reference before relying on it.
- Inline keyboards: callback, URL and other buttons; presses do not send chat messages; edit the keyboard with `editMessageReplyMarkup`. Good for "Confirm taken / Not yet / Call caregiver".
- Deep-link linking: `https://t.me/<bot>?start=<token>` delivers `/start <token>`; allowed `A-Z a-z 0-9 _ -`, max 64 chars; use base64url. Source: https://core.telegram.org/bots/features
- Voice notes: Ogg Opus. Flow: `getFile(file_id)` then download from the file URL, then decode. Our backend `backend/app/providers/whisper.py` already maps `audio/ogg` to PyAV decode to 16 kHz mono, and fixtures in `fixtures/audio/clips/*.ogg` are Opus (verified with ffprobe: opus, 48000 Hz). So Telegram voice notes can POST straight to the existing transcribe endpoint with `Content-Type: audio/ogg`; no extra ffmpeg step (Inference: confirm with one real Telegram clip, since bot voice notes are mono Opus at various bitrates). Voice length: enforce the existing 30 s command cap and reply "too long" otherwise.
- Quick-help flow (Inference): voice note, webhook, download, existing `/transcribe` and intent parser, reply with text plus `sendVoice` from eSpeak/Sarvam TTS (OGG Opus) with captions. Health records are on-device, so the bot can only answer from what the patient has shared to the server (summary) or give generic bounded replies.

## 4. Comparison for Sva use cases

| Use case | In-app / Web Push | Telegram | WhatsApp Cloud API | SMS (India) |
| --- | --- | --- | --- | --- |
| (a) Older user quick help by voice note | Best for privacy, needs app open; iOS Web Push needs home-screen PWA (Inference) | Good: voice notes native, free, easy | Natural for elders, but policy bars health info; templates and 24 h window friction | Not suitable (no voice) |
| (b) SOS to caregivers | Push if app installed (not guaranteed in background) | Good if caregiver linked and has Telegram; free, fast | Possible content-free alert via utility template; needs approval and business setup | Best fallback: works without data, needs DLT |
| (c) Daily caregiver digest | Good in app | Good, free, rich formatting | Utility template cost about INR 0.115; health content policy risk | Costly and 160-char limit; poor |
| (d) Blood donor requests | Needs account and app | Good for opt-in donor channel/bot; no mass-DM to non-opted users | Needs opt-in; marketing rate if promotional; policy risk | OK for urgent, DLT template required |

SMS in India: needs DLT registration under TRAI: Principal Entity (business), Header (sender ID, 6 chars) and approved Content Template; since 2025-05-06 operators append a message-type suffix to headers; a TRAI direction of 2025-11-18 requires variable fields in templates to be tagged, otherwise the message is rejected. Fees and per-SMS prices vary by operator/aggregator; none verified. Sources: https://trai.gov.in/sites/default/files/2025-11/Directions_18112025_0.PDF , https://plivo.com/docs/messaging/concepts/dlt-registration-process . DLT needs a registered entity, so SMS is a post-showcase item (Inference).

Web Push / FCM: free, but delivery is best effort; do not promise alarms or SOS reliability (matches AGENTS.md "PWA background alarms are not guaranteed"). iOS Web Push requires the PWA added to Home Screen (Inference from known platform behaviour; verify with the iOS agent).

## 5. Security and linking

- Account linking: web app generates a single-use random token (128-bit, base64url, under 64 chars, 10 min TTL, bound to the account and role) and shows a QR/button `t.me/<bot>?start=<token>`. Bot receives `/start <token>`, server verifies and stores `telegram_user_id` (the stable `from.id`, not username or phone) against the account. Token is consumed on use. Caregiver links require patient consent in-app first. Inference, standard pattern.
- Anti-spoofing: only act on messages whose `from.id` matches a linked ID; verify webhook origin via secret header plus unguessable path; ignore group chats unless explicitly linked; show linked channels and a revoke button in-app; confirm re-link with a code displayed in-app; rate-limit per user; never let message text drive privilege (matches AGENTS.md).
- SOS safety: a Telegram "SOS received" must be acked in-app; include a plain-text "call 112" line; do not claim monitoring.
- Data allowed per channel (Inference, pending legal review under DPDP): 
  - Telegram: cloud chats, server-client encrypted only, not E2E; bots cannot be used in secret chats (Telegram FAQ does not say; known behaviour, verify). Allow: reminders in generic wording, SOS with name and time, adherence "taken/missed" for the consenting patient's caregiver. Avoid: diagnoses, full prescriptions, free-text health transcripts. Source: https://telegram.org/faq
  - WhatsApp Cloud API: Meta holds keys, policy bars health info. Allow only content-free pings.
  - SMS: plaintext over carriers; generic text only, no health content.
  - In-app / Web Push: payloads should be generic; details fetched after open.
- Consent: separate opt-in per channel and per category (WhatsApp policy requires opt-in; DPDP consent is purpose-bound). Log in the audit table.
- Our server must not become a transcript store: voice notes are transcribed in memory and discarded, consistent with the stateless backend (`backend/AGENTS.md`). A bot-side message log needs retention limits.

## Recommendation

### Showcase
1. Telegram bot as the only live external channel: voice-note quick help, inline-keyboard confirmations, SOS and digest to linked caregivers, donor opt-in. Implementation tip: reuse the existing STT endpoint for `audio/ogg`.
2. In-app caregiver view plus Web Push as parallel channels.
3. WhatsApp: at most a labelled Cloud API test-number demo to at most 5 invited testers, content-free messages. Skip if time is tight.
4. Drop the personal-number OpenClaw/Baileys idea completely.

### Post-showcase
1. Keep Telegram and push primary.
2. Register DLT (needs a legal entity) for an SMS SOS fallback.
3. WhatsApp only after verification, policy review, and only content-free utility templates.

## Risks and unknowns

- Meta business policy wording on health info came from a single automated page fetch; read it directly.
- INR rates are from secondary sources; official CSV not read. Utility range conflicts across blogs.
- 5-recipient test cap is in Meta's sandbox page and search snippets, not on the Get Started page.
- Whether an individual can complete Meta business verification in India without Udyam/GST is unconfirmed by Meta.
- Telegram webhook `secret_token` and retry behaviour not verified on the pages fetched; Telegram bots and secret chats not confirmed by fetched text.
- Real Telegram voice-note decode through PyAV not tested here; fixtures are Opus so likely fine.
- DLT fees and per-SMS prices not verified.
- DPDP rules on health data over third-party messengers need legal review.

## Sources (all accessed 2026-12-10)

- https://docs.openclaw.ai/channels/whatsapp.md : OpenClaw uses Baileys, QR-only link, dedicated number recommended.
- https://github.com/WhiskeySockets/Baileys : unaffiliated disclaimer, ToS non-condonement, v7.x.
- https://www.whatsapp.com/legal/terms-of-service : bulk/auto messaging, reverse engineering, termination clauses.
- https://faq.whatsapp.com/general/security-and-privacy/unauthorized-use-of-automated-or-bulk-messaging-on-whatsapp : automated messaging not intended, ML bans.
- https://zenvanriel.com/ai-engineer-blog/openclaw-whatsapp-risks-engineers-guide/ and https://blink.new/blog/openclaw-whatsapp-setup-status-2026 and https://dev.to/thegdsks/openclaw-and-moltbook-3600month-whatsapp-bans-and-923-exposed-gateways-an-engineers-2jfn : third-party ban reports (anecdotal).
- https://developers.facebook.com/docs/whatsapp/cloud-api/get-started/ : onboarding steps.
- https://developers.facebook.com/documentation/business-messaging/whatsapp/calling/sandbox : 5-recipient test limit, error 131030.
- https://developers.facebook.com/documentation/business-messaging/whatsapp/business-phone-numbers/phone-numbers/ : number rules and caps.
- https://developers.facebook.com/documentation/business-messaging/whatsapp/messaging-limits.md : 250 start tier and scaling paths.
- https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing.md : per-message model, 2026 changes, free tier.
- https://www.ibtimes.co.in/whatsapp-business-messages-become-paid-october-1-india-prices-rules-what-changes-906727 and https://myoperator.com/blog/whatsapp-business-api-pricing-india-2026 : India INR rates (secondary).
- https://hyperleap.ai/whatsapp-business-api/apply and https://help.chakrahq.com/chat/faqs/can-i-register-for-the-whatsapp-business-api-without-a-gst-number : sole proprietor verification documents (secondary).
- https://whatsappbusiness.com/policy/ : business messaging policy, health information clause.
- https://developers.facebook.com/documentation/business-messaging/whatsapp/data-privacy-and-security and https://about.fb.com/news/2020/10/privacy-matters-whatsapp-business-conversations/ : Cloud API encryption, keys, retention.
- https://core.telegram.org/bots/api-changelog : Bot API 10.5 and 2026 changes.
- https://core.telegram.org/bots/faq : file and rate limits.
- https://core.telegram.org/bots/features : deep links, inline keyboards, local server limits.
- https://core.telegram.org/bots/webhooks : webhook requirements.
- https://telegram.org/faq : cloud vs secret chat encryption.
- https://trai.gov.in/sites/default/files/2025-11/Directions_18112025_0.PDF and https://plivo.com/docs/messaging/concepts/dlt-registration-process : DLT entity/header/template and 2025 template tagging.
- Local: /Users/srimoneyshankar/Projects/Sva/backend/app/providers/whisper.py and fixtures/audio/clips/en-consult-01.ogg (ffprobe: opus 48000 Hz) : existing Ogg Opus decode.

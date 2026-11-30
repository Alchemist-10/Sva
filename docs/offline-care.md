# Verify daily care when the internet or the speech host is gone (#30)

Two different failures, two different results (SPEC ADR-005, T10):

| What is lost | What still works | Status text |
| --- | --- | --- |
| Outbound internet only (browser still reaches the Sva host) | Everything, including local speech recognition and spoken replies | `Voice processing is ready on the local host.` If the browser reports no network: `local voice does not need it.` |
| Local speech API (web server up, `api` stopped) | Saved records, editing, Today's doses and reminders, typed Ask Ayu (on-device rules) | `The local speech service is not responding.` |
| The Sva host itself (browser offline or web server down) | Cached Today shell (#29) and records already in IndexedDB | `The Sva host could not be reached.` or `This device is offline` |

The browser decides from one model, `lib/status/capability.ts`: the real `/api/health` result first, `navigator.onLine` only to word the host case. It rechecks on `online`/`offline`, when the tab returns to the foreground, and on a foreground timer (30 s while ready; 5, 10, 20, then 30 s while not). Hidden tabs are not polled. Every voice entry point (Start a consultation, Record consultation, Talk to Ayu's Speak and spoken replies, Suggest from transcript) reads this model, so they disable and re-enable together without a reload. The service worker still caches only the public shell; `/api/*`, audio and transcripts are never cached.

## A. Outbound internet blocked, local speech works

Do not use `docker run --network none` for this: the web container then cannot reach the API either, which tests a different failure.

**Option 1 (browser, needs no root).** Start the stack once while online so images and models exist (`docker compose up --build -d`), open `http://127.0.0.1:3000/` and wait for `Voice processing is ready`. Then disconnect the host from the internet (turn off Wi-Fi or unplug the cable). Loopback and the Docker bridge keep working.

1. Confirm the Voice service rows still say Ready. If the browser now reports no network, the status adds that local voice does not need it.
2. Talk to Ayu and type `What is due today?`: the answer is spoken (eSpeak NG on the host). Press Speak and ask by voice: it is transcribed on the host.
3. Record a short consultation and stop: a `local` transcript opens.
4. Reconnect afterwards.

**Option 2 (containers only, needs no root).** An internal Docker network has no route out but lets the two containers talk. Published ports do not work on it, so the check runs inside the web container.

```sh
docker network create --internal sva-noegress
docker run -d --rm --name sva-api-noegress --network sva-noegress --network-alias api sva-api
docker run -d --rm --name sva-web-noegress --network sva-noegress -e API_INTERNAL_URL=http://api:8000 sva-web
docker exec sva-web-noegress node -e 'fetch("https://example.com").then(()=>console.log("egress OPEN"),e=>console.log("egress blocked",e.cause?.code))'
docker exec sva-web-noegress node -e 'fetch("http://127.0.0.1:3000/api/health").then(async r=>console.log(r.status,await r.text()))'
# then POST /api/speak and a multipart /api/transcribe from the same container
docker stop sva-web-noegress sva-api-noegress && docker network rm sva-noegress
```

Use the image names your build produced (`docker images`). Expect egress blocked, health 200 ready, speak 200 `audio/wav`, transcribe 200 with `"source":"local"`.

## B. Local speech API stopped

With the stack running and at least one verified medication saved:

1. `docker compose stop api`.
2. Within about 30 s (or at once after switching back to the tab) the status says `The local speech service is not responding.` and that saved records, today's doses and typed questions still work. Start a consultation, Record, Speak and Suggest from transcript are disabled with that reason; Check again rechecks at once.
3. Open a saved transcript and the Care Receipt: records still read and edit, manual evidence selection works.
4. Talk to Ayu, type `What is due today?`: Ayu answers from this device and says the local host could not be reached. Spoken replies are not offered.
5. Today's doses keep changing state on their own 30 s foreground clock (due, then `Not reported` two hours later); report and snooze still save.
6. `docker compose start api`. Without reloading, the status says `Voice is back.` within about 5 to 30 s, and the voice actions re-enable.

Stopping `web` instead (or setting the browser to Offline in DevTools) shows the host-unreachable text over the cached shell from #29.

### Observed on 30 Nov 2026 (Linux, Docker)

- Internal network check (Option 2) with the branch's web image and `sva-api:issue11-smoke`: outbound connections failed in both containers (`EAI_AGAIN`, `OSError`), while `/api/health` was 200 ready, `/api/speak` returned 96 KB of `audio/wav`, `/api/transcribe` transcribed that clip locally and `/api/intent` answered `QUERY_TODAY`. Stopping the API made `/api/health` return `PROVIDER_UNAVAILABLE` 503.
- Host run (`next start` on 127.0.0.1:3794, API on 127.0.0.1:8803): ready, then `docker stop` gave `PROVIDER_UNAVAILABLE` on `/api/health` and `/api/intent` while `/` still served, which the model maps to `api_unreachable`; after a restart it mapped back to ready with `Voice is back.`
- Not yet run: Option 1 with a real browser and microphone on a disconnected host, and steps B2 to B6 clicked through in a browser.

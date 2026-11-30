# Verify the offline Today shell (#29)

Open the production app in a new browser profile. Service workers require localhost or HTTPS. Registration runs in production builds. Use the same origin on every visit because Cache Storage is origin-scoped. [Service worker lifecycle](https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API/Using_Service_Workers)

```sh
docker compose up --build -d
```

1. Open `http://127.0.0.1:3000/`. In Chrome DevTools under **Application → Service workers**, wait until `/sw.js` is active and controls the page. Leave DevTools' **Bypass for network** option off.
2. Inspect **Application → Cache Storage**. The `sva-public-shell-v1-…` cache contains `/` and the Next.js static dependencies listed in that public document. Its suffix is the document's content hash. For a cleanup check, seed an obsolete `sva-public-shell-v0-test` cache before the first visit and confirm activation removes it while leaving unrelated caches intact.
3. Exercise the voice service controls and inspect Cache Storage again. `/api/` responses and routes for audio, transcripts and profiles must never enter the shell cache. The worker precaches only the canonical `/` fetched without credentials and the allowlisted scripts, styles and font files it references.
4. Set the browser network to **Offline** and reload at the same URL. Today and its styled controls should still load. The page shows an offline notice and the health request fails. Switch the network back to **Online** to restore access to the host.

### Observed on 30 Nov 2026

- Windows host, Docker Engine 29.7.2, Linux amd64 Compose, Chrome 137.0.7151.56 in an isolated browser profile. Both production containers became healthy.
- After the first visit, Chrome reported a controlling service worker. A seeded obsolete shell cache disappeared and an unrelated sentinel cache remained. The shell cache contained nine entries: `/`, seven JavaScript files and one stylesheet. It contained no other paths after requests to `/api/health`, `/api/capabilities`, a transcription POST, and fictional audio and profile paths.
- Chrome reported an offline connection and loaded Today again through the active worker. The page displayed the offline notice and the health request failed. The JavaScript ran on the offline reload.

This check covers the public Today shell and its cache boundary. Profile persistence and offline care actions are tracked separately; see [offline-care.md](offline-care.md) for internet loss versus a stopped speech API (#30). The offline copy requires a completed online install and remains subject to browser storage eviction.

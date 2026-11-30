# Public web assets

Files in this directory are public. Keep records, transcripts, audio, credentials and API responses outside it.

`sw.js` serves the offline Today shell from a complete cache. Keep `/` publicly renderable without credentials. The worker accepts only that exact document and its same-origin Next.js static scripts, styles and fonts. Future app routes or data stores require explicit review before any cache policy change.

Run `npm test -- tests/offline-shell.test.ts` from `apps/web`. Verify install, offline reload and Cache Storage in a production build on localhost or HTTPS. See [the offline shell test procedure](../../../docs/offline-shell.md).

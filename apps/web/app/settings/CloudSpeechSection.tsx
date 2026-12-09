"use client";

import { useEffect, useState } from "react";
import { cloudAvailable, readCloudPlayback, readCloudSpeech, readSarvamKey, SARVAM_KEY_MAX, writeCloudPlayback, writeCloudSpeech, writeSarvamKey } from "@/lib/voice/cloudSpeech";

// Shown only when the server reports external providers are allowed. Turning the switch on is the
// separate external-processing consent; the recorder and speech read this preference per request.
export function CloudSpeechSection() {
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [on, setOn] = useState(() => readCloudSpeech());
  const [playback, setPlayback] = useState(() => readCloudPlayback());
  const [key, setKey] = useState(() => readSarvamKey());
  const [keyError, setKeyError] = useState("");

  useEffect(() => {
    const ctl = new AbortController();
    void cloudAvailable(fetch, ctl.signal).then((ok) => {
      if (!ctl.signal.aborted) setAllowed(ok);
    });
    return () => ctl.abort();
  }, []);

  if (allowed === null) return null;

  const saveKey = (next: string) => {
    if (!writeSarvamKey(next)) {
      setKeyError(`Use up to ${SARVAM_KEY_MAX} plain ASCII characters, without line breaks.`);
      return;
    }
    setKey(next);
    setKeyError("");
  };

  return (
    <div className="card glass">
      <h2 className="section-title">Cloud speech (Sarvam)</h2>
      {allowed ? (
        <>
          <label className="switch-row">
            <span>
              <span className="row-title">Use Sarvam for transcription</span>
              <span className="row-meta">
                Sends your recorded audio to Sarvam AI (India) for transcription. Better Malayalam and Hindi recognition. Off by default and turns off again when you reload. Text is not stored by
                Sva&apos;s server.
              </span>
            </span>
            <input
              type="checkbox"
              role="switch"
              className="switch"
              checked={on}
              onChange={(e) => {
                writeCloudSpeech(e.target.checked);
                setOn(e.target.checked);
              }}
            />
          </label>
          <label className="switch-row">
            <span>
              <span className="row-title">Natural playback with Sarvam</span>
              <span className="row-meta">Sends the text you play to Sarvam to generate speech. Requires internet and a Sarvam key. Resets when you reload.</span>
            </span>
            <input type="checkbox" role="switch" className="switch" checked={playback} onChange={(event) => {
              writeCloudPlayback(event.target.checked);
              setPlayback(event.target.checked);
            }} />
          </label>
          <div className="field">
            <label className="field-label" htmlFor="sarvam-key">
              Your Sarvam API key (optional)
            </label>
            <span className="inline">
              <input
                id="sarvam-key"
                className="input"
                type="password"
                autoComplete="off"
                spellCheck={false}
                value={key}
                aria-invalid={keyError ? true : undefined}
                aria-describedby="sarvam-key-note"
                onChange={(e) => saveKey(e.target.value)}
              />
              <button type="button" className="button" onClick={() => saveKey("")} disabled={key === ""}>
                Clear
              </button>
            </span>
            <p id="sarvam-key-note" className="row-meta">
              Kept only in this tab&apos;s memory; sent with each cloud request to Sva&apos;s server, which passes it to Sarvam and never stores it. Without it, the server&apos;s key is used if it has
              one.
            </p>
            {keyError && (
              <p className="hint" role="alert">
                {keyError}
              </p>
            )}
          </div>
        </>
      ) : (
        <p className="row-meta">Cloud speech is not configured on this server.</p>
      )}
    </div>
  );
}

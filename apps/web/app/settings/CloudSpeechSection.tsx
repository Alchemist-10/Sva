"use client";

import { useEffect, useState } from "react";
import { cloudAvailable, readCloudSpeech, writeCloudSpeech } from "@/lib/voice/cloudSpeech";

// Shown only when the server reports a Sarvam key. Turning the switch on is the
// separate external-processing consent; the recorder reads this preference per upload.
export function CloudSpeechSection() {
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [on, setOn] = useState(() => readCloudSpeech());

  useEffect(() => {
    const ctl = new AbortController();
    void cloudAvailable(fetch, ctl.signal).then((ok) => {
      if (!ctl.signal.aborted) setAllowed(ok);
    });
    return () => ctl.abort();
  }, []);

  if (allowed === null) return null;

  return (
    <div className="card glass">
      <h2 className="section-title">Cloud speech (Sarvam)</h2>
      {allowed ? (
        <label className="switch-row">
          <span>
            <span className="row-title">Use Sarvam cloud speech</span>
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
      ) : (
        <p className="row-meta">Cloud speech is not configured on this server.</p>
      )}
    </div>
  );
}

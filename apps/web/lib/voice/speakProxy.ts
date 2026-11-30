// Server-only: forwards a validated SpeakRequest to the private API and
// returns WAV bytes. Only audio/wav or a contract ErrorEnvelope passes
// through; anything else becomes a generic error.
import { ErrorEnvelope, type SpeakRequest } from "@sva/contracts";
import type { z } from "zod";
import { apiBase, type ErrorCode, errorResponse } from "@/lib/proxy";

const TIMEOUT_MS = 20_000;
const MAX_WAV_BYTES = 8 * 1024 * 1024;
const MAX_ERROR_BYTES = 16 * 1024;
const NO_STORE = { "Cache-Control": "no-store" };

export const speakError = (code: ErrorCode, message: string, status: number, retryable = false) =>
  errorResponse(code, message, status, retryable);

const unexpected = () => speakError("INTERNAL_ERROR", "Speech failed. The text is still shown.", 502, true);

async function readCapped(r: Response, max: number): Promise<Uint8Array<ArrayBuffer> | null> {
  if (Number(r.headers.get("content-length") ?? "0") > max) return null;
  if (!r.body) return new Uint8Array();
  const reader = r.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.byteLength;
  }
  return out;
}

const isWav = (b: Uint8Array) =>
  b.byteLength > 44 &&
  String.fromCharCode(...b.subarray(0, 4)) === "RIFF" &&
  String.fromCharCode(...b.subarray(8, 12)) === "WAVE";

// `extra` carries cloud consent and the user's key; the caller has already validated them.
export async function forwardSpeak(req: z.infer<typeof SpeakRequest>, clientSignal?: AbortSignal, extra: Record<string, string> = {}): Promise<Response> {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  let r: Response;
  try {
    r = await fetch(apiBase() + "/v1/speak", {
      method: "POST",
      headers: { "content-type": "application/json", ...extra },
      body: JSON.stringify(req),
      cache: "no-store",
      redirect: "error",
      signal: clientSignal ? AbortSignal.any([timeout, clientSignal]) : timeout,
    });
  } catch (e) {
    if (e instanceof DOMException && e.name === "TimeoutError")
      return speakError("PROVIDER_TIMEOUT", "Speech took too long. The text is still shown.", 504, true);
    return speakError("PROVIDER_UNAVAILABLE", "Local speech is unavailable. The text is still shown.", 503, true);
  }
  const type = (r.headers.get("content-type") ?? "").split(";")[0].trim();
  if (r.ok && type === "audio/wav") {
    const wav = await readCapped(r, MAX_WAV_BYTES).catch(() => null);
    if (!wav || !isWav(wav)) return unexpected();
    // Tells the player whether Sarvam or the local voice spoke; anything else is dropped.
    const voice = r.headers.get("x-sva-voice");
    const label: Record<string, string> = voice === "sarvam" || voice === "espeak" ? { "X-Sva-Voice": voice } : {};
    return new Response(wav, { status: 200, headers: { ...NO_STORE, ...label, "Content-Type": "audio/wav" } });
  }
  const raw = await readCapped(r, MAX_ERROR_BYTES).catch(() => null);
  if (raw && r.status >= 400) {
    try {
      const env = ErrorEnvelope.safeParse(JSON.parse(new TextDecoder().decode(raw)));
      if (env.success) return Response.json(env.data, { status: r.status, headers: NO_STORE });
    } catch {
      // fall through
    }
  }
  return unexpected();
}

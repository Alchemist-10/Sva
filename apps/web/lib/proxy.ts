// Server-only bridge from same-origin /api routes to the private API service.
// The browser never learns API_INTERNAL_URL. Upstream paths are fixed by each
// route (no user-controlled URL), responses are size-capped and validated
// against the shared contracts, and every failure becomes a stable
// ErrorEnvelope without upstream detail.
import { ErrorEnvelope } from "@sva/contracts";
import type { z } from "zod";

export type ErrorCode = z.infer<typeof ErrorEnvelope>["error"]["code"];

const DEFAULT_URL = "http://127.0.0.1:8000";
const TIMEOUT_MS = 5000;
const MAX_RESPONSE_BYTES = 256 * 1024;
const NO_STORE = { "Cache-Control": "no-store" };

export function apiBase(): string {
  const raw = process.env.API_INTERNAL_URL ?? DEFAULT_URL;
  const u = new URL(raw);
  if (u.protocol !== "http:" && u.protocol !== "https:") throw new Error("API_INTERNAL_URL must be http(s)");
  return u.origin;
}

export function errorResponse(code: ErrorCode, message: string, status: number, retryable: boolean): Response {
  const body = { error: { code, message, retryable }, requestId: crypto.randomUUID() };
  return Response.json(ErrorEnvelope.parse(body), { status, headers: NO_STORE });
}

const unavailable = () => errorResponse("PROVIDER_UNAVAILABLE", "Voice processing is unavailable.", 503, true);

async function readBytes(r: Response, max: number): Promise<Uint8Array<ArrayBuffer> | null> {
  const declared = Number(r.headers.get("content-length") ?? "0");
  if (declared > max) return null;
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

type Upstream = { path: `/${string}`; init?: RequestInit; okStatuses?: number[]; timeoutMs?: number };

export async function proxyJson<T extends z.ZodType>(schema: T, up: Upstream): Promise<Response> {
  let r: Response;
  try {
    const timeout = AbortSignal.timeout(up.timeoutMs ?? TIMEOUT_MS);
    const signal = up.init?.signal ? AbortSignal.any([timeout, up.init.signal]) : timeout;
    r = await fetch(apiBase() + up.path, {
      ...up.init,
      cache: "no-store",
      redirect: "error",
      signal,
    });
  } catch (e) {
    if (e instanceof DOMException && e.name === "TimeoutError")
      return errorResponse("PROVIDER_TIMEOUT", "Voice processing took too long.", 504, true);
    return unavailable();
  }
  const bytes = await readBytes(r, MAX_RESPONSE_BYTES).catch(() => null);
  if (bytes === null) return errorResponse("INTERNAL_ERROR", "The voice service sent an unexpected reply.", 502, true);
  let json: unknown;
  try {
    json = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return errorResponse("INTERNAL_ERROR", "The voice service sent an unexpected reply.", 502, true);
  }
  if ((up.okStatuses ?? [200]).includes(r.status)) {
    const ok = schema.safeParse(json);
    if (ok.success) return Response.json(ok.data, { status: r.status, headers: NO_STORE });
  }
  const env = ErrorEnvelope.safeParse(json);
  if (env.success && r.status >= 400) return Response.json(env.data, { status: r.status, headers: NO_STORE });
  return errorResponse("INTERNAL_ERROR", "The voice service sent an unexpected reply.", 502, true);
}

// Request-side guard for later POST routes (#8, #9): same-origin only, capped body.
export async function readBoundedBody(req: Request, max: number): Promise<Uint8Array<ArrayBuffer> | Response> {
  const origin = req.headers.get("origin");
  if (origin !== null) {
    const url = new URL(req.url);
    // Next can use its bind address in request.url when running standalone.
    const host = req.headers.get("host") ?? url.host;
    if (origin !== `${url.protocol}//${host}`)
      return errorResponse("INVALID_INPUT", "Cross-origin requests are not accepted.", 403, false);
  }
  const declared = Number(req.headers.get("content-length") ?? "0");
  if (declared > max) return errorResponse("AUDIO_TOO_LONG", "Record a shorter clip.", 413, false);
  const bytes = await readBytes(new Response(req.body), max);
  if (bytes === null) return errorResponse("AUDIO_TOO_LONG", "Record a shorter clip.", 413, false);
  return bytes;
}

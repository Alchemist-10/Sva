import { ErrorCode } from "@sva/contracts";
import type { Context } from "hono";
import { z } from "zod";

// Speech codes come from the shared contract; server codes are SPEC 5.5.
export const AppErrorCode = z.enum([
  ...ErrorCode.options,
  "UNAUTHENTICATED", "FORBIDDEN", "NOT_FOUND", "CONFLICT", "RATE_LIMITED", "INVITE_EXPIRED",
  "INVITE_USED", "LINK_REVOKED", "CHANNEL_NOT_LINKED", "REQUEST_EXPIRED",
]);
export type AppErrorCode = z.infer<typeof AppErrorCode>;

export const APP_ERROR_STATUS: Record<AppErrorCode, number> = {
  INVALID_INPUT: 400,
  CONSENT_REQUIRED: 403,
  UNSUPPORTED_MEDIA: 415,
  AUDIO_TOO_LONG: 413,
  NO_SPEECH: 422,
  MODEL_UNAVAILABLE: 503,
  PROVIDER_TIMEOUT: 504,
  PROVIDER_UNAVAILABLE: 503,
  UNSUPPORTED_LOCALE: 422,
  EXTRACTION_UNCERTAIN: 422,
  BUSY: 503,
  INTERNAL_ERROR: 500,
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  RATE_LIMITED: 429,
  INVITE_EXPIRED: 410,
  INVITE_USED: 409,
  LINK_REVOKED: 410,
  CHANNEL_NOT_LINKED: 409,
  REQUEST_EXPIRED: 410,
};

export class AppError extends Error {
  readonly code: AppErrorCode;
  readonly status: number;
  readonly retryable: boolean;
  readonly headers: Record<string, string>;

  constructor(
    code: AppErrorCode,
    message: string,
    opts: { status?: number; retryable?: boolean; cause?: unknown; headers?: Record<string, string> } = {},
  ) {
    super(message, { cause: opts.cause });
    this.name = "AppError";
    this.code = code;
    this.status = opts.status ?? APP_ERROR_STATUS[code];
    this.retryable = opts.retryable ?? false;
    this.headers = opts.headers ?? {};
  }
}

export interface ErrorEnvelopeBody {
  error: { code: AppErrorCode; message: string; retryable: boolean };
  requestId: string;
}

const MAX_MESSAGE = 200;
const FALLBACK = "Something went wrong.";

function singleLine(message: string): string {
  const s = message.replace(/[\r\n]+/g, " ").replace(/\s+/g, " ").trim();
  const cps = Array.from(s || FALLBACK);
  return cps.slice(0, MAX_MESSAGE).join("");
}

export function errorEnvelope(code: AppErrorCode, message: string, requestId: string, retryable = false): ErrorEnvelopeBody {
  return { error: { code, message: singleLine(message), retryable }, requestId };
}

export function errorResponse(c: Context, err: unknown, requestId: string): Response {
  // Unknown errors never expose their message; it may carry SQL or user input.
  const e = err instanceof AppError ? err : new AppError("INTERNAL_ERROR", "Something went wrong. Please try again.", { retryable: true });
  const res = c.json(errorEnvelope(e.code, e.message, requestId, e.retryable), e.status as 400);
  res.headers.set("Cache-Control", "no-store");
  for (const [k, v] of Object.entries(e.headers)) res.headers.set(k, v);
  return res;
}

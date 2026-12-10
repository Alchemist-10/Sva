import { z } from "zod";
import { AnyUuid } from "./common";

// The first twelve equal ErrorCode in ../index.ts (asserted by test); the rest are SPEC 5.5.
export const SERVER_ERROR_CODES = [
  "INVALID_INPUT", "CONSENT_REQUIRED", "UNSUPPORTED_MEDIA", "AUDIO_TOO_LONG",
  "NO_SPEECH", "MODEL_UNAVAILABLE", "PROVIDER_TIMEOUT", "PROVIDER_UNAVAILABLE",
  "UNSUPPORTED_LOCALE", "EXTRACTION_UNCERTAIN", "BUSY", "INTERNAL_ERROR",
  "UNAUTHENTICATED", "FORBIDDEN", "NOT_FOUND", "CONFLICT", "RATE_LIMITED",
  "INVITE_EXPIRED", "INVITE_USED", "LINK_REVOKED", "CHANNEL_NOT_LINKED", "REQUEST_EXPIRED",
] as const;

export const ServerErrorCode = z.enum(SERVER_ERROR_CODES);
export type ServerErrorCode = z.infer<typeof ServerErrorCode>;

const SINGLE_LINE_MAX = 200;

export const ServerErrorEnvelope = z.strictObject({
  error: z
    .strictObject({
      code: ServerErrorCode,
      message: z.string().refine((s) => {
        const n = Array.from(s).length;
        return n >= 1 && n <= SINGLE_LINE_MAX && !/[\r\n]/.test(s);
      }, "message must be a single line of 1..200 code points"),
      retryable: z.boolean(),
    }),
  requestId: AnyUuid,
});
export type ServerErrorEnvelope = z.infer<typeof ServerErrorEnvelope>;

import type { MessageKey } from "@/lib/i18n/messages";
import type { AccountErrorCode } from "@/lib/account/client";

// The code lives in the URL fragment: browsers never send a fragment to the server, so it stays
// out of the shared link's server request and Referer. Accepting the invite sends it once in the
// API path, so it can appear in edge access logs. Do not move it into a query string.
const JOIN_HASH_RE = /^#code=([0-9]{6})$/;
const SHORT_CODE_RE = /^[0-9]{6}$/;

export const isShortCode = (code: string): boolean => SHORT_CODE_RE.test(code);

export function inviteLink(origin: string, code: string): string {
  return `${origin.replace(/\/+$/, "")}/join#code=${code}`;
}

// Returns the six digits from a `#code=123456` hash, or null for anything else, including a hash
// with trailing text.
export function parseJoinHash(hash: string): string | null {
  const m = JOIN_HASH_RE.exec(hash);
  return m ? m[1] : null;
}

// Digits separated by spaces, so a screen reader reads them one by one.
export function spokenCode(code: string): string {
  return code.split("").join(" ");
}

// One plain sentence per failure. Raw server messages are English and are never shown.
export function circleErrorKey(code: AccountErrorCode): MessageKey {
  if (code === "NETWORK") return "circle.error.network";
  if (code === "UNAUTHENTICATED") return "circle.error.unauthenticated";
  if (code === "FORBIDDEN") return "circle.error.forbidden";
  if (code === "NOT_FOUND") return "circle.error.notFound";
  if (code === "RATE_LIMITED") return "circle.error.rateLimited";
  if (code === "INVITE_EXPIRED") return "circle.error.expired";
  if (code === "INVITE_USED") return "circle.error.used";
  if (code === "LINK_REVOKED") return "circle.error.revoked";
  return "circle.error.generic";
}

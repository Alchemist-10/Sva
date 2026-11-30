// Cloud speech headers a browser may send to the same-origin proxies. Validated here and forwarded
// to the private API only; values are never logged or echoed in errors.
const KEY_PATTERN = /^[\x20-\x7e]{1,200}$/;

export function cloudUpstreamHeaders(req: Request): { ok: true; headers: Record<string, string> } | { ok: false } {
  const headers: Record<string, string> = {};
  const key = req.headers.get("x-sarvam-key");
  if (key !== null) {
    if (!KEY_PATTERN.test(key)) return { ok: false };
    headers["X-Sarvam-Key"] = key;
  }
  // Consent is exactly "true"; anything else is simply not consent.
  if (req.headers.get("x-sva-external-consent") === "true") headers["X-Sva-External-Consent"] = "true";
  return { ok: true, headers };
}

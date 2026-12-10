// Turns an unknown failure into copy a patient can read. Stack traces, error class prefixes
// (TypeError: ...), HTTP status numbers and validation dumps describe the code, not the problem,
// so any of them means the caller's fallback is shown instead of the raw text.
const ERROR_PREFIX = /^(?:\w*Error|DOMException|AbortError)\b/;
const STACK = /\n|\bat\s+\S+\s*\(|\.(?:ts|tsx|js|mjs):\d+/;
const STATUS = /\b[1-5]\d\d\b/;
const DUMP = /ZodError|[{[]|"(?:code|path|expected)"/;
const MAX_LENGTH = 160;

export function toPlainError(error: unknown, fallback: string): string {
  const raw = (error instanceof Error ? error.message : typeof error === "string" ? error : "").trim();
  if (!raw || ERROR_PREFIX.test(raw) || STACK.test(raw) || STATUS.test(raw) || DUMP.test(raw)) return fallback;
  return raw.length > MAX_LENGTH ? fallback : raw;
}

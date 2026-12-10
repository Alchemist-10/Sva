// Raw error text describes the code (stack traces, error class names, HTTP statuses, validation
// dumps, even short messages like "Failed to fetch"), not the problem a patient has. So the
// caller's localized fallback is always shown and the raw text is never rendered.
export function toPlainError(_error: unknown, fallback: string): string {
  return fallback;
}

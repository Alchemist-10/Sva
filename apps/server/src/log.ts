import { createHmac } from "node:crypto";

export type LogLevel = "debug" | "info" | "warn" | "error";
const RANK: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40 };

// Keys whose values may hold credentials, contact details or health content.
const SENSITIVE = /authorization|cookie|token|secret|password|email|phone|body|text|transcript|payload|notes|medicine/i;
const REDACTED = "[redacted]";

export interface LogFields {
  requestId?: string;
  route?: string;
  status?: number;
  durationMs?: number;
  meta?: Record<string, unknown>;
}

export type Sink = (line: string) => void;

export interface Logger {
  debug(msg: string, f?: LogFields): void;
  info(msg: string, f?: LogFields): void;
  warn(msg: string, f?: LogFields): void;
  error(msg: string, f?: LogFields): void;
}

function sanitize(v: unknown, depth = 0): unknown {
  if (depth > 6) return REDACTED;
  if (Array.isArray(v)) return v.map((x) => sanitize(x, depth + 1));
  if (v && typeof v === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) out[k] = SENSITIVE.test(k) ? REDACTED : sanitize(x, depth + 1);
    return out;
  }
  if (typeof v === "string") return v.replace(/[\r\n]+/g, " ");
  return v;
}

export function createLogger(sink: Sink = (l) => process.stdout.write(`${l}\n`), level: LogLevel = "info"): Logger {
  const write = (lv: LogLevel, msg: string, f: LogFields = {}) => {
    if (RANK[lv] < RANK[level]) return;
    const rec = {
      ts: new Date().toISOString(),
      level: lv,
      msg: msg.replace(/[\r\n]+/g, " "),
      requestId: f.requestId,
      route: f.route,
      status: f.status,
      durationMs: f.durationMs,
      meta: f.meta ? sanitize(f.meta) : undefined,
    };
    sink(JSON.stringify(rec));
  };
  return {
    debug: (m, f) => write("debug", m, f),
    info: (m, f) => write("info", m, f),
    warn: (m, f) => write("warn", m, f),
    error: (m, f) => write("error", m, f),
  };
}

const envLevel = process.env.LOG_LEVEL;
export const logger: Logger = createLogger(undefined, envLevel && envLevel in RANK ? (envLevel as LogLevel) : "info");

export function ipHash(ip: string, secret: string): Buffer {
  return createHmac("sha256", secret).update(ip).digest();
}

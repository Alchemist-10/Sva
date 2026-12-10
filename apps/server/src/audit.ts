import { auditLog } from "@sva/db";
import type { DbTx } from "./dbtx";

export type AuditOutcome = "ok" | "denied" | "error";
type MetaValue = string | number | boolean | null;

export interface AuditEntry {
  actorUserId: string | null;
  actorRole: "user" | "admin" | null;
  action: string;
  outcome: AuditOutcome;
  subjectId?: string | null;
  resourceType?: string | null;
  resourceId?: string | null;
  requestId?: string | null;
  ipHash?: Buffer | null;
  meta?: Record<string, MetaValue | readonly MetaValue[]>;
}

const ACTION = /^[a-z_]+(\.[a-z_]+)+$/;
const META_KEY = /^[a-z][A-Za-z0-9_]{0,39}$/;
// Ids, enums and counts only: no spaces, no '@', at most 100 characters.
const META_STRING = /^[A-Za-z0-9_.:+-]{1,100}$/;
const SENSITIVE_KEY = /email|phone|name|text|body|note|transcript|medicine|address|token|secret|password|payload|reading|dose/i;

export class AuditMetaError extends Error {}

function checkValue(key: string, v: MetaValue): void {
  if (v === null || typeof v === "boolean") return;
  if (typeof v === "number") {
    if (!Number.isFinite(v)) throw new AuditMetaError(`audit meta ${key} is not finite`);
    return;
  }
  if (!META_STRING.test(v)) throw new AuditMetaError(`audit meta ${key} is not an id or enum`);
}

export function checkAuditMeta(meta: NonNullable<AuditEntry["meta"]>): void {
  const keys = Object.keys(meta);
  if (keys.length > 20) throw new AuditMetaError("audit meta has too many keys");
  for (const k of keys) {
    if (!META_KEY.test(k) || SENSITIVE_KEY.test(k)) throw new AuditMetaError(`audit meta key ${k} is not allowed`);
    const v = meta[k];
    if (Array.isArray(v)) {
      if (v.length > 20) throw new AuditMetaError(`audit meta ${k} is too long`);
      for (const x of v) checkValue(k, x);
    } else checkValue(k, v as MetaValue);
  }
}

// Writes in the caller's transaction so the audit row commits or rolls back with the change.
export async function audit(tx: DbTx, e: AuditEntry): Promise<void> {
  if (!ACTION.test(e.action) || e.action.length > 64) throw new AuditMetaError("audit action is not a dotted enum");
  const meta = e.meta ?? {};
  checkAuditMeta(meta);
  await tx.insert(auditLog).values({
    actorUserId: e.actorUserId,
    actorRole: e.actorRole,
    action: e.action,
    outcome: e.outcome,
    subjectId: e.subjectId ?? null,
    resourceType: e.resourceType ?? null,
    resourceId: e.resourceId ?? null,
    requestId: e.requestId ?? null,
    ipHash: e.ipHash ?? null,
    meta,
  });
}

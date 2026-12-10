import "@/lib/zodConfig";
import {
  CareLink as CareLinkSchema,
  CreateInviteResponse,
  ListLinksResponse,
  SubjectResponse,
  type CareScope,
} from "@sva/contracts";
import { z } from "zod";
import { isShortCode } from "@/lib/circle/invite";
import { type AccountErrorCode, type AccountResult, accountFetch } from "./client";

export type CareLink = z.infer<typeof CareLinkSchema>;
export type CircleResult<T> =
  | { ok: true; value: T }
  | { ok: false; code: AccountErrorCode; retryable: boolean };

// accountFetch already validated the body against the contract schema; this only changes the shape
// the screens use. A failure keeps its code so each screen can show that code's own message.
function toResult<T>(r: AccountResult<T>): CircleResult<T> {
  return r.ok ? { ok: true, value: r.data } : { ok: false, code: r.code, retryable: r.retryable };
}

// The profile id is the subject id. Only the display name is sent: never relation, locale or health data.
export function registerSubject(
  profile: { id: string; displayName: string },
  signal?: AbortSignal,
): Promise<CircleResult<z.infer<typeof SubjectResponse>>> {
  return accountFetch(`/api/v1/subjects/${encodeURIComponent(profile.id)}`, SubjectResponse, {
    method: "PUT",
    body: { displayName: profile.displayName, synthetic: true },
    signal,
  }).then(toResult);
}

// The code and token come back once; callers keep them in component state only, never in storage.
export function createInvite(
  subjectId: string,
  scopes: CareScope[],
  signal?: AbortSignal,
): Promise<CircleResult<z.infer<typeof CreateInviteResponse>>> {
  return accountFetch(`/api/v1/subjects/${encodeURIComponent(subjectId)}/invites`, CreateInviteResponse, {
    method: "POST",
    body: { scopes, inviteeHint: null },
    signal,
  }).then(toResult);
}

export function acceptInvite(code: string, signal?: AbortSignal): Promise<CircleResult<CareLink>> {
  // Checked here too, so a malformed code never reaches the server or the URL.
  if (!isShortCode(code)) return Promise.resolve({ ok: false, code: "INVALID_INPUT", retryable: false });
  return accountFetch(`/api/v1/invites/${code}/accept`, CareLinkSchema, {
    method: "POST",
    signal,
  }).then(toResult);
}

export function listLinks(subjectId: string, signal?: AbortSignal): Promise<CircleResult<CareLink[]>> {
  return accountFetch(`/api/v1/subjects/${encodeURIComponent(subjectId)}/links`, ListLinksResponse, {
    signal,
  }).then((r) => (r.ok ? { ok: true, value: r.data.links } : toResult(r)));
}

export function updateLinkScopes(
  linkId: string,
  scopes: CareScope[],
  signal?: AbortSignal,
): Promise<CircleResult<CareLink>> {
  return accountFetch(`/api/v1/links/${encodeURIComponent(linkId)}`, CareLinkSchema, {
    method: "PATCH",
    body: { scopes },
    signal,
  }).then(toResult);
}

export function revokeLink(linkId: string, signal?: AbortSignal): Promise<CircleResult<CareLink>> {
  return accountFetch(`/api/v1/links/${encodeURIComponent(linkId)}/revoke`, CareLinkSchema, {
    method: "POST",
    signal,
  }).then(toResult);
}

// 204 on success. The server erases the shared copy only; records on this device are not touched.
export function eraseSubject(subjectId: string, signal?: AbortSignal): Promise<CircleResult<undefined>> {
  return accountFetch(`/api/v1/subjects/${encodeURIComponent(subjectId)}`, z.undefined(), {
    method: "DELETE",
    signal,
  }).then(toResult);
}

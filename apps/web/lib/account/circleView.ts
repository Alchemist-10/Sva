import { CirclePerson, CircleResponse } from "@sva/contracts";
import { accountFetch } from "./client";

// Read-only calls for the caregiver view. Responses are checked against the shared contract by
// accountFetch, so a malformed body arrives as BAD_RESPONSE and nothing here throws.
export function fetchCircle(signal?: AbortSignal) {
  return accountFetch("/api/v1/circle", CircleResponse, { signal });
}

export function fetchPersonSummary(subjectId: string, signal?: AbortSignal) {
  return accountFetch(
    `/api/v1/subjects/${encodeURIComponent(subjectId)}/summary`,
    CirclePerson,
    { signal },
  );
}

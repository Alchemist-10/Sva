import { z } from "zod";
import { AnyUuid, Instant, cpText } from "./common";

// Display name only: a first name or nickname, never health data.
export const PutSubjectRequest = z.strictObject({
  displayName: cpText(1, 60),
  synthetic: z.boolean(),
});

export const SubjectResponse = z.strictObject({
  id: AnyUuid,
  displayName: cpText(1, 60),
  synthetic: z.boolean(),
  isOwner: z.boolean(),
  createdAt: Instant,
  updatedAt: Instant,
});

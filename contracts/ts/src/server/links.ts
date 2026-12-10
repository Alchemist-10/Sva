import { z } from "zod";
import { AnyUuid, Instant, cpText } from "./common";
import { CareScopes } from "./scopes";

export const LinkStatus = z.enum(["active", "revoked"]);

export const CareLink = z
  .strictObject({
    id: AnyUuid,
    subjectId: AnyUuid,
    subjectDisplayName: cpText(1, 60),
    granteeUserId: AnyUuid,
    granteeName: cpText(1, 80).nullable(),
    scopes: CareScopes,
    status: LinkStatus,
    createdAt: Instant,
    revokedAt: Instant.nullable(),
  })
  .refine((l) => (l.status === "revoked") === (l.revokedAt !== null), "revokedAt is set exactly when revoked");

export const ListLinksResponse = z.strictObject({ links: z.array(CareLink) });

export const PatchLinkRequest = z.strictObject({ scopes: CareScopes });

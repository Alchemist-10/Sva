import { z } from "zod";
import { AnyUuid, Base64Url, Instant, cpText } from "./common";
import { CareLink } from "./links";
import { CareScopes } from "./scopes";

export const CreateInviteRequest = z.strictObject({
  scopes: CareScopes,
  // Masked hint for the owner's own list ("S... on Telegram"); never a full contact.
  inviteeHint: cpText(1, 80).nullable(),
});

// token and shortCode are shown once; the server stores only their hashes.
export const CreateInviteResponse = z.strictObject({
  inviteId: AnyUuid,
  token: Base64Url(22, 64),
  shortCode: z.string().regex(/^[0-9]{6}$/),
  scopes: CareScopes,
  expiresAt: Instant,
});

export const AcceptInviteResponse = CareLink;

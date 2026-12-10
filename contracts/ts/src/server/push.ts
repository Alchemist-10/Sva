import { z } from "zod";
import { AnyUuid, Base64Url, Instant } from "./common";

export const PushPlatform = z.enum(["android", "ios", "desktop"]);

export const PushPublicKeyResponse = z.strictObject({ publicKey: Base64Url(80, 100) });

export const PushSubscriptionRequest = z.strictObject({
  endpoint: z.url({ protocol: /^https$/ }).max(2048),
  keys: z.strictObject({ p256dh: Base64Url(80, 100), auth: Base64Url(16, 32) }),
  platform: PushPlatform,
});

export const PushSubscriptionResponse = z.strictObject({
  id: AnyUuid,
  platform: PushPlatform,
  createdAt: Instant,
});

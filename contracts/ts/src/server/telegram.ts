import { z } from "zod";
import { Instant, LocalTime } from "./common";

export const TelegramLinkTokenResponse = z.strictObject({
  deepLink: z.string().regex(/^https:\/\/t\.me\/[A-Za-z0-9_]{5,32}\?start=[A-Za-z0-9_-]{16,64}$/),
  expiresAt: Instant,
});

export const TelegramLinkStatusResponse = z
  .strictObject({
    linked: z.boolean(),
    linkedAt: Instant.nullable(),
    digestTime: LocalTime,
    mutedUntil: Instant.nullable(),
  })
  .refine((s) => s.linked === (s.linkedAt !== null), "linkedAt is set exactly when linked");

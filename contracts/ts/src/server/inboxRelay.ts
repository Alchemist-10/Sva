import { z } from "zod";
import { AnyUuid, Instant, ServerLocale, cpText } from "./common";

// Text a user sent the Telegram bot, waiting for the device. Data, never instructions.
export const InboxRelayItem = z.strictObject({
  id: AnyUuid,
  source: z.literal("telegram"),
  kind: z.enum(["text", "voice_transcript"]),
  body: cpText(1, 4000),
  locale: ServerLocale.nullable(),
  receivedAt: Instant,
  expiresAt: Instant,
});

export const ListInboxRelayResponse = z.strictObject({ items: z.array(InboxRelayItem).max(100) });

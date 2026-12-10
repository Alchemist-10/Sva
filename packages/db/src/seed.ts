import type { Db } from "./client";
import { featureFlags } from "./schema/index";

export const DEFAULT_FEATURE_FLAGS = [
  { key: "donor_circle", enabled: false, description: "Blood donor circle" },
  { key: "telegram_bot", enabled: false, description: "Telegram bot" },
  { key: "whatsapp_demo", enabled: false, description: "WhatsApp Cloud API demo nudges" },
] as const;

// Inserts missing flags only; never flips a flag an admin already changed.
export async function seedFeatureFlags(db: Db): Promise<void> {
  await db
    .insert(featureFlags)
    .values(DEFAULT_FEATURE_FLAGS.map((f) => ({ ...f })))
    .onConflictDoNothing({ target: featureFlags.key });
}

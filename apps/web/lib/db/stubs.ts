import { z } from "zod";
import { StampFields } from "./idb";

// Placeholder schemas for the stores pre-created in v8. Each later feature replaces
// its stub with the real schema here; the store itself never changes (no DB_VERSION bump).
const ById = z.strictObject({ id: z.string().min(1), profileId: z.uuid(), ...StampFields });
const ByProfile = z.strictObject({ profileId: z.uuid(), ...StampFields });

export const StubProfileRecord = ById;
export const InboxRecord = ById;
export const DocumentRecord = ById;
export const DocumentBlobRecord = ById;
export const BillRecord = ById;
export const RefillRecord = ById;
export const CivicCardRecord = ById;
export const SharingRecord = ByProfile;
export const EmergencyCardStoreRecord = ByProfile;

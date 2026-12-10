import { z } from "zod";
import { AnyUuid, IndianMobile, Instant, Role, ServerLocale, Timezone, cpText } from "./common";

export const MeResponse = z.strictObject({
  id: AnyUuid,
  email: z.email().max(254),
  emailVerified: z.boolean(),
  name: cpText(1, 80).nullable(),
  role: Role,
  locale: ServerLocale.nullable(),
  timezone: Timezone.nullable(),
  phone: IndianMobile.nullable(),
  channels: z.strictObject({ telegram: z.boolean(), push: z.boolean() }),
  createdAt: Instant,
});

export const PatchMeRequest = z
  .strictObject({
    name: cpText(1, 80).nullable().optional(),
    locale: ServerLocale.optional(),
    timezone: Timezone.optional(),
    phone: IndianMobile.nullable().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, "at least one field is required");

export const DeleteMeResponse = z.strictObject({
  deleted: z.literal(true),
  erasedSubjectIds: z.array(AnyUuid),
});

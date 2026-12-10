import { z } from "zod";
import { Instant, LocalDate, LocalTime, NonNegInt, ServerLocale, uniqueValues } from "./common";

export const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"] as const;
export const BloodGroupSchema = z.enum(BLOOD_GROUPS);
export type BloodGroup = z.infer<typeof BloodGroupSchema>;

export const BLOOD_COMPONENTS = ["whole_blood", "red_cells", "platelets", "plasma"] as const;
export const BloodComponentSchema = z.enum(BLOOD_COMPONENTS);
export type BloodComponent = z.infer<typeof BloodComponentSchema>;

export const KERALA_DISTRICTS = [
  "thiruvananthapuram", "kollam", "pathanamthitta", "alappuzha", "kottayam", "idukki", "ernakulam",
  "thrissur", "palakkad", "malappuram", "kozhikode", "wayanad", "kannur", "kasaragod",
] as const;
export const KeralaDistrictSchema = z.enum(KERALA_DISTRICTS);
export type KeralaDistrict = z.infer<typeof KeralaDistrictSchema>;

export const DONOR_NOTICE_VERSION = "donor-2026-12-1" as const;

export const SexAtBirth = z.enum(["female", "male", "other"]);
export const DonorChannel = z.enum(["push", "telegram"]);

const DonorConsent = z
  .strictObject({
    granted: z.boolean(),
    purpose: z.string(),
    noticeVersion: z.literal(DONOR_NOTICE_VERSION),
    noticeLocale: ServerLocale,
  })
  .refine((c) => c.granted === true && c.purpose === "donor_listing", "donor listing needs explicit consent");

const donorFields = {
  bloodGroup: BloodGroupSchema,
  district: KeralaDistrictSchema,
  sexAtBirth: SexAtBirth,
  lastDonationDate: LocalDate.nullable(),
  available: z.boolean(),
  channels: z.array(DonorChannel).min(1).max(2).refine(uniqueValues, "channels must be unique"),
  quietStart: LocalTime.nullable(),
  quietEnd: LocalTime.nullable(),
};

const quietPair = (d: { quietStart: string | null; quietEnd: string | null }) =>
  (d.quietStart === null) === (d.quietEnd === null);

export const PutDonorRequest = z
  .strictObject({ ...donorFields, consent: DonorConsent })
  .refine(quietPair, "quietStart and quietEnd are set together");

export const DonorProfileResponse = z
  .strictObject({ ...donorFields, optedInAt: Instant, donationCount: NonNegInt })
  .refine(quietPair, "quietStart and quietEnd are set together");

import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  pgTable,
  smallint,
  text,
  time,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth";
import { createdAt, inList, pk, tstz } from "./common";
import { consentEvents } from "./consent";

export const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"] as const;
export const SEX_AT_BIRTH = ["female", "male", "other"] as const;
export const BLOOD_COMPONENTS = ["whole_blood", "red_cells", "platelets", "plasma"] as const;
export const BLOOD_REQUEST_STATUSES = ["open", "fulfilled", "closed", "expired"] as const;
export const MATCH_STATUSES = ["notified", "accepted", "declined", "expired"] as const;

// Donor data is used only for donor matching (purpose limitation); district only,
// never an address.
export const donorProfiles = pgTable(
  "donor_profiles",
  {
    userId: text("user_id")
      .primaryKey()
      .references(() => user.id),
    bloodGroup: text("blood_group").notNull(),
    districtCode: text("district_code").notNull(),
    sexAtBirth: text("sex_at_birth").notNull(),
    lastDonationDate: date("last_donation_date"),
    available: boolean("available").notNull().default(true),
    channels: text("channels").array().notNull().default(sql`'{}'::text[]`),
    quietStart: time("quiet_start"),
    quietEnd: time("quiet_end"),
    consentEventId: uuid("consent_event_id")
      .notNull()
      .references(() => consentEvents.id),
    optedInAt: tstz("opted_in_at").notNull().defaultNow(),
    withdrawnAt: tstz("withdrawn_at"),
  },
  (t) => [
    check("donor_profiles_blood_group_check", inList(`"blood_group"`, BLOOD_GROUPS)),
    check("donor_profiles_sex_check", inList(`"sex_at_birth"`, SEX_AT_BIRTH)),
    index("donor_profiles_match_idx")
      .on(t.districtCode, t.bloodGroup)
      .where(sql`${t.withdrawnAt} IS NULL AND ${t.available}`),
  ],
);

export const donationLogs = pgTable("donation_logs", {
  id: pk(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id),
  donatedOn: date("donated_on").notNull(),
  bloodCentre: text("blood_centre"),
  createdAt: createdAt(),
});

export const bloodRequests = pgTable(
  "blood_requests",
  {
    id: pk(),
    requesterUserId: text("requester_user_id")
      .notNull()
      .references(() => user.id),
    bloodGroup: text("blood_group").notNull(),
    component: text("component").notNull(),
    units: smallint("units").notNull(),
    hospital: text("hospital").notNull(),
    districtCode: text("district_code").notNull(),
    neededBy: tstz("needed_by").notNull(),
    status: text("status").notNull().default("open"),
    expiresAt: tstz("expires_at").notNull(),
    notifiedCount: smallint("notified_count").notNull().default(0),
    createdAt: createdAt(),
    closedAt: tstz("closed_at"),
  },
  (t) => [
    check("blood_requests_blood_group_check", inList(`"blood_group"`, BLOOD_GROUPS)),
    check("blood_requests_component_check", inList(`"component"`, BLOOD_COMPONENTS)),
    check("blood_requests_status_check", inList(`"status"`, BLOOD_REQUEST_STATUSES)),
    check("blood_requests_units_check", sql`${t.units} BETWEEN 1 AND 10`),
  ],
);

export const bloodRequestMatches = pgTable(
  "blood_request_matches",
  {
    id: pk(),
    requestId: uuid("request_id")
      .notNull()
      .references(() => bloodRequests.id),
    donorUserId: text("donor_user_id")
      .notNull()
      .references(() => user.id),
    status: text("status").notNull().default("notified"),
    batch: smallint("batch").notNull().default(1),
    notifiedAt: tstz("notified_at").notNull().defaultNow(),
    respondedAt: tstz("responded_at"),
  },
  (t) => [
    check("blood_request_matches_status_check", inList(`"status"`, MATCH_STATUSES)),
    uniqueIndex("blood_request_matches_request_donor").on(t.requestId, t.donorUserId),
  ],
);

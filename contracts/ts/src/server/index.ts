// Account-server wire contracts (TypeScript only; FastAPI never handles accounts, ADR 0007).
import * as admin from "./admin";
import * as bloodRequests from "./bloodRequests";
import * as donors from "./donors";
import * as doses from "./doses";
import * as emergencyCard from "./emergencyCard";
import * as errors from "./errors";
import * as inboxRelay from "./inboxRelay";
import * as invites from "./invites";
import * as links from "./links";
import * as me from "./me";
import * as push from "./push";
import * as sos from "./sos";
import * as subjects from "./subjects";
import * as summary from "./summary";
import * as telegram from "./telegram";

export * from "./admin";
export * from "./bloodRequests";
export * from "./common";
export * from "./donors";
export * from "./doses";
export * from "./emergencyCard";
export * from "./errors";
export * from "./inboxRelay";
export * from "./invites";
export * from "./links";
export * from "./me";
export * from "./push";
export * from "./scopes";
export * from "./sos";
export * from "./subjects";
export * from "./summary";
export * from "./telegram";

// Every request and response schema, by name; tests/server-contracts.test.ts requires
// fixtures for each.
export const SERVER_SCHEMAS = {
  ServerErrorEnvelope: errors.ServerErrorEnvelope,
  MeResponse: me.MeResponse,
  PatchMeRequest: me.PatchMeRequest,
  DeleteMeResponse: me.DeleteMeResponse,
  PutSubjectRequest: subjects.PutSubjectRequest,
  SubjectResponse: subjects.SubjectResponse,
  CreateInviteRequest: invites.CreateInviteRequest,
  CreateInviteResponse: invites.CreateInviteResponse,
  AcceptInviteResponse: invites.AcceptInviteResponse,
  CareLink: links.CareLink,
  ListLinksResponse: links.ListLinksResponse,
  PatchLinkRequest: links.PatchLinkRequest,
  SharedSummary: summary.SharedSummary,
  PutSummaryRequest: summary.PutSummaryRequest,
  CirclePerson: summary.CirclePerson,
  CircleResponse: summary.CircleResponse,
  EmergencyCardShareable: emergencyCard.EmergencyCardShareable,
  SosRequest: sos.SosRequest,
  SosResponse: sos.SosResponse,
  SosCancelResponse: sos.SosCancelResponse,
  PushPublicKeyResponse: push.PushPublicKeyResponse,
  PushSubscriptionRequest: push.PushSubscriptionRequest,
  PushSubscriptionResponse: push.PushSubscriptionResponse,
  TelegramLinkTokenResponse: telegram.TelegramLinkTokenResponse,
  TelegramLinkStatusResponse: telegram.TelegramLinkStatusResponse,
  PutDoseScheduleRequest: doses.PutDoseScheduleRequest,
  PostDoseEventsRequest: doses.PostDoseEventsRequest,
  ListInboxRelayResponse: inboxRelay.ListInboxRelayResponse,
  PutDonorRequest: donors.PutDonorRequest,
  DonorProfileResponse: donors.DonorProfileResponse,
  CreateBloodRequest: bloodRequests.CreateBloodRequest,
  BloodRequestSummary: bloodRequests.BloodRequestSummary,
  RespondBloodRequest: bloodRequests.RespondBloodRequest,
  CloseBloodRequestResponse: bloodRequests.CloseBloodRequestResponse,
  AdminAccountsResponse: admin.AdminAccountsResponse,
  AdminOutboxStatsResponse: admin.AdminOutboxStatsResponse,
  PatchFeatureFlagRequest: admin.PatchFeatureFlagRequest,
  AdminFeatureFlag: admin.AdminFeatureFlag,
  AdminAuditResponse: admin.AdminAuditResponse,
} as const;

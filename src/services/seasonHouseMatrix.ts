import apiClient from '../lib/axios';
import type { ApiResponse } from '../types/api';

export type DayOfWeek = 'SUNDAY' | 'MONDAY' | 'TUESDAY' | 'WEDNESDAY' | 'THURSDAY' | 'FRIDAY' | 'SATURDAY';
export type CancelCutoffMode = 'STAY_DATE' | 'PREVIOUS_WEEK' | 'BOOKING_PERIOD';
export type GuestApprovalMode = 'INVITE_REQUIRED' | 'INVITE_WITH_MANAGER_APPROVAL' | 'OPEN_LINK';
export type LateApplicationApprovalMode = 'AUTO_APPROVE' | 'MANAGER_APPROVAL';
export type StayChargeKind = 'PASS_FEE' | 'STAY_USAGE_FEE';
export type StayChargeStatus = 'UNPAID' | 'PAID' | 'WAIVED' | 'REFUNDED';
export type ManagerNoteCategory = 'PENALTY' | 'CLEANING' | 'FACILITY' | 'GENERAL';
export type MatrixReservationStatus = 'PENDING_APPROVAL' | 'CONFIRMED' | 'WAITING' | 'CANCELED' | 'REJECTED';

export interface SeasonHousePolicyView {
  version?: number;
  active: boolean;
  dailyCapacity: number;
  capacityLimited: boolean;
  teachingEnabled: boolean;
  openDayOfWeek: DayOfWeek | null;
  openTimeKst: string | null;
  openOffsetDays: number;
  bookingWindowDays: number;
  cancelCutoffMode?: CancelCutoffMode;
  cancelCutoffDayOfWeek?: DayOfWeek;
  cancelCutoffDayOffset: number;
  cancelCutoffTimeKst: string;
  guestEnabled: boolean;
  guestApprovalMode: GuestApprovalMode;
  guestDailyCapacity: number | null;
  guestPerNightFeeKrw: number;
  lateApplicationEnabled?: boolean;
  lateApplicationApprovalMode?: LateApplicationApprovalMode;
  lateApplicationSameDayBlocked?: boolean;
}

export interface SeasonPassPlanView {
  id: number;
  name: string;
  startsOn: string;
  endsOn: string;
  totalNights: number | null;
  passFeeKrw: number;
  perNightFeeKrw: number;
  active: boolean;
}

export interface StayChargeView {
  id: number;
  chargeKind: StayChargeKind;
  memberSeasonPassId: number | null;
  reservationId: number | null;
  amountKrw: number;
  paymentStatus: StayChargeStatus;
  depositorName: string | null;
  updatedAt?: string | null;
  paidAt: string | null;
  note: string | null;
}

export interface PassCellSummary {
  passType?: "ALLOWANCE" | "PAYG";
  passId: number;
  planId: number | null;
  name: string;
  startsOn: string;
  endsOn: string;
  totalNights: number | null;
  usedNights: number;
  reservedNights: number;
  remainingNights: number | null;
  perNightFeeKrw: number;
  passCharge: StayChargeView | null;
}

export interface MatrixCellView {
  bookingCrewId?: number;
  reservationId: number;
  status: MatrixReservationStatus;
  stayCompleted: boolean;
  waitlistPosition: number | null;
  waitlistReason?: 'CREW_QUOTA_FULL' | 'HOUSE_FULL' | 'GUEST_QUOTA_FULL' | null;
  quotaOverridden?: boolean;
  lateApplication?: boolean;
  teachingRequested: boolean;
  managerMemo: string | null;
  usageCharge: StayChargeView | null;
}

export interface MemberMatrixRow {
  membershipId: number;
  accountId: number;
  name: string;
  studentNumber: string | null;
  role: string;
  pass: PassCellSummary | null;
  penaltyPoints: number;
  noteCount: number;
  latestNotePreview: string | null;
  cells: Record<string, MatrixCellView>;
}

export interface PartnerMemberMatrixRow {
  accountId: number;
  name: string;
  crewId: number;
  crewName: string;
  crewShortName: string;
  crewColor: string;
  cells: Record<string, MatrixCellView>;
}

export interface GuestMatrixRow {
  guestId: number;
  guestCode: string;
  name: string;
  maskedPhone: string | null;
  phoneVerifiedAt: string | null;
  invitedByName: string;
  crewId?: number | null;
  crewName?: string | null;
  crewShortName?: string | null;
  crewColor?: string | null;
  cells: Record<string, MatrixCellView>;
}

export interface CalendarEventBanner {
  eventId: number;
  publicCode: string;
  title: string;
  activityType: string | null;
  startsAt: string;
  endsAt: string;
  crewId?: number | null;
  crewShortName?: string | null;
  crewColor?: string | null;
}

export interface MatrixCrewSummary {
  crewId: number;
  crewName: string;
  shortName: string;
  badgeColor: string;
  role: string;
  guaranteedCapacity: number;
}

export interface MatrixDayColumn {
  date: string;
  pastCutoff: boolean;
  cancelCutoffAtKst: string;
  confirmedCount: number;
  confirmedGuestCount: number;
  waitingCount: number;
  pendingApprovalCount: number;
  crewConfirmedCounts?: Record<string, number>;
  crewWaitingCounts?: Record<string, number>;
}

export interface SeasonHouseMatrixView {
  crewId: number;
  crewName: string;
  seasonHouseId?: number;
  seasonHouseName?: string;
  seasonHouseVersion?: number;
  shared?: boolean;
  connectedCrews?: MatrixCrewSummary[];
  from: string;
  to: string;
  serverNowKst: string;
  policy: SeasonHousePolicyView;
  passPlans: SeasonPassPlanView[];
  days: MatrixDayColumn[];
  internalEvents: CalendarEventBanner[];
  members: MemberMatrixRow[];
  partnerMembers?: PartnerMemberMatrixRow[];
  guests: GuestMatrixRow[];
}

export interface ManagerNoteView {
  id: number;
  membershipId: number;
  category: ManagerNoteCategory;
  occurredOn: string | null;
  penaltyDelta: number;
  content: string;
  authorName: string;
  createdAt: string | null;
}

export interface UpdatePolicyPayload {
  expectedVersion?: number;
  windowCountVersion?: number;
  active?: boolean;
  dailyCapacity?: number;
  capacityLimited?: boolean;
  teachingEnabled?: boolean;
  alwaysOpen?: boolean;
  openDayOfWeek?: DayOfWeek | null;
  openTimeKst?: string | null;
  openOffsetDays?: number;
  bookingWindowDays?: number;
  cancelCutoffMode?: CancelCutoffMode;
  cancelCutoffDayOfWeek?: DayOfWeek;
  cancelCutoffDayOffset?: number;
  cancelCutoffTimeKst?: string;
  guestEnabled?: boolean;
  guestApprovalMode?: GuestApprovalMode;
  guestDailyCapacity?: number | null;
  clearGuestDailyCapacity?: boolean;
  guestPerNightFeeKrw?: number;
  lateApplicationEnabled?: boolean;
  lateApplicationApprovalMode?: LateApplicationApprovalMode;
  lateApplicationSameDayBlocked?: boolean;
}

export interface UpsertChargePayload {
  checkExpectedPaymentStatus?: boolean;
  expectedPaymentStatus?: StayChargeStatus | null;
  expectedUpdatedAt?: string | null;
  preserveDetails?: boolean;
  chargeKind: StayChargeKind;
  memberSeasonPassId?: number | null;
  reservationId?: number | null;
  amountKrw?: number | null;
  paymentStatus: StayChargeStatus;
  depositorName?: string | null;
  note?: string | null;
}

export async function getSeasonHouseMatrix(
  crewId: number,
  from: string,
  to: string,
): Promise<SeasonHouseMatrixView> {
  const res = await apiClient.get<ApiResponse<SeasonHouseMatrixView>>(
    `/crews/${crewId}/season-house/matrix`,
    { params: { from, to } },
  );
  return res.data.data;
}

export async function updateSeasonHousePolicy(
  crewId: number,
  payload: UpdatePolicyPayload,
): Promise<SeasonHousePolicyView> {
  const res = await apiClient.put<ApiResponse<SeasonHousePolicyView>>(
    `/crews/${crewId}/season-house/policy`,
    payload,
  );
  return res.data.data;
}

export async function upsertStayCharge(
  crewId: number,
  payload: UpsertChargePayload,
): Promise<StayChargeView> {
  const res = await apiClient.put<ApiResponse<StayChargeView>>(
    `/crews/${crewId}/season-house/charges`,
    payload,
  );
  return res.data.data;
}

export async function listMemberManagerNotes(
  crewId: number,
  membershipId: number,
): Promise<ManagerNoteView[]> {
  const res = await apiClient.get<ApiResponse<ManagerNoteView[]>>(
    `/crews/${crewId}/season-house/members/${membershipId}/notes`,
  );
  return res.data.data;
}

export async function addMemberManagerNote(
  crewId: number,
  membershipId: number,
  payload: { category: ManagerNoteCategory; occurredOn?: string | null; penaltyDelta: number; content: string },
): Promise<ManagerNoteView> {
  const res = await apiClient.post<ApiResponse<ManagerNoteView>>(
    `/crews/${crewId}/season-house/members/${membershipId}/notes`,
    payload,
  );
  return res.data.data;
}

export async function updateMemberManagerNote(crewId: number, membershipId: number, noteId: number, payload: { content: string; expectedContent: string }): Promise<ManagerNoteView> {
  return (await apiClient.patch<ApiResponse<ManagerNoteView>>(`/crews/${crewId}/season-house/members/${membershipId}/notes/${noteId}`, payload)).data.data;
}

export async function deleteMemberManagerNote(
  crewId: number,
  membershipId: number,
  noteId: number,
): Promise<void> {
  await apiClient.delete(`/crews/${crewId}/season-house/members/${membershipId}/notes/${noteId}`);
}

/** Approves or rejects a pending guest booking or post-deadline application of the crew. */
export async function reviewReservation(
  crewId: number,
  reservationId: number,
  approve: boolean,
  allowCapacityOverride = false,
): Promise<void> {
  await apiClient.post(`/crews/${crewId}/season-house/reservations/${reservationId}/approval`, { approve, ...(allowCapacityOverride ? { allowCapacityOverride } : {}) });
}

export async function managerCancelOverride(
  crewId: number,
  reservationId: number,
  reason?: string,
): Promise<void> {
  await apiClient.delete(`/crews/${crewId}/season-house/reservations/${reservationId}/override`, {
    params: reason ? { reason } : undefined,
  });
}

export interface PolicyWindow { opensAt: string | null; startsOn: string; endsOn: string | null }
export interface PolicyPreview { serverNowKst: string; active: boolean; current: PolicyWindow; next: PolicyWindow | null; exampleCancelCutoffAt: string }
export async function getSeasonHousePolicy(crewId: number): Promise<SeasonHousePolicyView> {
  return (await apiClient.get<ApiResponse<SeasonHousePolicyView>>(`/crews/${crewId}/season-house/policy`)).data.data;
}
export async function previewSeasonHousePolicy(crewId: number, payload: UpdatePolicyPayload): Promise<PolicyPreview> {
  return (await apiClient.post<ApiResponse<PolicyPreview>>(`/crews/${crewId}/season-house/policy/preview`, payload)).data.data;
}
export interface UsageSummaryRow { kind: 'MEMBER' | 'GUEST'; id: number; name: string; completedNights: number; upcomingNights: number; uncompletedPastNights: number; waitingNights: number; pendingNights: number }
export interface UsageSummary { from: string; to: string; members: UsageSummaryRow[]; guests: UsageSummaryRow[] }
export async function getSeasonUsageSummary(crewId: number, from: string, to: string, sort: 'name' | 'completed'): Promise<UsageSummary> {
  return (await apiClient.get<ApiResponse<UsageSummary>>(`/crews/${crewId}/season-house/usage-summary`, { params: { from, to, sort } })).data.data;
}

export interface MemoRevision {
  id: number;
  editorName: string;
  editedAt: string;
  previousContent: string | null;
  newContent: string;
}

export type MemoSource = { crewId: number } & ({ reservationId: number } | { membershipId: number; noteId: number });

export async function getMemoHistory(source: MemoSource): Promise<MemoRevision[]> {
  const { crewId } = source;
  if ('reservationId' in source) {
    const { reservationId } = source;
    return (await apiClient.get<ApiResponse<MemoRevision[]>>(`/crews/${crewId}/reservations/${reservationId}/memo-history`)).data.data;
  }
  const { membershipId, noteId } = source;
  return (await apiClient.get<ApiResponse<MemoRevision[]>>(`/crews/${crewId}/season-house/members/${membershipId}/notes/${noteId}/history`)).data.data;
}

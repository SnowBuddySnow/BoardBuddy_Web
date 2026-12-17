import apiClient from '@boardbuddy/shared/lib/axios';
import type { ApiResponse } from '@boardbuddy/shared/types/api';
import type { CancelCutoffMode, DayOfWeek, GuestApprovalMode } from '@boardbuddy/shared/services/seasonHouseMatrix';

export type SeasonHouseCrewRole = 'OWNER' | 'CO_HOST';
export type SeasonHouseBadgeColor = 'BLUE' | 'EMERALD' | 'AMBER' | 'VIOLET' | 'ROSE' | 'SLATE';

export interface ConnectedCrewView {
  linkId: number;
  crewId: number;
  crewCode: string;
  crewName: string;
  displayLabel: string | null;
  effectiveShortName: string;
  badgeColor: SeasonHouseBadgeColor;
  role: SeasonHouseCrewRole;
  guaranteedCapacity: number;
  teachingEnabled: boolean | null;
  guestEnabled: boolean | null;
  guestApprovalMode: GuestApprovalMode | null;
  guestPerNightFeeKrw: number | null;
  paygPerNightFeeKrw?: number | null;
  joinedAt: string;
}

export interface SeasonHouseDetailView {
  seasonHouseId: number;
  publicCode: string;
  name: string;
  active: boolean;
  shared: boolean;
  version: number;
  canManage: boolean;
  myCrewId: number | null;
  myCrewRole: SeasonHouseCrewRole | null;
  dailyCapacity: number;
  capacityLimited: boolean;
  totalGuaranteedCapacity: number;
  sharedPoolCapacity: number;
  openDayOfWeek: DayOfWeek | null;
  openTimeKst: string | null;
  openOffsetDays: number;
  bookingWindowDays: number;
  cancelCutoffMode?: CancelCutoffMode;
  cancelCutoffDayOfWeek?: DayOfWeek;
  cancelCutoffDayOffset: number;
  cancelCutoffTimeKst: string;
  guestDailyCapacity: number | null;
  crews: ConnectedCrewView[];
}

export interface SeasonHouseInvitationView {
  id: string;
  seasonHouseId: number;
  createdByCrewName: string;
  proposedGuaranteedCapacity: number;
  status: 'AVAILABLE' | 'USED' | 'EXPIRED' | 'REVOKED';
  expiresAt: string;
  usedAt: string | null;
  usedByCrewName: string | null;
  revokedAt: string | null;
  createdAt: string;
}

export interface SeasonHousePublicInvitationPreview {
  seasonHouseName: string;
  dailyCapacity: number;
  capacityLimited: boolean;
  proposedGuaranteedCapacity: number;
  invitedByCrewName: string;
  connectedCrewCount: number;
  expiresAt: string;
}

export interface SeasonHouseInvitationPreview {
  seasonHouseId: number;
  seasonHouseCode: string;
  seasonHouseName: string;
  dailyCapacity: number;
  capacityLimited: boolean;
  proposedGuaranteedCapacity: number;
  invitedByCrewName: string;
  expiresAt: string;
  connectedCrews: {
    crewId: number;
    crewName: string;
    shortName: string;
    badgeColor: SeasonHouseBadgeColor;
    guaranteedCapacity: number;
  }[];
  callerCrewId: number | null;
  callerCrewName: string | null;
  callerIsManager: boolean;
  alreadyConnected: boolean;
  hasExistingSeasonHouse: boolean;
  existingSeasonHouseName: string | null;
  existingSeasonHouseShared: boolean;
  existingUpcomingBookingCount: number;
}

export interface WaitlistApprovalResponse {
  reservation: {
    reservationId: number | null;
    status: string | null;
    waitlistPosition: number | null;
    success: boolean;
  };
  exceededHouseCapacity: boolean;
  encroachedOtherCrewQuota: boolean;
}

export const BADGE_COLOR_STYLES: Record<
  SeasonHouseBadgeColor,
  { pill: string; dot: string; label: string }
> = {
  BLUE: {
    pill: 'bg-blue-50 text-blue-700 border-blue-200',
    dot: 'bg-blue-600',
    label: '파랑',
  },
  EMERALD: {
    pill: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dot: 'bg-emerald-600',
    label: '초록',
  },
  AMBER: {
    pill: 'bg-amber-50 text-amber-800 border-amber-200',
    dot: 'bg-amber-500',
    label: '주황',
  },
  VIOLET: {
    pill: 'bg-violet-50 text-violet-700 border-violet-200',
    dot: 'bg-violet-600',
    label: '보라',
  },
  ROSE: {
    pill: 'bg-rose-50 text-rose-700 border-rose-200',
    dot: 'bg-rose-600',
    label: '분홍',
  },
  SLATE: {
    pill: 'bg-slate-100 text-slate-700 border-slate-300',
    dot: 'bg-slate-600',
    label: '회색',
  },
};

export function getBadgeColorStyle(color?: string | null) {
  if (color && color in BADGE_COLOR_STYLES) {
    return BADGE_COLOR_STYLES[color as SeasonHouseBadgeColor];
  }
  return BADGE_COLOR_STYLES.BLUE;
}

export async function getSeasonHouseForCrew(crewId: number): Promise<SeasonHouseDetailView | null> {
  const res = await apiClient.get<ApiResponse<SeasonHouseDetailView | null>>(`/crews/${crewId}/season-house`);
  return res.data.data;
}

export async function createSeasonHouseForCrew(
  crewId: number,
  payload: {
    name: string;
    dailyCapacity: number;
    capacityLimited: boolean;
    displayLabel?: string;
    badgeColor?: SeasonHouseBadgeColor;
  }
): Promise<SeasonHouseDetailView> {
  const res = await apiClient.post<ApiResponse<SeasonHouseDetailView>>(`/crews/${crewId}/season-house`, payload);
  return res.data.data;
}

export async function getSeasonHouse(seasonHouseId: number): Promise<SeasonHouseDetailView> {
  const res = await apiClient.get<ApiResponse<SeasonHouseDetailView>>(`/season-houses/${seasonHouseId}`);
  return res.data.data;
}

export async function updateSeasonHousePolicy(
  seasonHouseId: number,
  payload: {
    expectedVersion?: number;
    name?: string;
    active?: boolean;
    dailyCapacity?: number;
    capacityLimited?: boolean;
    alwaysOpen?: boolean;
    openDayOfWeek?: DayOfWeek | null;
    openTimeKst?: string | null;
    openOffsetDays?: number;
    bookingWindowDays?: number;
    cancelCutoffMode?: CancelCutoffMode;
    cancelCutoffDayOfWeek?: DayOfWeek;
    cancelCutoffDayOffset?: number;
    cancelCutoffTimeKst?: string;
    guestDailyCapacity?: number | null;
    clearGuestDailyCapacity?: boolean;
  }
): Promise<SeasonHouseDetailView> {
  const res = await apiClient.put<ApiResponse<SeasonHouseDetailView>>(
    `/season-houses/${seasonHouseId}/policy`,
    payload
  );
  return res.data.data;
}

export async function updateSeasonHouseCrewLink(
  seasonHouseId: number,
  crewId: number,
  payload: {
    expectedVersion?: number;
    guaranteedCapacity?: number;
    displayLabel?: string;
    clearDisplayLabel?: boolean;
    badgeColor?: SeasonHouseBadgeColor;
    teachingEnabled?: boolean;
    guestEnabled?: boolean;
    guestApprovalMode?: GuestApprovalMode;
    guestPerNightFeeKrw?: number;
    paygPerNightFeeKrw?: number;
  }
): Promise<SeasonHouseDetailView> {
  const res = await apiClient.put<ApiResponse<SeasonHouseDetailView>>(
    `/season-houses/${seasonHouseId}/crews/${crewId}`,
    payload
  );
  return res.data.data;
}

export async function disconnectSeasonHouseCrew(
  seasonHouseId: number,
  crewId: number,
  cancelFutureBookings = false,
  expectedVersion?: number
): Promise<SeasonHouseDetailView> {
  const res = await apiClient.delete<ApiResponse<SeasonHouseDetailView>>(
    `/season-houses/${seasonHouseId}/crews/${crewId}`,
    { params: { cancelFutureBookings, expectedVersion } }
  );
  return res.data.data;
}

export async function listSeasonHouseInvitations(seasonHouseId: number): Promise<SeasonHouseInvitationView[]> {
  const res = await apiClient.get<ApiResponse<SeasonHouseInvitationView[]>>(
    `/season-houses/${seasonHouseId}/invitations`
  );
  return res.data.data;
}

export async function createSeasonHouseInvitation(
  seasonHouseId: number,
  payload: { proposedGuaranteedCapacity?: number; expiresInHours?: number }
): Promise<{ invitation: SeasonHouseInvitationView; token: string }> {
  const res = await apiClient.post<ApiResponse<{ invitation: SeasonHouseInvitationView; token: string }>>(
    `/season-houses/${seasonHouseId}/invitations`,
    payload
  );
  return res.data.data;
}

export async function revokeSeasonHouseInvitation(seasonHouseId: number, invitationId: string): Promise<void> {
  await apiClient.delete(`/season-houses/${seasonHouseId}/invitations/${invitationId}`);
}

export async function previewPublicSeasonHouseInvitation(
  token: string
): Promise<SeasonHousePublicInvitationPreview> {
  const res = await apiClient.post<ApiResponse<SeasonHousePublicInvitationPreview>>(
    '/public/season-house-invitations/preview',
    { token }
  );
  return res.data.data;
}

export async function previewSeasonHouseInvitation(token: string): Promise<SeasonHouseInvitationPreview> {
  const res = await apiClient.get<ApiResponse<SeasonHouseInvitationPreview>>(
    `/season-house-invitations/${encodeURIComponent(token)}/preview`
  );
  return res.data.data;
}

export function getSeasonHouseErrorCode(error: unknown): string | null {
  const data = (error as { response?: { data?: { data?: { errorCode?: unknown } } } })?.response?.data?.data;
  return typeof data?.errorCode === 'string' ? data.errorCode : null;
}

/** Confirm copy for approving a request under review into a full house. */
export const CAPACITY_OVERRIDE_CONFIRM = '이 날은 이미 정원이 가득 찼어요.\n정원을 넘겨서 승인할까요?';

export function isTransientSeasonHouseError(error: unknown): boolean {
  const status = (error as { response?: { status?: number } })?.response?.status;
  return status == null || status >= 500 || status === 429 || status === 408;
}

export async function acceptSeasonHouseInvitation(
  token: string,
  payload: {
    displayLabel?: string;
    badgeColor?: SeasonHouseBadgeColor;
    replaceEmptyExisting?: boolean;
  }
): Promise<{ seasonHouse: SeasonHouseDetailView; appliedGuaranteedCapacity: number; quotaAdjusted: boolean }> {
  const res = await apiClient.post<
    ApiResponse<{ seasonHouse: SeasonHouseDetailView; appliedGuaranteedCapacity: number; quotaAdjusted: boolean }>
  >(`/season-house-invitations/${encodeURIComponent(token)}/accept`, payload);
  return res.data.data;
}

export async function approveWaitlistByCrew(
  crewId: number,
  reservationId: number,
  allowCapacityOverride = false
): Promise<WaitlistApprovalResponse> {
  const res = await apiClient.post<ApiResponse<WaitlistApprovalResponse>>(
    `/crews/${crewId}/season-house/reservations/${reservationId}/waitlist-approval`,
    { allowCapacityOverride }
  );
  return res.data.data;
}

export async function approveWaitlistByHouse(
  seasonHouseId: number,
  reservationId: number,
  allowCapacityOverride = false
): Promise<WaitlistApprovalResponse> {
  const res = await apiClient.post<ApiResponse<WaitlistApprovalResponse>>(
    `/season-houses/${seasonHouseId}/reservations/${reservationId}/approve-waitlist`,
    { allowCapacityOverride }
  );
  return res.data.data;
}

export function buildSeasonHouseInviteUrl(token: string): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const pathname = typeof window !== 'undefined' ? window.location.pathname : '/';
  return `${origin}${pathname}?view=season_house_invite#seasonHouseInvite=${encodeURIComponent(token)}`;
}

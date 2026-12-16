import apiClient from '@boardbuddy/shared/lib/axios';
import type { ApiResponse } from '@boardbuddy/shared/types/api';
import { hasDevOverride } from '@boardbuddy/shared/lib/session';
import type { CrewRole } from '@boardbuddy/shared/constants/crewRole';

export interface CrewMemberAccess {
  membershipId?: number;
  accountId: number;
  displayName: string | null;
  crewRole: CrewRole;
  joinedAt?: string | null;
  /** Managers only, for members who chose 항상 동의. */
  phoneNumber?: string | null;
}

const DEV_CREW_ACCESS_KEY = 'dev_crew_member_roles';

const initialDevCrewAccess = (): CrewMemberAccess[] => [
  {
    accountId: 999,
    displayName: '크루장 샘플',
    crewRole: 'CREW_CAPTAIN',
  },
  {
    accountId: 1001,
    displayName: '크루 매니저 샘플',
    crewRole: 'CREW_MANAGER',
  },
  {
    accountId: 1002,
    displayName: '일반 멤버 샘플',
    crewRole: 'CREW_MEMBER',
  },
];

const readDevCrewAccess = () => {
  const stored = localStorage.getItem(DEV_CREW_ACCESS_KEY);
  if (stored) return JSON.parse(stored) as CrewMemberAccess[];
  const initial = initialDevCrewAccess();
  localStorage.setItem(DEV_CREW_ACCESS_KEY, JSON.stringify(initial));
  return initial;
};

const updateDevCrewAccess = (
  accountId: number,
  update: (member: CrewMemberAccess) => CrewMemberAccess,
) => {
  const members = readDevCrewAccess().map((member) =>
    member.accountId === accountId ? update(member) : member);
  localStorage.setItem(DEV_CREW_ACCESS_KEY, JSON.stringify(members));
};

export const listCrewMemberAccess = async (crewId: number): Promise<CrewMemberAccess[]> => {
  if (hasDevOverride()) return readDevCrewAccess();
  const response = await apiClient.get<ApiResponse<CrewMemberAccess[]>>(`/operations/crews/${crewId}/members`);
  return response.data.data;
};

export const grantCrewManager = async (crewId: number, accountId: number): Promise<void> => {
  if (hasDevOverride()) {
    updateDevCrewAccess(accountId, (member) => ({ ...member, crewRole: 'CREW_MANAGER' }));
    return;
  }
  await apiClient.post<ApiResponse<void>>(`/crews/${crewId}/managers/${accountId}`);
};

export const revokeCrewManager = async (crewId: number, accountId: number): Promise<void> => {
  if (hasDevOverride()) {
    updateDevCrewAccess(accountId, (member) => ({ ...member, crewRole: 'CREW_MEMBER' }));
    return;
  }
  await apiClient.delete<ApiResponse<void>>(`/crews/${crewId}/managers/${accountId}`);
};

export interface MemberRemovalImpact { membershipId: number; accountId: number; alreadyRemoved: boolean; futureReservationCount: number; futureReservationDates: string[]; retainedPassCount: number; unpaidChargeCount: number }
export async function getMemberRemovalImpact(crewId: number, membershipId: number): Promise<MemberRemovalImpact> {
  return (await apiClient.get<ApiResponse<MemberRemovalImpact>>(`/crews/${crewId}/memberships/${membershipId}/removal-impact`)).data.data;
}
export async function removeCrewMember(crewId: number, membershipId: number, reason: string): Promise<MemberRemovalImpact> {
  return (await apiClient.post<ApiResponse<MemberRemovalImpact>>(`/crews/${crewId}/memberships/${membershipId}/removal`, { reason })).data.data;
}

/** Fails explicitly against an older backend; never falls back to manager assignment. */
export async function transferCrewCaptain(crewId: number, targetAccountId: number): Promise<void> {
  await apiClient.post<ApiResponse<void>>(`/crews/${crewId}/captain/transfer`, { targetAccountId });
}

import apiClient from '@boardbuddy/shared/lib/axios';
import { ApiResponse } from '@boardbuddy/shared/types/api';
import { isDevMode } from './devMocks';
import { getDevRoleOverride } from '@boardbuddy/shared/lib/session';

export type OperationPermission =
  | 'CREW_MEMBERS_MANAGE'
  | 'CREW_MANAGERS_ASSIGN'
  | 'RESERVATIONS_MANAGE'
  | 'PARTIES_CREATE'
  | 'PARTIES_MANAGE'
  | 'EVENT_GROUPS_CREATE'
  | 'EVENT_GROUPS_MANAGE'
  | 'EVENT_GROUPS_VIEW';

export interface OperationsContext {
  permissions: OperationPermission[];
}

export const getOperationsContext = async (): Promise<OperationsContext> => {
  if (isDevMode()) {
    const roleOverride = getDevRoleOverride();
    const permissionsByRole: Record<string, OperationPermission[]> = {
      admin: [
        'CREW_MEMBERS_MANAGE',
        'CREW_MANAGERS_ASSIGN',
        'RESERVATIONS_MANAGE',
        'PARTIES_CREATE',
        'PARTIES_MANAGE',
        'EVENT_GROUPS_CREATE',
        'EVENT_GROUPS_MANAGE',
        'EVENT_GROUPS_VIEW',
      ],
      organizer: ['PARTIES_CREATE', 'PARTIES_MANAGE', 'EVENT_GROUPS_CREATE', 'EVENT_GROUPS_MANAGE', 'EVENT_GROUPS_VIEW'],
      viewer: ['EVENT_GROUPS_VIEW'],
      member: [],
      server: [],
    };
    return {
      permissions: permissionsByRole[roleOverride || 'server'] || [],
    };
  }
  const response = await apiClient.get<ApiResponse<OperationsContext>>('/operations/context');
  return response.data.data;
};

/** What a crew's managers still have to handle today, counted by the server. */
export interface OperationsToday {
  date: string;
  pendingJoinRequests: number;
  unpaidCharges: number;
  pendingGuestApprovals: number;
  staysTonight: number;
}

export const getOperationsToday = async (crewId: number): Promise<OperationsToday> => {
  const response = await apiClient.get<ApiResponse<OperationsToday>>(`/crews/${crewId}/operations/today`);
  return response.data.data;
};

export const getMemberUnpaidCount = async (crewId: number, accountId: number): Promise<number> => {
  const response = await apiClient.get<ApiResponse<{ unpaidCount: number }>>(`/crews/${crewId}/operations/members/${accountId}/unpaid`);
  return response.data.data.unpaidCount;
};

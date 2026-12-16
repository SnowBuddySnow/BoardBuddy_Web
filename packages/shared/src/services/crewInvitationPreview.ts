import { createPublicApiClient } from '../lib/publicApiClient';
import type { ApiResponse } from '../types/api';
// Public introduction requests must work without, and never refresh, an account credential.
const apiClient = createPublicApiClient({ timeout: 10_000 });
export interface InvitationPreview { crewName: string; schoolName: string | null; expiresAt: string; approvalRequired: boolean; }
export const previewCrewInvitation = async (token: string): Promise<InvitationPreview> =>
    (await apiClient.post<ApiResponse<InvitationPreview>>('/public/crew-invitations/preview', { token })).data.data;

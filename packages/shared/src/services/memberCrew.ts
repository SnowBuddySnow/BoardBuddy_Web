import apiClient from '../lib/axios';
import type { ApiResponse, CrewMember, MyApplication } from '../types/api';
import { fetchCrewDetail } from './member';
import type { CrewInvitationReceipt } from './onboarding';

export interface CrewResult {
    crewId: number;
    crewName: string;
    schoolName: string | null;
    memberCount: number;
    joinRequestsClosed?: boolean;
    schoolVerificationRequired: boolean;
}

export async function searchCrews(query: string) {
    return (await apiClient.get<ApiResponse<CrewResult[]>>('/crews/discover', { params: { query } })).data.data;
}
export async function requestMembership(crewId: number) {
    return (await apiClient.post<ApiResponse<CrewInvitationReceipt | null>>(`/crews/${crewId}/applications`, {})).data.data;
}
export async function crewMembers(crewId: number) {
    return (await apiClient.get<ApiResponse<CrewMember[]>>(`/crews/${crewId}/members`)).data.data;
}
/** The member's crew. A crew without operators yet keeps its roster private, so it is not requested (null). */
export async function joinedCrew(crewId: number) {
    const detail = await fetchCrewDetail(crewId);
    return { detail, members: detail.unmanaged ? null : await crewMembers(crewId) };
}
export async function applications() {
    return (await apiClient.get<ApiResponse<MyApplication[]>>('/crews/my-applications')).data.data;
}
export async function withdrawApplication(applicationId: number) {
    await apiClient.delete(`/crews/my-applications/${applicationId}`);
}

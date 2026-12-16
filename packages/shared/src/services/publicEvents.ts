import apiClient from '../lib/axios';
import type { ApiResponse } from '../types/api';

export interface PublicEventSummary {
    eventCode: string;
    title: string;
    activityType: string | null;
    startsAt: string;
    endsAt: string | null;
    applicationStartsAt: string | null;
    locationName: string | null;
    hostName: string | null;
    capacity: number;
    capacityLimited: boolean;
    joinedCount: number;
    allowNonMemberApplications: boolean;
    registrationState: 'OPEN' | 'UPCOMING' | 'FULL' | 'CLOSED';
}
export interface PublicEventListing { items: PublicEventSummary[]; page: number; size: number; hasNext: boolean }
export async function listPublicEvents(page = 0, signal?: AbortSignal): Promise<PublicEventListing> {
    const response = await apiClient.get<ApiResponse<PublicEventListing>>('/public/events', { params: { page, size: 12 }, signal });
    return response.data.data;
}

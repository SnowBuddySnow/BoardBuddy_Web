import apiClient from '../lib/axios';
import { admissionHeaders } from '../lib/admissionTicket';
import type { ApiResponse, ReservationCreateRequest, ReservationCreateResponse, ReservationDayAvailability } from '../types/api';

/** Booking state of every night in a range (at most 62 days) in one read-only call. */
export const getDayAvailability = async (crewId: number, from: string, to: string): Promise<ReservationDayAvailability[]> => {
    const response = await apiClient.get<ApiResponse<ReservationDayAvailability[]>>(`/crews/${crewId}/reservations/days/availability?from=${from}&to=${to}`);
    return response.data.data;
};

/** The waiting room in front of a crew's season-house bookings. */
export const reservationAdmissionPath = (crewId: number) => `/crews/${crewId}/reservations/admission`;

/**
 * Books one or more nights in one request. Per-date failures come back inside the response.
 * `phoneSharingConsent` is the member's 이번만 동의 for these stays; it is never sent for a guest.
 */
export const createReservation = async (crewId: number, dates: string[], guestId?: number, stayPolicyVersion?: number,
    admissionTicket?: string | null, phoneSharingConsent?: boolean): Promise<ReservationCreateResponse> => {
    const payload: ReservationCreateRequest = { dates, guestId, stayPolicyVersion,
        ...(phoneSharingConsent && guestId === undefined ? { phoneSharingConsent: true } : {}) };
    const response = await apiClient.post<ApiResponse<ReservationCreateResponse>>(`/crews/${crewId}/reservations`, payload,
        { headers: admissionHeaders(admissionTicket) });
    return response.data.data;
};

/** 항상 동의 (true) or ask each time I book (false). `version` is the policy shown. Returns what the server kept. */
export const updatePhoneSharing = async (always: boolean, version?: string): Promise<boolean> => {
    const response = await apiClient.put<ApiResponse<{ always: boolean }>>('/users/me/phone-sharing', { always, version });
    return response.data.data.always;
};

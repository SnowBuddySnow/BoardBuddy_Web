import { createPublicApiClient } from '../lib/publicApiClient';
import type { ApiResponse, ReservationResultResponse, ReservationDayAvailability } from '../types/api';

// Public guest credentials never enter account refresh/logout interceptors or browser storage.
export const guestClient = createPublicApiClient({ timeout: 15_000 });
export interface GuestPreview { targetType: 'SEASON' | 'EVENT'; crewName: string | null; perNightFeeKrw: number | null; expiresAt: string; partnerCrewNames?: string[] }
export interface GuestVerification { bookingToken: string; name: string; expiresAt: string }
export interface GuestReceipt { date: string; reservationCode: string; status: string; waitlistPosition: number | null }
async function post<T>(path: string, body: unknown) { return (await guestClient.post<ApiResponse<T>>(path, body)).data.data; }
export const previewGuestInvitation = (token: string) => post<GuestPreview>('/public/guest-invitations/preview', { token });
export const startSeasonGuestPhone = (token: string, phoneNumber: string, privacyConsent: boolean) => post<{ challengeId: string; expiresInSeconds: number; retryAfterSeconds: number }>('/public/season-guests/phone', { token, phoneNumber, privacyConsent });
export const confirmSeasonGuestPhone = (token: string, challengeId: string, code: string, name: string, privacyConsent: boolean, thirdPartyConsent: boolean) => post<GuestVerification>('/public/season-guests/phone/confirm', { token, challengeId, code, name, privacyConsent, thirdPartyConsent, privacyVersion: 2 });
export const getSeasonGuestAvailability = (bookingToken: string, from: string, to: string) => post<ReservationDayAvailability[]>('/public/season-guests/availability', { bookingToken, from, to });
export const getSeasonGuestReservations = (bookingToken: string) => post<GuestReceipt[]>('/public/season-guests/reservations/lookup', { bookingToken });
export async function reserveSeasonGuest(bookingToken: string, dates: string[], ticket: string | null) {
    const results = (await guestClient.post<ApiResponse<(ReservationResultResponse & { reservationCode?: string })[]>>('/public/season-guests/reservations',
        { bookingToken, dates, stayPolicyVersion: 1 }, { headers: ticket ? { 'X-Admission-Ticket': ticket } : {} })).data.data;
    const requested = [...new Set(dates)];
    if (!Array.isArray(results) || results.length !== requested.length || requested.some(date => results.filter(item => item?.date === date).length !== 1)
        || results.some(item => typeof item.success !== 'boolean' || (item.success && (!item.reservationCode || !item.status)))) {
        throw new Error('예약 결과를 확인할 수 없어요. 예약 결과를 새로고침한 뒤 다시 신청해 주세요.');
    }
    return results;
}

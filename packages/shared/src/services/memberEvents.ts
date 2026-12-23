import apiClient from '../lib/axios';
import { admissionHeaders } from '../lib/admissionTicket';
import type { ApiResponse, ConsentResponseInput, Event, EventParticipant, EventPaymentPolicy,
    EventRefundPolicy, ParticipantConsentState } from '../types/api';

export async function memberEvents() {
    return (await apiClient.get<ApiResponse<Event[]>>('/events')).data.data;
}
export async function eventDetails(eventId: number) {
    const event = (await apiClient.get<ApiResponse<Event>>(`/events/${eventId}`)).data.data;
    const [payment, consent, refund] = await Promise.all([
        event.currentUserStatus === 'JOINED' && event.paymentRequired
            ? apiClient.get<ApiResponse<EventPaymentPolicy>>(`/events/${eventId}/payment-info`) : null,
        event.currentUserStatus === 'CONSENT_PENDING'
            ? apiClient.get<ApiResponse<ParticipantConsentState>>(`/events/${eventId}/consents`) : null,
        apiClient.get<ApiResponse<EventRefundPolicy>>(`/events/${eventId}/refund-policy`).catch(() => null),
    ]);
    return { event, payment: payment?.data.data, consent: consent?.data.data, refund: refund?.data.data.refundPolicy };
}
export async function registerForEvent(eventId: number, ticket: string | null) {
    return (await apiClient.post<ApiResponse<EventParticipant>>(`/events/${eventId}/join`, undefined,
        { headers: admissionHeaders(ticket) })).data.data;
}
export async function leaveEvent(eventId: number) {
    await apiClient.post(`/events/${eventId}/cancel`);
}
export async function sendAnswers(eventId: number, responses: ConsentResponseInput[], draft: boolean) {
    if (draft) await apiClient.put(`/events/${eventId}/consents/draft`, { responses });
    else await apiClient.post(`/events/${eventId}/consents/responses`, { responses });
}

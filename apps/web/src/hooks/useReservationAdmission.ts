import { useApplicationAdmission } from './useApplicationAdmission';
import { createReservation } from '../services/crew';
import type { ReservationCreateResponse, ReservationResultResponse } from '@boardbuddy/shared/types/api';

export class ReservationDateFailed extends Error {
    constructor(readonly result: ReservationResultResponse) {
        super(result.message || '예약 결과를 확인할 수 없어요. 예약 현황을 확인한 뒤 다시 신청해 주세요.');
    }
}

/**
 * One waiting-room admission covers the whole house, so every selected date goes in one request.
 * [waitDate] decides whether the member may wait before an opening: pass the selected date that
 * opens last. Per-date failures come back inside the response, as before.
 */
export function useReservationAdmission() {
    const admission = useApplicationAdmission();
    async function reserveDates(crewId: number, dates: string[], guestId?: number, waitDate = dates[0], phoneSharingConsent?: boolean): Promise<ReservationCreateResponse> {
        return admission.run({ path: `/crews/${crewId}/reservations/admission`, payload: { date: waitDate, guestId } },
            ticket => createReservation(crewId, dates, guestId, 1, ticket, phoneSharingConsent));
    }
    /** Single-date entry points: a failed date arrives inside a 201, so reject with its result. */
    async function reserveDate(crewId: number, date: string, guestId?: number): Promise<ReservationResultResponse> {
        const created = await reserveDates(crewId, [date], guestId);
        const result = created?.results?.find(item => item.date === date);
        if (!result?.success) throw new ReservationDateFailed(result ?? { date, attempts: 0, success: false });
        return result;
    }
    return { ...admission, reserveDates, reserveDate };
}

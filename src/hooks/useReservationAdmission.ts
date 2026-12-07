import { useApplicationAdmission } from './useApplicationAdmission';
import { createReservation } from '../services/crew';
import type { ReservationResultResponse } from '../types/api';

export class ReservationDateFailed extends Error {
    constructor(readonly result: ReservationResultResponse) {
        super(result.message || '예약 결과를 확인할 수 없어요. 예약 현황을 확인한 뒤 다시 신청해 주세요.');
    }
}

/** Keep every calendar entry point on the same admission and failure-release path. */
export function useReservationAdmission() {
    const admission = useApplicationAdmission();
    async function reserveDate(crewId: number, date: string, guestId?: number): Promise<ReservationResultResponse> {
        return admission.run({ path: `/crews/${crewId}/reservations/admission`, payload: { date, guestId }, label: date }, async () => {
            const created = await createReservation(crewId, [date], guestId, 1);
            const result = created?.results?.find(item => item.date === date);
            if (!result?.success) {
                // A failed date can arrive inside a 201. Reject so the processing lease is released.
                throw new ReservationDateFailed(result ?? { date, attempts: 0, success: false });
            }
            return result;
        });
    }
    return { ...admission, reserveDate };
}

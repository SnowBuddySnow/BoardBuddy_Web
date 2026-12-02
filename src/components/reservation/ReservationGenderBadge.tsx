import type { ReservationBookingResponse } from '../../types/api';

/** Keep gender separate from crew and reservation status colors. */
export function ReservationGenderBadge({ gender }: { gender: ReservationBookingResponse['participantGender'] }) {
    if (gender !== 'MALE' && gender !== 'FEMALE') return null;
    return (
        <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-bold ${gender === 'MALE' ? 'bg-blue-50 text-blue-700' : 'bg-rose-50 text-rose-700'}`}>
            {gender === 'MALE' ? '남성' : '여성'}
        </span>
    );
}

import type { ReservationBookingResponse } from '../types/api';

export type RosterSort = 'default' | 'earliest' | 'name' | 'managers';
export const ROSTER_SORTS: [RosterSort, string][] = [['default', '기본'], ['earliest', '예약순'], ['name', '이름순'], ['managers', '운영진 먼저']];

/** Gender filters are open to every viewer; the rest are manager tools. */
export type RosterFilter = 'all' | 'unpaid' | 'incomplete' | 'teaching' | 'male' | 'female';
export const MANAGER_ONLY_FILTERS: RosterFilter[] = ['unpaid', 'incomplete', 'teaching'];

export type CrewLeadRole = 'CREW_CAPTAIN' | 'CREW_MANAGER';
export const leadRole = (member: Pick<ReservationBookingResponse, 'memberRole'>): CrewLeadRole | null =>
    member.memberRole === 'CREW_CAPTAIN' || member.memberRole === 'CREW_MANAGER' ? member.memberRole : null;

const roleRank = (m: ReservationBookingResponse) => (m.memberRole === 'CREW_CAPTAIN' ? 0 : m.memberRole === 'CREW_MANAGER' ? 1 : 2);
const nameOf = (m: ReservationBookingResponse) => (m.participantName ?? '').trim();
const collator = new Intl.Collator('ko-KR', { sensitivity: 'base', numeric: true });

/** Confirmed members first, then the server-assigned waiting order. */
const byStatus = (a: ReservationBookingResponse, b: ReservationBookingResponse) =>
    Number(a.status === 'WAITING') - Number(b.status === 'WAITING')
    || (a.waitlistPosition ?? 0) - (b.waitlistPosition ?? 0)
    || a.reservationId - b.reservationId;

export function compareRoster(sort: RosterSort) {
    return (a: ReservationBookingResponse, b: ReservationBookingResponse) => {
        if (sort === 'earliest') return a.reservationId - b.reservationId;
        // Name and role orders keep waiting members below confirmed ones so the 대기 번호 stays readable.
        const waiting = Number(a.status === 'WAITING') - Number(b.status === 'WAITING');
        if (sort === 'name') {
            // Unnamed rows (guests/members without a name) go last.
            return waiting || Number(!nameOf(a)) - Number(!nameOf(b)) || collator.compare(nameOf(a), nameOf(b)) || byStatus(a, b);
        }
        if (sort === 'managers') return waiting || roleRank(a) - roleRank(b) || byStatus(a, b);
        return byStatus(a, b);
    };
}

export const hasGenderData = (members: ReservationBookingResponse[]) =>
    members.some(m => m.participantGender === 'MALE' || m.participantGender === 'FEMALE');

export function matchesGender(member: ReservationBookingResponse, filter: RosterFilter) {
    if (filter === 'male') return member.participantGender === 'MALE';
    if (filter === 'female') return member.participantGender === 'FEMALE';
    return true;
}

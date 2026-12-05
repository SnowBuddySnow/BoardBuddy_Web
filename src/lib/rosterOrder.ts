import type { ReservationBookingResponse } from '../types/api';

export type RosterSort = 'default' | 'earliest' | 'name';
export const ROSTER_SORTS: [RosterSort, string][] = [['default', '기본'], ['earliest', '예약순'], ['name', '이름순']];

/** Gender filters are open to every viewer; the rest are manager tools. */
export type RosterFilter = 'all' | 'unpaid' | 'incomplete' | 'teaching' | 'male' | 'female';
export const MANAGER_ONLY_FILTERS: RosterFilter[] = ['unpaid', 'incomplete', 'teaching'];

export type CrewLeadRole = 'CREW_CAPTAIN' | 'CREW_MANAGER';
export const leadRole = (member: Pick<ReservationBookingResponse, 'memberRole'>): CrewLeadRole | null =>
    member.memberRole === 'CREW_CAPTAIN' || member.memberRole === 'CREW_MANAGER' ? member.memberRole : null;

/** 대기 (waitlisted) and 승인 대기 (a guest awaiting manager approval). */
export const isPendingBooking = (m: Pick<ReservationBookingResponse, 'status'>) => m.status === 'WAITING' || m.status === 'PENDING_APPROVAL';
const isGuest = (m: ReservationBookingResponse) => m.guestId != null;
const nameOf = (m: ReservationBookingResponse) => (m.participantName ?? '').trim();
const collator = new Intl.Collator('ko-KR', { sensitivity: 'base', numeric: true });
/** 가나다, with unnamed rows last. */
const byName = (a: ReservationBookingResponse, b: ReservationBookingResponse) =>
    Number(!nameOf(a)) - Number(!nameOf(b)) || collator.compare(nameOf(a), nameOf(b));
/** Pending rows read in the server's waiting order (대기 1번, 2번…), 승인 대기 after them. */
const byQueue = (a: ReservationBookingResponse, b: ReservationBookingResponse) =>
    Number(a.status === 'PENDING_APPROVAL') - Number(b.status === 'PENDING_APPROVAL')
    || (a.waitlistPosition ?? 0) - (b.waitlistPosition ?? 0);

export interface RosterContext {
    /** The viewer's crew; its members come first in a shared house. */
    myCrewId?: number | null;
}

/**
 * 기본: my crew, then other crews (가나다 by crew name), guests last. Inside each group: 크루장 →
 * 운영진 → confirmed 가나다 → that group's pending rows in waiting order.
 * 예약순: booking order. 이름순: everyone (crew members and guests) 가나다, pending rows last.
 */
export function compareRoster(sort: RosterSort, { myCrewId }: RosterContext = {}) {
    const groupRank = (m: ReservationBookingResponse) => (isGuest(m) ? 2 : m.crewId == null || m.crewId === myCrewId ? 0 : 1);
    const inGroupRank = (m: ReservationBookingResponse) => (isPendingBooking(m) ? 3 : m.memberRole === 'CREW_CAPTAIN' ? 0 : m.memberRole === 'CREW_MANAGER' ? 1 : 2);
    return (a: ReservationBookingResponse, b: ReservationBookingResponse) => {
        if (sort === 'earliest') return a.reservationId - b.reservationId;
        const pending = Number(isPendingBooking(a)) - Number(isPendingBooking(b));
        if (sort === 'name') return pending || (isPendingBooking(a) ? byQueue(a, b) : 0) || byName(a, b) || a.reservationId - b.reservationId;
        return groupRank(a) - groupRank(b)
            || (groupRank(a) === 1 ? collator.compare(a.crewName ?? a.crewShortName ?? '', b.crewName ?? b.crewShortName ?? '') || (a.crewId ?? 0) - (b.crewId ?? 0) : 0)
            || inGroupRank(a) - inGroupRank(b)
            || (isPendingBooking(a) ? byQueue(a, b) : 0)
            || byName(a, b)
            || a.reservationId - b.reservationId;
    };
}

/**
 * Members see other people's confirmed bookings, but only their own pending ones (their own 대기 or a
 * guest they invited). Managers see everything.
 */
export function visibleToViewer(member: ReservationBookingResponse, { canManage, myAccountId, myReservationIds }: {
    canManage: boolean;
    myAccountId?: number | null;
    myReservationIds?: ReadonlySet<number>;
}) {
    if (canManage || !isPendingBooking(member)) return true;
    if (myReservationIds?.has(member.reservationId)) return true;
    return myAccountId != null && (member.participantAccountId === myAccountId || member.requestedByAccountId === myAccountId);
}

export const hasGenderData = (members: ReservationBookingResponse[]) =>
    members.some(m => m.participantGender === 'MALE' || m.participantGender === 'FEMALE');

export function matchesGender(member: ReservationBookingResponse, filter: RosterFilter) {
    if (filter === 'male') return member.participantGender === 'MALE';
    if (filter === 'female') return member.participantGender === 'FEMALE';
    return true;
}

// 이용 완료 전 is no longer a chip; the bulk 이용 완료 action still uses the 'incomplete' rule.
const ROSTER_FILTER_LABELS: [RosterFilter, string][] = [['all', '전체'], ['unpaid', '입금 미확인'], ['teaching', '강습 신청'], ['male', '남'], ['female', '여']];

/**
 * Which filter chips a viewer gets. Payment/completion/teaching are manager tools; 남/여 is open to
 * everyone once the server sends gender. 강습 is a per-crew option, so its chip only appears when the
 * crew has it on, or when sign-ups made before it was turned off are still on this day.
 */
export function visibleRosterFilters({ canManage, teachingEnabled, members }: {
    canManage: boolean;
    teachingEnabled: boolean;
    members: ReservationBookingResponse[];
}): [RosterFilter, string][] {
    const gender = hasGenderData(members);
    return ROSTER_FILTER_LABELS.filter(([key]) => (canManage || !MANAGER_ONLY_FILTERS.includes(key))
        && (key !== 'teaching' || teachingEnabled || members.some(m => m.teachingRequested === true))
        && ((key !== 'male' && key !== 'female') || gender));
}

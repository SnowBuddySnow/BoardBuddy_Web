import { describe, expect, it } from 'vitest';
import type { ReservationBookingResponse } from '../types/api';
import { compareRoster, hasGenderData, leadRole, matchesGender, visibleRosterFilters, visibleToViewer } from './rosterOrder';

const row = (reservationId: number, participantName: string | null, extra: Partial<ReservationBookingResponse> = {}): ReservationBookingResponse =>
    ({ reservationId, participantName, status: 'CONFIRMED', crewId: 1, ...extra });

// Our crew is 1; crew 2 ("고려") and crew 3 ("가톨릭") share the house.
const shared = [
    row(1, '홍길동'),
    row(2, '김버디', { memberRole: 'CREW_MANAGER' }),
    row(3, '나대기', { status: 'WAITING', waitlistPosition: 2 }),
    row(4, '박크루', { memberRole: 'CREW_CAPTAIN' }),
    row(5, '가나다'),
    row(6, '게스트B', { guestId: 9, crewId: 1 }),
    row(7, '다른크루원', { crewId: 2, crewName: '고려' }),
    row(8, '가톨릭운영', { crewId: 3, crewName: '가톨릭', memberRole: 'CREW_MANAGER' }),
    row(9, '게스트A', { guestId: 10, crewId: 2, status: 'PENDING_APPROVAL' }),
    row(10, '먼저대기', { status: 'WAITING', waitlistPosition: 1, memberRole: 'CREW_MANAGER' }),
    row(11, '가게스트', { guestId: 11, crewId: 2 }),
];
const order = (sort: Parameters<typeof compareRoster>[0]) => [...shared].sort(compareRoster(sort, { myCrewId: 1 })).map(r => r.reservationId);

describe('compareRoster', () => {
    it('기본: my crew (captain, managers, 가나다, pending), other crews by name, guests last', () => {
        expect(order('default')).toEqual([
            4, 2, 5, 1, 10, 3, // our crew: 크루장, 운영진, 가나다, then 대기 1번·2번
            8, // 가톨릭 before 고려
            7,
            11, 6, 9, // guests: confirmed 가나다, then 승인 대기
        ]);
    });
    it('예약순 stays in booking order', () => {
        expect(order('earliest')).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    });
    it('이름순 mixes crew members and guests 가나다, pending last', () => {
        expect(order('name')).toEqual([11, 5, 8, 6, 2, 7, 4, 1, 10, 3, 9]);
    });
});

describe('visibleToViewer', () => {
    const waiting = row(1, 'a', { status: 'WAITING', participantAccountId: 100 });
    const pendingGuest = row(2, 'g', { guestId: 5, status: 'PENDING_APPROVAL', requestedByAccountId: 200 });
    const confirmed = row(3, 'c', { participantAccountId: 300 });
    it('shows managers every booking', () => {
        expect([waiting, pendingGuest, confirmed].every(m => visibleToViewer(m, { canManage: true }))).toBe(true);
    });
    it('shows members confirmed bookings and only their own pending ones', () => {
        const as = (myAccountId: number) => [waiting, pendingGuest, confirmed].filter(m => visibleToViewer(m, { canManage: false, myAccountId })).map(m => m.reservationId);
        expect(as(100)).toEqual([1, 3]);
        expect(as(200)).toEqual([2, 3]);
        expect(as(999)).toEqual([3]);
        expect(visibleToViewer(waiting, { canManage: false, myReservationIds: new Set([1]) })).toBe(true);
    });
});

describe('roster filters and roles', () => {
    const roster = [row(1, 'a'), row(2, 'b', { participantGender: 'FEMALE' }), row(3, 'c', { participantGender: 'MALE', memberRole: 'CREW_CAPTAIN' })];
    it('filters by gender only when the data is present', () => {
        expect(hasGenderData(roster)).toBe(true);
        expect(hasGenderData([row(1, 'a')])).toBe(false);
        expect(roster.filter(r => matchesGender(r, 'male')).map(r => r.reservationId)).toEqual([3]);
        expect(roster.filter(r => matchesGender(r, 'female')).map(r => r.reservationId)).toEqual([2]);
    });
    it('crowns only captains and managers', () => {
        expect([...roster, row(4, 'd', { memberRole: 'CREW_MANAGER' })].map(leadRole)).toEqual([null, null, 'CREW_CAPTAIN', 'CREW_MANAGER']);
    });
});

describe('visibleRosterFilters', () => {
    const keys = (input: Parameters<typeof visibleRosterFilters>[0]) => visibleRosterFilters(input).map(([key]) => key);
    const plain = [row(1, 'a'), row(2, 'b')];
    it('no longer offers 이용 완료 전, and gives managers the teaching chip only when the crew uses teaching', () => {
        expect(keys({ canManage: true, teachingEnabled: true, members: plain })).toEqual(['all', 'unpaid', 'teaching']);
        expect(keys({ canManage: true, teachingEnabled: false, members: plain })).toEqual(['all', 'unpaid']);
    });
    it('keeps the teaching chip while earlier sign-ups remain after teaching is turned off', () => {
        expect(keys({ canManage: true, teachingEnabled: false, members: [row(1, 'a', { teachingRequested: true })] })).toEqual(['all', 'unpaid', 'teaching']);
    });
    it('shows members only the gender chips, and only with gender data', () => {
        expect(keys({ canManage: false, teachingEnabled: true, members: plain })).toEqual(['all']);
        expect(keys({ canManage: false, teachingEnabled: true, members: [row(1, 'a', { participantGender: 'MALE' })] })).toEqual(['all', 'male', 'female']);
    });
});

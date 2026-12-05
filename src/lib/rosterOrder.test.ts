import { describe, expect, it } from 'vitest';
import type { ReservationBookingResponse } from '../types/api';
import { compareRoster, hasGenderData, leadRole, matchesGender, visibleRosterFilters } from './rosterOrder';

const row = (reservationId: number, participantName: string | null, extra: Partial<ReservationBookingResponse> = {}): ReservationBookingResponse =>
    ({ reservationId, participantName, status: 'CONFIRMED', ...extra });
const roster = [
    row(1, '홍길동'),
    row(2, '김버디', { memberRole: 'CREW_MANAGER', participantGender: 'FEMALE' }),
    row(3, null, { guestId: 9 }),
    row(4, '가나다', { status: 'WAITING', waitlistPosition: 1, memberRole: 'CREW_CAPTAIN' }),
    row(5, '박크루', { memberRole: 'CREW_CAPTAIN', participantGender: 'MALE' }),
];
const names = (sort: Parameters<typeof compareRoster>[0]) => [...roster].sort(compareRoster(sort)).map(r => r.reservationId);

describe('compareRoster', () => {
    it('keeps the existing default and 예약순 orders', () => {
        expect(names('default')).toEqual([1, 2, 3, 5, 4]);
        expect(names('earliest')).toEqual([1, 2, 3, 4, 5]);
    });
    it('sorts by Korean name with unnamed rows last and waiting below confirmed', () => {
        expect(names('name')).toEqual([2, 5, 1, 3, 4]);
    });
    it('puts the captain, then managers first', () => {
        expect(names('managers')).toEqual([5, 2, 1, 3, 4]);
    });
});

describe('roster filters and roles', () => {
    it('filters by gender only when the data is present', () => {
        expect(hasGenderData(roster)).toBe(true);
        expect(hasGenderData([row(1, 'a')])).toBe(false);
        expect(roster.filter(r => matchesGender(r, 'male')).map(r => r.reservationId)).toEqual([5]);
        expect(roster.filter(r => matchesGender(r, 'female')).map(r => r.reservationId)).toEqual([2]);
        expect(roster.filter(r => matchesGender(r, 'all'))).toHaveLength(5);
    });
    it('crowns only captains and managers', () => {
        expect(roster.map(leadRole)).toEqual([null, 'CREW_MANAGER', null, 'CREW_CAPTAIN', 'CREW_CAPTAIN']);
    });
});

describe('visibleRosterFilters', () => {
    const keys = (input: Parameters<typeof visibleRosterFilters>[0]) => visibleRosterFilters(input).map(([key]) => key);
    const plain = [row(1, 'a'), row(2, 'b')];
    it('gives managers the teaching chip only when the crew uses teaching', () => {
        expect(keys({ canManage: true, isPastDay: false, teachingEnabled: true, members: plain })).toEqual(['all', 'unpaid', 'teaching']);
        expect(keys({ canManage: true, isPastDay: false, teachingEnabled: false, members: plain })).toEqual(['all', 'unpaid']);
    });
    it('keeps the teaching chip while earlier sign-ups remain after teaching is turned off', () => {
        expect(keys({ canManage: true, isPastDay: true, teachingEnabled: false, members: [row(1, 'a', { teachingRequested: true })] })).toEqual(['all', 'unpaid', 'incomplete', 'teaching']);
    });
    it('shows members only the gender chips, and only with gender data', () => {
        expect(keys({ canManage: false, isPastDay: true, teachingEnabled: true, members: plain })).toEqual(['all']);
        expect(keys({ canManage: false, isPastDay: false, teachingEnabled: true, members: roster })).toEqual(['all', 'male', 'female']);
    });
});

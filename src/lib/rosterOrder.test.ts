import { describe, expect, it } from 'vitest';
import type { ReservationBookingResponse } from '../types/api';
import { compareRoster, hasGenderData, leadRole, matchesGender } from './rosterOrder';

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

import { describe, expect, it } from 'vitest';
import type { ReservationDayAvailability } from '../types/api';
import { availabilityMessage, bookingModeKey, bookingOutcome, retryDates, canSelectDay, countdownParts, dayBookingState, lateBookingMode, monthGrid, nextOpening, stayPolicyCopy, waitDateFor } from './stayBooking';

const day = (date: string, extra: Partial<ReservationDayAvailability> = {}): ReservationDayAvailability =>
    ({ date, bookable: false, opensAt: null, unavailableReason: null, ...extra });
// 2026-12-05 20:00 KST
const now = Date.UTC(2026, 11, 5, 11, 0);

describe('stayBooking', () => {
    it('classifies nights against their opening time', () => {
        expect(dayBookingState(undefined, now)).toBe('unknown');
        expect(dayBookingState(day('2026-12-20', { bookable: true }), now)).toBe('open');
        expect(dayBookingState(day('2026-12-20', { opensAt: '2026-12-05T20:20:00' }), now)).toBe('opens-soon');
        expect(dayBookingState(day('2026-12-20', { opensAt: '2026-12-05T21:00:00' }), now)).toBe('closed');
        expect(dayBookingState(day('2026-12-20', { opensAt: '2026-12-05T19:59:00' }), now)).toBe('awaiting');
        expect(dayBookingState(day('2026-12-01', { unavailableReason: 'PAST_DATE' }), now)).toBe('closed');
        expect(canSelectDay('opens-soon')).toBe(true);
        expect(canSelectDay('awaiting')).toBe(false);
    });

    it('finds the next opening and the night that decides waiting', () => {
        const availability = {
            '2026-12-19': day('2026-12-19', { opensAt: '2026-12-12T21:00:00' }),
            '2026-12-12': day('2026-12-12', { opensAt: '2026-12-05T21:00:00' }),
            '2026-12-06': day('2026-12-06', { bookable: true }),
        };
        expect(nextOpening(Object.keys(availability), availability, now)).toEqual({ date: '2026-12-12', opensAt: '2026-12-05T21:00:00' });
        expect(waitDateFor(['2026-12-06', '2026-12-19', '2026-12-12'], availability)).toBe('2026-12-19');
        expect(waitDateFor(['2026-12-06'], availability)).toBe('2026-12-06');
    });

    it('prefers review over automatic late booking', () => {
        expect(lateBookingMode([day('a', { bookingMode: 'LATE_AUTO' }), day('b', { bookingMode: 'LATE_REVIEW' })])).toBe('LATE_REVIEW');
        expect(lateBookingMode([day('a', { bookingMode: 'REGULAR' }), undefined])).toBeNull();
        // A second night turning late changes the key even though the selection was already late.
        const agreed = { a: day('a', { bookingMode: 'LATE_REVIEW' }), b: day('b', { bookingMode: 'REGULAR' }) };
        expect(bookingModeKey(['a', 'b'], { ...agreed, b: day('b', { bookingMode: 'LATE_REVIEW' }) })).not.toBe(bookingModeKey(['a', 'b'], agreed));
        expect(bookingModeKey(['a', 'b'], { ...agreed, b: day('b', { bookingMode: null }) })).toBe(bookingModeKey(['a', 'b'], agreed));
    });

    it('words availability like the web notice', () => {
        expect(availabilityMessage({ bookable: true, bookingMode: 'REGULAR' })).toBe('');
        expect(availabilityMessage({ bookable: false, opensAt: '2026-12-12T21:00:00' })).toBe('2026.12.12 21:00 오픈 예정입니다. (한국 시간)');
        expect(availabilityMessage({ bookable: false, unavailableReason: 'BOOKING_CLOSED' })).toBe('신청·취소가 마감되었어요.');
    });

    it('summarises booking results', () => {
        expect(bookingOutcome({ crewId: 1, accountId: 1, results: [
            { date: '2026-12-20', success: true, status: 'CONFIRMED', attempts: 1 },
            { date: '2026-12-21', success: true, status: 'WAITING', attempts: 1 },
        ] }, ['2026-12-20', '2026-12-21'])).toEqual({ tone: 'success', title: '2일 예약 신청을 마쳤어요', body: '확정 1일 · 대기 1일 (자리가 나면 자동 확정 후 알림)', failedDates: [], unknownDates: [] });
        expect(bookingOutcome({ crewId: 1, accountId: 1, results: [{ date: '2026-12-21', success: true, status: 'PENDING_APPROVAL', attempts: 1 }] }, ['2026-12-21']).tone).toBe('waiting');
        expect(bookingOutcome({ crewId: 1, accountId: 1, results: [{ date: '2026-12-21', success: false, attempts: 1 }] }, ['2026-12-21']))
            .toMatchObject({ tone: 'error', body: expect.stringContaining('12/21'), failedDates: ['2026-12-21'] });
    });

    it('never reports nights the server did not answer for as booked', () => {
        const ok = (date: string) => ({ date, success: true, status: 'CONFIRMED', attempts: 1 });
        const no = (date: string) => ({ date, success: false, attempts: 1 });
        // Two nights asked, one answered: the missing night's outcome is unknown, not failed.
        expect(bookingOutcome({ crewId: 1, accountId: 1, results: [ok('2026-12-20')] }, ['2026-12-20', '2026-12-21']))
            .toMatchObject({ tone: 'error', title: '예약 결과를 확인해 주세요', failedDates: [], unknownDates: ['2026-12-21'], body: expect.stringContaining('12/21') });
        expect(bookingOutcome({ crewId: 1, accountId: 1, results: [] }, ['2026-12-20'])).toMatchObject({ tone: 'error', failedDates: [], unknownDates: ['2026-12-20'] });
        // A night answered twice is unknown; a clear failure next to it is still a failure.
        expect(bookingOutcome({ crewId: 1, accountId: 1, results: [ok('2026-12-20'), ok('2026-12-20'), no('2026-12-21')] }, ['2026-12-20', '2026-12-21']))
            .toMatchObject({ tone: 'error', title: '예약 결과를 확인해 주세요', failedDates: ['2026-12-21'], unknownDates: ['2026-12-20'] });
        // An unrelated night makes the answer untrusted, but the requested nights keep their outcomes.
        expect(bookingOutcome({ crewId: 1, accountId: 1, results: [ok('2026-12-20'), ok('2026-12-25')] }, ['2026-12-20']))
            .toMatchObject({ tone: 'error', title: '예약 결과를 확인해 주세요', failedDates: [], unknownDates: [] });
    });

    it("offers unknown nights again only when the member's reservations do not show them", () => {
        const outcome = bookingOutcome({ crewId: 1, accountId: 1, results: [{ date: '2026-12-22', success: false, attempts: 1 }] },
            ['2026-12-20', '2026-12-21', '2026-12-22']);
        expect(retryDates(outcome, new Set(['2026-12-20']))).toEqual(['2026-12-21', '2026-12-22']);
        // Without fresh reservations, unknown nights are not offered (a retry could book one twice).
        expect(retryDates(outcome, null)).toEqual(['2026-12-22']);
    });

    it('shows a per-night reason only when it is Korean', () => {
        const failed = (message: string) => bookingOutcome({ crewId: 1, accountId: 1, results: [{ date: '2026-12-21', success: false, message, attempts: 1 }] }, ['2026-12-21']);
        expect(failed('이미 마감된 날짜예요.').body).toBe('이미 마감된 날짜예요. (12/21)');
        expect(failed('Reservation window is closed').body).not.toContain('Reservation');
    });

    it('words the stay-night rule for the earliest night', () => {
        expect(stayPolicyCopy([])).toBeNull();
        expect(stayPolicyCopy(['2026-12-31', '2026-12-24'])?.example).toBe('12월 24일 밤부터 12월 25일 아침까지 이용한다면, 자정이 지난 뒤 입실해도 12월 24일 1박 예약이 필요해요.');
        expect(stayPolicyCopy(['2026-12-31'])?.example).toContain('1월 1일 아침');
    });

    it('lays out a month from Sunday', () => {
        const grid = monthGrid(2026, 11); // December 2026 starts on a Tuesday
        expect(grid[0]).toEqual([null, null, 1, 2, 3, 4, 5]);
        expect(grid.flat().filter(Boolean)).toHaveLength(31);
        expect(grid.every(week => week.length === 7)).toBe(true);
    });

    it('counts down in days or seconds', () => {
        expect(countdownParts(2 * 86_400_000 + 3 * 3_600_000)).toEqual([[2, '일'], [3, '시간'], [0, '분']]);
        expect(countdownParts(61_000)).toEqual([[0, '시간'], [1, '분'], [1, '초']]);
    });
});

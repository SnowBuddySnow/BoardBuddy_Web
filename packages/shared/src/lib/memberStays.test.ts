import { describe, expect, it } from 'vitest';
import type { MyReservation } from '../types/api';
import { cancelCopy, splitStays, stayDateLabel, stayStatusLabel } from './memberStays';

const stay = (date: string, status: string, extra: Partial<MyReservation> = {}): MyReservation =>
    ({ date, status, reservation_id: Number(date.replace(/-/g, '')), crew_id: 7, teaching: false, ...extra });

describe('memberStays', () => {
    it('splits active stays into upcoming and past around today', () => {
        const { upcoming, past } = splitStays([
            stay('2026-12-24', 'waiting', { waiting_order: 2 }),
            stay('2026-12-17', 'confirmed'),
            stay('2026-12-10', 'confirmed'),
            stay('2026-12-12', 'pending_approval'),
            stay('2026-12-20', 'canceled'),
            stay('not-a-date', 'confirmed'),
        ], '2026-12-17');

        expect(upcoming.map(item => [item.date, item.state])).toEqual([['2026-12-17', 'confirmed'], ['2026-12-24', 'waiting']]);
        expect(past.map(item => item.date)).toEqual(['2026-12-12', '2026-12-10']);
    });

    it('keeps only the date part of timestamped dates', () => {
        expect(splitStays([stay('2026-12-20T00:00:00', 'CONFIRMED')], '2026-12-01').upcoming[0].date).toBe('2026-12-20');
    });

    it('labels dates and statuses in Korean', () => {
        expect(stayDateLabel('2026-12-19')).toBe('12월 19일 (토)');
        expect(stayStatusLabel({ state: 'confirmed' })).toBe('예약 확정');
        expect(stayStatusLabel({ state: 'pending_approval' })).toBe('승인 대기');
        expect(stayStatusLabel({ state: 'waiting', waiting_order: 3 })).toBe('대기 3번');
        expect(stayStatusLabel({ state: 'waiting', waiting_order: null })).toBe('예약 대기');
    });

    it('says 신청 취소 for late applications', () => {
        expect(cancelCopy('pending_approval').action).toBe('신청 취소');
        expect(cancelCopy('waiting').action).toBe('대기 취소');
        expect(cancelCopy('confirmed').action).toBe('예약 취소');
    });
});

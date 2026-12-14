import { afterEach, describe, expect, it, vi } from 'vitest';
import { guestClient, reserveSeasonGuest } from './seasonGuest';

describe('guest reservation result contract', () => {
    afterEach(() => vi.restoreAllMocks());
    it('submits only proof, dates and stay consent with the invitation ticket', async () => {
        const results = [{ date: '2026-12-14', success: true, status: 'CONFIRMED', reservationCode: 'RE-1' }];
        const post = vi.spyOn(guestClient, 'post').mockResolvedValue({ data: { data: results } });
        expect(await reserveSeasonGuest('proof', ['2026-12-14'], 'ticket')).toEqual(results);
        expect(post).toHaveBeenCalledWith('/public/season-guests/reservations', { bookingToken: 'proof', dates: ['2026-12-14'], stayPolicyVersion: 1 }, { headers: { 'X-Admission-Ticket': 'ticket' } });
    });
    it.each([[], null, [{ date: '2026-12-15', success: false }], [{ date: '2026-12-14', success: true }], [{ date: '2026-12-14', success: false }, { date: '2026-12-14', success: false }]])('rejects an incomplete or mismatched result: %j', async results => {
        vi.spyOn(guestClient, 'post').mockResolvedValue({ data: { data: results } });
        await expect(reserveSeasonGuest('proof', ['2026-12-14'], null)).rejects.toThrow('예약 결과를 확인할 수 없어요');
    });
});

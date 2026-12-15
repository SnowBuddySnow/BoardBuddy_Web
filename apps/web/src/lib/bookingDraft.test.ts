// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { readBookingDraft, saveBookingDraft } from './bookingDraft';

describe('crew calendar booking draft (Web #73)', () => {
    beforeEach(() => sessionStorage.clear());
    it('restores the month, day and consent saved in this tab', () => {
        saveBookingDraft({ month: '2026-12-01', day: 5, policyDate: '2026-12-05' }, 1_000);
        expect(readBookingDraft(1_000 + 60_000)).toEqual({ month: '2026-12-01', day: 5, policyDate: '2026-12-05' });
    });
    it('drops drafts older than 30 minutes', () => {
        saveBookingDraft({ month: '2026-12-01', day: 5, policyDate: '' }, 0);
        expect(readBookingDraft(31 * 60 * 1000)).toBeNull();
    });
    it('ignores malformed storage', () => {
        sessionStorage.setItem('boardbuddy.crewCalendarDraft', '{"month":"oops","savedAt":1}');
        expect(readBookingDraft(2)).toBeNull();
        sessionStorage.setItem('boardbuddy.crewCalendarDraft', 'not json');
        expect(readBookingDraft(2)).toBeNull();
    });
});

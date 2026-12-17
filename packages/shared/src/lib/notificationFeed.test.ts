import { describe, expect, it } from 'vitest';
import { groupNotifications, notificationGroupLabel, notificationSenderLabel, notificationStayDate } from './notificationFeed';

const now = new Date(2026, 11, 17, 15, 0);
const at = (day: number, hour = 9) => new Date(2026, 11, day, hour).toISOString();

describe('notificationFeed', () => {
    it('groups by local day', () => {
        expect(notificationGroupLabel(at(17), now)).toBe('오늘');
        expect(notificationGroupLabel(at(16, 23), now)).toBe('어제');
        expect(notificationGroupLabel(at(11), now)).toBe('이번 주');
        expect(notificationGroupLabel(at(10), now)).toBe('이전');
    });

    it('orders groups and drops empty ones', () => {
        const groups = groupNotifications([{ publishedAt: at(1) }, { publishedAt: at(17) }, { publishedAt: at(17, 8) }], now);
        expect(groups.map(group => [group.label, group.items.length])).toEqual([['오늘', 2], ['이전', 1]]);
    });

    it('names the sender', () => {
        expect(notificationSenderLabel({ senderType: 'MANAGER' })).toBe('크루 매니저');
        expect(notificationSenderLabel({ senderType: 'DEVELOPER' })).toBe('BoardBuddy');
        expect(notificationSenderLabel({ senderType: 'SYSTEM' })).toBe('시스템');
    });

    it('finds the stay a calendar link points at', () => {
        expect(notificationStayDate({ actionUrl: '?view=my_reservations&date=2026-12-24', contextDate: null })).toBe('2026-12-24');
        expect(notificationStayDate({ actionUrl: '?view=my_reservations', contextDate: '2026-12-20' })).toBe('2026-12-20');
        expect(notificationStayDate({ actionUrl: '?view=my_reservations&date=bad', contextDate: null })).toBeUndefined();
        expect(notificationStayDate({ actionUrl: '?view=onboarding', contextDate: '2026-12-20' })).toBeNull();
        expect(notificationStayDate({ actionUrl: null })).toBeNull();
    });
});

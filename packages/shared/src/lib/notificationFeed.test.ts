import { describe, expect, it } from 'vitest';
import { groupNotifications, notificationGroupLabel, notificationSenderLabel, notificationDestination, notificationStayDate, notificationTimeLabel } from './notificationFeed';
import { kstToDate } from './kstTime';

// The server's offset-free Korean wall-clock times.
const now = kstToDate('2026-12-17T15:00:00');
const at = (day: number, hour = 9) => `2026-12-${String(day).padStart(2, '0')}T${String(hour).padStart(2, '0')}:00:00`;

describe('notificationFeed', () => {
    it('groups and labels by the Korean day whatever the device time zone', () => {
        // 00:30 on the 17th in Korea is still the 16th in UTC and most of the world.
        expect(notificationGroupLabel('2026-12-17T00:30:00', now)).toBe('오늘');
        expect(notificationGroupLabel('2026-12-16T23:30:00', now)).toBe('어제');
        expect(notificationTimeLabel('2026-12-17T00:30:00', now)).toContain('12:30');
    });

    it('groups by day', () => {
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

describe('notificationDestination', () => {
    const web = 'https://boardbuddy.example/';
    const at = (actionUrl: string | null) => notificationDestination({ actionUrl, contextDate: null }, web);

    it('keeps stay links in the app and sends other relative links to the web', () => {
        expect(at('?view=my_reservations&date=2026-12-24')).toEqual({ kind: 'stays', date: '2026-12-24' });
        expect(at('?view=my_reservations')).toEqual({ kind: 'stays' });
        expect(at('?view=operations_center')).toEqual({ kind: 'web', url: 'https://boardbuddy.example/?view=operations_center' });
        expect(at('?view=onboarding&step=2')).toEqual({ kind: 'web', url: 'https://boardbuddy.example/?view=onboarding&step=2' });
    });

    it('names the host of any other site and refuses links that are not plain HTTPS', () => {
        expect(at('https://BoardBuddy.example/?view=season_house_settings')).toEqual({ kind: 'web', url: 'https://BoardBuddy.example/?view=season_house_settings' });
        expect(at('https://forms.example.org/a?b=c')).toEqual({ kind: 'external', url: 'https://forms.example.org/a?b=c', host: 'forms.example.org' });
        expect(at('https://boardbuddy.example@evil.example/')).toBeNull();
        expect(at('http://forms.example.org/')).toBeNull();
        expect(at('javascript:alert(1)')).toBeNull();
        expect(at('?view=x"><script>')).toBeNull();
        expect(at(null)).toBeNull();
    });
});

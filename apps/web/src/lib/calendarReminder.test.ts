import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildCalendarEntry, eventEntry, googleCalendarUrl, openingReminderEntry, siteOrigin, stayEntry, toUtcStamp } from './calendarReminder';

const params = (url: string) => Object.fromEntries(new URL(url).searchParams);

describe('google calendar links', () => {
    it('converts Korea time to UTC for a timed opening reminder', () => {
        const p = params(googleCalendarUrl(openingReminderEntry({ opensAt: '2026-12-09T20:00:00', stayDate: '2026-12-14', crewName: 'KUSBF' })));
        expect(p).toMatchObject({ action: 'TEMPLATE', text: 'KUSBF 시즌방 12/14 예약 오픈', dates: '20261209T110000Z/20261209T110000Z', ctz: 'Asia/Seoul' });
    });
    it('books a stay as an all-day entry ending the next day, across month ends', () => {
        expect(params(googleCalendarUrl(stayEntry({ stayDate: '2026-12-31' }))).dates).toBe('20261231/20270101');
        const ics = buildCalendarEntry(stayEntry({ stayDate: '2026-12-31' }));
        expect(ics).toContain('DTSTART;VALUE=DATE:20261231');
        expect(ics).toContain('DTEND;VALUE=DATE:20270101');
    });
    it('defaults an event without an end time to one hour and joins the location', () => {
        const entry = eventEntry({ id: 7, title: '야간 보딩', startsAt: '2027-01-10T19:00:00', locationName: '휘닉스파크', locationAddress: '평창' })!;
        const p = params(googleCalendarUrl(entry));
        expect(p.dates).toBe('20270110T100000Z/20270110T110000Z');
        expect(p.location).toBe('휘닉스파크 평창');
    });
    it('honours an explicit offset and escapes ics text', () => {
        expect(toUtcStamp('2027-01-10T19:00:00+09:00')).toBe('20270110T100000Z');
        const ics = buildCalendarEntry(eventEntry({ id: 1, title: 'MT; 1박, 2일', startsAt: '2027-01-10T19:00:00', endsAt: '2027-01-11T12:00:00' })!);
        expect(ics).toContain('SUMMARY:MT\\; 1박\\, 2일');
        expect(ics).toContain('DTEND:20270111T030000Z');
    });
    it('skips events whose start time cannot be read', () => {
        expect(eventEntry({ id: 2, title: 'x', startsAt: 'not-a-date' })).toBeNull();
    });
    it('keeps the 10-minute alarm on the opening reminder ics', () => {
        expect(buildCalendarEntry(openingReminderEntry({ opensAt: '2026-12-09T20:00:00', stayDate: '2026-12-14' }))).toContain('TRIGGER:-PT10M');
    });
});

describe('calendar links follow the current site', () => {
    afterEach(() => vi.unstubAllGlobals());

    it('keeps staging links on staging and falls back to production elsewhere', () => {
        vi.stubGlobal('location', { origin: 'https://stg.boardbuddy.kr' });
        expect(siteOrigin()).toBe('https://stg.boardbuddy.kr');
        expect(stayEntry({ stayDate: '2026-12-20' }).details).toContain('https://stg.boardbuddy.kr');
        vi.stubGlobal('location', { origin: 'http://localhost:5173' });
        expect(siteOrigin()).toBe('https://www.boardbuddy.kr');
        vi.stubGlobal('location', { origin: 'https://boardbuddy.kr.evil.example' });
        expect(siteOrigin()).toBe('https://www.boardbuddy.kr');
    });
});

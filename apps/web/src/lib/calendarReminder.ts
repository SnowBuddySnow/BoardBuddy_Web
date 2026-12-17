/**
 * Builds an .ics file so the phone's own calendar can remind the member before a booking
 * window opens. A web page cannot push notifications while it is closed, but the device
 * calendar can, without any server work. `opensAt` is the API's Korea-time local timestamp.
 */
const pad = (n: number) => String(n).padStart(2, '0');

/** Links in calendar entries go back to the site the member is using, so staging stays on staging. */
export function siteOrigin(): string {
    const origin = globalThis.location?.origin ?? '';
    return /^https:\/\/([a-z0-9-]+\.)*boardbuddy\.kr$/.test(origin) ? origin : 'https://www.boardbuddy.kr';
}

const formatUtc = (utc: Date) =>
    `${utc.getUTCFullYear()}${pad(utc.getUTCMonth() + 1)}${pad(utc.getUTCDate())}T${pad(utc.getUTCHours())}${pad(utc.getUTCMinutes())}${pad(utc.getUTCSeconds())}Z`;

/** Korea-time local timestamp ("2026-12-05T21:00:00") as an absolute Date. */
export function kstToDate(kstLocal: string): Date {
    // Some APIs (events) may send an explicit offset; honour it instead of assuming KST.
    if (/(?:[zZ]|[+-]\d{2}:?\d{2})$/.test(kstLocal)) return new Date(kstLocal);
    const [date, time = '00:00:00'] = kstLocal.split('T');
    const [y, mo, d] = date.split('-').map(Number);
    const [h, mi, s = 0] = time.split(':').map(Number);
    return new Date(Date.UTC(y, mo - 1, d, h - 9, mi, Math.floor(s)));
}

export const toUtcStamp = (kstLocal: string) => formatUtc(kstToDate(kstLocal));

/** A calendar entry: timed (KST local "YYYY-MM-DDTHH:mm[:ss]") or all-day ("YYYY-MM-DD", end exclusive). */
export type CalendarEntry = {
    title: string;
    details?: string;
    location?: string;
    uid: string;
    /** Minutes before start for a reminder (ics only; Google uses the user's default). */
    alarmMinutes?: number;
} & ({ allDay?: false; start: string; end?: string } | { allDay: true; start: string; end: string });

const dateStamp = (key: string) => key.slice(0, 10).replace(/-/g, '');
const range = (entry: CalendarEntry) => entry.allDay
    ? [dateStamp(entry.start), dateStamp(entry.end)]
    : [toUtcStamp(entry.start), toUtcStamp(entry.end ?? entry.start)];

/** Google Calendar's "create event" page, prefilled. Opens in the browser or the Google Calendar app. */
export function googleCalendarUrl(entry: CalendarEntry): string {
    const [start, end] = range(entry);
    const params = new URLSearchParams({ action: 'TEMPLATE', text: entry.title, dates: `${start}/${end}`, ctz: 'Asia/Seoul' });
    if (entry.details) params.set('details', entry.details);
    if (entry.location) params.set('location', entry.location);
    return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

const escapeIcs = (text: string) => text.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');

/** The same entry as an .ics file for Apple/Samsung/Outlook calendars. */
export function buildCalendarEntry(entry: CalendarEntry): string {
    const [start, end] = range(entry);
    const when = entry.allDay ? [`DTSTART;VALUE=DATE:${start}`, `DTEND;VALUE=DATE:${end}`] : [`DTSTART:${start}`, `DTEND:${end}`];
    return [
        'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//BoardBuddy//Calendar//KO', 'CALSCALE:GREGORIAN',
        'BEGIN:VEVENT',
        `UID:${entry.uid}@boardbuddy`,
        `DTSTAMP:${formatUtc(new Date())}`,
        ...when,
        `SUMMARY:${escapeIcs(entry.title)}`,
        ...(entry.details ? [`DESCRIPTION:${escapeIcs(entry.details)}`] : []),
        ...(entry.location ? [`LOCATION:${escapeIcs(entry.location)}`] : []),
        ...(entry.alarmMinutes != null ? ['BEGIN:VALARM', 'ACTION:DISPLAY', `TRIGGER:-PT${entry.alarmMinutes}M`, `DESCRIPTION:${escapeIcs(entry.title)}`, 'END:VALARM'] : []),
        'END:VEVENT', 'END:VCALENDAR',
    ].join('\r\n');
}

export function downloadCalendarEntry(entry: CalendarEntry, filename: string) {
    const blob = new Blob([buildCalendarEntry(entry)], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** The opening reminder as a calendar entry, shared by the .ics download and the Google link. */
export function openingReminderEntry({ opensAt, stayDate, crewName }: { opensAt: string; stayDate: string; crewName?: string }): CalendarEntry {
    const [, m, d] = stayDate.split('-').map(Number);
    return { title: `${crewName ? `${crewName} ` : ''}시즌방 ${m}/${d} 예약 오픈`, details: `BoardBuddy에서 예약이 열려요. ${siteOrigin()}`, start: opensAt, uid: `boardbuddy-open-${stayDate}-${toUtcStamp(opensAt)}`, alarmMinutes: 10 };
}

/** A season-house night: all day on the stay date (check-out is the next morning). */
export function stayEntry({ stayDate, crewName, houseName }: { stayDate: string; crewName?: string; houseName?: string }): CalendarEntry {
    const [y, m, d] = stayDate.split('-').map(Number);
    const next = new Date(Date.UTC(y, m - 1, d + 1));
    const end = `${next.getUTCFullYear()}-${pad(next.getUTCMonth() + 1)}-${pad(next.getUTCDate())}`;
    return { allDay: true, start: stayDate, end, title: `${crewName ? `${crewName} ` : ''}${houseName ?? '시즌방'} 숙박`, details: `${m}/${d} 밤 숙박 · 다음 날 퇴실\nBoardBuddy 나의 달력: ${siteOrigin()}`, location: houseName, uid: `boardbuddy-stay-${stayDate}` };
}

/** A crew event. Without an end time it is booked as one hour so calendars show a block, not a dot. */
export function eventEntry(event: { id: number; title: string; startsAt: string; endsAt?: string | null; locationName?: string | null; locationAddress?: string | null }): CalendarEntry | null {
    const startsAt = kstToDate(event.startsAt);
    if (Number.isNaN(startsAt.getTime()) || (event.endsAt && Number.isNaN(kstToDate(event.endsAt).getTime()))) return null;
    const end = event.endsAt || new Date(startsAt.getTime() + 3_600_000).toISOString();
    const location = [event.locationName, event.locationAddress].filter(Boolean).join(' ') || undefined;
    return { title: event.title, start: event.startsAt, end, location, details: `BoardBuddy 이벤트: ${siteOrigin()}/?view=event_detail&eventId=${event.id}`, uid: `boardbuddy-event-${event.id}` };
}

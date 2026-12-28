import type { ReservationCreateResponse, ReservationDayAvailability, ReservationResultResponse } from '../types/api';
import { userFacingMessage } from './apiError';
import { PRE_OPEN_WAIT_MS } from './eventDateTime';
import { kstToDate } from './kstTime';
import { parseStayDate } from './stayDate';

export type BookingMode = 'REGULAR' | 'LATE_AUTO' | 'LATE_REVIEW';
export interface AvailabilityNotice { bookable?: boolean; opensAt?: string | null; unavailableReason?: string | null; bookingMode?: BookingMode | null }

/** What the server's answer for a night means for the member, in their words. Empty when there is nothing to say. */
export function availabilityMessage(value?: AvailabilityNotice): string {
    if (!value) return '예약 가능 여부를 확인하고 있어요.';
    if (value.bookable) return value.bookingMode === 'LATE_AUTO' ? '신청은 마감됐지만 남은 자리에 추가로 신청할 수 있어요. 바로 확정되며, 취소는 운영진에게 문의해 주세요.'
        : value.bookingMode === 'LATE_REVIEW' ? '신청은 마감됐지만 남은 자리에 추가 신청을 받고 있어요. 운영진이 승인하면 확정돼요.' : '';
    if (value.unavailableReason === 'BOOKING_CLOSED') return '신청·취소가 마감되었어요.';
    if (value.unavailableReason === 'LATE_CAPACITY_FULL') return '마감 후 남은 자리가 모두 찼어요.';
    if (value.unavailableReason === 'SAME_DAY_BOOKING_CLOSED') return '숙박 당일에는 추가 신청을 받지 않아요.';
    if (value.opensAt) { const [date, time] = value.opensAt.split('T'); return `${date.replace(/-/g, '.')} ${time.slice(0, 5)} 오픈 예정입니다. (한국 시간)`; }
    return value.unavailableReason === 'PAST_DATE' ? '지난 날짜는 예약할 수 없어요.' : value.unavailableReason === 'CREW_CLOSED' ? '크루 예약 접수가 닫혀 있어요.' : '아직 예약할 수 없는 날짜예요. 크루 오픈 일정을 확인해 주세요.';
}

/** When a night opens (epoch ms), or null when it is open, closed for good, or not known yet. */
export function opensAtMs(day?: ReservationDayAvailability): number | null {
    return day && !day.bookable && day.opensAt ? kstToDate(day.opensAt).getTime() : null;
}

/**
 * - `open`: bookable now.
 * - `opens-soon`: inside the pre-opening waiting window; selecting it waits in the waiting room.
 * - `awaiting`: its opening has passed but the answer on screen predates it; reload before booking.
 * - `closed`: not bookable (past, full, not open yet, crew closed).
 * - `unknown`: the server has not answered for this night yet.
 */
export type DayBookingState = 'open' | 'opens-soon' | 'awaiting' | 'closed' | 'unknown';

export function dayBookingState(day: ReservationDayAvailability | undefined, now = Date.now()): DayBookingState {
    if (!day) return 'unknown';
    if (day.bookable) return 'open';
    const at = opensAtMs(day);
    if (at == null) return 'closed';
    if (at <= now) return 'awaiting';
    return at - now <= PRE_OPEN_WAIT_MS ? 'opens-soon' : 'closed';
}

export const canSelectDay = (state: DayBookingState) => state === 'open' || state === 'opens-soon';

/** The earliest night in `dates` that opens later (not yet in its waiting window or open), for the countdown. */
export function nextOpening(dates: string[], availability: Record<string, ReservationDayAvailability>, now = Date.now()): { date: string; opensAt: string } | null {
    for (const date of [...dates].sort()) {
        const day = availability[date];
        const at = opensAtMs(day);
        if (day?.opensAt && at != null && at > now) return { date, opensAt: day.opensAt };
    }
    return null;
}

/** The late-booking mode that applies to a selection, if any night in it is past its deadline. */
export function lateBookingMode(selected: (ReservationDayAvailability | undefined)[]): 'LATE_REVIEW' | 'LATE_AUTO' | null {
    const modes = selected.map(day => day?.bookingMode);
    return modes.includes('LATE_REVIEW') ? 'LATE_REVIEW' : modes.includes('LATE_AUTO') ? 'LATE_AUTO' : null;
}

/** Each night with the mode it would be booked under. It changes when any one night passes its deadline. */
export function bookingModeKey(dates: string[], availability: Record<string, ReservationDayAvailability> | undefined): string {
    return dates.map(date => `${date}:${availability?.[date]?.bookingMode ?? 'REGULAR'}`).join(',');
}

/** The night that opens last decides whether the member waits before opening. */
export function waitDateFor(dates: string[], availability: Record<string, ReservationDayAvailability>): string {
    return [...dates].sort((a, b) => (opensAtMs(availability[b]) ?? 0) - (opensAtMs(availability[a]) ?? 0))[0] ?? dates[0];
}

export interface BookingOutcome {
    tone: 'success' | 'waiting' | 'error';
    title: string;
    body: string;
    /** Requested nights the server said it did not book, to keep selected for another try. */
    failedDates: string[];
    /**
     * Requested nights whose outcome the answer does not settle (missing, or answered twice). Check the
     * member's reservations ({@link retryDates}) before offering them again.
     */
    unknownDates: string[];
}

const monthDay = (date: string) => date.slice(5).replace('-', '/');

/**
 * Summarises a booking response for both the app and the web. Each requested night is booked (the
 * server answered it once, successfully), failed (answered once, unsuccessfully) or unknown (missing,
 * or answered more than once). An answer for a night nobody asked for makes the whole response
 * untrusted as a success.
 */
export function bookingOutcome(result: ReservationCreateResponse, requested: string[]): BookingOutcome {
    const wanted = new Set(requested);
    const answers = new Map<string, ReservationResultResponse[]>();
    let unrelated = false;
    for (const item of result.results ?? []) {
        const date = typeof item.date === 'string' ? item.date.slice(0, 10) : '';
        if (!wanted.has(date)) unrelated = true;
        else answers.set(date, [...(answers.get(date) ?? []), item]);
    }
    const nights = [...wanted].sort();
    const answerFor = (date: string) => {
        const list = answers.get(date);
        return list?.length === 1 ? list[0] : undefined;
    };
    const unknownDates = nights.filter(date => !answerFor(date));
    const booked = nights.flatMap(date => { const item = answerFor(date); return item?.success ? [item] : []; });
    const failedDates = nights.filter(date => { const item = answerFor(date); return item !== undefined && !item.success; });

    if (unknownDates.length || unrelated) {
        return {
            tone: 'error',
            title: '예약 결과를 확인해 주세요',
            body: [
                unknownDates.length
                    ? `일부 날짜의 신청 결과를 확인하지 못했어요. (${unknownDates.map(monthDay).join(', ')})`
                    : '신청 결과를 확인하지 못했어요.',
                failedDates.length ? `예약하지 못한 날짜: ${failedDates.map(monthDay).join(', ')}.` : '',
                '나의 시즌방에서 예약 상태를 확인한 뒤 필요하면 다시 신청해 주세요.',
            ].filter(Boolean).join(' '),
            failedDates,
            unknownDates,
        };
    }
    if (failedDates.length || !booked.length) {
        // Per-night server messages can be English (reservation window rules); only Korean is shown.
        const reason = failedDates.map(date => userFacingMessage(answerFor(date)?.message)).find(Boolean);
        const missed = `(${failedDates.map(monthDay).join(', ')})`;
        return {
            tone: 'error',
            title: '예약하지 못한 날짜가 있어요',
            body: [
                reason ? `${reason} ${missed}` : `아직 오픈되지 않은 날짜는 크루 달력에서 오픈 시각을 확인해 주세요. ${missed}`,
                booked.length ? `나머지 ${booked.length}일은 신청을 마쳤어요.` : '',
            ].filter(Boolean).join(' '),
            failedDates,
            unknownDates: [],
        };
    }
    const waiting = booked.filter(item => item.status === 'WAITING').length;
    const pending = booked.filter(item => item.status === 'PENDING_APPROVAL').length;
    const confirmed = booked.length - waiting - pending;
    return {
        tone: (waiting || pending) && !confirmed ? 'waiting' : 'success',
        title: `${booked.length}일 예약 신청을 마쳤어요`,
        body: [confirmed ? `확정 ${confirmed}일` : '', pending ? `승인 대기 ${pending}일 (운영진 확인 후 확정)` : '', waiting ? `대기 ${waiting}일 (자리가 나면 자동 확정 후 알림)` : ''].filter(Boolean).join(' · '),
        failedDates: [],
        unknownDates: [],
    };
}

/**
 * The nights to keep selected after a booking: the failed ones, plus unknown ones the member's current
 * reservations do not show. Without fresh reservations (null) unknown nights are not offered again, so
 * a retry cannot book a night twice.
 */
export function retryDates(outcome: BookingOutcome, reservedDates: ReadonlySet<string> | null): string[] {
    const unresolved = reservedDates ? outcome.unknownDates.filter(date => !reservedDates.has(date)) : [];
    return [...outcome.failedDates, ...unresolved].sort();
}

/** The stay-night rule the member agrees to before booking, worded for the earliest selected night. */
export function stayPolicyCopy(dates: string[]): { title: string; example: string; rule: string; agree: string } | null {
    const date = [...dates].sort()[0];
    if (!date) return null;
    const night = parseStayDate(date);
    const morning = parseStayDate(date);
    morning.setDate(morning.getDate() + 1);
    const label = `${night.getMonth() + 1}월 ${night.getDate()}일`;
    return {
        title: '밤을 보내는 날짜로 예약해 주세요.',
        example: `${label} 밤부터 ${morning.getMonth() + 1}월 ${morning.getDate()}일 아침까지 이용한다면, 자정이 지난 뒤 입실해도 ${label} 1박 예약이 필요해요.`,
        rule: '예약 없이 이용할 수 없어요. 입실 시각이 아닌 숙박하는 밤을 기준으로 신청해 주세요.',
        agree: '숙박일 기준을 확인하고 동의합니다.',
    };
}

/** Weeks of a month for a calendar grid starting on Sunday; null pads days outside the month. */
export function monthGrid(year: number, monthIndex: number): (number | null)[][] {
    const first = new Date(year, monthIndex, 1).getDay();
    const days = new Date(year, monthIndex + 1, 0).getDate();
    const cells: (number | null)[] = [...Array(first).fill(null), ...Array.from({ length: days }, (_, index) => index + 1)];
    while (cells.length % 7) cells.push(null);
    const weeks: (number | null)[][] = [];
    for (let index = 0; index < cells.length; index += 7) weeks.push(cells.slice(index, index + 7));
    return weeks;
}

/** Countdown units: days, hours and minutes when more than a day is left, otherwise hours, minutes and seconds. */
export function countdownParts(leftMs: number): [number, string][] {
    const left = Math.max(0, leftMs);
    const days = Math.floor(left / 86_400_000);
    const hours = Math.floor((left % 86_400_000) / 3_600_000);
    const minutes = Math.floor((left % 3_600_000) / 60_000);
    const seconds = Math.floor((left % 60_000) / 1000);
    return days > 0 ? [[days, '일'], [hours, '시간'], [minutes, '분']] : [[hours, '시간'], [minutes, '분'], [seconds, '초']];
}

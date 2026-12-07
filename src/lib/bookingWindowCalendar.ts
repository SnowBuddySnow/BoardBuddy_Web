import { addStayDays, kstWallLabel, stayLabel, weekStartKey } from './stayDate';
import type { CancelCutoffMode, DayOfWeek, PolicyWindow } from '../services/seasonHouseMatrix';

const DAYS: DayOfWeek[] = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'];
/** Six weeks fits a phone screen and a chat image; longer ranges are summarised in the caption. */
const MAX_WEEKS = 6;

export interface CutoffRule {
  mode: CancelCutoffMode;
  /** Stay-date mode: days relative to the night (-7…1). */
  dayOffset: number;
  /** Week modes: weekday of the week before the stay week. */
  dayOfWeek: DayOfWeek;
  /** "HH:mm" in KST. */
  time: string;
}

export type BookingMark = 'open' | 'first' | 'last' | 'close';

export interface BookingCalendarCell {
  date: string;
  inRange: boolean;
  marks: BookingMark[];
}

export interface BookingWindowCalendarModel {
  /** KST wall time "YYYY-MM-DDTHH:mm…" when booking opens, or null when always open. */
  opensAt: string | null;
  startsOn: string;
  endsOn: string | null;
  /** KST wall time when the last night can no longer be booked/cancelled. */
  closesAt: string | null;
  /** True when sign-up and cancel close together (BOOKING_PERIOD). */
  closesSignup: boolean;
  weeks: BookingCalendarCell[][];
  /** The range continues beyond the drawn weeks. */
  truncated: boolean;
}

/** Cutoff for one stay night, mirroring the server's rule (KST wall time "YYYY-MM-DDTHH:mm"). */
export function cutoffFor(stayDate: string, rule: CutoffRule): string {
  const time = rule.time.slice(0, 5);
  if (rule.mode === 'STAY_DATE') return `${addStayDays(stayDate, rule.dayOffset)}T${time}`;
  const previousMonday = addStayDays(weekStartKey(stayDate), -7);
  return `${addStayDays(previousMonday, DAYS.indexOf(rule.dayOfWeek))}T${time}`;
}

export function buildBookingWindowCalendar(range: PolicyWindow, rule: CutoffRule): BookingWindowCalendarModel {
  const openDay = range.opensAt?.slice(0, 10) ?? null;
  const closesAt = range.endsOn ? cutoffFor(range.endsOn, rule) : null;
  const closeDay = closesAt?.slice(0, 10) ?? null;
  const marked = [openDay, range.startsOn, range.endsOn, closeDay].filter((d): d is string => Boolean(d)).sort();
  // Start early enough to show the open date and the cutoff when either falls up to four weeks before
  // the first night. Each is checked on its own: an always-open policy has no open date but can still
  // close the week before (PREVIOUS_WEEK / BOOKING_PERIOD).
  const reach = addStayDays(range.startsOn, -28);
  const earliest = [openDay, closeDay].filter((d): d is string => Boolean(d) && d! >= reach && d! < range.startsOn).sort()[0] ?? range.startsOn;
  const start = weekStartKey(earliest);
  const latest = marked[marked.length - 1];
  const lastNeeded = range.endsOn ? latest : addStayDays(range.startsOn, 13);
  const weeksNeeded = Math.floor(daysBetween(start, lastNeeded) / 7) + 1;
  const weekCount = Math.min(Math.max(weeksNeeded, 2), MAX_WEEKS);
  const weeks: BookingCalendarCell[][] = [];
  for (let w = 0; w < weekCount; w += 1) {
    weeks.push(Array.from({ length: 7 }, (_, d) => {
      const date = addStayDays(start, w * 7 + d);
      const marks: BookingMark[] = [];
      if (date === openDay) marks.push('open');
      if (date === range.startsOn) marks.push('first');
      if (date === range.endsOn) marks.push('last');
      if (date === closeDay) marks.push('close');
      return { date, inRange: date >= range.startsOn && (!range.endsOn || date <= range.endsOn), marks };
    }));
  }
  return {
    opensAt: range.opensAt,
    startsOn: range.startsOn,
    endsOn: range.endsOn,
    closesAt,
    closesSignup: rule.mode === 'BOOKING_PERIOD',
    weeks,
    // Also flag an open date or cutoff left off the drawing (more than four weeks earlier).
    truncated: !range.endsOn || weeksNeeded > MAX_WEEKS || [openDay, closeDay].some(d => d != null && d < start),
  };
}

function daysBetween(from: string, to: string) {
  const [a, b] = [from, to].map(key => { const [y, m, d] = key.split('-').map(Number); return Date.UTC(y, m - 1, d); });
  return Math.round((b - a) / 86_400_000);
}

const closeWord = (m: BookingWindowCalendarModel) => (m.closesSignup ? '신청·취소 마감' : '취소 마감');

/** One-line summary shared by the screen, the image caption and screen readers. */
export function bookingWindowSummary(m: BookingWindowCalendarModel) {
  return [
    m.opensAt ? `예약 시작 ${kstWallLabel(m.opensAt)}` : '예약 시작 매일 상시',
    `예약 가능 일자 ${stayLabel(m.startsOn)}${m.endsOn ? ` ~ ${stayLabel(m.endsOn)}` : ' 이후 제한 없음'}`,
    m.endsOn ? `예약 끝 ${stayLabel(m.endsOn)} 숙박까지` : null,
    // Its own line so a phone never breaks the cutoff date in the middle.
    m.endsOn && m.closesAt ? `${closeWord(m)} ${kstWallLabel(m.closesAt)}` : null,
  ].filter(Boolean) as string[];
}

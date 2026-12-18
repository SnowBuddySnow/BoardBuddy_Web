import { kstDateKey } from './stayDate';

/**
 * Reservation season: October 1 – March 31 (same rule as the server's automatic pass period).
 * January–March belong to the season that began the previous October; from April the calendar
 * shows the coming season.
 */
export function getReservationSeason(now = new Date()) {
    const startYear = now.getMonth() < 3 ? now.getFullYear() - 1 : now.getFullYear();
    const start = new Date(startYear, 9, 1);
    const end = new Date(startYear + 1, 2, 31);
    const initialDate = now < start ? start : now > end ? end : new Date(now);
    return { start, end, initialDate };
}

/**
 * Whether season-house features run now: October through March on the Korean calendar, the same
 * window as the web.
 */
export function inReservationSeason(now: number = Date.now()): boolean {
    const month = Number(kstDateKey(now).slice(5, 7));
    return month >= 10 || month <= 3;
}

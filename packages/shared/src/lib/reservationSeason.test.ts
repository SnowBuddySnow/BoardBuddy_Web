import { describe, expect, it } from 'vitest';
import { getReservationSeason, inReservationSeason } from './reservationSeason';

describe('reservation season calendar', () => {
    it.each([
        [new Date(2026, 10, 10), 2026, 10],
        [new Date(2027, 0, 10), 2026, 0],
        [new Date(2027, 2, 31), 2026, 2],
        [new Date(2027, 3, 1), 2027, 9],
        [new Date(2027, 4, 31), 2027, 9],
        [new Date(2027, 5, 1), 2027, 9],
        [new Date(2027, 8, 30), 2027, 9],
        [new Date(2027, 9, 1), 2027, 9],
    ])('opens the current or upcoming winter for %s', (date, year, month) => {
        const season = getReservationSeason(date);
        expect(season.start).toEqual(new Date(year, 9, 1));
        expect(season.end).toEqual(new Date(year + 1, 2, 31));
        expect(season.initialDate.getMonth()).toBe(month);
        expect(season.initialDate >= season.start && season.initialDate <= season.end).toBe(true);
    });

    it('switches seasons on the Korean calendar', () => {
        // March 31 15:00 UTC is already April 1 in Korea: the coming season is shown.
        // March 31 15:00 UTC is already April 1 in Korea; September 30 15:00 UTC is October 1.
        expect(inReservationSeason(Date.parse('2027-03-31T14:59:59Z'))).toBe(true);
        expect(inReservationSeason(Date.parse('2027-03-31T15:00:00Z'))).toBe(false);
        expect(inReservationSeason(Date.parse('2027-09-30T14:59:59Z'))).toBe(false);
        expect(inReservationSeason(Date.parse('2027-09-30T15:00:00Z'))).toBe(true);
    });
});

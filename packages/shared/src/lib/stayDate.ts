/** Date-only stay keys use calendar arithmetic, never UTC parsing. */
export const stayKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
export const parseStayDate = (key: string) => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const validStayKey = (key?: string | null): key is string => Boolean(key && /^\d{4}-\d{2}-\d{2}$/.test(key) && stayKey(parseStayDate(key)) === key);
export function addStayDays(key: string, days: number) { const d = parseStayDate(key); d.setDate(d.getDate() + days); return stayKey(d); }
export function weekStartKey(key: string, start: 0 | 1 = 1) { const d = parseStayDate(key); d.setDate(d.getDate() - (d.getDay() - start + 7) % 7); return stayKey(d); }
export const stayLabel = (key: string) => parseStayDate(key).toLocaleDateString('ko-KR', { month: 'numeric', day: 'numeric', weekday: 'short' });
export function kstWallLabel(key: string) { const [date, time] = key.split('T'); return `${stayLabel(date)} ${time.slice(0, 5)}`; }
/**
 * Today's date in Korea as a stay key, whatever the device's time zone. Stays, booking cutoffs and
 * seasons follow the Korean calendar. Korea has no daylight saving time, so a fixed offset is exact.
 */
export function kstDateKey(now: number = Date.now()): string {
    const korea = new Date(now + 9 * 60 * 60_000);
    return `${korea.getUTCFullYear()}-${String(korea.getUTCMonth() + 1).padStart(2, '0')}-${String(korea.getUTCDate()).padStart(2, '0')}`;
}

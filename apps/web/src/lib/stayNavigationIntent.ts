import { validStayKey } from '@boardbuddy/shared/lib/stayDate';
const KEY = 'boardbuddy_stay_entry';
const views = new Set(['my_reservations', 'season_calendar', 'reservation']);
export function rememberStayEntry(view: string, date: string | null) {
  try { if (views.has(view) && validStayKey(date)) sessionStorage.setItem(KEY, JSON.stringify({ view, date, savedAt: Date.now() })); } catch { /* Continue sign-in when browser storage is unavailable. */ }
}
export function consumeStayEntry(): { view: 'my_reservations' | 'season_calendar' | 'reservation'; date: string } | null {
  try { const text = sessionStorage.getItem(KEY); sessionStorage.removeItem(KEY); const v = JSON.parse(text ?? 'null'); return v && views.has(v.view) && validStayKey(v.date) && typeof v.savedAt === 'number' && Date.now() - v.savedAt >= 0 && Date.now() - v.savedAt < 30 * 60_000 ? { view: v.view, date: v.date } : null; } catch { return null; }
}

import { validStayKey } from '@boardbuddy/shared/lib/stayDate';
const KEY = 'boardbuddy_stay_entry';
const views = new Set(['my_reservations', 'season_calendar', 'reservation']);
const ACCOUNT_KEY = 'boardbuddy_account_entry';
const TTL_MS = 30 * 60_000;
/**
 * Screens the mobile app opens on the web (account links and notification destinations). They resume
 * after the browser's own sign-in; each screen still applies its own permission checks, exactly as
 * when a signed-in member opens the same link.
 */
const accountViews = new Set(['account_info', 'search_crew', 'operations_center', 'season_house_settings', 'onboarding']);
export type AccountEntryView = 'account_info' | 'search_crew' | 'operations_center' | 'season_house_settings' | 'onboarding';
export function rememberStayEntry(view: string, date: string | null) {
  try {
    if (views.has(view) && validStayKey(date)) sessionStorage.setItem(KEY, JSON.stringify({ view, date, savedAt: Date.now() }));
    else if (accountViews.has(view)) sessionStorage.setItem(ACCOUNT_KEY, JSON.stringify({ view, savedAt: Date.now() }));
  } catch { /* Continue sign-in when browser storage is unavailable. */ }
}
/** The account screen a signed-out visitor asked for, once, within 30 minutes. */
export function consumeAccountEntry(): AccountEntryView | null {
  try {
    const text = sessionStorage.getItem(ACCOUNT_KEY); sessionStorage.removeItem(ACCOUNT_KEY);
    const v = JSON.parse(text ?? 'null');
    const age = typeof v?.savedAt === 'number' ? Date.now() - v.savedAt : -1;
    return v && accountViews.has(v.view) && age >= 0 && age < TTL_MS ? v.view : null;
  } catch { return null; }
}
export function consumeStayEntry(): { view: 'my_reservations' | 'season_calendar' | 'reservation'; date: string } | null {
  try { const text = sessionStorage.getItem(KEY); sessionStorage.removeItem(KEY); const v = JSON.parse(text ?? 'null'); return v && views.has(v.view) && validStayKey(v.date) && typeof v.savedAt === 'number' && Date.now() - v.savedAt >= 0 && Date.now() - v.savedAt < TTL_MS ? { view: v.view, date: v.date } : null; } catch { return null; }
}

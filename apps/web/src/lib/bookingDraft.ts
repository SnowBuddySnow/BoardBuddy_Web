import { getAccountId } from '@boardbuddy/shared/lib/session';

/**
 * The crew calendar's in-progress booking (month, day, stay-policy consent), kept per browser tab so a
 * remount of the screen — back/forward, a view switch, a viewport change — does not throw away a
 * selection the member was about to submit (Web #73). Drafts expire quickly and never outlive the tab.
 */
const KEY = 'boardbuddy.crewCalendarDraft';
const MAX_AGE_MS = 30 * 60 * 1000;

export interface BookingDraft {
    /** First day of the viewed month, YYYY-MM-01. */
    month: string;
    /** Selected day of that month, 0 when none. */
    day: number;
    /** YYYY-MM-DD the member consented to, '' when unchecked. */
    policyDate: string;
}

export function readBookingDraft(now = Date.now()): BookingDraft | null {
    try {
        const raw = window.sessionStorage.getItem(KEY);
        if (!raw) return null;
        const value = JSON.parse(raw) as Partial<BookingDraft> & { savedAt?: number; accountId?: string | null };
        if (value.accountId !== getAccountId()) return null;
        if (typeof value.savedAt !== 'number' || now - value.savedAt > MAX_AGE_MS) return null;
        if (typeof value.month !== 'string' || !/^\d{4}-\d{2}-01$/.test(value.month)) return null;
        const day = typeof value.day === 'number' && Number.isInteger(value.day) && value.day >= 0 && value.day <= 31 ? value.day : 0;
        const policyDate = typeof value.policyDate === 'string' ? value.policyDate : '';
        return { month: value.month, day, policyDate };
    } catch {
        return null;
    }
}

export function saveBookingDraft(draft: BookingDraft, now = Date.now()) {
    try {
        window.sessionStorage.setItem(KEY, JSON.stringify({ ...draft, accountId: getAccountId(), savedAt: now }));
    } catch {
        // Private mode or blocked storage: the screen still works, it just can't survive a remount.
    }
}

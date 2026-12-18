import { useSyncExternalStore } from 'react';
import { getAuthSessionLineage } from '@boardbuddy/shared/lib/session';
import { getNotifications } from '@boardbuddy/shared/services/notifications';

/**
 * How many notifications the app reads. The server counts unread items within the page it returns,
 * so the badge, home and the notification list must ask for the same page to agree.
 */
export const NOTIFICATION_WINDOW = 50;

/**
 * Unread notification count shared by the tab badge, home and the notification list. It belongs to
 * the session it was read under: after sign-out or an account switch it reads as zero, and a reply
 * that arrives late for an earlier session is dropped.
 */
let state = { count: 0, lineage: getAuthSessionLineage() };
const listeners = new Set<() => void>();

const notify = () => listeners.forEach(listener => listener());

export function setUnreadCount(count: number, lineage: number = getAuthSessionLineage()): void {
    if (lineage !== getAuthSessionLineage()) return;
    const next = Math.max(0, count);
    if (next === state.count && lineage === state.lineage) return;
    state = { count: next, lineage };
    notify();
}

/** Clears the count when the session ends. */
export function resetUnreadCount(): void {
    state = { count: 0, lineage: getAuthSessionLineage() };
    notify();
}

const snapshot = () => state.lineage === getAuthSessionLineage() ? state.count : 0;

export function useUnreadCount(): number {
    return useSyncExternalStore(
        listener => { listeners.add(listener); return () => { listeners.delete(listener); }; },
        snapshot,
    );
}

/** Refreshes the count; failures keep the last known value. */
export async function refreshUnreadCount(): Promise<void> {
    const lineage = getAuthSessionLineage();
    try {
        setUnreadCount((await getNotifications(NOTIFICATION_WINDOW)).unreadCount, lineage);
    } catch {
        // The badge is a hint. Screens that need the feed report their own errors.
    }
}

import { useSyncExternalStore } from 'react';
import { getNotifications } from '@boardbuddy/shared/services/notifications';

/** Unread notification count shared by the tab badge, home and the notification list. */
let unread = 0;
const listeners = new Set<() => void>();

export function setUnreadCount(count: number): void {
    const next = Math.max(0, count);
    if (next === unread) return;
    unread = next;
    listeners.forEach(listener => listener());
}

export function useUnreadCount(): number {
    return useSyncExternalStore(
        listener => { listeners.add(listener); return () => { listeners.delete(listener); }; },
        () => unread,
    );
}

/** Refreshes the count; failures keep the last known value. */
export async function refreshUnreadCount(): Promise<void> {
    try {
        setUnreadCount((await getNotifications(30)).unreadCount);
    } catch {
        // The badge is a hint. Screens that need the feed report their own errors.
    }
}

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
 *
 * Within one session, answers are ordered: each request takes a ticket, an answer older than one
 * already applied is dropped, and so is an answer whose request started before a notification was
 * marked read here (it would bring the read item back into the count).
 */
let state = { count: 0, lineage: getAuthSessionLineage() };
let issued = 0;
let applied = 0;
let reads = 0;
const listeners = new Set<() => void>();

const notify = () => listeners.forEach(listener => listener());

export interface UnreadTicket { seq: number; reads: number; lineage: number }

/** Take one before asking the server for the count. */
export const unreadTicket = (): UnreadTicket => ({ seq: ++issued, reads, lineage: getAuthSessionLineage() });

const publish = (count: number, lineage: number) => {
    const next = Math.max(0, count);
    if (next === state.count && lineage === state.lineage) return;
    state = { count: next, lineage };
    notify();
};

/**
 * Applies a count the server returned for [ticket]. [includesReadsSince] says the count already
 * accounts for read marks made after the request started (the notification list overlays them).
 */
export function applyUnreadCount(count: number, ticket: UnreadTicket, includesReadsSince = false): void {
    if (ticket.lineage !== getAuthSessionLineage() || ticket.seq < applied) return;
    if (!includesReadsSince && ticket.reads !== reads) return;
    applied = ticket.seq;
    publish(count, ticket.lineage);
}

/** A notification was marked read on the server: one fewer unread, and earlier answers are stale. */
export function noteNotificationRead(): void {
    reads += 1;
    const lineage = getAuthSessionLineage();
    publish((state.lineage === lineage ? state.count : 0) - 1, lineage);
}

/** Clears the count when the session ends. */
export function resetUnreadCount(): void {
    applied = issued;
    state = { count: 0, lineage: getAuthSessionLineage() };
    notify();
}

const snapshot = () => state.lineage === getAuthSessionLineage() ? state.count : 0;

/** The current count outside React (useUnreadCount reads the same value). */
export const readUnreadCount = (): number => snapshot();

export function useUnreadCount(): number {
    return useSyncExternalStore(
        listener => { listeners.add(listener); return () => { listeners.delete(listener); }; },
        snapshot,
    );
}

/** Refreshes the count; failures keep the last known value. */
export async function refreshUnreadCount(): Promise<void> {
    const ticket = unreadTicket();
    try {
        applyUnreadCount((await getNotifications(NOTIFICATION_WINDOW)).unreadCount, ticket);
    } catch {
        // The badge is a hint. Screens that need the feed report their own errors.
    }
}

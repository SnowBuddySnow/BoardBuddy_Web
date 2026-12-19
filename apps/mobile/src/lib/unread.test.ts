import { beforeEach, describe, expect, it, vi } from 'vitest';

const lineage = vi.hoisted(() => ({ value: 1 }));
vi.mock('@boardbuddy/shared/lib/session', () => ({ getAuthSessionLineage: () => lineage.value }));
const feed = vi.hoisted(() => ({ pending: [] as ((value: { unreadCount: number }) => void)[] }));
vi.mock('@boardbuddy/shared/services/notifications', () => ({
    getNotifications: () => new Promise(resolve => { feed.pending.push(resolve); }),
}));

describe('unread count', () => {
    let unread: typeof import('./unread');

    beforeEach(async () => {
        vi.resetModules();
        lineage.value = 1;
        feed.pending = [];
        unread = await import('./unread');
    });

    it('drops a slow answer that started before a newer one was applied', () => {
        const first = unread.unreadTicket();
        const second = unread.unreadTicket();
        unread.applyUnreadCount(3, second);
        unread.applyUnreadCount(7, first);
        expect(unread.readUnreadCount()).toBe(3);
    });

    it('drops an answer whose request started before a notification was marked read', async () => {
        unread.applyUnreadCount(2, unread.unreadTicket());
        const refresh = unread.refreshUnreadCount();
        unread.noteNotificationRead();
        expect(unread.readUnreadCount()).toBe(1);
        feed.pending.shift()!({ unreadCount: 2 });
        await refresh;
        expect(unread.readUnreadCount()).toBe(1);

        // The notification list's count already includes reads made here since its load: accepted.
        const listTicket = unread.unreadTicket();
        unread.noteNotificationRead();
        unread.applyUnreadCount(0, listTicket, true);
        expect(unread.readUnreadCount()).toBe(0);
    });

    it('belongs to the session it was read in', () => {
        unread.applyUnreadCount(4, unread.unreadTicket());
        const stale = unread.unreadTicket();
        lineage.value = 2;
        expect(unread.readUnreadCount()).toBe(0);
        unread.applyUnreadCount(9, stale);
        expect(unread.readUnreadCount()).toBe(0);
    });
});

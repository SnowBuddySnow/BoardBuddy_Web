import type { NotificationItem } from '../services/notifications';
import { kstToDate } from './kstTime';
import { kstDateKey, validStayKey } from './stayDate';

export type NotificationGroupLabel = '오늘' | '어제' | '이번 주' | '이전';
const groupOrder: NotificationGroupLabel[] = ['오늘', '어제', '이번 주', '이전'];

export const notificationSenderLabel = (item: Pick<NotificationItem, 'senderType'>) =>
    item.senderType === 'MANAGER' ? '크루 매니저' : item.senderType === 'DEVELOPER' ? 'BoardBuddy' : '시스템';

// The server sends Korean wall-clock times without an offset. They are read, grouped and shown in
// Korea time, so a member abroad sees the same day and clock time as everyone else.
const koreanDay = (date: Date) => {
    const [y, m, d] = kstDateKey(date.getTime()).split('-').map(Number);
    return Date.UTC(y, m - 1, d);
};

export function notificationGroupLabel(publishedAt: string, now = new Date()): NotificationGroupLabel {
    const diff = Math.round((koreanDay(now) - koreanDay(kstToDate(publishedAt))) / 86_400_000);
    return diff <= 0 ? '오늘' : diff === 1 ? '어제' : diff < 7 ? '이번 주' : '이전';
}

/** Clock time for today and yesterday, the date otherwise, in Korea time. */
export function notificationTimeLabel(publishedAt: string, now = new Date()): string {
    const date = kstToDate(publishedAt);
    const group = notificationGroupLabel(publishedAt, now);
    return group === '오늘' || group === '어제'
        ? date.toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Seoul' })
        : date.toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', timeZone: 'Asia/Seoul' });
}

export function groupNotifications<T extends Pick<NotificationItem, 'publishedAt'>>(items: T[], now = new Date()) {
    return groupOrder
        .map(label => ({ label, items: items.filter(item => notificationGroupLabel(item.publishedAt, now) === label) }))
        .filter(group => group.items.length > 0);
}

/**
 * The stay a notification points at when it links to the member's calendar
 * (`?view=my_reservations&date=…`), falling back to its context date. Null when it links elsewhere.
 */
export function notificationStayDate(item: Pick<NotificationItem, 'actionUrl' | 'contextDate'>): string | null | undefined {
    if (!item.actionUrl?.startsWith('?view=my_reservations')) return null;
    // Parsed by hand: React Native's URLSearchParams has historically lacked get().
    const param = /[?&]date=([^&#]*)/.exec(item.actionUrl)?.[1];
    const date = param ?? item.contextDate;
    return validStayKey(date) ? date : undefined;
}

export type NotificationDestination =
    /** The member's stays, focused on a date when the link names a valid one. */
    | { kind: 'stays'; date?: string }
    /** A BoardBuddy web screen. */
    | { kind: 'web'; url: string }
    /** Another site. Crew managers can attach any HTTPS link, so name the host before opening it. */
    | { kind: 'external'; url: string; host: string };

// Relative links the server writes, such as `?view=operations_center` or `?view=onboarding&step=2`.
const RELATIVE_VIEW = /^\?view=[a-z_]+(?:&[A-Za-z0-9_.~%=&-]*)?$/;
// No user info, whitespace or other schemes; the host is everything up to the port or path.
const HTTPS_LINK = /^https:\/\/([A-Za-z0-9.-]+)(?::\d{1,5})?(?:[/?#][^\s]*)?$/;

/** Where opening a notification leads, or null when it only marks the notification read. */
export function notificationDestination(
    item: Pick<NotificationItem, 'actionUrl' | 'contextDate'>,
    webOrigin: string,
): NotificationDestination | null {
    const stayDate = notificationStayDate(item);
    if (stayDate !== null) return stayDate ? { kind: 'stays', date: stayDate } : { kind: 'stays' };
    const link = item.actionUrl?.trim();
    if (!link) return null;
    const origin = webOrigin.replace(/\/+$/, '');
    if (RELATIVE_VIEW.test(link)) return { kind: 'web', url: `${origin}/${link}` };
    const host = HTTPS_LINK.exec(link)?.[1]?.toLowerCase();
    if (!host) return null;
    const webHost = HTTPS_LINK.exec(`${origin}/`)?.[1]?.toLowerCase();
    return host === webHost ? { kind: 'web', url: link } : { kind: 'external', url: link, host };
}

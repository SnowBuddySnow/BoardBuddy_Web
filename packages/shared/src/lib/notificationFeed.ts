import type { NotificationItem } from '../services/notifications';
import { validStayKey } from './stayDate';

export type NotificationGroupLabel = '오늘' | '어제' | '이번 주' | '이전';
const groupOrder: NotificationGroupLabel[] = ['오늘', '어제', '이번 주', '이전'];

export const notificationSenderLabel = (item: Pick<NotificationItem, 'senderType'>) =>
    item.senderType === 'MANAGER' ? '크루 매니저' : item.senderType === 'DEVELOPER' ? 'BoardBuddy' : '시스템';

const dayStart = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

export function notificationGroupLabel(publishedAt: string, now = new Date()): NotificationGroupLabel {
    const diff = Math.round((dayStart(now) - dayStart(new Date(publishedAt))) / 86_400_000);
    return diff <= 0 ? '오늘' : diff === 1 ? '어제' : diff < 7 ? '이번 주' : '이전';
}

/** Clock time for today and yesterday, the date otherwise. */
export function notificationTimeLabel(publishedAt: string, now = new Date()): string {
    const date = new Date(publishedAt);
    const group = notificationGroupLabel(publishedAt, now);
    return group === '오늘' || group === '어제'
        ? date.toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' })
        : date.toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' });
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

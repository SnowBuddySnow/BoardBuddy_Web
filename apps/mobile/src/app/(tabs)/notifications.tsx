import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { groupNotifications, notificationSenderLabel, notificationStayDate, notificationTimeLabel } from '@boardbuddy/shared/lib/notificationFeed';
import { displayBody, displayTitle } from '@boardbuddy/shared/lib/notificationText';
import { getNotifications, markNotificationRead, type NotificationFeed, type NotificationItem } from '@boardbuddy/shared/services/notifications';
import { colors } from '../../lib/theme';
import { setUnreadCount } from '../../lib/unread';
import { useFocusedLoad } from '../../lib/useFocusedLoad';
import { Card, ErrorNotice, Muted, SectionTitle, TabScreen, TextButton } from '../../lib/ui';

/** Where a notification leads in the app. Operator links (settings, operations) stay on the web. */
const actionLabel = (item: NotificationItem) =>
    notificationStayDate(item) !== null ? '나의 시즌방 보기'
    : item.actionUrl?.startsWith('https://') ? '열기'
    : null;

export default function Notifications() {
    const [unreadOnly, setUnreadOnly] = useState(false);
    const [actionError, setActionError] = useState<string | null>(null);
    // Read marks made here, applied on top of the last loaded feed until the next load.
    const [readHere, setReadHere] = useState<ReadonlySet<number>>(() => new Set());
    const load = useCallback(async () => {
        const next = await getNotifications(50);
        setReadHere(new Set());
        return next;
    }, []);
    const { data, error, loading, refreshing, refresh } = useFocusedLoad(load, '알림을 불러오지 못했어요.');

    const feed = useMemo<NotificationFeed | undefined>(() => {
        if (!data) return undefined;
        const items = data.items.map(item => readHere.has(item.id) ? { ...item, read: true } : item);
        const newlyRead = data.items.filter(item => !item.read && readHere.has(item.id)).length;
        return { items, unreadCount: Math.max(0, data.unreadCount - newlyRead) };
    }, [data, readHere]);

    useEffect(() => { if (feed) setUnreadCount(feed.unreadCount); }, [feed]);

    const groups = useMemo(() => groupNotifications((feed?.items ?? []).filter(item => !unreadOnly || !item.read)), [feed, unreadOnly]);

    const open = async (item: NotificationItem) => {
        setActionError(null);
        if (!item.read) {
            try {
                await markNotificationRead(item.id);
            } catch {
                setActionError('읽음 상태를 저장하지 못했어요. 다시 시도해 주세요.');
                return;
            }
            setReadHere(current => new Set(current).add(item.id));
        }
        const stayDate = notificationStayDate(item);
        if (stayDate !== null) router.navigate({ pathname: '/stays', params: stayDate ? { date: stayDate } : {} });
        else if (item.actionUrl?.startsWith('https://')) void Linking.openURL(item.actionUrl);
    };

    const hasItems = Boolean(feed && feed.items.length > 0);

    return (
        <TabScreen
            title="알림"
            refreshing={refreshing}
            onRefresh={refresh}
            header={hasItems ? <TextButton label={unreadOnly ? '전체 보기' : '읽지 않음만'} onPress={() => setUnreadOnly(value => !value)} /> : null}
        >
            {error ? <ErrorNotice message={error} onRetry={refresh} /> : null}
            {actionError ? <ErrorNotice message={actionError} /> : null}
            {loading && !feed ? <Muted>알림을 불러오는 중이에요.</Muted> : null}
            {feed ? <Muted>읽지 않은 알림 {feed.unreadCount}개</Muted> : null}
            {feed && feed.items.length === 0 ? (
                <Card>
                    <Text style={styles.title}>아직 알림이 없어요.</Text>
                    <Muted>예약이 확정되거나 크루 공지가 오면 여기에 모아 둘게요.</Muted>
                </Card>
            ) : null}
            {hasItems && groups.length === 0 ? <Muted>읽지 않은 알림이 없어요.</Muted> : null}
            {groups.map(group => (
                <View key={group.label} style={styles.group}>
                    <SectionTitle>{group.label}</SectionTitle>
                    {group.items.map(item => {
                        const action = actionLabel(item);
                        return (
                            <Card key={item.id} highlighted={!item.read} onPress={() => { void open(item); }} accessibilityLabel={`${item.read ? '' : '읽지 않음, '}${displayTitle(item)}`}>
                                <View style={styles.meta}>
                                    <Text style={styles.sender}>{notificationSenderLabel(item)}</Text>
                                    <Text style={styles.time}>{notificationTimeLabel(item.publishedAt)}</Text>
                                </View>
                                <Text style={[styles.title, item.read && styles.titleRead]}>{displayTitle(item)}</Text>
                                <Text style={styles.body}>{displayBody(item.body)}</Text>
                                {action ? <Text style={styles.action}>{action} ›</Text> : null}
                            </Card>
                        );
                    })}
                </View>
            ))}
        </TabScreen>
    );
}

const styles = StyleSheet.create({
    group: { gap: 8 },
    meta: { flexDirection: 'row', justifyContent: 'space-between' },
    sender: { fontSize: 12, fontWeight: '700', color: colors.navy },
    time: { fontSize: 12, color: colors.muted },
    title: { fontSize: 16, fontWeight: '700', color: colors.text },
    titleRead: { color: colors.muted },
    body: { fontSize: 14, lineHeight: 20, color: colors.text },
    action: { fontSize: 13, fontWeight: '700', color: colors.navy, marginTop: 4 },
});

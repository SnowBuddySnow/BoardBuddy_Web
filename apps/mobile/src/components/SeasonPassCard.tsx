import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { getAccountId } from '@boardbuddy/shared/lib/session';
import {
    NO_PASS_MESSAGE, passBadge, passFootnote, passHeadline, passSummaryLine, passUsage, stayHistoryDate, stayHistoryStatus,
} from '@boardbuddy/shared/lib/seasonPass';
import { getMemberStayHistory, getSeasonPass, type SeasonPassSummary, type StayHistoryItem } from '@boardbuddy/shared/services/seasonStays';
import { colors } from '../lib/theme';

/** The page size of getMemberStayHistory. */
const HISTORY_PAGE = 10;

/**
 * The member's season-house pass for their crew. `refreshKey` reloads it after a booking or a
 * cancellation; `compact` shows one summary line for the booking screen.
 */
export function SeasonPassCard({ crewId, refreshKey = 0, compact = false }: { crewId: number; refreshKey?: number; compact?: boolean }) {
    const [loaded, setLoaded] = useState<{ key: string; pass?: SeasonPassSummary; failed?: boolean }>();
    const key = `${crewId}:${refreshKey}`;

    useEffect(() => {
        let active = true;
        getSeasonPass(crewId)
            .then(pass => { if (active) setLoaded({ key, pass }); })
            .catch(() => { if (active) setLoaded({ key, failed: true }); });
        return () => { active = false; };
    }, [crewId, key]);

    const current = loaded?.key === key ? loaded : undefined;
    const pass = current?.pass;

    return (
        <View style={styles.card} accessibilityLabel="내 시즌방 이용권">
            <View style={styles.header}>
                <Text accessibilityRole="header" style={styles.name}>{pass?.registered ? pass.name : '내 이용권'}</Text>
                {pass?.registered ? <Text style={styles.badge}>{passBadge(pass)}</Text> : null}
            </View>
            {current?.failed ? <Text accessibilityRole="alert" style={styles.error}>이용권을 불러오지 못했어요.</Text>
                : !pass ? <Text style={styles.muted}>이용권을 확인하고 있어요.</Text>
                : !pass.registered ? <Text style={styles.muted}>{NO_PASS_MESSAGE}</Text>
                : compact ? <Text style={styles.muted}>{passSummaryLine(pass)}</Text>
                : <FullPass pass={pass} crewId={crewId} refreshKey={refreshKey} />}
        </View>
    );
}

function FullPass({ pass, crewId, refreshKey }: { pass: SeasonPassSummary; crewId: number; refreshKey: number }) {
    const headline = passHeadline(pass);
    const usage = passUsage(pass);
    return (
        <>
            <View style={styles.figures}>
                <View>
                    <Text style={styles.muted}>{headline.label}</Text>
                    <Text style={styles.headline}>{headline.value}</Text>
                </View>
                <View style={styles.stats}>
                    <Stat label="이용 완료" value={`${pass.usedNights}박`} />
                    <Stat label="확정 예약" value={`${pass.reservedNights}박`} />
                </View>
            </View>
            {pass.passType === 'PAYG' ? (
                <Text style={styles.strong}>선불 박수 없이, 이용할 때마다 정산해요.</Text>
            ) : usage.total ? (
                <View
                    accessibilityRole="progressbar"
                    accessibilityLabel="이용권 사용 현황"
                    accessibilityValue={{ min: 0, max: usage.total, now: Math.min(usage.booked, usage.total), text: `${usage.booked}박 / ${usage.total}박` }}
                    style={styles.track}
                >
                    <View style={[styles.fill, { width: `${usage.ratio * 100}%` }]} />
                </View>
            ) : null}
            <Text style={styles.muted}>{passFootnote(pass)}</Text>
            <PassHistory crewId={crewId} refreshKey={refreshKey} />
        </>
    );
}

function Stat({ label, value }: { label: string; value: string }) {
    return (
        <View>
            <Text style={styles.muted}>{label}</Text>
            <Text style={styles.strong}>{value}</Text>
        </View>
    );
}

/** The member's own stay history, loaded on first open, ten at a time. */
function PassHistory({ crewId, refreshKey }: { crewId: number; refreshKey: number }) {
    const [open, setOpen] = useState(false);
    // nextPage counts pages fetched, not items shown: a stay added meanwhile shifts pages, and the
    // duplicate it brings is dropped without making the next request repeat the same page.
    const [loaded, setLoaded] = useState<{ key: string; items?: StayHistoryItem[]; total?: number; nextPage?: number; lastPageFull?: boolean; failed?: boolean }>();
    const [loadingMore, setLoadingMore] = useState(false);
    const loadingRef = useRef(false);
    const mounted = useRef(true);
    useEffect(() => {
        mounted.current = true;
        return () => { mounted.current = false; };
    }, []);
    const key = `${crewId}:${refreshKey}`;
    const current = loaded?.key === key ? loaded : undefined;

    useEffect(() => {
        if (!open || current) return undefined;
        const accountId = Number(getAccountId());
        let active = true;
        (accountId ? getMemberStayHistory(crewId, accountId) : Promise.reject(new Error('no account')))
            .then(page => { if (active) setLoaded({ key, items: page.items, total: page.total, nextPage: 1, lastPageFull: page.items.length >= HISTORY_PAGE }); })
            .catch(() => { if (active) setLoaded({ key, failed: true }); });
        return () => { active = false; };
    }, [open, current, crewId, key]);

    const items = current?.items ?? [];
    const nextPage = current?.nextPage ?? 1;
    const hasMore = current?.total != null && current.lastPageFull === true && nextPage * HISTORY_PAGE < current.total;
    const loadMore = async () => {
        const accountId = Number(getAccountId());
        if (!accountId || loadingRef.current || !current?.items) return;
        loadingRef.current = true;
        setLoadingMore(true);
        try {
            const page = await getMemberStayHistory(crewId, accountId, nextPage);
            if (!mounted.current) return;
            setLoaded(previous => previous?.key !== key || !previous.items ? previous : {
                key,
                items: [...previous.items, ...page.items.filter(next => !previous.items!.some(item => item.reservationId === next.reservationId))],
                total: page.total,
                nextPage: nextPage + 1,
                lastPageFull: page.items.length >= HISTORY_PAGE,
            });
        } catch { /* the button stays for another try */ } finally {
            loadingRef.current = false;
            if (mounted.current) setLoadingMore(false);
        }
    };

    return (
        <View style={styles.history}>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(value => !value)} style={styles.historyToggle}>
                <Text style={styles.historyTitle}>사용 이력</Text>
                <Text style={styles.historyTitle}>{open ? '접기' : '열기'}</Text>
            </Pressable>
            {open ? (
                current?.failed ? <Text accessibilityRole="alert" style={styles.error}>사용 이력을 불러오지 못했어요.</Text>
                : !current?.items ? <Text style={styles.muted}>사용 이력을 불러오는 중이에요.</Text>
                : current.items.length === 0 ? <Text style={styles.muted}>아직 이용한 날이 없어요.</Text>
                : <>
                    {current.items.map(item => {
                        const status = stayHistoryStatus(item);
                        return (
                            <View key={item.reservationId} style={styles.historyRow}>
                                <Text style={styles.historyDate}>{stayHistoryDate(item)}</Text>
                                <Text style={[styles.historyStatus, status.tone === 'done' && styles.done, status.tone === 'waiting' && styles.waiting, status.tone === 'cancelled' && styles.cancelled]}>{status.label}</Text>
                            </View>
                        );
                    })}
                    {current.total != null ? <Text style={styles.muted}>최근 {items.length}건 · 전체 {current.total}건</Text> : null}
                    {hasMore ? (
                        <Pressable accessibilityRole="button" disabled={loadingMore} onPress={() => { void loadMore(); }} style={styles.historyToggle}>
                            <Text style={styles.historyTitle}>{loadingMore ? '불러오는 중…' : '더 보기'}</Text>
                        </Pressable>
                    ) : null}
                </>
            ) : null}
        </View>
    );
}

const styles = StyleSheet.create({
    card: { borderRadius: 16, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.white, padding: 16, gap: 8 },
    header: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
    name: { fontSize: 15, fontWeight: '800', color: colors.navy },
    badge: { overflow: 'hidden', borderRadius: 999, backgroundColor: '#eff6ff', paddingHorizontal: 8, paddingVertical: 2, fontSize: 12, fontWeight: '700', color: '#1d4ed8' },
    muted: { fontSize: 13, lineHeight: 19, color: colors.muted },
    error: { fontSize: 13, color: colors.danger },
    figures: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12, marginTop: 4 },
    headline: { fontSize: 28, fontWeight: '800', color: colors.navy },
    stats: { flexDirection: 'row', gap: 20 },
    strong: { fontSize: 14, fontWeight: '700', color: colors.navy },
    track: { height: 10, overflow: 'hidden', borderRadius: 999, backgroundColor: colors.slateSurface },
    fill: { height: '100%', borderRadius: 999, backgroundColor: colors.navy },
    history: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 4, gap: 4 },
    historyToggle: { minHeight: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    historyTitle: { fontSize: 13, fontWeight: '700', color: colors.muted },
    historyRow: { flexDirection: 'row', justifyContent: 'space-between' },
    historyDate: { fontSize: 13, fontWeight: '600', color: colors.text, fontVariant: ['tabular-nums'] },
    historyStatus: { fontSize: 13, fontWeight: '700', color: colors.navy },
    done: { color: '#047857' },
    waiting: { color: '#b45309' },
    cancelled: { color: colors.muted },
});

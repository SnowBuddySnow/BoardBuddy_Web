import { InviteCode } from '../components/InviteCode';
import { Redirect, router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState, Platform, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getApiErrorMessage } from '@boardbuddy/shared/lib/apiError';
import { canRevokeGuestInvitation, guestInvitationExpiry, guestInvitationStatusLabel, guestInviteLink, isGuestInvitationShareable } from '@boardbuddy/shared/lib/guestInviteLink';
import { parseEventDateTime } from '@boardbuddy/shared/lib/eventDateTime';
import { inReservationSeason } from '@boardbuddy/shared/lib/reservationSeason';
import { getAccessToken } from '@boardbuddy/shared/lib/session';
import { createGuestInvitation, listMyGuestInvitations, revokeGuestInvitation, type GuestInvitationRecord } from '@boardbuddy/shared/services/guestInvitations';
import { fetchCrewDetail, fetchCurrentUser } from '@boardbuddy/shared/services/member';
import { isFeatureConfirmedOn } from '../lib/featureFlags';
import { webUrl } from '../lib/platform';
import { colors } from '../lib/theme';
import { Body, Card, ErrorNotice, Muted, PrimaryButton, SecondaryButton, TextButton } from '../lib/ui';

const SHARE_TEXT = 'BoardBuddy 시즌방 게스트 초대 링크예요. 링크를 열어 본인 휴대전화로 인증한 뒤 숙박일을 골라 예약해 주세요.';

export default function GuestInviteRoute() {
    return getAccessToken() ? <GuestInvite /> : <Redirect href="/sign-in" />;
}

/**
 * The member's crew, and whether a new link can be made now. Existing links stay listed and
 * revocable even when making new ones is off.
 */
type Access = { unavailable: string } | { crewId: number; createBlocked: string | null };

async function loadAccess(): Promise<Access> {
    const user = await fetchCurrentUser();
    if (!user.crew) return { unavailable: '소속 크루가 있어야 게스트를 초대할 수 있어요.' };
    const crewId = user.crew.crewId;
    // Guests book through the self-booking release. While it is off (or the flags cannot be read just
    // now), a link would promise a booking the guest cannot finish.
    if (!await isFeatureConfirmedOn('season-guest-self-booking')) {
        return { crewId, createBlocked: '지금은 게스트 초대 링크를 새로 만들 수 없어요.' };
    }
    if (!inReservationSeason()) return { crewId, createBlocked: '게스트 초대는 시즌방 운영 기간(10월–3월)에만 보낼 수 있어요.' };
    const crew = await fetchCrewDetail(crewId);
    if (crew.seasonHouseActive === false || crew.seasonHouseGuestEnabled === false) {
        return { crewId, createBlocked: '현재 내 크루의 게스트 초대를 이용할 수 없어요.' };
    }
    return { crewId, createBlocked: null };
}

/**
 * Season-house guest invitations: the member makes a one-time link, shares it, and can revoke it.
 * The guest verifies their own phone number and books on the web.
 */
function GuestInvite() {
    const [access, setAccess] = useState<Access>();
    const [loadError, setLoadError] = useState<string | null>(null);
    const [created, setCreated] = useState<{ id: string; url: string } | null>(null);
    const [history, setHistory] = useState<GuestInvitationRecord[]>([]);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    // A ref, not only state: two quick taps must not make two links or revoke twice.
    const busyRef = useRef(false);
    // Nothing (a share sheet, an alert) is opened for a request that finishes after the screen closed.
    const mounted = useRef(true);
    useEffect(() => {
        mounted.current = true;
        return () => { mounted.current = false; };
    }, []);
    // Re-renders when a listed link expires, so it stops reading as usable and cannot be re-shared.
    const [now, setNow] = useState(() => Date.now());
    // Each history request and local change takes a number; an answer older than the latest change
    // is dropped so it cannot undo a revoke or hide a link just made.
    const historySeq = useRef(0);

    const loadHistory = useCallback(async (crewId: number) => {
        const seq = ++historySeq.current;
        try {
            const items = await listMyGuestInvitations({ type: 'SEASON', id: crewId });
            if (seq === historySeq.current) setHistory(items);
        } catch {
            // History is supplemental; making a link still works.
        }
    }, []);

    // Links change elsewhere (a guest uses one, another device revokes one, one expires), so both the
    // access check and the list reload whenever the screen comes back into view or the app returns to
    // the foreground (closing the share sheet does not refocus the screen).
    const reload = useCallback(() => {
        let active = true;
        setNow(Date.now());
        loadAccess()
            .then(next => {
                if (!active) return;
                setLoadError(null);
                setAccess(next);
                if ('crewId' in next) void loadHistory(next.crewId);
            })
            .catch(failure => { if (active) setLoadError(getApiErrorMessage(failure) ?? '정보를 불러오지 못했어요.'); });
        return () => { active = false; };
    }, [loadHistory]);
    useFocusEffect(reload);
    useEffect(() => {
        let cancel: (() => void) | undefined;
        const subscription = AppState.addEventListener('change', state => {
            if (state !== 'active') return;
            cancel?.();
            cancel = reload();
        });
        return () => { subscription.remove(); cancel?.(); };
    }, [reload]);

    const crewId = access && 'crewId' in access ? access.crewId : null;
    const createBlocked = access && 'crewId' in access ? access.createBlocked : null;

    const share = async (url: string) => {
        try {
            await Share.share(Platform.OS === 'ios'
                ? { message: SHARE_TEXT, url }
                : { message: `${SHARE_TEXT}\n${url}`, title: '시즌방 게스트 초대' });
        } catch {
            setError('공유 화면을 열지 못했어요. 링크를 길게 눌러 복사해 주세요.');
        }
    };

    const generate = async () => {
        if (crewId == null || createBlocked || busyRef.current) return;
        busyRef.current = true;
        setBusy(true);
        setError(null);
        try {
            // Checked again at the moment of creation: the release may have been turned off since the screen loaded.
            if (!await isFeatureConfirmedOn('season-guest-self-booking')) {
                if (!mounted.current) return;
                setAccess({ crewId, createBlocked: '지금은 게스트 초대 링크를 새로 만들 수 없어요.' });
                return;
            }
            const result = await createGuestInvitation({ type: 'SEASON', id: crewId });
            if (!mounted.current) return;
            const url = guestInviteLink(result.token, webUrl);
            historySeq.current += 1;
            setCreated({ id: result.invitation.id, url });
            setHistory(current => [result.invitation, ...current.filter(item => item.id !== result.invitation.id)]);
            await share(url);
        } catch (failure) {
            if (mounted.current) setError(getApiErrorMessage(failure) ?? '게스트 초대 링크를 만들지 못했어요.');
        } finally {
            busyRef.current = false;
            if (mounted.current) setBusy(false);
        }
    };

    /** Asks the server first: a link used, revoked or expired since the list loaded is not handed out again. */
    const reshare = async (id: string, url: string) => {
        if (crewId == null || busyRef.current) return;
        busyRef.current = true;
        setBusy(true);
        setError(null);
        try {
            // A link is only worth sending while guests can book with it.
            if (!await isFeatureConfirmedOn('season-guest-self-booking')) {
                if (!mounted.current) return;
                setAccess({ crewId, createBlocked: '지금은 게스트 초대 링크를 새로 만들 수 없어요.' });
                return;
            }
            const items = await listMyGuestInvitations({ type: 'SEASON', id: crewId });
            if (!mounted.current) return;
            historySeq.current += 1;
            setHistory(items);
            setNow(Date.now());
            const current = items.find(item => item.id === id);
            if (!current || !isGuestInvitationShareable(current)) {
                setCreated(null);
                setError('이 초대 링크는 더 이상 사용할 수 없어요. 새 링크를 만들어 주세요.');
                return;
            }
            await share(url);
        } catch (failure) {
            if (mounted.current) setError(getApiErrorMessage(failure) ?? '초대 링크 상태를 확인하지 못했어요. 연결을 확인한 뒤 다시 시도해 주세요.');
        } finally {
            busyRef.current = false;
            if (mounted.current) setBusy(false);
        }
    };

    const revoke = async (item: GuestInvitationRecord) => {
        if (busyRef.current) return;
        busyRef.current = true;
        setBusy(true);
        setError(null);
        try {
            await revokeGuestInvitation(item.id);
            if (!mounted.current) return;
            historySeq.current += 1;
            if (created?.id === item.id) setCreated(null);
            setHistory(current => current.map(row => row.id === item.id ? { ...row, status: 'REVOKED' } : row));
        } catch (failure) {
            if (!mounted.current) return;
            setError(getApiErrorMessage(failure) ?? '초대 링크를 회수하지 못했어요.');
            if (crewId != null) void loadHistory(crewId);
        } finally {
            busyRef.current = false;
            if (mounted.current) setBusy(false);
        }
    };

    const confirmRevoke = (item: GuestInvitationRecord) => {
        Alert.alert('초대 링크를 회수할까요?', item.status === 'USED'
            ? '이미 사용된 링크예요. 회수하면 이 게스트는 더 이상 이 초대로 예약할 수 없어요.'
            : '회수하면 이 링크로 더 이상 예약할 수 없어요.', [
            { text: '닫기', style: 'cancel' },
            { text: '회수하기', style: 'destructive', onPress: () => { void revoke(item); } },
        ]);
    };

    // A link the server still calls available but whose expiry has passed is shown as expired.
    const shownStatus = (item: GuestInvitationRecord) =>
        item.status === 'AVAILABLE' && !isGuestInvitationShareable(item, now) ? 'EXPIRED' : item.status;
    const availableCount = history.filter(item => shownStatus(item) === 'AVAILABLE').length;
    // The link just made stays shareable only while the list still shows it unused and unexpired.
    const createdRecord = created ? history.find(item => item.id === created.id) : undefined;
    const shareable = created && createdRecord && isGuestInvitationShareable(createdRecord, now) ? { ...created, expiresAt: createdRecord.expiresAt } : null;

    const nextExpiry = Math.min(...history
        .filter(item => isGuestInvitationShareable(item, now))
        .map(item => parseEventDateTime(item.expiresAt).getTime()));
    useEffect(() => {
        if (!Number.isFinite(nextExpiry)) return undefined;
        // setTimeout holds at most ~24.8 days; links last at most a week.
        const timer = setTimeout(() => setNow(Date.now()), Math.min(Math.max(0, nextExpiry - Date.now()) + 1000, 2 ** 31 - 1));
        return () => clearTimeout(timer);
    }, [nextExpiry]);

    return (
        <SafeAreaView style={styles.screen}>
            <View style={styles.topBar}>
                <Text accessibilityRole="header" style={styles.title}>게스트 초대</Text>
                <TextButton label="닫기" onPress={() => router.back()} />
            </View>
            <ScrollView contentContainerStyle={styles.body}>
                {loadError ? <ErrorNotice message={loadError} /> : null}
                {!access && !loadError ? <Muted>불러오는 중이에요.</Muted> : null}
                {access && 'unavailable' in access ? <Card><Body>{access.unavailable}</Body></Card> : null}

                {crewId != null ? (
                    <>
                        {createBlocked ? <Card><Body>{createBlocked}</Body></Card> : (
                        <Card>
                            <Text style={styles.cardTitle}>시즌방 게스트 초대 · 1회용</Text>
                            <Muted>링크를 게스트에게 보내 주세요. 게스트가 본인 휴대전화로 인증한 뒤 직접 숙박일을 선택하고 예약해요. 초대 링크 하나는 게스트 한 명만 사용할 수 있어요.</Muted>
                            <PrimaryButton
                                label={busy ? '링크 만드는 중…' : shareable ? '새 초대 링크 만들기 (추가 게스트용)' : '1회용 초대 링크 만들기'}
                                onPress={() => { void generate(); }}
                                disabled={busy}
                            />
                        </Card>
                        )}
                        {error ? <ErrorNotice message={error} /> : null}
                        {shareable && !createBlocked ? (
                            <Card>
                                <Muted>게스트 1명당 1회만 사용할 수 있어요. {guestInvitationExpiry(shareable.expiresAt)}까지 유효해요.</Muted>
                                <InviteCode url={shareable.url} />
                                <Text selectable style={styles.link}>{shareable.url}</Text>
                                <SecondaryButton label="다시 공유하기" disabled={busy} onPress={() => { void reshare(shareable.id, shareable.url); }} />
                            </Card>
                        ) : null}

                        <Text accessibilityRole="header" style={styles.section}>
                            {history.length ? `내가 만든 초대 링크 (${availableCount}개 사용 가능 · 총 ${history.length}개)` : '내가 만든 초대 링크'}
                        </Text>
                        {history.length === 0 ? <Muted>아직 만든 초대 링크가 없어요.</Muted> : null}
                        {history.map(item => (
                            <View key={item.id} style={styles.row}>
                                <View style={styles.rowText}>
                                    <Text style={[styles.status, shownStatus(item) !== 'AVAILABLE' && styles.statusInactive]}>{guestInvitationStatusLabel[shownStatus(item)]}</Text>
                                    <Text style={styles.expiry}>만료 {guestInvitationExpiry(item.expiresAt)}</Text>
                                </View>
                                {canRevokeGuestInvitation({ ...item, status: shownStatus(item) }) ? <TextButton label="회수" onPress={() => confirmRevoke(item)} /> : null}
                            </View>
                        ))}
                    </>
                ) : null}
            </ScrollView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.paper },
    topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 8 },
    title: { fontSize: 24, fontWeight: '700', color: colors.navy },
    body: { padding: 20, gap: 12, paddingBottom: 48 },
    cardTitle: { fontSize: 15, fontWeight: '800', color: colors.navy },
    link: { fontSize: 13, fontWeight: '600', color: colors.text, backgroundColor: colors.paper, borderRadius: 10, padding: 10 },
    section: { fontSize: 13, fontWeight: '700', color: colors.muted, marginTop: 8 },
    row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.white, paddingHorizontal: 12, paddingVertical: 4 },
    rowText: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, paddingVertical: 8 },
    status: { fontSize: 13, fontWeight: '800', color: colors.navy },
    statusInactive: { color: colors.muted },
    expiry: { fontSize: 12, color: colors.muted },
});

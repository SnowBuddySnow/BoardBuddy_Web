import { Redirect, router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Platform, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getApiErrorMessage } from '@boardbuddy/shared/lib/apiError';
import { canRevokeGuestInvitation, guestInvitationExpiry, guestInvitationStatusLabel, guestInviteLink } from '@boardbuddy/shared/lib/guestInviteLink';
import { inReservationSeason } from '@boardbuddy/shared/lib/reservationSeason';
import { getAccessToken } from '@boardbuddy/shared/lib/session';
import { createGuestInvitation, listMyGuestInvitations, revokeGuestInvitation, type GuestInvitationRecord } from '@boardbuddy/shared/services/guestInvitations';
import { fetchCrewDetail, fetchCurrentUser } from '@boardbuddy/shared/services/member';
import { webUrl } from '../lib/platform';
import { colors } from '../lib/theme';
import { Body, Card, ErrorNotice, Muted, PrimaryButton, SecondaryButton, TextButton } from '../lib/ui';

const SHARE_TEXT = 'BoardBuddy 시즌방 게스트 초대 링크예요. 링크를 열어 본인 휴대전화로 인증한 뒤 숙박일을 골라 예약해 주세요.';

export default function GuestInviteRoute() {
    return getAccessToken() ? <GuestInvite /> : <Redirect href="/sign-in" />;
}

type Access = { crewId: number } | { unavailable: string };

/**
 * Season-house guest invitations: the member makes a one-time link, shares it, and can revoke it.
 * The guest verifies their own phone number and books on the web.
 */
function GuestInvite() {
    const [access, setAccess] = useState<Access>();
    const [loadError, setLoadError] = useState<string | null>(null);
    const [created, setCreated] = useState<{ id: string; url: string; expiresAt: string } | null>(null);
    const [history, setHistory] = useState<GuestInvitationRecord[]>([]);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        let active = true;
        (async () => {
            const user = await fetchCurrentUser();
            if (!user.crew) return { unavailable: '소속 크루가 있어야 게스트를 초대할 수 있어요.' };
            if (!inReservationSeason()) return { unavailable: '게스트 초대는 시즌방 운영 기간(10월–3월)에만 보낼 수 있어요.' };
            const crew = await fetchCrewDetail(user.crew.crewId);
            if (crew.seasonHouseActive === false || crew.seasonHouseGuestEnabled === false) {
                return { unavailable: '현재 내 크루의 게스트 초대를 이용할 수 없어요.' };
            }
            return { crewId: user.crew.crewId };
        })()
            .then(next => { if (active) setAccess(next); })
            .catch(failure => { if (active) setLoadError(getApiErrorMessage(failure) ?? '정보를 불러오지 못했어요.'); });
        return () => { active = false; };
    }, []);

    const crewId = access && 'crewId' in access ? access.crewId : null;

    const loadHistory = useCallback(async (id: number) => {
        try {
            setHistory(await listMyGuestInvitations({ type: 'SEASON', id }));
        } catch {
            // History is supplemental; making a link still works.
        }
    }, []);

    useEffect(() => {
        if (crewId == null) return undefined;
        let active = true;
        listMyGuestInvitations({ type: 'SEASON', id: crewId })
            .then(items => { if (active) setHistory(items); })
            .catch(() => {});
        return () => { active = false; };
    }, [crewId]);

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
        if (crewId == null || busy) return;
        setBusy(true);
        setError(null);
        try {
            const result = await createGuestInvitation({ type: 'SEASON', id: crewId });
            const url = guestInviteLink(result.token, webUrl);
            setCreated({ id: result.invitation.id, url, expiresAt: result.invitation.expiresAt });
            setHistory(current => [result.invitation, ...current.filter(item => item.id !== result.invitation.id)].slice(0, 20));
            await share(url);
        } catch (failure) {
            setError(getApiErrorMessage(failure) ?? '게스트 초대 링크를 만들지 못했어요.');
        } finally {
            setBusy(false);
        }
    };

    const revoke = async (item: GuestInvitationRecord) => {
        if (busy) return;
        setBusy(true);
        setError(null);
        try {
            await revokeGuestInvitation(item.id);
            if (created?.id === item.id) setCreated(null);
            setHistory(current => current.map(row => row.id === item.id ? { ...row, status: 'REVOKED' } : row));
        } catch (failure) {
            setError(getApiErrorMessage(failure) ?? '초대 링크를 회수하지 못했어요.');
            if (crewId != null) void loadHistory(crewId);
        } finally {
            setBusy(false);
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

    const availableCount = history.filter(item => item.status === 'AVAILABLE').length;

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
                        <Card>
                            <Text style={styles.cardTitle}>시즌방 게스트 초대 · 1회용</Text>
                            <Muted>링크를 게스트에게 보내 주세요. 게스트가 본인 휴대전화로 인증한 뒤 직접 숙박일을 선택하고 예약해요. 초대 링크 하나는 게스트 한 명만 사용할 수 있어요.</Muted>
                            <PrimaryButton
                                label={busy ? '링크 만드는 중…' : created ? '새 초대 링크 만들기 (추가 게스트용)' : '1회용 초대 링크 만들기'}
                                onPress={() => { void generate(); }}
                                disabled={busy}
                            />
                        </Card>
                        {error ? <ErrorNotice message={error} /> : null}
                        {created ? (
                            <Card>
                                <Muted>게스트 1명당 1회만 사용할 수 있어요. {guestInvitationExpiry(created.expiresAt)}까지 유효해요.</Muted>
                                <Text selectable style={styles.link}>{created.url}</Text>
                                <SecondaryButton label="다시 공유하기" onPress={() => { void share(created.url); }} />
                            </Card>
                        ) : null}

                        <Text accessibilityRole="header" style={styles.section}>
                            {history.length ? `내가 만든 초대 링크 (${availableCount}개 사용 가능 · 총 ${history.length}개)` : '내가 만든 초대 링크'}
                        </Text>
                        {history.length === 0 ? <Muted>아직 만든 초대 링크가 없어요.</Muted> : null}
                        {history.slice(0, 10).map(item => (
                            <View key={item.id} style={styles.row}>
                                <View style={styles.rowText}>
                                    <Text style={[styles.status, item.status !== 'AVAILABLE' && styles.statusInactive]}>{guestInvitationStatusLabel[item.status]}</Text>
                                    <Text style={styles.expiry}>만료 {guestInvitationExpiry(item.expiresAt)}</Text>
                                </View>
                                {canRevokeGuestInvitation(item) ? <TextButton label="회수" onPress={() => confirmRevoke(item)} /> : null}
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

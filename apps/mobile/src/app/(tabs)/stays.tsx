import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert } from 'react-native';
import { getApiErrorMessage, userFacingMessage } from '@boardbuddy/shared/lib/apiError';
import { cancelCopy, splitStays, stayDateLabel, stayStatusLabel, type ActiveStay } from '@boardbuddy/shared/lib/memberStays';
import { kstDateKey } from '@boardbuddy/shared/lib/stayDate';
import { cancelReservation, fetchCurrentUser, getMyReservations } from '@boardbuddy/shared/services/member';
import { SeasonPassCard } from '../../components/SeasonPassCard';
import { useFocusedLoad } from '../../lib/useFocusedLoad';
import { Badge, Body, Card, ErrorNotice, Muted, PrimaryButton, SecondaryButton, SectionTitle, TabScreen } from '../../lib/ui';

const badgeTone = (stay: ActiveStay) => stay.state === 'confirmed' ? 'navy' : stay.state === 'pending_approval' ? 'amber' : 'slate';

const stateNote = (stay: ActiveStay) =>
    stay.state === 'pending_approval' ? '운영진 승인을 기다리고 있어요. 승인되면 확정돼요.'
    : stay.state === 'waiting' ? '자리가 나면 자동으로 확정되고 알림으로 알려드려요.'
    : null;

/** The member's stays across crews: upcoming ones can be cancelled, past ones are listed. */
export default function Stays() {
    const { date: focusDate } = useLocalSearchParams<{ date?: string }>();
    const [busyId, setBusyId] = useState<number | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const [actionError, setActionError] = useState<string | null>(null);
    const load = useCallback(async () => {
        const [user, stays] = await Promise.all([fetchCurrentUser(), getMyReservations()]);
        // loadedAt reloads the pass card whenever the stays reload (focus, pull to refresh, cancellation).
        return { ...splitStays(stays, kstDateKey()), crewId: user.crew?.crewId ?? null, loadedAt: Date.now() };
    }, []);
    const { data, error, loading, refreshing, refresh, reload } = useFocusedLoad(load, '예약 현황을 불러오지 못했어요.');

    const cancel = async (stay: ActiveStay) => {
        if (stay.crew_id == null || busyId !== null) return;
        setBusyId(stay.reservation_id);
        setActionError(null);
        setNotice(null);
        try {
            const result = await cancelReservation(stay.crew_id, stay.reservation_id);
            if (!result.success) throw new Error(userFacingMessage(result.message) ?? '취소하지 못했어요.');
            setNotice(`${stayDateLabel(stay.date)} ${cancelCopy(stay.state).done}`);
            await reload();
        } catch (failure) {
            // Transport errors ("Network Error") and English server messages fall back to Korean copy.
            setActionError(getApiErrorMessage(failure)
                ?? (failure instanceof Error ? userFacingMessage(failure.message) : undefined)
                ?? '취소하지 못했어요. 다시 확인해 주세요.');
        } finally {
            setBusyId(null);
        }
    };

    const confirmCancel = (stay: ActiveStay) => {
        const copy = cancelCopy(stay.state);
        Alert.alert(copy.title, `${stayDateLabel(stay.date)} · ${copy.body}`, [
            { text: '닫기', style: 'cancel' },
            { text: '취소하기', style: 'destructive', onPress: () => { void cancel(stay); } },
        ]);
    };

    return (
        <TabScreen title="나의 시즌방" refreshing={refreshing} onRefresh={refresh}>
            {error ? <ErrorNotice message={error} onRetry={refresh} /> : null}
            {actionError ? <ErrorNotice message={actionError} /> : null}
            {notice ? <Muted>{notice}</Muted> : null}
            {loading && !data ? <Muted>예약 현황을 확인하고 있어요.</Muted> : null}
            {data?.crewId != null ? <SeasonPassCard crewId={data.crewId} refreshKey={data.loadedAt} /> : null}

            {data ? <SectionTitle>예정</SectionTitle> : null}
            {data && data.upcoming.length === 0 ? <Card><Muted>예정된 시즌방이 없어요.</Muted></Card> : null}
            {data?.upcoming.map(stay => (
                <Card key={stay.reservation_id} highlighted={stay.date === focusDate}>
                    <Body>{stayDateLabel(stay.date)}</Body>
                    <Badge label={stayStatusLabel(stay)} tone={badgeTone(stay)} />
                    {stateNote(stay) ? <Muted>{stateNote(stay)}</Muted> : null}
                    {stay.teaching ? <Muted>강습 신청함</Muted> : null}
                    {stay.crew_id != null ? (
                        <SecondaryButton
                            label={busyId === stay.reservation_id ? '처리 중…' : cancelCopy(stay.state).action}
                            onPress={() => confirmCancel(stay)}
                            disabled={busyId !== null}
                            destructive
                        />
                    ) : null}
                </Card>
            ))}
            {data ? <PrimaryButton label="예약하기" onPress={() => router.push('/book')} /> : null}

            {data && data.past.length > 0 ? <SectionTitle>지난 일정</SectionTitle> : null}
            {data?.past.map(stay => (
                <Card key={stay.reservation_id} highlighted={stay.date === focusDate}>
                    <Body>{stayDateLabel(stay.date)}</Body>
                    <Muted>{stayStatusLabel(stay)}</Muted>
                </Card>
            ))}
        </TabScreen>
    );
}

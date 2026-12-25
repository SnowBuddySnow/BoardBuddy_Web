import { eventsEnabled } from '../../lib/platform';
import { router } from 'expo-router';
import { useCallback } from 'react';
import { splitStays, stayDateLabel, stayStatusLabel, type ActiveStay } from '@boardbuddy/shared/lib/memberStays';
import { inReservationSeason } from '@boardbuddy/shared/lib/reservationSeason';
import { kstDateKey } from '@boardbuddy/shared/lib/stayDate';
import { fetchCrewDetail, fetchCurrentUser, getMyReservations } from '@boardbuddy/shared/services/member';
import { isFeatureEnabled } from '../../lib/featureFlags';
import { useFocusedLoad } from '../../lib/useFocusedLoad';
import { refreshUnreadCount, useUnreadCount } from '../../lib/unread';
import { Badge, Body, Card, ErrorNotice, Muted, PrimaryButton, SecondaryButton, SectionTitle, TabScreen } from '../../lib/ui';

const badgeTone = (stay: ActiveStay) => stay.state === 'confirmed' ? 'navy' : stay.state === 'pending_approval' ? 'amber' : 'slate';

/** Member home: crew, the next stays and unread notifications. */
export default function Home() {
    const unread = useUnreadCount();
    const load = useCallback(async () => {
        const [user, stays] = await Promise.all([fetchCurrentUser(), getMyReservations(), refreshUnreadCount()]);
        // Guest invitations need the crew's season-house settings; home still works without them.
        // The entry also follows the guest self-booking release, and stays hidden when flags cannot be read.
        const [crew, guestRelease] = await Promise.all([
            user.crew ? fetchCrewDetail(user.crew.crewId).catch(() => null) : null,
            isFeatureEnabled('season-guest-self-booking'),
        ]);
        const guestsAllowed = guestRelease && inReservationSeason() && crew != null && crew.seasonHouseActive !== false && crew.seasonHouseGuestEnabled !== false;
        // Unknown (the crew could not be read) keeps booking available; the server decides either way.
        const seasonHouseClosed = crew?.seasonHouseActive === false;
        return { user, guestsAllowed, seasonHouseClosed, upcoming: splitStays(stays, kstDateKey()).upcoming };
    }, []);
    const { data, error, loading, refreshing, refresh } = useFocusedLoad(load, '정보를 불러오지 못했어요.');

    const next = data?.upcoming[0];
    const later = data?.upcoming.slice(1, 3) ?? [];

    return (
        <TabScreen title={data ? `${data.user.name}님, 안녕하세요` : 'BoardBuddy'} refreshing={refreshing} onRefresh={refresh}>
            {error ? <ErrorNotice message={error} onRetry={refresh} /> : null}
            {loading && !data ? <Muted>불러오는 중이에요.</Muted> : null}

            {data && !data.user.crew ? (
                <Card>
                    <Body>아직 소속 크루가 없어요.</Body>
                    <Muted>크루에 가입하면 시즌방을 예약할 수 있어요.</Muted>
                    <PrimaryButton label="크루 찾기" onPress={() => router.push('/crew')} />
                </Card>
            ) : null}

            {data?.user.crew ? (
                <>
                    <Card onPress={() => router.push('/crew')}><Body>{data.user.crew.crewName} · 크루원 보기</Body></Card>
                    <SectionTitle>다음 시즌방</SectionTitle>
                    {next ? (
                        <Card onPress={() => router.navigate({ pathname: '/stays', params: { date: next.date } })} accessibilityLabel={`${stayDateLabel(next.date)} ${stayStatusLabel(next)}`}>
                            <Body>{stayDateLabel(next.date)}</Body>
                            <Badge label={stayStatusLabel(next)} tone={badgeTone(next)} />
                        </Card>
                    ) : (
                        <Card><Muted>예정된 시즌방이 없어요.</Muted></Card>
                    )}
                    {later.map(stay => (
                        <Card key={stay.reservation_id} onPress={() => router.navigate({ pathname: '/stays', params: { date: stay.date } })} accessibilityLabel={`${stayDateLabel(stay.date)} ${stayStatusLabel(stay)}`}>
                            <Body>{stayDateLabel(stay.date)}</Body>
                            <Badge label={stayStatusLabel(stay)} tone={badgeTone(stay)} />
                        </Card>
                    ))}
                    {data.seasonHouseClosed ? (
                        <Card>
                            <Body>현재 시즌방이 오픈되지 않았습니다.</Body>
                            <Muted>오픈되면 홈에서 바로 예약할 수 있어요.</Muted>
                        </Card>
                    ) : <PrimaryButton label="예약하기" onPress={() => router.push('/book')} />}
                    {data.guestsAllowed ? <SecondaryButton label="게스트 초대 보내기" onPress={() => router.push('/guest-invite')} /> : null}
                </>
            ) : null}

            {data ? (
                <>
                    {eventsEnabled ? <SecondaryButton label="모임과 내 신청" onPress={() => router.push('/events')} /> : null}
                    <SecondaryButton label="초대 QR 스캔"  onPress={() => router.push('/scan')} />
                    <SectionTitle>알림</SectionTitle>
                    <Card onPress={() => router.navigate('/notifications')}>
                        <Body>{unread > 0 ? `읽지 않은 알림 ${unread}개` : '새 알림이 없어요.'}</Body>
                    </Card>
                </>
            ) : null}
        </TabScreen>
    );
}

import { Redirect, router } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert } from 'react-native';
import { getAccessToken } from '@boardbuddy/shared/lib/session';
import { fetchCurrentUser } from '@boardbuddy/shared/services/member';
import { applications, joinedCrew, requestMembership, searchCrews, withdrawApplication } from '@boardbuddy/shared/services/memberCrew';
import { Field, Page, useAction } from '../lib/memberUi';
import { Body, Card, ErrorNotice, Muted, PrimaryButton, Row, SecondaryButton, SectionTitle } from '../lib/ui';
import { useFocusedLoad } from '../lib/useFocusedLoad';

export default function CrewRoute() {
    return getAccessToken() ? <Crew /> : <Redirect href="/sign-in" />;
}

function Crew() {
    const [input, setInput] = useState('');
    const [query, setQuery] = useState('');
    const action = useAction();
    const load = useCallback(async () => {
        const { crew } = await fetchCurrentUser();
        if (crew) return { joined: true as const, ...await joinedCrew(crew.crewId) };
        const [results, mine] = await Promise.all([searchCrews(query), applications()]);
        return { joined: false as const, query, results, pending: mine.filter(a => a.status === 'PENDING') };
    }, [query]);
    const { data, error, refresh, reload } = useFocusedLoad(load, '크루 정보를 불러오지 못했어요.');
    const ready = data && !error && (data.joined || data.query === query);
    return <Page title={data?.joined ? '내 크루' : '크루 찾기'}>
        {error ? <ErrorNotice message={error} onRetry={refresh} /> : null}
        {action.notice}
        {!ready && !error ? <Muted>크루를 불러오는 중이에요.</Muted> : null}
        {ready && data.joined ? <>
            <Card highlighted>
                <Body>{data.detail.crewName ?? data.detail.name}</Body>
                {data.detail.univ ? <Muted>{data.detail.univ}</Muted> : null}
                <Muted>{data.members?.length ?? data.detail.member_count}명</Muted>
            </Card>
            {data.members ? <>
                <SectionTitle>크루원</SectionTitle>
                {data.members.map(m => <Card key={m.user_id}><Row label={m.name}
                    value={m.role === 'CREW_CAPTAIN' ? '크루장' : m.role === 'CREW_MANAGER' ? '매니저' : '크루원'} /></Card>)}
            </> : <Card>
                <Body>아직 크루 운영 전이에요</Body>
                <Muted>지금도 크루원으로 모임에 신청할 수 있어요. 크루 운영이 시작되면 크루원 명단을 볼 수 있어요.</Muted>
            </Card>}
        </> : null}
        {ready && !data.joined ? <>
            <SecondaryButton label="초대 링크 또는 QR로 가입" onPress={() => router.push('/scan')} />
            {data.pending.map(a => <Card key={a.application_id}>
                <Body>{a.crew_name} · 승인 대기 중</Body>
                <SecondaryButton label="신청 취소" disabled={action.busy} onPress={() => Alert.alert('가입 신청을 취소할까요?', a.crew_name, [
                    { text: '유지', style: 'cancel' }, { text: '신청 취소', style: 'destructive', onPress: () => void action.run(async () => {
                        await withdrawApplication(a.application_id);
                        await reload();
                    }) },
                ])} />
            </Card>)}
            <Field label="크루명, 학교 또는 크루 코드" value={input} onChangeText={setInput} maxLength={80} />
            <PrimaryButton label="검색" onPress={() => input.trim() === query ? refresh() : setQuery(input.trim())} />
            {!data.results.length ? <Muted>검색 결과가 없어요. 다른 이름으로 검색해 보세요.</Muted> : null}
            {data.results.map(c => <Card key={c.crewId}>
                <Body>{c.crewName}</Body>
                <Muted>{c.schoolName ? c.schoolName + ' · ' : ''}{c.memberCount}명</Muted>
                {c.schoolVerificationRequired ? <Muted>학교 인증이 필요해요.</Muted> : null}
                {c.joinRequestsClosed ? <Muted>초대 링크로만 가입할 수 있어요.</Muted> :
                    <SecondaryButton label="가입 신청" disabled={action.busy || data.pending.some(a => a.crew_id === c.crewId)}
                        onPress={() => Alert.alert(c.crewName, '이 크루에 가입을 신청할까요?', [
                            { text: '취소', style: 'cancel' }, { text: '신청', onPress: () => void action.run(async () => {
                                const result = await requestMembership(c.crewId);
                                Alert.alert(result?.status === 'JOINED' ? '가입이 완료됐어요.' : '가입 신청을 보냈어요.');
                                await reload();
                            }) },
                        ])} />}
            </Card>)}
        </> : null}
    </Page>;
}

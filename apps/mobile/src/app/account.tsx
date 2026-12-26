import { Redirect } from 'expo-router';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useState } from 'react';
import { Alert } from 'react-native';
import { getAccessToken, getAuthSessionLineage } from '@boardbuddy/shared/lib/session';
import { fetchCurrentUser } from '@boardbuddy/shared/services/member';
import { deleteAccount, exportAccount, leaveCrew, setPhoneConsent } from '@boardbuddy/shared/services/memberAccount';
import { SchoolEmail } from '../components/SchoolEmail';
import { Field, Page, useAction } from '../lib/memberUi';
import { Body, Card, ErrorNotice, Muted, SecondaryButton, SectionTitle } from '../lib/ui';
import { useFocusedLoad } from '../lib/useFocusedLoad';
import { returnToSignIn } from '../lib/returnToSignIn';
import { signOutDeletedAccount } from '../lib/signOut';

async function shareExport() {
    const owner = getAuthSessionLineage();
    if (!await Sharing.isAvailableAsync()) throw new Error('Unavailable');
    const data = await exportAccount();
    if (getAuthSessionLineage() !== owner) return;
    const file = new File(Paths.cache, 'boardbuddy-' + Date.now() + '.json');
    try {
        file.create();
        file.write(JSON.stringify(data, null, 2));
        await Sharing.shareAsync(file.uri, { mimeType: 'application/json', UTI: 'public.json' });
    } finally {
        if (file.exists) file.delete();
    }
}

export default function AccountRoute() {
    return getAccessToken() ? <Account /> : <Redirect href="/sign-in" />;
}

function Account() {
    const { data: user, error, refresh, reload } = useFocusedLoad(fetchCurrentUser, '계정을 불러오지 못했어요.');
    const [email, setEmail] = useState('');
    const action = useAction();
    function confirm(title: string, message: string, work: () => Promise<void>, destructive = false) {
        const owner = getAuthSessionLineage();
        Alert.alert(title, message, [
            { text: '취소', style: 'cancel' },
            { text: '확인', style: destructive ? 'destructive' : 'default', onPress: () => {
                if (owner === getAuthSessionLineage()) void action.run(work);
            } },
        ]);
    }
    if (!user || error) return <Page title="계정 관리">{error ? <ErrorNotice message={error} onRetry={refresh} /> :
        <Muted>계정을 불러오는 중이에요.</Muted>}</Page>;
    const always = user.phoneSharingAlways === true;
    const crew = user.crew;
    return <Page title="계정 관리">
        {action.notice}
        <Card>
            <Body>{user.name} · {user.userType === 'KUSBF' ? '학생' : '일반 회원'}</Body>
            <Muted>{user.phoneNumber}</Muted>
            {user.school ? <Muted>{user.school} {user.studentId}</Muted> : null}
        </Card>
        {user.userType === 'KUSBF' ? <>
            <SectionTitle>학교 인증</SectionTitle>
            {user.universityVerificationStatus === 'VERIFIED' ? <Body>학교 인증 완료</Body> : <>
                <Field label="학교 이메일" keyboardType="email-address" value={email} onChangeText={setEmail} />
                <SchoolEmail key={email} email={email} verified={() => void reload()} />
            </>}
        </> : null}
        <SectionTitle>전화번호 제공</SectionTitle>
        <Body>{always ? '항상 동의' : '매번 선택'}</Body>
        <Muted>시즌방 운영진이 예약 확인과 안전 연락에 사용할 수 있어요. 항상 동의는 이 화면에서 언제든 철회할 수 있어요.</Muted>
        <SecondaryButton label={always ? '항상 동의 철회' : '항상 동의로 변경'} disabled={action.busy} onPress={() =>
            confirm('전화번호 제공 설정을 변경할까요?', always ? '앞으로는 예약할 때 선택해요.' :
                '동의할 때부터 철회하거나 크루를 나갈 때까지 운영진이 전화번호를 볼 수 있어요. 동의하지 않아도 매번 선택할 수 있어요.', async () => {
                await setPhoneConsent(!always);
                await reload();
            })} />
        <SectionTitle>개인정보</SectionTitle>
        <SecondaryButton label="내 정보 파일로 저장" disabled={action.busy} onPress={() =>
            confirm('내 정보를 내보낼까요?', '개인정보가 포함된 파일입니다. 안전한 저장 위치를 선택해 주세요.', shareExport)} />
        {crew ? <SecondaryButton label={crew.crewName + ' 탈퇴'} destructive disabled={action.busy}
            onPress={() => confirm('크루를 탈퇴할까요?', '예정된 예약을 먼저 확인해 주세요. 크루장은 권한을 이전해야 해요.',
                async () => { await leaveCrew(crew.crewId); await reload(); }, true)} /> : null}
        <SecondaryButton label="회원 탈퇴" destructive disabled={action.busy} onPress={() =>
            confirm('보드버디를 탈퇴할까요?', '탈퇴 후 다시 가입하면 새 계정으로 시작해요. 이 작업은 되돌릴 수 없어요.', async () => {
                await deleteAccount();
                await signOutDeletedAccount();
                returnToSignIn();
            }, true)} />
    </Page>;
}

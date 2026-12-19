import * as Application from 'expo-application';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert } from 'react-native';
import { fetchCurrentUser } from '@boardbuddy/shared/services/member';
import { signOut } from '../../lib/signOut';
import { resetUnreadCount } from '../../lib/unread';
import { useFocusedLoad } from '../../lib/useFocusedLoad';
import { openWeb } from '../../lib/web';
import { Card, ErrorNotice, Muted, Row, SecondaryButton, SectionTitle, TabScreen } from '../../lib/ui';

const providerLabels: Record<string, string> = { KAKAO: '카카오', NAVER: '네이버', APPLE: 'Apple' };
const providerLabel = (provider: string) => providerLabels[provider.toUpperCase()] ?? provider;

/** Profile summary, web hand-offs for account settings and legal documents, and sign-out. */
export default function Me() {
    const [signingOut, setSigningOut] = useState(false);
    const load = useCallback(() => fetchCurrentUser(), []);
    const { data: user, error, loading, refreshing, refresh } = useFocusedLoad(load, '내 정보를 불러오지 못했어요.');
    const version = Application.nativeApplicationVersion ?? Constants.expoConfig?.version ?? '';

    const providers = user ? (user.socialProviders?.length ? user.socialProviders : [user.socialProvider]).filter(Boolean) : [];

    const leave = async () => {
        if (signingOut) return;
        setSigningOut(true);
        try {
            if (!(await signOut())) {
                Alert.alert('로그아웃했어요', '이 기기에서 로그인 정보를 지우지 못했어요. 앱을 다시 열었을 때 로그인되어 있다면 다시 로그아웃해 주세요.');
            }
        } finally {
            resetUnreadCount();
            router.replace('/sign-in');
        }
    };

    return (
        <TabScreen title="내 정보" refreshing={refreshing} onRefresh={refresh}>
            {error ? <ErrorNotice message={error} onRetry={refresh} /> : null}
            {loading && !user ? <Muted>불러오는 중이에요.</Muted> : null}
            {user ? (
                <Card>
                    <Row label="이름" value={user.name} />
                    <Row label="크루" value={user.crew?.crewName ?? '없음'} />
                    {user.school ? <Row label="학교" value={user.school} /> : null}
                    {user.email ? <Row label="이메일" value={user.email} /> : null}
                    {providers.length ? <Row label="로그인" value={providers.map(providerLabel).join(', ')} /> : null}
                </Card>
            ) : null}

            <SectionTitle>계정</SectionTitle>
            <Muted>전화번호 제공 설정, 개인정보 내려받기와 회원 탈퇴는 웹의 계정 관리에서 할 수 있어요.</Muted>
            <SecondaryButton label="웹에서 계정 관리" onPress={() => openWeb('account_info')} />

            <SectionTitle>약관</SectionTitle>
            <SecondaryButton label="개인정보처리방침" onPress={() => openWeb('privacy_policy')} />
            <SecondaryButton label="이용약관" onPress={() => openWeb('terms_of_service')} />

            <SecondaryButton label={signingOut ? '로그아웃 중…' : '로그아웃'} onPress={() => { void leave(); }} disabled={signingOut} destructive />
            {version ? <Muted>앱 버전 {version}</Muted> : null}
        </TabScreen>
    );
}

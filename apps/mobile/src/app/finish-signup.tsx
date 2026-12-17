import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { Linking } from 'react-native';
import { signOutSession } from '@boardbuddy/shared/services/authSession';
import { webUrl } from '../lib/platform';
import { Body, PrimaryButton, Screen, Title } from '../lib/ui';

/**
 * Mobile v1 covers member journeys only. A new account (signup) or one without a member type is
 * finished on the web; the app drops its partial session so nothing lingers in the keychain.
 */
export default function FinishSignup() {
    const { step } = useLocalSearchParams<{ step?: string }>();

    useEffect(() => {
        void signOutSession();
    }, []);

    return (
        <Screen>
            <Title>{step === 'profile-type-needed' ? '회원 유형을 선택해 주세요' : '가입을 마쳐 주세요'}</Title>
            <Body>BoardBuddy 웹에서 가입을 마친 뒤 앱에서 다시 로그인하면 바로 이용할 수 있어요.</Body>
            <PrimaryButton label="웹에서 계속하기" onPress={() => { void Linking.openURL(webUrl); }} />
            <PrimaryButton label="로그인 화면으로" onPress={() => router.replace('/sign-in')} />
        </Screen>
    );
}

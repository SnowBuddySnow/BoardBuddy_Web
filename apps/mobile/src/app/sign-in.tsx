import * as AppleAuthentication from 'expo-apple-authentication';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import { getApiErrorMessage } from '@boardbuddy/shared/lib/apiError';
import { getSignInNotice } from '@boardbuddy/shared/lib/session';
import type { SocialLoginOutcome } from '@boardbuddy/shared/services/socialLogin';
import { isAppleSignInAvailable, SignInCancelled, signInWithApple } from '../lib/signIn';
import { Body, Screen, Title } from '../lib/ui';

/**
 * Sign-in entry. Sign in with Apple is live on iOS once the server enables it. Kakao and Naver
 * follow once their native app keys are registered for the bundle ID.
 */
export default function SignIn() {
    const notice = getSignInNotice();
    const [appleAvailable, setAppleAvailable] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        let active = true;
        void isAppleSignInAvailable().then(available => { if (active) setAppleAvailable(available); });
        return () => { active = false; };
    }, []);

    const finish = (outcome: SocialLoginOutcome) => {
        router.replace(outcome === 'signed-in' ? '/home' : { pathname: '/finish-signup', params: { step: outcome } });
    };

    const startApple = async () => {
        if (busy) return;
        setBusy(true);
        setError(null);
        try {
            finish(await signInWithApple());
        } catch (failure) {
            if (!(failure instanceof SignInCancelled)) {
                setError(getApiErrorMessage(failure) ?? 'Apple 로그인을 완료하지 못했어요. 다시 시도해 주세요.');
            }
        } finally {
            setBusy(false);
        }
    };

    return (
        <Screen>
            <Title>BoardBuddy</Title>
            {notice ? <Body>{notice}</Body> : null}
            {appleAvailable ? (
                <AppleAuthentication.AppleAuthenticationButton
                    buttonType={AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN}
                    buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
                    cornerRadius={12}
                    style={styles.appleButton}
                    onPress={() => { void startApple(); }}
                />
            ) : null}
            <Body>카카오·네이버 로그인은 곧 추가돼요.</Body>
            {error ? <Body>{error}</Body> : null}
        </Screen>
    );
}

const styles = StyleSheet.create({
    appleButton: { height: 52, width: '100%' },
});

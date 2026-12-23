import * as AppleAuthentication from 'expo-apple-authentication';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet } from 'react-native';
import { getApiErrorMessage } from '@boardbuddy/shared/lib/apiError';
import { getSignInNotice } from '@boardbuddy/shared/lib/session';
import { beginProfileSelection, Signup } from '../components/Signup';
import type { ProviderAvailability, SocialLoginOutcome } from '@boardbuddy/shared/services/socialLogin';
import { appleSignInAvailability, SignInCancelled, signInOnWeb, signInWithApple } from '../lib/signIn';
import { Body, PrimaryButton, Screen, Title } from '../lib/ui';

/**
 * Sign-in entry. Kakao and Naver use the BoardBuddy Web login in the system sign-in browser. Sign in
 * with Apple appears on iOS once the server allows it (the `apple-sign-in` flag).
 */
export default function SignIn() {
    const [signup, setSignup] = useState<{ refresh: string | null }>();
    const notice = getSignInNotice();
    const [apple, setApple] = useState<ProviderAvailability | 'checking'>('checking');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const busyRef = useRef(false);

    const checkApple = useCallback(() => {
        void appleSignInAvailability().then(setApple);
    }, []);

    useEffect(() => {
        checkApple();
        // A failed check (offline at launch) is retried when the app comes back to the foreground.
        const subscription = AppState.addEventListener('change', state => {
            if (state === 'active') checkApple();
        });
        return () => subscription.remove();
    }, [checkApple]);

    const finish = async (outcome: SocialLoginOutcome) => {
        if (outcome === 'signed-in') {
            router.replace('/home');
            return;
        }
        setSignup({ refresh: outcome === 'profile-type-needed' ? beginProfileSelection() : null });
    };

    const run = async (start: () => Promise<SocialLoginOutcome>, fallback: string) => {
        if (busyRef.current) return;
        busyRef.current = true;
        setBusy(true);
        setError(null);
        try {
            await finish(await start());
        } catch (failure) {
            if (!(failure instanceof SignInCancelled)) setError(getApiErrorMessage(failure) ?? fallback);
        } finally {
            busyRef.current = false;
            setBusy(false);
        }
    };

    if (signup) return <Signup pendingRefresh={signup.refresh} cancel={() => setSignup(undefined)} />;
    return (
        <Screen>
            <Title>BoardBuddy</Title>
            {notice ? <Body>{notice}</Body> : null}
            <PrimaryButton
                label={busy ? '로그인 중…' : '카카오·네이버로 로그인'}
                disabled={busy}
                onPress={() => { void run(signInOnWeb, '로그인을 완료하지 못했어요. 다시 시도해 주세요.'); }}
            />
            <Body>BoardBuddy 웹 로그인 화면이 열려요. 처음이라면 그 화면에서 가입까지 마칠 수 있어요.</Body>
            {apple === 'enabled' ? (
                <AppleAuthentication.AppleAuthenticationButton
                    buttonType={AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN}
                    buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
                    cornerRadius={12}
                    style={styles.appleButton}
                    onPress={() => { void run(signInWithApple, 'Apple 로그인을 완료하지 못했어요. 다시 시도해 주세요.'); }}
                />
            ) : null}
            {apple === 'unreachable' ? (
                <PrimaryButton label="로그인 방법 다시 확인" onPress={checkApple} disabled={busy} />
            ) : null}
            <PrimaryButton label="게스트 초대 QR 확인" disabled={busy} onPress={() => router.push('/scan')} />
            {error ? <Body>{error}</Body> : null}
        </Screen>
    );
}

const styles = StyleSheet.create({
    appleButton: { height: 52, width: '100%' },
});

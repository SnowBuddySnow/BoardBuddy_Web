import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { getApiErrorMessage } from '@boardbuddy/shared/lib/apiError';
import { signOutSession } from '@boardbuddy/shared/services/authSession';
import { SignInCancelled, signInOnWeb } from '../lib/signIn';
import { Body, PrimaryButton, Screen, Title } from '../lib/ui';

/**
 * Mobile v1 covers member journeys only. A new account, or one without a member type, finishes on the
 * BoardBuddy Web in the sign-in browser and comes straight back signed in.
 *
 * The partial session is dropped at sign-in (sign-in.tsx), not here, so opening this route from a link
 * never signs anyone out.
 */
export default function FinishSignup() {
    const { step } = useLocalSearchParams<{ step?: string }>();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const busyRef = useRef(false);

    const continueOnWeb = async () => {
        if (busyRef.current) return;
        busyRef.current = true;
        setBusy(true);
        setError(null);
        try {
            const outcome = await signInOnWeb();
            if (outcome === 'signed-in') {
                router.replace('/home');
                return;
            }
            // Not a finished member yet: keep no session, so '로그인 화면으로' cannot open the home tab.
            await signOutSession();
            setError('웹에서 회원 유형 선택을 마친 뒤 다시 시도해 주세요.');
        } catch (failure) {
            if (!(failure instanceof SignInCancelled)) {
                setError(getApiErrorMessage(failure) ?? '가입을 이어가지 못했어요. 다시 시도해 주세요.');
            }
        } finally {
            busyRef.current = false;
            setBusy(false);
        }
    };

    return (
        <Screen>
            <Title>{step === 'profile-type-needed' ? '회원 유형을 선택해 주세요' : '가입을 마쳐 주세요'}</Title>
            <Body>BoardBuddy 웹에서 가입을 마치면 앱으로 바로 돌아와요.</Body>
            <PrimaryButton label={busy ? '여는 중…' : '웹에서 가입 마치기'} disabled={busy} onPress={() => { void continueOnWeb(); }} />
            <PrimaryButton label="로그인 화면으로" disabled={busy} onPress={() => router.replace('/')} />
            {error ? <Body>{error}</Body> : null}
        </Screen>
    );
}

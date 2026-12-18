import { getSignInNotice } from '@boardbuddy/shared/lib/session';
import { Body, Screen, Title } from '../lib/ui';

/**
 * Sign-in entry. Kakao, Naver and Sign in with Apple are added with the native login SDKs in the
 * next PR; they need the confirmed bundle ID registered with each provider.
 */
export default function SignIn() {
    const notice = getSignInNotice();
    return (
        <Screen>
            <Title>BoardBuddy</Title>
            {notice ? <Body>{notice}</Body> : null}
            <Body>카카오, 네이버, Apple 로그인을 준비하고 있어요.</Body>
        </Screen>
    );
}

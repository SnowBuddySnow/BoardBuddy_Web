import { router } from 'expo-router';
import { useEffect } from 'react';
import { Body, Screen } from '../lib/ui';

/**
 * `boardbuddy://auth?code=…` is where the Web hands a sign-in back. The sign-in browser delivers it to
 * the screen that opened it (sign-in or finish-signup), which redeems the code; on Android the router
 * also opens this route. It only steps back to that screen instead of showing an unmatched route, and
 * the code here is never used.
 */
export default function AuthReturn() {
    useEffect(() => {
        if (router.canGoBack()) router.back();
        else router.replace('/');
    }, []);
    return (
        <Screen>
            <Body>로그인을 확인하는 중이에요…</Body>
        </Screen>
    );
}

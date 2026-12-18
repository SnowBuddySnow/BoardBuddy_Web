import { signOutSession } from '@boardbuddy/shared/services/authSession';
import {
    createNativeHandoff,
    isAllowedNativeRedirect,
    isValidCodeChallenge,
    nativeRedirectWithCode,
} from '@boardbuddy/shared/services/nativeHandoff';

/*
 * The mobile app opens this site in its sign-in browser with `native_challenge` and
 * `native_redirect`. The intent survives Kakao's popup, Naver's redirect and signup in
 * sessionStorage, and once the member is signed in the session goes back to the app.
 */

const KEY = 'bb.native-handoff.v1';
const MAX_AGE_MS = 30 * 60 * 1000;

interface NativeHandoffIntent {
    challenge: string;
    redirect: string;
    createdAt: number;
}

/** Moves the app's parameters from the URL into sessionStorage. Call once on startup. */
export function captureNativeHandoffIntent(): void {
    let url: URL;
    try {
        url = new URL(window.location.href);
    } catch {
        return;
    }
    const challenge = url.searchParams.get('native_challenge');
    const redirect = url.searchParams.get('native_redirect');
    if (challenge === null && redirect === null) return;
    url.searchParams.delete('native_challenge');
    url.searchParams.delete('native_redirect');
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
    if (!isValidCodeChallenge(challenge) || !isAllowedNativeRedirect(redirect)) return;
    try {
        sessionStorage.setItem(KEY, JSON.stringify({ challenge, redirect, createdAt: Date.now() } satisfies NativeHandoffIntent));
    } catch {
        // Private mode without storage: the app shows its own retry when nothing comes back.
    }
}

function readIntent(now = Date.now()): NativeHandoffIntent | null {
    try {
        const raw = sessionStorage.getItem(KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as Partial<NativeHandoffIntent>;
        if (!isValidCodeChallenge(parsed.challenge) || !isAllowedNativeRedirect(parsed.redirect)
            || typeof parsed.createdAt !== 'number' || now - parsed.createdAt > MAX_AGE_MS || parsed.createdAt > now) {
            sessionStorage.removeItem(KEY);
            return null;
        }
        return parsed as NativeHandoffIntent;
    } catch {
        return null;
    }
}

export const hasNativeHandoffIntent = () => readIntent() !== null;

let inFlight = false;

/**
 * Sends the signed-in member back to the app. The Web session is signed out first so the system
 * browser keeps no BoardBuddy login. Returns false when there is nothing to hand off.
 */
export async function completeNativeHandoff(): Promise<boolean> {
    const intent = readIntent();
    if (!intent || inFlight) return false;
    inFlight = true;
    try {
        const code = await createNativeHandoff(intent.challenge);
        sessionStorage.removeItem(KEY);
        await signOutSession();
        window.location.replace(nativeRedirectWithCode(intent.redirect, code));
        return true;
    } catch {
        sessionStorage.removeItem(KEY);
        alert('앱으로 돌아가지 못했어요. 앱에서 다시 로그인해 주세요.');
        return false;
    } finally {
        inFlight = false;
    }
}

import { withRefreshTokenLocked } from '@boardbuddy/shared/lib/axios';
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
 * sessionStorage. Once the member is signed in they confirm, and the session goes back to the app.
 *
 * Any app can open this URL, and custom schemes are not owned, so a code only ever goes to the exact
 * app URL of this site's environment, and only after the member says yes on this page.
 */

const KEY = 'bb.native-handoff.v1';
const MAX_AGE_MS = 30 * 60 * 1000;

/** The app URLs each site may hand a code to (apps/mobile/app.config.ts schemes). */
const REDIRECTS_BY_HOST: Record<string, { protocols: readonly string[]; redirects: readonly string[] }> = {
    'www.boardbuddy.kr': { protocols: ['https:'], redirects: ['boardbuddy://auth'] },
    'boardbuddy.kr': { protocols: ['https:'], redirects: ['boardbuddy://auth'] },
    'stg.boardbuddy.kr': { protocols: ['https:'], redirects: ['boardbuddy-staging://auth', 'boardbuddy-development://auth'] },
    localhost: { protocols: ['http:', 'https:'], redirects: ['boardbuddy-development://auth'] },
    '127.0.0.1': { protocols: ['http:', 'https:'], redirects: ['boardbuddy-development://auth'] },
};

/** The app redirects this page may use; none on any other host, such as preview deployments. */
export function allowedNativeRedirects(location: Pick<Location, 'hostname' | 'protocol'> = window.location): readonly string[] {
    const site = REDIRECTS_BY_HOST[location.hostname.toLowerCase()];
    return site && site.protocols.includes(location.protocol) ? site.redirects : [];
}

interface NativeHandoffIntent {
    challenge: string;
    redirect: string;
    createdAt: number;
}

const forget = () => {
    try {
        sessionStorage.removeItem(KEY);
    } catch {
        // Nothing stored.
    }
};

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
    // A new, invalid request replaces any earlier one rather than reviving it.
    forget();
    if (!isValidCodeChallenge(challenge) || !isAllowedNativeRedirect(redirect, allowedNativeRedirects())) return;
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
        if (!isValidCodeChallenge(parsed.challenge) || !isAllowedNativeRedirect(parsed.redirect, allowedNativeRedirects())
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

/** The member declined: stay on the Web, signed in. */
export const cancelNativeHandoff = forget;

let inFlight = false;

/**
 * Sends the signed-in member back to the app, after they confirmed on this page. The handoff spends
 * this browser's session, so it then signs out locally too. Returns false when there is nothing to
 * hand off or it failed.
 */
export async function completeNativeHandoff(): Promise<string | null> {
    const intent = readIntent();
    if (!intent || inFlight) return null;
    inFlight = true;
    try {
        const code = await withRefreshTokenLocked(async refreshToken => {
            const issued = await createNativeHandoff(intent.challenge, refreshToken);
            // The server ended this session; drop it before a waiting refresh can present it.
            forget();
            await signOutSession();
            return issued;
        });
        const appUrl = nativeRedirectWithCode(intent.redirect, code);
        window.location.replace(appUrl);
        return appUrl;
    } catch {
        forget();
        alert('앱으로 돌아가지 못했어요. 앱에서 다시 로그인해 주세요.');
        return null;
    } finally {
        inFlight = false;
    }
}

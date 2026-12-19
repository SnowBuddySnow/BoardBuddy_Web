import {
    applySocialLogin,
    exchangeAppleCredential,
    requestAppleNonce,
    socialProviderAvailability,
    type SocialLoginOutcome,
} from '@boardbuddy/shared/services/socialLogin';

/** Sign in with Apple JS, Korean labels. Loaded only once Apple sign-in is on. */
const APPLE_JS = 'https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/ko_KR/appleid.auth.js';
/** Server nonces last 10 minutes; a prepared one is replaced well before that. */
const NONCE_FRESH_MS = 8 * 60_000;

export interface AppleSignInResponse { authorization?: { code?: string; id_token?: string; state?: string } }
interface AppleIdAuth {
    init(config: { clientId: string; scope: string; redirectURI: string; state: string; nonce: string; usePopup: boolean }): void;
    signIn(): Promise<AppleSignInResponse>;
}
declare global {
    interface Window { AppleID?: { auth: AppleIdAuth } }
}

/** The Services ID registered for the web with Apple. Without it, the web offers no Apple sign-in. */
export const appleServicesId = () => (import.meta.env.VITE_APPLE_SERVICES_ID ?? '').trim();

/** Must match a Return URL registered for the Services ID. The popup flow never navigates to it. */
export const appleRedirectUri = () => (import.meta.env.VITE_APPLE_REDIRECT_URI ?? '').trim() || `${window.location.origin}/`;

let script: Promise<AppleIdAuth> | null = null;
function loadAppleJs(): Promise<AppleIdAuth> {
    if (window.AppleID) return Promise.resolve(window.AppleID.auth);
    script ??= new Promise<AppleIdAuth>((resolve, reject) => {
        const tag = document.createElement('script');
        tag.src = APPLE_JS;
        tag.async = true;
        tag.onload = () => window.AppleID ? resolve(window.AppleID.auth) : reject(new Error('Apple JS unavailable'));
        tag.onerror = () => reject(new Error('Apple JS unavailable'));
        document.head.append(tag);
    }).catch(error => { script = null; throw error; });
    return script;
}

/** Everything the click needs, fetched beforehand: browsers block popups opened after a wait. */
export interface PreparedAppleSignIn { auth: AppleIdAuth; nonce: string; preparedAt: number }

/**
 * Loads Apple's script and a server nonce when Apple sign-in is offered: the `apple-sign-in` flag is
 * on, the server accepts Apple for this site, and a Services ID is configured. Null otherwise; throws
 * when the server or Apple's script cannot be reached, so the caller can offer a retry.
 */
export async function prepareAppleSignIn(): Promise<PreparedAppleSignIn | null> {
    if (!appleServicesId()) return null;
    // Asks with this site's Services ID: a server that would refuse its tokens keeps the button hidden.
    const availability = await socialProviderAvailability('apple', appleServicesId());
    // An unreachable server is a failure worth retrying, not a "no".
    if (availability === 'unreachable') throw new Error('Apple sign-in availability unreachable');
    if (availability !== 'enabled') return null;
    const [auth, nonce] = await Promise.all([loadAppleJs(), requestAppleNonce()]);
    return { auth, nonce, preparedAt: Date.now() };
}

export const isPreparedFresh = (prepared: PreparedAppleSignIn | null, now = Date.now()) =>
    prepared != null && now - prepared.preparedAt < NONCE_FRESH_MS;

const randomState = () => {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
};

/**
 * Opens Apple's popup with a prepared nonce and signs in with the result. Call it directly from the
 * click handler. The nonce is single use, so prepare again after every attempt.
 *
 * The session is stored only if [stillWanted] holds once the server answered (the invitation the login
 * started with is still current); otherwise nothing is stored and the result is `stale`.
 */
export async function signInWithAppleOnWeb(
    prepared: PreparedAppleSignIn,
    autoLogin: boolean,
    stillWanted: () => boolean = () => true,
): Promise<SocialLoginOutcome | 'cancelled' | 'stale'> {
    const state = randomState();
    const redirectUri = appleRedirectUri();
    prepared.auth.init({ clientId: appleServicesId(), scope: '', redirectURI: redirectUri, state, nonce: prepared.nonce, usePopup: true });
    let response: AppleSignInResponse;
    try {
        response = await prepared.auth.signIn();
    } catch (error) {
        const reason = (error as { error?: unknown } | null)?.error;
        if (reason === 'popup_closed_by_user' || reason === 'user_cancelled_authorize') return 'cancelled';
        throw error;
    }
    const authorization = response.authorization;
    if (!authorization?.id_token || authorization.state !== state) throw new Error('Invalid Apple response');
    const payload = await exchangeAppleCredential({
        identityToken: authorization.id_token,
        nonce: prepared.nonce,
        authorizationCode: authorization.code,
        redirectUri,
    });
    if (!stillWanted()) return 'stale';
    return applySocialLogin(payload, autoLogin);
}

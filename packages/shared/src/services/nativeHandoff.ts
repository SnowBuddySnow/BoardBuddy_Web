import { createPublicApiClient } from '../lib/publicApiClient';
import { saveAccountId, saveAuthTokens, setAutoLoginPreference } from '../lib/session';
import type { SocialLoginOutcome } from './socialLogin';

/*
 * Moving a sign-in finished on the Web into the native app (Backend #159).
 *
 * 1. The app makes a random verifier and opens the Web login with BASE64URL(SHA-256(verifier)).
 * 2. Once the member is signed in there and confirms, the Web spends its own refresh token for a
 *    one-time code bound to that challenge ({@link createNativeHandoff}) and redirects to the app.
 * 3. The app redeems the code with its verifier for a native session ({@link redeemNativeHandoff}).
 */

const publicClient = createPublicApiClient({ timeout: 10_000 });

/**
 * Web: a one-time code for the app that opened this browser. The Web session's refresh token is the
 * credential and the server ends that session, so call it while no refresh can rotate the token
 * (`withRefreshTokenLocked`) and sign out locally afterwards.
 */
export const createNativeHandoff = async (codeChallenge: string, refreshToken: string): Promise<string> => {
    const response = await publicClient.post<{ data?: { code?: unknown } }>('/auth/native-handoff', { refreshToken, codeChallenge });
    const code = response.data?.data?.code;
    if (typeof code !== 'string' || !code) throw new Error('Invalid handoff response');
    return code;
};

interface RedeemPayload {
    accountId?: unknown;
    userType?: unknown;
    accessToken?: unknown;
    refreshToken?: unknown;
}

/** App: exchanges the code from the redirect, with the verifier that never left the app. */
export const redeemNativeHandoff = async (code: string, codeVerifier: string): Promise<SocialLoginOutcome> => {
    const response = await publicClient.post<{ data?: RedeemPayload }>('/auth/native-handoff/redeem', { code, codeVerifier });
    const data = response.data?.data;
    if (!data || typeof data.accessToken !== 'string' || !data.accessToken
        || typeof data.refreshToken !== 'string' || !data.refreshToken
        || typeof data.accountId !== 'number') {
        throw new Error('Invalid handoff response');
    }
    saveAccountId(data.accountId);
    saveAuthTokens(data.accessToken, data.refreshToken);
    setAutoLoginPreference(true);
    return data.userType === 'GENERAL' ? 'profile-type-needed' : 'signed-in';
};

/** Whether the Web may hand a code to this redirect: exactly one of the app URLs the site allows. */
export const isAllowedNativeRedirect = (value: string | null | undefined, allowed: readonly string[]): value is string =>
    typeof value === 'string' && allowed.includes(value);

/** PKCE challenges are BASE64URL(SHA-256), 43 characters. */
export const isValidCodeChallenge = (value: string | null | undefined): value is string =>
    typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value);

/** The app URL that carries the code back. */
export const nativeRedirectWithCode = (redirect: string, code: string) => `${redirect}?code=${encodeURIComponent(code)}`;

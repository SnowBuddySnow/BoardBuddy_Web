import apiClient from '../lib/axios';
import { platform } from '../platform';
import { createPublicApiClient } from '../lib/publicApiClient';
import {
    saveAccountId,
    saveAuthTokens,
    saveTempAccessToken,
    setAutoLoginPreference,
} from '../lib/session';
import { setSignupPrefill, type SignupPrefill } from '../lib/signupPrefill';

export type SocialProvider = 'kakao' | 'naver' | 'apple';

/** `data` of a successful `POST /api/auth/social/{provider}` (or `/code`) response. */
export interface SocialLoginPayload {
    status: string;
    userType: string;
    accountId: number;
    accessToken: string;
    refreshToken?: string;
    signupPrefill?: SignupPrefill;
}

/**
 * Where the client goes after a provider login resolved:
 * - `signup-needed`: a new account; only a temporary token is stored until signup completes.
 * - `profile-type-needed`: signed in, but the member type has not been chosen yet.
 * - `signed-in`: a full session.
 */
export type SocialLoginOutcome = 'signed-in' | 'profile-type-needed' | 'signup-needed';

/** Stores the credentials a provider login returned and reports the next step. */
export const applySocialLogin = (payload: SocialLoginPayload, autoLogin: boolean): SocialLoginOutcome => {
    const { status, userType, accountId, accessToken, refreshToken } = payload;
    platform().storage.beginSession?.(autoLogin);
    if (accountId) saveAccountId(accountId);
    if (status === 'PENDING_PROFILE') {
        saveTempAccessToken(accessToken);
        setAutoLoginPreference(autoLogin);
        setSignupPrefill(accountId, payload.signupPrefill);
        return 'signup-needed';
    }
    saveAuthTokens(accessToken, refreshToken);
    setAutoLoginPreference(autoLogin);
    return userType === 'GENERAL' ? 'profile-type-needed' : 'signed-in';
};

/**
 * Signs in with a credential issued by the provider's own SDK: a Kakao or Naver access token. Apple
 * uses {@link signInWithAppleCredential}, which binds the token to a server nonce.
 */
export const signInWithProviderToken = async (
    provider: SocialProvider,
    providerToken: string,
    autoLogin = true,
): Promise<SocialLoginOutcome> => {
    const response = await apiClient.post<{ data?: SocialLoginPayload }>(`/auth/social/${provider}`, undefined, {
        headers: { Authorization: `Bearer ${providerToken}` },
    });
    const payload = response.data?.data;
    if (!payload || typeof payload.accessToken !== 'string' || !payload.accessToken) {
        throw new Error('Invalid login response');
    }
    return applySocialLogin(payload, autoLogin);
};

const publicClient = createPublicApiClient({ timeout: 5_000 });
/**
 * Apple sign-in waits for the server's own exchange with Apple. It never carries a stored session: an
 * old one would be refreshed (or attached) first and could block or confuse a fresh login.
 */
const loginClient = createPublicApiClient({ timeout: 20_000 });

/** `unreachable` means the server could not be asked (offline, timeout); worth a retry. */
export type ProviderAvailability = 'enabled' | 'disabled' | 'unreachable';

/**
 * Whether the server accepts logins from a provider. Apple reports enabled only while the
 * `apple-sign-in` flag is on and the server is configured for it. A provider the server does not
 * know (an older server) reports disabled.
 */
export const socialProviderAvailability = async (provider: SocialProvider, clientId?: string): Promise<ProviderAvailability> => {
    try {
        // Apple: a client ID (the web Services ID) is enabled only if the server accepts its tokens.
        const response = await publicClient.get<{ data?: { enabled?: unknown } }>(`/auth/social/${provider}/config`, {
            params: clientId ? { clientId } : undefined,
        });
        return response.data?.data?.enabled === true ? 'enabled' : 'disabled';
    } catch (error) {
        const status = (error as { response?: { status?: number } }).response?.status;
        return status && status >= 400 && status < 500 ? 'disabled' : 'unreachable';
    }
};

export const isSocialProviderEnabled = async (provider: SocialProvider): Promise<boolean> =>
    (await socialProviderAvailability(provider)) === 'enabled';

/** A one-time nonce for the next Sign in with Apple. Pass it to Apple unchanged. */
export const requestAppleNonce = async (): Promise<string> => {
    const response = await publicClient.post<{ data?: { nonce?: unknown } }>('/auth/social/apple/nonce');
    const nonce = response.data?.data?.nonce;
    if (typeof nonce !== 'string' || !nonce) throw new Error('Invalid Apple nonce response');
    return nonce;
};

export interface AppleCredential {
    identityToken: string;
    /** The nonce from {@link requestAppleNonce} that this credential was requested with. */
    nonce: string;
    /** Lets the server revoke the Apple authorization when the account is deleted. */
    authorizationCode?: string | null;
    /** Web only: the redirect URI the page authorized with, which Apple binds the code to. */
    redirectUri?: string | null;
}

/**
 * Exchanges an Apple credential for a session without storing it, so the caller can check that the
 * login is still wanted (the invitation did not change meanwhile) before {@link applySocialLogin}.
 */
export const exchangeAppleCredential = async (credential: AppleCredential): Promise<SocialLoginPayload> => {
    const response = await loginClient.post<{ data?: SocialLoginPayload }>('/auth/social/apple/token', {
        identityToken: credential.identityToken,
        nonce: credential.nonce,
        authorizationCode: credential.authorizationCode ?? undefined,
        redirectUri: credential.redirectUri ?? undefined,
    });
    const payload = response.data?.data;
    if (!payload || typeof payload.accessToken !== 'string' || !payload.accessToken) {
        throw new Error('Invalid login response');
    }
    return payload;
};

export const signInWithAppleCredential = async (
    credential: AppleCredential,
    autoLogin = true,
): Promise<SocialLoginOutcome> => applySocialLogin(await exchangeAppleCredential(credential), autoLogin);

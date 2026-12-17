import apiClient from '../lib/axios';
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
 * Signs in with a credential issued by the provider's own SDK: a Kakao or Naver access token, or
 * an Apple identity token. The server verifies it with the provider before issuing a session.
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
 * Whether the server accepts logins from a provider. A provider the server does not know yet (for
 * example Apple before the backend enables it) reports disabled instead of failing.
 */
export const isSocialProviderEnabled = async (provider: SocialProvider): Promise<boolean> => {
    try {
        const response = await publicClient.get<{ data?: { enabled?: unknown } }>(`/auth/social/${provider}/config`);
        return response.data?.data?.enabled === true;
    } catch {
        return false;
    }
};

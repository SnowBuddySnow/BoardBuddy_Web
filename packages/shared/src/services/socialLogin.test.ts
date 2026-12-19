// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AxiosAdapter, InternalAxiosRequestConfig } from 'axios';

describe('social login (synthetic adapters only; no provider or network)', () => {
    let session: typeof import('../lib/session');
    let prefill: typeof import('../lib/signupPrefill');
    let login: typeof import('./socialLogin');
    const seen: InternalAxiosRequestConfig[] = [];
    const respond = (data: unknown): AxiosAdapter => async config => {
        seen.push(config);
        return { data: { code: 201, data }, status: 201, statusText: 'Created', headers: {}, config };
    };
    const payload = (overrides: Record<string, unknown> = {}) => ({
        status: 'ACTIVE', userType: 'STUDENT', accountId: 7,
        accessToken: 'synthetic-access', refreshToken: 'synthetic-refresh', ...overrides,
    });

    beforeEach(async () => {
        vi.resetModules();
        localStorage.clear();
        seen.length = 0;
        session = await import('../lib/session');
        prefill = await import('../lib/signupPrefill');
        login = await import('./socialLogin');
    });
    afterEach(() => localStorage.clear());

    const install = async (adapter: AxiosAdapter) => {
        (await import('../lib/axios')).default.defaults.adapter = adapter;
    };

    it('stores a full session for an existing member', async () => {
        await install(respond(payload()));
        await expect(login.signInWithProviderToken('apple', 'synthetic-identity')).resolves.toBe('signed-in');
        expect(seen[0].url).toBe('/auth/social/apple');
        expect(seen[0].headers.get('Authorization')).toBe('Bearer synthetic-identity');
        expect(session.getAccessToken()).toBe('synthetic-access');
        expect(session.getRefreshToken()).toBe('synthetic-refresh');
        expect(session.getAccountId()).toBe('7');
        expect(session.isAutoLoginEnabled()).toBe(true);
    });

    it('asks for the member type when the account is still GENERAL', async () => {
        await install(respond(payload({ userType: 'GENERAL' })));
        await expect(login.signInWithProviderToken('kakao', 'synthetic-kakao')).resolves.toBe('profile-type-needed');
        expect(session.getRefreshToken()).toBe('synthetic-refresh');
    });

    it('keeps only a temporary token and the signup prefill for a new account', async () => {
        await install(respond(payload({ status: 'PENDING_PROFILE', refreshToken: undefined, signupPrefill: { name: '테스트' } })));
        await expect(login.signInWithProviderToken('naver', 'synthetic-naver')).resolves.toBe('signup-needed');
        expect(session.getAccessToken()).toBeNull();
        expect(session.getSignupToken()).toBe('synthetic-access');
        expect(prefill.getSignupPrefill()).toEqual({ name: '테스트' });
    });

    it('rejects a response without credentials and stores nothing', async () => {
        await install(respond({ status: 'ACTIVE' }));
        await expect(login.signInWithProviderToken('apple', 'synthetic-identity')).rejects.toThrow('Invalid login response');
        expect(session.getSignupToken()).toBeNull();
        expect(session.getAccountId()).toBeNull();
    });

    it('reports a provider enabled only when the server says so', async () => {
        const answers: Array<() => unknown> = [
            () => ({ data: { enabled: true } }),
            () => ({ data: { enabled: false } }),
            // Before the backend knows the provider it answers 400; the app hides the button.
            () => { throw new Error('Unsupported OAuth provider'); },
        ];
        const axios = (await import('axios')).default;
        const previous = axios.defaults.adapter;
        axios.defaults.adapter = async config => {
            seen.push(config);
            const data = answers.shift()!();
            return { data, status: 200, statusText: 'OK', headers: {}, config };
        };
        try {
            // The public client copies axios defaults when the module creates it.
            vi.resetModules();
            vi.doMock('axios', () => ({ default: axios }));
            const fresh = await import('./socialLogin');
            await expect(fresh.isSocialProviderEnabled('apple')).resolves.toBe(true);
            expect(seen[0].url).toBe('/auth/social/apple/config');
            await expect(fresh.isSocialProviderEnabled('apple')).resolves.toBe(false);
            await expect(fresh.isSocialProviderEnabled('apple')).resolves.toBe(false);
        } finally {
            axios.defaults.adapter = previous;
            vi.doUnmock('axios');
        }
    });

    it('signs in with Apple without the stored session and stores nothing until applied', async () => {
        session.saveAuthTokens('old-access', 'old-refresh');
        const axios = (await import('axios')).default;
        const previous = axios.defaults.adapter;
        axios.defaults.adapter = async config => {
            seen.push(config);
            return { data: { data: payload({ accessToken: 'apple-access', refreshToken: 'apple-refresh' }) }, status: 201, statusText: 'Created', headers: {}, config };
        };
        try {
            vi.resetModules();
            vi.doMock('axios', () => ({ default: axios }));
            const fresh = await import('./socialLogin');
            const freshSession = await import('../lib/session');
            const exchanged = await fresh.exchangeAppleCredential({ identityToken: 'id', nonce: 'n', authorizationCode: 'c' });
            expect(seen[0].url).toBe('/auth/social/apple/token');
            // No preflight refresh of the old session and no old bearer token on a fresh login.
            expect(seen).toHaveLength(1);
            expect(seen[0].headers.get('Authorization')).toBeFalsy();
            expect(freshSession.getAccessToken()).toBe('old-access');
            expect(fresh.applySocialLogin(exchanged, true)).toBe('signed-in');
            expect(freshSession.getAccessToken()).toBe('apple-access');

            await fresh.socialProviderAvailability('apple', 'kr.boardbuddy.web');
            expect(seen[1].params).toEqual({ clientId: 'kr.boardbuddy.web' });
        } finally {
            axios.defaults.adapter = previous;
            vi.doUnmock('axios');
        }
    });
});

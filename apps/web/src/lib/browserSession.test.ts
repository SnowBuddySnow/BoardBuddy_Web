// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getAccessToken, getAccountId, getRefreshToken, getSignupToken, saveAuthTokens, clearAuthSession } from '@boardbuddy/shared/lib/session';
import { applySocialLogin } from '@boardbuddy/shared/services/socialLogin';
import { getInitialView } from '../navigation/routes';
import { readBookingDraft, saveBookingDraft } from './bookingDraft';
import { accountChangedElsewhere, initializeBrowserSession, leaveCopiedTabSession } from './browserSession';
import { cachePhoneSharing, cachedPhoneSharing } from './phoneSharing';

const login = {
    status: 'ACTIVE', userType: 'REGULAR', accountId: 1,
    accessToken: 'synthetic-access', refreshToken: 'synthetic-refresh',
};

describe('web sign-in lifetime and account isolation', () => {
    beforeEach(() => {
        localStorage.clear();
        sessionStorage.clear();
        window.history.replaceState(null, '', '/');
        initializeBrowserSession();
    });

    it('drops legacy non-remembered credentials before resolving a private deep link', () => {
        localStorage.setItem('accessToken', 'legacy');
        localStorage.setItem('refreshToken', 'legacy-refresh');
        window.history.replaceState(null, '', '/?view=account_info');
        initializeBrowserSession();
        expect(getInitialView()).toBe('login');
        expect(getInitialView()).toBe('login');
        expect(getRefreshToken()).toBeNull();
    });

    it('keeps unchecked signup and refreshed credentials in this tab only', () => {
        applySocialLogin({ ...login, status: 'PENDING_PROFILE' }, false);
        expect(getSignupToken()).toBe(login.accessToken);
        expect(getAccessToken()).toBeNull();
        saveAuthTokens('full', 'full-refresh');
        saveAuthTokens('rotated', 'rotated-refresh', { rotation: true });
        cachePhoneSharing('always');
        initializeBrowserSession();
        expect(getInitialView()).toBe('home');
        expect(getAccessToken()).toBe('rotated');
        expect(getRefreshToken()).toBe('rotated-refresh');
        expect(getAccountId()).toBe('1');
        expect(cachedPhoneSharing()).toBe('always');
        expect(localStorage.length).toBe(0);
        sessionStorage.clear();
        initializeBrowserSession();
        expect(getInitialView()).toBe('login');
        expect(cachedPhoneSharing()).toBe('each_time');
    });

    it('resumes remembered sessions and accepts a token rotation but blocks a foreign identity immediately', () => {
        applySocialLogin(login, true);
        sessionStorage.clear();
        initializeBrowserSession();
        expect(getInitialView()).toBe('home');
        localStorage.setItem('accessToken', 'rotated');
        expect(accountChangedElsewhere()).toBe(false);
        expect(getAccessToken()).toBe('rotated');
        localStorage.setItem('accountId', '2');
        localStorage.setItem('accessToken', 'other');
        expect(accountChangedElsewhere()).toBe(true);
        expect(getAccessToken()).toBeNull();
        expect(getRefreshToken()).toBeNull();
        clearAuthSession();
        expect(localStorage.getItem('accessToken')).toBe('other');
    });

    it('replaces a remembered sign-in with a tab-only one without affecting a later sign-in elsewhere', () => {
        applySocialLogin(login, true);
        applySocialLogin({ ...login, accountId: 2 }, false);
        expect(localStorage.getItem('refreshToken')).toBeNull();
        localStorage.setItem('accountId', '3');
        localStorage.setItem('accessToken', 'another-tab');
        expect(accountChangedElsewhere()).toBe(false);
        expect(getAccountId()).toBe('2');
        clearAuthSession();
        expect(localStorage.getItem('accessToken')).toBe('another-tab');
    });

    it('does not carry booking consent from one member to another', () => {
        applySocialLogin(login, false);
        saveBookingDraft({ month: '2026-12-01', day: 5, policyDate: '2026-12-05' });
        expect(readBookingDraft()?.day).toBe(5);
        clearAuthSession();
        applySocialLogin({ ...login, accountId: 2 }, false);
        expect(readBookingDraft()).toBeNull();
    });
});

describe('duplicated tabs', () => {
    /** Web Locks as other open tabs see them: a request waits until the holder's promise settles. */
    const holders = new Map<string, Promise<unknown>>();
    const request = vi.fn((name: string, { signal }: { signal: AbortSignal }, run: () => Promise<void>) => (
        new Promise((resolve, reject) => {
            signal.addEventListener('abort', () => reject(signal.reason));
            void Promise.resolve(holders.get(name)).then(() => {
                if (signal.aborted) return;
                const holding = run();
                holders.set(name, holding);
                resolve(holding);
            });
        })
    ));

    beforeEach(() => {
        vi.useFakeTimers();
        localStorage.clear();
        sessionStorage.clear();
        holders.clear();
        vi.stubGlobal('navigator', { locks: { request } });
        initializeBrowserSession();
    });
    afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

    const lockName = () => `boardbuddy.tab-session:${sessionStorage.getItem('boardbuddy.tab-session')}`;
    const load = async () => {
        const checked = leaveCopiedTabSession();
        await vi.advanceTimersByTimeAsync(2_000);
        await checked;
        initializeBrowserSession();
    };

    it('forgets a sign-in that another open tab holds, without touching a remembered one', async () => {
        applySocialLogin(login, false);
        holders.set(lockName(), new Promise(() => {})); // The original tab; this one has a copy of its sessionStorage.
        await load();
        expect(getRefreshToken()).toBeNull();
        expect(getInitialView()).toBe('login');
        expect(sessionStorage.length).toBe(0);
    });

    it('keeps the sign-in after a reload, even if the previous page lets go a moment late', async () => {
        applySocialLogin(login, false);
        const name = lockName();
        holders.set(name, new Promise(resolve => { setTimeout(resolve, 300); }));
        await load();
        expect(getRefreshToken()).toBe(login.refreshToken);
        expect(lockName()).toBe(name);
    });

    it('gives a sign-in marked by an earlier version its own name', async () => {
        sessionStorage.setItem('boardbuddy.tab-session', '1');
        sessionStorage.setItem('refreshToken', 'kept');
        await load();
        expect(sessionStorage.getItem('boardbuddy.tab-session')).not.toBe('1');
        expect(sessionStorage.getItem('refreshToken')).toBe('kept');
    });

    it('keeps the sign-in when the browser has no locks or refuses them', async () => {
        applySocialLogin(login, false);
        request.mockImplementationOnce(() => Promise.reject(new DOMException('denied', 'SecurityError')));
        await load();
        expect(getRefreshToken()).toBe(login.refreshToken);
        vi.stubGlobal('navigator', {});
        await load();
        expect(getRefreshToken()).toBe(login.refreshToken);
    });
});

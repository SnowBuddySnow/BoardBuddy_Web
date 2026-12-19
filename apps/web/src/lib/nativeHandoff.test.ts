// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const createNativeHandoff = vi.fn();
const signOutSession = vi.fn();
vi.mock('@boardbuddy/shared/services/nativeHandoff', async importOriginal => ({
    ...(await importOriginal<typeof import('@boardbuddy/shared/services/nativeHandoff')>()),
    createNativeHandoff: (challenge: string, refreshToken: string) => createNativeHandoff(challenge, refreshToken),
}));
// The handoff spends the Web refresh token while holding the refresh lock.
const withRefreshTokenLocked = vi.fn((task: (token: string) => Promise<unknown>) => task('web-refresh-token'));
vi.mock('@boardbuddy/shared/lib/axios', () => ({ withRefreshTokenLocked: (task: (token: string) => Promise<unknown>) => withRefreshTokenLocked(task) }));
vi.mock('@boardbuddy/shared/services/authSession', () => ({ signOutSession: () => signOutSession() }));

const challenge = 'c'.repeat(43);
// jsdom serves http://localhost, which may only hand codes to development builds.
const devApp = 'boardbuddy-development://auth';

describe('Web side of the mobile sign-in handoff', () => {
    let replace: ReturnType<typeof vi.fn>;

    beforeEach(() => {
        vi.resetModules();
        sessionStorage.clear();
        createNativeHandoff.mockReset();
        withRefreshTokenLocked.mockClear();
        signOutSession.mockReset().mockResolvedValue(undefined);
        replace = vi.fn();
        vi.stubGlobal('alert', vi.fn());
    });
    afterEach(() => vi.unstubAllGlobals());

    /** Lands on the page with the app's parameters; location.replace is observed instead of navigating. */
    const open = (query: string) => {
        // Restore the real location first: an earlier stub holds a copy of the previous URL.
        vi.unstubAllGlobals();
        vi.stubGlobal('alert', vi.fn());
        window.history.replaceState(null, '', `/?view=login&${query}`);
        vi.stubGlobal('location', { ...window.location, replace });
    };

    it('keeps a valid intent, strips it from the URL and hands the session back', async () => {
        open(`native_challenge=${challenge}&native_redirect=${encodeURIComponent(devApp)}`);
        const handoff = await import('./nativeHandoff');
        handoff.captureNativeHandoffIntent();
        expect(new URL(document.URL).search).toBe('?view=login');
        expect(handoff.hasNativeHandoffIntent()).toBe(true);

        createNativeHandoff.mockResolvedValue('one-time-code');
        await expect(handoff.completeNativeHandoff()).resolves.toMatch(/^boardbuddy(-[a-z]+)?:\/\/auth\?code=/);
        expect(withRefreshTokenLocked).toHaveBeenCalledOnce();
        expect(createNativeHandoff).toHaveBeenCalledWith(challenge, 'web-refresh-token');
        expect(signOutSession).toHaveBeenCalledOnce();
        expect(replace).toHaveBeenCalledWith('boardbuddy-development://auth?code=one-time-code');
        expect(handoff.hasNativeHandoffIntent()).toBe(false);
    });

    it('ignores redirects other than this site\'s exact app URL, and a bad request clears an earlier one', async () => {
        for (const redirect of ['https://evil.example/auth', 'boardbuddy://auth', 'boardbuddy-staging://auth', 'boardbuddy-evil://auth', `${devApp}?x=1`]) {
            open(`native_challenge=${challenge}&native_redirect=${encodeURIComponent(devApp)}`);
            const handoff = await import('./nativeHandoff');
            handoff.captureNativeHandoffIntent();
            expect(handoff.hasNativeHandoffIntent()).toBe(true);
            open(`native_challenge=${challenge}&native_redirect=${encodeURIComponent(redirect)}`);
            handoff.captureNativeHandoffIntent();
            expect(handoff.hasNativeHandoffIntent()).toBe(false);
            await expect(handoff.completeNativeHandoff()).resolves.toBeNull();
        }
        expect(createNativeHandoff).not.toHaveBeenCalled();
    });

    it('re-checks a stored intent against this site', async () => {
        const handoff = await import('./nativeHandoff');
        sessionStorage.setItem('bb.native-handoff.v1', JSON.stringify({ challenge, redirect: 'boardbuddy://auth', createdAt: Date.now() }));
        expect(handoff.hasNativeHandoffIntent()).toBe(false);
        expect(sessionStorage.getItem('bb.native-handoff.v1')).toBeNull();
    });

    it('allows each site only its own app URL over HTTPS', async () => {
        const { allowedNativeRedirects } = await import('./nativeHandoff');
        expect(allowedNativeRedirects({ hostname: 'www.boardbuddy.kr', protocol: 'https:' })).toEqual(['boardbuddy://auth']);
        expect(allowedNativeRedirects({ hostname: 'WWW.BoardBuddy.kr', protocol: 'https:' })).toEqual(['boardbuddy://auth']);
        expect(allowedNativeRedirects({ hostname: 'stg.boardbuddy.kr', protocol: 'https:' }))
            .toEqual(['boardbuddy-staging://auth', 'boardbuddy-development://auth']);
        for (const location of [
            { hostname: 'www.boardbuddy.kr', protocol: 'http:' },
            { hostname: 'stg.boardbuddy.kr', protocol: 'http:' },
            { hostname: 'www.boardbuddy.kr.evil.com', protocol: 'https:' },
            { hostname: 'boardbuddy-web-git-feature.vercel.app', protocol: 'https:' },
        ]) {
            expect(allowedNativeRedirects(location)).toEqual([]);
        }
    });

    it('stays on the Web when the member declines', async () => {
        open(`native_challenge=${challenge}&native_redirect=${encodeURIComponent(devApp)}`);
        const handoff = await import('./nativeHandoff');
        handoff.captureNativeHandoffIntent();
        handoff.cancelNativeHandoff();
        expect(handoff.hasNativeHandoffIntent()).toBe(false);
        await expect(handoff.completeNativeHandoff()).resolves.toBeNull();
        expect(createNativeHandoff).not.toHaveBeenCalled();
    });

    it('drops the intent and stays on the Web when the code cannot be created', async () => {
        open(`native_challenge=${challenge}&native_redirect=${encodeURIComponent(devApp)}`);
        const handoff = await import('./nativeHandoff');
        handoff.captureNativeHandoffIntent();
        expect(handoff.hasNativeHandoffIntent()).toBe(true);
        createNativeHandoff.mockRejectedValue(new Error('403'));
        await expect(handoff.completeNativeHandoff()).resolves.toBeNull();
        expect(replace).not.toHaveBeenCalled();
        expect(signOutSession).not.toHaveBeenCalled();
        expect(handoff.hasNativeHandoffIntent()).toBe(false);
    });
});

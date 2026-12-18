// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const createNativeHandoff = vi.fn();
const signOutSession = vi.fn();
vi.mock('@boardbuddy/shared/services/nativeHandoff', async importOriginal => ({
    ...(await importOriginal<typeof import('@boardbuddy/shared/services/nativeHandoff')>()),
    createNativeHandoff: (challenge: string) => createNativeHandoff(challenge),
}));
vi.mock('@boardbuddy/shared/services/authSession', () => ({ signOutSession: () => signOutSession() }));

const challenge = 'c'.repeat(43);

describe('Web side of the mobile sign-in handoff', () => {
    let replace: ReturnType<typeof vi.fn>;

    beforeEach(() => {
        vi.resetModules();
        sessionStorage.clear();
        createNativeHandoff.mockReset();
        signOutSession.mockReset().mockResolvedValue(undefined);
        replace = vi.fn();
        vi.stubGlobal('alert', vi.fn());
    });
    afterEach(() => vi.unstubAllGlobals());

    /** Lands on the page with the app's parameters; location.replace is observed instead of navigating. */
    const open = (query: string) => {
        window.history.replaceState(null, '', `/?view=login&${query}`);
        vi.stubGlobal('location', { ...window.location, replace });
    };

    it('keeps a valid intent, strips it from the URL and hands the session back', async () => {
        open(`native_challenge=${challenge}&native_redirect=${encodeURIComponent('boardbuddy://auth')}`);
        const handoff = await import('./nativeHandoff');
        handoff.captureNativeHandoffIntent();
        expect(new URL(document.URL).search).toBe('?view=login');
        expect(handoff.hasNativeHandoffIntent()).toBe(true);

        createNativeHandoff.mockResolvedValue('one-time-code');
        await expect(handoff.completeNativeHandoff()).resolves.toBe(true);
        expect(createNativeHandoff).toHaveBeenCalledWith(challenge);
        expect(signOutSession).toHaveBeenCalledOnce();
        expect(replace).toHaveBeenCalledWith('boardbuddy://auth?code=one-time-code');
        expect(handoff.hasNativeHandoffIntent()).toBe(false);
    });

    it('ignores redirects outside the app scheme', async () => {
        open(`native_challenge=${challenge}&native_redirect=${encodeURIComponent('https://evil.example/auth')}`);
        const handoff = await import('./nativeHandoff');
        handoff.captureNativeHandoffIntent();
        expect(handoff.hasNativeHandoffIntent()).toBe(false);
        await expect(handoff.completeNativeHandoff()).resolves.toBe(false);
        expect(createNativeHandoff).not.toHaveBeenCalled();
    });

    it('drops the intent and stays on the Web when the code cannot be created', async () => {
        open(`native_challenge=${challenge}&native_redirect=${encodeURIComponent('boardbuddy://auth')}`);
        const handoff = await import('./nativeHandoff');
        handoff.captureNativeHandoffIntent();
        expect(handoff.hasNativeHandoffIntent()).toBe(true);
        createNativeHandoff.mockRejectedValue(new Error('403'));
        await expect(handoff.completeNativeHandoff()).resolves.toBe(false);
        expect(replace).not.toHaveBeenCalled();
        expect(signOutSession).not.toHaveBeenCalled();
        expect(handoff.hasNativeHandoffIntent()).toBe(false);
    });
});

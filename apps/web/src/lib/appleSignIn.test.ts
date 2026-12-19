// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const social = vi.hoisted(() => ({
    requestAppleNonce: vi.fn(),
    exchangeAppleCredential: vi.fn(),
    applySocialLogin: vi.fn(),
    socialProviderAvailability: vi.fn(),
}));
vi.mock('@boardbuddy/shared/services/socialLogin', () => social);
import { isPreparedFresh, prepareAppleSignIn, signInWithAppleOnWeb, type AppleSignInResponse, type PreparedAppleSignIn } from './appleSignIn';

describe('web Sign in with Apple', () => {
    beforeEach(() => {
        vi.stubEnv('VITE_APPLE_SERVICES_ID', 'kr.boardbuddy.web');
        social.exchangeAppleCredential.mockReset().mockResolvedValue({ accessToken: 'a' });
        social.applySocialLogin.mockReset().mockReturnValue('signed-in');
    });
    afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

    const fakeAuth = (answer: (state: string) => Promise<AppleSignInResponse>) => {
        let state = '';
        return {
            init: vi.fn((config: { state: string }) => { state = config.state; }),
            signIn: vi.fn(() => answer(state)),
        } satisfies PreparedAppleSignIn['auth'];
    };

    it('is not offered without a Services ID or while the server does not accept Apple', async () => {
        vi.stubEnv('VITE_APPLE_SERVICES_ID', '');
        expect(await prepareAppleSignIn()).toBeNull();
        expect(social.socialProviderAvailability).not.toHaveBeenCalled();
        vi.stubEnv('VITE_APPLE_SERVICES_ID', 'kr.boardbuddy.web');
        social.socialProviderAvailability.mockResolvedValue('disabled');
        expect(await prepareAppleSignIn()).toBeNull();
        // Asked for this site's Services ID, which the server must accept.
        expect(social.socialProviderAvailability).toHaveBeenCalledWith('apple', 'kr.boardbuddy.web');
        // Unreachable is not a "no": it fails so the page can offer a retry.
        social.socialProviderAvailability.mockResolvedValue('unreachable');
        await expect(prepareAppleSignIn()).rejects.toThrow('unreachable');
        expect(social.requestAppleNonce).not.toHaveBeenCalled();
    });

    it('sends the token, nonce, code and redirect URI when the state matches', async () => {
        const auth = fakeAuth(async state => ({ authorization: { id_token: 'synthetic-id-token', code: 'synthetic-code', state } }));
        expect(await signInWithAppleOnWeb({ auth, nonce: 'n-1', preparedAt: Date.now() }, false)).toBe('signed-in');
        expect(auth.init).toHaveBeenCalledWith(expect.objectContaining({
            clientId: 'kr.boardbuddy.web', nonce: 'n-1', usePopup: true, scope: '', redirectURI: `${window.location.origin}/`,
        }));
        expect(social.exchangeAppleCredential).toHaveBeenCalledExactlyOnceWith({
            identityToken: 'synthetic-id-token', nonce: 'n-1', authorizationCode: 'synthetic-code', redirectUri: `${window.location.origin}/`,
        });
        expect(social.applySocialLogin).toHaveBeenCalledExactlyOnceWith({ accessToken: 'a' }, false);
    });

    it('stores nothing when the login is no longer wanted once the server answers', async () => {
        const auth = fakeAuth(async state => ({ authorization: { id_token: 't', code: 'c', state } }));
        expect(await signInWithAppleOnWeb({ auth, nonce: 'n', preparedAt: Date.now() }, true, () => false)).toBe('stale');
        expect(social.exchangeAppleCredential).toHaveBeenCalledOnce();
        expect(social.applySocialLogin).not.toHaveBeenCalled();
    });

    it('refuses an answer for another request and reports a closed popup as cancelled', async () => {
        const forged = fakeAuth(async () => ({ authorization: { id_token: 't', code: 'c', state: 'other' } }));
        await expect(signInWithAppleOnWeb({ auth: forged, nonce: 'n', preparedAt: Date.now() }, true)).rejects.toThrow('Invalid Apple response');
        const closed = fakeAuth(() => Promise.reject({ error: 'popup_closed_by_user' }));
        expect(await signInWithAppleOnWeb({ auth: closed, nonce: 'n', preparedAt: Date.now() }, true)).toBe('cancelled');
        expect(social.exchangeAppleCredential).not.toHaveBeenCalled();
    });

    it('replaces a prepared nonce before the server lets it expire', () => {
        expect(isPreparedFresh({ auth: fakeAuth(async () => ({})), nonce: 'n', preparedAt: 0 }, 7 * 60_000)).toBe(true);
        expect(isPreparedFresh({ auth: fakeAuth(async () => ({})), nonce: 'n', preparedAt: 0 }, 8 * 60_000)).toBe(false);
        expect(isPreparedFresh(null)).toBe(false);
    });
});

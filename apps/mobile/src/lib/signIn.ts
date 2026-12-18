import * as AppleAuthentication from 'expo-apple-authentication';
import Constants from 'expo-constants';
import * as Crypto from 'expo-crypto';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';
import { redeemNativeHandoff } from '@boardbuddy/shared/services/nativeHandoff';
import {
    requestAppleNonce,
    signInWithAppleCredential,
    socialProviderAvailability,
    type ProviderAvailability,
    type SocialLoginOutcome,
} from '@boardbuddy/shared/services/socialLogin';
import { webUrl } from './platform';

/** The user closed the provider's sheet or the sign-in browser. Not an error worth showing. */
export class SignInCancelled extends Error {
    constructor() {
        super('Sign-in cancelled');
    }
}

/**
 * Sign in with Apple needs iOS 13+ on the device and the server to allow it. The server allows it only
 * while the `apple-sign-in` flag is on, so the button stays hidden until the owner turns it on.
 */
export async function appleSignInAvailability(): Promise<ProviderAvailability> {
    if (Platform.OS !== 'ios') return 'disabled';
    const device = await AppleAuthentication.isAvailableAsync().catch(() => false);
    if (!device) return 'disabled';
    return socialProviderAvailability('apple');
}

/** The identity token is bound to a one-time server nonce, so a captured token cannot be replayed. */
export async function signInWithApple(): Promise<SocialLoginOutcome> {
    const nonce = await requestAppleNonce();
    let credential: AppleAuthentication.AppleAuthenticationCredential;
    try {
        // The server keeps only a verified email; the name is collected during signup on the web.
        credential = await AppleAuthentication.signInAsync({
            requestedScopes: [AppleAuthentication.AppleAuthenticationScope.EMAIL],
            nonce,
        });
    } catch (error) {
        if ((error as { code?: string }).code === 'ERR_REQUEST_CANCELED') throw new SignInCancelled();
        throw error;
    }
    if (!credential.identityToken) throw new Error('Apple did not return an identity token');
    return signInWithAppleCredential({
        identityToken: credential.identityToken,
        nonce,
        authorizationCode: credential.authorizationCode,
    });
}

const base64Url = (base64: string) => base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** `boardbuddy://auth` in production, `boardbuddy-<env>://auth` elsewhere (see app.config.ts). */
const appRedirect = () => {
    const scheme = Constants.expoConfig?.scheme;
    return `${Array.isArray(scheme) ? scheme[0] : scheme ?? 'boardbuddy'}://auth`;
};

/**
 * Kakao, Naver and finishing signup happen on the BoardBuddy Web login, in the system sign-in
 * browser. The Web hands the finished sign-in back with a one-time code that only this app's verifier
 * can redeem (PKCE S256), so an app that intercepts the redirect gets nothing usable.
 */
export async function signInOnWeb(): Promise<SocialLoginOutcome> {
    const bytes = await Crypto.getRandomBytesAsync(32);
    const verifier = base64Url(btoa(String.fromCharCode(...bytes)));
    const challenge = base64Url(await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, verifier, {
        encoding: Crypto.CryptoEncoding.BASE64,
    }));
    const redirect = appRedirect();
    const url = `${webUrl}/?native_challenge=${challenge}&native_redirect=${encodeURIComponent(redirect)}`;
    // An ephemeral session leaves no Web login behind in the system browser.
    const result = await WebBrowser.openAuthSessionAsync(url, redirect, { preferEphemeralSession: true });
    if (result.type !== 'success') throw new SignInCancelled();
    const code = /[?&]code=([^&#]+)/.exec(result.url)?.[1];
    if (!code) throw new Error('The sign-in browser returned without a code');
    return redeemNativeHandoff(decodeURIComponent(code), verifier);
}

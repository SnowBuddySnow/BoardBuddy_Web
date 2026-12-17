import * as AppleAuthentication from 'expo-apple-authentication';
import { Platform } from 'react-native';
import {
    isSocialProviderEnabled,
    signInWithProviderToken,
    type SocialLoginOutcome,
} from '@boardbuddy/shared/services/socialLogin';

/** The user closed the provider's sheet. Not an error worth showing. */
export class SignInCancelled extends Error {
    constructor() {
        super('Sign-in cancelled');
    }
}

/** Sign in with Apple needs iOS 13+ on the device and the provider enabled on the server. */
export async function isAppleSignInAvailable(): Promise<boolean> {
    if (Platform.OS !== 'ios') return false;
    const [device, server] = await Promise.all([
        AppleAuthentication.isAvailableAsync().catch(() => false),
        isSocialProviderEnabled('apple'),
    ]);
    return device && server;
}

export async function signInWithApple(): Promise<SocialLoginOutcome> {
    let credential: AppleAuthentication.AppleAuthenticationCredential;
    try {
        // The server keeps only a verified email; the name is collected during signup on the web.
        credential = await AppleAuthentication.signInAsync({
            requestedScopes: [AppleAuthentication.AppleAuthenticationScope.EMAIL],
        });
    } catch (error) {
        if ((error as { code?: string }).code === 'ERR_REQUEST_CANCELED') throw new SignInCancelled();
        throw error;
    }
    if (!credential.identityToken) throw new Error('Apple did not return an identity token');
    return signInWithProviderToken('apple', credential.identityToken);
}

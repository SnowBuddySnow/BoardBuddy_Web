import * as Application from 'expo-application';
import Constants from 'expo-constants';
import * as Crypto from 'expo-crypto';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';
import { platform } from '@boardbuddy/shared/platform';
import { getAccessToken } from '@boardbuddy/shared/lib/session';
import {
    INSTALLATION_ID,
    registerNotificationDevice,
    unregisterNotificationDevice,
} from '@boardbuddy/shared/services/notificationDevices';

const INSTALLATION_KEY = 'boardbuddy.installation-id';
const ANDROID_CHANNEL = 'default';

// Show notifications that arrive while the app is open, without sound or badge changes.
Notifications.setNotificationHandler({
    handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: false,
        shouldSetBadge: false,
    }),
});

/**
 * A random ID for this installation, kept in secure storage. The server keys push registrations by
 * it, so it must not be guessable (another account could otherwise claim this installation).
 */
export function installationId(): string {
    const storage = platform().storage;
    let id = storage.getItem(INSTALLATION_KEY);
    if (!id || !INSTALLATION_ID.test(id)) {
        id = Crypto.randomUUID();
        storage.setItem(INSTALLATION_KEY, id);
    }
    return id;
}

export type PushRegistration = 'registered' | 'denied' | 'unsupported' | 'not-configured' | 'signed-out';

/**
 * Asks for notification permission (once; the OS remembers a refusal) and links this installation's
 * Expo push token to the signed-in account. Safe to call on every start and on token rotation.
 */
export async function registerForPush(): Promise<PushRegistration> {
    if (!getAccessToken()) return 'signed-out';
    // Simulators and emulators cannot receive remote notifications.
    if (!Device.isDevice) return 'unsupported';
    const projectId = (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId;
    // Expo push tokens are scoped to an EAS project; none exists until `eas init`.
    if (!projectId) return 'not-configured';

    if (Platform.OS === 'android') {
        // Android 13+ only shows the permission prompt once a channel exists.
        await Notifications.setNotificationChannelAsync(ANDROID_CHANNEL, {
            name: '알림',
            importance: AndroidImportance.DEFAULT,
        });
    }
    let permission = await Notifications.getPermissionsAsync();
    if (!permission.granted && permission.canAskAgain) permission = await Notifications.requestPermissionsAsync();
    if (!permission.granted) return 'denied';

    const { data: pushToken } = await Notifications.getExpoPushTokenAsync({ projectId });
    // The user may have signed out while the token was being fetched.
    if (!getAccessToken()) return 'signed-out';
    await registerNotificationDevice(installationId(), {
        platform: Platform.OS === 'ios' ? 'IOS' : 'ANDROID',
        provider: 'EXPO',
        pushToken,
        appVersion: Application.nativeApplicationVersion,
    });
    return 'registered';
}

/** Re-registers when the OS rotates the push token. Returns the unsubscribe function. */
export function watchPushToken(): () => void {
    const subscription = Notifications.addPushTokenListener(() => {
        void registerForPush().catch(error => console.warn('Push re-registration failed', error));
    });
    return () => subscription.remove();
}

/**
 * Stops pushes to this installation. Runs before sign-out because the request needs the session;
 * a failure (offline) never blocks signing out.
 */
export async function unregisterPush(): Promise<void> {
    if (!getAccessToken()) return;
    try {
        await unregisterNotificationDevice(installationId());
    } catch (error) {
        console.warn('Push unregistration failed', error);
    }
}

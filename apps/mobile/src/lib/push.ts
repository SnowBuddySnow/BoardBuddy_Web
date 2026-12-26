import * as Application from 'expo-application';
import Constants from 'expo-constants';
import * as Crypto from 'expo-crypto';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';
import { platform } from '@boardbuddy/shared/platform';
import { getApiErrorStatus } from '@boardbuddy/shared/lib/apiError';
import { getAccessToken } from '@boardbuddy/shared/lib/session';
import { getAppConfig } from '@boardbuddy/shared/services/appConfig';
import {
    INSTALLATION_ID,
    isInstallationSecretMismatch,
    isPushTokenInUse,
    registerNotificationDevice,
    unregisterNotificationDevice,
    type NotificationDeviceRegistration,
} from '@boardbuddy/shared/services/notificationDevices';

const INSTALLATION_KEY = 'boardbuddy.installation-id';
const SECRET_KEY = 'boardbuddy.installation-secret';
/** How long sign-out waits for a registration that is already on the wire. */
const SIGN_OUT_WAIT_MS = 12_000;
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
        storage.removeItem(SECRET_KEY);
    }
    return id;
}

/** Starts over as a new installation when the server holds this one under a secret we lost. */
function resetInstallation(): void {
    const storage = platform().storage;
    storage.setItem(INSTALLATION_KEY, Crypto.randomUUID());
    storage.removeItem(SECRET_KEY);
}

/** Logs a push failure without the error object, whose request config can carry the session token. */
export function logPushFailure(context: string, error: unknown): void {
    const status = getApiErrorStatus(error);
    console.warn(context, status ?? (error instanceof Error ? error.name : 'unknown'));
}

// Registration and sign-out share this state so a registration still on the wire cannot re-link the
// device after sign-out has unlinked it. Sign-out bumps the generation; queued work for an older
// generation stops before its request.
let generation = 0;
let queue: Promise<unknown> = Promise.resolve();
// Set from the start of sign-out until the session is gone, so a token rotation during the DELETE
// cannot queue a new registration under the new generation while the credentials still exist.
let signingOut = false;

function enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = queue.then(task, task);
    queue = run.catch(() => undefined);
    return run;
}

async function putRegistration(registration: NotificationDeviceRegistration, owner: number): Promise<PushRegistration> {
    const storage = platform().storage;
    for (let attempt = 0; ; attempt += 1) {
        if (signingOut || owner !== generation || !getAccessToken()) return 'signed-out';
        try {
            const { installationSecret } = await registerNotificationDevice(
                installationId(), registration, storage.getItem(SECRET_KEY));
            if (installationSecret) storage.setItem(SECRET_KEY, installationSecret);
            return 'registered';
        } catch (error) {
            if (isPushTokenInUse(error)) return 'token-in-use';
            if (attempt > 0) throw error;
            if (isInstallationSecretMismatch(error)) resetInstallation();
            // 409: another request moved the same installation or token at the same moment.
            else if (getApiErrorStatus(error) !== 409) throw error;
        }
    }
}

/**
 * `disabled`: this server does not send mobile push, or did not answer. Nothing is asked or registered.
 * `token-in-use`: another member's installation holds this device's push token; push stays off.
 */
export type PushRegistration = 'registered' | 'disabled' | 'denied' | 'unsupported' | 'not-configured' | 'signed-out' | 'token-in-use';

/**
 * When the server sends mobile push, asks for notification permission (once; the OS remembers a refusal) and links this installation's
 * Expo push token to the signed-in account. Safe to call on every start and on token rotation.
 */
export function registerForPush(): Promise<PushRegistration> {
    if (signingOut) return Promise.resolve('signed-out');
    const owner = generation;
    return enqueue(() => register(owner));
}

async function register(owner: number): Promise<PushRegistration> {
    if (signingOut || owner !== generation || !getAccessToken()) return 'signed-out';
    // Simulators and emulators cannot receive remote notifications.
    if (!Device.isDevice) return 'unsupported';
    const projectId = (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId;
    // Expo push tokens are scoped to an EAS project; none exists until `eas init`.
    if (!projectId) return 'not-configured';
    // Before asking for permission or getting a token from Expo. An older server does not report it.
    const { pushEnabled } = await getAppConfig().catch(() => ({ pushEnabled: false }));
    if (pushEnabled !== true) return 'disabled';
    if (signingOut || owner !== generation || !getAccessToken()) return 'signed-out';

    if (Platform.OS === 'android') {
        // Android 13+ only shows the permission prompt once a channel exists.
        await Notifications.setNotificationChannelAsync(ANDROID_CHANNEL, {
            name: '알림',
            importance: AndroidImportance.DEFAULT,
        });
    }
    let permission = await Notifications.getPermissionsAsync();
    if (!permission.granted && permission.canAskAgain) permission = await Notifications.requestPermissionsAsync();
    if (!permission.granted) {
        const id = platform().storage.getItem(INSTALLATION_KEY);
        if (id && owner === generation && !signingOut && getAccessToken()) await unregisterNotificationDevice(id);
        return 'denied';
    }

    const { data: pushToken } = await Notifications.getExpoPushTokenAsync({ projectId });
    // The user may have signed out while the token was being fetched.
    return putRegistration({
        platform: Platform.OS === 'ios' ? 'IOS' : 'ANDROID',
        provider: 'EXPO',
        pushToken,
        appVersion: Application.nativeApplicationVersion,
    }, owner);
}

/** Re-registers when the OS rotates the push token. Returns the unsubscribe function. */
export function watchPushToken(): () => void {
    const subscription = Notifications.addPushTokenListener(() => {
        void registerForPush().catch(error => logPushFailure('Push re-registration failed', error));
    });
    return () => subscription.remove();
}

/** Cancels queued registrations and refuses new ones until {@link finishPushSignOut}. */
export function stopPushRegistration(): void {
    signingOut = true;
    generation += 1;
}

/**
 * Stops pushes to this installation. Runs before sign-out because the request needs the session.
 * It first cancels queued registrations and waits (bounded) for one already sent, so that one cannot
 * land after the DELETE. A failure (offline) never blocks signing out.
 */
export async function unregisterPush(): Promise<void> {
    stopPushRegistration();
    let timer: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([
        queue,
        new Promise<void>(resolve => { timer = setTimeout(resolve, SIGN_OUT_WAIT_MS); }),
    ]);
    clearTimeout(timer);
    if (!getAccessToken()) return;
    try {
        await unregisterNotificationDevice(installationId());
    } catch (error) {
        logPushFailure('Push unregistration failed', error);
    }
}

/** Call once sign-out has cleared the session (also when it failed), so the next sign-in can register. */
export function finishPushSignOut(): void {
    signingOut = false;
}

import axios from 'axios';
import apiClient from '../lib/axios';

export type DevicePlatform = 'IOS' | 'ANDROID';
export type PushProvider = 'EXPO' | 'FCM' | 'APNS';

export interface NotificationDeviceRegistration {
    platform: DevicePlatform;
    provider: PushProvider;
    pushToken: string;
    /** Marketing version, `1`, `1.2` or `1.2.3`. Anything else is dropped rather than rejected. */
    appVersion?: string | null;
}

/** Matches the server: at most three numeric parts of up to six digits (fits its VARCHAR(20) column). */
const APP_VERSION = /^\d{1,6}(\.\d{1,6}){0,2}$/;
/** Server rule for installation IDs: 8-64 letters, digits or hyphens. */
export const INSTALLATION_ID = /^[A-Za-z0-9-]{8,64}$/;

const requireInstallationId = (installationId: string) => {
    if (!INSTALLATION_ID.test(installationId)) throw new Error('Invalid installation ID');
};

/** Header that proves this app created the installation's registration. */
export const INSTALLATION_SECRET_HEADER = 'X-Installation-Secret';

export interface NotificationDeviceRegistrationResult {
    /** Issued only when the server created the registration. Keep it; later calls must send it. */
    installationSecret?: string;
}

/**
 * Links this app installation's push token to the signed-in account. Idempotent: the app calls it
 * on every start and whenever the token rotates. The first call for an installation returns a
 * secret, and every later call must present it, so another app cannot claim this installation.
 */
export async function registerNotificationDevice(
    installationId: string,
    registration: NotificationDeviceRegistration,
    installationSecret?: string | null,
): Promise<NotificationDeviceRegistrationResult> {
    const appVersion = registration.appVersion && APP_VERSION.test(registration.appVersion) ? registration.appVersion : null;
    requireInstallationId(installationId);
    const response = await apiClient.put<{ data?: { installationSecret?: unknown } }>(
        `/notifications/devices/${installationId}`,
        { ...registration, appVersion },
        {
            timeout: 10_000,
            headers: installationSecret ? { [INSTALLATION_SECRET_HEADER]: installationSecret } : undefined,
        },
    );
    const issued = response.data?.data?.installationSecret;
    return typeof issued === 'string' && issued ? { installationSecret: issued } : {};
}

/** The server holds this installation under a secret this app does not have (lost or reinstalled). */
export function isInstallationSecretMismatch(error: unknown): boolean {
    if (!axios.isAxiosError<{ data?: { errorCode?: unknown } }>(error)) return false;
    return error.response?.status === 403 && error.response.data?.data?.errorCode === 'INSTALLATION_SECRET_MISMATCH';
}

/**
 * The push token is registered to another member's installation and the server will not move it
 * without proof of the device. Not retryable; the app works without push.
 */
export function isPushTokenInUse(error: unknown): boolean {
    if (!axios.isAxiosError<{ data?: { errorCode?: unknown } }>(error)) return false;
    return error.response?.status === 409 && error.response.data?.data?.errorCode === 'PUSH_TOKEN_IN_USE';
}

/** Stops pushes to this installation. Call before sign-out, while the session is still valid. */
export async function unregisterNotificationDevice(installationId: string): Promise<void> {
    requireInstallationId(installationId);
    await apiClient.delete(`/notifications/devices/${installationId}`, { timeout: 5_000 });
}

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

const APP_VERSION = /^\d+(\.\d+){0,2}$/;
/** Server rule for installation IDs: 8-64 letters, digits or hyphens. */
export const INSTALLATION_ID = /^[A-Za-z0-9-]{8,64}$/;

const requireInstallationId = (installationId: string) => {
    if (!INSTALLATION_ID.test(installationId)) throw new Error('Invalid installation ID');
};

/**
 * Links this app installation's push token to the signed-in account. Idempotent: the app calls it
 * on every start and whenever the token rotates. Another account's earlier registration of the same
 * installation or token moves to this account.
 */
export async function registerNotificationDevice(installationId: string, registration: NotificationDeviceRegistration): Promise<void> {
    const appVersion = registration.appVersion && APP_VERSION.test(registration.appVersion) ? registration.appVersion : null;
    requireInstallationId(installationId);
    await apiClient.put(`/notifications/devices/${installationId}`, { ...registration, appVersion });
}

/** Stops pushes to this installation. Call before sign-out, while the session is still valid. */
export async function unregisterNotificationDevice(installationId: string): Promise<void> {
    requireInstallationId(installationId);
    await apiClient.delete(`/notifications/devices/${installationId}`, { timeout: 5_000 });
}

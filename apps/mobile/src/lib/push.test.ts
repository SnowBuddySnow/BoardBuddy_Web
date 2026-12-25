import { beforeEach, describe, expect, it, vi } from 'vitest';

// Native modules are replaced; only the registration and sign-out ordering in push.ts runs.
vi.mock('expo-application', () => ({ nativeApplicationVersion: '1.0.0' }));
vi.mock('expo-constants', () => ({ default: { expoConfig: { extra: { eas: { projectId: 'synthetic-project' } } } } }));
vi.mock('expo-crypto', () => ({ randomUUID: () => '00000000-0000-4000-8000-000000000000' }));
vi.mock('expo-device', () => ({ isDevice: true }));
vi.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
const tokenListeners = vi.hoisted(() => [] as (() => void)[]);
vi.mock('expo-notifications', () => ({
    AndroidImportance: { DEFAULT: 3 },
    setNotificationHandler: vi.fn(),
    setNotificationChannelAsync: vi.fn(),
    getPermissionsAsync: vi.fn(async () => ({ granted: true, canAskAgain: true })),
    requestPermissionsAsync: vi.fn(),
    getExpoPushTokenAsync: vi.fn(async () => ({ data: 'ExponentPushToken[synthetic]' })),
    addPushTokenListener: (listener: () => void) => { tokenListeners.push(listener); return { remove: vi.fn() }; },
}));
const session = vi.hoisted(() => ({ token: 'synthetic-access' as string | null }));
vi.mock('@boardbuddy/shared/lib/session', () => ({ getAccessToken: () => session.token }));
const store = vi.hoisted(() => new Map<string, string>());
vi.mock('@boardbuddy/shared/platform', () => ({
    platform: () => ({ storage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => { store.set(key, value); },
        removeItem: (key: string) => { store.delete(key); },
    } }),
}));
const appConfig = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('@boardbuddy/shared/services/appConfig', () => ({ getAppConfig: appConfig.get }));
const devices = vi.hoisted(() => ({
    register: vi.fn(),
    unregister: vi.fn(),
}));
vi.mock('@boardbuddy/shared/services/notificationDevices', () => ({
    INSTALLATION_ID: /^[A-Za-z0-9-]{8,64}$/,
    isInstallationSecretMismatch: () => false,
    isPushTokenInUse: (error: { code?: string }) => error?.code === 'PUSH_TOKEN_IN_USE',
    registerNotificationDevice: devices.register,
    unregisterNotificationDevice: devices.unregister,
}));

describe('push registration', () => {
    let push: typeof import('./push');

    beforeEach(async () => {
        vi.resetModules();
        store.clear();
        tokenListeners.length = 0;
        session.token = 'synthetic-access';
        appConfig.get.mockReset().mockResolvedValue({ pushEnabled: true });
        devices.register.mockReset().mockResolvedValue({ installationSecret: 'synthetic-secret' });
        devices.unregister.mockReset().mockResolvedValue(undefined);
        push = await import('./push');
    });

    it('registers once signed in and keeps the issued secret', async () => {
        await expect(push.registerForPush()).resolves.toBe('registered');
        expect(devices.register).toHaveBeenCalledOnce();
        expect(store.get('boardbuddy.installation-secret')).toBe('synthetic-secret');
    });

    it.each([
        ['is off', () => appConfig.get.mockResolvedValue({ pushEnabled: false })],
        ['predates the setting', () => appConfig.get.mockResolvedValue({})],
        ['cannot be reached', () => appConfig.get.mockRejectedValue(new Error('offline'))],
    ])('asks for nothing and gets no Expo token when server push %s', async (_, arrange) => {
        arrange();
        const notifications = await import('expo-notifications');
        vi.mocked(notifications.getPermissionsAsync).mockClear();
        vi.mocked(notifications.getExpoPushTokenAsync).mockClear();
        await expect(push.registerForPush()).resolves.toBe('disabled');
        expect(notifications.getPermissionsAsync).not.toHaveBeenCalled();
        expect(notifications.getExpoPushTokenAsync).not.toHaveBeenCalled();
        expect(devices.register).not.toHaveBeenCalled();
    });

    it('asks for no permission when the member signs out while the setting loads', async () => {
        let answer!: (config: { pushEnabled: boolean }) => void;
        appConfig.get.mockImplementation(() => new Promise(resolve => { answer = resolve; }));
        const notifications = await import('expo-notifications');
        vi.mocked(notifications.getPermissionsAsync).mockClear();
        const registering = push.registerForPush();
        await vi.waitFor(() => expect(appConfig.get).toHaveBeenCalledOnce());
        push.stopPushRegistration();
        answer({ pushEnabled: true });
        await expect(registering).resolves.toBe('signed-out');
        expect(notifications.getPermissionsAsync).not.toHaveBeenCalled();
    });

    it('unlinks an existing installation when permission is withdrawn', async () => {
        await push.registerForPush();
        const notifications = await import('expo-notifications');
        vi.mocked(notifications.getPermissionsAsync).mockResolvedValueOnce({
            granted: false, canAskAgain: false, status: 'denied', expires: 'never',
        } as Awaited<ReturnType<typeof notifications.getPermissionsAsync>>);
        await expect(push.registerForPush()).resolves.toBe('denied');
        expect(devices.unregister).toHaveBeenCalledWith(store.get('boardbuddy.installation-id'));
    });

    it('keeps working without push when another member holds the token', async () => {
        devices.register.mockRejectedValue({ code: 'PUSH_TOKEN_IN_USE' });
        await expect(push.registerForPush()).resolves.toBe('token-in-use');
        expect(devices.register).toHaveBeenCalledOnce();
    });

    it('starts no registration while signing out, even when the token rotates during the DELETE', async () => {
        push.watchPushToken();
        let finishDelete!: () => void;
        devices.unregister.mockImplementation(() => new Promise<void>(resolve => { finishDelete = resolve; }));
        const signingOut = push.unregisterPush();
        await vi.waitFor(() => expect(devices.unregister).toHaveBeenCalledOnce());
        // The OS rotates the token while the DELETE is on the wire.
        tokenListeners.forEach(listener => listener());
        await expect(push.registerForPush()).resolves.toBe('signed-out');
        finishDelete();
        await signingOut;
        session.token = null;
        push.finishPushSignOut();
        expect(devices.register).not.toHaveBeenCalled();

        // The next sign-in registers again.
        session.token = 'synthetic-next-access';
        await expect(push.registerForPush()).resolves.toBe('registered');
    });
});

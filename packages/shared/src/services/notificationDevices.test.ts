// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { InternalAxiosRequestConfig } from 'axios';

describe('notification device registration (synthetic adapter only)', () => {
    const seen: InternalAxiosRequestConfig[] = [];
    let devices: typeof import('./notificationDevices');

    beforeEach(async () => {
        vi.resetModules();
        localStorage.clear();
        seen.length = 0;
        const session = await import('../lib/session');
        session.saveAuthTokens('synthetic-access', 'synthetic-refresh');
        (await import('../lib/axios')).default.defaults.adapter = async config => {
            seen.push(config);
            return { data: { code: 200 }, status: 200, statusText: 'OK', headers: {}, config };
        };
        devices = await import('./notificationDevices');
    });

    it('registers with the session credential and drops an unreadable app version', async () => {
        await devices.registerNotificationDevice('install-0001-aaaa', {
            platform: 'IOS', provider: 'EXPO', pushToken: 'ExponentPushToken[synthetic]', appVersion: '1.2.3 (45)',
        });
        expect(seen[0].method).toBe('put');
        expect(seen[0].url).toBe('/notifications/devices/install-0001-aaaa');
        expect(seen[0].headers.get('Authorization')).toBe('Bearer synthetic-access');
        expect(JSON.parse(String(seen[0].data))).toEqual({
            platform: 'IOS', provider: 'EXPO', pushToken: 'ExponentPushToken[synthetic]', appVersion: null,
        });
    });

    it('sends the installation secret it holds and returns one the server issues', async () => {
        expect(await devices.registerNotificationDevice('install-0001-aaaa', {
            platform: 'ANDROID', provider: 'EXPO', pushToken: 'ExponentPushToken[synthetic]',
        })).toEqual({});
        expect(seen[0].headers.get('X-Installation-Secret')).toBeUndefined();
        expect(seen[0].timeout).toBe(10_000);

        (await import('../lib/axios')).default.defaults.adapter = async config => {
            seen.push(config);
            return { data: { code: 200, data: { installationSecret: 'synthetic-secret' } }, status: 200, statusText: 'OK', headers: {}, config };
        };
        expect(await devices.registerNotificationDevice('install-0001-aaaa', {
            platform: 'ANDROID', provider: 'EXPO', pushToken: 'ExponentPushToken[synthetic]',
        }, 'held-secret')).toEqual({ installationSecret: 'synthetic-secret' });
        expect(seen[1].headers.get('X-Installation-Secret')).toBe('held-secret');
    });

    it('recognises only the installation secret mismatch refusal', async () => {
        const refuse = async (status: number, errorCode: string) => {
            (await import('../lib/axios')).default.defaults.adapter = async config => {
                const { AxiosError } = await import('axios');
                const response = { data: { code: status, data: { errorCode } }, status, statusText: '', headers: {}, config };
                throw new AxiosError('refused', 'ERR_BAD_REQUEST', config, null, response);
            };
            return devices.registerNotificationDevice('install-0001-aaaa', {
                platform: 'IOS', provider: 'EXPO', pushToken: 'ExponentPushToken[synthetic]',
            }).catch((error: unknown) => error);
        };
        expect(devices.isInstallationSecretMismatch(await refuse(403, 'INSTALLATION_SECRET_MISMATCH'))).toBe(true);
        expect(devices.isInstallationSecretMismatch(await refuse(403, 'ACCOUNT_SUSPENDED'))).toBe(false);
        expect(devices.isInstallationSecretMismatch(await refuse(409, 'INSTALLATION_SECRET_MISMATCH'))).toBe(false);
        expect(devices.isPushTokenInUse(await refuse(409, 'PUSH_TOKEN_IN_USE'))).toBe(true);
        expect(devices.isPushTokenInUse(await refuse(409, 'CONFLICT'))).toBe(false);
        expect(devices.isPushTokenInUse(await refuse(403, 'PUSH_TOKEN_IN_USE'))).toBe(false);
    });

    it('unregisters with a bounded timeout', async () => {
        await devices.unregisterNotificationDevice('install-0001-aaaa');
        expect(seen[0].method).toBe('delete');
        expect(seen[0].timeout).toBe(5_000);
    });

    it('refuses an installation ID the server would reject, before any request', async () => {
        await expect(devices.unregisterNotificationDevice('../../admin')).rejects.toThrow('Invalid installation ID');
        expect(seen).toHaveLength(0);
    });
});

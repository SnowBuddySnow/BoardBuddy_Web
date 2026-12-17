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

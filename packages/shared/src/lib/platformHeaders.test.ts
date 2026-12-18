// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AxiosAdapter, InternalAxiosRequestConfig } from 'axios';
import { configurePlatform, platform, type Platform } from '../platform';

describe('platform request headers (synthetic adapters only)', () => {
    let original: Platform;
    const seen: InternalAxiosRequestConfig[] = [];
    const capture: AxiosAdapter = async config => {
        seen.push(config);
        return { data: { ok: true }, status: 200, statusText: 'OK', headers: {}, config };
    };

    beforeEach(() => {
        vi.resetModules();
        localStorage.clear();
        seen.length = 0;
        original = platform();
        configurePlatform({ ...original, requestHeaders: () => ({ 'X-BoardBuddy-Client': 'native' }) });
    });
    afterEach(() => {
        configurePlatform(original);
        localStorage.clear();
    });

    it('adds the platform headers to session and public requests', async () => {
        const client = (await import('./axios')).default;
        client.defaults.adapter = capture;
        const { createPublicApiClient } = await import('./publicApiClient');
        const publicClient = createPublicApiClient();
        publicClient.defaults.adapter = capture;

        await client.post('/auth/social/apple', undefined, { headers: { Authorization: 'Bearer synthetic-identity' } });
        await publicClient.get('/app-config');

        expect(seen.map(config => config.headers.get('X-BoardBuddy-Client'))).toEqual(['native', 'native']);
        // The explicit provider credential is untouched.
        expect(seen[0].headers.get('Authorization')).toBe('Bearer synthetic-identity');
    });

    it('never replaces a header the request set itself', async () => {
        const client = (await import('./axios')).default;
        client.defaults.adapter = capture;
        await client.get('/events', { headers: { 'X-BoardBuddy-Client': 'explicit' } });
        expect(seen[0].headers.get('X-BoardBuddy-Client')).toBe('explicit');
    });

    it('sends nothing extra when the platform declares no headers (web)', async () => {
        configurePlatform(original);
        const client = (await import('./axios')).default;
        client.defaults.adapter = capture;
        await client.get('/events');
        expect(seen[0].headers.has('X-BoardBuddy-Client')).toBe(false);
    });
});

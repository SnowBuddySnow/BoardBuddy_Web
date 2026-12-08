import { afterEach, describe, expect, it, vi } from 'vitest';
import { getPublicFeatureFlags } from './featureFlags';

vi.mock('../types/featureFlags.generated', () => ({ publicFlagKeys: ['checkout', 'old-search'] }));

describe('public flag transport', () => {
    afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

    it('fetches without credentials or HTTP caching and discards unknown keys', async () => {
        vi.stubEnv('VITE_API_BASE_URL', 'https://api.example.test/api/');
        const fetcher = vi.fn().mockResolvedValue({ ok: true, json: async () => ({
            flags: { checkout: true, 'old-search': 'true', 'internal-ops': true },
        }) });
        vi.stubGlobal('fetch', fetcher);
        expect(await getPublicFeatureFlags()).toEqual({ checkout: true, 'old-search': false });
        expect(fetcher).toHaveBeenCalledWith('https://api.example.test/api/feature-flags', expect.objectContaining({
            credentials: 'omit', cache: 'no-store', signal: expect.any(AbortSignal),
        }));
    });

    it.each([null, {}, { flags: [] }, { flags: null }])('rejects malformed response %j', async body => {
        vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => body }));
        await expect(getPublicFeatureFlags()).rejects.toThrow('Invalid feature flag response');
    });

    it('rejects non-200 responses and returns false for a missing key', async () => {
        const fetcher = vi.fn().mockResolvedValueOnce({ ok: false }).mockResolvedValueOnce({ ok: true, json: async () => ({ flags: {} }) });
        vi.stubGlobal('fetch', fetcher);
        await expect(getPublicFeatureFlags()).rejects.toThrow('Feature flags unavailable');
        expect(await getPublicFeatureFlags()).toEqual({ checkout: false, 'old-search': false });
    });
});

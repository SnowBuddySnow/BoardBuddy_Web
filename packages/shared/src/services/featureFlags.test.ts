import { afterEach, describe, expect, it, vi } from 'vitest';
import { getPublicFeatureFlags } from './featureFlags';

vi.mock('../types/featureFlags.generated', () => ({ publicFlagKeys: ['checkout', 'old-search'] }));

describe('public flag transport', () => {
    afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); vi.useRealTimers(); });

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

    it('works without AbortSignal.timeout and clears the deadline after success', async () => {
        vi.useFakeTimers();
        const timeout = Object.getOwnPropertyDescriptor(AbortSignal, 'timeout')!;
        Object.defineProperty(AbortSignal, 'timeout', { configurable: true, value: undefined });
        try {
            vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ flags: { checkout: true } }) }));
            expect(await getPublicFeatureFlags()).toEqual({ checkout: true, 'old-search': false });
            expect(vi.getTimerCount()).toBe(0);
        } finally { Object.defineProperty(AbortSignal, 'timeout', timeout); }
    });

    it('aborts a stalled request after three seconds and releases the timeout', async () => {
        vi.useFakeTimers();
        let signal!: AbortSignal;
        vi.stubGlobal('fetch', vi.fn((_url: unknown, options: RequestInit) => new Promise((_resolve, reject) => {
            signal = options.signal!;
            signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
        })));
        const request = getPublicFeatureFlags();
        const rejected = expect(request).rejects.toMatchObject({ name: 'AbortError' });
        await vi.advanceTimersByTimeAsync(2_999);
        expect(signal.aborted).toBe(false);
        await vi.advanceTimersByTimeAsync(1);
        await rejected;
        expect(signal.aborted).toBe(true);
        expect(vi.getTimerCount()).toBe(0);
    });

    it('clears the deadline after transport and malformed-body failures', async () => {
        vi.useFakeTimers();
        vi.stubGlobal('fetch', vi.fn().mockRejectedValueOnce(new Error('offline'))
            .mockResolvedValueOnce({ ok: true, json: async () => { throw new Error('invalid JSON'); } }));
        await expect(getPublicFeatureFlags()).rejects.toThrow('offline');
        expect(vi.getTimerCount()).toBe(0);
        await expect(getPublicFeatureFlags()).rejects.toThrow('invalid JSON');
        expect(vi.getTimerCount()).toBe(0);
    });
});

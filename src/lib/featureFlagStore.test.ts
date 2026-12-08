import { afterEach, describe, expect, it, vi } from 'vitest';
import { createFeatureFlagStore, isFlagVisible } from './featureFlagStore';

describe('feature flag snapshots', () => {
    afterEach(() => vi.useRealTimers());

    it('does not load or schedule polling when there are no public keys', async () => {
        vi.useFakeTimers();
        const load = vi.fn().mockResolvedValue({});
        const store = createFeatureFlagStore([], load);
        const initial = store.getSnapshot();
        const listener = vi.fn();
        const stopA = store.subscribe(listener);
        const stopB = store.subscribe(vi.fn());
        await store.refresh();
        await vi.advanceTimersByTimeAsync(60_000);
        expect(load).not.toHaveBeenCalled();
        expect(listener).not.toHaveBeenCalled();
        expect(vi.getTimerCount()).toBe(0);
        expect(store.getSnapshot()).toBe(initial);
        stopA(); stopB();
    });

    it('keeps the snapshot identity and does not notify for unchanged refreshes', async () => {
        vi.useFakeTimers();
        const load = vi.fn().mockResolvedValueOnce({ checkout: true, search: false })
            .mockResolvedValueOnce({ search: false, checkout: true })
            .mockResolvedValueOnce({ checkout: false, search: false });
        const store = createFeatureFlagStore(['checkout', 'search'] as const, load);
        const listener = vi.fn();
        const stop = store.subscribe(listener);
        await store.refresh();
        const initial = store.getSnapshot();
        expect(listener).toHaveBeenCalledOnce();
        await vi.advanceTimersByTimeAsync(5_000);
        expect(load).toHaveBeenCalledTimes(2);
        expect(store.getSnapshot()).toBe(initial);
        expect(listener).toHaveBeenCalledOnce();
        await vi.advanceTimersByTimeAsync(5_000);
        expect(store.getSnapshot()).not.toBe(initial);
        expect(store.getSnapshot().checkout).toBe(false);
        expect(listener).toHaveBeenCalledTimes(2);
        stop();
    });

    it('deduplicates concurrent reads, normalizes missing keys and caches for five seconds', async () => {
        vi.useFakeTimers();
        let resolve!: (value: { checkout: boolean }) => void;
        const load = vi.fn(() => new Promise<{ checkout: boolean }>(done => { resolve = done; }));
        const store = createFeatureFlagStore(['checkout', 'search'] as const, load);
        expect(store.getSnapshot()).toEqual({ checkout: false, search: false });
        const first = store.refresh();
        expect(store.refresh()).toBe(first);
        await Promise.resolve();
        resolve({ checkout: true });
        await first;
        expect(load).toHaveBeenCalledOnce();
        expect(store.getSnapshot()).toEqual({ checkout: true, search: false });
        await store.refresh();
        expect(load).toHaveBeenCalledOnce();
    });

    it('polls while subscribed and changes previously ON keys to OFF on errors', async () => {
        vi.useFakeTimers();
        const load = vi.fn().mockResolvedValueOnce({ checkout: true }).mockRejectedValue(new Error('offline'));
        const store = createFeatureFlagStore(['checkout'] as const, load);
        const listener = vi.fn();
        const stop = store.subscribe(listener);
        await store.refresh();
        expect(store.getSnapshot().checkout).toBe(true);
        await vi.advanceTimersByTimeAsync(5_000);
        expect(store.getSnapshot().checkout).toBe(false);
        expect(listener).toHaveBeenCalledTimes(2);
        stop();
        await vi.advanceTimersByTimeAsync(20_000);
        expect(load).toHaveBeenCalledTimes(2);
    });

    it('shares polling between subscribers and never exposes missing keys', async () => {
        vi.useFakeTimers();
        const load = vi.fn().mockResolvedValue({ checkout: true });
        const store = createFeatureFlagStore(['checkout'] as const, load);
        const stopA = store.subscribe(vi.fn());
        const stopB = store.subscribe(vi.fn());
        await store.refresh();
        stopA();
        await vi.advanceTimersByTimeAsync(5_000);
        expect(load).toHaveBeenCalledTimes(2);
        stopB();
        expect(isFlagVisible({ flag: 'checkout' }, {})).toBe(false);
        expect(isFlagVisible({ flag: 'checkout' }, { checkout: true })).toBe(true);
        expect(isFlagVisible({}, {})).toBe(true);
    });

    it('refreshes five seconds after a slow response without skipping a polling interval', async () => {
        vi.useFakeTimers();
        const load = vi.fn().mockImplementationOnce(() => new Promise(resolve => {
            setTimeout(() => resolve({ checkout: true }), 200);
        })).mockResolvedValue({ checkout: true });
        const store = createFeatureFlagStore(['checkout'] as const, load);
        const stop = store.subscribe(vi.fn());
        await vi.advanceTimersByTimeAsync(200);
        expect(store.getSnapshot().checkout).toBe(true);
        await vi.advanceTimersByTimeAsync(5_000);
        expect(load).toHaveBeenCalledTimes(2);
        stop();
    });
});

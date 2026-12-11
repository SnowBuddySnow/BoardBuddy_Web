import { afterEach, describe, expect, it, vi } from 'vitest';
import { createFeatureFlagStore, isFlagVisible } from './featureFlagStore';

describe('feature flag snapshots', () => {
    afterEach(() => vi.useRealTimers());

    it('does not load or schedule polling when there are no public keys', async () => {
        vi.useFakeTimers();
        const load = vi.fn().mockResolvedValue({});
        const store = createFeatureFlagStore([], load);
        const initial = store.getSnapshot();
        const state = store.getState();
        expect(state.status).toBe('ready');
        const listener = vi.fn();
        const stopA = store.subscribe(listener);
        const stopB = store.subscribe(vi.fn());
        await store.refresh();
        await vi.advanceTimersByTimeAsync(60_000);
        expect(load).not.toHaveBeenCalled();
        expect(listener).not.toHaveBeenCalled();
        expect(vi.getTimerCount()).toBe(0);
        expect(store.getSnapshot()).toBe(initial);
        expect(store.getState()).toBe(state);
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
        const state = store.getState();
        expect(listener).toHaveBeenCalledOnce();
        await vi.advanceTimersByTimeAsync(5_000);
        expect(load).toHaveBeenCalledTimes(2);
        expect(store.getSnapshot()).toBe(initial);
        expect(store.getState()).toBe(state);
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

    it('preserves enabled flags and snapshot identity through failed polls, then applies a successful OFF', async () => {
        vi.useFakeTimers();
        const load = vi.fn().mockResolvedValueOnce({ checkout: true })
            .mockRejectedValueOnce(new Error('offline')).mockRejectedValueOnce(new Error('timeout'))
            .mockResolvedValue({ checkout: false });
        const store = createFeatureFlagStore(['checkout'] as const, load);
        const listener = vi.fn();
        const stop = store.subscribe(listener);
        await store.refresh();
        expect(store.getSnapshot().checkout).toBe(true);
        const state = store.getState();
        await vi.advanceTimersByTimeAsync(10_000);
        expect(store.getSnapshot().checkout).toBe(true);
        expect(store.getState()).toBe(state);
        expect(listener).toHaveBeenCalledOnce();
        await vi.advanceTimersByTimeAsync(5_000);
        expect(store.getSnapshot().checkout).toBe(false);
        expect(listener).toHaveBeenCalledTimes(2);
        stop();
        await vi.advanceTimersByTimeAsync(20_000);
        expect(load).toHaveBeenCalledTimes(4);
    });

    it('distinguishes initial loading from unavailable and keeps cold failures OFF until recovery', async () => {
        vi.useFakeTimers();
        const load = vi.fn().mockRejectedValueOnce(new Error('offline'))
            .mockRejectedValueOnce(new Error('still offline')).mockResolvedValue({ checkout: true });
        const store = createFeatureFlagStore(['checkout'] as const, load);
        expect(store.getState()).toEqual({ flags: { checkout: false }, status: 'loading' });
        const listener = vi.fn();
        const stop = store.subscribe(listener);
        await store.refresh();
        expect(store.getState()).toEqual({ flags: { checkout: false }, status: 'unavailable' });
        const unavailable = store.getState();
        await vi.advanceTimersByTimeAsync(5_000);
        expect(store.getState()).toBe(unavailable);
        expect(listener).toHaveBeenCalledOnce();
        await vi.advanceTimersByTimeAsync(5_000);
        expect(store.getState()).toEqual({ flags: { checkout: true }, status: 'ready' });
        expect(listener).toHaveBeenCalledTimes(2);
        stop();
    });

    it('settles an initial OFF response and treats a missing key in a successful refresh as OFF', async () => {
        vi.useFakeTimers();
        const load = vi.fn().mockResolvedValueOnce({}).mockResolvedValueOnce({ checkout: true }).mockResolvedValue({});
        const store = createFeatureFlagStore(['checkout'] as const, load);
        const listener = vi.fn();
        const stop = store.subscribe(listener);
        const initial = store.getSnapshot();
        await store.refresh();
        expect(store.getSnapshot()).toBe(initial);
        expect(store.getState().status).toBe('ready');
        expect(listener).toHaveBeenCalledOnce();
        await vi.advanceTimersByTimeAsync(5_000);
        expect(store.getSnapshot().checkout).toBe(true);
        await vi.advanceTimersByTimeAsync(5_000);
        expect(store.getSnapshot().checkout).toBe(false);
        stop();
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

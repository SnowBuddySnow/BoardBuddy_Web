export type FeatureFlagStatus = 'loading' | 'ready' | 'unavailable';
export interface FeatureFlagState<Key extends string> {
    readonly flags: Readonly<Record<Key, boolean>>;
    readonly status: FeatureFlagStatus;
}

/** Shared, memory-only cache. Failed refreshes retain the last successful snapshot. */
export function createFeatureFlagStore<Key extends string>(
    keys: readonly Key[],
    load: () => Promise<Readonly<Partial<Record<Key, boolean>>>>,
    ttlMs = 5_000,
) {
    const normalize = (values?: Readonly<Partial<Record<Key, boolean>>>) => Object.freeze(
        Object.fromEntries(keys.map(key => [key, values?.[key] === true])) as Record<Key, boolean>,
    );
    let snapshot = normalize();
    let state: FeatureFlagState<Key> = Object.freeze({ flags: snapshot, status: keys.length ? 'loading' : 'ready' });
    let expiresAt = 0;
    let flight: Promise<void> | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const listeners = new Set<() => void>();

    const publish = (next: Readonly<Record<Key, boolean>>, status: FeatureFlagStatus) => {
        const changed = keys.some(key => snapshot[key] !== next[key]);
        if (!changed && state.status === status) return;
        if (changed) snapshot = next;
        state = Object.freeze({ flags: snapshot, status });
        listeners.forEach(listener => listener());
    };

    const schedule = () => {
        if (!keys.length || !listeners.size || timer || flight) return;
        timer = setTimeout(() => { timer = undefined; void refresh(); }, Math.max(0, expiresAt - Date.now()));
    };

    const refresh = (): Promise<void> => {
        if (!keys.length) return Promise.resolve();
        if (flight) return flight;
        if (Date.now() < expiresAt) { schedule(); return Promise.resolve(); }
        flight = Promise.resolve().then(load).then(values => {
            publish(normalize(values), 'ready');
        }, () => {
            // Before the first success, flags remain OFF. Once ready, a transient
            // failure must not unmount an enabled screen and discard the user's input.
            if (state.status === 'loading') publish(snapshot, 'unavailable');
        }).then(() => {
            expiresAt = Date.now() + ttlMs;
        }).finally(() => { flight = undefined; schedule(); });
        return flight;
    };

    return {
        getSnapshot: () => snapshot,
        getState: () => state,
        refresh,
        subscribe(listener: () => void) {
            listeners.add(listener);
            void refresh();
            return () => {
                listeners.delete(listener);
                if (!listeners.size && timer) { clearTimeout(timer); timer = undefined; }
            };
        },
    };
}

export function isFlagVisible<Key extends string>(
    entry: { flag?: Key }, flags: Readonly<Partial<Record<Key, boolean>>>,
): boolean {
    return entry.flag === undefined || flags[entry.flag] === true;
}

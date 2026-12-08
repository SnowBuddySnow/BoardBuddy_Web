/** Shared, memory-only cache. A failed refresh closes every flag, including previously ON keys. */
export function createFeatureFlagStore<Key extends string>(
    keys: readonly Key[],
    load: () => Promise<Readonly<Partial<Record<Key, boolean>>>>,
    ttlMs = 5_000,
) {
    const normalize = (values?: Readonly<Partial<Record<Key, boolean>>>) => Object.freeze(
        Object.fromEntries(keys.map(key => [key, values?.[key] === true])) as Record<Key, boolean>,
    );
    let snapshot = normalize();
    let expiresAt = 0;
    let flight: Promise<void> | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const listeners = new Set<() => void>();

    const schedule = () => {
        if (!keys.length || !listeners.size || timer || flight) return;
        timer = setTimeout(() => { timer = undefined; void refresh(); }, Math.max(0, expiresAt - Date.now()));
    };

    const refresh = (): Promise<void> => {
        if (!keys.length) return Promise.resolve();
        if (flight) return flight;
        if (Date.now() < expiresAt) { schedule(); return Promise.resolve(); }
        flight = Promise.resolve().then(load).then(normalize, () => normalize()).then(next => {
            expiresAt = Date.now() + ttlMs;
            if (keys.some(key => snapshot[key] !== next[key])) {
                snapshot = next;
                listeners.forEach(listener => listener());
            }
        }).finally(() => { flight = undefined; schedule(); });
        return flight;
    };

    return {
        getSnapshot: () => snapshot,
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

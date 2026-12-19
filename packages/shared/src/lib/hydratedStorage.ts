import type { PlatformStorage } from '../platform';

/** An asynchronous persistent store such as expo-secure-store. */
export interface AsyncKeyValueBackend {
    getItemAsync(key: string): Promise<string | null>;
    setItemAsync(key: string, value: string): Promise<void>;
    deleteItemAsync(key: string): Promise<void>;
}

export interface HydratedStorage extends PlatformStorage {
    /**
     * Resolves once every write issued so far has reached the backend. Rejects with the first failure
     * (after its retry) since the previous flush, so a caller such as sign-out can tell the member that
     * the credentials may still be on the device.
     */
    flush(): Promise<void>;
}

export interface HydrateOptions {
    /**
     * Keys stored together as one backend record, so they can never be persisted half-updated. The
     * access and refresh tokens are one bundle: a crash between two separate writes could otherwise
     * restore a new access token next to an already-used refresh token, and the server revokes a
     * session whose used refresh token comes back.
     */
    bundles?: Record<string, readonly string[]>;
}

/** Lists the keys written so far, because secure stores cannot enumerate their own keys. */
const INDEX_KEY = 'boardbuddy.storage-index';

// expo-secure-store accepts only alphanumerics, ".", "-" and "_" in keys.
const backendKey = (key: string) => `bb.${key.replace(/[^A-Za-z0-9._-]/g, '_')}`;
const bundleKey = (name: string) => `bb.bundle.${name.replace(/[^A-Za-z0-9._-]/g, '_')}`;

/**
 * Synchronous {@link PlatformStorage} over an asynchronous backend. Reads come from memory, which
 * {@link hydrateStorage} fills before the app renders. Writes update memory at once and are persisted
 * in issue order, so a quick set followed by a remove cannot be reordered on disk.
 */
export async function hydrateStorage(
    backend: AsyncKeyValueBackend,
    onError: (error: unknown) => void = () => {},
    options: HydrateOptions = {},
): Promise<HydratedStorage> {
    const bundles = Object.entries(options.bundles ?? {});
    const bundleOf = new Map<string, string>();
    for (const [name, members] of bundles) members.forEach(member => bundleOf.set(member, name));

    const values = new Map<string, string>();
    let index: string[] = [];
    try {
        const raw = await backend.getItemAsync(INDEX_KEY);
        const parsed: unknown = raw ? JSON.parse(raw) : [];
        index = Array.isArray(parsed) ? parsed.filter((key): key is string => typeof key === 'string') : [];
    } catch (error) {
        onError(error);
    }
    await Promise.all(index.filter(key => !bundleOf.has(key)).map(async key => {
        try {
            const value = await backend.getItemAsync(backendKey(key));
            if (value !== null) values.set(key, value);
        } catch (error) {
            onError(error);
        }
    }));
    await Promise.all(bundles.map(async ([name, members]) => {
        try {
            const raw = await backend.getItemAsync(bundleKey(name));
            const parsed: unknown = raw ? JSON.parse(raw) : {};
            if (!parsed || typeof parsed !== 'object') return;
            for (const member of members) {
                const value = (parsed as Record<string, unknown>)[member];
                if (typeof value === 'string') values.set(member, value);
            }
        } catch (error) {
            onError(error);
        }
    }));

    let queue: Promise<void> = Promise.resolve();
    // The first write that failed for good since the last flush; flush() reports and clears it.
    let failure: { error: unknown } | null = null;
    const report = (error: unknown) => {
        failure ??= { error };
        onError(error);
    };
    const enqueue = (write: () => Promise<void>) => {
        // One retry covers a transient keychain hiccup; a second failure is reported.
        queue = queue.then(() => write().catch(() => write())).catch(report);
    };
    const persistIndex = () => {
        const keys = [...values.keys()].filter(key => !bundleOf.has(key)).sort();
        if (keys.length === index.length && keys.every((key, i) => key === index[i])) return;
        index = keys;
        const snapshot = JSON.stringify(keys);
        enqueue(() => backend.setItemAsync(INDEX_KEY, snapshot));
    };
    // At most one bundle write waits in the queue. It reads the values when it runs, so tokens saved
    // together in one call (access and refresh) are always written together: a write taken between
    // the two setItem calls would pair a new access token with the refresh token it replaced.
    const pendingBundles = new Set<string>();
    const persistBundle = (name: string) => {
        if (pendingBundles.has(name)) return;
        pendingBundles.add(name);
        const members = options.bundles?.[name] ?? [];
        const key = bundleKey(name);
        queue = queue.then(() => {
            // Later changes queue a new write from here on; the snapshot is taken once, not per retry.
            pendingBundles.delete(name);
            const record = Object.fromEntries(members.flatMap(member => {
                const value = values.get(member);
                return value === undefined ? [] : [[member, value]];
            }));
            const write = Object.keys(record).length === 0
                ? () => backend.deleteItemAsync(key)
                : (snapshot => () => backend.setItemAsync(key, snapshot))(JSON.stringify(record));
            // One retry covers a transient keychain hiccup; a second failure is reported.
            return write().catch(() => write());
        }).catch(report);
    };

    return {
        getItem: key => values.get(key) ?? null,
        setItem: (key, value) => {
            values.set(key, value);
            const bundle = bundleOf.get(key);
            if (bundle) {
                persistBundle(bundle);
                return;
            }
            enqueue(() => backend.setItemAsync(backendKey(key), value));
            persistIndex();
        },
        removeItem: key => {
            if (!values.delete(key)) return;
            const bundle = bundleOf.get(key);
            if (bundle) {
                persistBundle(bundle);
                return;
            }
            enqueue(() => backend.deleteItemAsync(backendKey(key)));
            persistIndex();
        },
        flush: () => queue.then(() => {
            const failed = failure;
            failure = null;
            if (failed) throw failed.error;
        }),
    };
}

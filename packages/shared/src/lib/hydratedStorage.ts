import type { PlatformStorage } from '../platform';

/** An asynchronous persistent store such as expo-secure-store. */
export interface AsyncKeyValueBackend {
    getItemAsync(key: string): Promise<string | null>;
    setItemAsync(key: string, value: string): Promise<void>;
    deleteItemAsync(key: string): Promise<void>;
}

export interface HydratedStorage extends PlatformStorage {
    /** Resolves once every write issued so far has reached the backend. */
    flush(): Promise<void>;
}

/** Lists the keys written so far, because secure stores cannot enumerate their own keys. */
const INDEX_KEY = 'boardbuddy.storage-index';

// expo-secure-store accepts only alphanumerics, ".", "-" and "_" in keys.
const backendKey = (key: string) => `bb.${key.replace(/[^A-Za-z0-9._-]/g, '_')}`;

/**
 * Synchronous {@link PlatformStorage} over an asynchronous backend. Reads come from memory, which
 * {@link hydrateStorage} fills before the app renders. Writes update memory at once and are persisted
 * in issue order, so a quick set followed by a remove cannot be reordered on disk.
 */
export async function hydrateStorage(
    backend: AsyncKeyValueBackend,
    onError: (error: unknown) => void = () => {},
): Promise<HydratedStorage> {
    const values = new Map<string, string>();
    let index: string[] = [];
    try {
        const raw = await backend.getItemAsync(INDEX_KEY);
        const parsed: unknown = raw ? JSON.parse(raw) : [];
        index = Array.isArray(parsed) ? parsed.filter((key): key is string => typeof key === 'string') : [];
    } catch (error) {
        onError(error);
    }
    await Promise.all(index.map(async key => {
        try {
            const value = await backend.getItemAsync(backendKey(key));
            if (value !== null) values.set(key, value);
        } catch (error) {
            onError(error);
        }
    }));

    let queue: Promise<void> = Promise.resolve();
    const enqueue = (write: () => Promise<void>) => {
        queue = queue.then(write).catch(onError);
    };
    const persistIndex = () => {
        const keys = [...values.keys()].sort();
        if (keys.length === index.length && keys.every((key, i) => key === index[i])) return;
        index = keys;
        const snapshot = JSON.stringify(keys);
        enqueue(() => backend.setItemAsync(INDEX_KEY, snapshot));
    };

    return {
        getItem: key => values.get(key) ?? null,
        setItem: (key, value) => {
            values.set(key, value);
            enqueue(() => backend.setItemAsync(backendKey(key), value));
            persistIndex();
        },
        removeItem: key => {
            if (!values.delete(key)) return;
            enqueue(() => backend.deleteItemAsync(backendKey(key)));
            persistIndex();
        },
        flush: () => queue,
    };
}

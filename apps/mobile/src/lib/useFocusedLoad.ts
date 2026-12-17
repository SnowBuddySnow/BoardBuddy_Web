import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { getApiErrorMessage } from '@boardbuddy/shared/lib/apiError';

export interface FocusedLoad<T> {
    data: T | undefined;
    error: string | null;
    loading: boolean;
    refreshing: boolean;
    /** Pull to refresh: keeps the current data on screen while it reloads. */
    refresh: () => void;
    reload: () => Promise<void>;
}

/**
 * Loads data whenever the screen gains focus, so tabs stay current after changes elsewhere.
 * Responses that arrive after a newer request started are dropped. Pass a stable `load`
 * (useCallback); a new function reloads the screen.
 */
export function useFocusedLoad<T>(load: () => Promise<T>, fallbackError: string): FocusedLoad<T> {
    const [data, setData] = useState<T>();
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const revision = useRef(0);

    const reload = useCallback(async () => {
        const request = ++revision.current;
        setError(null);
        try {
            const next = await load();
            if (request === revision.current) setData(next);
        } catch (failure) {
            if (request === revision.current) setError(getApiErrorMessage(failure) ?? fallbackError);
        } finally {
            if (request === revision.current) { setLoading(false); setRefreshing(false); }
        }
    }, [load, fallbackError]);

    useFocusEffect(useCallback(() => {
        void reload();
        return () => { revision.current += 1; };
    }, [reload]));

    const refresh = useCallback(() => { setRefreshing(true); void reload(); }, [reload]);

    return { data, error, loading, refreshing, refresh, reload };
}

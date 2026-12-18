import { useSyncExternalStore } from 'react';
import { createFeatureFlagStore } from '../lib/featureFlagStore';
import { getPublicFeatureFlags } from '../services/featureFlags';
import { publicFlagKeys } from '../types/featureFlags.generated';

const store = createFeatureFlagStore(publicFlagKeys, getPublicFeatureFlags);

export function useFeatureFlags() {
    return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
}

export function useFeatureFlagState() {
    return useSyncExternalStore(store.subscribe, store.getState, store.getState);
}

import { useSyncExternalStore } from 'react';
import { createFeatureFlagStore } from '@boardbuddy/shared/lib/featureFlagStore';
import { getPublicFeatureFlags } from '@boardbuddy/shared/services/featureFlags';
import { publicFlagKeys } from '@boardbuddy/shared/types/featureFlags.generated';

const store = createFeatureFlagStore(publicFlagKeys, getPublicFeatureFlags);

export function useFeatureFlags() {
    return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
}

export function useFeatureFlagState() {
    return useSyncExternalStore(store.subscribe, store.getState, store.getState);
}

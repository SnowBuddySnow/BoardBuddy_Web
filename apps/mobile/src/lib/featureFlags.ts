import { createFeatureFlagStore } from '@boardbuddy/shared/lib/featureFlagStore';
import { getPublicFeatureFlags } from '@boardbuddy/shared/services/featureFlags';
import { publicFlagKeys, type PublicFlagKey } from '@boardbuddy/shared/types/featureFlags.generated';

/** Release flags from the server, shared by every screen. Unknown or unreachable flags read as off. */
const store = createFeatureFlagStore(publicFlagKeys, getPublicFeatureFlags);

/**
 * Whether a release flag is on, asking the server when the cached answer is stale. Fails closed:
 * an unreachable server keeps the last known answer, or off when there is none.
 */
export async function isFeatureEnabled(key: PublicFlagKey): Promise<boolean> {
    await store.refresh();
    return store.getSnapshot()[key] === true;
}

/**
 * For starting something new under a release flag (a guest link): true only when the server answered
 * just now that the flag is on. Unlike {@link isFeatureEnabled}, a cached answer from before a failed
 * refresh does not count, so a release turned off is not outlived by an old snapshot.
 */
export async function isFeatureConfirmedOn(key: PublicFlagKey): Promise<boolean> {
    try {
        return (await getPublicFeatureFlags())[key] === true;
    } catch {
        return false;
    }
}

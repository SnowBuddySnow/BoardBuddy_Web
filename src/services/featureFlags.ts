import type { PublicFlags } from '../types/featureFlags.generated';
import { publicFlagKeys } from '../types/featureFlags.generated';

/** Public flag requests must not refresh credentials or depend on the user's session. */
export async function getPublicFeatureFlags(): Promise<PublicFlags> {
    const base = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '');
    const response = await fetch(`${base}/feature-flags`, {
        cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(3_000),
        headers: { Accept: 'application/json' },
    });
    if (!response.ok) throw new Error('Feature flags unavailable');
    const body: unknown = await response.json();
    if (!body || typeof body !== 'object' || !('flags' in body)
        || !body.flags || typeof body.flags !== 'object' || Array.isArray(body.flags)) {
        throw new Error('Invalid feature flag response');
    }
    const flags = body.flags as Record<string, unknown>;
    return Object.fromEntries(publicFlagKeys.map(key => [key, flags[key] === true])) as PublicFlags;
}

import type { View } from './routes';
import type { PublicFlagKey } from '../types/featureFlags.generated';

/** Assign a key when adding a new release. Existing event/season policies stay in place. */
export const viewFeatureFlags: Partial<Record<View, PublicFlagKey>> = {};

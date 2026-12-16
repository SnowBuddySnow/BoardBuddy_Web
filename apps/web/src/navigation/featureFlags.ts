import type { View } from './routes';
import type { PublicFlagKey } from '@boardbuddy/shared/types/featureFlags.generated';

/** Assign a key when adding a new release. Existing event/season policies stay in place. */
export const viewFeatureFlags: Partial<Record<View, PublicFlagKey>> = {
    guest_reservation: 'season-guest-self-booking',
    guest_invite_send: 'season-guest-self-booking',
};

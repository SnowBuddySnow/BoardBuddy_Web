import { clearAuthSession, getRefreshToken } from '../lib/session';
import { createPublicApiClient } from '../lib/publicApiClient';
import { platform } from '../platform';

// Logout must not pass through the session client's refresh and replay interceptors.
const apiClient = createPublicApiClient({ timeout: 5_000 });

/**
 * Clears local credentials immediately, then asks the server to revoke the refresh-token family.
 * An offline device still signs out locally; the server token then keeps its normal expiry.
 *
 * Resolves false when the device could not confirm the credentials were deleted from storage (mobile
 * secure storage failed twice). This session is signed out either way and the server is still asked
 * to revoke the session, which makes any copy left on disk useless; the caller should say so.
 */
export async function signOutSession(pendingProfileRefresh?: string): Promise<boolean> {
    // A profile selection can be cancelled before the refresh token is persisted.
    const refreshToken = pendingProfileRefresh ?? getRefreshToken();
    clearAuthSession();
    // Mobile secure storage deletes in the background: do not report sign-out until it is on disk,
    // or a restart right after signing out could restore the credentials.
    let durable = true;
    try {
        await platform().storage.flush?.();
    } catch {
        durable = false;
    }
    if (!refreshToken) return durable;
    try {
        await apiClient.post('/auth/logout', {}, { headers: { Authorization: `Bearer ${refreshToken}` } });
    } catch {
        // Never restore the cleared credential.
    }
    return durable;
}

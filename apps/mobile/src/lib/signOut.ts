import { signOutSession } from '@boardbuddy/shared/services/authSession';
import { finishPushSignOut, unregisterPush } from './push';
import { resetUnreadCount } from './unread';

/**
 * Unlinks push from this installation first (it needs the session), then ends the session. Resolves
 * false when the device could not confirm the credentials were removed from secure storage.
 */
export async function signOut(): Promise<boolean> {
    try {
        await unregisterPush();
        return await signOutSession();
    } finally {
        finishPushSignOut();
        resetUnreadCount();
    }
}

import { signOutSession } from '@boardbuddy/shared/services/authSession';
import { unregisterPush } from './push';
import { resetUnreadCount } from './unread';

/** Unlinks push from this installation first (it needs the session), then ends the session. */
export async function signOut(): Promise<void> {
    await unregisterPush();
    await signOutSession();
    resetUnreadCount();
}

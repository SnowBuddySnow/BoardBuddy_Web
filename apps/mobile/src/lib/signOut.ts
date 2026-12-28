import { forgetSession, signOutSession } from '@boardbuddy/shared/services/authSession';
import { finishPushSignOut, stopPushRegistration, unregisterPush } from './push';
import { resetUnreadCount } from './unread';

/**
 * Unlinks push from this installation first (it needs the session), then ends the session. Resolves
 * false when the device could not confirm the credentials were removed from secure storage.
 */
export async function signOut(): Promise<boolean> {
    return endSession(unregisterPush, () => signOutSession());
}

/**
 * After the account was deleted. The server already removed its push registrations and sessions, so
 * asking again would only be refused and reported to the member as an expired sign-in.
 */
export async function signOutDeletedAccount(): Promise<boolean> {
    return endSession(stopPushRegistration, forgetSession);
}

async function endSession(stopPush: () => void | Promise<void>, end: () => Promise<boolean>): Promise<boolean> {
    try {
        await stopPush();
        return await end();
    } finally {
        finishPushSignOut();
        resetUnreadCount();
    }
}

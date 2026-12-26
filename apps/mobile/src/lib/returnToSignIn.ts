import { router } from 'expo-router';

/**
 * Opens sign-in as the only screen. Replacing just the top screen would leave the tabs of the member
 * whose session ended underneath, one back gesture away.
 */
export function returnToSignIn(): void {
    if (router.canDismiss()) router.dismissAll();
    router.replace('/sign-in');
}

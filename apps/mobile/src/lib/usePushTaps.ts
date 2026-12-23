import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { getAccessToken } from '@boardbuddy/shared/lib/session';
import { pushDestination } from './destinations';

/** Where a tap that launched the app leads. Lets the first redirect agree with the tap instead of racing it. */
export function launchDestination() {
    const response = Notifications.getLastNotificationResponse();
    if (response?.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return null;
    return pushDestination(response.notification.request.content.data, Boolean(getAccessToken()));
}

export function usePushTaps(ready: boolean) {
    useEffect(() => {
        if (!ready) return;
        let last: string | undefined;
        const handle = ({ notification, actionIdentifier }: Notifications.NotificationResponse) => {
            const { identifier, content } = notification.request;
            if (identifier === last || actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
            last = identifier;
            Notifications.clearLastNotificationResponse();
            const route = pushDestination(content.data, Boolean(getAccessToken()));
            if (route) router.navigate(route);
        };
        const subscription = Notifications.addNotificationResponseReceivedListener(handle);
        const initial = Notifications.getLastNotificationResponse();
        if (initial) handle(initial);
        return () => subscription.remove();
    }, [ready]);
}

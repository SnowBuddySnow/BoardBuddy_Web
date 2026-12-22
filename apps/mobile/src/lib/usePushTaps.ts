import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { getAccessToken } from '@boardbuddy/shared/lib/session';
import { pushDestination } from './destinations';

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

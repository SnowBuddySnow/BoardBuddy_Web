import { Redirect } from 'expo-router';
import { NativeTabs } from 'expo-router/native-tabs';
import { useEffect } from 'react';
import { getAccessToken } from '@boardbuddy/shared/lib/session';
import { logPushFailure, registerForPush, watchPushToken } from '../../lib/push';
import { colors } from '../../lib/theme';
import { refreshUnreadCount, useUnreadCount } from '../../lib/unread';

/** Member tabs. Signed-out visitors go to sign-in; signed-in members register for push once. */
export default function MemberTabs() {
    const signedIn = Boolean(getAccessToken());
    const unread = useUnreadCount();

    useEffect(() => {
        if (!signedIn) return undefined;
        void refreshUnreadCount();
        void registerForPush().catch(error => logPushFailure('Push registration failed', error));
        return watchPushToken();
    }, [signedIn]);

    if (!signedIn) return <Redirect href="/sign-in" />;

    return (
        <NativeTabs tintColor={colors.navy}>
            <NativeTabs.Trigger name="home">
                <NativeTabs.Trigger.Label>홈</NativeTabs.Trigger.Label>
                <NativeTabs.Trigger.Icon sf={{ default: 'house', selected: 'house.fill' }} md="home" />
            </NativeTabs.Trigger>
            <NativeTabs.Trigger name="stays">
                <NativeTabs.Trigger.Label>나의 시즌방</NativeTabs.Trigger.Label>
                <NativeTabs.Trigger.Icon sf={{ default: 'calendar', selected: 'calendar' }} md="calendar_month" />
            </NativeTabs.Trigger>
            <NativeTabs.Trigger name="notifications">
                <NativeTabs.Trigger.Label>알림</NativeTabs.Trigger.Label>
                <NativeTabs.Trigger.Icon sf={{ default: 'bell', selected: 'bell.fill' }} md="notifications" />
                <NativeTabs.Trigger.Badge hidden={unread === 0}>{unread > 99 ? '99+' : String(unread)}</NativeTabs.Trigger.Badge>
            </NativeTabs.Trigger>
            <NativeTabs.Trigger name="me">
                <NativeTabs.Trigger.Label>내 정보</NativeTabs.Trigger.Label>
                <NativeTabs.Trigger.Icon sf={{ default: 'person', selected: 'person.fill' }} md="person" />
            </NativeTabs.Trigger>
        </NativeTabs>
    );
}

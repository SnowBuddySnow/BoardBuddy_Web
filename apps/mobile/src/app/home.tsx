import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { getAccessToken } from '@boardbuddy/shared/lib/session';
import { getNotifications } from '@boardbuddy/shared/services/notifications';
import { getApiErrorMessage } from '@boardbuddy/shared/lib/apiError';
import { logPushFailure, registerForPush, watchPushToken } from '../lib/push';
import { signOut } from '../lib/signOut';
import { Body, PrimaryButton, Screen, Title } from '../lib/ui';

/** Signed-in landing screen. It exercises the shared session client until member screens land. */
export default function Home() {
    const [summary, setSummary] = useState('알림을 불러오는 중이에요.');

    useEffect(() => {
        if (!getAccessToken()) {
            router.replace('/sign-in');
            return;
        }
        let active = true;
        getNotifications(30)
            .then(feed => { if (active) setSummary(`읽지 않은 알림 ${feed.unreadCount}개`); })
            .catch(error => { if (active) setSummary(getApiErrorMessage(error) ?? '알림을 불러오지 못했어요.'); });
        return () => { active = false; };
    }, []);

    useEffect(() => {
        if (!getAccessToken()) return undefined;
        void registerForPush().catch(error => logPushFailure('Push registration failed', error));
        return watchPushToken();
    }, []);

    return (
        <Screen>
            <Title>BoardBuddy</Title>
            <Body>{summary}</Body>
            <PrimaryButton label="로그아웃" onPress={() => { void signOut().then(() => router.replace('/sign-in')); }} />
        </Screen>
    );
}

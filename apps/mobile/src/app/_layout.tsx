import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Linking } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { usePushTaps } from '../lib/usePushTaps';
import { initializePlatform } from '../lib/platform';
import { loadReleaseState, type ReleaseState } from '../lib/releasePolicy';
import { Body, PrimaryButton, Screen, Title } from '../lib/ui';

void SplashScreen.preventAutoHideAsync();

/** Loads credentials and the release policy before any route renders. */
export default function RootLayout() {
    const [release, setRelease] = useState<ReleaseState | null>(null);
    const [recommendedDismissed, setRecommendedDismissed] = useState(false);

    useEffect(() => {
        let active = true;
        void (async () => {
            await initializePlatform();
            const state = await loadReleaseState();
            if (active) setRelease(state);
            await SplashScreen.hideAsync();
        })();
        return () => { active = false; };
    }, []);

    usePushTaps(Boolean(release && !release.maintenanceMessage && release.update !== 'required'
        && (release.update !== 'recommended' || recommendedDismissed)));
    if (!release) return null;

    const openStore = () => { if (release.storeUrl) void Linking.openURL(release.storeUrl); };

    let blocking = null;
    if (release.maintenanceMessage) {
        blocking = (
            <Screen>
                <Title>점검 중</Title>
                <Body>{release.maintenanceMessage}</Body>
                <PrimaryButton label="다시 확인" onPress={() => { void loadReleaseState().then(setRelease); }} />
            </Screen>
        );
    } else if (release.update === 'required') {
        blocking = (
            <Screen>
                <Title>업데이트가 필요해요</Title>
                <Body>새 버전에서만 BoardBuddy를 계속 이용할 수 있어요.</Body>
                <PrimaryButton label="스토어에서 업데이트" onPress={openStore} disabled={!release.storeUrl} />
            </Screen>
        );
    } else if (release.update === 'recommended' && !recommendedDismissed) {
        blocking = (
            <Screen>
                <Title>새 버전이 있어요</Title>
                <Body>업데이트하면 더 안정적으로 이용할 수 있어요.</Body>
                <PrimaryButton label="스토어에서 업데이트" onPress={openStore} disabled={!release.storeUrl} />
                <PrimaryButton label="나중에" onPress={() => setRecommendedDismissed(true)} />
            </Screen>
        );
    }

    return (
        <SafeAreaProvider>
            <StatusBar style="dark" />
            {blocking ?? <Stack screenOptions={{ headerShown: false }} />}
        </SafeAreaProvider>
    );
}

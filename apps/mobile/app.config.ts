import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * Build-time configuration. `APP_ENV` is set per EAS profile (eas.json): development and staging
 * talk to the staging API, production to the production API. `API_BASE_URL` overrides it, for
 * example to point a development build at a local backend.
 */
type AppEnv = 'development' | 'staging' | 'production';

const appEnv = (process.env.APP_ENV ?? 'development') as AppEnv;
const API_BASE_URLS: Record<AppEnv, string> = {
    development: 'https://api-stg.boardbuddy.kr/api',
    staging: 'https://api-stg.boardbuddy.kr/api',
    production: 'https://api.boardbuddy.kr/api',
};
if (!(appEnv in API_BASE_URLS)) throw new Error(`Unknown APP_ENV: ${appEnv}`);
const glitchTipDsn = process.env.EXPO_PUBLIC_GLITCHTIP_DSN?.trim();
const observabilityEnvironment = process.env.EXPO_PUBLIC_OBSERVABILITY_ENVIRONMENT?.trim();
if (glitchTipDsn && !glitchTipDsn.startsWith('https://')) {
    throw new Error('EXPO_PUBLIC_GLITCHTIP_DSN must use HTTPS');
}
if (glitchTipDsn && !['staging', 'production'].includes(observabilityEnvironment ?? '')) {
    throw new Error('EXPO_PUBLIC_OBSERVABILITY_ENVIRONMENT must be staging or production when GlitchTip is enabled');
}
// The web app, for journeys the mobile app does not cover yet (signup, admin tools).
const WEB_URLS: Record<AppEnv, string> = {
    development: 'https://stg.boardbuddy.kr',
    staging: 'https://stg.boardbuddy.kr',
    production: 'https://www.boardbuddy.kr',
};

// Proposed identifiers; confirm before the first store submission, they cannot change afterwards.
const BASE_ID = process.env.APP_BUNDLE_ID ?? 'kr.boardbuddy.app';
const suffix = appEnv === 'production' ? '' : `.${appEnv === 'development' ? 'dev' : 'staging'}`;
const host = new URL(WEB_URLS[appEnv]).hostname;
const links = process.env.APP_LINKS_ENABLED === 'true' && appEnv !== 'development';
const label = appEnv === 'production' ? '' : appEnv === 'development' ? ' (Dev)' : ' (Staging)';

export default ({ config }: ConfigContext): ExpoConfig => ({
    ...config,
    name: `BoardBuddy${label}`,
    slug: 'boardbuddy',
    // Marketing version shown in the stores; compared against /api/app-config.
    version: '0.1.0',
    orientation: 'portrait',
    icon: './assets/icon.png',
    scheme: appEnv === 'production' ? 'boardbuddy' : `boardbuddy-${appEnv}`,
    userInterfaceStyle: 'light',
    ios: {
        bundleIdentifier: `${BASE_ID}${suffix}`,
        supportsTablet: false,
        // Required by App Store guideline 4.8 because the app offers Kakao and Naver login.
        usesAppleSignIn: true,
        ...(links ? { associatedDomains: [`applinks:${host}`] } : {}),
        config: { usesNonExemptEncryption: false },
    },
    android: {
        ...(links ? { intentFilters: [{
            action: 'VIEW', autoVerify: true, category: ['BROWSABLE', 'DEFAULT'],
            data: [{ scheme: 'https', host, pathPrefix: '/app/' }],
        }] } : {}),
        package: `${BASE_ID}${suffix}`,
        adaptiveIcon: { foregroundImage: './assets/adaptive.png', backgroundColor: '#162660' },
        // Firebase config for FCM, which Expo push uses on Android. Supplied as an EAS file
        // environment variable, never committed.
        ...(process.env.GOOGLE_SERVICES_JSON ? { googleServicesFile: process.env.GOOGLE_SERVICES_JSON } : {}),
    },
    plugins: [
        'expo-router',
        'expo-secure-store',
        ['expo-camera', { cameraPermission: '크루와 게스트 초대 QR 코드를 읽을 때 카메라를 사용해요.',
            microphonePermission: false, recordAudioAndroid: false }],
        'expo-apple-authentication',
        ['expo-notifications', { color: '#162660' }],
        ['expo-splash-screen', { image: './assets/splash-icon.png', imageWidth: 120, backgroundColor: '#FFFFFF' }],
    ],
    experiments: { typedRoutes: true },
    extra: {
        appEnv,
        eventsEnabled: process.env.VITE_EVENTS_ENABLED === 'true',
        apiBaseUrl: process.env.API_BASE_URL || API_BASE_URLS[appEnv],
        webUrl: WEB_URLS[appEnv],
        ...(process.env.EAS_PROJECT_ID ? { eas: { projectId: process.env.EAS_PROJECT_ID } } : {}),
    },
});

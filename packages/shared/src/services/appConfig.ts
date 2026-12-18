import { createPublicApiClient } from '../lib/publicApiClient';
import type { ApiResponse } from '../types/api';

/** Release policy from `GET /api/app-config` (public, cached for 60 seconds by the server). */
export interface PlatformReleasePolicy {
    minimumVersion: string | null;
    latestVersion: string | null;
    storeUrl: string | null;
}

export interface AppConfig {
    ios: PlatformReleasePolicy;
    android: PlatformReleasePolicy;
    maintenance: { active: boolean; message: string | null };
}

// Public endpoint: a stale account token must never be attached or refreshed here.
const apiClient = createPublicApiClient({ timeout: 5_000 });

export const getAppConfig = async (): Promise<AppConfig> =>
    (await apiClient.get<ApiResponse<AppConfig>>('/app-config')).data.data;

import * as Application from 'expo-application';
import { Platform } from 'react-native';
import { getAppConfig } from '@boardbuddy/shared/services/appConfig';
import { updateRequirement, type UpdateRequirement } from '@boardbuddy/shared/lib/appVersion';

export interface ReleaseState {
    update: UpdateRequirement;
    storeUrl: string | null;
    maintenanceMessage: string | null;
}

const OPEN: ReleaseState = { update: 'none', storeUrl: null, maintenanceMessage: null };

/**
 * Reads the server's release policy for this platform. An unreachable server never blocks the app:
 * the regular API calls will surface the network problem instead.
 */
export async function loadReleaseState(): Promise<ReleaseState> {
    if (Platform.OS !== 'ios' && Platform.OS !== 'android') return OPEN;
    try {
        const config = await getAppConfig();
        const policy = Platform.OS === 'ios' ? config.ios : config.android;
        return {
            update: updateRequirement(Application.nativeApplicationVersion, policy),
            storeUrl: policy.storeUrl,
            maintenanceMessage: config.maintenance.active
                ? config.maintenance.message ?? '서비스 점검 중이에요. 잠시 후 다시 시도해 주세요.'
                : null,
        };
    } catch {
        return OPEN;
    }
}

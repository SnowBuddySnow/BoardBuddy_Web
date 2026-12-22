import Constants from 'expo-constants';
import { systemPath } from '../lib/destinations';

export function redirectSystemPath({ path }: { path: string; initial: boolean }) {
    const config = Constants.expoConfig;
    const scheme = config?.scheme;
    return systemPath(path, config?.extra?.webUrl ?? '', Array.isArray(scheme) ? scheme[0] : scheme ?? 'boardbuddy');
}

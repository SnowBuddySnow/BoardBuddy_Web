import { Redirect } from 'expo-router';
import { getAccessToken } from '@boardbuddy/shared/lib/session';
import { launchDestination } from '../lib/usePushTaps';

export default function Index() {
    return <Redirect href={getAccessToken() ? launchDestination() ?? '/home' : '/sign-in'} />;
}

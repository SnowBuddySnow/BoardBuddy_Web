import { Redirect } from 'expo-router';
import { getAccessToken } from '@boardbuddy/shared/lib/session';

export default function Index() {
    return <Redirect href={getAccessToken() ? '/home' : '/sign-in'} />;
}

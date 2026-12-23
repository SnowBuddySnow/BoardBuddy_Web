import { Redirect } from 'expo-router';

// Compatibility for old links. Only a sign-in response can open the signup form.
export default function FinishSignup() {
    return <Redirect href="/" />;
}

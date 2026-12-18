import { Linking } from 'react-native';
import { webUrl } from './platform';

/** Web screens the app hands off to until they exist natively. */
export type WebView = 'reservation' | 'search_crew' | 'account_info' | 'privacy_policy' | 'terms_of_service';

/**
 * Opens a BoardBuddy web screen in the browser. The browser has its own session, so the member
 * may need to sign in there once.
 */
export function openWeb(view: WebView): void {
    void Linking.openURL(`${webUrl}/?view=${view}`);
}

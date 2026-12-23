import { browserStorage } from './browserSession';
import { updatePhoneSharing } from '../services/user';

export type PhoneSharingPreference = 'each_time' | 'always';

const CACHE_KEY = 'phone_sharing_consent_preference';

/** Last known choice in this browser, so booking can skip the question without a round trip. */
export function cachedPhoneSharing(): PhoneSharingPreference {
    try {
        return browserStorage.getItem(CACHE_KEY) === 'always' ? 'always' : 'each_time';
    } catch {
        return 'each_time';
    }
}

/** Remember the choice in this browser; the server copy (if any) is saved separately. */
export function cachePhoneSharing(preference: PhoneSharingPreference) {
    try {
        browserStorage.setItem(CACHE_KEY, preference);
    } catch {
        // Private browsing can refuse storage; the server keeps the choice anyway.
    }
}

/** 항상 동의 lives on the server so managers can see the number; the browser only caches it. */
export async function savePhoneSharing(preference: PhoneSharingPreference): Promise<PhoneSharingPreference> {
    const always = await updatePhoneSharing(preference === 'always');
    const saved: PhoneSharingPreference = always ? 'always' : 'each_time';
    cachePhoneSharing(saved);
    return saved;
}

/**
 * The server's choice wins and only updates this browser's cache; it never writes back. A server
 * "not always" can be a withdrawal made on another device, so an older 항상 동의 cached here must not
 * restore it: the member is simply asked again at the next booking.
 */
export async function syncPhoneSharing(serverAlways: boolean | undefined): Promise<PhoneSharingPreference> {
    if (serverAlways === undefined) return cachedPhoneSharing();
    const preference: PhoneSharingPreference = serverAlways ? 'always' : 'each_time';
    cachePhoneSharing(preference);
    return preference;
}

/** Shown to managers as 010-1234-5678 whether the server stores +8210… or 010…. */
export function formatPhoneNumber(value: string) {
    const digits = value.replace(/\D/g, '').replace(/^82(?=1)/, '0');
    if (digits.length === 11) return `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}`;
    if (digits.length === 10) return `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
    return value;
}

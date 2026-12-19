// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ updatePhoneSharing: vi.fn() }));
vi.mock('../services/user', () => api);

import { cachedPhoneSharing, formatPhoneNumber, savePhoneSharing, syncPhoneSharing } from './phoneSharing';

describe('phone sharing consent', () => {
    beforeEach(() => {
        localStorage.clear();
        api.updatePhoneSharing.mockReset();
        api.updatePhoneSharing.mockImplementation(async (always: boolean) => always);
    });

    it('keeps 항상 동의 on the server and caches what the server kept', async () => {
        expect(await savePhoneSharing('always')).toBe('always');
        expect(api.updatePhoneSharing).toHaveBeenCalledWith(true);
        expect(cachedPhoneSharing()).toBe('always');
    });

    it('lets the server choice win and never restores a withdrawn 항상 동의 from this browser', async () => {
        expect(await syncPhoneSharing(true)).toBe('always');
        expect(api.updatePhoneSharing).not.toHaveBeenCalled();

        localStorage.setItem('phone_sharing_consent_preference', 'each_time');
        expect(await syncPhoneSharing(false)).toBe('each_time');
        expect(api.updatePhoneSharing).not.toHaveBeenCalled();

        // Withdrawn on another device: this browser's old 항상 동의 is dropped, not written back.
        localStorage.setItem('phone_sharing_consent_preference', 'always');
        expect(await syncPhoneSharing(false)).toBe('each_time');
        expect(cachedPhoneSharing()).toBe('each_time');
        expect(api.updatePhoneSharing).not.toHaveBeenCalled();
    });

    it('formats stored numbers for managers', () => {
        expect(formatPhoneNumber('+821012345678')).toBe('010-1234-5678');
        expect(formatPhoneNumber('01012345678')).toBe('010-1234-5678');
        expect(formatPhoneNumber('0212345678')).toBe('021-234-5678');
    });
});

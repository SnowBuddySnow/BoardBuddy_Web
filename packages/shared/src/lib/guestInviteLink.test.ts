import { describe, expect, it } from 'vitest';
import { canRevokeGuestInvitation, guestInvitationExpiry, guestInviteLink, isValidGuestInvitationToken } from './guestInviteLink';

const token = 'A'.repeat(40) + '_-9';

describe('guestInviteLink', () => {
    it('puts the token in the fragment of the web guest entry', () => {
        expect(guestInviteLink(token, 'https://stg.boardbuddy.kr')).toBe(`https://stg.boardbuddy.kr/?view=guest_access#guestInvite=${token}`);
        expect(guestInviteLink(token, 'https://www.boardbuddy.kr/')).toBe(`https://www.boardbuddy.kr/?view=guest_access#guestInvite=${token}`);
    });

    it('rejects malformed tokens', () => {
        expect(isValidGuestInvitationToken(token)).toBe(true);
        expect(isValidGuestInvitationToken('short')).toBe(false);
        expect(() => guestInviteLink('bad token', 'https://www.boardbuddy.kr')).toThrow();
    });

    it('allows revoking unused links and used season links', () => {
        expect(canRevokeGuestInvitation({ status: 'AVAILABLE', targetType: 'EVENT' })).toBe(true);
        expect(canRevokeGuestInvitation({ status: 'USED', targetType: 'SEASON' })).toBe(true);
        expect(canRevokeGuestInvitation({ status: 'USED', targetType: 'EVENT' })).toBe(false);
        expect(canRevokeGuestInvitation({ status: 'EXPIRED', targetType: 'SEASON' })).toBe(false);
    });

    it('shows expiry in Korea time', () => {
        expect(guestInvitationExpiry('2026-12-20T18:00:00')).toMatch(/12\. 20\..*06:00/);
        expect(guestInvitationExpiry('nonsense')).toBe('nonsense');
    });
});

// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { clearGuestIdentityDraft, GUEST_IDENTITY_TTL_MS, readGuestIdentityDraft, saveGuestIdentityDraft } from './guestIdentityDraft';

const identity = { name: 'Kim', phone: '010-1234-5678', schoolName: 'Test school', crewName: 'Test crew' };
beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());
it('stores only explicitly selected identity fields and expires after seven days', () => {
    expect(readGuestIdentityDraft()).toBeNull();
    expect(saveGuestIdentityDraft({ ...identity, proofToken: 'secret', privacyAccepted: true } as typeof identity, 1000)).toBe(true);
    expect(readGuestIdentityDraft(1001)).toEqual(identity);
    expect(JSON.stringify(localStorage)).not.toContain('secret');
    expect(JSON.stringify(localStorage)).not.toContain('privacyAccepted');
    expect(readGuestIdentityDraft(1000 + GUEST_IDENTITY_TTL_MS)).toBeNull();
    expect(localStorage.length).toBe(0);
});
it('discards malformed, oversized, and tampered drafts and permits clearing', () => {
    for (const raw of ['null', '{bad', '{"version":1,"expiresAt":9999,"identity":{"name":7}}']) {
        localStorage.setItem('boardbuddy.guestIdentity.v1', raw);
        expect(readGuestIdentityDraft(1000)).toBeNull();
        expect(localStorage.length).toBe(0);
    }
    expect(saveGuestIdentityDraft({ ...identity, name: 'x'.repeat(101) })).toBe(false);
    saveGuestIdentityDraft(identity);
    expect(clearGuestIdentityDraft()).toBe(true);
    expect(readGuestIdentityDraft()).toBeNull();
});
it('keeps the application usable when browser storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    expect(readGuestIdentityDraft()).toBeNull();
    expect(saveGuestIdentityDraft(identity)).toBe(false);
});

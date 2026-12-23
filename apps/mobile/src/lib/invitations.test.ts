import { describe, expect, it } from 'vitest';
import { invitation } from './invitations';
import { guestInviteLink } from '@boardbuddy/shared/lib/guestInviteLink';

const token = 'A_-'.repeat(14) + 'x';
const origin = 'https://www.boardbuddy.kr';
const guest = guestInviteLink(token, origin);
describe('native invite scanner', () => {
    it('reconstructs a guest link on the app origin without copying arbitrary input', () => {
        for (const text of [guest, guest.replace('www.', ''), 'BB:GUEST:' + token]) {
            expect(invitation(text, origin)).toEqual({ kind: 'guest', href: guest });
        }
    });
    it('extracts a crew invitation for preview without routing through a URL', () => {
        const text = origin + '/?view=crew_invite#crewInvite=' + token;
        expect(invitation(text, origin)).toEqual({ kind: 'crew', token });
    });
    it.each([guest + 'x', guest + '&next=x', guest.replace('#', '&'), guest.replace('www.', 'stg.'),
        guest.replace('.kr', '.kr.other'), 'BB:GUEST:abc', 'javascript:alert(1)', guest.replace('https:', 'http:')])(
        'rejects unsupported content %s', text => expect(invitation(text, origin)).toBeNull());
});

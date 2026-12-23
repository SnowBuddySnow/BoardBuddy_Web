import { guestInviteLink } from '@boardbuddy/shared/lib/guestInviteLink';

export function invitation(raw: string, origin: string) {
    const value = raw.trim();
    const short = /^BB:GUEST:([\w-]{43})$/.exec(value);
    if (short) return { kind: 'guest' as const, href: guestInviteLink(short[1], origin) };
    const hosts = origin === 'https://www.boardbuddy.kr' ? [origin, 'https://boardbuddy.kr'] : [origin];
    const host = hosts.find(h => value.startsWith(h + '/'));
    if (!host) return null;
    const path = value.slice(host.length);
    const crew = /^\/\?view=crew_invite(?:&eventId=[1-9]\d*)?#crewInvite=([\w-]{43})$/.exec(path);
    if (crew) return { kind: 'crew' as const, token: crew[1] };
    const guest = /^\/\?view=guest_access#guestInvite=([\w-]{43})$/.exec(path);
    return guest ? { kind: 'guest' as const, href: guestInviteLink(guest[1], origin) } : null;
}

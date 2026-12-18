import type { GuestInvitationRecord } from '../services/guestInvitations';
import { parseEventDateTime } from './eventDateTime';

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export function isValidGuestInvitationToken(value: unknown): value is string {
    return typeof value === 'string' && TOKEN_PATTERN.test(value);
}

/**
 * The link a guest opens on the web: `<origin>/?view=guest_access#guestInvite=<token>`. The token
 * rides in the fragment so it never reaches server logs. Tokens are URL-safe, so no encoding is needed.
 */
export function guestInviteLink(token: string, webOrigin: string): string {
    if (!isValidGuestInvitationToken(token)) throw new Error('Invalid guest invitation token');
    return `${webOrigin.replace(/\/+$/, '')}/?view=guest_access#guestInvite=${token}`;
}

export const guestInvitationStatusLabel: Record<GuestInvitationRecord['status'], string> = {
    AVAILABLE: '사용 가능',
    USED: '사용 완료',
    REVOKED: '회수됨',
    EXPIRED: '만료됨',
};

/** Unused links can be revoked; a used season link can be too, which withdraws the guest's access. */
export const canRevokeGuestInvitation = (item: Pick<GuestInvitationRecord, 'status' | 'targetType'>) =>
    item.status === 'AVAILABLE' || (item.targetType === 'SEASON' && item.status === 'USED');

/** Expiry in Korea time, as the web shows it. */
export function guestInvitationExpiry(expiresAt: string): string {
    const date = parseEventDateTime(expiresAt);
    return Number.isFinite(date.getTime()) ? date.toLocaleString('ko-KR', {
        timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit',
    }) : expiresAt;
}

/** Whether a link can still be handed to a guest: unused, not revoked and not past its expiry. */
export function isGuestInvitationShareable(item: Pick<GuestInvitationRecord, 'status' | 'expiresAt'>, now = Date.now()): boolean {
    const expires = parseEventDateTime(item.expiresAt).getTime();
    return item.status === 'AVAILABLE' && Number.isFinite(expires) && expires > now;
}

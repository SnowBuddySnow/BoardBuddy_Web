export interface GuestIdentityDraft {
    name: string;
    phone: string;
    schoolName: string;
    crewName: string;
}
const KEY = 'boardbuddy.guestIdentity.v1';
export const GUEST_IDENTITY_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function valid(value: unknown): value is GuestIdentityDraft {
    if (!value || typeof value !== 'object') return false;
    const draft = value as Record<string, unknown>;
    return ['name', 'phone', 'schoolName', 'crewName'].every(key =>
        typeof draft[key] === 'string' && (draft[key] as string).length <= (key === 'name' ? 100 : key === 'phone' ? 32 : 120));
}
export function clearGuestIdentityDraft(): boolean {
    try { localStorage.removeItem(KEY); return true; } catch { return false; }
}
export function readGuestIdentityDraft(now = Date.now()): GuestIdentityDraft | null {
    try {
        const raw = localStorage.getItem(KEY);
        if (!raw) return null;
        const saved = JSON.parse(raw);
        if (saved.version !== 1 || !Number.isFinite(saved.expiresAt) ||
            saved.expiresAt <= now || saved.expiresAt > now + GUEST_IDENTITY_TTL_MS || !valid(saved.identity)) {
            clearGuestIdentityDraft(); return null;
        }
        const { name, phone, schoolName, crewName } = saved.identity;
        return { name, phone, schoolName, crewName };
    } catch { clearGuestIdentityDraft(); return null; }
}
export function saveGuestIdentityDraft(identity: GuestIdentityDraft, now = Date.now()): boolean {
    if (!valid(identity)) return false;
    try {
        // Verification proofs, application answers and consent never belong in saved identity.
        const { name, phone, schoolName, crewName } = identity;
        localStorage.setItem(KEY, JSON.stringify({ version: 1, expiresAt: now + GUEST_IDENTITY_TTL_MS,
            identity: { name: name.trim(), phone: phone.trim(), schoolName: schoolName.trim(), crewName: crewName.trim() } }));
        return true;
    } catch { return false; }
}

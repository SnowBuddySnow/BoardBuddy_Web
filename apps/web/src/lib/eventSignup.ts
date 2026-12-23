// Only an internal event ID survives the social login redirect. Invitations take precedence.
const key = 'bb.event-signup.v1';

export function rememberEvent(id: number) {
    try {
        sessionStorage.setItem(key, JSON.stringify({ id, expires: Date.now() + 30 * 60_000 }));
    } catch { /* Sign-in can continue without browser storage. */ }
}

export function consumeEvent(): number | null {
    try {
        const saved = sessionStorage.getItem(key);
        sessionStorage.removeItem(key);
        if (!saved) return null;
        const { id, expires } = JSON.parse(saved);
        return Number.isSafeInteger(id) && id > 0 && Number.isFinite(expires) && expires > Date.now() ? id : null;
    } catch {
        return null;
    }
}

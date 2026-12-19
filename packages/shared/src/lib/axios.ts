import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import {
    expireAuthSession,
    getAccountId,
    getAuthSessionLineage,
    getAuthSessionRevision,
    getRefreshToken,
    getSignupToken,
    saveAuthTokens,
} from './session';
import { applyPlatformHeaders, platform, publicApiBaseUrl } from '../platform';

// The base URL is resolved per request (see the request interceptor) so the platform can be
// configured after this module loads.
const apiClient = axios.create({
    headers: { 'Content-Type': 'application/json' },
    withCredentials: true,
});

interface AuthSessionSnapshot {
    accessToken: string | null;
    refreshToken: string | null;
    revision: number;
}

type SessionRequest = InternalAxiosRequestConfig & {
    _authRetry?: boolean;
    _authSessionRevision?: number;
    _authSessionLineage?: number;
    /**
     * The account the request was sent for. The lineage and revision counters are per tab, but the
     * credentials are shared by every tab: another tab may switch accounts between this request and its
     * replay, and the replay must not then carry the other account's token.
     */
    _authAccountId?: string | null;
};

const currentSession = (): AuthSessionSnapshot => ({
    accessToken: getSignupToken(),
    refreshToken: getRefreshToken(),
    revision: getAuthSessionRevision(),
});

const sameSession = (left: AuthSessionSnapshot, right: AuthSessionSnapshot) => (
    left.revision === right.revision
    && left.accessToken === right.accessToken
    && left.refreshToken === right.refreshToken
);

const invalidateSession = (session: AuthSessionSnapshot) => {
    if (!sameSession(session, currentSession())) return;
    expireAuthSession();
    platform().onSessionInvalidated();
};

let pendingRefresh: { session: AuthSessionSnapshot; promise: Promise<AuthSessionSnapshot> } | null = null;

const REFRESH_LOCK = 'boardbuddy-token-refresh';
// Same-tab fallback when the platform has no cross-tab lock (browsers without Web Locks). Keyed by
// refresh token: only work on the same credential needs to wait, so an old sign-in's stalled refresh
// never holds up a newer one.
const tabLocks = new Map<string, Promise<unknown>>();

/** Runs `run` while no other refresh or token-spending request holds `refreshToken`'s lock. */
const withRefreshLock = <T>(refreshToken: string | null, run: () => T | Promise<T>): Promise<T> => {
    const host = platform();
    if (host.withExclusiveLock) return host.withExclusiveLock(REFRESH_LOCK, run);
    const key = refreshToken ?? '';
    const result = (tabLocks.get(key) ?? Promise.resolve()).then(run);
    const tail = result.catch(() => undefined);
    tabLocks.set(key, tail);
    void tail.then(() => { if (tabLocks.get(key) === tail) tabLocks.delete(key); });
    return result;
};

const refreshSession = async (session: AuthSessionSnapshot): Promise<AuthSessionSnapshot> => {
    let response;
    try {
        // Keep refresh outside apiClient so it cannot intercept itself. A finite
        // timeout releases every waiter when the connection stops responding.
        response = await axios.post<{
            code?: number;
            data?: { accessToken?: unknown; refreshToken?: unknown };
        }>(
            `${publicApiBaseUrl()}/auth/refresh`,
            {},
            {
                headers: {
                    ...platform().requestHeaders?.(),
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${session.refreshToken}`,
                },
                timeout: 15_000,
            },
        );
    } catch (error) {
        // An offline device, timeout or unavailable server does not establish
        // that a refresh credential is invalid. Surface the failure and allow a
        // later explicit retry; never replay an ambiguous network-failed write.
        if (axios.isAxiosError(error) && [400, 401, 403].includes(error.response?.status ?? 0)) {
            invalidateSession(session);
        }
        throw error;
    }

    if (!sameSession(session, currentSession())) {
        throw new axios.CanceledError('Authentication session changed');
    }
    const data = response.data?.data;
    if (response.data?.code !== 200
        || typeof data?.accessToken !== 'string' || !data.accessToken.trim()
        || typeof data?.refreshToken !== 'string' || !data.refreshToken.trim()) {
        throw new Error('Invalid refresh response format');
    }
    saveAuthTokens(data.accessToken, data.refreshToken, { rotation: true });
    return currentSession();
};

const getRefreshedSession = (session: AuthSessionSnapshot) => {
    if (pendingRefresh && sameSession(pendingRefresh.session, session)) return pendingRefresh.promise;

    const run = () => {
        // Another tab may have refreshed or signed out while we waited for the browser lock.
        // Cancel the old request instead of spending an already consumed credential.
        if (!sameSession(session, currentSession())) throw new axios.CanceledError('Authentication session changed');
        return refreshSession(session);
    };
    const promise = withRefreshLock(session.refreshToken, run);
    const flight = { session, promise };
    pendingRefresh = flight;
    const release = () => { if (pendingRefresh === flight) pendingRefresh = null; };
    // Both handlers consume cleanup without creating an unhandled rejection.
    void flight.promise.then(release, release);
    return flight.promise;
};

/**
 * Runs `task` with the current refresh token while nothing can rotate it: waits for this tab's
 * refresh in flight, then holds the lock that refreshes take. For requests that spend the refresh
 * token themselves, which a concurrent rotation would turn into a replay. Clear the spent token
 * inside `task`, or a refresh waiting for the lock will present it.
 */
export const withRefreshTokenLocked = async <T>(task: (refreshToken: string) => Promise<T>): Promise<T> => {
    // A token that rotates while we wait is retried under its new lock; a few rounds are plenty.
    for (let attempt = 0; attempt < 3; attempt += 1) {
        if (pendingRefresh && sameSession(pendingRefresh.session, currentSession())) {
            await pendingRefresh.promise.catch(() => undefined);
        }
        const locked = currentSession().refreshToken;
        if (!locked) throw new Error('No session to hand over');
        const outcome = await withRefreshLock(locked, async () => (
            currentSession().refreshToken === locked ? { done: true as const, value: await task(locked) } : { done: false as const }
        ));
        if (outcome.done) return outcome.value;
    }
    throw new Error('The session kept changing');
};

/** Seconds of remaining access-token life below which a request waits for one refresh first. */
const PROACTIVE_REFRESH_MARGIN_SECONDS = 30;

/**
 * Reads the JWT `exp` claim without verifying it (the server still verifies every request).
 * Returns null for anything that is not a readable JWT, so unknown tokens keep the reactive path.
 */
export const accessTokenExpiry = (token: string | null): number | null => {
    const payload = token?.split('.')[1];
    if (!payload) return null;
    try {
        const json = atob(payload.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(payload.length / 4) * 4, '='));
        const exp = (JSON.parse(json) as { exp?: unknown }).exp;
        return typeof exp === 'number' && Number.isFinite(exp) ? exp : null;
    } catch {
        return null;
    }
};

const needsRefreshBeforeSending = (session: AuthSessionSnapshot, now = Date.now()) => {
    if (!session.accessToken || !session.refreshToken) return false;
    // A refresh already in flight for this session: wait for it instead of sending a token it is replacing.
    if (pendingRefresh && sameSession(pendingRefresh.session, session)) return true;
    const exp = accessTokenExpiry(session.accessToken);
    return exp !== null && exp * 1000 <= now + PROACTIVE_REFRESH_MARGIN_SECONDS * 1000;
};

apiClient.interceptors.request.use(async (config: SessionRequest) => {
    config.baseURL ??= platform().apiBaseUrl();
    applyPlatformHeaders(config.headers);
    let session = currentSession();
    // On app start with an expired token, the first screen fires several requests at once. Refresh once
    // before sending them instead of letting each fail with 401 and replay (#102). Explicit credentials
    // (onboarding, Kakao) and replays are left alone.
    if (!config._authRetry && !config.headers.has('Authorization') && needsRefreshBeforeSending(session)) {
        // A failed preflight must not send the expired credential and start a
        // second rotation. The server may have consumed a timed-out refresh.
        try {
            session = await getRefreshedSession(session);
        } catch (error) {
            if (!sameSession(session, currentSession())) throw new axios.CanceledError('Authentication session changed');
            throw error;
        }
        if (!sameSession(session, currentSession())) {
            throw new axios.CanceledError('Authentication session changed');
        }
    }
    if (config._authRetry && (config._authSessionRevision !== session.revision
        || !session.accessToken || config.headers.get('Authorization') !== `Bearer ${session.accessToken}`)) {
        throw new axios.CanceledError('Authentication session changed');
    }
    // Onboarding uses its temporary token. Explicit credentials (notably Kakao)
    // must not be replaced or refreshed as a BoardBuddy session.
    if (session.accessToken && !config.headers.has('Authorization')) {
        config.headers.Authorization = `Bearer ${session.accessToken}`;
    }
    // Only the revision is attached to request configs: never copy the refresh
    // credential into a config that a page may log when handling an error.
    const ownSession = Boolean(session.accessToken)
        && config.headers.get('Authorization') === `Bearer ${session.accessToken}`;
    config._authSessionRevision = ownSession ? session.revision : undefined;
    config._authSessionLineage = ownSession ? getAuthSessionLineage() : undefined;
    config._authAccountId = ownSession ? getAccountId() : undefined;
    return config;
});

apiClient.interceptors.response.use(
    response => response,
    async (error: AxiosError) => {
        const request = error.config as SessionRequest | undefined;
        const body = error.response?.data as { code?: number; message?: unknown } | undefined;
        const expired = error.response?.status === 401
            && (body?.code === 401 || (typeof body?.message === 'string' && body.message.includes('만료된 JWT 토큰')));
        let session = currentSession();
        if (expired && request && !request._authRetry && session.accessToken && session.refreshToken
            && request._authSessionRevision !== undefined && request._authSessionRevision !== session.revision
            && request._authSessionLineage === getAuthSessionLineage()) {
            if (request._authAccountId !== getAccountId()) throw new axios.CanceledError('Authentication session changed');
            // This request was sent before another request rotated the same sign-in's tokens (for
            // example a screen loading several resources at once). Replay it once with the new token
            // instead of failing the screen.
            request._authRetry = true;
            if (pendingRefresh && sameSession(pendingRefresh.session, session)) {
                session = await pendingRefresh.promise;
                if (!sameSession(session, currentSession())) throw new axios.CanceledError('Authentication session changed');
            }
            request.headers.Authorization = `Bearer ${session.accessToken}`;
            request._authSessionRevision = session.revision;
            request._authSessionLineage = getAuthSessionLineage();
            return apiClient(request);
        }
        if (!expired || !request || !session.accessToken
            || request._authSessionRevision !== session.revision
            || request.headers.get('Authorization') !== `Bearer ${session.accessToken}`) throw error;

        if (request._authRetry || !session.refreshToken) {
            invalidateSession(session);
            throw error;
        }

        // Another tab switched accounts: never spend that account's refresh token for this request.
        if (request._authAccountId !== getAccountId()) throw new axios.CanceledError('Authentication session changed');
        // Every waiter gets the same one-replay limit, not just the first request.
        request._authRetry = true;
        const refreshed = await getRefreshedSession(session);
        if (!sameSession(refreshed, currentSession()) || request._authAccountId !== getAccountId()) {
            throw new axios.CanceledError('Authentication session changed');
        }
        request.headers.Authorization = `Bearer ${refreshed.accessToken}`;
        request._authSessionRevision = refreshed.revision;
        request._authSessionLineage = getAuthSessionLineage();
        return apiClient(request);
    },
);

export default apiClient;

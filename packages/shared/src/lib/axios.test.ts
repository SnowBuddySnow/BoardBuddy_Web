// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AxiosAdapter, AxiosInstance, InternalAxiosRequestConfig } from 'axios';

describe('session recovery (synthetic adapters only; no network or real credentials)', () => {
    let client: AxiosInstance;
    let axios: typeof import('axios').default;
    let session: typeof import('./session');
    let refresh: ReturnType<typeof vi.spyOn>;

    const deferred = <T,>() => {
        let resolve!: (value: T) => void;
        let reject!: (error: unknown) => void;
        const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
        return { promise, resolve, reject };
    };
    const tokens = (accessToken = 'synthetic-new-access', refreshToken = 'synthetic-new-refresh') => ({
        data: { code: 200, data: { accessToken, refreshToken } },
    });
    const httpError = (config: InternalAxiosRequestConfig, status = 401) => new axios.AxiosError(
        'Synthetic request failure', 'ERR_BAD_RESPONSE', config, undefined,
        { status, statusText: 'Synthetic failure', data: { code: status, message: 'Expired JWT token' }, headers: {}, config },
    );
    const success = (config: InternalAxiosRequestConfig) => ({
        data: { ok: true }, status: 200, statusText: 'OK', headers: {}, config,
    });
    const install = (adapter: AxiosAdapter) => { client.defaults.adapter = adapter; };

    beforeEach(async () => {
        vi.resetModules();
        localStorage.clear();
        axios = (await import('axios')).default;
        session = await import('./session');
        session.saveAuthTokens('synthetic-old-access', 'synthetic-old-refresh');
        client = (await import('./axios')).default;
        refresh = vi.spyOn(axios, 'post');
        // Any unexpected refresh fails locally instead of reaching an HTTP adapter.
        refresh.mockRejectedValue(new Error('Unexpected synthetic refresh'));
    });
    afterEach(() => {
        vi.restoreAllMocks();
        localStorage.clear();
    });

    it('refreshes simultaneous expired requests once and replays each with the new token', async () => {
        const gate = deferred<ReturnType<typeof tokens>>();
        refresh.mockReturnValue(gate.promise);
        const seen: string[] = [];
        install(async config => {
            seen.push(String(config.headers.Authorization));
            if (config.headers.Authorization === 'Bearer synthetic-old-access') throw httpError(config);
            return success(config);
        });
        const results = Promise.all([client.get('/events/1'), client.get('/events/2')]);
        await vi.waitFor(() => expect(seen).toHaveLength(2));
        expect(refresh).toHaveBeenCalledOnce();
        gate.resolve(tokens());
        await expect(results).resolves.toHaveLength(2);
        expect(seen).toEqual([
            'Bearer synthetic-old-access', 'Bearer synthetic-old-access',
            'Bearer synthetic-new-access', 'Bearer synthetic-new-access',
        ]);
        expect(session.getRefreshToken()).toBe('synthetic-new-refresh');
        expect(refresh).toHaveBeenCalledWith(expect.stringMatching(/\/auth\/refresh$/), {}, expect.objectContaining({
            timeout: 15_000, headers: expect.objectContaining({ Authorization: 'Bearer synthetic-old-refresh' }),
        }));
    });

    it('lets a request that spends the refresh token finish before any refresh can rotate it', async () => {
        const { withRefreshTokenLocked } = await import('./axios');
        const gate = deferred<string>();
        let spent = '';
        const handoff = withRefreshTokenLocked(async token => {
            spent = token;
            const code = await gate.promise;
            session.clearAuthSession();
            return code;
        });
        install(async config => { throw httpError(config); });
        const request = client.get('/events/1').catch((error: unknown) => error);
        await new Promise(resolve => setTimeout(resolve, 10));
        expect(refresh).not.toHaveBeenCalled();

        gate.resolve('one-time-code');
        await expect(handoff).resolves.toBe('one-time-code');
        await request;
        expect(spent).toBe('synthetic-old-refresh');
        // The waiting refresh saw the spent session cleared and never presented it.
        expect(refresh).not.toHaveBeenCalled();
    });

    it('spends the rotated refresh token when a refresh was already in flight', async () => {
        const { withRefreshTokenLocked } = await import('./axios');
        const gate = deferred<ReturnType<typeof tokens>>();
        refresh.mockReturnValue(gate.promise);
        install(async config => {
            if (config.headers.Authorization === 'Bearer synthetic-new-access') return success(config);
            throw httpError(config);
        });
        const request = client.get('/events/1');
        await vi.waitFor(() => expect(refresh).toHaveBeenCalledOnce());
        const spent: string[] = [];
        const handoff = withRefreshTokenLocked(async token => { spent.push(token); return 'code'; });
        gate.resolve(tokens());
        await expect(handoff).resolves.toBe('code');
        await request;
        expect(spent).toEqual(['synthetic-new-refresh']);
    });

    it('retries under the new token when the session rotates while waiting, and needs a session', async () => {
        const { withRefreshTokenLocked } = await import('./axios');
        const gate = deferred<void>();
        // The first holder rotates the session before letting go of the lock.
        const first = withRefreshTokenLocked(async () => {
            await gate.promise;
            session.saveAuthTokens('synthetic-rotated-access', 'synthetic-rotated-refresh', { rotation: true });
            return 'first';
        });
        const spent: string[] = [];
        const second = withRefreshTokenLocked(async token => { spent.push(token); return 'second'; });
        gate.resolve();
        await expect(first).resolves.toBe('first');
        await expect(second).resolves.toBe('second');
        expect(spent).toEqual(['synthetic-rotated-refresh']);

        session.clearAuthSession();
        await expect(withRefreshTokenLocked(async () => 'never')).rejects.toThrow('No session');
    });

    it('replays a request whose 401 arrives after another request already rotated the same sign-in', async () => {
        refresh.mockResolvedValue(tokens());
        const late = deferred<void>();
        const seen: string[] = [];
        install(async config => {
            const auth = String(config.headers.Authorization);
            seen.push(`${config.url} ${auth}`);
            if (config.url === '/events/2' && auth === 'Bearer synthetic-old-access') {
                // B's original 401 is delayed until A has refreshed and succeeded.
                await late.promise;
                throw httpError(config);
            }
            if (auth === 'Bearer synthetic-old-access') throw httpError(config);
            return success(config);
        });
        const second = client.get('/events/2');
        await expect(client.get('/events/1')).resolves.toBeTruthy();
        expect(refresh).toHaveBeenCalledOnce();
        late.resolve();
        await expect(second).resolves.toBeTruthy();
        expect(refresh).toHaveBeenCalledOnce();
        expect(seen.at(-1)).toBe('/events/2 Bearer synthetic-new-access');
    });

    it('does not replay a late 401 with another account a different tab switched to', async () => {
        session.saveAccountId(7);
        refresh.mockResolvedValue(tokens());
        const late = deferred<void>();
        const seen: string[] = [];
        install(async config => {
            const auth = String(config.headers.Authorization);
            seen.push(`${config.url} ${auth}`);
            if (config.url === '/events/2' && auth === 'Bearer synthetic-old-access') {
                await late.promise;
                throw httpError(config);
            }
            if (auth === 'Bearer synthetic-old-access') throw httpError(config);
            return success(config);
        });
        const second = client.get('/events/2');
        await expect(client.get('/events/1')).resolves.toBeTruthy();
        // Another tab signs in as account 8; the credentials in shared storage are now its own.
        localStorage.setItem('accountId', '8');
        localStorage.setItem('accessToken', 'synthetic-tab-b-access');
        localStorage.setItem('refreshToken', 'synthetic-tab-b-refresh');
        late.resolve();
        await expect(second).rejects.toBeInstanceOf(axios.CanceledError);
        expect(seen.some(line => line.includes('synthetic-tab-b-access'))).toBe(false);
    });

    it("never spends another account's refresh token when a tab switched before the first 401", async () => {
        session.saveAccountId(7);
        const late = deferred<void>();
        const sent = deferred<void>();
        install(async config => {
            sent.resolve();
            await late.promise;
            throw httpError(config);
        });
        const request = client.get('/events/3');
        // The request has been sent (and stamped with account 7) before the other tab switches.
        await sent.promise;
        // Another tab signs in as account 8 without this tab's counters changing.
        localStorage.setItem('accountId', '8');
        localStorage.setItem('accessToken', 'synthetic-old-access');
        localStorage.setItem('refreshToken', 'synthetic-tab-b-refresh');
        late.resolve();
        await expect(request).rejects.toBeInstanceOf(axios.CanceledError);
        expect(refresh).not.toHaveBeenCalled();
    });

    it('still refuses to replay a late 401 that belongs to an earlier sign-in', async () => {
        const late = deferred<void>();
        install(async config => {
            await late.promise;
            throw httpError(config);
        });
        const stale = client.get('/events/9');
        await vi.waitFor(() => expect(session.getAccessToken()).toBe('synthetic-old-access'));
        session.saveAuthTokens('synthetic-other-access', 'synthetic-other-refresh');
        late.resolve();
        await expect(stale).rejects.toBeTruthy();
        expect(session.getAccessToken()).toBe('synthetic-other-access');
        expect(refresh).not.toHaveBeenCalled();
    });

    it('limits every queued request to one auth replay when the renewed token is also rejected', async () => {
        const gate = deferred<ReturnType<typeof tokens>>();
        refresh.mockReturnValueOnce(gate.promise).mockResolvedValue(tokens('synthetic-another-access'));
        let attempts = 0;
        install(async config => { attempts += 1; throw httpError(config); });
        const results = Promise.allSettled([client.get('/events/1'), client.get('/events/2')]);
        await vi.waitFor(() => expect(attempts).toBe(2));
        gate.resolve(tokens());
        expect((await results).every(result => result.status === 'rejected')).toBe(true);
        expect(refresh).toHaveBeenCalledOnce();
        expect(attempts).toBe(4);
        expect(session.getAccessToken()).toBeNull();
    });

    it.each(['offline', 'timeout', 'server unavailable'])(
        'preserves the session after a transient refresh failure: %s', async reason => {
            const failure = reason === 'server unavailable'
                ? httpError({ headers: new axios.AxiosHeaders() } as InternalAxiosRequestConfig, 503)
                : new axios.AxiosError('Synthetic interruption', reason === 'timeout' ? 'ECONNABORTED' : 'ERR_NETWORK');
            refresh.mockRejectedValue(failure);
            install(async config => { throw httpError(config); });
            await expect(client.get('/events/1')).rejects.toBe(failure);
            expect(session.getAccessToken()).toBe('synthetic-old-access');
            expect(session.getRefreshToken()).toBe('synthetic-old-refresh');
        },
    );

    it('can recover on a later explicit request after an offline refresh, without retrying a write automatically', async () => {
        refresh.mockRejectedValueOnce(new axios.AxiosError('Synthetic offline', 'ERR_NETWORK')).mockResolvedValueOnce(tokens());
        let writes = 0;
        install(async config => {
            if (config.method === 'post') writes += 1;
            if (config.headers.Authorization === 'Bearer synthetic-old-access') throw httpError(config);
            return success(config);
        });
        await expect(client.post('/events/1/consents', { synthetic: true })).rejects.toThrow('Synthetic offline');
        expect(writes).toBe(1);
        await expect(client.get('/events/1')).resolves.toMatchObject({ status: 200 });
        expect(writes).toBe(1);
        expect(refresh).toHaveBeenCalledTimes(2);
    });

    it.each([400, 401, 403])('clears only the current session on definitive refresh rejection %s', async status => {
        refresh.mockRejectedValue(httpError({ headers: new axios.AxiosHeaders() } as InternalAxiosRequestConfig, status));
        install(async config => { throw httpError(config); });
        await expect(client.get('/events/1')).rejects.toBeInstanceOf(axios.AxiosError);
        expect(session.getAccessToken()).toBeNull();
        expect(session.getRefreshToken()).toBeNull();
    });

    it('does not resurrect a logged-out session when a delayed refresh succeeds', async () => {
        const gate = deferred<ReturnType<typeof tokens>>();
        refresh.mockReturnValue(gate.promise);
        const adapter = vi.fn(async (config: InternalAxiosRequestConfig) => { throw httpError(config); });
        install(adapter);
        const result = client.get('/events/1').catch(error => error);
        await vi.waitFor(() => expect(refresh).toHaveBeenCalledOnce());
        session.clearAuthSession();
        gate.resolve(tokens());
        expect(await result).toBeInstanceOf(Error);
        expect(session.getAccessToken()).toBeNull();
        expect(session.getRefreshToken()).toBeNull();
        expect(adapter).toHaveBeenCalledOnce();
    });

    it.each(['success', 'rejection'])('does not overwrite or clear a newer login after an older refresh %s', async outcome => {
        const gate = deferred<ReturnType<typeof tokens>>();
        refresh.mockReturnValue(gate.promise);
        install(async config => { throw httpError(config); });
        const result = client.get('/events/1').catch(error => error);
        await vi.waitFor(() => expect(refresh).toHaveBeenCalledOnce());
        session.saveAuthTokens('synthetic-other-access', 'synthetic-other-refresh');
        if (outcome === 'success') gate.resolve(tokens());
        else gate.reject(httpError({ headers: new axios.AxiosHeaders() } as InternalAxiosRequestConfig));
        expect(await result).toBeInstanceOf(Error);
        expect(session.getAccessToken()).toBe('synthetic-other-access');
        expect(session.getRefreshToken()).toBe('synthetic-other-refresh');
    });

    it('does not replace an explicit provider credential or try BoardBuddy refresh for its rejection', async () => {
        install(async config => {
            expect(config.headers.Authorization).toBe('Bearer synthetic-provider-token');
            throw httpError(config);
        });
        await expect(client.post('/auth/social/kakao', {}, {
            headers: { Authorization: 'Bearer synthetic-provider-token' },
        })).rejects.toBeInstanceOf(axios.AxiosError);
        expect(refresh).not.toHaveBeenCalled();
        expect(session.getAccessToken()).toBe('synthetic-old-access');
    });

    it('does not clear a new login when a delayed request from the previous session returns 401', async () => {
        const gate = deferred<void>();
        const adapter = vi.fn(async (config: InternalAxiosRequestConfig) => { await gate.promise; throw httpError(config); });
        install(adapter);
        const result = client.get('/events/1').catch(error => error);
        await vi.waitFor(() => expect(adapter).toHaveBeenCalledOnce());
        session.saveAuthTokens('synthetic-other-access', 'synthetic-other-refresh');
        gate.resolve();
        await result;
        expect(refresh).not.toHaveBeenCalled();
        expect(session.getAccessToken()).toBe('synthetic-other-access');
    });

    it('clears an expired signup session without making an impossible refresh request', async () => {
        session.saveTempAccessToken('synthetic-signup-token');
        install(async config => { throw httpError(config); });
        await expect(client.get('/schools')).rejects.toBeInstanceOf(axios.AxiosError);
        expect(refresh).not.toHaveBeenCalled();
        expect(session.getSignupToken()).toBeNull();
    });

    it.each([403, 500])('does not refresh or replay ordinary request failure %s', async status => {
        const adapter = vi.fn(async (config: InternalAxiosRequestConfig) => { throw httpError(config, status); });
        install(adapter);
        await expect(client.post('/events/1/consents', { synthetic: true })).rejects.toBeInstanceOf(axios.AxiosError);
        expect(refresh).not.toHaveBeenCalled();
        expect(adapter).toHaveBeenCalledOnce();
    });

    it('rejects an incomplete refresh response without losing the existing recovery credential', async () => {
        refresh.mockResolvedValue({ data: { code: 200, data: { accessToken: 'synthetic-incomplete' } } });
        install(async config => {
            if (config.headers.Authorization === 'Bearer synthetic-old-access') throw httpError(config);
            return success(config);
        });
        await expect(client.get('/events/1')).rejects.toThrow();
        expect(session.getAccessToken()).toBe('synthetic-old-access');
        expect(session.getRefreshToken()).toBe('synthetic-old-refresh');
    });

    it('invalidates an old refresh even when a later login receives identical synthetic credentials', async () => {
        const gate = deferred<ReturnType<typeof tokens>>();
        refresh.mockReturnValue(gate.promise);
        install(async config => { throw httpError(config); });
        const result = client.get('/events/1').catch(error => error);
        await vi.waitFor(() => expect(refresh).toHaveBeenCalledOnce());
        session.clearAuthSession();
        session.saveAuthTokens('synthetic-old-access', 'synthetic-old-refresh');
        gate.resolve(tokens());
        expect(await result).toBeInstanceOf(axios.CanceledError);
        expect(session.getAccessToken()).toBe('synthetic-old-access');
    });

    it('does not let a previous session block refresh in a newer session', async () => {
        const oldRefresh = deferred<ReturnType<typeof tokens>>();
        const newRefresh = deferred<ReturnType<typeof tokens>>();
        refresh.mockReturnValueOnce(oldRefresh.promise).mockReturnValueOnce(newRefresh.promise);
        install(async config => {
            if (config.headers.Authorization === 'Bearer synthetic-new-session-access') return success(config);
            throw httpError(config);
        });
        const oldResult = client.get('/events/1').catch(error => error);
        await vi.waitFor(() => expect(refresh).toHaveBeenCalledOnce());
        session.saveAuthTokens('synthetic-other-access', 'synthetic-other-refresh');
        const newResult = client.get('/events/2');
        await vi.waitFor(() => expect(refresh).toHaveBeenCalledTimes(2));
        oldRefresh.reject(httpError({ headers: new axios.AxiosHeaders() } as InternalAxiosRequestConfig));
        await oldResult;
        newRefresh.resolve(tokens('synthetic-new-session-access', 'synthetic-new-session-refresh'));
        await expect(newResult).resolves.toMatchObject({ status: 200 });
        expect(session.getRefreshToken()).toBe('synthetic-new-session-refresh');
    });

    it('never attaches recovery credentials to ordinary request/error configs', async () => {
        install(async config => {
            expect(JSON.stringify(config)).not.toContain('synthetic-old-refresh');
            throw httpError(config, 500);
        });
        await expect(client.get('/events/1')).rejects.toBeInstanceOf(axios.AxiosError);
        expect(refresh).not.toHaveBeenCalled();
    });

    it('does not refresh signed-out requests', async () => {
        install(async config => { throw httpError(config); });
        session.clearAuthSession();
        await expect(client.get('/events/1')).rejects.toBeInstanceOf(axios.AxiosError);
        expect(refresh).not.toHaveBeenCalled();
    });

    it('never replays a write after an ambiguous transport failure', async () => {
        const adapter = vi.fn(async () => { throw new axios.AxiosError('Synthetic offline', 'ERR_NETWORK'); });
        install(adapter);
        await expect(client.post('/events/1/consents', { synthetic: true })).rejects.toThrow('Synthetic offline');
        expect(adapter).toHaveBeenCalledOnce();
        expect(refresh).not.toHaveBeenCalled();
        expect(session.getRefreshToken()).toBe('synthetic-old-refresh');
    });

    it('releases all queued callers on interruption and permits a fresh recovery attempt', async () => {
        const gate = deferred<ReturnType<typeof tokens>>();
        const failure = new axios.AxiosError('Synthetic offline', 'ERR_NETWORK');
        refresh.mockReturnValueOnce(gate.promise).mockResolvedValueOnce(tokens());
        let attempts = 0;
        install(async config => {
            attempts += 1;
            if (config.headers.Authorization === 'Bearer synthetic-old-access') throw httpError(config);
            return success(config);
        });
        const results = Promise.allSettled([client.get('/events/1'), client.get('/events/2')]);
        await vi.waitFor(() => expect(attempts).toBe(2));
        gate.reject(failure);
        expect(await results).toEqual([
            { status: 'rejected', reason: failure }, { status: 'rejected', reason: failure },
        ]);
        await expect(client.get('/events/1')).resolves.toMatchObject({ status: 200 });
        expect(refresh).toHaveBeenCalledTimes(2);
    });

    it('cancels a replay if logout happens before its request interceptor dispatches it', async () => {
        refresh.mockResolvedValue(tokens());
        const adapter = vi.fn(async (config: InternalAxiosRequestConfig) => { throw httpError(config); });
        install(adapter);
        client.interceptors.request.use(config => {
            if ((config as InternalAxiosRequestConfig & { _authRetry?: boolean })._authRetry) session.clearAuthSession();
            return config;
        });
        await expect(client.get('/events/1')).rejects.toBeInstanceOf(axios.CanceledError);
        expect(adapter).toHaveBeenCalledOnce();
        expect(session.getAccessToken()).toBeNull();
    });

    it('does not reinterpret a malformed 401 payload as an authentication exception', async () => {
        let failure: InstanceType<typeof axios.AxiosError>;
        install(async config => {
            failure = httpError(config);
            failure.response!.data = { message: 123 };
            throw failure;
        });
        const result = await client.get('/events/1').catch(error => error);
        expect(result).toBe(failure!);
        expect(refresh).not.toHaveBeenCalled();
    });

    it('recognizes a current session bearer regardless of header-name casing', async () => {
        refresh.mockResolvedValue(tokens());
        install(async config => {
            if (config.headers.get('Authorization') === 'Bearer synthetic-old-access') throw httpError(config);
            expect(config.headers.get('Authorization')).toBe('Bearer synthetic-new-access');
            return success(config);
        });
        await expect(client.get('/events/1', {
            headers: { authorization: 'Bearer synthetic-old-access' },
        })).resolves.toMatchObject({ status: 200 });
        expect(refresh).toHaveBeenCalledOnce();
    });
    describe('refresh before sending an already expired token (#102)', () => {
        const jwt = (exp: number) => `synthetic.${btoa(JSON.stringify({ exp })).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')}.signature`;
        const nowSeconds = () => Math.floor(Date.now() / 1000);

        it('ignores malformed token payloads so ordinary request handling remains available', async () => {
            const { accessTokenExpiry } = await import('./axios');
            expect(accessTokenExpiry('synthetic.%%%.signature')).toBeNull();
            expect(accessTokenExpiry('synthetic.e30.signature')).toBeNull();
        });

        it.each(['preflight', 'reactive'])('cancels %s requests if logout runs just after refresh success', async mode => {
            if (mode === 'preflight') session.saveAuthTokens(jwt(nowSeconds() - 60), 'synthetic-old-refresh');
            refresh.mockResolvedValue(tokens());
            const save = session.saveAuthTokens;
            vi.spyOn(session, 'saveAuthTokens').mockImplementation((access, recovery) => {
                save(access, recovery);
                queueMicrotask(() => session.clearAuthSession());
            });
            const send = vi.fn(async (config: InternalAxiosRequestConfig) => { throw httpError(config); });
            install(send);
            const result = await client.post('/events/1/consents', { synthetic: true }).catch(error => error);
            expect(axios.isCancel(result)).toBe(true);
            expect(send).toHaveBeenCalledTimes(mode === 'preflight' ? 0 : 1);
            expect(session.getAccessToken()).toBeNull();
        });

        it('refreshes once and sends every first-screen request with the new token, with no 401s', async () => {
            session.saveAuthTokens(jwt(nowSeconds() - 60), 'synthetic-old-refresh');
            refresh.mockResolvedValue(tokens());
            const seen: string[] = [];
            install(async config => { seen.push(String(config.headers.Authorization)); return success(config); });
            await expect(Promise.all(['/users/me', '/events', '/notifications', '/operations/context'].map(url => client.get(url))))
                .resolves.toHaveLength(4);
            expect(refresh).toHaveBeenCalledOnce();
            expect(seen).toEqual(Array(4).fill('Bearer synthetic-new-access'));
        });

        it('sends a token with plenty of life left without refreshing', async () => {
            const fresh = jwt(nowSeconds() + 3600);
            session.saveAuthTokens(fresh, 'synthetic-old-refresh');
            const seen: string[] = [];
            install(async config => { seen.push(String(config.headers.Authorization)); return success(config); });
            await client.get('/events');
            expect(refresh).not.toHaveBeenCalled();
            expect(seen).toEqual([`Bearer ${fresh}`]);
        });

        it('does not send an expired token or rotate twice after an interrupted preflight', async () => {
            const expired = jwt(nowSeconds() - 60);
            session.saveAuthTokens(expired, 'synthetic-old-refresh');
            refresh.mockRejectedValue(new axios.AxiosError('offline', 'ERR_NETWORK'));
            const seen: string[] = [];
            install(async config => { seen.push(String(config.headers.Authorization)); return success(config); });
            await expect(client.post('/events', { title: 'Retained draft' })).rejects.toThrow('offline');
            expect(seen).toEqual([]);
            expect(refresh).toHaveBeenCalledOnce();
            expect(session.getAccessToken()).toBe(expired);
            expect(session.getRefreshToken()).toBe('synthetic-old-refresh');
        });

        it.each([
            ['ERR_NETWORK', 'another login'],
            ['ECONNABORTED', 'another login'],
            [401, 'another login'],
            ['ERR_NETWORK', 'logout'],
            ['ERR_NETWORK', 'same-token login'],
            [401, 'unchanged'],
        ] as const)('cancels queued writes after refresh failure %s and session transition %s', async (failure, transition) => {
            const expired = jwt(nowSeconds() - 60);
            session.saveAuthTokens(expired, 'synthetic-old-refresh');
            const gate = deferred<ReturnType<typeof tokens>>();
            refresh.mockReturnValue(gate.promise);
            const send = vi.fn(async (config: InternalAxiosRequestConfig) => success(config));
            install(send);
            const results = Promise.all(['/events/1/consents', '/events/2/consents'].map(url =>
                client.post(url, { synthetic: 'old-session-write' }).catch(error => error)));
            await vi.waitFor(() => expect(refresh).toHaveBeenCalledOnce());

            if (transition !== 'unchanged') session.clearAuthSession();
            if (transition === 'another login') session.saveAuthTokens('synthetic-other-access', 'synthetic-other-refresh');
            if (transition === 'same-token login') session.saveAuthTokens(expired, 'synthetic-old-refresh');
            const expectedAccess = transition === 'unchanged' ? null : session.getAccessToken();
            const expectedRefresh = transition === 'unchanged' ? null : session.getRefreshToken();
            gate.reject(typeof failure === 'number'
                ? httpError({ headers: new axios.AxiosHeaders() } as InternalAxiosRequestConfig, failure)
                : new axios.AxiosError('Synthetic interrupted refresh', failure));

            expect((await results).every(error => axios.isCancel(error))).toBe(true);
            expect(send).not.toHaveBeenCalled();
            expect(session.getAccessToken()).toBe(expectedAccess);
            expect(session.getRefreshToken()).toBe(expectedRefresh);
            expect(refresh).toHaveBeenCalledOnce();
        });

        it('cancels a queued write when the old refresh succeeds after another login', async () => {
            session.saveAuthTokens(jwt(nowSeconds() - 60), 'synthetic-old-refresh');
            const gate = deferred<ReturnType<typeof tokens>>();
            refresh.mockReturnValue(gate.promise);
            const send = vi.fn(async (config: InternalAxiosRequestConfig) => success(config));
            install(send);
            const result = client.post('/events/1/consents', { synthetic: true }).catch(error => error);
            await vi.waitFor(() => expect(refresh).toHaveBeenCalledOnce());
            session.clearAuthSession();
            session.saveAuthTokens('synthetic-other-access', 'synthetic-other-refresh');
            gate.resolve(tokens());
            expect(axios.isCancel(await result)).toBe(true);
            expect(send).not.toHaveBeenCalled();
            expect(session.getAccessToken()).toBe('synthetic-other-access');
            expect(session.getRefreshToken()).toBe('synthetic-other-refresh');
        });

        it('does not refresh for explicit provider credentials', async () => {
            session.saveAuthTokens(jwt(nowSeconds() - 60), 'synthetic-old-refresh');
            install(async config => success(config));
            await client.get('/auth/kakao', { headers: { Authorization: 'Bearer synthetic-provider' } });
            expect(refresh).not.toHaveBeenCalled();
        });
    });
});

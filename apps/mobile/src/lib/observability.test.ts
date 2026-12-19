import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const appInfo = vi.hoisted(() => ({ nativeVersion: '1.2.0' as string | null, configVersion: '0.1.0' as string | undefined }));
const uuidCounter = vi.hoisted(() => ({ count: 0 }));

vi.mock('expo-application', () => ({
    get nativeApplicationVersion() {
        return appInfo.nativeVersion;
    },
}));
vi.mock('expo-constants', () => ({
    default: {
        get expoConfig() {
            return { version: appInfo.configVersion };
        },
    },
}));
vi.mock('expo-crypto', () => ({
    randomUUID: () => {
        uuidCounter.count += 1;
        return `00000000-0000-4000-8000-${String(uuidCounter.count).padStart(12, '0')}`;
    },
}));
vi.mock('react-native', () => ({ Platform: { OS: 'ios' } }));

describe('mobile observability (GlitchTip Envelope reporter)', () => {
    const fetchMock = vi.fn();

    beforeEach(() => {
        vi.resetModules();
        uuidCounter.count = 0;
        appInfo.nativeVersion = '1.2.0';
        appInfo.configVersion = '0.1.0';
        fetchMock.mockReset().mockResolvedValue({ ok: true });
        vi.stubGlobal('fetch', fetchMock);
        delete process.env.EXPO_PUBLIC_GLITCHTIP_DSN;
        delete process.env.EXPO_PUBLIC_OBSERVABILITY_ENVIRONMENT;
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        delete process.env.EXPO_PUBLIC_GLITCHTIP_DSN;
        delete process.env.EXPO_PUBLIC_OBSERVABILITY_ENVIRONMENT;
    });

    it('parses valid HTTPS DSNs (with or without path prefix) and rejects insecure or malformed DSNs', async () => {
        const { parseGlitchTipDsn } = await import('./observability');

        expect(parseGlitchTipDsn('https://abc123@glitchtip.boardbuddy.kr/7')).toEqual({
            dsn: 'https://abc123@glitchtip.boardbuddy.kr/7',
            endpoint: 'https://glitchtip.boardbuddy.kr/api/7/envelope/',
            publicKey: 'abc123',
            projectId: '7',
        });

        expect(parseGlitchTipDsn('https://abc123@obs.example.test:8443/sub/path/42')).toEqual({
            dsn: 'https://abc123@obs.example.test:8443/sub/path/42',
            endpoint: 'https://obs.example.test:8443/sub/path/api/42/envelope/',
            publicKey: 'abc123',
            projectId: '42',
        });

        expect(parseGlitchTipDsn('http://abc123@glitchtip.boardbuddy.kr/7')).toBeNull();
        expect(parseGlitchTipDsn('https://glitchtip.boardbuddy.kr/7')).toBeNull();
        expect(parseGlitchTipDsn('https://abc123@glitchtip.boardbuddy.kr/not-numeric')).toBeNull();
        expect(parseGlitchTipDsn('not-a-url')).toBeNull();
        expect(parseGlitchTipDsn('')).toBeNull();
    });

    it('stays disabled when DSN is missing, non-HTTPS, or environment is not staging/production', async () => {
        const { initializeObservability, captureException } = await import('./observability');

        expect(initializeObservability()).toBe(false);
        expect(captureException(new Error('boom'))).toBe(false);

        process.env.EXPO_PUBLIC_GLITCHTIP_DSN = 'http://key@example.test/1';
        process.env.EXPO_PUBLIC_OBSERVABILITY_ENVIRONMENT = 'staging';
        expect(initializeObservability()).toBe(false);

        process.env.EXPO_PUBLIC_GLITCHTIP_DSN = 'https://key@example.test/1';
        process.env.EXPO_PUBLIC_OBSERVABILITY_ENVIRONMENT = 'development';
        expect(initializeObservability()).toBe(false);
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('scrubs tokens, emails, phone numbers, and query strings from messages and stack frames', async () => {
        const { scrubPii } = await import('./observability');

        const dirty = [
            'Failed calling https://api-stg.boardbuddy.kr/api/auth?code=secret123#frag',
            'redirect boardbuddy://auth?native_code=abc',
            'Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiI0MiJ9.signature12345',
            'email=rider@example.com phone=010-1234-5678 alt +82-10-9876-5432',
            'refresh_token=supersecret',
        ].join(' | ');

        const cleaned = scrubPii(dirty);

        expect(cleaned).toContain('https://api-stg.boardbuddy.kr/api/auth');
        expect(cleaned).toContain('boardbuddy://auth');
        expect(cleaned).not.toContain('secret123');
        expect(cleaned).not.toContain('#frag');
        expect(cleaned).not.toContain('native_code');
        expect(cleaned).not.toContain('eyJhbGci');
        expect(cleaned).not.toContain('rider@example.com');
        expect(cleaned).not.toContain('010-1234-5678');
        expect(cleaned).not.toContain('9876-5432');
        expect(cleaned).not.toContain('supersecret');
    });

    it('sends a valid zero-PII Sentry Envelope with release tag and X-Sentry-Auth header', async () => {
        process.env.EXPO_PUBLIC_GLITCHTIP_DSN = 'https://publickey@glitchtip.example.test/12';
        process.env.EXPO_PUBLIC_OBSERVABILITY_ENVIRONMENT = 'staging';
        const { initializeObservability, captureException } = await import('./observability');

        expect(initializeObservability()).toBe(true);

        const error = new TypeError('Request to https://api-stg.boardbuddy.kr/api/users?token=abc failed for 010-2222-3333');
        error.stack = [
            'TypeError: Request failed',
            '    at renderScreen (http://localhost:8081/index.bundle?platform=ios&token=secret:120:15)',
            '    at RootLayout (app/_layout.tsx:42:5)',
        ].join('\n');

        const dispatched = captureException(error, { boundary: 'root', route: '/auth?code=secret#frag' }, 1_700_000_000_000);
        expect(dispatched).toBe(true);
        expect(fetchMock).toHaveBeenCalledOnce();

        const [endpoint, init] = fetchMock.mock.calls[0];
        expect(endpoint).toBe('https://glitchtip.example.test/api/12/envelope/');
        expect(init.method).toBe('POST');
        expect(init.headers['Content-Type']).toBe('application/x-sentry-envelope');
        expect(init.headers['X-Sentry-Auth']).toBe(
            'Sentry sentry_version=7, sentry_client=boardbuddy-mobile/1.0, sentry_key=publickey',
        );

        const lines = (init.body as string).split('\n');
        expect(lines).toHaveLength(3);

        const envelopeHeader = JSON.parse(lines[0]);
        const itemHeader = JSON.parse(lines[1]);
        const payload = JSON.parse(lines[2]);

        expect(envelopeHeader).toEqual({
            event_id: '00000000000040008000000000000001',
            sent_at: '2023-11-14T22:13:20.000Z',
            dsn: 'https://publickey@glitchtip.example.test/12',
        });
        expect(itemHeader).toEqual({
            type: 'event',
            content_type: 'application/json',
        });
        expect(payload.environment).toBe('staging');
        expect(payload.release).toBe('boardbuddy-mobile@1.2.0');
        expect(payload.level).toBe('error');
        expect(payload.user).toBeUndefined();
        expect(payload.request).toBeUndefined();
        expect(payload.tags).toEqual({
            platform: 'ios',
            boundary: 'root',
            route: '/auth',
        });

        const exception = payload.exception.values[0];
        expect(exception.type).toBe('TypeError');
        expect(exception.value).toContain('https://api-stg.boardbuddy.kr/api/users');
        expect(exception.value).not.toContain('token=abc');
        expect(exception.value).not.toContain('010-2222-3333');
        expect(exception.stacktrace.frames).toEqual([
            { function: 'RootLayout', filename: 'app/_layout.tsx', lineno: 42, colno: 5 },
            { function: 'renderScreen', filename: 'http://localhost:8081/index.bundle', lineno: 120, colno: 15 },
        ]);
    });

    it('falls back to Expo config version when nativeApplicationVersion is unavailable', async () => {
        appInfo.nativeVersion = null;
        appInfo.configVersion = '0.9.5';
        process.env.EXPO_PUBLIC_GLITCHTIP_DSN = 'https://publickey@glitchtip.example.test/3';
        process.env.EXPO_PUBLIC_OBSERVABILITY_ENVIRONMENT = 'production';
        const { initializeObservability, captureException } = await import('./observability');

        expect(initializeObservability()).toBe(true);
        expect(captureException(new Error('crash'), undefined, 1_700_000_000_000)).toBe(true);

        const payload = JSON.parse((fetchMock.mock.calls[0][1].body as string).split('\n')[2]);
        expect(payload.environment).toBe('production');
        expect(payload.release).toBe('boardbuddy-mobile@0.9.5');
    });

    it('deduplicates repeated identical errors within cooldown and enforces per-minute rate limit', async () => {
        process.env.EXPO_PUBLIC_GLITCHTIP_DSN = 'https://publickey@glitchtip.example.test/1';
        process.env.EXPO_PUBLIC_OBSERVABILITY_ENVIRONMENT = 'staging';
        const { initializeObservability, captureException } = await import('./observability');

        expect(initializeObservability()).toBe(true);

        const t0 = 1_700_000_000_000;
        expect(captureException(new Error('loop crash'), { boundary: 'root' }, t0)).toBe(true);
        expect(captureException(new Error('loop crash'), { boundary: 'root' }, t0 + 1_000)).toBe(false);
        expect(captureException(new Error('loop crash'), { boundary: 'root' }, t0 + 31_000)).toBe(true);
        expect(fetchMock).toHaveBeenCalledTimes(2);

        // Distinct errors still respect the 20 events / 60s cap (2 already sent inside the 60s window).
        for (let i = 0; i < 18; i += 1) {
            expect(captureException(new Error(`distinct-${i}`), { boundary: 'root' }, t0 + 32_000 + i)).toBe(true);
        }
        expect(captureException(new Error('over-limit'), { boundary: 'root' }, t0 + 33_000)).toBe(false);
        expect(fetchMock).toHaveBeenCalledTimes(20);
    });

    it('never throws when fetch rejects or fails synchronously', async () => {
        process.env.EXPO_PUBLIC_GLITCHTIP_DSN = 'https://publickey@glitchtip.example.test/1';
        process.env.EXPO_PUBLIC_OBSERVABILITY_ENVIRONMENT = 'staging';
        const { initializeObservability, captureException } = await import('./observability');

        expect(initializeObservability()).toBe(true);

        fetchMock.mockRejectedValueOnce(new Error('offline'));
        expect(captureException(new Error('err-1'), undefined, 1_700_000_000_000)).toBe(true);

        fetchMock.mockImplementationOnce(() => {
            throw new Error('sync fetch error');
        });
        expect(captureException(new Error('err-2'), undefined, 1_700_000_000_100)).toBe(false);
    });

    it('wraps React Native ErrorUtils global handler and forwards to previous handler', async () => {
        const previous = vi.fn();
        let activeHandler: ((error: unknown, isFatal?: boolean) => void) | undefined = previous;
        vi.stubGlobal('ErrorUtils', {
            getGlobalHandler: () => activeHandler,
            setGlobalHandler: (next: (error: unknown, isFatal?: boolean) => void) => {
                activeHandler = next;
            },
        });

        process.env.EXPO_PUBLIC_GLITCHTIP_DSN = 'https://publickey@glitchtip.example.test/1';
        process.env.EXPO_PUBLIC_OBSERVABILITY_ENVIRONMENT = 'staging';
        const { initializeObservability } = await import('./observability');

        expect(initializeObservability()).toBe(true);
        const fatalError = new Error('uncaught fatal');
        activeHandler?.(fatalError, true);

        expect(previous).toHaveBeenCalledWith(fatalError, true);
        expect(fetchMock).toHaveBeenCalledOnce();
        const payload = JSON.parse((fetchMock.mock.calls[0][1].body as string).split('\n')[2]);
        expect(payload.tags.boundary).toBe('global_fatal');
    });
});

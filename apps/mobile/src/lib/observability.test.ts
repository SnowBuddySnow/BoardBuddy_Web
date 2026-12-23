import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const appInfo = vi.hoisted(() => ({ nativeVersion: '1.2.0' as string | null, configVersion: '0.1.0' as string | undefined }));
const cryptoState = vi.hoisted(() => ({ count: 0, shouldThrow: false }));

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
        if (cryptoState.shouldThrow) {
            throw new Error('crypto unavailable');
        }
        cryptoState.count += 1;
        return `00000000-0000-4000-8000-${String(cryptoState.count).padStart(12, '0')}`;
    },
}));
vi.mock('react-native', () => ({ Platform: { OS: 'ios' } }));

describe('mobile observability (GlitchTip Envelope reporter)', () => {
    const fetchMock = vi.fn();

    beforeEach(() => {
        vi.resetModules();
        cryptoState.count = 0;
        cryptoState.shouldThrow = false;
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

    it('parses valid HTTPS DSNs and safely returns null for insecure or malformed percent-encoded DSNs', async () => {
        const { parseGlitchTipDsn, initializeObservability } = await import('./observability');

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
        expect(parseGlitchTipDsn('https://%ZZ@sentry.example.com/1')).toBeNull();
        expect(parseGlitchTipDsn('https://%E0%A4%A@sentry.example.com/1')).toBeNull();
        expect(parseGlitchTipDsn('not-a-url')).toBeNull();
        expect(parseGlitchTipDsn('')).toBeNull();

        process.env.EXPO_PUBLIC_GLITCHTIP_DSN = 'https://%ZZ@sentry.example.com/1';
        process.env.EXPO_PUBLIC_OBSERVABILITY_ENVIRONMENT = 'staging';
        expect(() => initializeObservability()).not.toThrow();
        expect(initializeObservability()).toBe(false);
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

    it('sends a strictly allowlisted zero-PII Sentry Envelope and never serializes runtime error messages or sensitive payloads', async () => {
        process.env.EXPO_PUBLIC_GLITCHTIP_DSN = 'https://publickey@glitchtip.example.test/12';
        process.env.EXPO_PUBLIC_OBSERVABILITY_ENVIRONMENT = 'staging';
        const { initializeObservability, captureException } = await import('./observability');

        expect(initializeObservability()).toBe(true);

        const error = new TypeError(
            'Failed for 070-0000-0000 이름 테스트 {"bookingToken":"synthetic-value"} https://stg.boardbuddy.kr/api/season-house-invitations/tok-secret/preview',
        );
        error.stack = [
            'TypeError: Failed for 070-0000-0000 이름 테스트 {"bookingToken":"synthetic-value"} rider@example.com:10:20',
            '    at renderScreen (http://localhost:8081/index.bundle?platform=ios&token=secret:120:15)',
            '    at openInvite (https://stg.boardbuddy.kr/api/season-house-invitations/tok-secret/preview?code=abc:18:4)',
            '    at guestView (https://stg.boardbuddy.kr/guest-season/tok-secret#frag:9:2)',
            '    at RootLayout (app:///index.ios.bundle:42:5)',
            '    at bootBundle (file:///var/mobile/Containers/Bundle/Application/UUID/BoardBuddy.app/main.jsbundle:7:3)',
        ].join('\n');

        const dispatched = captureException(
            error,
            {
                boundary: 'root',
                ...({ route: '/guest-season/tok-secret?phone=070-0000-0000', email: 'rider@example.com' } as Record<string, string>),
            },
            1_700_000_000_000,
        );
        expect(dispatched).toBe(true);
        expect(fetchMock).toHaveBeenCalledOnce();

        const [endpoint, init] = fetchMock.mock.calls[0];
        expect(endpoint).toBe('https://glitchtip.example.test/api/12/envelope/');
        expect(init.method).toBe('POST');
        expect(init.headers['Content-Type']).toBe('application/x-sentry-envelope');
        expect(init.headers['X-Sentry-Auth']).toBe(
            'Sentry sentry_version=7, sentry_client=boardbuddy-mobile/1.0, sentry_key=publickey',
        );

        const rawEnvelope = init.body as string;
        const forbiddenFragments = [
            '070-0000-0000',
            '이름 테스트',
            'bookingToken',
            'synthetic-value',
            'tok-secret',
            'token=secret',
            'code=abc',
            'rider@example.com',
            '#frag',
        ];
        for (const fragment of forbiddenFragments) {
            expect(rawEnvelope).not.toContain(fragment);
        }

        const lines = rawEnvelope.split('\n');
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
            environment: 'staging',
            release: 'boardbuddy-mobile@1.2.0',
            boundary: 'root',
        });

        const exception = payload.exception.values[0];
        expect(exception.type).toBe('TypeError');
        expect(exception.value).toBe('[redacted]');
        expect(exception.stacktrace.frames).toEqual([
            { function: 'bootBundle', filename: 'main.jsbundle', lineno: 7, colno: 3 },
            { function: 'RootLayout', filename: 'index.ios.bundle', lineno: 42, colno: 5 },
            { function: 'renderScreen', filename: 'index.bundle', lineno: 120, colno: 15 },
        ]);
    });

    it('never parses multiline error messages as stack frames and rejects non-bundle paths', async () => {
        const { buildErrorEnvelope, parseGlitchTipDsn } = await import('./observability');
        const dsn = parseGlitchTipDsn('https://publickey@glitchtip.example.test/12')!;
        const config = {
            dsn,
            environment: 'staging' as const,
            release: 'boardbuddy-mobile@1.2.0',
        };

        // 1. Natural V8 multiline error message containing a stack-like line with arbitrary path
        const injectedError = new Error('fail\n    at bookingToken (/booking/AliceKey/main.js:10:20)');
        const envelope1 = buildErrorEnvelope(injectedError, config, { boundary: 'root' }, 1_700_000_000_000);
        const serialized1 = JSON.stringify(envelope1);
        expect(serialized1).not.toContain('bookingToken');
        expect(serialized1).not.toContain('AliceKey');

        // 2. Multiline error message attempting to spoof even a recognized bundle filename + real trailing bundle frame
        const spoofedBundleError = new Error(
            'fail\n    at bookingToken (/booking/AliceKey/main.js:10:20)\n    at leakBundleFn (index.ios.bundle:11:22)',
        );
        spoofedBundleError.stack = [
            `Error: ${spoofedBundleError.message}`,
            '    at realScreen (file:///private/var/containers/Bundle/Application/1234/main.jsbundle:88:4)',
            '    at untrustedPath (/booking/AliceKey/main.js:99:1)',
        ].join('\n');
        const envelope2 = buildErrorEnvelope(spoofedBundleError, config, { boundary: 'root' }, 1_700_000_000_000);
        const serialized2 = JSON.stringify(envelope2);
        expect(serialized2).not.toContain('bookingToken');
        expect(serialized2).not.toContain('AliceKey');
        expect(serialized2).not.toContain('leakBundleFn');
        expect(serialized2).not.toContain('untrustedPath');
        expect(serialized2).not.toContain('/private/var');

        const payload2 = JSON.parse(envelope2.body.split('\n')[2]);
        expect(payload2.exception.values[0].stacktrace.frames).toEqual([
            { filename: 'main.jsbundle', lineno: 88, colno: 4 },
        ]);

        // 3. Trailing CR (`\r`) inside a multiline Error message creating a `\r\n` boundary in V8 `error.stack`
        const crBoundaryError = new Error('fail\n    at AliceKey (index.ios.bundle:11:22)\r');
        const envelope3 = buildErrorEnvelope(crBoundaryError, config, { boundary: 'root' }, 1_700_000_000_000);
        const serialized3 = JSON.stringify(envelope3);
        expect(serialized3).not.toContain('AliceKey');
        expect(serialized3).not.toContain(':11');

        // Also test explicit V8-style stack where `\r` merges with `\n` before a real bundle frame
        const crWithRealFrame = new Error('fail\n    at AliceKey (index.ios.bundle:11:22)\r');
        crWithRealFrame.stack = `Error: ${crWithRealFrame.message}\n    at realScreen (index.ios.bundle:42:7)`;
        const envelope4 = buildErrorEnvelope(crWithRealFrame, config, { boundary: 'root' }, 1_700_000_000_000);
        const serialized4 = JSON.stringify(envelope4);
        expect(serialized4).not.toContain('AliceKey');
        const payload4 = JSON.parse(envelope4.body.split('\n')[2]);
        expect(payload4.exception.values[0].stacktrace.frames).toEqual([
            { filename: 'index.ios.bundle', lineno: 42, colno: 7 },
        ]);
    });

    it('preserves Android Hermes bytecode frames with recognized bundle basenames while dropping untrusted paths', async () => {
        const { buildErrorEnvelope, parseGlitchTipDsn } = await import('./observability');
        const dsn = parseGlitchTipDsn('https://publickey@glitchtip.example.test/12')!;
        const config = {
            dsn,
            environment: 'production' as const,
            release: 'boardbuddy-mobile@1.2.0',
        };

        const hermesError = new TypeError('hermes failure');
        hermesError.stack = [
            'TypeError: hermes failure',
            '    at realScreen (address at index.android.bundle:1:1234)',
            '    at address at /data/app/AliceKey/index.android.bundle:1:5678',
            '    at untrustedFn (address at /booking/AliceKey/main.js:1:999)',
        ].join('\n');

        const envelope = buildErrorEnvelope(hermesError, config, { boundary: 'root' }, 1_700_000_000_000);
        const serialized = JSON.stringify(envelope);
        expect(serialized).not.toContain('AliceKey');
        expect(serialized).not.toContain('untrustedFn');

        const payload = JSON.parse(envelope.body.split('\n')[2]);
        expect(payload.exception.values[0].stacktrace.frames).toEqual([
            { function: '<anonymous>', filename: 'index.android.bundle', lineno: 1, colno: 5678 },
            { function: 'realScreen', filename: 'index.android.bundle', lineno: 1, colno: 1234 },
        ]);
    });

    it('normalizes unsafe error names and supports only explicit UPPER_SNAKE_CASE static codes', async () => {
        process.env.EXPO_PUBLIC_GLITCHTIP_DSN = 'https://publickey@glitchtip.example.test/1';
        process.env.EXPO_PUBLIC_OBSERVABILITY_ENVIRONMENT = 'staging';
        const { initializeObservability, captureException } = await import('./observability');

        expect(initializeObservability()).toBe(true);

        const dirtyNameError = new Error('raw 070-0000-0000 이름 테스트');
        dirtyNameError.name = 'Error: 070-0000-0000';
        expect(captureException(dirtyNameError, { boundary: 'root', code: 'BOOKING_RENDER_FAILED' }, 1_700_000_000_000)).toBe(true);

        const payload1 = JSON.parse((fetchMock.mock.calls[0][1].body as string).split('\n')[2]);
        expect(payload1.exception.values[0].type).toBe('Error');
        expect(payload1.exception.values[0].value).toBe('BOOKING_RENDER_FAILED');

        expect(captureException('raw string with 070-0000-0000', { code: 'not valid code 070' }, 1_700_000_001_000)).toBe(true);
        const rawEnvelope2 = fetchMock.mock.calls[1][1].body as string;
        expect(rawEnvelope2).not.toContain('070-0000-0000');
        expect(rawEnvelope2).not.toContain('not valid code');
        const payload2 = JSON.parse(rawEnvelope2.split('\n')[2]);
        expect(payload2.exception.values[0].value).toBe('[redacted]');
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

        const makeErrorAtLine = (line: number): Error => {
            const err = new Error('runtime message ignored');
            err.stack = `Error: ignored\n    at screen (index.ios.bundle:${line}:1)`;
            return err;
        };

        const t0 = 1_700_000_000_000;
        expect(captureException(makeErrorAtLine(10), { boundary: 'root' }, t0)).toBe(true);
        expect(captureException(makeErrorAtLine(10), { boundary: 'root' }, t0 + 1_000)).toBe(false);
        expect(captureException(makeErrorAtLine(10), { boundary: 'root' }, t0 + 31_000)).toBe(true);
        expect(fetchMock).toHaveBeenCalledTimes(2);

        // Distinct errors still respect the 20 events / 60s cap (2 already sent inside the 60s window).
        for (let i = 0; i < 18; i += 1) {
            expect(captureException(makeErrorAtLine(100 + i), { boundary: 'root' }, t0 + 32_000 + i)).toBe(true);
        }
        expect(captureException(makeErrorAtLine(999), { boundary: 'root' }, t0 + 33_000)).toBe(false);
        expect(fetchMock).toHaveBeenCalledTimes(20);
    });

    it('never throws when fetch rejects, fetch throws synchronously, or envelope construction fails', async () => {
        process.env.EXPO_PUBLIC_GLITCHTIP_DSN = 'https://publickey@glitchtip.example.test/1';
        process.env.EXPO_PUBLIC_OBSERVABILITY_ENVIRONMENT = 'staging';
        const { initializeObservability, captureException } = await import('./observability');

        expect(initializeObservability()).toBe(true);

        fetchMock.mockRejectedValueOnce(new Error('offline'));
        expect(captureException(new Error('err-1'), { code: 'ERR_ONE' }, 1_700_000_000_000)).toBe(true);

        fetchMock.mockImplementationOnce(() => {
            throw new Error('sync fetch error');
        });
        expect(captureException(new Error('err-2'), { code: 'ERR_TWO' }, 1_700_000_000_100)).toBe(false);

        cryptoState.shouldThrow = true;
        expect(() => captureException(new Error('err-3'), { code: 'ERR_THREE' }, 1_700_000_000_200)).not.toThrow();
        expect(captureException(new Error('err-3'), { code: 'ERR_THREE' }, 1_700_000_000_200)).toBe(false);
    });

    it('wraps React Native ErrorUtils global handler in try/finally so previous handler always runs even if envelope construction throws', async () => {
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

        const fatalError = new Error('uncaught fatal 070-0000-0000');
        activeHandler?.(fatalError, true);

        expect(previous).toHaveBeenCalledWith(fatalError, true);
        expect(fetchMock).toHaveBeenCalledOnce();
        const rawBody = fetchMock.mock.calls[0][1].body as string;
        expect(rawBody).not.toContain('070-0000-0000');
        const payload = JSON.parse(rawBody.split('\n')[2]);
        expect(payload.tags.boundary).toBe('global_fatal');

        // Simulate envelope construction failure inside global handler; previousHandler must still be invoked.
        previous.mockClear();
        cryptoState.shouldThrow = true;
        const secondFatal = new Error('second fatal');
        expect(() => activeHandler?.(secondFatal, true)).not.toThrow();
        expect(previous).toHaveBeenCalledWith(secondFatal, true);
    });
});

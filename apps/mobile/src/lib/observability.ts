import * as Application from 'expo-application';
import Constants from 'expo-constants';
import * as Crypto from 'expo-crypto';
import { Platform } from 'react-native';

export type ObservabilityEnvironment = 'staging' | 'production';

export interface ParsedGlitchTipDsn {
    dsn: string;
    endpoint: string;
    publicKey: string;
    projectId: string;
}

export interface MobileObservabilityContext {
    boundary?: string;
    /** Explicit static diagnostic code (UPPER_SNAKE_CASE); never pass raw runtime messages. */
    code?: string;
}

interface SentryStackFrame {
    filename: string;
    function?: string;
    lineno?: number;
    colno?: number;
}

interface ErrorUtilsLike {
    getGlobalHandler?: () => ((error: unknown, isFatal?: boolean) => void) | undefined;
    setGlobalHandler?: (handler: (error: unknown, isFatal?: boolean) => void) => void;
}

interface ObservabilityState {
    dsn: ParsedGlitchTipDsn;
    environment: ObservabilityEnvironment;
    release: string;
}

const VALID_ENVIRONMENTS = new Set<ObservabilityEnvironment>(['staging', 'production']);
const REDACTED_ERROR_VALUE = '[redacted]';
const MAX_STACK_FRAMES = 30;
const DEDUPE_WINDOW_MS = 30_000;
const MAX_DEDUPE_ENTRIES = 100;
const RATE_LIMIT_WINDOW_MS = 60_000;
const MAX_EVENTS_PER_WINDOW = 20;

const SAFE_ERROR_TYPE = /^[A-Za-z][A-Za-z0-9_]{0,40}$/;
const SAFE_STATIC_CODE = /^[A-Z][A-Z0-9_]{1,40}$/;
const SAFE_BOUNDARY_TAG = /^[A-Za-z0-9_-]{1,64}$/;
const SAFE_FUNCTION_NAME = /^[A-Za-z_$][A-Za-z0-9_$]{0,63}$/;
const SAFE_PUBLIC_KEY = /^[\x21-\x7E]{1,128}$/;
const DIGIT_RUN = /\d{3,}/;

/**
 * Strictly allowlisted React Native / Metro / Hermes bundle filenames.
 * All directory segments, origins, queries, hashes, and non-bundle paths are discarded
 * so arbitrary paths or tokens can never enter serialized stack frames.
 */
const RECOGNIZED_BUNDLE_FILENAMES = new Set([
    'index.bundle',
    'index.ios.bundle',
    'index.android.bundle',
    'index.native.bundle',
    'main.jsbundle',
    'index.jsbundle',
    'main.bundle',
    'index.hbc',
    'index.ios.bundle.hbc',
    'index.android.bundle.hbc',
    'main.jsbundle.hbc',
]);

let state: ObservabilityState | null = null;
let globalHandlerInstalled = false;
const recentFingerprints = new Map<string, number>();
const sentTimestamps: number[] = [];

/**
 * Parses and validates a GlitchTip / Sentry HTTPS DSN.
 * Rejects non-HTTPS protocols, missing public keys, malformed percent-encoding, and invalid project IDs.
 */
export function parseGlitchTipDsn(raw: string | undefined): ParsedGlitchTipDsn | null {
    const trimmed = raw?.trim();
    if (!trimmed) return null;

    try {
        const url = new URL(trimmed);
        if (url.protocol !== 'https:') return null;
        if (!url.username || !url.host) return null;

        const segments = url.pathname.split('/').filter(Boolean);
        const projectId = segments.pop();
        if (!projectId || !/^\d+$/.test(projectId)) return null;

        const publicKey = decodeURIComponent(url.username);
        if (!SAFE_PUBLIC_KEY.test(publicKey)) return null;

        const pathPrefix = segments.length > 0 ? `/${segments.join('/')}` : '';
        return {
            dsn: `https://${encodeURIComponent(publicKey)}@${url.host}${pathPrefix}/${projectId}`,
            endpoint: `https://${url.host}${pathPrefix}/api/${projectId}/envelope/`,
            publicKey,
            projectId,
        };
    } catch {
        return null;
    }
}

function sanitizeBoundaryTag(value: string | undefined): string | undefined {
    const trimmed = value?.trim();
    if (!trimmed) return undefined;
    return SAFE_BOUNDARY_TAG.test(trimmed) ? trimmed : undefined;
}

function sanitizeStaticCode(value: string | undefined): string | undefined {
    const trimmed = value?.trim();
    if (!trimmed) return undefined;
    return SAFE_STATIC_CODE.test(trimmed) ? trimmed : undefined;
}

function sanitizeErrorType(error: unknown): string {
    if (error instanceof Error) {
        const name = error.name?.trim();
        if (name && SAFE_ERROR_TYPE.test(name)) return name;
    }
    return 'Error';
}

function sanitizeFunctionName(raw: string | undefined): string {
    const trimmed = raw?.trim();
    if (!trimmed) return '<anonymous>';
    if (!SAFE_FUNCTION_NAME.test(trimmed) || DIGIT_RUN.test(trimmed)) return '<anonymous>';
    return trimmed;
}

function sanitizeStackFilename(raw: string): string | null {
    const withoutQueryOrHash = raw.trim().split(/[?#]/, 1)[0];
    if (!withoutQueryOrHash) return null;

    let pathOnly = withoutQueryOrHash;
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(withoutQueryOrHash)) {
        try {
            const parsed = new URL(withoutQueryOrHash);
            pathOnly = parsed.pathname;
        } catch {
            return null;
        }
    }

    const segments = pathOnly.replace(/\\/g, '/').split('/').filter(Boolean);
    if (segments.length === 0) return null;

    const basename = segments[segments.length - 1].toLowerCase();
    return RECOGNIZED_BUNDLE_FILENAMES.has(basename) ? basename : null;
}

function normalizeNewlines(value: string): string {
    return value.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
}

function stripErrorMessagePrefix(error: Error, rawStack: string): string {
    const normalizedStack = normalizeNewlines(rawStack);
    const normalizedMessage =
        typeof error.message === 'string' ? normalizeNewlines(error.message) : '';
    const rawName = typeof error.name === 'string' ? normalizeNewlines(error.name) : '';

    if (normalizedMessage) {
        const prefixes = [
            rawName ? `${rawName}: ${normalizedMessage}` : '',
            `Error: ${normalizedMessage}`,
            normalizedMessage,
        ].filter(Boolean);

        for (const prefix of prefixes) {
            if (normalizedStack === prefix) return '';
            if (normalizedStack.startsWith(`${prefix}\n`)) {
                return normalizedStack.slice(prefix.length + 1);
            }
            if (prefix.endsWith('\n') && normalizedStack.startsWith(prefix)) {
                return normalizedStack.slice(prefix.length);
            }
        }

        const firstColon = normalizedStack.indexOf(': ');
        const firstNewline = normalizedStack.indexOf('\n');
        if (
            firstColon !== -1 &&
            (firstNewline === -1 || firstColon < firstNewline) &&
            normalizedStack.slice(firstColon + 2).startsWith(normalizedMessage)
        ) {
            const afterMessage = firstColon + 2 + normalizedMessage.length;
            if (afterMessage === normalizedStack.length) return '';
            if (normalizedStack[afterMessage] === '\n') {
                return normalizedStack.slice(afterMessage + 1);
            }
            if (normalizedMessage.endsWith('\n')) {
                return normalizedStack.slice(afterMessage);
            }
        }
    }

    const lines = normalizedStack.split('\n');
    if (lines.length > 0 && /^[A-Za-z_$][A-Za-z0-9_$]*Error(?::|$)/.test(lines[0].trim())) {
        return lines.slice(1).join('\n');
    }
    return normalizedStack;
}

function resolveRelease(): string {
    const version =
        Application.nativeApplicationVersion?.trim()
        || Constants.expoConfig?.version?.trim()
        || '0.0.0';
    return `boardbuddy-mobile@${version}`;
}

function parseStackFrames(error: Error): SentryStackFrame[] {
    if (typeof error.stack !== 'string' || !error.stack) return [];
    const stackWithoutMessage = stripErrorMessagePrefix(error, error.stack);
    if (!stackWithoutMessage) return [];

    const stripFrameFunctions =
        typeof error.message === 'string' && /[\r\n]/.test(error.message);
    const lines = stackWithoutMessage.split('\n');
    const frames: SentryStackFrame[] = [];

    for (let index = 0; index < lines.length; index += 1) {
        const line = lines[index].trim();
        if (!line) continue;

        // V8 / Hermes formats:
        // - "at fn (address at file:line:col)"
        // - "at address at file:line:col"
        // - "at fn (file:line:col)"
        // - "at file:line:col"
        const v8OrHermesMatch =
            /^at\s+(?:([A-Za-z0-9_$.<>[\]]+)\s+\((?:address\s+at\s+)?(.+?):(\d+):(\d+)\)|(?:address\s+at\s+)?(.+?):(\d+):(\d+))$/.exec(line);
        if (v8OrHermesMatch) {
            const rawFilename = v8OrHermesMatch[2] ?? v8OrHermesMatch[5];
            const rawLine = v8OrHermesMatch[3] ?? v8OrHermesMatch[6];
            const rawCol = v8OrHermesMatch[4] ?? v8OrHermesMatch[7];
            const filename = sanitizeStackFilename(rawFilename);
            if (!filename) continue;
            frames.push({
                ...(stripFrameFunctions ? {} : { function: sanitizeFunctionName(v8OrHermesMatch[1]) }),
                filename,
                lineno: Number(rawLine),
                colno: Number(rawCol),
            });
            continue;
        }

        // JavaScriptCore / Hermes format: "fn@file:line:col"
        const jscMatch = /^([A-Za-z0-9_$.<>[\]]*)@(.+?):(\d+):(\d+)$/.exec(line);
        if (jscMatch) {
            const filename = sanitizeStackFilename(jscMatch[2]);
            if (!filename) continue;
            frames.push({
                ...(stripFrameFunctions ? {} : { function: sanitizeFunctionName(jscMatch[1]) }),
                filename,
                lineno: Number(jscMatch[3]),
                colno: Number(jscMatch[4]),
            });
        }
    }

    // Sentry expects oldest frame first; cap total frame count.
    return frames.slice(0, MAX_STACK_FRAMES).reverse();
}

function normalizeError(
    error: unknown,
    context?: MobileObservabilityContext,
): { type: string; value: string; frames: SentryStackFrame[] } {
    return {
        type: sanitizeErrorType(error),
        value: sanitizeStaticCode(context?.code) ?? REDACTED_ERROR_VALUE,
        frames: error instanceof Error ? parseStackFrames(error) : [],
    };
}

/**
 * Builds a strict allowlisted zero-PII Sentry Envelope payload compatible with GlitchTip ingestion.
 * Never serializes raw runtime error messages, `user`, `request`, headers, cookies, or bodies.
 */
export function buildErrorEnvelope(
    error: unknown,
    config: ObservabilityState,
    context?: MobileObservabilityContext,
    nowMs = Date.now(),
): { eventId: string; body: string; fingerprint: string } {
    const eventId = Crypto.randomUUID().replace(/-/g, '').toLowerCase();
    const sentAt = new Date(nowMs).toISOString();
    const normalized = normalizeError(error, context);

    const tags: Record<string, string> = {
        platform: Platform.OS,
        environment: config.environment,
        release: config.release,
    };
    const boundary = sanitizeBoundaryTag(context?.boundary);
    if (boundary) tags.boundary = boundary;

    const envelopeHeader = JSON.stringify({
        event_id: eventId,
        sent_at: sentAt,
        dsn: config.dsn.dsn,
    });
    const itemHeader = JSON.stringify({
        type: 'event',
        content_type: 'application/json',
    });
    const eventPayload = JSON.stringify({
        event_id: eventId,
        timestamp: nowMs / 1000,
        platform: 'javascript',
        level: 'error',
        environment: config.environment,
        release: config.release,
        tags,
        exception: {
            values: [
                {
                    type: normalized.type,
                    value: normalized.value,
                    ...(normalized.frames.length > 0
                        ? { stacktrace: { frames: normalized.frames } }
                        : {}),
                },
            ],
        },
    });

    const topFrame = normalized.frames[normalized.frames.length - 1];
    const frameKey = topFrame ? `${topFrame.filename}:${topFrame.lineno ?? 0}:${topFrame.colno ?? 0}` : '';
    const fingerprint = `${normalized.type}|${normalized.value}|${frameKey}|${boundary ?? ''}`;
    return {
        eventId,
        body: `${envelopeHeader}\n${itemHeader}\n${eventPayload}`,
        fingerprint,
    };
}

function shouldSend(fingerprint: string, nowMs: number): boolean {
    for (const [key, seenAt] of recentFingerprints.entries()) {
        if (nowMs - seenAt >= DEDUPE_WINDOW_MS) {
            recentFingerprints.delete(key);
        }
    }
    const previous = recentFingerprints.get(fingerprint);
    if (previous !== undefined && nowMs - previous < DEDUPE_WINDOW_MS) {
        return false;
    }

    while (sentTimestamps.length > 0 && nowMs - sentTimestamps[0] >= RATE_LIMIT_WINDOW_MS) {
        sentTimestamps.shift();
    }
    if (sentTimestamps.length >= MAX_EVENTS_PER_WINDOW) {
        return false;
    }

    if (recentFingerprints.size >= MAX_DEDUPE_ENTRIES) {
        const oldestKey = recentFingerprints.keys().next().value;
        if (oldestKey !== undefined) recentFingerprints.delete(oldestKey);
    }
    recentFingerprints.set(fingerprint, nowMs);
    sentTimestamps.push(nowMs);
    return true;
}

function installGlobalErrorHandler(): void {
    if (globalHandlerInstalled) return;
    const errorUtils = (globalThis as { ErrorUtils?: ErrorUtilsLike }).ErrorUtils;
    if (!errorUtils?.getGlobalHandler || !errorUtils?.setGlobalHandler) return;

    const previousHandler = errorUtils.getGlobalHandler();
    errorUtils.setGlobalHandler((error: unknown, isFatal?: boolean) => {
        try {
            captureException(error, { boundary: isFatal ? 'global_fatal' : 'global' });
        } catch {
            // Never prevent the original React Native error handler from running.
        } finally {
            previousHandler?.(error, isFatal);
        }
    });
    globalHandlerInstalled = true;
}

/**
 * Enables GlitchTip error reporting when both an HTTPS `EXPO_PUBLIC_GLITCHTIP_DSN`
 * and a valid `EXPO_PUBLIC_OBSERVABILITY_ENVIRONMENT` (`staging` or `production`) are set.
 */
export function initializeObservability(): boolean {
    // Static property access is required so Expo's Metro transform inlines EXPO_PUBLIC_* values.
    const rawDsn = process.env.EXPO_PUBLIC_GLITCHTIP_DSN;
    const rawEnvironment = process.env.EXPO_PUBLIC_OBSERVABILITY_ENVIRONMENT?.trim();

    const parsedDsn = parseGlitchTipDsn(rawDsn);
    if (!parsedDsn || !rawEnvironment || !VALID_ENVIRONMENTS.has(rawEnvironment as ObservabilityEnvironment)) {
        state = null;
        return false;
    }

    state = {
        dsn: parsedDsn,
        environment: rawEnvironment as ObservabilityEnvironment,
        release: resolveRelease(),
    };
    installGlobalErrorHandler();
    return true;
}

/**
 * Sends a zero-PII allowlisted exception event to GlitchTip via a non-blocking HTTPS Envelope request.
 * Returns true if the event was dispatched, or false if disabled, deduped, rate-limited, or failed.
 */
export function captureException(
    error: unknown,
    context?: MobileObservabilityContext,
    nowMs = Date.now(),
): boolean {
    if (!state) return false;

    try {
        const { body, fingerprint } = buildErrorEnvelope(error, state, context, nowMs);
        if (!shouldSend(fingerprint, nowMs)) return false;

        const fetchFn = globalThis.fetch;
        if (typeof fetchFn !== 'function') return false;

        const request = fetchFn(state.dsn.endpoint, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/x-sentry-envelope',
                'X-Sentry-Auth': `Sentry sentry_version=7, sentry_client=boardbuddy-mobile/1.0, sentry_key=${state.dsn.publicKey}`,
            },
            body,
        });
        void Promise.resolve(request).catch(() => undefined);
        return true;
    } catch {
        return false;
    }
}

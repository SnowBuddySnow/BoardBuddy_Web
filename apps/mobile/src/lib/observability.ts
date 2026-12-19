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
    route?: string;
    area?: string;
}

interface SentryStackFrame {
    filename: string;
    function: string;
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
const MAX_MESSAGE_LENGTH = 500;
const MAX_TAG_LENGTH = 64;
const MAX_STACK_FRAMES = 30;
const DEDUPE_WINDOW_MS = 30_000;
const MAX_DEDUPE_ENTRIES = 100;
const RATE_LIMIT_WINDOW_MS = 60_000;
const MAX_EVENTS_PER_WINDOW = 20;

const URL_QUERY_OR_FRAGMENT = /([a-zA-Z][a-zA-Z0-9+.-]*:\/\/[^\s?#"'<>)]+)[?#][^\s"'<>)]*/g;
const BEARER_TOKEN = /\bBearer\s+[A-Za-z0-9._~+/=-]+/gi;
const JWT_TOKEN = /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g;
const SENSITIVE_KEY_VALUE =
    /\b(authorization|set-cookie|cookie|access_token|refresh_token|id_token|token|password|passwd|secret|api_key|apikey|code|nonce|phone_number|phone|email)\s*([:=])\s*([^\s,;'"&)}\]]+)/gi;
const EMAIL_ADDRESS = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
const PHONE_NUMBER = /(?:\+82[\s-]?|0)(?:1[016789]|2|[3-6][1-5])[\s-]?\d{3,4}[\s-]?\d{4}\b/g;
const CONTROL_CHARS = /[\u0000-\u001F\u007F]/g;

let state: ObservabilityState | null = null;
let globalHandlerInstalled = false;
const recentFingerprints = new Map<string, number>();
const sentTimestamps: number[] = [];

/**
 * Parses and validates a GlitchTip / Sentry HTTPS DSN.
 * Rejects non-HTTPS protocols, missing public keys, and invalid project IDs.
 */
export function parseGlitchTipDsn(raw: string | undefined): ParsedGlitchTipDsn | null {
    const trimmed = raw?.trim();
    if (!trimmed) return null;

    let url: URL;
    try {
        url = new URL(trimmed);
    } catch {
        return null;
    }

    if (url.protocol !== 'https:') return null;
    if (!url.username || !url.host) return null;

    const segments = url.pathname.split('/').filter(Boolean);
    const projectId = segments.pop();
    if (!projectId || !/^\d+$/.test(projectId)) return null;

    const pathPrefix = segments.length > 0 ? `/${segments.join('/')}` : '';
    const publicKey = decodeURIComponent(url.username);

    return {
        dsn: `https://${encodeURIComponent(publicKey)}@${url.host}${pathPrefix}/${projectId}`,
        endpoint: `https://${url.host}${pathPrefix}/api/${projectId}/envelope/`,
        publicKey,
        projectId,
    };
}

/** Strips tokens, credentials, emails, phone numbers, and URL query/fragment strings. */
export function scrubPii(input: string, maxLength = MAX_MESSAGE_LENGTH): string {
    const scrubbed = input
        .replace(URL_QUERY_OR_FRAGMENT, '$1')
        .replace(BEARER_TOKEN, 'Bearer [REDACTED]')
        .replace(JWT_TOKEN, '[REDACTED_TOKEN]')
        .replace(SENSITIVE_KEY_VALUE, '$1$2[REDACTED]')
        .replace(EMAIL_ADDRESS, '[REDACTED_EMAIL]')
        .replace(PHONE_NUMBER, '[REDACTED_PHONE]')
        .replace(CONTROL_CHARS, ' ')
        .trim();

    return scrubbed.length > maxLength ? scrubbed.slice(0, maxLength) : scrubbed;
}

function sanitizeTag(value: string | undefined): string | undefined {
    if (!value) return undefined;
    const cleaned = scrubPii(value, MAX_TAG_LENGTH);
    return cleaned || undefined;
}

function sanitizeRouteTag(value: string | undefined): string | undefined {
    if (!value) return undefined;
    const pathOnly = value.split(/[?#]/, 1)[0];
    return sanitizeTag(pathOnly);
}

function resolveRelease(): string {
    const version =
        Application.nativeApplicationVersion?.trim()
        || Constants.expoConfig?.version?.trim()
        || '0.0.0';
    return `boardbuddy-mobile@${version}`;
}

function parseStackFrames(stack: string | undefined): SentryStackFrame[] {
    if (!stack) return [];
    const frames: SentryStackFrame[] = [];
    for (const rawLine of stack.split('\n')) {
        const line = rawLine.trim();
        if (!line) continue;

        // V8 / Hermes format: "at fn (file:line:col)" or "at file:line:col"
        const v8Match = /^at\s+(?:(.+?)\s+\()?(.+?):(\d+):(\d+)\)?$/.exec(line);
        if (v8Match) {
            frames.push({
                function: scrubPii(v8Match[1] || '<anonymous>', 120) || '<anonymous>',
                filename: scrubPii(v8Match[2], 200),
                lineno: Number(v8Match[3]),
                colno: Number(v8Match[4]),
            });
            continue;
        }

        // JavaScriptCore / Hermes format: "fn@file:line:col"
        const jscMatch = /^(.*?)@(.+?):(\d+):(\d+)$/.exec(line);
        if (jscMatch) {
            frames.push({
                function: scrubPii(jscMatch[1] || '<anonymous>', 120) || '<anonymous>',
                filename: scrubPii(jscMatch[2], 200),
                lineno: Number(jscMatch[3]),
                colno: Number(jscMatch[4]),
            });
        }
    }

    // Sentry expects oldest frame first; cap total frame count.
    return frames.slice(0, MAX_STACK_FRAMES).reverse();
}

function normalizeError(error: unknown): { type: string; value: string; frames: SentryStackFrame[] } {
    if (error instanceof Error) {
        return {
            type: sanitizeTag(error.name) ?? 'Error',
            value: scrubPii(error.message || 'Unknown error'),
            frames: parseStackFrames(error.stack),
        };
    }
    if (typeof error === 'string') {
        return {
            type: 'Error',
            value: scrubPii(error || 'Unknown error'),
            frames: [],
        };
    }
    return {
        type: 'Error',
        value: 'Non-Error exception captured',
        frames: [],
    };
}

/**
 * Builds a zero-PII Sentry Envelope payload compatible with GlitchTip ingestion.
 * Never includes `user`, `request`, headers, cookies, or request/response bodies.
 */
export function buildErrorEnvelope(
    error: unknown,
    config: ObservabilityState,
    context?: MobileObservabilityContext,
    nowMs = Date.now(),
): { eventId: string; body: string; fingerprint: string } {
    const eventId = Crypto.randomUUID().replace(/-/g, '').toLowerCase();
    const sentAt = new Date(nowMs).toISOString();
    const normalized = normalizeError(error);

    const tags: Record<string, string> = {
        platform: Platform.OS,
    };
    const boundary = sanitizeTag(context?.boundary);
    const route = sanitizeRouteTag(context?.route);
    const area = sanitizeTag(context?.area);
    if (boundary) tags.boundary = boundary;
    if (route) tags.route = route;
    if (area) tags.area = area;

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

    const fingerprint = `${normalized.type}|${normalized.value}|${boundary ?? ''}|${route ?? ''}`;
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
        captureException(error, { boundary: isFatal ? 'global_fatal' : 'global' });
        previousHandler?.(error, isFatal);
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
 * Sends a PII-scrubbed exception event to GlitchTip via a non-blocking HTTPS Envelope request.
 * Returns true if the event was dispatched, or false if disabled, deduped, or rate-limited.
 */
export function captureException(
    error: unknown,
    context?: MobileObservabilityContext,
    nowMs = Date.now(),
): boolean {
    if (!state) return false;
    const { body, fingerprint } = buildErrorEnvelope(error, state, context, nowMs);
    if (!shouldSend(fingerprint, nowMs)) return false;

    const fetchFn = globalThis.fetch;
    if (typeof fetchFn !== 'function') return false;

    try {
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

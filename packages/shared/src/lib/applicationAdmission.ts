import type { AxiosInstance } from 'axios';
import type { ApiResponse } from '../types/api';
import { getApiErrorStatus } from './apiError';

export interface AdmissionView {
    status: 'NONE' | 'WAITING' | 'ADMITTED' | 'LEFT' | 'EXPIRED';
    sequence: number | null;
    /** One-based place among waiting applicants. Null before opening and once admitted. */
    position: number | null;
    expiresAt: number | null;
    pollAfterMs: number;
    /** Sent as the X-Admission-Ticket header with the application while admitted. */
    ticket?: string | null;
    /** When applications open, while waiting before opening (epoch milliseconds). */
    opensAt?: number | null;
}

export interface AdmissionRequest { path: string; payload?: Record<string, unknown>; label?: string }

/** What the applicant sees: the server's view plus whether the application is being sent. */
export type AdmissionDisplay = AdmissionView & { label?: string; submitting?: boolean };

/**
 * Thrown when the applicant stops waiting or the screen goes away. Named like the DOM's
 * AbortError so callers on every platform can test `error.name === 'AbortError'`.
 */
export class AdmissionCancelled extends Error {
    constructor() {
        super('Cancelled');
        this.name = 'AbortError';
    }
}

export const isAdmissionCancelled = (error: unknown) => error instanceof Error && error.name === 'AbortError';

/** A ticket that ended between admission and submission is renewed by rejoining, at most this often. */
const MAX_REJOINS = 2;

// AbortSignal.throwIfAborted and addEventListener's `once` are missing from some React Native
// runtimes, so both are done by hand.
function checkAborted(signal: AbortSignal) {
    if (signal.aborted) throw new AdmissionCancelled();
}

function pause(ms: number, signal: AbortSignal): Promise<void> {
    return new Promise((resolve, reject) => {
        const abort = () => {
            clearTimeout(timer);
            signal.removeEventListener('abort', abort);
            reject(new AdmissionCancelled());
        };
        const timer = setTimeout(() => { signal.removeEventListener('abort', abort); resolve(); }, ms);
        signal.addEventListener('abort', abort);
        if (signal.aborted) abort();
    });
}

export interface AdmissionRun {
    signal: AbortSignal;
    /** Every server answer, then null once the run ends. */
    onView: (view: AdmissionDisplay | null) => void;
    /** True while the application itself is in flight; it can no longer be cancelled then. */
    onSubmitting?: (submitting: boolean) => void;
    /**
     * Whether to tell the server the place is free when the run ends. Return false when the screen
     * is gone: a disconnected applicant keeps the place so a retry can resume it.
     */
    canLeave?: () => boolean;
}

/**
 * Waits in the server's waiting room, then submits once with the admission ticket.
 * The room only queues when it is full, so outside bursts this admits on the first call.
 * Queue identity and order are held by the server, so reconnecting needs no client token.
 */
export async function runAdmission<T>(
    client: AxiosInstance,
    request: AdmissionRequest,
    submit: (ticket: string | null) => Promise<T>,
    { signal, onView, onSubmitting, canLeave = () => true }: AdmissionRun,
): Promise<T> {
    let action = 'JOIN';
    let admitted = false;
    let rejoins = 0;
    try {
        while (true) {
            checkAborted(signal);
            const response = await client.post<ApiResponse<AdmissionView>>(request.path,
                { ...request.payload, action }, { signal, timeout: 15_000 });
            checkAborted(signal);
            const data = response.data.data;
            onView({ ...data, label: request.label });
            if (data.status === 'ADMITTED') {
                admitted = true;
                onSubmitting?.(true);
                onView({ ...data, label: request.label, submitting: true });
                try {
                    return await submit(data.ticket ?? null);
                } catch (error) {
                    // The admission ended before the server saw the application: queue again.
                    if (getApiErrorStatus(error) !== 429 || rejoins >= MAX_REJOINS) throw error;
                    rejoins += 1;
                    onSubmitting?.(false);
                    action = 'JOIN';
                    continue;
                }
            }
            if (data.status !== 'WAITING') throw new Error('대기 시간이 만료되었어요. 다시 신청해 주세요.');
            action = 'STATUS';
            await pause(Math.max(300, Math.min(data.pollAfterMs, 15_000)), signal);
        }
    } catch (error) {
        if (signal.aborted) throw new AdmissionCancelled();
        throw error;
    } finally {
        // Free the place for the next applicant once this one is done, whatever the outcome.
        // A disconnected poll keeps the place instead. LEAVE never cancels an application.
        if (canLeave() && (admitted || signal.aborted)) {
            await client.post(request.path, { ...request.payload, action: 'LEAVE' }, { timeout: 5000 }).catch(() => {});
        }
        onView(null);
    }
}

/** What the applicant is told while the waiting room holds them. */
export function admissionQueueMessage(view: AdmissionDisplay, formatTime: (epochMs: number) => string = kstClockTime): string {
    if (view.submitting) return '차례가 되어 신청을 처리하고 있어요.';
    if (view.opensAt) return `${formatTime(view.opensAt)} 오픈 때 순서를 정해요.`;
    const ahead = Math.max(0, (view.position ?? 1) - 1);
    return ahead ? `앞에 ${ahead}명이 기다리고 있어요.` : '곧 차례예요.';
}

export function admissionQueueHint(view: AdmissionDisplay): string {
    return (view.opensAt
        ? '오픈 전에 들어온 사람끼리는 먼저 온 순서가 아니라 무작위로 순서가 정해져요. 이 화면을 켜 두면 차례가 됐을 때 자동으로 신청해요.'
        : '차례가 되면 자동으로 신청해요. 다른 앱으로 나가거나 화면을 끄면 차례를 놓칠 수 있으니 이 화면을 켜 두세요.')
        + ' 대기 순서는 정원 안에 드는 것을 보장하지 않아요.';
}

/** "오후 6:00" in Korea time. */
export function kstClockTime(epochMs: number): string {
    return new Intl.DateTimeFormat('ko-KR', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Seoul' }).format(epochMs);
}

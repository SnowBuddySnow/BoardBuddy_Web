import { useEffect, useRef, useState } from 'react';
import apiClient from '@boardbuddy/shared/lib/axios';
import type { AxiosInstance } from 'axios';
import { getApiErrorStatus } from '@boardbuddy/shared/lib/apiError';
import type { ApiResponse } from '@boardbuddy/shared/types/api';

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
interface Request { path: string; payload?: Record<string, unknown>; label?: string }

/** A ticket that ended between admission and submission is renewed by rejoining, at most this often. */
const MAX_REJOINS = 2;

function pause(ms: number, signal: AbortSignal): Promise<void> {
    return new Promise((resolve, reject) => {
        const abort = () => { window.clearTimeout(timer); reject(new DOMException('Cancelled', 'AbortError')); };
        const timer = window.setTimeout(() => { signal.removeEventListener('abort', abort); resolve(); }, ms);
        signal.addEventListener('abort', abort, { once: true });
        if (signal.aborted) abort();
    });
}

/**
 * Waits in the server's waiting room, then submits once with the admission ticket.
 * The room only queues when it is full, so outside bursts this admits on the first call.
 * Queue identity and order are held by the server, so reconnecting needs no browser token.
 */
export function useApplicationAdmission(client: AxiosInstance = apiClient) {
    const [view, setView] = useState<(AdmissionView & { label?: string; submitting?: boolean }) | null>(null);
    const active = useRef<{ controller: AbortController; request: Request; submitting: boolean } | null>(null);
    const mounted = useRef(true);
    useEffect(() => {
        mounted.current = true;
        return () => { mounted.current = false; active.current?.controller.abort(); };
    }, []);
    const update = (next: typeof view) => { if (mounted.current) setView(next); };

    async function run<T>(request: Request, submit: (ticket: string | null) => Promise<T>): Promise<T> {
        if (!mounted.current) throw new DOMException('Cancelled', 'AbortError');
        if (active.current) throw new Error('신청을 이미 처리하고 있어요.');
        const controller = new AbortController();
        const context = { controller, request, submitting: false };
        active.current = context;
        let action = 'JOIN';
        let admitted = false;
        let rejoins = 0;
        try {
            while (true) {
                controller.signal.throwIfAborted();
                const response = await client.post<ApiResponse<AdmissionView>>(request.path,
                    { ...request.payload, action }, { signal: controller.signal, timeout: 15_000 });
                controller.signal.throwIfAborted();
                const data = response.data.data;
                update({ ...data, label: request.label });
                if (data.status === 'ADMITTED') {
                    admitted = true;
                    context.submitting = true;
                    update({ ...data, label: request.label, submitting: true });
                    try {
                        return await submit(data.ticket ?? null);
                    } catch (error) {
                        // The admission ended before the server saw the application: queue again.
                        if (getApiErrorStatus(error) !== 429 || rejoins >= MAX_REJOINS) throw error;
                        rejoins += 1;
                        context.submitting = false;
                        action = 'JOIN';
                        continue;
                    }
                }
                if (data.status !== 'WAITING') throw new Error('대기 시간이 만료되었어요. 다시 신청해 주세요.');
                action = 'STATUS';
                await pause(Math.max(300, Math.min(data.pollAfterMs, 15_000)), controller.signal);
            }
        } catch (error) {
            if (controller.signal.aborted) throw new DOMException('Cancelled', 'AbortError');
            throw error;
        } finally {
            // Free the place for the next applicant once this one is done, whatever the outcome.
            // A disconnected poll keeps the place instead. LEAVE never cancels an application.
            if (mounted.current && (admitted || controller.signal.aborted)) {
                await client.post(request.path, { ...request.payload, action: 'LEAVE' }, { timeout: 5000 }).catch(() => {});
            }
            active.current = null;
            update(null);
        }
    }

    function cancel() {
        if (!active.current || active.current.submitting) return;
        active.current.controller.abort();
    }
    return { view, run, cancel };
}

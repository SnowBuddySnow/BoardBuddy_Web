import { useEffect, useRef, useState } from 'react';
import apiClient from '../lib/axios';
import type { ApiResponse } from '../types/api';

export interface AdmissionView {
    status: 'NONE' | 'WAITING' | 'ADMITTED' | 'COMPLETED' | 'LEFT' | 'EXPIRED';
    sequence: number | null;
    position: number | null;
    expiresAt: number | null;
    pollAfterMs: number;
}
interface Request { path: string; payload?: Record<string, unknown>; label?: string }

function pause(ms: number, signal: AbortSignal): Promise<void> {
    return new Promise((resolve, reject) => {
        const abort = () => { window.clearTimeout(timer); reject(new DOMException('Cancelled', 'AbortError')); };
        const timer = window.setTimeout(() => { signal.removeEventListener('abort', abort); resolve(); }, ms);
        signal.addEventListener('abort', abort, { once: true });
        if (signal.aborted) abort();
    });
}

/** Queue identity and order are held by the server, so reconnecting needs no browser token. */
export function useApplicationAdmission() {
    const [view, setView] = useState<(AdmissionView & { label?: string; submitting?: boolean }) | null>(null);
    const active = useRef<{ controller: AbortController; request: Request; submitting: boolean } | null>(null);
    const mounted = useRef(true);
    useEffect(() => {
        mounted.current = true;
        return () => { mounted.current = false; active.current?.controller.abort(); };
    }, []);
    const update = (next: typeof view) => { if (mounted.current) setView(next); };

    async function run<T>(request: Request, submit: () => Promise<T>): Promise<T> {
        if (!mounted.current) throw new DOMException('Cancelled', 'AbortError');
        if (active.current) throw new Error('신청을 이미 처리하고 있어요.');
        const controller = new AbortController();
        const context = { controller, request, submitting: false };
        active.current = context;
        let action = 'JOIN';
        let completed = false;
        try {
            while (true) {
                controller.signal.throwIfAborted();
                const response = await apiClient.post<ApiResponse<AdmissionView>>(request.path,
                    { ...request.payload, action }, { signal: controller.signal, timeout: 15_000 });
                controller.signal.throwIfAborted();
                const data = response.data.data;
                update({ ...data, label: request.label });
                if (data.status === 'ADMITTED') {
                    context.submitting = true;
                    update({ ...data, label: request.label, submitting: true });
                    const result = await submit();
                    completed = true;
                    return result;
                }
                if (data.status !== 'WAITING') throw new Error('대기 시간이 만료되었어요. 다시 신청해 주세요.');
                action = 'STATUS';
                await pause(Math.max(300, Math.min(data.pollAfterMs, 10_000)), controller.signal);
            }
        } catch (error) {
            if (controller.signal.aborted) throw new DOMException('Cancelled', 'AbortError');
            throw error;
        } finally {
            // Preserve position after a disconnected poll; explicit cancellation and failed
            // mutations release the turn. LEAVE never cancels a completed application.
            if (mounted.current && !completed && (context.submitting || controller.signal.aborted)) {
                await apiClient.post(request.path, { ...request.payload, action: 'LEAVE' }, { timeout: 5000 }).catch(() => {});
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

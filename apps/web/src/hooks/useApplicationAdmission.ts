import { useEffect, useRef, useState } from 'react';
import apiClient from '@boardbuddy/shared/lib/axios';
import type { AxiosInstance } from 'axios';
import { AdmissionCancelled, runAdmission, type AdmissionDisplay, type AdmissionRequest } from '@boardbuddy/shared/lib/applicationAdmission';

export type { AdmissionView } from '@boardbuddy/shared/lib/applicationAdmission';

/**
 * Waits in the server's waiting room, then submits once with the admission ticket
 * (`runAdmission` in @boardbuddy/shared). This hook holds one run at a time for the screen and
 * stops it when the screen unmounts.
 */
export function useApplicationAdmission(client: AxiosInstance = apiClient) {
    const [view, setView] = useState<AdmissionDisplay | null>(null);
    const active = useRef<{ controller: AbortController; submitting: boolean } | null>(null);
    const mounted = useRef(true);
    useEffect(() => {
        mounted.current = true;
        return () => { mounted.current = false; active.current?.controller.abort(); };
    }, []);
    const update = (next: AdmissionDisplay | null) => { if (mounted.current) setView(next); };

    async function run<T>(request: AdmissionRequest, submit: (ticket: string | null) => Promise<T>): Promise<T> {
        if (!mounted.current) throw new AdmissionCancelled();
        if (active.current) throw new Error('신청을 이미 처리하고 있어요.');
        const context = { controller: new AbortController(), submitting: false };
        active.current = context;
        try {
            return await runAdmission(client, request, submit, {
                signal: context.controller.signal,
                onView: update,
                onSubmitting: submitting => { context.submitting = submitting; },
                canLeave: () => mounted.current,
            });
        } finally {
            active.current = null;
        }
    }

    function cancel() {
        if (!active.current || active.current.submitting) return;
        active.current.controller.abort();
    }
    return { view, run, cancel };
}

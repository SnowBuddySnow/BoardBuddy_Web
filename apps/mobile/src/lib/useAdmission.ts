import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useEffect, useRef, useState } from 'react';
import apiClient from '@boardbuddy/shared/lib/axios';
import { AdmissionCancelled, runAdmission, type AdmissionDisplay, type AdmissionRequest } from '@boardbuddy/shared/lib/applicationAdmission';

const KEEP_AWAKE_TAG = 'boardbuddy-admission';

/**
 * The server's waiting room for one screen (`runAdmission` in @boardbuddy/shared). The screen
 * stays awake while the member waits, because a sleeping phone stops polling and can miss its
 * turn. Leaving the screen stops polling but keeps the place on the server for a retry.
 */
export function useAdmission() {
    const [view, setView] = useState<AdmissionDisplay | null>(null);
    const active = useRef<{ controller: AbortController; submitting: boolean } | null>(null);
    const mounted = useRef(true);

    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
            active.current?.controller.abort();
        };
    }, []);

    const waiting = view !== null;
    useEffect(() => {
        if (!waiting) return undefined;
        void activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => {});
        return () => { void deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => {}); };
    }, [waiting]);

    async function run<T>(request: AdmissionRequest, submit: (ticket: string | null) => Promise<T>): Promise<T> {
        if (!mounted.current) throw new AdmissionCancelled();
        if (active.current) throw new Error('신청을 이미 처리하고 있어요.');
        const context = { controller: new AbortController(), submitting: false };
        active.current = context;
        try {
            return await runAdmission(apiClient, request, submit, {
                signal: context.controller.signal,
                onView: next => { if (mounted.current) setView(next); },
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

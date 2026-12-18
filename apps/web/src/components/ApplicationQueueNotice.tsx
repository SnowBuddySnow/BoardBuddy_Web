import { admissionQueueHint, admissionQueueMessage, type AdmissionDisplay } from '@boardbuddy/shared/lib/applicationAdmission';

export default function ApplicationQueueNotice({ view, onCancel }: {
    view: AdmissionDisplay | null;
    onCancel: () => void;
}) {
    if (!view) return null;
    return <section className="fixed bottom-5 left-1/2 z-[70] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 rounded-2xl border border-blue-200 bg-blue-50 p-4 text-brand-navy shadow-xl" aria-label="신청 대기실">
        <p role="status" aria-live="polite" className="font-bold">
            {view.label && <span>{view.label} · </span>}
            {admissionQueueMessage(view)}
        </p>
        <p className="mt-1 text-xs leading-5">{admissionQueueHint(view)}</p>
        {!view.submitting && <button type="button" onClick={onCancel} className="mt-2 min-h-11 rounded-xl border border-blue-200 bg-white px-4 text-sm font-bold">대기 그만하기</button>}
    </section>;
}

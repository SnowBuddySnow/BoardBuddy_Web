import type { AdmissionView } from '../hooks/useApplicationAdmission';

export default function ApplicationQueueNotice({ view, onCancel }: {
    view: (AdmissionView & { label?: string; submitting?: boolean }) | null;
    onCancel: () => void;
}) {
    if (!view) return null;
    return <section className="fixed bottom-5 left-1/2 z-[70] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 rounded-2xl border border-blue-200 bg-blue-50 p-4 text-brand-navy shadow-xl" aria-label="신청 대기열">
        <p role="status" aria-live="polite" className="font-bold">
            {view.label && <span>{view.label} · </span>}
            {view.submitting ? '차례가 되어 신청을 처리하고 있어요.' : `앞에 ${Math.max(0, (view.position ?? 1) - 1)}명이 기다리고 있어요.`}
        </p>
        <p className="mt-1 text-xs leading-5">차례가 되면 자동으로 신청해요. 다른 앱으로 나가거나 화면을 끄면 차례를 놓칠 수 있으니 이 화면을 켜 두세요. 대기 순서는 정원 내 확정을 보장하지 않아요. 이미 처리된 신청은 유지돼요.</p>
        {!view.submitting && <button type="button" onClick={onCancel} className="mt-2 min-h-11 rounded-xl border border-blue-200 bg-white px-4 text-sm font-bold">대기 그만하기</button>}
    </section>;
}

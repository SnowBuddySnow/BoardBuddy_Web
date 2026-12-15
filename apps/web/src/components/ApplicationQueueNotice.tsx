import type { AdmissionView } from '../hooks/useApplicationAdmission';

function openingTime(opensAt: number): string {
    return new Intl.DateTimeFormat('ko-KR', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Seoul' }).format(opensAt);
}

/** What the applicant sees while the waiting room holds them. */
function queueMessage(view: AdmissionView & { submitting?: boolean }): string {
    if (view.submitting) return '차례가 되어 신청을 처리하고 있어요.';
    if (view.opensAt) return `${openingTime(view.opensAt)} 오픈 때 순서를 정해요.`;
    const ahead = Math.max(0, (view.position ?? 1) - 1);
    return ahead ? `앞에 ${ahead}명이 기다리고 있어요.` : '곧 차례예요.';
}

export default function ApplicationQueueNotice({ view, onCancel }: {
    view: (AdmissionView & { label?: string; submitting?: boolean }) | null;
    onCancel: () => void;
}) {
    if (!view) return null;
    return <section className="fixed bottom-5 left-1/2 z-[70] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 rounded-2xl border border-blue-200 bg-blue-50 p-4 text-brand-navy shadow-xl" aria-label="신청 대기실">
        <p role="status" aria-live="polite" className="font-bold">
            {view.label && <span>{view.label} · </span>}
            {queueMessage(view)}
        </p>
        <p className="mt-1 text-xs leading-5">
            {view.opensAt
                ? '오픈 전에 들어온 사람끼리는 먼저 온 순서가 아니라 무작위로 순서가 정해져요. 이 화면을 켜 두면 차례가 됐을 때 자동으로 신청해요.'
                : '차례가 되면 자동으로 신청해요. 다른 앱으로 나가거나 화면을 끄면 차례를 놓칠 수 있으니 이 화면을 켜 두세요.'}
            {' '}대기 순서는 정원 안에 드는 것을 보장하지 않아요.
        </p>
        {!view.submitting && <button type="button" onClick={onCancel} className="mt-2 min-h-11 rounded-xl border border-blue-200 bg-white px-4 text-sm font-bold">대기 그만하기</button>}
    </section>;
}

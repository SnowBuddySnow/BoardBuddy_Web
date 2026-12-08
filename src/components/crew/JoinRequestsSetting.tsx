import { useState } from 'react';
import { getApplicants, updateJoinRequests, type JoinRequestsResult } from '../../services/crew';
import { listCrewInvitations } from '../../services/onboarding';
import ConfirmDialog from '../ConfirmDialog';

interface JoinRequestsSettingProps {
    crewId: number;
    closed: boolean;
    onChanged: (closed: boolean) => void;
}

interface ClosingCheck {
    activeLinks: number | null;
    pendingApplicants: number | null;
}

const describeResult = (result: JoinRequestsResult) => [
    '가입 신청을 막았어요.',
    result.revokedInviteLinks > 0 && `초대 링크 ${result.revokedInviteLinks}개를 파기했어요.`,
    result.approvedApplications > 0 && `대기 중이던 ${result.approvedApplications}명을 승인했어요.`,
    result.rejectedApplications > 0 && `대기 중이던 ${result.rejectedApplications}명의 신청을 거절했어요.`,
].filter(Boolean).join(' ');

/**
 * 가입 신청 받기: applies at once instead of waiting for the settings save button, because closing
 * settles waiting applicants and can revoke invitation links. Closing asks in the same in-app dialog
 * as 예약 닫기, so the question opens in view instead of below the switch.
 */
export function JoinRequestsSetting({ crewId, closed, onChanged }: JoinRequestsSettingProps) {
    const [check, setCheck] = useState<ClosingCheck | null>(null);
    const [preparing, setPreparing] = useState(false);
    const [revokeLinks, setRevokeLinks] = useState(false);
    const [approvePending, setApprovePending] = useState<boolean | null>(null);
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');

    const startClosing = async () => {
        setPreparing(true);
        setError('');
        setMessage('');
        const [links, applicants] = await Promise.allSettled([listCrewInvitations(crewId), getApplicants(crewId)]);
        const now = Date.now();
        setCheck({
            activeLinks: links.status === 'fulfilled'
                ? links.value.filter((link) => !link.revokedAt && Date.parse(link.expiresAt) > now && link.useCount < link.maxUses).length
                : null,
            pendingApplicants: applicants.status === 'fulfilled'
                ? applicants.value.filter((applicant) => applicant.status === 'PENDING').length
                : null,
        });
        setRevokeLinks(false);
        setApprovePending(null);
        setPreparing(false);
    };

    const apply = async (nextClosed: boolean) => {
        setSaving(true);
        setError('');
        try {
            const result = await updateJoinRequests(crewId, nextClosed
                ? { closed: true, revokeInviteLinks: revokeLinks, approvePendingApplications: approvePending === true }
                : { closed: false });
            setCheck(null);
            setMessage(nextClosed ? describeResult(result) : '다시 가입 신청을 받아요.');
            onChanged(result.closed);
        } catch (failure) {
            console.error('Failed to update join requests', failure);
            setError('가입 신청 설정을 바꾸지 못했어요. 잠시 후 다시 시도해 주세요.');
        } finally {
            setSaving(false);
        }
    };

    const hasPending = check !== null && check.pendingApplicants !== 0;
    const canConfirm = check !== null && (!hasPending || approvePending !== null);

    return (
        <section aria-labelledby="crew-join-requests-title" className="reservation-panel space-y-3">
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                    <h2 id="crew-join-requests-title" className="text-sm font-bold text-zinc-900">가입 신청 받기</h2>
                    <p className="mt-1 text-xs leading-5 text-zinc-500">
                        {closed
                            ? '지금은 크루 검색으로 가입 신청을 받지 않아요. 초대 링크로는 계속 가입할 수 있어요.'
                            : '크루 검색으로 찾은 사람이 가입 신청할 수 있어요.'}
                    </p>
                </div>
                <button
                    type="button"
                    role="switch"
                    aria-checked={!closed}
                    aria-labelledby="crew-join-requests-title"
                    disabled={saving || preparing || check !== null}
                    onClick={() => void (closed ? apply(false) : startClosing())}
                    className={`relative mt-0.5 h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-50 ${closed ? 'bg-zinc-300' : 'bg-[#162660]'}`}
                >
                    <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${closed ? 'left-1' : 'left-6'}`} />
                </button>
            </div>

            {preparing && <p role="status" className="text-xs text-zinc-500">대기 중인 신청과 초대 링크를 확인하는 중이에요.</p>}

            <ConfirmDialog centered
                open={check !== null}
                title="가입 신청을 막을까요?"
                confirmLabel="가입 신청 막기"
                busy={saving}
                confirmDisabled={!canConfirm}
                onConfirm={() => void apply(true)}
                onCancel={() => setCheck(null)}
            >
                {check && (
                <div role="group" aria-label="가입 신청 막기 확인" className="space-y-3 text-sm text-zinc-700">
                    <p className="font-bold text-zinc-900">승인 방식이 '무조건 승인'이면 함께 꺼져요.</p>

                    {check.activeLinks !== 0 && (
                        <label className="flex items-start gap-2">
                            <input
                                type="checkbox"
                                checked={revokeLinks}
                                onChange={(event) => setRevokeLinks(event.target.checked)}
                                className="mt-0.5 h-4 w-4 rounded border-zinc-300"
                            />
                            <span>
                                {check.activeLinks === null
                                    ? '이미 공유한 초대 링크도 모두 파기할게요.'
                                    : `사용 중인 초대 링크 ${check.activeLinks}개도 파기할게요.`}
                                <span className="block text-xs text-zinc-500">파기하지 않으면 그 링크로는 계속 가입할 수 있어요.</span>
                            </span>
                        </label>
                    )}

                    {hasPending && (
                        <fieldset className="space-y-1.5">
                            <legend className="font-bold">
                                {check.pendingApplicants === null
                                    ? '승인을 기다리는 신청이 있다면 어떻게 할까요?'
                                    : `승인을 기다리는 신청이 ${check.pendingApplicants}건 있어요.`}
                            </legend>
                            <label className="flex items-center gap-2">
                                <input type="radio" name="pending-applicants" checked={approvePending === true} onChange={() => setApprovePending(true)} />
                                모두 승인
                            </label>
                            <label className="flex items-center gap-2">
                                <input type="radio" name="pending-applicants" checked={approvePending === false} onChange={() => setApprovePending(false)} />
                                모두 거절
                            </label>
                            <p className="text-xs text-zinc-500">승인할 수 없는 신청(다른 크루에 이미 가입한 경우 등)은 거절돼요.</p>
                        </fieldset>
                    )}
                    {/* A failure keeps the dialog open, so say so where the manager is looking. */}
                    {error && <p role="alert" className="text-xs leading-5 text-red-700">{error}</p>}
                </div>
                )}
            </ConfirmDialog>

            {message && <p role="status" className="text-xs leading-5 text-emerald-700">{message}</p>}
            {error && check === null && <p role="alert" className="text-xs leading-5 text-red-700">{error}</p>}
        </section>
    );
}

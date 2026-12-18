import MemoHistory from '../MemoHistory';
import { ParticipantGenderMark } from './participantGender';
import { RoleCrown } from './RoleCrown';
import type { CrewLeadRole } from '@boardbuddy/shared/lib/rosterOrder';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { CONCURRENT_EDIT_MESSAGE, getApiErrorMessage, getApiErrorStatus, userFacingMessage } from '@boardbuddy/shared/lib/apiError';
import { attachLightDismissFallback, closeDialog, openModalDialog } from '../../lib/dialog';
import { formatPhoneNumber } from '../../lib/phoneSharing';
import { settlementLabel } from '@boardbuddy/shared/lib/settlement';
import { updateReservationManagement } from '../../services/crew';
import { upsertStayCharge, type StayChargeStatus } from '@boardbuddy/shared/services/seasonHouseMatrix';

/** A settlement the stay actually carries. Prepaid-pass stays have none. */
export interface StaySettlement {
  amountKrw?: number | null;
  paymentStatus: StayChargeStatus;
  depositorName?: string | null;
  note?: string | null;
  updatedAt?: string | null;
}

export interface StaySheetSaved {
  managerMemo?: string | null;
  settlementStatus?: StayChargeStatus | null;
  settlementUpdatedAt?: string | null;
  settlementAmountKrw?: number | null;
  settlementDepositorName?: string | null;
  settlementNote?: string | null;
}

export interface StayDetailSheetProps {
  crewId: number;
  reservationId: number;
  name: string;
  participantGender?: 'MALE' | 'FEMALE' | null;
  showGender?: boolean;
  memberRole?: CrewLeadRole | null;
  /** yyyy-MM-dd */
  date: string;
  status: string;
  waitlistPosition?: number | null;
  stayCompleted?: boolean;
  guest?: boolean;
  managerMemo?: string | null;
  /** Present only when the member agreed to share it for this stay or always. */
  phoneNumber?: string | null;
  settlement: StaySettlement | null;
  /** Fee to suggest when a manager adds an amount to a stay that has none. */
  suggestedFeeKrw?: number;
  /** Payment, memo and cancellation are only for the managers of the booking's own crew. */
  canManage: boolean;
  /** `cancel` before the cancellation deadline, `override` (with a reason) after it. */
  cancelMode?: 'cancel' | 'override' | null;
  /** Shown under the status: deadline notice, guest approval, waitlist approval. */
  children?: ReactNode;
  onSaved?: (saved: StaySheetSaved) => void;
  onCancel?: (reason?: string) => Promise<void>;
  onClose: () => void;
}

function statusText({ status, waitlistPosition, stayCompleted }: Pick<StayDetailSheetProps, 'status' | 'waitlistPosition' | 'stayCompleted'>) {
  if (status === 'WAITING') return `대기 ${waitlistPosition ?? '-'}번`;
  if (status === 'PENDING_APPROVAL') return '승인 대기';
  if (status === 'CONFIRMED') return stayCompleted ? '이용 완료' : '예약 확정';
  if (status === 'CANCELED') return '취소됨';
  if (status === 'REJECTED') return '반려됨';
  return status;
}

/** One role word per person: 크루장, 운영진, 크루원 or 게스트. */
function roleWord(guest: boolean | undefined, role: CrewLeadRole | null | undefined) {
  if (guest) return '게스트';
  if (role === 'CREW_CAPTAIN') return '크루장';
  if (role === 'CREW_MANAGER') return '운영진';
  return '크루원';
}

/**
 * The one reservation detail sheet. The crew calendar and the usage matrix both open it, so a
 * stay reads and behaves the same wherever a manager finds it: status, payment, memo, cancellation.
 * Completion is automatic once the night has passed, so there is nothing to mark here.
 */
export default function StayDetailSheet(props: StayDetailSheetProps) {
  const { crewId, reservationId, name, date, guest, settlement, canManage, cancelMode, onClose } = props;
  const dialog = useRef<HTMLDialogElement>(null);
  const snapshot = useRef({ status: settlement?.paymentStatus ?? null, updatedAt: settlement?.updatedAt ?? null });
  const [payOpen, setPayOpen] = useState(settlement != null);
  const [amount, setAmount] = useState(String(settlement?.amountKrw ?? props.suggestedFeeKrw ?? ''));
  const [payment, setPayment] = useState<StayChargeStatus>(settlement?.paymentStatus ?? 'UNPAID');
  const [depositor, setDepositor] = useState(settlement?.depositorName ?? '');
  const [payNote, setPayNote] = useState(settlement?.note ?? '');
  const [memo, setMemo] = useState(props.managerMemo ?? '');
  const [savedMemo, setSavedMemo] = useState(props.managerMemo ?? '');
  const [reason, setReason] = useState('');
  // An exception cancel cannot be undone, so it stays folded away until a manager asks for it.
  const [overrideOpen, setOverrideOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const lock = useRef(false);

  useEffect(() => {
    const node = dialog.current;
    openModalDialog(node);
    // Do not close on cleanup: closing fires onClose, and React's development double effect would
    // dismiss the sheet as soon as it opens. Unmounting removes the dialog from the page anyway.
    return attachLightDismissFallback(node);
  }, []);

  const paymentChanged = payOpen && (
    settlement == null
      ? Number(amount) > 0
      : payment !== settlement.paymentStatus || Number(amount) !== (settlement.amountKrw ?? 0)
        || depositor.trim() !== (settlement.depositorName ?? '') || payNote.trim() !== (settlement.note ?? ''));
  const memoChanged = memo.trim() !== savedMemo.trim();

  const run = async (work: () => Promise<void>) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setMessage('');
    try {
      await work();
    } catch (error) {
      setMessage(getApiErrorMessage(error)
        || (getApiErrorStatus(error) === 409 ? CONCURRENT_EDIT_MESSAGE : undefined)
        || userFacingMessage(error instanceof Error ? error.message : undefined) || '처리하지 못했습니다. 입력은 유지됩니다.');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };

  const save = () => run(async () => {
    const saved: StaySheetSaved = {};
    if (paymentChanged) {
      const charge = await upsertStayCharge(crewId, {
        chargeKind: 'STAY_USAGE_FEE',
        reservationId,
        amountKrw: Math.max(0, Number(amount) || 0),
        paymentStatus: payment,
        depositorName: depositor.trim() || null,
        note: payNote.trim() || null,
        checkExpectedPaymentStatus: true,
        expectedPaymentStatus: snapshot.current.status,
        expectedUpdatedAt: snapshot.current.updatedAt,
      });
      snapshot.current = { status: charge.paymentStatus, updatedAt: charge.updatedAt ?? null };
      Object.assign(saved, {
        settlementStatus: charge.amountKrw > 0 ? charge.paymentStatus : null,
        settlementUpdatedAt: charge.updatedAt ?? null,
        settlementAmountKrw: charge.amountKrw,
        settlementDepositorName: charge.depositorName ?? null,
        settlementNote: charge.note ?? null,
      });
    }
    if (memoChanged) {
      const updated = await updateReservationManagement(crewId, reservationId, null, memo.trim() || null, savedMemo);
      saved.managerMemo = updated.managerMemo ?? null;
      setSavedMemo(updated.managerMemo ?? '');
      setMemo(updated.managerMemo ?? '');
    }
    props.onSaved?.(saved);
    setMessage('관리 정보를 저장했습니다.');
  });

  const cancel = () => run(async () => {
    if (!props.onCancel) return;
    if (cancelMode === 'override') {
      if (!reason.trim() || !window.confirm(`${name}님의 ${date.replace(/-/g, '.')} 예약을 예외 취소할까요? 되돌릴 수 없어요.`)) return;
      await props.onCancel(reason.trim());
      return;
    }
    if (!window.confirm(`${name}님의 예약을 취소할까요?`)) return;
    await props.onCancel(undefined);
  });

  const field = 'mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900';
  return (
    <dialog
      ref={dialog}
      {...({ closedby: 'any' } as Record<string, string>)}
      aria-labelledby="stay-detail-title"
      onClose={onClose}
      onCancel={event => { if (busy) event.preventDefault(); }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[min(480px,calc(100vw-2rem))] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-900/45"
    >
      <div className="space-y-4 p-5">
        <header className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            {/* The same two lines wherever the sheet opens: who, then date · role · status. */}
            <h2 id="stay-detail-title" className="flex items-center gap-1.5 text-lg font-bold text-[#162660]">
              {!guest && props.memberRole && <span aria-hidden="true" className="inline-flex"><RoleCrown role={props.memberRole} /></span>}
              {name}<ParticipantGenderMark gender={props.participantGender} visible={props.showGender ?? true} />
            </h2>
            <p className="mt-0.5 text-sm text-slate-600">
              {date.replace(/-/g, '.')} · {roleWord(guest, props.memberRole)} · <strong className="font-semibold">{statusText(props)}</strong>
            </p>
          </div>
          <button type="button" onClick={() => closeDialog(dialog.current)} disabled={busy} className="min-h-9 min-w-9 rounded-lg text-slate-500" aria-label="닫기">✕</button>
        </header>

        {props.phoneNumber && (
          <p className="text-sm">
            <span className="text-slate-500">연락처 </span>
            <a href={`tel:${props.phoneNumber}`} className="font-semibold text-[#162660] underline underline-offset-2">{formatPhoneNumber(props.phoneNumber)}</a>
          </p>
        )}

        {props.children}

        {canManage && props.status !== 'CANCELED' && props.status !== 'REJECTED' && (
          <section aria-labelledby="stay-payment-title" className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <h3 id="stay-payment-title" className="text-sm font-bold">입금</h3>
            {!payOpen ? (
              <div className="flex items-center justify-between gap-2 text-sm text-slate-600">
                <span>받을 이용금이 없는 숙박이에요.</span>
                <button type="button" onClick={() => setPayOpen(true)} disabled={busy} className="shrink-0 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold">이용금 입력</button>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-2.5">
                  <label className="block text-xs font-semibold text-slate-600">금액 (원)
                    <input type="number" min={0} inputMode="numeric" value={amount} disabled={busy} onChange={e => { setAmount(e.target.value); setMessage(''); }} className={field} />
                  </label>
                  <label className="block text-xs font-semibold text-slate-600">입금 상태
                    <select aria-label="입금 상태" value={payment} disabled={busy} onChange={e => { setPayment(e.target.value as StayChargeStatus); setMessage(''); }} className={field}>
                      {(Object.keys(settlementLabel) as StayChargeStatus[]).map(status => <option key={status} value={status}>{settlementLabel[status]}</option>)}
                    </select>
                  </label>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <label className="block text-xs font-semibold text-slate-600">입금자명
                    <input type="text" value={depositor} disabled={busy} onChange={e => { setDepositor(e.target.value); setMessage(''); }} className={field} />
                  </label>
                  <label className="block text-xs font-semibold text-slate-600">입금 메모
                    <input type="text" value={payNote} disabled={busy} onChange={e => { setPayNote(e.target.value); setMessage(''); }} className={field} />
                  </label>
                </div>
              </>
            )}
          </section>
        )}

        {canManage && (
          <section className="space-y-2">
            <label className="block text-sm font-bold">관리자 메모 (선택)
              <textarea aria-label="예약 관리자 메모" rows={2} maxLength={500} value={memo} disabled={busy} onChange={e => { setMemo(e.target.value); setMessage(''); }} className={`${field} resize-none`} />
            </label>
            {savedMemo && <MemoHistory key={savedMemo} crewId={crewId} reservationId={reservationId} />}
            {memoChanged && <button type="button" disabled={busy} onClick={() => { setMemo(savedMemo); setMessage(''); }} className="min-h-11 rounded-xl border border-slate-300 px-3 text-sm">메모 수정 취소</button>}
            <button type="button" onClick={() => void save()} disabled={busy || (!paymentChanged && !memoChanged)} className="min-h-11 w-full rounded-xl bg-[#162660] text-sm font-bold text-white disabled:opacity-50">
              {busy ? '저장 중…' : '관리 정보 저장'}
            </button>
          </section>
        )}

        {message && <p role="status" className="text-sm text-slate-600">{message}</p>}

        {canManage && cancelMode && props.onCancel && (() => {
          const override = cancelMode === 'override';
          const actionLabel = override ? '운영진 예외 취소' : '예약 취소';
          const actionButton = (
            <button type="button" onClick={() => void cancel()} disabled={busy || (override && !reason.trim())} className="min-h-10 w-full rounded-xl border border-rose-300 bg-rose-50 text-sm font-semibold text-rose-700 disabled:opacity-50">
              {actionLabel}
            </button>
          );
          // Before the deadline a planned stay keeps its plain cancel button. A cancel that cannot be
          // undone after the deadline, or of a stay already used, stays folded until asked for.
          if (!override && !props.stayCompleted) {
            return <section aria-label="예약 취소" className="border-t border-slate-100 pt-3">{actionButton}</section>;
          }
          return (
            <section aria-label={override ? '예외 취소' : '예약 취소'} className="border-t border-slate-100 pt-3">
              <button type="button" aria-expanded={overrideOpen} aria-controls="stay-override" onClick={() => setOverrideOpen(open => !open)} disabled={busy}
                className="flex min-h-9 w-full items-center justify-between text-sm font-semibold text-slate-600">
                <span>더보기 · {override ? '예외 취소' : '예약 취소'}</span><span aria-hidden="true">{overrideOpen ? '▴' : '▾'}</span>
              </button>
              {overrideOpen && (
                <div id="stay-override" className="mt-2 space-y-2">
                  {override && (
                    <>
                      <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
                        {props.stayCompleted ? '이미 이용한 숙박이에요. ' : ''}마감이 지나 크루원은 직접 취소할 수 없어요. 꼭 필요하면 사유를 남기고 취소하세요. 처리한 운영진과 사유가 기록돼요.
                      </p>
                      <label className="block text-xs font-semibold text-slate-600">예외 취소 사유 (필수)
                        <input type="text" value={reason} disabled={busy} onChange={e => setReason(e.target.value)} placeholder="예: 시설 고장으로 숙박 불가" className={field} />
                      </label>
                    </>
                  )}
                  {actionButton}
                </div>
              )}
            </section>
          );
        })()}
      </div>
    </dialog>
  );
}

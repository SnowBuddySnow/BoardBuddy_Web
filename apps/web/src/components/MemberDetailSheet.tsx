import { useEffect, useRef, useState } from 'react';
import { attachLightDismissFallback, closeDialog, openModalDialog } from '../lib/dialog';
import { crewRoleLabel } from '@boardbuddy/shared/constants/displayLabels';
import { formatPhoneNumber } from '../lib/phoneSharing';
import type { CrewMemberAccess } from '../services/crewPermissions';
import { getMemberUnpaidCount } from '../services/operations';
import { addMemberManagerNote, listMemberManagerNotes, managerCancelOverride, type ManagerNoteCategory, type ManagerNoteView } from '@boardbuddy/shared/services/seasonHouseMatrix';
import { getMemberStayHistory, getSeasonPass, type SeasonPassSummary, type StayHistoryItem } from '@boardbuddy/shared/services/seasonStays';
import { deleteReservation, getReservationDetail } from '../services/crew';
import type { ReservationBookingResponse, ReservationDayResponse } from '@boardbuddy/shared/types/api';
import { getApiErrorMessage } from '@boardbuddy/shared/lib/apiError';
import { effectiveSettlement } from '@boardbuddy/shared/lib/settlement';
import { leadRole } from '@boardbuddy/shared/lib/rosterOrder';
import SeasonPassEditor from './reservation/SeasonPassEditor';
import StayDetailSheet from './reservation/StayDetailSheet';
import ManagerNoteEditor from './ManagerNoteEditor';
import CrewCaptainTransfer from './CrewCaptainTransfer';

interface Props {
  crewId: number;
  member: CrewMemberAccess;
  /** Season-house figures are only for managers who run reservations. */
  showSeason: boolean;
  /** Captain only: 매니저 지정/해제 from the sheet. */
  canChangeRole?: boolean;
  roleBusy?: boolean;
  onTransferCaptain?: () => void;
  onToggleRole?: () => void;
  onClose: () => void;
}

const NOTE_CATEGORIES: [ManagerNoteCategory, string][] = [['GENERAL', '일반'], ['CLEANING', '청소'], ['FACILITY', '시설'], ['PENALTY', '벌점']];

const stayStatus = (item: StayHistoryItem) =>
  item.status === 'CONFIRMED' ? (item.completed ? '이용 완료' : '예약 확정')
    : item.status === 'WAITING' ? '대기' : item.status === 'PENDING_APPROVAL' ? '승인 대기'
    : item.status === 'CANCELED' ? '취소' : item.status === 'REJECTED' ? '반려' : item.status;

/**
 * One member at a glance for managers: pass and remaining nights, this season's stays, unpaid items
 * and private notes. Regular members never reach this sheet. The phone number appears only for
 * members who chose 항상 동의; the server leaves it out otherwise.
 */
export default function MemberDetailSheet({ crewId, member, showSeason, canChangeRole = false, roleBusy = false, onToggleRole, onTransferCaptain, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [pass, setPass] = useState<SeasonPassSummary | null>();
  const [stays, setStays] = useState<StayHistoryItem[]>();
  const [stayTotal, setStayTotal] = useState(0);
  const [unpaid, setUnpaid] = useState<number>();
  const [notes, setNotes] = useState<ManagerNoteView[]>();
  const [failed, setFailed] = useState(false);
  const [reload, setReload] = useState(0);
  // The sheet's own actions (#10): change the pass, leave a note, open one stay.
  const [panel, setPanel] = useState<'pass' | 'note' | null>(null);
  const [noteCategory, setNoteCategory] = useState<ManagerNoteCategory>('GENERAL');
  const [noteText, setNoteText] = useState('');
  const [noteBusy, setNoteBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [stay, setStay] = useState<{ booking: ReservationBookingResponse; day: ReservationDayResponse; date: string }>();
  const [stayError, setStayError] = useState('');
  const name = member.displayName || `회원 #${member.accountId}`;

  const openStay = async (item: StayHistoryItem) => {
    setStayError('');
    try {
      const day = await getReservationDetail(crewId, item.date);
      const booking = day.reservations?.find(reservation => reservation.reservationId === item.reservationId);
      if (booking) setStay({ booking, day, date: item.date });
      else setStayError('이 숙박의 상세를 찾지 못했어요. 이용 현황에서 확인해 주세요.');
    } catch {
      setStayError('숙박 상세를 불러오지 못했어요.');
    }
  };

  const saveNote = async () => {
    if (!member.membershipId || !noteText.trim() || noteBusy) return;
    setNoteBusy(true);
    setNotice('');
    try {
      const created = await addMemberManagerNote(crewId, member.membershipId, { category: noteCategory, penaltyDelta: 0, content: noteText.trim() });
      setNotes(current => [created, ...(current ?? [])]);
      setNoteText('');
      setPanel(null);
      setNotice('메모를 남겼어요.');
    } catch (error) {
      setNotice(getApiErrorMessage(error) || '메모를 남기지 못했어요.');
    } finally {
      setNoteBusy(false);
    }
  };

  useEffect(() => {
    const node = dialog.current;
    openModalDialog(node);
    // Closing on cleanup would fire onClose during React's development double effect.
    return attachLightDismissFallback(node);
  }, []);

  useEffect(() => {
    if (!showSeason) return;
    let alive = true;
    const fail = () => { if (alive) setFailed(true); };
    getSeasonPass(crewId, member.accountId).then(value => { if (alive) setPass(value); }).catch(fail);
    getMemberStayHistory(crewId, member.accountId).then(page => { if (alive) { setStays(page.items); setStayTotal(page.total); } }).catch(fail);
    getMemberUnpaidCount(crewId, member.accountId).then(value => { if (alive) setUnpaid(value); }).catch(fail);
    if (member.membershipId) listMemberManagerNotes(crewId, member.membershipId).then(value => { if (alive) setNotes(value); }).catch(fail);
    return () => { alive = false; };
  }, [crewId, member.accountId, member.membershipId, showSeason, reload]);

  const penalty = notes?.reduce((sum, note) => sum + note.penaltyDelta, 0) ?? 0;
  const passText = pass === undefined ? '불러오는 중…' : !pass?.registered ? '없음'
    : pass.totalNights == null ? `${pass.name ?? '이용권'} · 무제한`
    : `${pass.name ?? '이용권'} · 잔여 ${pass.remainingNights ?? 0}/${pass.totalNights}박`;

  return (
    <>
    <dialog ref={dialog} {...({ closedby: 'any' } as Record<string, string>)} aria-labelledby="member-detail-title" onClose={onClose}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[min(480px,calc(100vw-2rem))] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-900/45">
      <div className="space-y-4 p-5">
        <header className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h2 id="member-detail-title" className="text-lg font-bold text-[#162660]">{name}</h2>
            <p className="mt-0.5 text-sm text-slate-600">
              {crewRoleLabel[member.crewRole]}{member.joinedAt ? ` · ${member.joinedAt.slice(0, 10).replace(/-/g, '.')} 가입` : ''}
            </p>
          </div>
          <button type="button" onClick={() => closeDialog(dialog.current)} className="min-h-9 min-w-9 rounded-lg text-slate-500" aria-label="닫기">✕</button>
        </header>

        <dl className="grid grid-cols-[auto_1fr] gap-x-4 text-sm">
          <dt className="text-slate-500">연락처</dt>
          <dd>
            {member.phoneNumber
              ? <a href={`tel:${member.phoneNumber}`} className="font-semibold text-[#162660] underline underline-offset-2">{formatPhoneNumber(member.phoneNumber)}</a>
              : <span className="text-slate-500">제공에 동의하지 않았어요</span>}
          </dd>
        </dl>

        {showSeason && (
          <>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
              <dt className="text-slate-500">이용권</dt><dd>{passText}</dd>
              <dt className="text-slate-500">미입금</dt>
              <dd className={unpaid ? 'font-bold text-rose-700' : ''}>{unpaid === undefined ? '불러오는 중…' : `${unpaid}건`}</dd>
              <dt className="text-slate-500">운영 메모</dt>
              <dd>{notes === undefined ? '불러오는 중…' : `${notes.length}건${penalty ? ` · 벌점 ${penalty}` : ''}`}</dd>
            </dl>

            <section aria-labelledby="member-stays-title">
              <h3 id="member-stays-title" className="text-sm font-bold">숙박 기록 {stays ? `(${stayTotal}건)` : ''}</h3>
              {stays === undefined ? <p className="mt-1 text-sm text-slate-500">불러오는 중…</p>
                : stays.length === 0 ? <p className="mt-1 text-sm text-slate-500">숙박 기록이 없어요.</p>
                : <ul className="mt-2 divide-y divide-slate-100 rounded-xl border border-slate-200 text-sm">
                    {stays.map(item => <li key={item.reservationId}>
                      <button type="button" onClick={() => void openStay(item)} aria-label={`${item.date.replace(/-/g, '.')} ${stayStatus(item)} 숙박 상세`}
                        className="flex min-h-10 w-full items-center justify-between gap-2 px-3 py-2 text-left hover:bg-slate-50">
                        <span>{item.date.replace(/-/g, '.')}</span><span className="ml-auto text-slate-600">{stayStatus(item)}</span><span aria-hidden="true" className="text-slate-400">›</span>
                      </button>
                    </li>)}
                  </ul>}
              {stayError && <p role="alert" className="mt-1 text-sm text-rose-700">{stayError}</p>}
              {stays && stayTotal > stays.length && <p className="mt-1 text-xs text-slate-500">최근 {stays.length}건만 보여요. 전체는 이용 현황에서 확인하세요.</p>}
            </section>

            {notes && notes.length > 0 && (
              <section aria-labelledby="member-notes-title">
                <h3 id="member-notes-title" className="text-sm font-bold">운영 메모</h3>
                <ul className="mt-2 space-y-1.5 text-sm">
                  {notes.slice(0, 5).map(note => <li key={note.id} className="rounded-lg bg-slate-50 px-3 py-2"><span className="text-xs text-slate-500">{(note.occurredOn ?? note.createdAt ?? '').slice(0, 10).replace(/-/g, '.')} · {note.authorName}</span><ManagerNoteEditor crewId={crewId} membershipId={member.membershipId!} note={note} onSaved={saved => setNotes(current => current?.map(item => item.id === saved.id ? saved : item))} /></li>)}
                </ul>
              </section>
            )}
            {failed && <p role="status" className="text-sm text-slate-500">일부 정보를 불러오지 못했어요.</p>}
          </>
        )}

        {(showSeason || (canChangeRole && member.crewRole !== 'CREW_CAPTAIN')) && (
          <section aria-label="이 멤버에게 할 일" className="space-y-3 border-t border-slate-100 pt-4">
            <div className="flex flex-wrap gap-2">
              {showSeason && <button type="button" aria-expanded={panel === 'pass'} onClick={() => setPanel(current => current === 'pass' ? null : 'pass')}
                className="min-h-10 rounded-xl border border-slate-300 px-3 text-sm font-bold text-[#162660]">이용권 바꾸기</button>}
              {showSeason && member.membershipId && <button type="button" aria-expanded={panel === 'note'} onClick={() => setPanel(current => current === 'note' ? null : 'note')}
                className="min-h-10 rounded-xl border border-slate-300 px-3 text-sm font-bold text-[#162660]">메모 남기기</button>}
              {canChangeRole && member.crewRole !== 'CREW_CAPTAIN' && onToggleRole && <button type="button" disabled={roleBusy} onClick={onToggleRole}
                className="min-h-10 rounded-xl border border-slate-300 px-3 text-sm font-bold text-[#162660] disabled:opacity-50">
                {member.crewRole === 'CREW_MANAGER' ? '매니저 해제' : '매니저 지정'}
              </button>}
            </div>
            {onTransferCaptain && <CrewCaptainTransfer crewId={crewId} accountId={member.accountId} name={name} onTransferred={onTransferCaptain} />}
            {panel === 'pass' && <SeasonPassEditor crewId={crewId} memberId={member.accountId} onSaved={() => { setNotice('이용권을 바꿨어요.'); setReload(value => value + 1); }} />}
            {panel === 'note' && (
              <div className="space-y-2 rounded-xl bg-slate-50 p-3">
                <label className="block text-xs font-bold text-slate-600">분류
                  <select value={noteCategory} onChange={event => setNoteCategory(event.target.value as ManagerNoteCategory)} className="mt-1 block min-h-10 w-full rounded-lg border border-slate-200 bg-white px-2 text-sm">
                    {NOTE_CATEGORIES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </label>
                <label className="block text-xs font-bold text-slate-600">메모 (운영진만 봐요)
                  <textarea value={noteText} onChange={event => setNoteText(event.target.value)} maxLength={500} rows={3} disabled={noteBusy}
                    className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm" />
                </label>
                <button type="button" disabled={noteBusy || !noteText.trim()} onClick={() => void saveNote()}
                  className="min-h-10 w-full rounded-xl bg-[#162660] text-sm font-bold text-white disabled:opacity-50">{noteBusy ? '남기는 중…' : '메모 남기기'}</button>
              </div>
            )}
            {notice && <p role="status" className="text-sm text-slate-600">{notice}</p>}
          </section>
        )}
      </div>
    </dialog>
      {/* A sibling, not a child: the stay sheet's close must not reach this dialog's onClose. */}
      {stay && (() => {
        const status = effectiveSettlement(stay.booking);
        return <StayDetailSheet key={stay.booking.reservationId} crewId={crewId} reservationId={stay.booking.reservationId}
          participantGender={stay.booking.participantGender} memberRole={leadRole(stay.booking)} name={stay.booking.participantName || name}
          date={stay.date} status={stay.booking.status} waitlistPosition={stay.booking.waitlistPosition}
          stayCompleted={stay.booking.stayCompleted} managerMemo={stay.booking.managerMemo} phoneNumber={stay.booking.participantPhoneNumber}
          settlement={status ? { paymentStatus: status, amountKrw: stay.booking.settlementAmountKrw, depositorName: stay.booking.settlementDepositorName, note: stay.booking.settlementNote, updatedAt: stay.booking.settlementUpdatedAt } : null}
          canManage={stay.day.canManageReservations === true}
          cancelMode={stay.day.cancellable === false ? 'override' : 'cancel'}
          onCancel={async reason => {
            if (reason !== undefined || stay.day.cancellable === false) await managerCancelOverride(crewId, stay.booking.reservationId, reason);
            else await deleteReservation(crewId, stay.booking.reservationId);
            setStay(undefined);
            setReload(value => value + 1);
          }}
          onClose={() => { setStay(undefined); setReload(value => value + 1); }} />;
      })()}
    </>
  );
}

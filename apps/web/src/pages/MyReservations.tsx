import { getApiErrorMessage, userFacingMessage } from '@boardbuddy/shared/lib/apiError';
import { useReservationAdmission } from '../hooks/useReservationAdmission';
import ApplicationQueueNotice from '../components/ApplicationQueueNotice';
import { RefreshCw, RotateCw } from 'lucide-react';
import { parseStayDate, validStayKey, stayKey } from '@boardbuddy/shared/lib/stayDate';
import StayPolicyConsent from '../components/reservation/StayPolicyConsent';
import SeasonPassCard from '../components/reservation/SeasonPassCard';
import { useEffect, useRef, useState } from 'react';
import ReservationWindowNotice, {type ReservationAvailability} from '../components/ReservationWindowNotice';
import BuddyNote from '../components/BuddyNote';
import ConfirmDialog from '../components/ConfirmDialog';
import WaitlistProgress from '../components/reservation/WaitlistProgress';
import { useFeedback } from '../components/feedback/feedbackContext';
import { Calendar } from '../components/Calendar';
import { ReservationLayout } from '../components/reservation/ReservationLayout';
import '../components/reservation/crew-calendar.css';
import { getReservationSeason } from '@boardbuddy/shared/lib/reservationSeason';
import { localDateKey, reservationOn, reservationState } from '@boardbuddy/shared/lib/personalCalendar';
import { getUserInfo } from '../services/user';
import { getReservationDetail, getCrewInfo, getMyCrewCalendar, cancelReservation, applyForTeaching, withdrawFromTeaching } from '../services/crew';
import type { MyReservation } from '@boardbuddy/shared/types/api';
import AddToCalendar from '../components/AddToCalendar';
import { stayEntry } from '../lib/calendarReminder';

export default function MyReservations({ onBack, onCrewClick, initialDate, onDateChange, canBook = true }: { onBack: () => void; onCrewClick?: (date?: string) => void; initialDate?: string | null; onDateChange?: (date: string) => void; canBook?: boolean }) {
    const admission = useReservationAdmission();
    const [month, setMonth] = useState(() => validStayKey(initialDate) ? parseStayDate(initialDate) : getReservationSeason().initialDate);
    const [selected, setSelected] = useState(localDateKey(month));
    useEffect(() => { if (validStayKey(initialDate)) { setMonth(parseStayDate(initialDate)); setSelected(initialDate); } }, [initialDate]);
    const [crewId, setCrewId] = useState<number>();
    const [teachingEnabled, setTeachingEnabled] = useState(false);
    const [items, setItems] = useState<MyReservation[]>([]);
    const [policyDate, setPolicyDate] = useState('');
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [confirmCancel, setConfirmCancel] = useState(false);
    const { showResult, toast } = useFeedback();
    const lock = useRef(false);
    const revision = useRef(0);
    const loadedMonth = useRef('');
    const [error, setError] = useState('');
    const [refresh, setRefresh] = useState(0);
    const [availability,setAvailability]=useState<ReservationAvailability>();
    useEffect(()=>{ if(!crewId)return; let cancelled=false; setAvailability(undefined); void getReservationDetail(crewId,selected).then(data=>{if(!cancelled)setAvailability(data);}).catch(()=>{if(!cancelled)setAvailability({bookable:false});}); return()=>{cancelled=true;}; },[crewId,selected,refresh]);
    useEffect(() => {
        let cancelled = false;
        void getUserInfo().then(async user => {
            if (!user.crew) throw Error('membership');
            const crew = await getCrewInfo(user.crew.crewId);
            if (!cancelled) { setCrewId(user.crew.crewId); setTeachingEnabled(crew.teachingEnabled === true); }
        }).catch(() => { if (!cancelled) { setError('소속 크루 정보를 불러오지 못했습니다.'); setLoading(false); } });
        return () => { cancelled = true; };
    }, []);
    useEffect(() => {
        if (!crewId) return;
        const request = ++revision.current;
        setLoading(true); setError('');
        const key = localDateKey(month).slice(0,7);
        if (loadedMonth.current !== key) { setItems([]); loadedMonth.current = key; }
        void getMyCrewCalendar(crewId, localDateKey(month)).then(data => {
            if (request === revision.current) { setItems(data.my_reservations); }
        }).catch(() => { if (request === revision.current) setError('예약 현황을 불러오지 못했습니다. 다시 시도해 주세요.'); })
            .finally(() => { if (request === revision.current) setLoading(false); });
        return () => { if (revision.current === request) revision.current = request + 1; };
    }, [crewId, month, refresh]);
    const newBookingAllowed = canBook && (Number(selected.slice(5, 7)) >= 10 || Number(selected.slice(5, 7)) <= 3);
    const reservation = reservationOn(items, selected);
    const state = reservationState(reservation?.status);
    const mutate = async (action: 'reserve' | 'cancel' | 'teaching') => {
        if (!crewId || lock.current || loading || error) return;
        lock.current = true; setBusy(true); setError('');
        try {
            if (action === 'reserve') {
                if (!newBookingAllowed || availability?.bookable !== true || policyDate !== selected) return;
                const booking = await admission.reserveDate(crewId, selected);
                const label = selected.slice(5).replace('-', '/');
                showResult(booking.status === 'PENDING_APPROVAL'
                    ? { tone: 'waiting', title: `${label} 추가 신청을 접수했어요`, body: '운영진이 승인하면 확정되고 알림으로 알려드려요.' }
                    : booking.status === 'WAITING'
                    ? { tone: 'waiting', title: `${label} 대기 ${booking.waitlistPosition ?? '-'}번으로 신청했어요`, body: '자리가 나면 자동으로 확정되고 알림으로 알려드려요.' }
                    : { tone: 'success', title: `${label} 예약이 확정됐어요`, body: '즐거운 시즌방 되세요!' });
            } else if (reservation && action === 'cancel') {
                const result = await cancelReservation(crewId, reservation.reservation_id);
                if (!result.success) throw Error(result.message || '취소하지 못했습니다.');
                toast({ message: `${selected.slice(5).replace('-', '/')} ${state === 'pending_approval' ? '추가 신청을 취소했어요.' : state === 'waiting' ? '예약(대기)을 취소했어요.' : '예약을 취소했어요.'}` });
            } else if (reservation && (reservation.teaching || (teachingEnabled && state === 'confirmed'))) {
                await (reservation.teaching ? withdrawFromTeaching : applyForTeaching)(crewId, reservation.reservation_id);
            }
            setPolicyDate(''); setRefresh(value => value + 1);
        } catch (cause) { if (cause instanceof Error && cause.name === 'AbortError') return; setError(getApiErrorMessage(cause) || userFacingMessage(cause instanceof Error ? cause.message : undefined) || '처리하지 못했습니다. 다시 확인해 주세요.'); }
        finally { lock.current = false; setBusy(false); }
    };
    const move = (offset: number) => { const next = new Date(month.getFullYear(), month.getMonth()+offset, 1); setMonth(next); setSelected(localDateKey(next)); onDateChange?.(localDateKey(next)); };
    return <ReservationLayout className="crew-calendar-screen" title="나의 달력" onBack={onBack} action={onCrewClick && <button onClick={() => onCrewClick?.(selected)}>크루 달력 →</button>}>
        <ApplicationQueueNotice view={admission.view} onCancel={admission.cancel} />
        <div data-page-main className="reservation-content" aria-busy={loading || busy}>
            {crewId && <SeasonPassCard crewId={crewId} refreshKey={refresh} />}
            {error && <div role="alert" className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-red-200 bg-red-50 px-3 py-2"><p className="min-w-0 flex-1 text-sm font-semibold text-red-800">{error}</p><button type="button" onClick={() => setRefresh(value => value+1)} className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-red-300 bg-white px-3 text-sm font-bold text-red-800 hover:bg-red-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"><RotateCw aria-hidden="true" className="h-4 w-4" />다시 불러오기</button></div>}
            <div className="reservation-workspace"><Calendar variant="crew-classic" month={`${month.getMonth()+1}월`} year={month.getFullYear()}
                startDayOfWeek={new Date(month.getFullYear(),month.getMonth(),1).getDay()} totalDays={new Date(month.getFullYear(),month.getMonth()+1,0).getDate()}
                selectedDays={[Number(selected.slice(8,10))]} onDayClick={day => { const date = stayKey(new Date(month.getFullYear(), month.getMonth(), day)); setSelected(date); onDateChange?.(date); }}
                onPrevMonth={() => move(-1)}
                onNextMonth={() => move(1)}
                headerRight={<button type="button" onClick={() => setRefresh(value => value + 1)} disabled={loading} aria-label="새로고침" title="새로고침"
                    className="flex h-8 w-8 items-center justify-center rounded-full text-zinc-600 transition-colors hover:bg-white hover:text-zinc-800 disabled:opacity-60">
                    <RefreshCw aria-hidden="true" className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
                </button>}
                dayDescription={day => { const dayState = reservationState(reservationOn(items, localDateKey(new Date(month.getFullYear(),month.getMonth(),day)))?.status); return dayState === 'confirmed' ? '예약 확정' : dayState === 'pending_approval' ? '승인 대기' : dayState ? '예약 대기' : '예약 없음'; }}
                footer={<div className="crew-calendar-legend"><span><i aria-hidden="true" className="h-2 w-2 rounded-full bg-[#162660]" />확정</span><span><i aria-hidden="true" className="h-2 w-2 rounded-full bg-slate-500" />대기</span></div>}
                renderDay={day => {
                    const date=localDateKey(new Date(month.getFullYear(),month.getMonth(),day)); const status=reservationState(reservationOn(items,date)?.status);
                    return <div className={`reservation-date-cell ${date===selected ? 'is-selected' : ''}`}><span className={status ? `${status==='confirmed' ? 'reservation-confirmed' : 'reservation-pending'} flex h-7 w-7 items-center justify-center rounded-full` : ''}>{day}</span></div>;
                }} />
                <aside className="reservation-detail-column"><section className="reservation-panel mt-3 lg:mt-0">
                    <h2 className="font-bold text-[#162660]">{selected.replace(/-/g,'.')}</h2>
                    {!loading && !reservation && !error && <BuddyNote>버디와 다음 시즌방 일정을 준비해 보세요.</BuddyNote>}
                    <p role="status" className="my-3 text-sm text-slate-600">{error ? '예약 현황을 확인할 수 없습니다.' : loading ? '현황을 확인하고 있어요.' : state==='confirmed' ? '예약이 확정되었습니다.' : state==='pending_approval' ? '운영진 승인을 기다리고 있어요. 승인되면 확정돼요.' : state==='waiting' ? `예약 대기 ${reservation?.waiting_order ?? '-'}번입니다.` : '예약 내역이 없습니다.'}</p>
                    {state === 'confirmed' && <AddToCalendar className="mb-3" entry={stayEntry({ stayDate: selected })} filename={`boardbuddy-stay-${selected}.ics`} />}
                    {state === 'waiting' && <div className="mb-3"><WaitlistProgress position={reservation?.waiting_order} /></div>}
                    {(reservation?.teaching || (state==='confirmed' && teachingEnabled)) && <label className="mb-3 flex min-h-12 items-center justify-between rounded-xl bg-brand-cream px-3 text-sm font-bold text-zinc-800">강습 신청<input type="checkbox" role="switch" aria-label="강습 신청" checked={reservation?.teaching === true} disabled={busy || loading} onChange={() => void mutate('teaching')} /></label>}
                    {!newBookingAllowed && !reservation && <p className="my-3 text-sm text-slate-600">현재 신규 예약을 받지 않습니다. 이전 이용 기록은 계속 확인할 수 있어요.</p>}
                    {newBookingAllowed && <ReservationWindowNotice key={selected} value={reservation ? {bookable:true} : availability} stayDate={selected} onOpened={() => setRefresh(value => value + 1)} />}
                    {newBookingAllowed && !reservation && <StayPolicyConsent dates={[selected]} checked={policyDate === selected} onChange={checked => setPolicyDate(checked ? selected : '')} disabled={busy} />}
                    <button disabled={busy || loading || !!error || (!reservation && (!newBookingAllowed || availability?.bookable !== true || policyDate !== selected))} onClick={() => reservation ? setConfirmCancel(true) : void mutate('reserve')} className="reservation-primary w-full px-4 py-3">{busy ? '처리 중…' : reservation ? state==='pending_approval' ? '신청 취소' : state==='waiting' ? '대기 취소' : '예약 취소' : availability?.bookingMode === 'LATE_REVIEW' ? '추가 신청하기' : '예약하기'}</button>
                </section></aside>
            </div>
        </div>
        <ConfirmDialog
            open={confirmCancel}
            title={state === 'pending_approval' ? '추가 신청을 취소할까요?' : state === 'waiting' ? '예약 대기를 취소할까요?' : '예약을 취소할까요?'}
            confirmLabel="취소하기"
            busy={busy}
            onConfirm={() => { void mutate('cancel').finally(() => setConfirmCancel(false)); }}
            onCancel={() => setConfirmCancel(false)}
        >
            <strong className="text-zinc-900">{selected.replace(/-/g, '.')}</strong> {state === 'pending_approval' ? '취소하면 운영진 검토 목록에서 사라져요.' : state === 'waiting' ? '대기를 취소하면 순번이 사라져요.' : '예약을 취소하면 되돌릴 수 없어요.'}
        </ConfirmDialog>
    </ReservationLayout>;
}

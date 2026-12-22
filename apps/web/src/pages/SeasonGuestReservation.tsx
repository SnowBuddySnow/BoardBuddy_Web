import { useEffect, useRef, useState } from 'react';
import { Calendar } from '../components/Calendar';
import { ReservationLayout, ReservationSummary } from '../components/reservation/ReservationLayout';
import StayPolicyConsent from '../components/reservation/StayPolicyConsent';
import ApplicationQueueNotice from '../components/ApplicationQueueNotice';
import { useApplicationAdmission } from '../hooks/useApplicationAdmission';
import { getApiErrorMessage, getApiErrorStatus, userFacingMessage } from '@boardbuddy/shared/lib/apiError';
import { isAdmissionCancelled } from '@boardbuddy/shared/lib/applicationAdmission';
import ReservationWindowNotice from '../components/ReservationWindowNotice';
import { kstToDate } from '../lib/calendarReminder';
import { PRE_OPEN_WAIT_MS } from '@boardbuddy/shared/lib/eventDateTime';
import { stayKey } from '@boardbuddy/shared/lib/stayDate';
import { getReservationSeason } from '@boardbuddy/shared/lib/reservationSeason';
import {
    guestClient, previewGuestInvitation, startSeasonGuestPhone, confirmSeasonGuestPhone,
    getSeasonGuestAvailability, getSeasonGuestReservations, reserveSeasonGuest,
    type GuestPreview, type GuestVerification, type GuestReceipt,
} from '@boardbuddy/shared/services/seasonGuest';
import type { ReservationDayAvailability } from '@boardbuddy/shared/types/api';
import '../components/reservation/crew-calendar.css';

const labels: Record<string, string> = { CONFIRMED: '예약 확정', WAITING: '대기 접수', PENDING_APPROVAL: '운영진 승인 대기', CANCELLED: '취소됨', CANCELED: '취소됨', REJECTED: '승인 거절' };

export default function SeasonGuestReservation({ token, onBack }: { token: string | null; onBack: () => void }) {
    const [preview, setPreview] = useState<GuestPreview | null>(null);
    const [name, setName] = useState('');
    const [phone, setPhone] = useState('');
    const [code, setCode] = useState('');
    const [privacy, setPrivacy] = useState(false);
    const [provision, setProvision] = useState(false);
    const [challenge, setChallenge] = useState<{ challengeId: string; phone: string; retryAt: number } | null>(null);
    const [verified, setVerified] = useState<GuestVerification | null>(null);
    const [resendIn, setResendIn] = useState(0);
    const [expired, setExpired] = useState(false);
    const [busy, setBusy] = useState(false);
    const lock = useRef(false);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const [month, setMonth] = useState(() => getReservationSeason().initialDate);
    const monthStart = stayKey(new Date(month.getFullYear(), month.getMonth(), 1));
    const monthEnd = stayKey(new Date(month.getFullYear(), month.getMonth() + 1, 0));
    const [availabilityRevision, setAvailabilityRevision] = useState(0);
    const [availability, setAvailability] = useState<{ month: string; days: ReservationDayAvailability[] } | null>(null);
    const [selected, setSelected] = useState<string[]>([]);
    const [consentKey, setConsentKey] = useState('');
    const selectionKey = selected.slice().sort().join(',');
    const [receipts, setReceipts] = useState<GuestReceipt[]>([]);
    const admission = useApplicationAdmission(guestClient);

    useEffect(() => {
        if (!token) return;
        let active = true;
        previewGuestInvitation(token).then(value => { if (active) setPreview(value); })
            .catch(err => { if (active) setError(getApiErrorMessage(err) || '초대 링크를 확인하지 못했어요.'); });
        return () => { active = false; };
    }, [token]);

    useEffect(() => {
        if (!verified || expired) return;
        let active = true;
        getSeasonGuestAvailability(verified.bookingToken, monthStart, monthEnd)
            .then(days => { if (active) setAvailability({ month: monthStart, days }); })
            .catch(err => { if (active) { setError(getApiErrorMessage(err) || '예약 가능 날짜를 확인하지 못했어요.'); if ([403, 404].includes(getApiErrorStatus(err) ?? 0)) setExpired(true); } });
        return () => { active = false; };
    }, [availabilityRevision, expired, monthEnd, monthStart, verified]);

    useEffect(() => {
        if (!challenge) { setResendIn(0); return; }
        const update = () => setResendIn(Math.max(0, Math.ceil((challenge.retryAt - Date.now()) / 1000)));
        update(); const timer = window.setInterval(update, 1000);
        return () => window.clearInterval(timer);
    }, [challenge]);

    const perform = async (work: () => Promise<void>) => {
        if (lock.current) return;
        lock.current = true; setBusy(true); setError(''); setNotice('');
        try { await work(); }
        catch (err) {
            // Leaving the waiting room rejects with AdmissionCancelled, an Error rather than a DOMException.
            if (isAdmissionCancelled(err)) return;
            setError(getApiErrorMessage(err) || userFacingMessage(err instanceof Error ? err.message : undefined) || '요청을 처리하지 못했어요. 다시 시도해 주세요.');
            if (verified && [403, 404].includes(getApiErrorStatus(err) ?? 0)) setExpired(true);
        }
        finally { lock.current = false; setBusy(false); }
    };
    const send = () => perform(async () => {
        if (!token) return;
        const result = await startSeasonGuestPhone(token, phone, privacy);
        setChallenge({ challengeId: result.challengeId, phone, retryAt: Date.now() + result.retryAfterSeconds * 1000 });
        setCode(''); setNotice('인증번호를 보냈어요. 문자로 받은 번호를 입력해 주세요.');
    });
    const confirm = () => perform(async () => {
        if (!token || !challenge || challenge.phone !== phone || !privacy || !provision) return;
        const proof = await confirmSeasonGuestPhone(token, challenge.challengeId, code, name.trim(), privacy, provision);
        setVerified(proof); setExpired(false); setSelected([]); setConsentKey('');
        setReceipts(await getSeasonGuestReservations(proof.bookingToken));
    });
    const book = () => perform(async () => {
        if (!verified || !selected.length || consentKey !== selectionKey) return;
        const dates = selected.slice().sort();
        const result = await admission.run({ path: '/public/season-guests/admission', payload: { bookingToken: verified.bookingToken, date: dates[dates.length - 1] } },
            ticket => reserveSeasonGuest(verified.bookingToken, dates, ticket));
        const failed = result.filter(item => !item.success);
        // Keep the server response visible even when a subsequent lookup fails.
        setReceipts(current => [...current.filter(item => !result.some(next => next.success && next.date === item.date)),
            ...result.filter(item => item.success).map(item => ({ date: item.date, reservationCode: item.reservationCode ?? '', status: item.status ?? '', waitlistPosition: item.waitlistPosition ?? null }))]);
        setSelected(failed.map(item => item.date)); setConsentKey('');
        if (failed.some(item => item.verificationRequired)) setExpired(true);
        // Server reasons can be English developer text; only Korean ones are shown.
        if (failed.length) setError(failed.map(item => `${item.date}: ${userFacingMessage(item.message) ?? '예약하지 못했어요'}`).join('\n'));
        setNotice(result.some(item => item.success) ? '예약 결과를 확인해 주세요. 대기·승인 대기는 확정 예약이 아니에요.' : '접수된 날짜가 없어요. 안내를 확인한 뒤 다시 신청해 주세요.');
    });
    const days = availability?.month === monthStart ? availability.days : [];
    const existingDates = receipts.filter(item => !['CANCELLED', 'CANCELED', 'REJECTED'].includes(item.status)).map(item => item.date);
    const opensSoon = (day: ReservationDayAvailability) => day.unavailableReason === 'NOT_OPEN_YET' && !!day.opensAt
        && kstToDate(day.opensAt).getTime() > Date.now() && kstToDate(day.opensAt).getTime() - Date.now() <= PRE_OPEN_WAIT_MS;
    const nextOpening = days.find(day => !day.bookable && day.opensAt && kstToDate(day.opensAt).getTime() > Date.now());
    const available = days.filter(day => (day.bookable || opensSoon(day)) && !existingDates.includes(day.date)).map(day => Number(day.date.slice(8, 10)));
    const moveMonth = (offset: number) => { setMonth(new Date(month.getFullYear(), month.getMonth() + offset, 1)); };
    const season = getReservationSeason();
    const inputClass = 'mt-2 min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3 text-base';

    return <ReservationLayout title="게스트 직접 예약" onBack={onBack}>
        <div data-page-main className="reservation-content space-y-4">
            <ReservationSummary title={preview?.crewName ? `${preview.crewName} 게스트 초대` : '시즌방 게스트 초대'} description="본인 인증 → 숙박일 선택 → 예약 결과 확인" />
            {!token && <p role="alert">게스트 전용 초대 링크를 다시 열어 주세요.</p>}
            {error && <p role="alert" className="whitespace-pre-line rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</p>}
            {notice && <p role="status" className="rounded-xl bg-blue-50 p-4 text-sm text-[#162660]">{notice}</p>}
            {token && preview?.targetType === 'SEASON' && (!verified || expired) && <form className="reservation-panel space-y-4" onSubmit={event => { event.preventDefault(); void confirm(); }}>
                <h2 className="font-bold">예약할 게스트 본인 인증</h2>
                {expired && <p role="status" className="text-sm">인증 시간이 만료되었어요. 같은 휴대전화로 다시 인증하면 예약 결과를 확인할 수 있어요.</p>}
                <label className="block text-sm font-bold">이름<input className={inputClass} autoComplete="name" value={name} maxLength={50} required disabled={busy} onChange={e => setName(e.target.value)} /></label>
                <label className="block text-sm font-bold">휴대전화번호<input className={inputClass} type="tel" autoComplete="tel-national" value={phone} maxLength={20} required disabled={busy} onChange={e => { setPhone(e.target.value); setChallenge(null); setCode(''); }} /></label>
                <button type="button" className="reservation-secondary min-h-12 w-full" disabled={busy || !privacy || resendIn > 0 || !/^(?:0|\+82)[0-9 ()-]{9,18}$/.test(phone)} onClick={() => void send()}>{resendIn > 0 ? `${resendIn}초 후 다시 받기` : challenge ? '인증번호 다시 받기' : '인증번호 받기'}</button>
                {challenge && <label className="block text-sm font-bold">인증번호<input className={inputClass} inputMode="numeric" autoComplete="one-time-code" value={code} maxLength={6} required disabled={busy} onChange={e => setCode(e.target.value.replace(/\D/g, ''))} /></label>}
                <label className="flex min-h-12 items-start gap-3 text-sm leading-6"><input type="checkbox" className="mt-1 h-5 w-5 shrink-0" checked={privacy} disabled={busy} onChange={e => setPrivacy(e.target.checked)} /><span>개인정보 수집·이용에 동의합니다. (필수)<span className="block text-xs leading-5 text-slate-600">목적: 게스트 본인 확인, 시즌방 예약·정산 · 항목: 이름, 휴대전화번호 · 기간: 마지막 숙박일(숙박이 없으면 등록일)부터 2년</span></span></label>
                <label className="flex min-h-12 items-start gap-3 text-sm leading-6"><input type="checkbox" className="mt-1 h-5 w-5 shrink-0" checked={provision} disabled={busy} onChange={e => setProvision(e.target.checked)} /><span>시즌방 이용 크루에 개인정보를 제공하는 데 동의합니다. (필수)<span className="block text-xs leading-5 text-slate-600">{preview.crewName ?? '초대한 크루'} 운영진: 이름, 휴대전화번호, 예약·입금 기록 · {preview.crewName ?? '초대한 크루'} 크루원{preview.partnerCrewNames?.length ? `과 시즌방을 함께 쓰는 ${preview.partnerCrewNames.join(', ')}` : ''}: 이름, 숙박일 · 목적: 숙박 명단 확인, 이용 안내, 정산 · 기간: 마지막 숙박일부터 2년</span></span></label>
                <p className="text-xs leading-5 text-slate-600">동의를 거부할 수 있지만, 두 항목에 동의하지 않으면 게스트 예약을 할 수 없어요. <a href="/?view=privacy_policy" target="_blank" rel="noreferrer" className="underline">개인정보 처리방침</a></p>
                <button className="reservation-primary min-h-12 w-full" disabled={busy || !name.trim() || !challenge || code.length !== 6 || !privacy || !provision} type="submit">{busy ? '인증 중…' : '본인 인증하고 날짜 선택'}</button>
            </form>}
            {verified && !expired && <>
                <section className="reservation-panel space-y-3">
                    <h2 className="font-bold">{verified.name}님의 숙박일 선택</h2>
                    <p className="text-sm text-slate-600">1박 이용금 {(preview?.perNightFeeKrw ?? 0).toLocaleString()}원 · 인증 후 최대 30분 동안 이용할 수 있어요.</p>
                    <p className="text-sm text-slate-600">밝게 표시된 날짜를 선택하세요. 정원과 크루 설정에 따라 대기 또는 운영진 승인 대기로 접수될 수 있어요.</p>
                    {nextOpening && <ReservationWindowNotice key={nextOpening.opensAt} value={nextOpening} stayDate={nextOpening.date} crewName={preview?.crewName ?? undefined} onOpened={() => setAvailabilityRevision(value => value + 1)} />}
                    <p className="text-xs text-slate-500">오픈 30분 전부터 대기실에 들어갈 수 있어요. 오픈 전 대기 순서는 무작위로 정해져요.</p>
                    <button type="button" className="reservation-secondary min-h-11 px-4 text-sm" disabled={busy} onClick={() => { setAvailability(null); setAvailabilityRevision(value => value + 1); }}>예약 가능 날짜 새로고침</button>
                    <Calendar month={`${month.getMonth() + 1}월`} year={month.getFullYear()} startDayOfWeek={new Date(month.getFullYear(), month.getMonth(), 1).getDay()} totalDays={new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()}
                        availableDays={busy ? [] : available} selectedDays={selected.filter(date => date.slice(0, 7) === monthStart.slice(0, 7)).map(date => Number(date.slice(8, 10)))}
                        onDayClick={day => { if (busy || !available.includes(day)) return; const date = `${monthStart.slice(0, 7)}-${String(day).padStart(2, '0')}`; setSelected(current => current.includes(date) ? current.filter(value => value !== date) : [...current, date]); setConsentKey(''); }}
                        dayDescription={day => existingDates.includes(`${monthStart.slice(0, 7)}-${String(day).padStart(2, '0')}`) ? '이미 접수한 날짜' : available.includes(day) ? '예약 가능' : '예약 불가'}
                        onPrevMonth={!busy && monthStart.slice(0, 7) > stayKey(season.start).slice(0, 7) ? () => moveMonth(-1) : undefined}
                        onNextMonth={!busy && monthStart.slice(0, 7) < stayKey(season.end).slice(0, 7) ? () => moveMonth(1) : undefined} />
                    {availability?.month !== monthStart && <p role="status" className="text-sm">예약 가능 날짜를 확인하고 있어요.</p>}
                    {selected.length > 0 && <p className="text-sm font-bold">선택한 숙박일: {selected.slice().sort().join(', ')} · {selected.length}박</p>}
                    {(() => {
                        const modes = selected.map(date => availability?.days.find(day => day.date === date)?.bookingMode);
                        const late = modes.includes('LATE_REVIEW') ? 'LATE_REVIEW' : modes.includes('LATE_AUTO') ? 'LATE_AUTO' : null;
                        return late ? <ReservationWindowNotice value={{ bookable: true, bookingMode: late }} /> : null;
                    })()}
                    <StayPolicyConsent dates={selected} checked={consentKey === selectionKey && selected.length > 0} onChange={checked => setConsentKey(checked ? selectionKey : '')} disabled={busy} />
                    <button type="button" className="reservation-primary min-h-12 w-full" disabled={busy || !selected.length || consentKey !== selectionKey || availability?.month !== monthStart} onClick={() => void book()}>{busy ? '예약 처리 중…' : `${selected.length}박 예약 신청`}</button>
                </section>
            </>}
            {verified && <section className="reservation-panel space-y-3" aria-label="내 게스트 예약 결과">
                    <h2 className="font-bold">예약 결과</h2>
                    {receipts.length === 0 ? <p className="text-sm text-slate-600">아직 신청한 숙박일이 없어요.</p> : <ul className="space-y-3">{receipts.slice().sort((a, b) => a.date.localeCompare(b.date)).map(item => <li key={item.reservationCode} className="rounded-xl bg-slate-50 p-3 text-sm"><strong>{item.date} · {labels[item.status] || item.status}</strong>{item.waitlistPosition && <span> · 대기 {item.waitlistPosition}번</span>}<p className="mt-1 text-slate-500">예약번호 {item.reservationCode}</p></li>)}</ul>}
                    <button type="button" className="reservation-secondary min-h-12 w-full" disabled={busy || expired} onClick={() => void perform(async () => setReceipts(await getSeasonGuestReservations(verified.bookingToken)))}>예약 결과 새로고침</button>
                    <p className="text-xs leading-5 text-slate-500">예약 결과를 보관해 주세요. 변경·취소는 초대한 크루 운영진에게 예약번호와 함께 문의해 주세요. 이 링크에서 같은 휴대전화로 다시 인증하면 결과를 확인할 수 있어요.</p>
                </section>}
        </div>
        <ApplicationQueueNotice view={admission.view} onCancel={admission.cancel} />
    </ReservationLayout>;
}

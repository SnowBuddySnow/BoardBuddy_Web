import { useEffect, useMemo, useState } from 'react';
import type { PolicyVersionAdvance } from '../lib/seasonHouseSettingsState';
import { ReservationLayout } from '../components/reservation/ReservationLayout';
import { getApiErrorMessage } from '@boardbuddy/shared/lib/apiError';
import { kstWallLabel } from '@boardbuddy/shared/lib/stayDate';
import { BookingWindowCalendar } from '../components/reservation/BookingWindowCalendar';
import ConfirmDialog from '../components/ConfirmDialog';
import { SaveBar } from '../components/SaveBar';
import { useFeatureFlags } from '../hooks/useFeatureFlags';
import type { CutoffRule } from '@boardbuddy/shared/lib/bookingWindowCalendar';
import { getSeasonHousePolicy, previewSeasonHousePolicy, updateSeasonHousePolicy, type CancelCutoffMode, type DayOfWeek, type GuestApprovalMode, type LateApplicationApprovalMode, type PolicyPreview, type PolicyWindow, type SeasonHousePolicyView, type UpdatePolicyPayload } from '@boardbuddy/shared/services/seasonHouseMatrix';

const DAYS: DayOfWeek[] = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'];
const DAY_LABELS = ['월', '화', '수', '목', '금', '토', '일'];
interface Form { active: boolean; capacityLimited: boolean; dailyCapacity: string; teachingEnabled: boolean; alwaysOpen: boolean; day: DayOfWeek; time: string; offset: string; window: string; cutoffMode: CancelCutoffMode; cutoffDay: DayOfWeek; cutoff: string; cutoffTime: string; guestEnabled: boolean; guestMode: GuestApprovalMode; guestCapacity: string; guestUnlimited: boolean; guestFee: string; lateEnabled: boolean; lateMode: LateApplicationApprovalMode; lateSameDayBlocked: boolean }
const formOf = (p: SeasonHousePolicyView): Form => ({ active: p.active, capacityLimited: p.capacityLimited, dailyCapacity: String(p.dailyCapacity), teachingEnabled: p.teachingEnabled, alwaysOpen: !p.openDayOfWeek || !p.openTimeKst, day: p.openDayOfWeek ?? 'WEDNESDAY', time: (p.openTimeKst ?? '20:00').slice(0, 5), offset: String(p.openOffsetDays), window: String(p.bookingWindowDays), cutoffMode: p.cancelCutoffMode ?? 'STAY_DATE', cutoffDay: p.cancelCutoffDayOfWeek ?? 'FRIDAY', cutoff: String(p.cancelCutoffDayOffset), cutoffTime: p.cancelCutoffTimeKst.slice(0, 5), guestEnabled: p.guestEnabled, guestMode: p.guestApprovalMode, guestCapacity: String(p.guestDailyCapacity ?? 0), guestUnlimited: p.guestDailyCapacity == null, guestFee: String(p.guestPerNightFeeKrw), lateEnabled: p.lateApplicationEnabled === true, lateMode: p.lateApplicationApprovalMode ?? 'AUTO_APPROVE', lateSameDayBlocked: p.lateApplicationSameDayBlocked === true });
function payloadOf(f: Form, maxWindow = 366): UpdatePolicyPayload | null {
  for (const field of ['dailyCapacity', 'offset', 'window', 'cutoff', 'guestFee', 'guestCapacity'] as const) if (f[field] === '' || !Number.isInteger(Number(f[field]))) return null;
  if (Number(f.dailyCapacity) < 1 || Number(f.offset) < 0 || Number(f.window) < 0 || Number(f.window) > maxWindow || Number(f.cutoff) < -7 || Number(f.cutoff) > 1 || Number(f.guestFee) < 0 || Number(f.guestCapacity) < 0 || (!f.guestUnlimited && Number(f.guestCapacity) > Number(f.dailyCapacity)) || !f.time || !f.cutoffTime) return null;
  return { windowCountVersion: 2, active: f.active, capacityLimited: f.capacityLimited, dailyCapacity: Number(f.dailyCapacity), teachingEnabled: f.teachingEnabled, alwaysOpen: f.alwaysOpen, ...(!f.alwaysOpen ? { openDayOfWeek: f.day, openTimeKst: f.time } : {}), openOffsetDays: Number(f.offset), bookingWindowDays: Number(f.window), cancelCutoffMode: f.cutoffMode, cancelCutoffDayOfWeek: f.cutoffDay, cancelCutoffDayOffset: Number(f.cutoff), cancelCutoffTimeKst: f.cutoffTime, guestEnabled: f.guestEnabled, guestApprovalMode: f.guestMode, guestDailyCapacity: f.guestUnlimited ? null : Number(f.guestCapacity), clearGuestDailyCapacity: f.guestUnlimited, guestPerNightFeeKrw: Number(f.guestFee), lateApplicationEnabled: f.lateEnabled, lateApplicationApprovalMode: f.lateMode, lateApplicationSameDayBlocked: f.lateSameDayBlocked };
}
function ScheduleExample({ range, cutoff, sharedPeriod = false, rule, title, unsaved = false }: { range: PolicyWindow; cutoff?: string; sharedPeriod?: boolean; rule: CutoffRule; title?: string; unsaved?: boolean }) {
  // Only a saved schedule may be shared, so crews never receive a draft that was not applied.
  return <BookingWindowCalendar range={range} rule={rule} title={title} saveBlockedReason={unsaved ? '설정을 저장한 뒤 이미지로 공유할 수 있어요.' : undefined} footnote={cutoff ? `첫 숙박의 ${sharedPeriod ? '신청·취소' : '취소'} 마감: ${kstWallLabel(cutoff)}부터 ${sharedPeriod ? '신청·취소' : '취소'} 불가` : undefined} />;
}
export default function SeasonHousePolicySettings({ crewId, shareTitle, onBack, embedded = false, commonOnly = false, versionAdvances, affectedCrewNames, onSaved, onDirtyChange, onReload, onBusyChange }: { crewId: number; shareTitle?: string; onBack: () => void; embedded?: boolean; commonOnly?: boolean; versionAdvances?: PolicyVersionAdvance[]; affectedCrewNames?: string[]; onSaved?: (policy: SeasonHousePolicyView, expectedVersion: number | undefined) => void; onDirtyChange?: (dirty: boolean) => void; onReload?: () => void; onBusyChange?: (busy: boolean) => void }) {
  const [snapshot, setSnapshot] = useState<{ saved: SeasonHousePolicyView; form: Form }>();
  const saved = snapshot?.saved;
  const form = snapshot?.form;
  const [preview, setPreview] = useState<PolicyPreview>();
  const [error, setError] = useState('');
  const [previewError, setPreviewError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [previewAttempt, setPreviewAttempt] = useState(0);
  const [cycle, setCycle] = useState<'current' | 'next'>('next');
  const [confirmClose, setConfirmClose] = useState(false);
  const lateFeature = useFeatureFlags()['season-late-application'] === true;
  useEffect(() => { let current = true; void getSeasonHousePolicy(crewId).then(p => { if (current) { setSnapshot({ saved: p, form: formOf(p) }); setError(''); } }).catch(e => { if (current) setError(getApiErrorMessage(e) || '설정을 불러오지 못했습니다.'); }); return () => { current = false; }; }, [crewId, attempt]);
  useEffect(() => {
    if (!versionAdvances?.length) return;
    setSnapshot(old => {
      if (!old) return old;
      let version = old.saved.version;
      for (const write of versionAdvances) {
        if (version === write.fromVersion && write.toVersion === write.fromVersion + 1) version = write.toVersion;
      }
      return version === old.saved.version ? old : { ...old, saved: { ...old.saved, version } };
    });
  }, [versionAdvances, saved?.version]);
  const payload = useMemo(() => { const value = form ? payloadOf(form, saved?.bookingWindowDays === 367 ? 367 : 366) : null; if (value) { value.expectedVersion = saved?.version; if (commonOnly) { delete value.teachingEnabled; delete value.guestEnabled; delete value.guestApprovalMode; delete value.guestPerNightFeeKrw; } if (!lateFeature) { delete value.lateApplicationEnabled; delete value.lateApplicationApprovalMode; delete value.lateApplicationSameDayBlocked; } } return value; }, [form, saved, commonOnly, lateFeature]);
  useEffect(() => { let current = true; if (!payload) return; const timer = setTimeout(() => { setPreview(undefined); setPreviewError(''); void previewSeasonHousePolicy(crewId, payload).then(p => { if (current) setPreview(p); }).catch(e => { if (current) setPreviewError(getApiErrorMessage(e) || '날짜 예시를 계산하지 못했습니다.'); }); }, 250); return () => { current = false; clearTimeout(timer); }; }, [crewId, payload, previewAttempt]);
  const dirty = Boolean(form && saved && JSON.stringify(form) !== JSON.stringify(formOf(saved)));
  useEffect(() => { onDirtyChange?.(dirty); }, [dirty, onDirtyChange]);
  const leave = () => { if (!dirty || window.confirm('저장하지 않은 변경을 취소하고 나갈까요?')) onBack(); };
  const update = <K extends keyof Form>(key: K, value: Form[K]) => { setMessage(''); setPreview(undefined); setSnapshot(old => old ? { ...old, form: { ...old.form, [key]: value } } : old); };
  const save = async () => { if (!payload || busy) return; onBusyChange?.(true); setBusy(true); setError(''); try { const p = await updateSeasonHousePolicy(crewId, payload); setSnapshot({ saved: p, form: formOf(p) }); setMessage('시즌방 설정을 저장했습니다.'); onSaved?.(p, payload.expectedVersion); } catch (e) { setError(getApiErrorMessage(e) || '저장하지 못했습니다. 입력값은 유지됩니다.'); } finally { setBusy(false); onBusyChange?.(false); } };
  // Opening or closing new bookings is an immediate switch, not part of the rules form (#13).
  // Closing asks first in the same in-app dialog as 가입 신청 막기; opening applies at once.
  const toggleActive = async (confirmed = false) => {
    if (!saved || busy) return;
    const next = !saved.active;
    if (!next && !confirmed) { setConfirmClose(true); return; }
    setConfirmClose(false);
    onBusyChange?.(true); setBusy(true); setError('');
    try {
      const p = await updateSeasonHousePolicy(crewId, { windowCountVersion: 2, expectedVersion: saved.version, active: next });
      setSnapshot(old => old ? { saved: p, form: { ...old.form, active: p.active } } : old);
      setMessage(p.active ? '예약을 열었어요.' : '예약을 닫았어요.');
      onSaved?.(p, saved.version);
    } catch (e) { setError(getApiErrorMessage(e) || '예약 열기·닫기를 바꾸지 못했습니다.'); }
    finally { setBusy(false); onBusyChange?.(false); }
  };
  const changedCount = form && saved ? (Object.keys(form) as (keyof Form)[]).filter(key => key !== 'active' && form[key] !== formOf(saved)[key]).length : 0;
  const cutoffRule = useMemo<CutoffRule>(() => ({ mode: form?.cutoffMode ?? 'STAY_DATE', dayOffset: Number(form?.cutoff ?? 0), dayOfWeek: form?.cutoffDay ?? 'FRIDAY', time: form?.cutoffTime ?? '04:00' }), [form?.cutoffMode, form?.cutoff, form?.cutoffDay, form?.cutoffTime]);
  const range = preview ? cycle === 'next' ? preview.next ?? preview.current : preview.current : undefined;
  const content = <div data-page-main className={embedded ? "space-y-4" : "reservation-content space-y-4"}>
    {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error} <button onClick={() => { if (onReload) onReload(); else if (!dirty || window.confirm('입력한 변경을 버리고 저장된 설정을 다시 불러올까요?')) setAttempt(n => n + 1); }}>다시 불러오기</button></p>}
    {!form ? <p role="status">설정을 불러오는 중…</p> : <fieldset disabled={busy} className="min-w-0 space-y-4">
      <section aria-labelledby="booking-open-title" className="reservation-panel flex items-center justify-between gap-3">
        <div><h2 id="booking-open-title" className="settings-card-title font-bold">예약 받기</h2><p className="text-sm text-slate-600">{saved?.active ? '지금 새 예약을 받고 있어요.' : '지금은 새 예약을 받지 않아요.'}</p></div>
        <button type="button" onClick={() => void toggleActive()} disabled={busy || !saved} aria-pressed={saved?.active === true} className={`shrink-0 rounded-xl px-4 py-2 text-sm font-bold ${saved?.active ? 'border border-slate-300 bg-white text-slate-800' : 'bg-[#162660] text-white'}`}>{saved?.active ? '예약 닫기' : '예약 열기'}</button>
      </section>
      <section className="reservation-panel space-y-3"><h2 className="settings-card-title font-bold">예약 오픈 설정</h2>
        <label className="flex gap-2"><input type="checkbox" checked={form.alwaysOpen} onChange={e => update('alwaysOpen', e.target.checked)} />매일 상시 신청</label>
        {!form.alwaysOpen && <div className="grid grid-cols-2 gap-3"><label>매주 오픈 요일<select aria-label="오픈 요일" className="reservation-input mt-1 w-full" value={form.day} onChange={e => update('day', e.target.value as DayOfWeek)}>{DAYS.map((d, i) => <option key={d} value={d}>매주 {DAY_LABELS[i]}요일</option>)}</select></label><label>오픈 시각<input aria-label="오픈 시각" className="reservation-input mt-1 w-full" type="time" value={form.time} onChange={e => update('time', e.target.value)} /></label></div>}
        {!form.alwaysOpen && <><label className="block">신청받을 첫 숙박일<select aria-label="첫 숙박일 선택" className="reservation-input mt-1 w-full" value={['0', '1', '7', '14'].includes(form.offset) ? form.offset : 'custom'} onChange={e => update('offset', e.target.value === 'custom' ? '3' : e.target.value)}><option value="0">오픈 당일 숙박부터</option><option value="1">오픈 다음 날 숙박부터</option><option value="7">다음 주 같은 요일 숙박부터</option><option value="14">2주 뒤 같은 요일 숙박부터</option><option value="custom">다른 날짜 간격 직접 설정</option></select></label><label className="block text-sm">오픈 날짜에서 며칠 뒤 숙박부터 받을까요?<input aria-label="첫 숙박일까지의 일수" type="number" min={0} className="reservation-input mt-1 block w-full sm:w-36" value={form.offset} onChange={e => update('offset', e.target.value)} /></label></>}
        <label className="flex gap-2"><input type="checkbox" checked={form.window === '0'} onChange={e => update('window', e.target.checked ? '0' : '7')} />신청 대상 숙박일 수 제한 없음</label>
        {form.window !== '0' && <label className="block">한 번에 신청받을 숙박일 수 (첫날 포함)<input aria-label="신청 대상 숙박일 수" type="number" min={1} max={saved?.bookingWindowDays === 367 ? 367 : 366} value={form.window} onChange={e => update('window', e.target.value)} className="reservation-input mt-1 block w-full sm:w-36" /></label>}
        <p className="text-xs text-slate-500">숙박 대상 날짜의 범위입니다. 신청 접수 화면을 며칠간 열어두는지와는 다릅니다.</p>
      </section>
      <section className="reservation-panel space-y-3"><h2 className="settings-card-title font-bold">취소 마감</h2>
        <label className="block">마감 기준<select aria-label="취소 마감 방식" value={form.cutoffMode} onChange={e => update('cutoffMode', e.target.value as CancelCutoffMode)} className="reservation-input mt-1 w-full"><option value="STAY_DATE">숙박일 기준</option><option value="PREVIOUS_WEEK">숙박 주의 전주 요일 고정</option><option value="BOOKING_PERIOD">신청 기간과 동일</option></select></label>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{form.cutoffMode !== 'STAY_DATE' ? <label>전주 마감 요일<select aria-label="취소 마감 요일" value={form.cutoffDay} onChange={e => update('cutoffDay', e.target.value as DayOfWeek)} className="reservation-input mt-1 w-full">{DAYS.map((d, i) => <option key={d} value={d}>전주 {DAY_LABELS[i]}요일</option>)}</select></label> : <label>숙박일 기준<select aria-label="취소 마감 기준일" value={form.cutoff} onChange={e => update('cutoff', e.target.value)} className="reservation-input mt-1 w-full">{Array.from({ length: 9 }, (_, i) => i - 7).map(n => <option key={n} value={n}>{n === 0 ? '숙박 당일' : n === 1 ? '숙박 다음 날' : n === -1 ? '숙박 전날' : `숙박 ${-n}일 전`}</option>)}</select></label>}<label>마감 시각<input aria-label="취소 마감 시각" type="time" value={form.cutoffTime} onChange={e => update('cutoffTime', e.target.value)} className="reservation-input mt-1 w-full" /></label></div>
        <p className="text-xs text-slate-500">모든 시각은 한국 시간이며, 지정한 시각부터 취소할 수 없습니다.</p>
        {form.cutoffMode !== 'STAY_DATE' && <p className="text-xs text-slate-500">월요일~일요일 숙박을 한 주로 묶어 전주 {DAY_LABELS[DAYS.indexOf(form.cutoffDay)]}요일에 함께 {form.cutoffMode === 'BOOKING_PERIOD' ? '신청·취소' : '취소'} 마감합니다. 예: 12/14(월)~12/20(일) 숙박은 전주 금요일 설정 시 12/11(금)에 함께 마감됩니다.</p>}
        {form.cutoffMode === 'BOOKING_PERIOD' && <p className="text-sm text-slate-600">별도 취소 일수 제한 없이, 신청 가능한 동안에는 취소도 가능합니다. 위 요일·시각에 신규 신청과 취소가 함께 마감됩니다. 오픈 전·접수 중지·신청 대상 날짜 밖에서는 신청과 취소가 모두 제한됩니다.</p>}
      </section>
      {lateFeature && <section aria-labelledby="late-application-title" className="reservation-panel space-y-3"><h2 id="late-application-title" className="settings-card-title font-bold">마감 후 잔여석 추가 신청</h2>
        <label className="flex gap-2"><input type="checkbox" checked={form.lateEnabled} onChange={e => update('lateEnabled', e.target.checked)} />마감 후 빈자리가 남으면 신청 계속 받기</label>
        {form.alwaysOpen && form.cutoffMode !== 'BOOKING_PERIOD' && <p className="text-xs text-amber-800">매일 상시 신청이면서 취소 마감이 신청 기간과 같지 않으면 신청 마감이 따로 없어서, 이 설정이 적용되지 않아요.</p>}
        {form.lateEnabled && <>
          <fieldset className="space-y-2"><legend className="text-sm font-semibold">추가 신청 승인 방식</legend>
            <label className="flex gap-2"><input type="radio" name="late-mode" checked={form.lateMode === 'AUTO_APPROVE'} onChange={() => update('lateMode', 'AUTO_APPROVE')} /><span>선착순 자동 확정<span className="block text-xs text-slate-500">남은 자리가 있으면 신청 즉시 예약이 확정돼요.</span></span></label>
            <label className="flex gap-2"><input type="radio" name="late-mode" checked={form.lateMode === 'MANAGER_APPROVAL'} onChange={() => update('lateMode', 'MANAGER_APPROVAL')} /><span>운영진 검토 후 승인<span className="block text-xs text-slate-500">신청을 모두 받아두고 운영진이 승인해야 확정돼요. 승인 전에는 자리를 잡아두지 않아요.</span></span></label>
          </fieldset>
          <label className="flex gap-2"><input type="checkbox" checked={form.lateSameDayBlocked} onChange={e => update('lateSameDayBlocked', e.target.checked)} />숙박 당일에는 추가 신청 받지 않기</label>
          {form.lateSameDayBlocked && <p className="text-xs text-slate-500">숙박일 0시부터는 그날 숙박을 추가로 신청할 수 없어요.</p>}
        </>}
        <p className="text-xs text-slate-500">마감 후 추가 신청은 크루별 보장 인원과 관계없이, 시즌방에 남은 자리 기준으로 받아요. 게스트 정원은 그대로 적용돼요. 이미 확정된 예약의 취소 마감은 바뀌지 않아요.</p>
      </section>}
      <section className="reservation-panel space-y-3"><h2 className="settings-card-title font-bold">실제 날짜 예시 · {dirty ? '저장 전 미리보기' : '저장된 설정'}</h2><div className="flex gap-3"><button type="button" aria-pressed={cycle === 'current'} onClick={() => setCycle('current')}>현재 주기</button><button type="button" aria-pressed={cycle === 'next'} onClick={() => setCycle('next')}>다음 주기</button></div>{!payload ? <p role="alert">일수·정원·금액과 시각을 올바르게 입력해 주세요.</p> : previewError ? <p role="alert">{previewError} <button onClick={() => setPreviewAttempt(n => n + 1)}>다시 계산</button></p> : range ? <><ScheduleExample range={range} rule={cutoffRule} title={shareTitle} unsaved={dirty} sharedPeriod={form.cutoffMode === 'BOOKING_PERIOD'} cutoff={cycle === 'next' ? preview?.exampleCancelCutoffAt : undefined} />{!preview?.active && <p className="text-sm font-bold text-amber-800">신규 예약이 꺼져 있어 실제로 신청할 수 없습니다.</p>}</> : <p role="status">서버 기준 날짜를 계산하고 있어요…</p>}</section>
      <section className="reservation-panel space-y-3"><h2 className="settings-card-title font-bold">{commonOnly ? '방 전체 정원' : '정원·강습'}</h2><label className="flex gap-2"><input type="checkbox" checked={form.capacityLimited} onChange={e => update('capacityLimited', e.target.checked)} />일일 정원 제한</label><label className="block">일일 정원<input aria-label="일일 정원" type="number" min={1} value={form.dailyCapacity} onChange={e => update('dailyCapacity', e.target.value)} className="reservation-input mt-1 block w-full sm:w-36" /></label>{!commonOnly && <label className="flex gap-2"><input type="checkbox" checked={form.teachingEnabled} onChange={e => update('teachingEnabled', e.target.checked)} />시즌방 강습 신청 사용</label>}</section>
      <section className="reservation-panel space-y-3"><h2 className="settings-card-title font-bold">{commonOnly ? '방 전체 게스트 정원' : '개별 게스트 이용'}</h2>{!commonOnly && <label className="flex gap-2"><input type="checkbox" checked={form.guestEnabled} onChange={e => update('guestEnabled', e.target.checked)} />외부 게스트 이용 허용</label>}{!commonOnly && <label className="block">게스트 신청 방식<select aria-label="게스트 신청 방식" value={form.guestMode} onChange={e => update('guestMode', e.target.value as GuestApprovalMode)} className="reservation-input mt-1 w-full"><option value="INVITE_REQUIRED">크루원 초대 필수</option><option value="INVITE_WITH_MANAGER_APPROVAL">초대 후 운영진 승인</option><option value="OPEN_LINK">링크로 자유롭게 신청</option></select></label>}<label className="flex gap-2"><input type="checkbox" checked={form.guestUnlimited} onChange={e => update('guestUnlimited', e.target.checked)} />게스트 수 별도 제한 없음 (방 전체 정원은 적용)</label>{!form.guestUnlimited && <label className="block">일일 게스트 수 (0명이면 접수하지 않음)<input aria-label="일일 게스트 수" type="number" min={0} value={form.guestCapacity} onChange={e => update('guestCapacity', e.target.value)} className="reservation-input mt-1 block w-full sm:w-36" /></label>}{!commonOnly && <label className="block">게스트 기본 1박 이용금 (원)<input aria-label="게스트 기본 1박 이용금 (원)" type="number" min={0} value={form.guestFee} onChange={e => update('guestFee', e.target.value)} className="reservation-input mt-1 block w-full sm:w-36" /></label>}</section>
      {affectedCrewNames && affectedCrewNames.length > 1 && <p className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-900">이 공통 설정은 연결된 <strong>{affectedCrewNames.join(', ')}</strong> 모든 크루에 즉시 함께 적용되며, 저장 시 상대 크루 운영진에게 알림이 전송됩니다.</p>}
      {message && <p role="status">{message}</p>}
      <SaveBar dirty={dirty} changedCount={changedCount} busy={busy} canSave={Boolean(payload)} onSave={() => void save()}
        onReset={() => { if (saved) { setSnapshot({ saved, form: formOf(saved) }); setMessage('저장된 설정으로 되돌렸습니다.'); } }} />
    </fieldset>}
    <ConfirmDialog centered open={confirmClose} title="예약을 닫을까요?" confirmLabel="예약 닫기" busy={busy}
      onConfirm={() => void toggleActive(true)} onCancel={() => setConfirmClose(false)}>
      닫으면 크루원이 새로 예약할 수 없어요. 이미 받은 예약은 그대로예요.
    </ConfirmDialog>
  </div>;
  return embedded ? content : <ReservationLayout title="시즌방 설정" onBack={leave} className="form-controls settings-type">{content}</ReservationLayout>;
}

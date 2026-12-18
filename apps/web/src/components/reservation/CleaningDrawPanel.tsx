import { useEffect, useRef, useState } from 'react';
import { openModalDialog } from '../../lib/dialog';
import { getApiErrorMessage } from '@boardbuddy/shared/lib/apiError';
import { confirmCleaningDraw, getCleaningDay, previewCleaningDraw, type CleaningDay, type CleaningDraw } from '@boardbuddy/shared/services/cleaningDraw';

export default function CleaningDrawPanel({ crewId, initialDate, onClose }: { crewId: number; initialDate: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [date, setDate] = useState(initialDate);
  const [day, setDay] = useState<CleaningDay>();
  const [selected, setSelected] = useState<number[]>([]);
  const [count, setCount] = useState('1');
  const [preview, setPreview] = useState<CleaningDraw>();
  const [reason, setReason] = useState('');
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const requestKey = useRef<string | null>(null);
  const lock = useRef(false);
  useEffect(() => { openModalDialog(dialog.current); }, []);
  useEffect(() => {
    let active = true;
    setLoading(true); setDay(undefined); setSelected([]); setPreview(undefined); setReason(''); setError(''); requestKey.current = null;
    if (!date) { setLoading(false); return () => { active = false; }; }
    void getCleaningDay(crewId, date).then(result => {
      if (active) { setDay(result); setSelected(result.eligibleMembers.map(person => person.accountId)); }
    }).catch(failure => { if (active) setError(getApiErrorMessage(failure) || '대상자와 결과를 불러오지 못했어요. 다시 시도해 주세요.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [crewId, date, revision]);

  const draw = async () => {
    const winnerCount = Number(count);
    if (lock.current || !Number.isInteger(winnerCount) || winnerCount < 1 || winnerCount > selected.length) return;
    lock.current = true; setBusy(true); setError(''); setMessage('');
    requestKey.current ??= crypto.randomUUID();
    try { setPreview(await previewCleaningDraw(crewId, { date, requestKey: requestKey.current, candidateAccountIds: selected, winnerCount })); }
    catch (failure) { setError(getApiErrorMessage(failure) || '추첨하지 못했어요. 선택한 대상자를 유지했으니 다시 시도해 주세요.'); }
    finally { lock.current = false; setBusy(false); }
  };
  const confirm = async () => {
    if (!preview || lock.current || (preview.previousDrawId != null && !reason.trim())) return;
    lock.current = true; setBusy(true); setError('');
    try {
      const saved = await confirmCleaningDraw(crewId, preview.id, reason);
      setDay(current => current ? { ...current, draws: [saved, ...current.draws.filter(item => item.id !== saved.id)] } : current);
      setPreview(undefined); setReason(''); requestKey.current = null; setMessage('청소 담당을 확정했습니다.');
    } catch (failure) { setError(getApiErrorMessage(failure) || '확정하지 못했어요. 결과를 유지했으니 다시 시도해 주세요.'); }
    finally { lock.current = false; setBusy(false); }
  };
  const validCount = Number.isInteger(Number(count)) && Number(count) > 0 && Number(count) <= selected.length;
  return <dialog ref={dialog} aria-labelledby="cleaning-draw-title" onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}
    className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-4 text-brand-navy shadow-xl backdrop:bg-slate-950/40">
    <div className="flex items-center justify-between gap-3"><h2 id="cleaning-draw-title" className="text-lg font-black">청소 뽑기</h2><button type="button" disabled={busy} onClick={onClose} className="min-h-11 px-3 text-sm font-bold">닫기</button></div>
    <p className="mt-2 text-sm leading-6 text-slate-600">선택한 숙박일의 우리 크루 확정 이용자에서 뽑아요. 게스트·대기자·다른 크루는 포함하지 않아요.</p>
    <label className="mt-4 block text-sm font-bold">숙박일<input aria-label="청소 대상 숙박일" type="date" value={date} disabled={busy || !!preview} onChange={e => { setDate(e.target.value); setMessage(''); }} className="mt-1 block min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2" /></label>
    {loading ? <p role="status" className="py-4 text-sm">대상자와 결과를 불러오고 있어요.</p> : day && <>
      {preview ? <section className="mt-4 space-y-3 rounded-xl border border-blue-200 bg-blue-50 p-3" aria-label="청소 추첨 미리보기">
        <h3 className="font-bold">아직 확정하지 않은 결과</h3><p className="text-lg font-black">{preview.winners.map(person => person.name).join(', ')}</p>
        <p className="text-xs text-slate-600">대상 {preview.candidates.length}명 중 {preview.winners.length}명 · 미리보기는 30분간 유효해요.</p>
        {preview.previousDrawId != null && <label className="block text-sm font-semibold">재추첨 사유 *<textarea aria-label="재추첨 사유" rows={2} maxLength={300} disabled={busy} value={reason} onChange={e => setReason(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 bg-white p-3" /></label>}
        <button type="button" disabled={busy || (preview.previousDrawId != null && !reason.trim())} onClick={() => void confirm()} className="min-h-11 w-full rounded-xl bg-brand-navy px-3 py-3 text-sm font-bold text-white disabled:opacity-50">{busy ? '처리 중…' : '청소 담당 확정'}</button>
        <button type="button" disabled={busy} onClick={() => { setPreview(undefined); requestKey.current = null; setReason(''); setError(''); }} className="min-h-11 w-full text-sm font-semibold">확정하지 않고 대상 다시 선택</button>
      </section> : <section className="mt-4 space-y-3" aria-label="청소 추첨 대상">
        <h3 className="text-sm font-bold">대상자 {selected.length}명</h3>
        {day.eligibleMembers.length === 0 ? <p className="rounded-xl bg-slate-50 p-3 text-sm">이 날짜에 확정된 우리 크루 이용자가 없어요.</p> : <div className="grid grid-cols-2 gap-2">
          {day.eligibleMembers.map(person => <label key={person.accountId} className="flex min-h-11 min-w-0 items-center gap-2 rounded-xl border border-slate-200 p-2 text-sm"><input type="checkbox" checked={selected.includes(person.accountId)} disabled={busy} onChange={e => { setSelected(current => e.target.checked ? [...current, person.accountId] : current.filter(id => id !== person.accountId)); requestKey.current = null; }} /><span className="break-words">{person.name}</span></label>)}
        </div>}
        <label className="block text-sm font-semibold">뽑을 인원<input aria-label="청소 담당 인원" type="number" inputMode="numeric" min={1} max={selected.length || 1} step={1} value={count} disabled={busy} onChange={e => { setCount(e.target.value); requestKey.current = null; }} className="mt-1 w-full min-h-11 rounded-xl border border-slate-300 bg-white px-3 py-2" /></label>
        <button type="button" disabled={busy || !validCount} onClick={() => void draw()} className="min-h-11 w-full rounded-xl bg-brand-navy px-3 py-3 text-sm font-bold text-white disabled:opacity-50">{busy ? '추첨 중…' : '청소 담당 뽑기'}</button>
      </section>}
      <section className="mt-5 space-y-2 border-t border-slate-200 pt-4" aria-label="확정된 청소 추첨 기록"><h3 className="text-sm font-bold">확정된 기록</h3>
        {day.draws.length === 0 ? <p className="text-sm text-slate-500">아직 확정한 결과가 없어요.</p> : day.draws.map(result => <article key={result.id} className="rounded-xl bg-slate-50 p-3 text-sm"><p className="font-bold">{result.winners.map(person => person.name).join(', ')}</p><p className="mt-1 text-xs text-slate-600">추첨 #{result.id} · 확정 {result.confirmedAt?.replace('T', ' ').slice(0, 16)}</p>{result.redrawReason && <p className="mt-1 break-words text-xs text-slate-600">재추첨 사유: {result.redrawReason}</p>}</article>)}
      </section>
    </>}
    {message && <p role="status" className="mt-3 text-sm">{message}</p>}
    {error && <div role="alert" className="mt-3 text-sm text-rose-700"><p>{error}</p><button type="button" disabled={busy} onClick={() => setRevision(current => current + 1)} className="min-h-11 font-bold underline">대상·확정 결과 다시 불러오기</button></div>}
  </dialog>;
}

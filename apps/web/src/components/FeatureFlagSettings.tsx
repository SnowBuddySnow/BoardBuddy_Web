import { useCallback, useEffect, useRef, useState } from 'react';
import { Clock3, RefreshCw, ToggleLeft } from 'lucide-react';
import { getApiErrorStatus } from '@boardbuddy/shared/lib/apiError';
import { changeOperatorFlag, getFlagAuditLogs, getOperatorFlags, type FlagAudit, type OperatorFlag } from '@boardbuddy/shared/services/developerControls';

const descriptions: Record<string, { title: string; detail: string }> = {
    'sms-verification': { title: '인증 문자 전송', detail: 'OFF이면 새 인증 문자를 보내지 않습니다. 기존 인증 내역은 유지됩니다.' },
    'event-consent-expiration': { title: '이벤트 동의 만료 처리', detail: 'OFF이면 자동 만료 처리를 건너뜁니다. 다시 켜면 남아 있는 대상을 처리합니다.' },
};
const sourceLabels = { DEFAULT: '기본값', ROW: '직접 설정', RETIRED: '최종값' };
const formatTime = (value: string) => new Date(value).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' });

function FlagHistory({ flagKey, onClose }: { flagKey: string; onClose: () => void }) {
    const [logs, setLogs] = useState<FlagAudit[] | null>(null);
    const [failed, setFailed] = useState(false);
    const [attempt, setAttempt] = useState(0);
    useEffect(() => {
        let cancelled = false;
        getFlagAuditLogs(flagKey).then(value => { if (!cancelled) setLogs(value); })
            .catch(() => { if (!cancelled) setFailed(true); });
        return () => { cancelled = true; };
    }, [flagKey, attempt]);
    return <section aria-label={`${flagKey} 변경 이력`} className="rounded-2xl border border-zinc-200 bg-white p-4 sm:p-5">
        <div className="flex items-center justify-between gap-3"><h3 className="break-all font-bold">{flagKey} 변경 이력</h3>
            <button type="button" onClick={onClose} className="min-h-11 shrink-0 px-2 text-sm font-bold text-slate-600">닫기</button></div>
        {failed ? <div><p role="alert" className="text-sm text-red-700">변경 이력을 불러오지 못했습니다.</p>
            <button type="button" onClick={() => { setFailed(false); setAttempt(x => x + 1); }} className="min-h-11 text-sm font-bold text-blue-800">이력 다시 불러오기</button></div>
            : logs === null ? <p role="status" className="text-sm text-slate-600">변경 이력을 불러오는 중...</p>
                : logs.length === 0 ? <p className="text-sm text-slate-600">기록된 값 변경이 없습니다.</p>
                    : <ol className="max-h-96 space-y-3 overflow-y-auto">{logs.map(log => <li key={log.id} className="border-t border-zinc-100 pt-3 text-sm">
                        <p className="font-bold">{log.previousEnabled ? 'ON' : 'OFF'} → {log.newEnabled ? 'ON' : 'OFF'}</p>
                        <p className="mt-1 whitespace-pre-wrap break-words text-slate-700">{log.reason}</p>
                        <p className="mt-1 text-xs text-slate-600">{formatTime(log.recordedAt)} · 계정 #{log.changedBy}</p>
                    </li>)}</ol>}
    </section>;
}

export default function FeatureFlagSettings() {
    const [flags, setFlags] = useState<OperatorFlag[] | null>(null);
    const [loading, setLoading] = useState(true);
    const [available, setAvailable] = useState(false);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const [pending, setPending] = useState<OperatorFlag | null>(null);
    const [confirmation, setConfirmation] = useState('');
    const [reason, setReason] = useState('');
    const [saving, setSaving] = useState(false);
    const [history, setHistory] = useState<string | null>(null);
    const confirmInput = useRef<HTMLInputElement>(null);
    const opener = useRef<HTMLButtonElement | null>(null);

    const load = useCallback(async () => {
        setLoading(true);
        try { setFlags(await getOperatorFlags()); setAvailable(true); }
        catch (failure) {
            setAvailable(false);
            setError([401, 403].includes(getApiErrorStatus(failure) ?? 0)
                ? '개발자 권한을 확인할 수 없습니다. 로그인과 접근 권한을 확인해 주세요.'
                : '플래그를 불러오지 못했습니다. 마지막 조회 값은 변경할 수 없습니다. 다시 불러와 주세요.');
        } finally { setLoading(false); }
    }, []);

    useEffect(() => { void load(); }, [load]);
    useEffect(() => { if (pending) confirmInput.current?.focus(); }, [pending]);
    useEffect(() => {
        if (!pending && !loading && !saving && opener.current) {
            opener.current.focus();
            opener.current = null;
        }
    }, [pending, loading, saving]);
    const close = () => { setPending(null); };
    const reasonLength = Array.from(reason.trim()).length;
    const valid = Boolean(pending && pending.source !== 'RETIRED' && confirmation === pending.key && reasonLength > 0 && reasonLength <= 500);

    const save = async () => {
        if (!pending || !valid || saving || !available) return;
        setSaving(true); setError(''); setNotice('');
        try {
            const result = await changeOperatorFlag(pending.key, !pending.enabled, pending.enabled, reason);
            if (result.changed) setFlags(current => current?.map(flag => flag.key === pending.key && flag.source !== 'RETIRED'
                ? { ...flag, enabled: result.enabled, source: 'ROW', lastChange: null } : flag) ?? null);
            setNotice(result.changed
                ? `${pending.key}을 ${result.enabled ? 'ON' : 'OFF'}으로 저장했습니다. 일반적으로 약 10초 후 실제 동작을 확인해 주세요.`
                : '이미 같은 값입니다. 변경 이력은 추가하지 않았습니다.');
            close();
            setHistory(null);
            await load();
        } catch (failure) {
            if (getApiErrorStatus(failure) === 409) {
                close(); await load();
                setError('다른 운영자가 값을 변경했습니다. 최신 목록을 확인하고 다시 선택해 주세요.');
            } else {
                setAvailable(false);
                setError('변경 결과를 확인하지 못했습니다. 다시 불러와 현재 값과 변경 이력을 확인한 뒤 시도해 주세요.');
            }
        } finally { setSaving(false); }
    };

    const groups = [
        { kind: 'RELEASE', title: '출시 플래그', detail: '배포된 새 기능을 공개하거나 다시 숨깁니다.', empty: '등록된 출시 플래그가 없습니다. 기존 배포 설정은 배포 설정 탭에서 확인하세요.' },
        { kind: 'OPS', title: '운영 중단 스위치', detail: '문제가 생긴 외부 호출이나 자동 작업을 잠시 멈춥니다.', empty: '등록된 운영 스위치가 없습니다.' },
        { kind: 'RETIRED', title: '제거 완료', detail: '최종값과 변경 이력만 확인할 수 있습니다.', empty: '' },
    ];
    return <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-black text-[#162660]">출시·운영 제어</h2>
            <p className="mt-1 text-sm text-slate-600">값 변경에는 사유를 기록합니다. 조회·저장은 현재 연결된 서버에 적용됩니다.</p></div>
            <button type="button" disabled={loading || saving || Boolean(pending)} onClick={() => { setError(''); setNotice(''); void load(); }} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-zinc-200 bg-white px-4 text-sm font-bold disabled:opacity-50">
                <RefreshCw aria-hidden="true" className="h-4 w-4" />플래그 다시 불러오기</button></div>
        {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</p>}
        {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">{notice}</p>}
        {loading && <p role="status" className="text-sm text-slate-600">플래그를 불러오는 중...</p>}
        {pending && <form onSubmit={event => { event.preventDefault(); void save(); }} aria-label="플래그 변경 확인" className="rounded-2xl border border-amber-300 bg-amber-50 p-5">
            <h3 className="break-all font-black text-amber-950">{pending.key} · {pending.enabled ? 'ON → OFF' : 'OFF → ON'} 변경 확인</h3>
            <p className="mt-2 text-sm text-amber-950">전환할 키와 사유를 확인한 뒤 저장하세요. 실행 중인 작업은 자동 취소되지 않습니다.</p>
            <label className="mt-4 block text-sm font-bold">플래그 키 확인<input ref={confirmInput} value={confirmation} disabled={saving} onChange={e => setConfirmation(e.target.value)} autoComplete="off" spellCheck={false} className="mt-1 block min-h-11 w-full rounded-lg border border-amber-300 bg-white px-3 font-mono text-sm" /></label>
            <label className="mt-3 block text-sm font-bold">변경 사유<textarea value={reason} disabled={saving} onChange={e => setReason(e.target.value)} rows={3} className="mt-1 block w-full rounded-lg border border-amber-300 bg-white p-3 text-sm" /></label>
            <p className="mt-1 text-xs text-amber-950">{reasonLength}/500자 · 앞뒤 공백은 제외합니다.</p>
            <div className="mt-4 flex flex-wrap gap-2"><button type="submit" disabled={!valid || saving || !available} className="min-h-11 rounded-xl bg-[#162660] px-5 text-sm font-bold text-white disabled:opacity-50">{saving ? '저장 중...' : '전환 저장'}</button>
                <button type="button" disabled={saving} onClick={close} className="min-h-11 rounded-xl border border-amber-300 bg-white px-5 text-sm font-bold">변경 취소</button></div>
            {!available && <button type="button" disabled={loading || saving} onClick={() => { close(); setError(''); void load(); }} className="mt-3 min-h-11 text-sm font-bold underline">현재 값 다시 확인하기</button>}
        </form>}
        {flags && groups.map(group => {
            const items = flags.filter(flag => group.kind === 'RETIRED' ? flag.source === 'RETIRED'
                : flag.source !== 'RETIRED' && flag.metadata.kind === group.kind);
            if (group.kind === 'RETIRED' && !items.length) return null;
            return <section key={group.kind} aria-label={group.title}><div className="mb-3 flex items-center gap-2"><h3 className="font-bold text-zinc-900">{group.title}</h3>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-700">{items.length}</span></div>
                <p className="mb-3 text-sm text-slate-600">{group.detail}</p>
                {!items.length ? <div className="rounded-2xl border border-dashed border-zinc-300 bg-white/60 p-5 text-sm text-slate-600">{group.empty}</div>
                    : <div className="grid gap-3 xl:grid-cols-2">{items.map(flag => <article key={flag.key} className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
                        <div className="flex items-start justify-between gap-3"><div className="min-w-0"><h4 className="break-all font-bold text-[#162660]">{descriptions[flag.key]?.title ?? flag.key}</h4>
                            <p className="mt-1 break-all font-mono text-xs text-slate-600">{flag.key}</p></div>
                            <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ${flag.enabled ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-100 text-slate-700'}`}>{flag.enabled ? 'ON' : 'OFF'} · {sourceLabels[flag.source]}</span></div>
                        <p className="mt-3 text-sm leading-6 text-slate-600">{descriptions[flag.key]?.detail ?? (flag.source === 'RETIRED' ? '코드에서 제거된 플래그의 최종값입니다.' : '서버가 요청 처리 시 이 값을 최종 판정합니다.')}</p>
                        {flag.source !== 'RETIRED' && flag.metadata.kind === 'RELEASE' && <p className="mt-3 text-xs leading-5 text-slate-600">담당 {flag.metadata.owner} · 티켓 #{flag.metadata.ticket} · 제거 기한 {flag.metadata.removeBy}</p>}
                        {flag.lastChange && <p className="mt-3 text-xs text-slate-600">마지막 변경 {formatTime(flag.lastChange.recordedAt)} · 계정 #{flag.lastChange.changedBy}</p>}
                        <div className="mt-4 flex flex-wrap gap-2">{flag.source !== 'RETIRED' && <button type="button" aria-label={`${flag.key} ${flag.enabled ? '끄기' : '켜기'}`} disabled={!available || loading || saving || Boolean(pending)}
                            onClick={event => { opener.current = event.currentTarget; setPending(flag); setConfirmation(''); setReason(''); setError(''); setNotice(''); }}
                            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-zinc-300 px-4 text-sm font-bold text-[#162660] disabled:opacity-50"><ToggleLeft aria-hidden="true" className="h-4 w-4" />{flag.enabled ? '끄기' : '켜기'}</button>}
                            <button type="button" aria-label={`${flag.key} 변경 이력 보기`} aria-expanded={history === flag.key} aria-controls={`flag-history-${flag.key}`} onClick={() => setHistory(current => current === flag.key ? null : flag.key)} className="inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-bold text-slate-600"><Clock3 aria-hidden="true" className="h-4 w-4" />변경 이력</button></div>
                        {history === flag.key && <div id={`flag-history-${flag.key}`} className="mt-4"><FlagHistory key={flag.key} flagKey={flag.key} onClose={() => setHistory(null)} /></div>}
                    </article>)}</div>}
            </section>;
        })}
    </div>;
}

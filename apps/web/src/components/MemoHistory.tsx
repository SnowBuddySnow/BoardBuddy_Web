import { useState } from 'react';
import { getMemoHistory, type MemoRevision, type MemoSource } from '@boardbuddy/shared/services/seasonHouseMatrix';

export default function MemoHistory(source: MemoSource) {
  const [entries, setEntries] = useState<MemoRevision[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  async function toggle() {
    if (entries) { setEntries(null); return; }
    setBusy(true);
    setError(false);
    try { setEntries(await getMemoHistory(source)); }
    catch { setError(true); }
    finally { setBusy(false); }
  }
  return <div className="min-w-0">
    <button type="button" aria-expanded={entries !== null} disabled={busy} onClick={() => void toggle()}
      className="min-h-11 text-sm font-semibold text-brand-navy underline">
      {busy ? '불러오는 중…' : entries ? '수정 이력 닫기' : '수정 이력 보기'}
    </button>
    {error && <p role="alert" className="text-sm text-rose-700">이력을 불러오지 못했어요. 다시 시도해 주세요.</p>}
    {entries && <section aria-label="메모 수정 이력" className="max-h-72 space-y-2 overflow-y-auto text-sm">
      <p className="text-xs text-slate-600">최근 30일 이력만 표시해요. 메모를 삭제하면 이력도 삭제돼요.</p>
      {!entries.length && <p>수정 이력이 없어요.</p>}
      {entries.map(entry => <article key={entry.id} className="space-y-2 whitespace-pre-wrap rounded-lg border bg-white p-3 [overflow-wrap:anywhere]">
        <p className="text-xs text-slate-600">{entry.editorName} · {entry.editedAt.slice(0, 16).replace('T', ' ')}</p>
        <p><strong>수정 전</strong>{'\n'}{entry.previousContent ?? '내용 없음'}</p>
        <p><strong>수정 후</strong>{'\n'}{entry.newContent}</p>
      </article>)}
    </section>}
  </div>;
}

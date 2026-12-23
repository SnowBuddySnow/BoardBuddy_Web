import MemoHistory from './MemoHistory';
import { useEffect, useRef, useState } from 'react';
import { CONCURRENT_EDIT_MESSAGE, getApiErrorMessage, getApiErrorStatus } from '@boardbuddy/shared/lib/apiError';
import { updateMemberManagerNote, type ManagerNoteView } from '@boardbuddy/shared/services/seasonHouseMatrix';

export default function ManagerNoteEditor({ crewId, membershipId, note, onSaved, onFailedAfterClose }: { crewId: number; membershipId: number; note: ManagerNoteView; onSaved: (note: ManagerNoteView) => void; onFailedAfterClose?: (message: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [content, setContent] = useState(note.content);
  const [expectedContent, setExpectedContent] = useState(note.content);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const lock = useRef(false);
  const mounted = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const save = async () => {
    if (lock.current || !content.trim() || content.trim().length > 1000) return;
    lock.current = true; setBusy(true); setError('');
    try {
      const result = await updateMemberManagerNote(crewId, membershipId, note.id, { content: content.trim(), expectedContent });
      onSaved(result); setEditing(false);
    } catch (failure) {
      const message = getApiErrorMessage(failure)
        || (getApiErrorStatus(failure) === 409 ? CONCURRENT_EDIT_MESSAGE : '메모를 수정하지 못했어요. 잠시 후 다시 시도해 주세요.');
      if (mounted.current) setError(message); else onFailedAfterClose?.(message);
    }
    finally { lock.current = false; setBusy(false); }
  };
  return <div className="min-w-0 space-y-2">
    {editing ? <>
      <label className="block text-sm font-semibold">메모 내용<textarea aria-label="수정할 관리 메모" rows={3} maxLength={1000} disabled={busy} value={content} onChange={e => setContent(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2 text-sm" /></label>
      <div className="flex flex-wrap gap-2"><button type="button" disabled={busy || !content.trim() || content.trim() === expectedContent} onClick={() => void save()} className="min-h-11 rounded-lg bg-brand-navy px-3 text-sm font-bold text-white disabled:opacity-50">{busy ? '저장 중…' : '메모 저장'}</button>
        <button type="button" disabled={busy} onClick={() => { setEditing(false); setContent(note.content); setError(''); }} className="min-h-11 rounded-lg border border-slate-300 px-3 text-sm">수정 취소</button></div>
      <p className="text-xs text-slate-500">내용만 수정하며 작성자·작성일·벌점은 유지돼요.</p>
    </> : <><p className="whitespace-pre-wrap break-words">{note.content}</p><button type="button" onClick={() => { setContent(note.content); setExpectedContent(note.content); setEditing(true); }} className="min-h-11 text-sm font-bold text-brand-navy underline">메모 수정</button><MemoHistory key={note.content} crewId={crewId} membershipId={membershipId} noteId={note.id} /></>}
    {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
  </div>;
}

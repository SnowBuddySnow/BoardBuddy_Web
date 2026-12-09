/**
 * The one save control for settings screens: it appears only once something has changed, stays in
 * view at the bottom of the scroll area and says how much is unsaved.
 */
export function SaveBar({ dirty, changedCount, busy = false, canSave = true, onSave, onReset, saveLabel = '설정 저장' }: {
  dirty: boolean;
  changedCount?: number;
  busy?: boolean;
  /** False while an input is invalid: the bar stays up, but saving waits. */
  canSave?: boolean;
  onSave: () => void;
  onReset: () => void;
  saveLabel?: string;
}) {
  if (!dirty) return null;
  return (
    <div role="region" aria-label="설정 저장" className="sticky bottom-0 z-10 -mx-1 flex items-center gap-3 rounded-2xl border border-[#162660]/30 bg-white px-3 py-2.5 shadow-lg">
      <span className="mr-auto text-sm font-semibold text-slate-700">{changedCount ? `${changedCount}개 변경됨` : '저장하지 않은 변경'}</span>
      <button type="button" disabled={busy} onClick={onReset} className="reservation-secondary px-4 py-2.5">변경 취소</button>
      <button type="button" disabled={busy || !canSave} onClick={onSave} className="reservation-primary px-4 py-2.5">{busy ? '저장 중…' : saveLabel}</button>
    </div>
  );
}

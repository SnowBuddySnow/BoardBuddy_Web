import { useRef, useState } from 'react';
import { transferCrewCaptain } from '../services/crewPermissions';
import { getApiErrorMessage } from '@boardbuddy/shared/lib/apiError';

interface Props { crewId: number; accountId: number; name: string; onTransferred: () => void }

export default function CrewCaptainTransfer({ crewId, accountId, name, onTransferred }: Props) {
  const [confirming, setConfirming] = useState(false);
  const submitting = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const transfer = async () => {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true); setError('');
    try {
      await transferCrewCaptain(crewId, accountId);
      onTransferred();
    } catch (cause) {
      setError(getApiErrorMessage(cause) || '크루장을 넘기지 못했어요. 현재 역할을 확인한 뒤 다시 시도해 주세요.');
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };
  if (!confirming) return <button type="button" onClick={() => setConfirming(true)} className="min-h-10 rounded-xl border border-amber-300 px-3 text-sm font-bold text-amber-900">크루장 넘기기</button>;
  return <section aria-labelledby="captain-transfer-title" className="w-full space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-3">
    <h3 id="captain-transfer-title" className="break-words text-sm font-bold">{name}님에게 크루장을 넘길까요?</h3>
    <p className="text-sm leading-6 text-amber-950">이 멤버가 새 크루장이 되고, 나는 크루 매니저로 남아요. 이후 크루장 변경은 새 크루장만 할 수 있어요.</p>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    <div className="flex flex-wrap gap-2">
      <button type="button" disabled={busy} onClick={() => { setConfirming(false); setError(''); }} className="reservation-secondary min-h-11 flex-1 px-3 disabled:opacity-50">취소</button>
      <button type="button" disabled={busy} onClick={() => void transfer()} className="min-h-11 flex-1 rounded-xl bg-amber-900 px-3 text-sm font-bold text-white disabled:opacity-50">{busy ? '넘기는 중…' : '확인하고 넘기기'}</button>
    </div>
  </section>;
}

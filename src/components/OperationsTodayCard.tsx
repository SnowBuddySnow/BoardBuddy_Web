import { useEffect, useState } from 'react';
import { getOperationsToday, type OperationsToday } from '../services/operations';

interface Props {
  crewId: number;
  showCrew: boolean;
  showSeason: boolean;
  onJoinRequests?: () => void;
  onUnpaid?: () => void;
  onGuestApprovals?: () => void;
  onTonight?: () => void;
  onLoaded?: (today: OperationsToday) => void;
}

/** The first thing a manager sees in the operations center: what still needs a hand today. */
export default function OperationsTodayCard({ crewId, showCrew, showSeason, onJoinRequests, onUnpaid, onGuestApprovals, onTonight, onLoaded }: Props) {
  const [today, setToday] = useState<OperationsToday | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    getOperationsToday(crewId)
      .then(value => { if (alive) { setToday(value); onLoaded?.(value); } })
      .catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
    // onLoaded is a notification only; refetching on its identity would loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [crewId]);

  const items = today ? [
    { key: 'join', label: '가입 승인 대기', value: today.pendingJoinRequests, unit: '건', show: showCrew, alert: today.pendingJoinRequests > 0, action: onJoinRequests },
    { key: 'unpaid', label: '미입금', value: today.unpaidCharges, unit: '건', show: showSeason, alert: today.unpaidCharges > 0, action: onUnpaid },
    { key: 'guest', label: '게스트 승인 대기', value: today.pendingGuestApprovals, unit: '건', show: showSeason, alert: today.pendingGuestApprovals > 0, action: onGuestApprovals },
    { key: 'tonight', label: '오늘 숙박', value: today.staysTonight, unit: '명', show: showSeason, alert: false, action: onTonight },
  ].filter(item => item.show) : [];

  // Only waiting work counts as something to do; tonight's stays are context.
  const pending = items.filter(item => item.key !== 'tonight' && item.value > 0);
  const tonight = items.find(item => item.key === 'tonight');

  return (
    <section aria-labelledby="operations-today" className="rounded-2xl border border-slate-200 bg-white p-4">
      <h2 id="operations-today" className="text-sm font-bold text-slate-600">지금 할 일</h2>
      {failed ? (
        <p role="status" className="mt-2 text-sm text-slate-500">지금 할 일을 불러오지 못했어요. 아래 메뉴에서 바로 확인할 수 있어요.</p>
      ) : !today ? (
        <p role="status" className="mt-2 text-sm text-slate-500">불러오는 중…</p>
      ) : pending.length === 0 ? (
        <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-600">
          <span className="font-semibold text-slate-700">지금 처리할 일이 없어요.</span>
          {tonight && (tonight.value > 0 && tonight.action ? (
            <button type="button" onClick={tonight.action}
              className="rounded-md font-semibold text-[#162660] underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#162660]">
              오늘 숙박 {tonight.value}명
            </button>
          ) : <span>오늘 숙박 {tonight.value}명</span>)}
        </p>
      ) : (
        <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {items.map(item => {
            // A zero is calm: grey and not a button target, so the eye lands on what is waiting.
            const empty = item.value === 0;
            return (
              <li key={item.key}>
                <button type="button" onClick={item.action} disabled={!item.action || empty}
                  className={`flex min-h-16 w-full flex-col items-start justify-center rounded-xl border px-3 py-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#162660] disabled:cursor-default ${
                    item.alert ? 'border-rose-300 bg-rose-50 shadow-sm' : empty ? 'border-slate-100 bg-slate-50' : 'border-slate-200 bg-white'}`}>
                  <span className={`text-xs font-semibold ${empty ? 'text-slate-500' : 'text-slate-700'}`}>{item.label}</span>
                  <span className={`text-lg font-black tabular-nums ${item.alert ? 'text-rose-700' : empty ? 'text-slate-500' : 'text-[#162660]'}`}>{item.value}{item.unit}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

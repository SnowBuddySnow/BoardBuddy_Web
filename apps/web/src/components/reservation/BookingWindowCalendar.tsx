import { useMemo, useState } from 'react';
import { ImageDown } from 'lucide-react';
import { bookingWindowSummary, buildBookingWindowCalendar, type CutoffRule } from '@boardbuddy/shared/lib/bookingWindowCalendar';
import { BOOKING_COLORS, renderBookingWindowImage, shareOrDownload, WEEKDAYS } from '../../lib/bookingWindowImage';
import { parseStayDate } from '@boardbuddy/shared/lib/stayDate';
import type { PolicyWindow } from '@boardbuddy/shared/services/seasonHouseMatrix';

const { navy: NAVY, open: OPEN, close: CLOSE } = BOOKING_COLORS;
const time = (kst: string) => kst.slice(11, 16);

/**
 * The booking window drawn on a calendar: when booking starts, which nights can be booked and when
 * it ends. Managers can save it as an image to post in the crew chat.
 */
export function BookingWindowCalendar({ range, rule, title, footnote, saveBlockedReason }: { range: PolicyWindow; rule: CutoffRule; title?: string; footnote?: string; saveBlockedReason?: string }) {
  const model = useMemo(() => buildBookingWindowCalendar(range, rule), [range, rule]);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'failed'>('idle');
  const summary = bookingWindowSummary(model);

  const save = async () => {
    if (saveBlockedReason) return;
    setSaveState('saving');
    try {
      await shareOrDownload(await renderBookingWindowImage(model, title), `boardbuddy-booking-${model.startsOn}.png`, title);
      setSaveState('idle');
    } catch (error) {
      // A dismissed share sheet is not a failure.
      setSaveState(error instanceof DOMException && error.name === 'AbortError' ? 'idle' : 'failed');
    }
  };

  return <div className="rounded-xl bg-blue-50 p-4 text-sm">
    <ul className="space-y-1 text-[#162660]">
      {summary.map((line, i) => <li key={line} className={i === 1 ? 'font-bold' : ''}>{line}</li>)}
    </ul>
    <div aria-hidden="true" className="mt-3 flex flex-wrap gap-3 text-xs text-slate-700">
      <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full" style={{ background: OPEN }} />예약 시작</span>
      <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded" style={{ background: NAVY }} />예약 가능 일자</span>
      <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full" style={{ background: CLOSE }} />예약 끝</span>
    </div>
    <div role="img" aria-label={`예약 일정 달력. ${summary.join('. ')}`} className="mt-2 grid grid-cols-7 gap-1 text-center">
      {WEEKDAYS.map(d => <span key={d} className="text-xs text-slate-500">{d}</span>)}
      {model.weeks.flat().map(cell => {
        const day = parseStayDate(cell.date);
        const label = [
          cell.marks.includes('open') && model.opensAt ? { text: '시작', time: time(model.opensAt), color: OPEN } : null,
          cell.marks.includes('close') && model.closesAt ? { text: '마감', time: time(model.closesAt), color: CLOSE } : null,
        ].filter(Boolean) as { text: string; time: string; color: string }[];
        // Open and close on the same day: times only, coloured, so the cell keeps its height.
        const timesOnly = label.length > 1;
        const monthLabel = day.getDate() === 1 || cell === model.weeks[0][0];
        return <div key={cell.date} data-date={cell.date} data-marks={cell.marks.join(' ') || undefined}
          className={`h-14 min-w-0 overflow-hidden rounded-lg px-0.5 py-1.5 text-xs ${cell.inRange ? 'bg-[#162660] font-bold text-white' : 'bg-white text-slate-500'}`}
          style={cell.marks.includes('open') || cell.marks.includes('close') ? { boxShadow: `inset 0 0 0 2px ${cell.marks.includes('open') ? OPEN : CLOSE}` } : undefined}>
          <span className={`block whitespace-nowrap ${monthLabel ? 'text-[11px] tracking-tight' : ''}`}>{monthLabel ? `${day.getMonth() + 1}/${day.getDate()}` : day.getDate()}</span>
          {/* Every cell is the same height (h-14). Word and time sit on separate lines: a 36px phone cell fits "마감" and "04:00" but not both. */}
          {label.map(l => <span key={l.text} className="mt-0.5 block whitespace-nowrap text-[10px] font-bold leading-tight tracking-tight" style={{ color: cell.inRange && !timesOnly ? '#fff' : l.color }}>{timesOnly ? l.time : <>{l.text}<span className="block">{l.time}</span></>}</span>)}
        </div>;
      })}
    </div>
    <p className="mt-2 text-xs text-slate-600">진한 날짜에 숙박을 예약할 수 있어요. 날짜는 그날 밤 숙박 기준이에요.{model.truncated ? ' 기간이 길어 앞부분만 그렸어요. 전체 범위는 위 문장을 확인하세요.' : ''}</p>
    {footnote && <p className="mt-2 text-xs">{footnote}</p>}
    <div className="mt-3 flex flex-wrap items-center gap-2">
      <button type="button" onClick={() => void save()} disabled={saveState === 'saving' || Boolean(saveBlockedReason)}
        className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[#162660] bg-white px-3 text-xs font-bold text-[#162660] disabled:opacity-60">
        <ImageDown className="h-4 w-4" aria-hidden="true" />{saveState === 'saving' ? '이미지 만드는 중…' : '이미지로 저장'}
      </button>
      <span className="text-xs text-slate-500">{saveBlockedReason ?? '이미지로 저장해서 크루원에게 공유하세요.'}</span>
      {saveState === 'failed' && <p role="alert" className="w-full text-xs text-red-700">이미지를 만들지 못했어요. 다시 시도해 주세요.</p>}
    </div>
  </div>;
}


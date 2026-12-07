import { CalendarPlus, Download } from 'lucide-react';
import { downloadCalendarEntry, googleCalendarUrl, type CalendarEntry } from '../lib/calendarReminder';

/**
 * "Google 캘린더에 추가" plus an .ics download for every other calendar app (Web #137).
 * `compact` is for tight rows such as the opening countdown.
 */
export default function AddToCalendar({ entry, filename, label = 'Google 캘린더에 추가', compact = false, className = '' }: {
    entry: CalendarEntry;
    filename: string;
    label?: string;
    compact?: boolean;
    className?: string;
}) {
    const size = compact ? 'min-h-9 px-2.5 text-xs' : 'min-h-10 px-3 text-xs';
    return (
        <div className={`flex flex-wrap items-center gap-1.5 ${className}`}>
            <a href={googleCalendarUrl(entry)} target="_blank" rel="noopener noreferrer"
                className={`inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white font-bold text-brand-navy hover:bg-brand-navy/5 ${size}`}>
                <CalendarPlus aria-hidden="true" className="h-3.5 w-3.5" />{label}
            </a>
            <button type="button" onClick={() => downloadCalendarEntry(entry, filename)} aria-label="다른 캘린더 앱에 추가 (.ics 파일)"
                className={`inline-flex items-center gap-1 rounded-lg font-bold text-slate-600 hover:bg-zinc-100 ${size}`}>
                <Download aria-hidden="true" className="h-3.5 w-3.5" />.ics
            </button>
        </div>
    );
}

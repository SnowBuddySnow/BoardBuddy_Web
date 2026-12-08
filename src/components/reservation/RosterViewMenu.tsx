import { useEffect, useId, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { ROSTER_SORTS, type RosterSort } from '../../lib/rosterOrder';
import { ParticipantGenderToggle } from './participantGender';

interface Props {
    sort: RosterSort;
    onSortChange: (next: RosterSort) => void;
    /** Shown only when the roster has gender data to show. */
    genderAvailable: boolean;
    showGender: boolean;
    onShowGenderChange: (next: boolean) => void;
}

/**
 * One "보기" menu for how the roster looks: the order and the 성별 표시 switch (#9).
 * Both members and managers use it, so the panel itself keeps only the names.
 */
export default function RosterViewMenu({ sort, onSortChange, genderAvailable, showGender, onShowGenderChange }: Props) {
    const [open, setOpen] = useState(false);
    const root = useRef<HTMLDivElement>(null);
    const button = useRef<HTMLButtonElement>(null);
    const panelId = useId();
    const name = useId();

    useEffect(() => {
        if (!open) return;
        const outside = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
        const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') { setOpen(false); button.current?.focus(); } };
        document.addEventListener('pointerdown', outside);
        document.addEventListener('keydown', escape);
        return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape); };
    }, [open]);

    const sortLabel = ROSTER_SORTS.find(([value]) => value === sort)?.[1] ?? '기본';
    return (
        <div ref={root} className="relative shrink-0">
            <button
                ref={button}
                type="button"
                aria-expanded={open}
                aria-controls={panelId}
                aria-label={`보기: ${sortLabel}${genderAvailable && showGender ? ', 성별 표시' : ''}`}
                onClick={() => setOpen(value => !value)}
                className="reservation-input reservation-sort inline-flex items-center gap-1 text-xs font-medium"
            >
                보기
                <ChevronDown aria-hidden="true" className={`h-4 w-4 text-zinc-600 transition-transform ${open ? 'rotate-180' : ''}`} />
            </button>
            {open && (
                <div id={panelId} className="absolute right-0 top-full z-20 mt-1 w-52 rounded-xl border border-zinc-200 bg-white p-3 shadow-lg">
                    <fieldset>
                        <legend className="mb-1.5 text-xs font-bold text-zinc-500">정렬</legend>
                        {ROSTER_SORTS.map(([value, label]) => (
                            <label key={value} className="flex min-h-9 cursor-pointer items-center gap-2 text-sm font-semibold text-zinc-800">
                                <input type="radio" name={name} value={value} checked={sort === value} onChange={() => onSortChange(value)} className="h-4 w-4 accent-[#28384e]" />
                                {label}
                            </label>
                        ))}
                    </fieldset>
                    {genderAvailable && (
                        <div className="mt-2 border-t border-zinc-100 pt-2">
                            <ParticipantGenderToggle checked={showGender} onChange={onShowGenderChange} />
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}

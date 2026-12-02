import { useCallback, useState } from 'react';
import type { ReservationBookingResponse } from '../../types/api';

type ParticipantGender = ReservationBookingResponse['participantGender'];

const SHOW_GENDER_KEY = 'boardbuddy_show_participant_gender';

/**
 * Gender is a small dot after the participant's name; names keep their usual colour and there is
 * no visible 남성/여성 label. Muted brand-palette tones, both above 3:1 against white, cream and the
 * navy-tint frame (male #36598f 7.0:1, female #9c4256 6.3:1 on white). Unknown gender shows nothing.
 * Screen readers hear ", 남성" / ", 여성" after the name, since a colour is not announced.
 */
export function ParticipantGenderMark({ gender, visible = true }: { gender: ParticipantGender; visible?: boolean }) {
    if (!visible || (gender !== 'MALE' && gender !== 'FEMALE')) return null;
    const male = gender === 'MALE';
    return (
        <>
            <span
                aria-hidden="true"
                data-gender={gender}
                className={`inline-block h-2 w-2 shrink-0 rounded-full align-middle ${male ? 'bg-gender-male' : 'bg-gender-female'}`}
            />
            <span className="sr-only">, {male ? '남성' : '여성'}</span>
        </>
    );
}

const readShowGender = (): boolean => {
    try {
        return localStorage.getItem(SHOW_GENDER_KEY) !== 'off';
    } catch {
        return true;
    }
};

/** Whether gender dots are shown; on by default and remembered on this device. */
export function useShowParticipantGender(): [boolean, (next: boolean) => void] {
    const [show, setShow] = useState(readShowGender);
    const update = useCallback((next: boolean) => {
        setShow(next);
        try {
            localStorage.setItem(SHOW_GENDER_KEY, next ? 'on' : 'off');
        } catch {
            // Storage can be unavailable (private mode); the choice then lasts for this visit.
        }
    }, []);
    return [show, update];
}

/** The 성별 표시 switch, styled like the calendar's 내 일정 switch. */
export function ParticipantGenderToggle({ checked, onChange }: { checked: boolean; onChange: (next: boolean) => void }) {
    return (
        <button
            type="button"
            role="switch"
            aria-checked={checked}
            onClick={() => onChange(!checked)}
            className="flex min-h-8 shrink-0 cursor-pointer items-center gap-2 text-xs font-bold text-zinc-600"
        >
            <span className="flex items-center gap-1" aria-hidden="true">
                <span className="h-2 w-2 rounded-full bg-gender-male" />
                <span className="h-2 w-2 rounded-full bg-gender-female" />
            </span>
            성별 표시
            <span aria-hidden="true" className={`reservation-toggle relative h-6 w-10 rounded-full p-1 ${checked ? 'is-on' : ''}`}>
                <span className={`block h-4 w-4 rounded-full bg-white shadow-sm transition-transform duration-200 ${checked ? 'translate-x-4' : 'translate-x-0'}`} />
            </span>
        </button>
    );
}

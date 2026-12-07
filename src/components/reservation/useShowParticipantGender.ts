import { useCallback, useState } from 'react';

const SHOW_GENDER_KEY = 'boardbuddy_show_participant_gender';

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

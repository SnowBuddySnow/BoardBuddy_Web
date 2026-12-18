import type { MyReservation } from '../types/api';
import { reservationState, type ReservationState } from './personalCalendar';
import { parseStayDate, validStayKey } from './stayDate';

export interface ActiveStay extends MyReservation {
    state: ReservationState;
}

/**
 * Splits a member's stays into upcoming (soonest first) and past (latest first). `today` is a
 * local `YYYY-MM-DD` key; a stay dated today counts as upcoming. Ended bookings are dropped.
 */
export function splitStays(items: MyReservation[], today: string): { upcoming: ActiveStay[]; past: ActiveStay[] } {
    const active: ActiveStay[] = [];
    for (const item of items) {
        const state = reservationState(item.status);
        const date = item.date.slice(0, 10);
        if (state && validStayKey(date)) active.push({ ...item, date, state });
    }
    active.sort((a, b) => a.date.localeCompare(b.date));
    return {
        upcoming: active.filter(stay => stay.date >= today),
        past: active.filter(stay => stay.date < today).reverse(),
    };
}

/** "12월 20일 (토)" */
export const stayDateLabel = (date: string) => {
    const day = parseStayDate(date);
    const weekday = ['일', '월', '화', '수', '목', '금', '토'][day.getDay()];
    return `${day.getMonth() + 1}월 ${day.getDate()}일 (${weekday})`;
};

export function stayStatusLabel(stay: Pick<ActiveStay, 'state' | 'waiting_order'>): string {
    if (stay.state === 'confirmed') return '예약 확정';
    if (stay.state === 'pending_approval') return '승인 대기';
    return stay.waiting_order ? `대기 ${stay.waiting_order}번` : '예약 대기';
}

export interface CancelCopy {
    action: string;
    title: string;
    body: string;
    done: string;
}

/** Cancellation wording, kept in step with the web calendar (late applications say 신청 취소). */
export function cancelCopy(state: ReservationState): CancelCopy {
    if (state === 'pending_approval') {
        return { action: '신청 취소', title: '추가 신청을 취소할까요?', body: '취소하면 운영진 검토 목록에서 사라져요.', done: '추가 신청을 취소했어요.' };
    }
    if (state === 'waiting') {
        return { action: '대기 취소', title: '예약 대기를 취소할까요?', body: '대기를 취소하면 순번이 사라져요.', done: '예약(대기)을 취소했어요.' };
    }
    return { action: '예약 취소', title: '예약을 취소할까요?', body: '예약을 취소하면 되돌릴 수 없어요.', done: '예약을 취소했어요.' };
}

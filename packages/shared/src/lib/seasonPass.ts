import type { SeasonPassSummary, StayHistoryItem } from '../services/seasonStays';

const dateLabel = (value: string) => value.slice(0, 10).replace(/-/g, '.');
const won = (value?: number) => `${(value ?? 0).toLocaleString('ko-KR')}원`;

/** The badge beside a registered pass's name. */
export const passBadge = (pass: SeasonPassSummary) =>
    pass.remainingNights == null ? '박수 제한 없음' : `추가 예약 ${pass.remainingNights}박 가능`;

/** The headline figure: the per-night fee for pay-as-you-go passes, the nights left otherwise. */
export function passHeadline(pass: SeasonPassSummary): { label: string; value: string } {
    if (pass.passType === 'PAYG') return { label: '1박 이용금', value: won(pass.perNightFeeKrw) };
    return { label: '잔여 박수', value: pass.remainingNights == null ? '무제한' : `${pass.remainingNights}박` };
}

/** One line for compact places such as the booking screen. */
export const passSummaryLine = (pass: SeasonPassSummary) =>
    `${pass.passType === 'PAYG' ? `1박 ${won(pass.perNightFeeKrw)} · ` : ''}이용 완료 ${pass.usedNights}박 · 확정 예약 ${pass.reservedNights}박`;

/** Booked nights include stays already completed: "3박 / 5박" means 3 of 5 nights are spoken for. */
export function passUsage(pass: SeasonPassSummary): { booked: number; total: number | null; ratio: number } {
    const booked = pass.usedNights + pass.reservedNights;
    const total = pass.totalNights;
    return { booked, total, ratio: total ? Math.min(1, booked / total) : 0 };
}

export function passFootnote(pass: SeasonPassSummary): string {
    return `${pass.endsOn ? `${dateLabel(pass.endsOn)}까지 사용할 수 있어요. ` : ''}${pass.passType === 'PAYG'
        ? '방문형 이용권도 날짜별 정원에 따라 대기할 수 있어요.'
        : '대기는 차감하지 않으며, 잔여 박수가 없으면 승격이 보류돼요.'}`;
}

export const NO_PASS_MESSAGE = '아직 등록된 이용권이 없어요. 운영진에게 이용권 등록을 요청해 주세요.';

export function stayHistoryStatus(item: Pick<StayHistoryItem, 'completed' | 'status'>): { label: string; tone: 'done' | 'waiting' | 'booked' | 'cancelled' } {
    if (item.completed) return { label: '이용 완료', tone: 'done' };
    if (item.status === 'WAITING') return { label: '대기', tone: 'waiting' };
    if (item.status === 'CONFIRMED') return { label: '확정', tone: 'booked' };
    if (item.status === 'PENDING_APPROVAL') return { label: '승인 대기', tone: 'waiting' };
    if (item.status === 'REJECTED') return { label: '반려', tone: 'cancelled' };
    if (item.status === 'CANCELED' || item.status === 'CANCELLED') return { label: '취소', tone: 'cancelled' };
    // A status this app does not know yet (a newer server): say nothing wrong about it.
    return { label: '상태 확인 필요', tone: 'cancelled' };
}

export const stayHistoryDate = (item: Pick<StayHistoryItem, 'date'>) => dateLabel(item.date);

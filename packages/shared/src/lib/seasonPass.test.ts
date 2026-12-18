import { describe, expect, it } from 'vitest';
import type { SeasonPassSummary } from '../services/seasonStays';
import { passBadge, passFootnote, passHeadline, passSummaryLine, passUsage, stayHistoryStatus } from './seasonPass';

const pass = (extra: Partial<SeasonPassSummary> = {}): SeasonPassSummary => ({
    registered: true, name: '시즌 5박권', startsOn: '2026-10-01', endsOn: '2027-03-31',
    totalNights: 5, usedNights: 1, reservedNights: 2, remainingNights: 2, passType: 'ALLOWANCE', ...extra,
});

describe('seasonPass', () => {
    it('describes an allowance pass', () => {
        expect(passBadge(pass())).toBe('추가 예약 2박 가능');
        expect(passHeadline(pass())).toEqual({ label: '잔여 박수', value: '2박' });
        expect(passUsage(pass())).toEqual({ booked: 3, total: 5, ratio: 0.6 });
        expect(passFootnote(pass())).toBe('2027.03.31까지 사용할 수 있어요. 대기는 차감하지 않으며, 잔여 박수가 없으면 승격이 보류돼요.');
    });

    it('describes unlimited and pay-as-you-go passes', () => {
        expect(passBadge(pass({ remainingNights: null, totalNights: null }))).toBe('박수 제한 없음');
        expect(passHeadline(pass({ remainingNights: null }))).toEqual({ label: '잔여 박수', value: '무제한' });
        expect(passUsage(pass({ totalNights: null })).ratio).toBe(0);
        const payg = pass({ passType: 'PAYG', perNightFeeKrw: 15000, endsOn: null });
        expect(passHeadline(payg)).toEqual({ label: '1박 이용금', value: '15,000원' });
        expect(passSummaryLine(payg)).toBe('1박 15,000원 · 이용 완료 1박 · 확정 예약 2박');
        expect(passFootnote(payg)).toBe('방문형 이용권도 날짜별 정원에 따라 대기할 수 있어요.');
    });

    it('labels stay history', () => {
        expect(stayHistoryStatus({ completed: true, status: 'CONFIRMED' }).label).toBe('이용 완료');
        expect(stayHistoryStatus({ completed: false, status: 'WAITING' }).label).toBe('대기');
        expect(stayHistoryStatus({ completed: false, status: 'CONFIRMED' }).label).toBe('확정');
        expect(stayHistoryStatus({ completed: false, status: 'CANCELED' }).label).toBe('취소');
        expect(stayHistoryStatus({ completed: false, status: 'PENDING_APPROVAL' })).toEqual({ label: '승인 대기', tone: 'waiting' });
        expect(stayHistoryStatus({ completed: false, status: 'REJECTED' }).label).toBe('반려');
        expect(stayHistoryStatus({ completed: false, status: 'SOMETHING_NEW' }).label).toBe('상태 확인 필요');
    });
});

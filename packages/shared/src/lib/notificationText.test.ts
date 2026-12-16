import { describe, expect, it } from 'vitest';
import { displayBody, displayTitle } from './notificationText';

describe('notification wording', () => {
    const stayDay = { title: '오늘은 시즌방 숙박일이에요', contextDate: '2026-12-04' };

    it('keeps "오늘" only on the stay day itself', () => {
        expect(displayTitle(stayDay, '2026-12-04')).toBe('오늘은 시즌방 숙박일이에요');
        expect(displayTitle(stayDay, '2026-12-06')).toBe('12월 4일 숙박일 안내');
        expect(displayTitle({ title: '대기 중인 예약이 확정됐어요', contextDate: '2026-12-04' }, '2026-12-06')).toBe('대기 중인 예약이 확정됐어요');
        expect(displayTitle({ title: stayDay.title, contextDate: null }, '2026-12-06')).toBe(stayDay.title);
    });

    it('names a crew once when the house is already named after it', () => {
        expect(displayBody('스노버디 시즌방 (스노버디) · 12월 4일 숙박 예약을 확인해 주세요.')).toBe('스노버디 시즌방 · 12월 4일 숙박 예약을 확인해 주세요.');
        expect(displayBody('공동 시즌방 (스노버디) · 12월 4일 숙박 예약을 확인해 주세요.')).toBe('공동 시즌방 (스노버디) · 12월 4일 숙박 예약을 확인해 주세요.');
        expect(displayBody('크루 공지예요.')).toBe('크루 공지예요.');
    });
});

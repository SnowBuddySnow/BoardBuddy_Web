import { describe, expect, it } from 'vitest';
import { buildBookingWindowCalendar, cutoffFor } from './bookingWindowCalendar';
import { bookingWindowSummary } from './bookingWindowCalendar';

const stayRule = { mode: 'STAY_DATE' as const, dayOffset: 0, dayOfWeek: 'FRIDAY' as const, time: '04:00' };

describe('cutoffFor', () => {
  it('applies the stay-date offset', () => {
    expect(cutoffFor('2026-12-15', stayRule)).toBe('2026-12-15T04:00');
    expect(cutoffFor('2026-12-15', { ...stayRule, dayOffset: -7, time: '22:00:00' })).toBe('2026-12-08T22:00');
  });
  it('uses the weekday of the week before the stay week', () => {
    // 12/14(월)~12/20(일) 숙박은 전주 금요일 12/11에 마감
    for (const night of ['2026-12-14', '2026-12-20']) {
      expect(cutoffFor(night, { ...stayRule, mode: 'BOOKING_PERIOD', time: '20:00' })).toBe('2026-12-11T20:00');
    }
  });
});

describe('buildBookingWindowCalendar', () => {
  const range = { opensAt: '2026-12-02T20:00:00', startsOn: '2026-12-09', endsOn: '2026-12-15' };
  it('marks start, bookable nights and both kinds of end', () => {
    const model = buildBookingWindowCalendar(range, { ...stayRule, dayOffset: -1, time: '22:00' });
    const cells = model.weeks.flat();
    expect(cells[0].date).toBe('2026-11-30');
    expect(cells.find(c => c.date === '2026-12-02')!.marks).toEqual(['open']);
    expect(cells.find(c => c.date === '2026-12-15')!.marks).toEqual(['last']);
    expect(cells.find(c => c.date === '2026-12-14')!.marks).toEqual(['close']);
    expect(cells.filter(c => c.inRange).map(c => c.date)).toEqual(['2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14', '2026-12-15']);
    expect(model.truncated).toBe(false);
    expect(bookingWindowSummary(model)).toEqual([
      expect.stringContaining('예약 시작'),
      expect.stringContaining('예약 가능 일자'),
      expect.stringMatching(/예약 끝 .*숙박까지$/),
      expect.stringMatching(/^취소 마감 .*22:00$/),
    ]);
  });
  it('says sign-up closes too when the cutoff is shared with the booking period', () => {
    const model = buildBookingWindowCalendar(range, { ...stayRule, mode: 'BOOKING_PERIOD', time: '20:00' });
    expect(bookingWindowSummary(model)[3]).toContain('신청·취소 마감');
  });
  it('draws a cutoff that falls before the first night even when booking is always open', () => {
    for (const mode of ['PREVIOUS_WEEK', 'BOOKING_PERIOD'] as const) {
      const model = buildBookingWindowCalendar({ opensAt: null, startsOn: '2026-12-14', endsOn: '2026-12-20' }, { ...stayRule, mode, time: '20:00' });
      expect(model.closesAt).toBe('2026-12-11T20:00');
      expect(model.weeks[0][0].date).toBe('2026-12-07');
      expect(model.weeks.flat().find(c => c.date === '2026-12-11')!.marks).toEqual(['close']);
      expect(model.truncated).toBe(false);
    }
  });
  it('handles always-open, unlimited windows and caps long ranges', () => {
    const open = buildBookingWindowCalendar({ opensAt: null, startsOn: '2026-12-09', endsOn: null }, stayRule);
    expect(open.closesAt).toBeNull();
    expect(open.truncated).toBe(true);
    expect(bookingWindowSummary(open)).toEqual(['예약 시작 매일 상시', expect.stringContaining('이후 제한 없음')]);
    const long = buildBookingWindowCalendar({ opensAt: null, startsOn: '2026-12-01', endsOn: '2027-03-31' }, stayRule);
    expect(long.weeks).toHaveLength(6);
    expect(long.truncated).toBe(true);
  });
});

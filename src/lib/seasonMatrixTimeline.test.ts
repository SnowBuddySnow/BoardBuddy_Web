import { describe, expect, it } from 'vitest';
import { addStayDays, weekStartKey } from './stayDate';
import { matrixChunks, mergeSeasonMatrices } from './seasonMatrixTimeline';
import type { SeasonHouseMatrixView } from '../services/seasonHouseMatrix';
const chunk = (from: string, length: number): SeasonHouseMatrixView => ({ crewId: 17, crewName: '테스트', from, to: addStayDays(from, length - 1), days: Array.from({ length }, (_, i) => ({ date: addStayDays(from, i) })), members: [{ membershipId: 1, name: '가', cells: { [from]: { reservationId: 1 } } }], guests: [], internalEvents: [{ eventId: 3 }], policy: {} } as unknown as SeasonHouseMatrixView);
describe('continuous matrix boundaries', () => {
  it('uses bounded inclusive chunks without gaps over year and leap-day boundaries', () => {
    for (const [from, to] of [['2026-12-20', '2027-03-02'], ['2028-02-01', '2028-03-31']]) {
      const parts = matrixChunks(from, to);
      expect(parts[0].from).toBe(from); expect(parts[parts.length - 1].to).toBe(to);
      for (let i = 0; i < parts.length; i++) { expect(parts[i].to <= addStayDays(parts[i].from, 41)).toBe(true); if (i) expect(parts[i].from).toBe(addStayDays(parts[i - 1].to, 1)); }
    }
    expect(weekStartKey('2026-12-01', 1)).toBe('2026-11-30');
    expect(weekStartKey('2026-12-01', 0)).toBe('2026-11-29');
  });
  it('deduplicates rows/events/dates while retaining cells from both sides of a month', () => {
    const result = mergeSeasonMatrices([chunk('2026-11-30', 3), chunk('2026-12-01', 4)]);
    expect(result.days.map(d => d.date)).toEqual(['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04']);
    expect(result.members).toHaveLength(1); expect(Object.keys(result.members[0].cells)).toEqual(['2026-11-30', '2026-12-01']);
    expect(result.internalEvents).toHaveLength(1);
  });
});

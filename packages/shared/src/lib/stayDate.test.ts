import { expect, it } from 'vitest';
import { addStayDays, kstDateKey, parseStayDate, stayKey, validStayKey, weekStartKey } from './stayDate';
it('keeps overnight date keys through leap days and year boundaries',()=>{
 expect(addStayDays('2028-02-28',1)).toBe('2028-02-29');
 expect(addStayDays('2028-02-29',1)).toBe('2028-03-01');
 expect(addStayDays('2026-12-31',1)).toBe('2027-01-01');
 expect(stayKey(parseStayDate('2027-01-01'))).toBe('2027-01-01');
});
it('rejects rolled-over or malformed date links',()=>{
 for(const value of ['2027-02-29','2026-13-01','2026-11-31','2026-1-01','bad',null])expect(validStayKey(value)).toBe(false);
 expect(validStayKey('2028-02-29')).toBe(true);
});
it('keeps complete weeks across months and the season boundary',()=>{
 expect(weekStartKey('2026-12-01',1)).toBe('2026-11-30');
 expect(weekStartKey('2027-01-01',0)).toBe('2026-12-27');
 expect(weekStartKey('2026-10-01',1)).toBe('2026-09-28');
});
it('reads today on the Korean calendar from any instant',()=>{
 // 14:59 UTC is 23:59 in Seoul and 06:59 in California, the same calendar day in both.
 expect(kstDateKey(Date.parse('2026-12-16T14:59:59Z'))).toBe('2026-12-16');
 // One second later Korea reaches December 17 while California is still on December 16.
 expect(kstDateKey(Date.parse('2026-12-16T15:00:00Z'))).toBe('2026-12-17');
 expect(kstDateKey(Date.parse('2026-12-31T15:00:00Z'))).toBe('2027-01-01');
 expect(kstDateKey(Date.parse('2027-03-31T15:00:00Z'))).toBe('2027-04-01');
});

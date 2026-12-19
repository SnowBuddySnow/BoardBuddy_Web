// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { consumeAccountEntry, consumeStayEntry, rememberStayEntry } from './stayNavigationIntent';
afterEach(()=>{sessionStorage.clear();vi.useRealTimers();});
it('restores a protected overnight link once after authentication',()=>{
 rememberStayEntry('my_reservations','2027-01-12');
 expect(consumeStayEntry()).toEqual({view:'my_reservations',date:'2027-01-12'});
 expect(consumeStayEntry()).toBeNull();
});
it('does not restore invalid, unrelated or expired navigation',()=>{
 rememberStayEntry('crew_permissions','2027-01-12');expect(consumeStayEntry()).toBeNull();
 rememberStayEntry('my_reservations','2027-02-29');expect(consumeStayEntry()).toBeNull();
 vi.useFakeTimers();vi.setSystemTime(new Date('2026-11-30T00:00:00Z'));rememberStayEntry('season_calendar','2027-01-12');
 vi.advanceTimersByTime(31*60_000);expect(consumeStayEntry()).toBeNull();
});
it('restores an account screen opened from the app once, without a date',()=>{
 rememberStayEntry('account_info',null);
 expect(consumeStayEntry()).toBeNull();
 expect(consumeAccountEntry()).toBe('account_info');
 expect(consumeAccountEntry()).toBeNull();
 rememberStayEntry('crew_permissions',null);expect(consumeAccountEntry()).toBeNull();
 // Operator notification destinations from the app resume too; each screen checks permissions itself.
 for (const view of ['operations_center','season_house_settings','onboarding']) { rememberStayEntry(view,null); expect(consumeAccountEntry()).toBe(view); }
 vi.useFakeTimers();vi.setSystemTime(new Date('2026-11-30T00:00:00Z'));rememberStayEntry('search_crew',null);
 vi.advanceTimersByTime(31*60_000);expect(consumeAccountEntry()).toBeNull();
});

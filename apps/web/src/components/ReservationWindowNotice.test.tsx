// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import ReservationWindowNotice from './ReservationWindowNotice';

let container: HTMLDivElement, root: ReturnType<typeof createRoot>;
beforeEach(() => { vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true); container = document.createElement('div'); document.body.append(container); root = createRoot(container); });
afterEach(async () => { await act(async () => root.unmount()); container.remove(); vi.unstubAllGlobals(); });

it.each([
  [{ bookable: true, bookingMode: 'REGULAR' as const }, ''],
  [{ bookable: true, bookingMode: 'LATE_AUTO' as const }, '바로 확정되며, 취소는 운영진에게 문의해 주세요.'],
  [{ bookable: true, bookingMode: 'LATE_REVIEW' as const }, '운영진이 승인하면 확정돼요.'],
  [{ bookable: false, unavailableReason: 'LATE_CAPACITY_FULL' }, '마감 후 남은 자리가 모두 찼어요.'],
  [{ bookable: false, unavailableReason: 'SAME_DAY_BOOKING_CLOSED' }, '숙박 당일에는 추가 신청을 받지 않아요.'],
])('explains post-deadline availability %#', async (value, copy) => {
  await act(async () => root.render(<ReservationWindowNotice value={value} />));
  if (copy) expect(container.textContent).toContain(copy);
  else expect(container.textContent).toBe('');
  expect(container.textContent).not.toContain('오픈 일정을 확인');
  expect(container.textContent).not.toMatch(/LATE_|KST/);
});

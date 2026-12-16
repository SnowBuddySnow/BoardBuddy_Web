// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { beforeEach, afterEach, expect, it, vi } from 'vitest';
const api = vi.hoisted(() => ({ get: vi.fn(), preview: vi.fn(), save: vi.fn() }));
vi.mock('@boardbuddy/shared/services/seasonHouseMatrix', () => ({ getSeasonHousePolicy: api.get, previewSeasonHousePolicy: api.preview, updateSeasonHousePolicy: api.save }));
import SeasonHousePolicySettings from './SeasonHousePolicySettings';
let container: HTMLDivElement, root: ReturnType<typeof createRoot>;
const policy = { active: true, dailyCapacity: 12, capacityLimited: true, teachingEnabled: false, openDayOfWeek: 'WEDNESDAY', openTimeKst: '20:00:00', openOffsetDays: 7, bookingWindowDays: 7, cancelCutoffDayOffset: -7, cancelCutoffTimeKst: '22:00:00', guestEnabled: true, guestApprovalMode: 'INVITE_REQUIRED', guestDailyCapacity: 0, guestPerNightFeeKrw: 0 };
const preview = { active: true, current: { opensAt: '2026-11-25T20:00:00', startsOn: '2026-12-02', endsOn: '2026-12-08' }, next: { opensAt: '2026-12-02T20:00:00', startsOn: '2026-12-09', endsOn: '2026-12-15' }, exampleCancelCutoffAt: '2026-12-02T22:00:00' };
beforeEach(() => { vi.resetAllMocks(); vi.useFakeTimers(); vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true); api.get.mockResolvedValue(policy); api.preview.mockResolvedValue(preview); container = document.createElement('div'); document.body.append(container); root = createRoot(container); });
afterEach(async () => { await act(async () => root.unmount()); container.remove(); vi.useRealTimers(); vi.unstubAllGlobals(); });
const input = async (label: string, value: string) => { const field = container.querySelector<HTMLInputElement>(`[aria-label="${label}"]`)!; await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field, value); field.dispatchEvent(new Event('input', { bubbles: true })); }); };
const tick = async () => { await act(async () => vi.advanceTimersByTimeAsync(300)); };
it('shows the server date example and preserves all supported cancellation values and explicit guest zero', async () => {
  await act(async () => root.render(<SeasonHousePolicySettings crewId={17} onBack={vi.fn()} />)); await tick();
  expect(container.querySelector<HTMLSelectElement>('[aria-label="취소 마감 기준일"]')!.value).toBe('-7');
  expect(container.querySelector<HTMLInputElement>('[aria-label="일일 게스트 수"]')!.value).toBe('0');
  expect(container.textContent).toContain('한국 시간'); expect(container.textContent).not.toContain('KST');
  expect(container.textContent).toContain('예약 시작'); expect(container.textContent).toContain('예약 가능 일자'); expect(container.textContent).toContain('예약 끝'); expect(container.textContent).not.toMatch(/[ABC] · /);
  expect([...container.querySelectorAll('button')].some(b => b.textContent?.includes('이미지로 저장'))).toBe(true);
  expect(api.preview).toHaveBeenCalledWith(17, expect.objectContaining({ windowCountVersion: 2, bookingWindowDays: 7, guestDailyCapacity: 0, clearGuestDailyCapacity: false }));
});
it('only lets a saved schedule be shared as an image', async () => {
  await act(async () => root.render(<SeasonHousePolicySettings crewId={17} onBack={vi.fn()} />)); await tick();
  const saveImage = () => [...container.querySelectorAll('button')].find(b => b.textContent?.includes('이미지로 저장'))!;
  expect(saveImage().disabled).toBe(false);
  await input('첫 숙박일까지의 일수', '19'); await tick();
  expect(saveImage().disabled).toBe(true);
  expect(container.textContent).toContain('설정을 저장한 뒤 이미지로 공유할 수 있어요.');
});
it('keeps unsaved inputs after preview failure and retry without fetching saved values again', async () => {
  await act(async () => root.render(<SeasonHousePolicySettings crewId={17} onBack={vi.fn()} />)); await tick();
  api.preview.mockRejectedValueOnce(new Error('offline')); await input('첫 숙박일까지의 일수', '19'); await tick();
  expect(container.textContent).toContain('날짜 예시를 계산하지 못했습니다.');
  const retry = [...container.querySelectorAll('button')].find(x => x.textContent === '다시 계산')!;
  await act(async () => retry.click()); await tick();
  expect(api.get).toHaveBeenCalledTimes(1); expect(container.querySelector<HTMLInputElement>('[aria-label="첫 숙박일까지의 일수"]')!.value).toBe('19');
});
it('saves the exact draft, revisits the persisted value and cancels subsequent edits', async () => {
  const stored = { ...policy, openOffsetDays: 19 }; api.save.mockResolvedValue(stored);
  await act(async () => root.render(<SeasonHousePolicySettings crewId={17} onBack={vi.fn()} />)); await tick(); await input('첫 숙박일까지의 일수', '19');
  await act(async () => [...container.querySelectorAll('button')].find(x => x.textContent === '설정 저장')!.click());
  expect(api.save).toHaveBeenCalledWith(17, expect.objectContaining({ openOffsetDays: 19, cancelCutoffDayOffset: -7, bookingWindowDays: 7 }));
  await act(async () => root.unmount()); root = createRoot(container); api.get.mockResolvedValue(stored);
  await act(async () => root.render(<SeasonHousePolicySettings crewId={17} onBack={vi.fn()} />)); await tick();
  expect(container.querySelector<HTMLInputElement>('[aria-label="첫 숙박일까지의 일수"]')!.value).toBe('19');
  await input('첫 숙박일까지의 일수', '25'); await act(async () => [...container.querySelectorAll('button')].find(x => x.textContent === '변경 취소')!.click());
  expect(container.querySelector<HTMLInputElement>('[aria-label="첫 숙박일까지의 일수"]')!.value).toBe('19');
});
const select = async (label: string, value: string) => {
  const field = container.querySelector<HTMLSelectElement>(`[aria-label="${label}"]`)!;
  await act(async () => { field.value = value; field.dispatchEvent(new Event('change', { bubbles: true })); });
};
it('previews and saves a shared Friday cutoff then reloads and switches back without losing the daily offset', async () => {
  api.preview.mockResolvedValue({ ...preview,
    next: { opensAt: '2026-12-06T20:00:00', startsOn: '2026-12-14', endsOn: '2026-12-20' },
    exampleCancelCutoffAt: '2026-12-11T23:59:00' });
  await act(async () => root.render(<SeasonHousePolicySettings crewId={17} onBack={vi.fn()} />)); await tick();
  expect(container.querySelector<HTMLSelectElement>('[aria-label="취소 마감 방식"]')!.value).toBe('STAY_DATE');
  await select('취소 마감 방식', 'PREVIOUS_WEEK');
  await input('취소 마감 시각', '23:59');
  await tick();
  expect(container.querySelector('[aria-label="취소 마감 기준일"]')).toBeNull();
  expect(container.querySelector<HTMLSelectElement>('[aria-label="취소 마감 요일"]')!.value).toBe('FRIDAY');
  expect(container.textContent).toContain('월요일~일요일');
  expect(container.textContent).toContain('12/11(금)');
  expect(container.textContent).toContain('23:59');
  expect(api.preview).toHaveBeenLastCalledWith(17, expect.objectContaining({ cancelCutoffMode: 'PREVIOUS_WEEK', cancelCutoffDayOfWeek: 'FRIDAY', cancelCutoffTimeKst: '23:59' }));
  const stored = { ...policy, cancelCutoffMode: 'PREVIOUS_WEEK', cancelCutoffDayOfWeek: 'FRIDAY', cancelCutoffTimeKst: '23:59:00' };
  api.save.mockResolvedValue(stored);
  await act(async () => [...container.querySelectorAll('button')].find(x => x.textContent === '설정 저장')!.click());
  expect(api.save).toHaveBeenLastCalledWith(17, expect.objectContaining({ cancelCutoffMode: 'PREVIOUS_WEEK', cancelCutoffDayOfWeek: 'FRIDAY' }));
  await act(async () => root.unmount()); root = createRoot(container); api.get.mockResolvedValue(stored);
  await act(async () => root.render(<SeasonHousePolicySettings crewId={17} onBack={vi.fn()} />)); await tick();
  expect(container.querySelector<HTMLSelectElement>('[aria-label="취소 마감 방식"]')!.value).toBe('PREVIOUS_WEEK');
  await select('취소 마감 요일', 'SUNDAY'); await tick();
  expect(api.preview).toHaveBeenLastCalledWith(17, expect.objectContaining({ cancelCutoffDayOfWeek: 'SUNDAY' }));
  await select('취소 마감 방식', 'STAY_DATE');
  expect(container.querySelector<HTMLSelectElement>('[aria-label="취소 마감 기준일"]')!.value).toBe('-7');
  api.save.mockResolvedValue({ ...stored, cancelCutoffMode: 'STAY_DATE', cancelCutoffDayOfWeek: 'SUNDAY' });
  await act(async () => [...container.querySelectorAll('button')].find(x => x.textContent === '설정 저장')!.click());
  expect(api.save).toHaveBeenLastCalledWith(17, expect.objectContaining({ cancelCutoffMode: 'STAY_DATE', cancelCutoffDayOffset: -7 }));
});

it('saves and reloads matching booking and cancellation periods while keeping the original day offset', async () => {
  api.preview.mockResolvedValue({ ...preview, exampleCancelCutoffAt: '2026-12-11T20:00:00' });
  const stored = { ...policy, cancelCutoffMode: 'BOOKING_PERIOD', cancelCutoffDayOfWeek: 'FRIDAY' };
  api.save.mockResolvedValue(stored);
  await act(async () => root.render(<SeasonHousePolicySettings crewId={17} onBack={vi.fn()} />));
  await select('취소 마감 방식', 'BOOKING_PERIOD'); await tick();
  expect(container.textContent).toContain('별도 취소 일수 제한 없이');
  expect(container.textContent).toContain('신규 신청과 취소가 함께 마감됩니다.');
  expect(container.textContent).toContain('첫 숙박의 신청·취소 마감:');
  await act(async () => [...container.querySelectorAll('button')].find(x => x.textContent === '설정 저장')!.click());
  expect(api.save).toHaveBeenLastCalledWith(17, expect.objectContaining({ cancelCutoffMode: 'BOOKING_PERIOD', cancelCutoffDayOfWeek: 'FRIDAY', cancelCutoffDayOffset: -7 }));
  await act(async () => root.unmount()); root = createRoot(container); api.get.mockResolvedValue(stored);
  await act(async () => root.render(<SeasonHousePolicySettings crewId={17} onBack={vi.fn()} />));
  expect(container.querySelector<HTMLSelectElement>('[aria-label="취소 마감 방식"]')!.value).toBe('BOOKING_PERIOD');
  await select('취소 마감 방식', 'STAY_DATE');
  expect(container.querySelector<HTMLSelectElement>('[aria-label="취소 마감 기준일"]')!.value).toBe('-7');
});
it('opens and closes booking at once without saving the rest of the form', async () => {
  api.save.mockResolvedValue({ ...policy, active: false, version: (policy as { version?: number }).version });
  const confirm = vi.spyOn(window, 'confirm');
  await act(async () => root.render(<SeasonHousePolicySettings crewId={17} onBack={vi.fn()} />)); await tick();
  await input('첫 숙박일까지의 일수', '19');
  await act(async () => [...container.querySelectorAll('button')].find(x => x.textContent === '예약 닫기')!.click());
  // Closing asks in the in-app dialog, not the browser's own confirm.
  expect(confirm).not.toHaveBeenCalled();
  expect(api.save).not.toHaveBeenCalled();
  const dialog = document.body.querySelector('[role="alertdialog"]')!;
  expect(dialog.textContent).toContain('예약을 닫을까요?');
  await act(async () => [...dialog.querySelectorAll('button')].find(x => x.textContent === '예약 닫기')!.click());
  expect(api.save).toHaveBeenCalledWith(17, expect.not.objectContaining({ openOffsetDays: 19 }));
  expect(api.save).toHaveBeenCalledWith(17, expect.objectContaining({ active: false }));
  // The unsaved rule edit survives the switch and is still counted.
  expect(container.querySelector<HTMLInputElement>('[aria-label="첫 숙박일까지의 일수"]')!.value).toBe('19');
  expect(container.textContent).toContain('1개 변경됨');
  expect([...container.querySelectorAll('button')].some(x => x.textContent === '예약 열기')).toBe(true);
});

// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
const api = vi.hoisted(() => ({ get: vi.fn(), preview: vi.fn(), save: vi.fn() }));
const flagState = vi.hoisted(() => ({ flags: {} as Record<string, boolean> }));
vi.mock('@boardbuddy/shared/services/seasonHouseMatrix', () => ({ getSeasonHousePolicy: api.get, previewSeasonHousePolicy: api.preview, updateSeasonHousePolicy: api.save }));
vi.mock('../hooks/useFeatureFlags', () => ({ useFeatureFlags: () => flagState.flags }));
import SeasonHousePolicySettings from './SeasonHousePolicySettings';

let container: HTMLDivElement, root: ReturnType<typeof createRoot>;
const policy = { version: 4, active: true, dailyCapacity: 12, capacityLimited: true, teachingEnabled: false, openDayOfWeek: 'SUNDAY', openTimeKst: '20:00:00', openOffsetDays: 8, bookingWindowDays: 7, cancelCutoffMode: 'BOOKING_PERIOD', cancelCutoffDayOfWeek: 'FRIDAY', cancelCutoffDayOffset: 0, cancelCutoffTimeKst: '23:59:00', guestEnabled: true, guestApprovalMode: 'INVITE_REQUIRED', guestDailyCapacity: null, guestPerNightFeeKrw: 0 };
const preview = { active: true, current: { opensAt: '2026-12-06T20:00:00', startsOn: '2026-12-14', endsOn: '2026-12-20' }, next: { opensAt: '2026-12-13T20:00:00', startsOn: '2026-12-21', endsOn: '2026-12-27' }, exampleCancelCutoffAt: '2026-12-18T23:59:00' };
beforeEach(() => { vi.resetAllMocks(); vi.useFakeTimers(); vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true); flagState.flags = { 'season-late-application': true }; api.get.mockResolvedValue(policy); api.preview.mockResolvedValue(preview); container = document.createElement('div'); document.body.append(container); root = createRoot(container); });
afterEach(async () => { await act(async () => root.unmount()); container.remove(); vi.useRealTimers(); vi.unstubAllGlobals(); });
const tick = async () => { await act(async () => vi.advanceTimersByTimeAsync(300)); };
const render = async () => { await act(async () => root.render(<SeasonHousePolicySettings crewId={17} onBack={vi.fn()} />)); await tick(); };
const labelled = (text: string) => [...container.querySelectorAll('label')].find(label => label.textContent?.includes(text))!.querySelector('input')!;

it('hides the late application settings while the release flag is off and never sends them', async () => {
  flagState.flags = {};
  api.save.mockResolvedValue(policy);
  await render();
  expect(container.textContent).not.toContain('마감 후 잔여석 추가 신청');
  const capacity = container.querySelector<HTMLInputElement>('[aria-label="일일 정원"]')!;
  await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(capacity, '10'); capacity.dispatchEvent(new Event('input', { bubbles: true })); });
  await act(async () => [...container.querySelectorAll('button')].find(x => x.textContent === '설정 저장')!.click());
  expect(api.save.mock.calls[0][1]).not.toHaveProperty('lateApplicationEnabled');
});

it('turns on review-based late applications with a same-day block and explains guarantees', async () => {
  api.save.mockImplementation(async (_crew, payload) => ({ ...policy, ...payload, version: 5 }));
  await render();
  expect(container.textContent).toContain('마감 후 잔여석 추가 신청');
  expect(container.textContent).toContain('크루별 보장 인원과 관계없이');
  await act(async () => labelled('마감 후 빈자리가 남으면 신청 계속 받기').click());
  await act(async () => labelled('운영진 검토 후 승인').click());
  await act(async () => labelled('숙박 당일에는 추가 신청 받지 않기').click());
  expect(container.textContent).toContain('승인 전에는 자리를 잡아두지 않아요.');
  await act(async () => [...container.querySelectorAll('button')].find(x => x.textContent === '설정 저장')!.click());
  expect(api.save).toHaveBeenCalledWith(17, expect.objectContaining({ lateApplicationEnabled: true, lateApplicationApprovalMode: 'MANAGER_APPROVAL', lateApplicationSameDayBlocked: true, expectedVersion: 4 }));
  expect(container.textContent).not.toMatch(/MANAGER_APPROVAL|AUTO_APPROVE|KST/);
});

it('warns that always-open houses without a booking deadline are unaffected', async () => {
  api.get.mockResolvedValue({ ...policy, openDayOfWeek: null, openTimeKst: null, cancelCutoffMode: 'STAY_DATE', lateApplicationEnabled: true });
  await render();
  expect(container.textContent).toContain('신청 마감이 따로 없어서, 이 설정이 적용되지 않아요.');
});

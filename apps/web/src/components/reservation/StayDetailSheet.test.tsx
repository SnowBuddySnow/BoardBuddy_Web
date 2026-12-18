// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
const api = vi.hoisted(() => ({ update: vi.fn(), charge: vi.fn() }));
vi.mock('../../services/crew', () => ({ updateReservationManagement: api.update }));
vi.mock('@boardbuddy/shared/services/seasonHouseMatrix', () => ({ upsertStayCharge: api.charge }));
import StayDetailSheet, { type StayDetailSheetProps } from './StayDetailSheet';

let root: ReturnType<typeof createRoot>, container: HTMLDivElement;
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

const render = async (props: Partial<StayDetailSheetProps> = {}) => {
  const onSaved = vi.fn();
  await act(async () => root.render(
    <StayDetailSheet crewId={17} reservationId={77} name="테스트 부원" date="2026-11-15" status="CONFIRMED"
      settlement={null} canManage onSaved={onSaved} onClose={vi.fn()} {...props} />,
  ));
  return onSaved;
};
const button = (text: string) => Array.from(container.querySelectorAll('button')).find(node => node.textContent === text);
const type = async (el: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement, value: string) => act(async () => {
  const proto = Object.getPrototypeOf(el);
  Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, value);
  el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
});

it('opens as a modal dialog over the whole app and shows completion as a state, not an action', async () => {
  await render({ stayCompleted: true });
  const dialog = container.querySelector('dialog')!;
  expect(dialog.open).toBe(true);
  expect(dialog.textContent).toContain('이용 완료');
  expect(dialog.textContent).not.toMatch(/이용 완료 확인|숙박 완료 처리/);
});

it('treats a stay without an amount as nothing to collect until a manager enters one', async () => {
  await render();
  expect(container.querySelector('select')).toBeNull();
  expect(container.textContent).toContain('받을 이용금이 없는 숙박이에요.');
  expect(container.textContent).not.toContain('청구');
  await act(async () => button('이용금 입력')!.click());
  expect(container.querySelector('select[aria-label="입금 상태"]')).not.toBeNull();
});

it('keeps a payment draft after a failure and sends the change with a concurrency check on retry', async () => {
  const onSaved = await render({ guest: true, settlement: { amountKrw: 15000, paymentStatus: 'UNPAID', updatedAt: '2026-11-15T00:00:00' } });
  api.charge.mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({ amountKrw: 15000, paymentStatus: 'PAID', updatedAt: '2026-11-15T01:00:00', depositorName: null, note: null });
  const select = container.querySelector<HTMLSelectElement>('select[aria-label="입금 상태"]')!;
  await type(select, 'PAID');
  await act(async () => button('관리 정보 저장')!.click());
  expect(select.value).toBe('PAID');
  expect(onSaved).not.toHaveBeenCalled();
  await act(async () => button('관리 정보 저장')!.click());
  expect(api.charge).toHaveBeenLastCalledWith(17, expect.objectContaining({ reservationId: 77, paymentStatus: 'PAID', checkExpectedPaymentStatus: true, expectedPaymentStatus: 'UNPAID', expectedUpdatedAt: '2026-11-15T00:00:00' }));
  expect(api.update).not.toHaveBeenCalled();
  expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ settlementStatus: 'PAID', settlementUpdatedAt: '2026-11-15T01:00:00' }));
});

it('saves only the memo when only the memo changed', async () => {
  const onSaved = await render();
  api.update.mockResolvedValue({ reservationId: 77, paymentStatus: null, managerMemo: '체크인 확인' });
  await type(container.querySelector('textarea')!, '체크인 확인');
  await act(async () => button('관리 정보 저장')!.click());
  expect(api.charge).not.toHaveBeenCalled();
  expect(api.update).toHaveBeenCalledWith(17, 77, null, '체크인 확인', '');
  expect(onSaved).toHaveBeenCalledWith({ managerMemo: '체크인 확인' });
});

it('cancels a reservation memo edit and keeps failed text available for retry', async () => {
  await render({ managerMemo: '기존 예약 메모' });
  await type(container.querySelector('textarea')!, '취소할 메모');
  await act(async () => button('메모 수정 취소')!.click());
  expect(container.querySelector('textarea')!.value).toBe('기존 예약 메모');
  expect(api.update).not.toHaveBeenCalled();
  await type(container.querySelector('textarea')!, '다시 저장할 메모');
  api.update.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ managerMemo: '다시 저장할 메모' });
  await act(async () => button('관리 정보 저장')!.click());
  expect(container.querySelector('textarea')!.value).toBe('다시 저장할 메모');
  await act(async () => button('관리 정보 저장')!.click());
  expect(button('관리 정보 저장')!.disabled).toBe(true);
});

it('folds the exception cancel away, requires a reason and confirms once more', async () => {
  const onCancel = vi.fn().mockResolvedValue(undefined);
  const confirm = vi.fn().mockReturnValueOnce(false).mockReturnValueOnce(true);
  vi.stubGlobal('confirm', confirm);
  await render({ cancelMode: 'override', stayCompleted: true, onCancel });
  expect(button('운영진 예외 취소')).toBeUndefined();
  await act(async () => button('더보기 · 예외 취소▾')!.click());
  expect(container.textContent).toContain('이미 이용한 숙박이에요. 마감이 지나 크루원은 직접 취소할 수 없어요.');
  expect(button('운영진 예외 취소')!.disabled).toBe(true);
  await type(container.querySelector<HTMLInputElement>('input[placeholder="예: 시설 고장으로 숙박 불가"]')!, '시설 고장');
  await act(async () => button('운영진 예외 취소')!.click());
  expect(onCancel).not.toHaveBeenCalled();
  await act(async () => button('운영진 예외 취소')!.click());
  expect(confirm).toHaveBeenLastCalledWith('테스트 부원님의 2026.11.15 예약을 예외 취소할까요? 되돌릴 수 없어요.');
  expect(onCancel).toHaveBeenCalledWith('시설 고장');
});

it('keeps a plain cancel before the deadline but folds it for a stay already used', async () => {
  await render({ cancelMode: 'cancel', onCancel: vi.fn() });
  expect(button('예약 취소')).toBeDefined();
  await render({ cancelMode: 'cancel', stayCompleted: true, onCancel: vi.fn() });
  expect(button('예약 취소')).toBeUndefined();
  await act(async () => button('더보기 · 예약 취소▾')!.click());
  expect(button('예약 취소')).toBeDefined();
});

it('hides management for other crews', async () => {
  const onCancel = vi.fn().mockResolvedValue(undefined);
  await render({ canManage: false, cancelMode: 'cancel', onCancel });
  expect(container.querySelector('textarea')).toBeNull();
  expect(button('예약 취소')).toBeUndefined();
});

it('shows a phone number only when the server sent one for this stay', async () => {
  await render();
  expect(document.querySelector('a[href^="tel:"]')).toBeNull();
  await render({ phoneNumber: '+821012345678' });
  const link = document.querySelector<HTMLAnchorElement>('a[href^="tel:"]')!;
  expect(link.textContent).toBe('010-1234-5678');
  expect(link.getAttribute('href')).toBe('tel:+821012345678');
});

it('preserves roster gender visibility and leadership in the unified detail sheet', async () => {
  await render({ participantGender: 'FEMALE', showGender: true, memberRole: 'CREW_CAPTAIN' });
  const title = container.querySelector('#stay-detail-title')!;
  expect(title.querySelector('[data-gender="FEMALE"]')).not.toBeNull();
  expect(title.querySelector('.sr-only')?.textContent).toBe(', 여성');
  expect(container.textContent).toContain('2026.11.15 · 크루장 · 예약 확정');
  expect(container.textContent).not.toContain('크루원');
  await render({ guest: true });
  expect(container.textContent).toContain('2026.11.15 · 게스트 · 예약 확정');
  await render({ participantGender: 'FEMALE', showGender: false });
  expect(container.querySelector('[data-gender]')).toBeNull();
});

it('explains a reservation memo conflict instead of a generic failure and keeps the draft', async () => {
  await render({ managerMemo: '기존 예약 메모' });
  await type(container.querySelector('textarea')!, '내 예약 메모');
  api.update.mockRejectedValueOnce(Object.assign(new Error('Request failed with status code 409'), { isAxiosError: true, response: { status: 409, data: { message: 'This resource was changed by another request. Reload it before saving again.' } } }));
  await act(async () => button('관리 정보 저장')!.click());
  expect(container.textContent).toContain('다른 운영진이 먼저 수정했어요. 새로고침해서 최신 내용을 확인한 뒤 다시 저장해 주세요.');
  expect(container.textContent).not.toContain('This resource');
  expect(container.querySelector('textarea')!.value).toBe('내 예약 메모');
});

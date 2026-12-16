// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
const api = vi.hoisted(() => ({ day: vi.fn(), preview: vi.fn(), confirm: vi.fn() }));
vi.mock('@boardbuddy/shared/services/cleaningDraw', () => ({ getCleaningDay: api.day, previewCleaningDraw: api.preview, confirmCleaningDraw: api.confirm }));
import CleaningDrawPanel from './CleaningDrawPanel';
const alice = { accountId: 1, name: '김버디' }, bob = { accountId: 2, name: '이눈꽃' };
const preview = { id: 11, date: '2026-12-20', candidates: [alice, bob], winners: [alice], previousDrawId: null, confirmedAt: null };
let container: HTMLDivElement, root: ReturnType<typeof createRoot>;
beforeEach(() => { vi.resetAllMocks(); vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true); api.day.mockResolvedValue({ date: '2026-12-20', eligibleMembers: [alice, bob], draws: [] }); container = document.createElement('div'); document.body.append(container); root = createRoot(container); });
afterEach(async () => { await act(async () => root.unmount()); container.remove(); vi.unstubAllGlobals(); });
const render = async (key = 'first') => act(async () => root.render(<CleaningDrawPanel key={key} crewId={17} initialDate="2026-12-20" onClose={vi.fn()} />));
const button = (label: string) => Array.from(container.querySelectorAll('button')).find(item => item.textContent === label)!;
const click = async (label: string) => act(async () => button(label).click());

it('retries a preview with one request key, retains failed confirmation and reopens the persisted result', async () => {
  api.preview.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(preview);
  api.confirm.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ ...preview, confirmedAt: '2026-12-20T09:00:00' });
  await render(); await click('청소 담당 뽑기'); await click('청소 담당 뽑기');
  expect(api.preview.mock.calls[0][1].requestKey).toBe(api.preview.mock.calls[1][1].requestKey);
  expect(api.preview.mock.calls[1][1]).toMatchObject({ date: '2026-12-20', candidateAccountIds: [1, 2], winnerCount: 1 });
  expect(container.querySelector('[aria-label="청소 추첨 미리보기"]')!.textContent).toContain('김버디');
  await click('청소 담당 확정'); expect(button('청소 담당 확정')).toBeTruthy();
  await click('청소 담당 확정'); expect(container.textContent).toContain('청소 담당을 확정했습니다.');
  expect(api.confirm).toHaveBeenLastCalledWith(17, 11, '');
  api.day.mockResolvedValue({ date: '2026-12-20', eligibleMembers: [alice, bob], draws: [{ ...preview, confirmedAt: '2026-12-20T09:00:00' }] });
  await render('reopened');
  expect(container.querySelector('[aria-label="확정된 청소 추첨 기록"]')!.textContent).toContain('김버디');
  expect(container.querySelector('[aria-label="청소 추첨 미리보기"]')).toBeNull();
});

it('does not publish a canceled preview and requires a reason for a later round', async () => {
  api.preview.mockResolvedValue({ ...preview, previousDrawId: 10 });
  await render(); await click('청소 담당 뽑기');
  expect(button('청소 담당 확정').disabled).toBe(true);
  await click('확정하지 않고 대상 다시 선택');
  expect(api.confirm).not.toHaveBeenCalled();
  expect(container.querySelector('[aria-label="확정된 청소 추첨 기록"]')!.textContent).toContain('아직 확정한 결과가 없어요.');
  const count = container.querySelector<HTMLInputElement>('[aria-label="청소 담당 인원"]')!;
  await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(count, '3'); count.dispatchEvent(new Event('input', { bubbles: true })); });
  expect(button('청소 담당 뽑기').disabled).toBe(true);
});

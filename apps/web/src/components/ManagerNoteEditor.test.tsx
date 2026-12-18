// @vitest-environment jsdom
import { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
const history = vi.hoisted(() => vi.fn());
const update = vi.hoisted(() => vi.fn());
vi.mock('@boardbuddy/shared/services/seasonHouseMatrix', () => ({ updateMemberManagerNote: update, getMemoHistory: history }));
import ManagerNoteEditor from './ManagerNoteEditor';
import type { ManagerNoteView } from '@boardbuddy/shared/services/seasonHouseMatrix';
const original = { id: 4, membershipId: 12, category: 'PENALTY' as const, penaltyDelta: 2, content: '원래 메모', authorName: '작성자', createdAt: '2026-12-01', occurredOn: null };
let container: HTMLDivElement, root: ReturnType<typeof createRoot>;
function Harness() { const [note, setNote] = useState<ManagerNoteView>(original); return <><ManagerNoteEditor crewId={17} membershipId={12} note={note} onSaved={setNote} /><button onClick={() => setNote({ ...original, content: '다른 운영진의 수정' })}>원격 변경 모의</button></>; }
beforeEach(async () => { vi.resetAllMocks(); vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true); container = document.createElement('div'); document.body.append(container); root = createRoot(container); await act(async () => root.render(<Harness />)); });
afterEach(async () => { await act(async () => root.unmount()); container.remove(); vi.unstubAllGlobals(); });
const click = async (label: string) => act(async () => Array.from(container.querySelectorAll('button')).find(button => button.textContent === label)!.click());
const type = async (content: string) => act(async () => { const input = container.querySelector('textarea')!; Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(input, content); input.dispatchEvent(new Event('input', { bubbles: true })); });
it('cancels without a write, retains failed input, retries, and reopens the saved text', async () => {
  await click('메모 수정'); await type('취소할 내용'); await click('수정 취소');
  expect(container.textContent).toContain('원래 메모'); expect(update).not.toHaveBeenCalled();
  await click('메모 수정'); await type('수정한 내용');
  update.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ ...original, content: '수정한 내용' });
  await click('메모 저장'); expect(container.querySelector('textarea')!.value).toBe('수정한 내용');
  await click('메모 저장'); expect(update).toHaveBeenLastCalledWith(17, 12, 4, { content: '수정한 내용', expectedContent: '원래 메모' });
  await click('메모 수정'); expect(container.querySelector('textarea')!.value).toBe('수정한 내용');
  await type('   '); expect(Array.from(container.querySelectorAll('button')).find(button => button.textContent === '메모 저장')!.disabled).toBe(true);
});

it('keeps the original conflict precondition if a background response changes the note during editing', async () => {
  await click('메모 수정'); await type('내가 작성 중인 초안'); await click('원격 변경 모의');
  update.mockRejectedValue(new Error('Conflict'));
  await click('메모 저장');
  expect(update).toHaveBeenCalledWith(17, 12, 4, { content: '내가 작성 중인 초안', expectedContent: '원래 메모' });
  expect(container.querySelector('textarea')!.value).toBe('내가 작성 중인 초안');
});

it('tells the manager another manager saved first when the server reports a conflict', async () => {
  await click('메모 수정'); await type('내 수정');
  update.mockRejectedValueOnce(Object.assign(new Error('Request failed with status code 409'), { isAxiosError: true, response: { status: 409, data: { message: 'This resource was changed by another request. Reload it before saving again.' } } }));
  await click('메모 저장');
  expect(container.querySelector('[role=alert]')!.textContent).toBe('다른 운영진이 먼저 수정했어요. 새로고침해서 최신 내용을 확인한 뒤 다시 저장해 주세요. 입력한 내용은 그대로 있어요.');
  expect(container.textContent).not.toContain('This resource');
  expect(container.querySelector('textarea')!.value).toBe('내 수정');
});

it('loads only on request, shows both revisions and clears the panel on close', async () => {
  expect(history).not.toHaveBeenCalled();
  history.mockResolvedValue([{ id: 10, editorName: '운영진 A', editedAt: '2026-12-14T00:02:00', previousContent: '첫 기록', newContent: '두 번째 기록' }]);
  await click('수정 이력 보기');
  expect(history).toHaveBeenCalledWith({ crewId: 17, membershipId: 12, noteId: 4 });
  expect(container.textContent).toContain('운영진 A');
  expect(container.textContent).toContain('첫 기록');
  expect(container.textContent).toContain('두 번째 기록');
  await click('수정 이력 닫기');
  expect(container.textContent).not.toContain('첫 기록');
});

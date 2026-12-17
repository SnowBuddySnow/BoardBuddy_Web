// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
const transfer = vi.hoisted(() => vi.fn());
vi.mock('../services/crewPermissions', () => ({ transferCrewCaptain: transfer }));
import CrewCaptainTransfer from './CrewCaptainTransfer';
let root: ReturnType<typeof createRoot>, host: HTMLDivElement;
beforeEach(() => { vi.resetAllMocks(); vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true); host = document.createElement('div'); document.body.append(host); root = createRoot(host); });
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.unstubAllGlobals(); });
const click = async (name: string) => act(async () => [...host.querySelectorAll('button')].find(b => b.textContent === name)!.click());
it('requires confirmation, can cancel, and prevents duplicate requests while pending', async () => {
  let finish!: () => void; transfer.mockImplementation(() => new Promise<void>(resolve => { finish = resolve; }));
  const done = vi.fn();
  await act(async () => root.render(<CrewCaptainTransfer crewId={17} accountId={2} name="다음 크루장" onTransferred={done} />));
  await click('크루장 넘기기'); expect(transfer).not.toHaveBeenCalled();
  expect(host.textContent).toContain('나는 크루 매니저로 남아요');
  await click('취소'); expect(transfer).not.toHaveBeenCalled();
  await click('크루장 넘기기');
  const confirm = [...host.querySelectorAll('button')].find(b => b.textContent === '확인하고 넘기기')!;
  await act(async () => { confirm.click(); confirm.click(); });
  expect(transfer).toHaveBeenCalledExactlyOnceWith(17, 2);
  expect([...host.querySelectorAll('button')].every(button => button.disabled)).toBe(true);
  await act(async () => finish()); expect(done).toHaveBeenCalledOnce();
});
it('retains the target and reports failure without claiming a transfer', async () => {
  transfer.mockRejectedValue(new Error('temporary')); const done = vi.fn();
  await act(async () => root.render(<CrewCaptainTransfer crewId={17} accountId={2} name="다음 크루장" onTransferred={done} />));
  await click('크루장 넘기기'); await click('확인하고 넘기기');
  expect(host.querySelector('[role="alert"]')).not.toBeNull(); expect(done).not.toHaveBeenCalled();
  expect(host.textContent).toContain('다음 크루장님에게');
});

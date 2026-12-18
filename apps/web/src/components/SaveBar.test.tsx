// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { SaveBar } from './SaveBar';

let root: ReturnType<typeof createRoot>, container: HTMLDivElement;
beforeEach(() => {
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

it('stays hidden until something changes, then saves or resets', async () => {
  const onSave = vi.fn(), onReset = vi.fn();
  await act(async () => root.render(<SaveBar dirty={false} onSave={onSave} onReset={onReset} />));
  expect(container.querySelector('[aria-label="설정 저장"]')).toBeNull();
  await act(async () => root.render(<SaveBar dirty changedCount={2} onSave={onSave} onReset={onReset} />));
  const bar = container.querySelector('[aria-label="설정 저장"]')!;
  expect(bar.textContent).toContain('2개 변경됨');
  const [reset, save] = Array.from(bar.querySelectorAll('button'));
  await act(async () => reset.click());
  await act(async () => save.click());
  expect(onReset).toHaveBeenCalledOnce();
  expect(onSave).toHaveBeenCalledOnce();
});

it('keeps the bar up but waits while an input is invalid or a save is running', async () => {
  await act(async () => root.render(<SaveBar dirty canSave={false} onSave={vi.fn()} onReset={vi.fn()} saveLabel="크루 설정 저장" />));
  const save = Array.from(container.querySelectorAll('button')).find(b => b.textContent === '크루 설정 저장')!;
  expect(save.disabled).toBe(true);
  await act(async () => root.render(<SaveBar dirty busy onSave={vi.fn()} onReset={vi.fn()} />));
  expect(Array.from(container.querySelectorAll('button')).every(b => b.disabled)).toBe(true);
  expect(container.textContent).toContain('저장 중…');
});

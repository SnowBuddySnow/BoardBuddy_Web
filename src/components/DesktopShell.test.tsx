// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
vi.mock('./NotificationBell', () => ({ default: () => null }));
import DesktopShell from './DesktopShell';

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

const render = async (matrixActive: boolean, onPasses = vi.fn()) => {
  await act(async () => root.render(
    <DesktopShell activeDestination="operations_center" canManage canReviewCrews={false} hasCrew seasonAvailable offSeasonAvailable={false}
      onNavigate={vi.fn()} onNotificationsClick={vi.fn()}
      operationsLinks={[
        { key: 'matrix', label: '이용 현황', active: matrixActive, badge: 2, badgeLabel: '처리할 입금·승인', onSelect: vi.fn() },
        { key: 'passes', label: '이용권 관리', active: false, onSelect: onPasses },
      ]}>
      <p>본문</p>
    </DesktopShell>,
  ));
};

it('lists 운영 센터 screens under the parent, in Korean, with badges', async () => {
  const onPasses = vi.fn();
  await render(true, onPasses);
  const ops = container.querySelector('nav[aria-label="운영"]')!;
  expect(ops.textContent).toContain('운영');
  expect(container.textContent).not.toMatch(/management/i);
  expect(ops.querySelector('[aria-label="이용 현황, 처리할 입금·승인 2건"]')?.getAttribute('aria-current')).toBe('page');
  // The parent stays lit but is not the current page while a child is.
  const parent = Array.from(ops.querySelectorAll('button')).find(b => b.textContent === '운영 센터')!;
  expect(parent.getAttribute('aria-current')).toBeNull();
  expect(parent.className).toContain('bg-[#162660]/10');
  await act(async () => Array.from(ops.querySelectorAll('button')).find(b => b.textContent === '이용권 관리')!.click());
  expect(onPasses).toHaveBeenCalled();
});

it('marks 운영 센터 itself when no child screen is open, and keeps one logo', async () => {
  await render(false);
  const parent = Array.from(container.querySelectorAll('button')).find(b => b.textContent === '운영 센터')!;
  expect(parent.getAttribute('aria-current')).toBe('page');
  expect(container.querySelectorAll('img[alt="BoardBuddy"]')).toHaveLength(1);
});

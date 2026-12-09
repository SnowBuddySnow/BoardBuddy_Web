// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
const api = vi.hoisted(() => ({ today: vi.fn() }));
vi.mock('../services/operations', () => ({ getOperationsToday: api.today }));
import OperationsTodayCard from './OperationsTodayCard';
import OperationsCenter from '../pages/OperationsCenter';

let root: ReturnType<typeof createRoot>, container: HTMLDivElement;
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  api.today.mockResolvedValue({ date: '2026-12-07', pendingJoinRequests: 2, unpaidCharges: 0, pendingGuestApprovals: 1, staysTonight: 5 });
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

it('shows what is left today and opens the matching screen', async () => {
  const onJoin = vi.fn(), onUnpaid = vi.fn();
  await act(async () => root.render(<OperationsTodayCard crewId={17} showCrew showSeason onJoinRequests={onJoin} onUnpaid={onUnpaid} />));
  expect(api.today).toHaveBeenCalledWith(17);
  const buttons = Array.from(container.querySelectorAll('button'));
  expect(buttons.map(b => b.textContent)).toEqual(['가입 승인 대기2건', '미입금0건', '게스트 승인 대기1건', '오늘 숙박5명']);
  expect(container.querySelector('h2')?.textContent).toBe('지금 할 일');
  // Nothing unpaid is calm, not an alarm, and not a target.
  expect(buttons[1].className).not.toContain('rose');
  expect(buttons[1].disabled).toBe(true);
  expect(buttons[0].className).toContain('rose');
  await act(async () => buttons[0].click());
  expect(onJoin).toHaveBeenCalled();
});

it('says there is nothing to do in one line when nothing waits', async () => {
  api.today.mockResolvedValue({ date: '2026-12-07', pendingJoinRequests: 0, unpaidCharges: 0, pendingGuestApprovals: 0, staysTonight: 3 });
  const onTonight = vi.fn();
  await act(async () => root.render(<OperationsTodayCard crewId={17} showCrew showSeason onTonight={onTonight} />));
  expect(container.textContent).toContain('지금 처리할 일이 없어요.');
  expect(container.querySelector('ul')).toBeNull();
  const buttons = Array.from(container.querySelectorAll('button'));
  expect(buttons.map(b => b.textContent)).toEqual(['오늘 숙박 3명']);
  await act(async () => buttons[0].click());
  expect(onTonight).toHaveBeenCalled();
});

it('badges the menu cards in the operations center', async () => {
  await act(async () => root.render(<OperationsCenter permissions={['RESERVATIONS_MANAGE', 'CREW_MEMBERS_MANAGE']} operatingMode="SEASON" seasonAvailable
    crewId={17} onReservationsClick={vi.fn()} onSeasonMatrixClick={vi.fn()} onPartiesClick={vi.fn()} onGroupsClick={vi.fn()} onCrewClick={vi.fn()} />));
  expect(container.querySelector('[aria-label="멤버·권한 관리, 가입 승인 대기 2건"]')).not.toBeNull();
  expect(container.querySelector('[aria-label="이용 현황, 처리할 입금·승인 1건"]')).not.toBeNull();
});

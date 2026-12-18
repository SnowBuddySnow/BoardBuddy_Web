// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
const api = vi.hoisted(() => ({
  pass: vi.fn(), history: vi.fn(), unpaid: vi.fn(), notes: vi.fn(), addNote: vi.fn(), day: vi.fn(),
}));
vi.mock('@boardbuddy/shared/services/seasonStays', () => ({ getSeasonPass: api.pass, getMemberStayHistory: api.history }));
vi.mock('../services/operations', () => ({ getMemberUnpaidCount: api.unpaid }));
vi.mock('@boardbuddy/shared/services/seasonHouseMatrix', () => ({ listMemberManagerNotes: api.notes, addMemberManagerNote: api.addNote, managerCancelOverride: vi.fn() }));
vi.mock('../services/crew', () => ({ getReservationDetail: api.day, deleteReservation: vi.fn() }));
vi.mock('./reservation/SeasonPassEditor', () => ({ default: () => <p>이용권 편집기</p> }));
vi.mock('./reservation/StayDetailSheet', () => ({ default: (props: { reservationId: number; date: string; status: string }) => <p data-testid="stay">{props.reservationId} {props.date} {props.status}</p> }));
import MemberDetailSheet from './MemberDetailSheet';

let root: ReturnType<typeof createRoot>, container: HTMLDivElement;
const member = { accountId: 2, membershipId: 12, displayName: '김버디', crewRole: 'CREW_MEMBER' as const };
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  api.pass.mockResolvedValue({ registered: true, name: '10박권', totalNights: 10, usedNights: 1, reservedNights: 0, remainingNights: 9, startsOn: null, endsOn: null });
  api.history.mockResolvedValue({ items: [{ reservationId: 31, date: '2026-12-05', status: 'CONFIRMED', completed: true }], total: 1, page: 0, size: 10 });
  api.unpaid.mockResolvedValue(0);
  api.notes.mockResolvedValue([]);
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});
const button = (label: string) => Array.from(container.querySelectorAll('button')).find(node => node.textContent?.trim() === label)!;

it('offers pass, note and role actions, and leaves a note', async () => {
  const onToggleRole = vi.fn();
  api.addNote.mockResolvedValue({ id: 5, category: 'GENERAL', content: '열쇠 반납 늦음', penaltyDelta: 0, authorName: '운영진' });
  await act(async () => root.render(<MemberDetailSheet crewId={17} member={member} showSeason canChangeRole onToggleRole={onToggleRole} onClose={vi.fn()} />));
  expect(button('이용권 바꾸기')).toBeTruthy();
  await act(async () => button('매니저 지정').click());
  expect(onToggleRole).toHaveBeenCalled();
  await act(async () => button('이용권 바꾸기').click());
  expect(container.textContent).toContain('이용권 편집기');
  await act(async () => button('메모 남기기').click());
  const text = container.querySelector('textarea')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(text, '열쇠 반납 늦음');
    text.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const saves = Array.from(container.querySelectorAll('button')).filter(node => node.textContent === '메모 남기기');
  const save = saves[saves.length - 1];
  await act(async () => save.click());
  expect(api.addNote).toHaveBeenCalledWith(17, 12, { category: 'GENERAL', penaltyDelta: 0, content: '열쇠 반납 늦음' });
  expect(container.textContent).toContain('메모를 남겼어요.');
  expect(container.textContent).toContain('1건');
});

it('hides role changes from managers who cannot assign roles', async () => {
  await act(async () => root.render(<MemberDetailSheet crewId={17} member={member} showSeason onClose={vi.fn()} />));
  expect(button('매니저 지정')).toBeUndefined();
});

it('opens the stay sheet from a stay history row', async () => {
  api.day.mockResolvedValue({ date: '2026-12-05', canManageReservations: true, cancellable: false, reservations: [
    { reservationId: 30, status: 'CONFIRMED', participantName: '다른 사람' },
    { reservationId: 31, status: 'CONFIRMED', participantName: '김버디', stayCompleted: true },
  ] });
  await act(async () => root.render(<MemberDetailSheet crewId={17} member={member} showSeason onClose={vi.fn()} />));
  await act(async () => (container.querySelector('[aria-label="2026.12.05 이용 완료 숙박 상세"]') as HTMLButtonElement).click());
  expect(api.day).toHaveBeenCalledWith(17, '2026-12-05');
  expect(container.querySelector('[data-testid="stay"]')?.textContent).toBe('31 2026-12-05 CONFIRMED');
  // The stay sheet sits beside the member dialog, not inside it.
  expect(container.querySelector('dialog [data-testid="stay"]')).toBeNull();
});

// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getUserInfo: vi.fn(),
  getPolicy: vi.fn(),
  savePolicy: vi.fn(),
  previewPolicy: vi.fn(),
  getSeasonHouseForCrew: vi.fn(),
  listSeasonHouseInvitations: vi.fn(),
  updateSeasonHousePolicy: vi.fn(),
  updateSeasonHouseCrewLink: vi.fn(),
  createSeasonHouseInvitation: vi.fn(),
  revokeSeasonHouseInvitation: vi.fn(),
  disconnectSeasonHouseCrew: vi.fn(),
  createSeasonHouseForCrew: vi.fn(),
}));

vi.mock('../services/seasonHouseMatrix', () => ({ getSeasonHousePolicy: mocks.getPolicy, updateSeasonHousePolicy: mocks.savePolicy, previewSeasonHousePolicy: mocks.previewPolicy }));

vi.mock('../services/user', () => ({ getUserInfo: mocks.getUserInfo }));
vi.mock('../services/seasonHouse', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/seasonHouse')>();
  return {
    ...actual,
    getSeasonHouseForCrew: mocks.getSeasonHouseForCrew,
    listSeasonHouseInvitations: mocks.listSeasonHouseInvitations,
    updateSeasonHousePolicy: mocks.updateSeasonHousePolicy,
    updateSeasonHouseCrewLink: mocks.updateSeasonHouseCrewLink,
    createSeasonHouseInvitation: mocks.createSeasonHouseInvitation,
    revokeSeasonHouseInvitation: mocks.revokeSeasonHouseInvitation,
    disconnectSeasonHouseCrew: mocks.disconnectSeasonHouseCrew,
    createSeasonHouseForCrew: mocks.createSeasonHouseForCrew,
  };
});

import SeasonHouseSettings from './SeasonHouseSettings';
import type { SeasonHouseDetailView } from '../services/seasonHouse';

const sharedHouseSample: SeasonHouseDetailView = {
  seasonHouseId: 50,
  publicCode: 'SH000000050',
  name: '휘닉스파크 공동 시즌방',
  active: true,
  shared: true,
  version: 3,
  canManage: true,
  myCrewId: 10,
  myCrewRole: 'OWNER',
  dailyCapacity: 12,
  capacityLimited: true,
  totalGuaranteedCapacity: 10,
  sharedPoolCapacity: 2,
  openDayOfWeek: 'FRIDAY',
  openTimeKst: '18:00:00',
  openOffsetDays: 2,
  bookingWindowDays: 7,
  cancelCutoffDayOffset: 0,
  cancelCutoffTimeKst: '04:00:00',
  guestDailyCapacity: 4,
  crews: [
    {
      linkId: 1,
      crewId: 10,
      crewCode: 'CR000000010',
      crewName: '연세대학교 스노보드 동아리',
      displayLabel: '연대보드',
      effectiveShortName: '연대보드',
      badgeColor: 'BLUE',
      role: 'OWNER',
      guaranteedCapacity: 5,
      teachingEnabled: true,
      guestEnabled: true,
      guestApprovalMode: 'INVITE_REQUIRED',
      guestPerNightFeeKrw: 20000,
      joinedAt: '2026-11-01T00:00:00',
    },
    {
      linkId: 2,
      crewId: 20,
      crewCode: 'CR000000020',
      crewName: '고려대학교 스키보드 연합 크루',
      displayLabel: '고대스키',
      effectiveShortName: '고대스키',
      badgeColor: 'EMERALD',
      role: 'CO_HOST',
      guaranteedCapacity: 5,
      teachingEnabled: false,
      guestEnabled: true,
      guestApprovalMode: 'INVITE_WITH_MANAGER_APPROVAL',
      guestPerNightFeeKrw: 25000,
      joinedAt: '2026-11-02T00:00:00',
    },
  ],
};

describe('SeasonHouseSettings', () => {
  let root: Root;
  let container: HTMLDivElement;

  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    mocks.getUserInfo.mockResolvedValue({
      userId: 1,
      role: 'CREW_MANAGER',
      crew: { crewId: 10, crewName: '연세대학교 스노보드 동아리' },
    });
    mocks.getSeasonHouseForCrew.mockResolvedValue(sharedHouseSample);
    mocks.listSeasonHouseInvitations.mockResolvedValue([]);
    mocks.updateSeasonHousePolicy.mockResolvedValue({ ...sharedHouseSample, version: 4 });
    mocks.updateSeasonHouseCrewLink.mockResolvedValue({ ...sharedHouseSample, version: 4 });
    mocks.createSeasonHouseInvitation.mockResolvedValue({
      invitation: {
        id: 'inv-1',
        seasonHouseId: 50,
        createdByCrewName: '연세대학교 스노보드 동아리',
        proposedGuaranteedCapacity: 2,
        status: 'AVAILABLE',
        expiresAt: '2026-11-28T12:00:00',
        usedAt: null,
        usedByCrewName: null,
        revokedAt: null,
        createdAt: '2026-11-25T12:00:00',
      },
      token: 'abcdef1234567890abcdef1234567890abcdef12345',
    });
    const policy = { ...sharedHouseSample, version: 3, teachingEnabled: true, guestEnabled: true, guestApprovalMode: 'INVITE_REQUIRED', guestPerNightFeeKrw: 20000 };
    mocks.getPolicy.mockResolvedValue(policy);
    mocks.savePolicy.mockResolvedValue({ ...policy, version: 4 });
    mocks.previewPolicy.mockResolvedValue({ active: true, current: { startsOn: '2026-12-01', endsOn: '2026-12-07', opensAt: null } });
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('renders shared house quotas, saves common policy with expectedVersion, and creates invite links', async () => {
    await act(async () => root.render(<SeasonHouseSettings onBack={vi.fn()} />));

    expect(container.textContent).toContain('2개 크루가 공동으로 사용하는 시즌방입니다');
    expect(container.textContent).toContain('보장석 10 / 12명 (공용 2석)');
    expect(container.textContent).toContain('연대보드');
    expect(container.textContent).toContain('고대스키');
    expect(container.textContent).toContain(
      '이 공통 설정은 연결된 연세대학교 스노보드 동아리, 고려대학교 스키보드 연합 크루 모든 크루에 즉시 함께 적용'
    );

    const saveCommonBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('이름 저장')
    )!;
    await act(async () => saveCommonBtn.click());

    expect(mocks.updateSeasonHousePolicy).toHaveBeenCalledWith(
      50,
      { expectedVersion: 3, name: sharedHouseSample.name }
    );

    expect(container.querySelector('[aria-label="첫 숙박일 선택"]')).not.toBeNull();
    expect(container.querySelector('[aria-label="취소 마감 기준일"]')?.querySelectorAll('option')).toHaveLength(9);
    const input = container.querySelector<HTMLInputElement>('[aria-label="신청 대상 숙박일 수"]')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, '8');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const savePolicy = Array.from(container.querySelectorAll('button')).find(b => b.textContent === '설정 저장')!;
    await act(async () => savePolicy.click());
    expect(mocks.savePolicy).toHaveBeenCalledWith(10, expect.objectContaining({ windowCountVersion: 2, expectedVersion: 4, bookingWindowDays: 8 }));
    expect(mocks.savePolicy.mock.calls[0][1]).not.toHaveProperty('guestPerNightFeeKrw');
    expect(mocks.savePolicy.mock.calls[0][1]).not.toHaveProperty('guestEnabled');

    const createInviteBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('초대 링크 만들기')
    )!;
    await act(async () => createInviteBtn.click());

    expect(mocks.createSeasonHouseInvitation).toHaveBeenCalledOnce();
    expect(container.textContent).toContain('새 공동 사용 초대 링크');
  });

  it('restricts teaching and guest options to own crew and omits them when saving partner crew quota', async () => {
    await act(async () => root.render(<SeasonHouseSettings onBack={vi.fn()} />));

    // Only own crew (10) renders editable checkboxes for teaching/guest; partner crew (20) renders read-only summary
    const labels = Array.from(container.querySelectorAll('label')).map((el) => el.textContent ?? '');
    expect(labels.filter((t) => t.includes('강습 신청 사용'))).toHaveLength(1);
    expect(labels.filter((t) => t.includes('게스트 예약 허용'))).toHaveLength(1);
    expect(container.textContent).toContain(
      '강습·게스트 요금 및 승인 방식은 해당 크루 운영진만 변경할 수 있습니다.'
    );

    const saveCrewButtons = Array.from(container.querySelectorAll('button')).filter((b) =>
      b.textContent?.includes('이 크루 저장')
    );
    expect(saveCrewButtons).toHaveLength(2);

    // Save partner crew (index 1) -> must omit crew-local options
    await act(async () => saveCrewButtons[1].click());
    expect(mocks.updateSeasonHouseCrewLink).toHaveBeenCalledWith(50, 20, {
      expectedVersion: 3,
      guaranteedCapacity: 5,
      displayLabel: '고대스키',
      clearDisplayLabel: false,
      badgeColor: 'EMERALD',
    });

    // Save own crew (index 0) -> includes crew-local options and latest synced version (4)
    await act(async () => saveCrewButtons[0].click());
    expect(mocks.updateSeasonHouseCrewLink).toHaveBeenLastCalledWith(50, 10, {
      expectedVersion: 4,
      guaranteedCapacity: 5,
      displayLabel: '연대보드',
      clearDisplayLabel: false,
      badgeColor: 'BLUE',
      teachingEnabled: true,
      guestEnabled: true,
      guestApprovalMode: 'INVITE_REQUIRED',
      guestPerNightFeeKrw: 20000,
    });
  });

  it('keeps unsaved common policy when navigating back is declined', async () => {
    const onBack = vi.fn();
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    await act(async () => root.render(<SeasonHouseSettings onBack={onBack} />));
    const field = container.querySelector<HTMLInputElement>('[aria-label="신청 대상 숙박일 수"]')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field, '8');
      field.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="뒤로 가기"]')!.click());
    expect(window.confirm).toHaveBeenCalled();
    expect(onBack).not.toHaveBeenCalled();
    expect(field.value).toBe('8');
    vi.mocked(window.confirm).mockReturnValue(true);
    await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="뒤로 가기"]')!.click());
    expect(onBack).toHaveBeenCalledOnce();
  });

  it('guards navigating back when house name has unsaved edits', async () => {
    const onBack = vi.fn();
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    await act(async () => root.render(<SeasonHouseSettings onBack={onBack} />));
    const nameInput = container.querySelector<HTMLInputElement>('[aria-label="시즌방 이름"]')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(nameInput, '변경된 이름');
      nameInput.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="뒤로 가기"]')!.click());
    expect(window.confirm).toHaveBeenCalledOnce();
    expect(onBack).not.toHaveBeenCalled();
  });

});

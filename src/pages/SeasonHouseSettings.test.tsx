// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getUserInfo: vi.fn(),
  getSeasonHouseForCrew: vi.fn(),
  listSeasonHouseInvitations: vi.fn(),
  updateSeasonHousePolicy: vi.fn(),
  updateSeasonHouseCrewLink: vi.fn(),
  createSeasonHouseInvitation: vi.fn(),
  revokeSeasonHouseInvitation: vi.fn(),
  disconnectSeasonHouseCrew: vi.fn(),
  createSeasonHouseForCrew: vi.fn(),
}));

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
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  });

  it('renders shared house quotas, saves common policy with expectedVersion, and creates invite links', async () => {
    await act(async () => root.render(<SeasonHouseSettings onBack={vi.fn()} />));

    expect(container.textContent).toContain('2개 크루가 공동으로 사용하는 시즌방입니다');
    expect(container.textContent).toContain('보장석 10 / 12명 (공용 2석)');
    expect(container.textContent).toContain('연대보드');
    expect(container.textContent).toContain('고대스키');

    const saveCommonBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('공통 설정 저장')
    )!;
    await act(async () => saveCommonBtn.click());

    expect(mocks.updateSeasonHousePolicy).toHaveBeenCalledWith(
      50,
      expect.objectContaining({ expectedVersion: 3, dailyCapacity: 12 })
    );

    const createInviteBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('초대 링크 만들기')
    )!;
    await act(async () => createInviteBtn.click());

    expect(mocks.createSeasonHouseInvitation).toHaveBeenCalledOnce();
    expect(container.textContent).toContain('새 공동 사용 초대 링크');
  });
});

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

vi.mock('@boardbuddy/shared/services/seasonHouseMatrix', () => ({ getSeasonHousePolicy: mocks.getPolicy, updateSeasonHousePolicy: mocks.savePolicy, previewSeasonHousePolicy: mocks.previewPolicy }));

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

  async function changeWindowAndSave(value: string) {
    const input = container.querySelector<HTMLInputElement>('[aria-label="신청 대상 숙박일 수"]')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const save = Array.from(container.querySelectorAll('button')).find(b => b.textContent === '설정 저장')!;
    await act(async () => save.click());
  }
  const policy = (version: number, bookingWindowDays: number) => ({ ...sharedHouseSample, version, bookingWindowDays,
    teachingEnabled: true, guestEnabled: true, guestApprovalMode: 'INVITE_REQUIRED', guestPerNightFeeKrw: 20000 });

  it('does not attach a newer partner version to an older policy form after post-save refresh', async () => {
    mocks.getSeasonHouseForCrew.mockResolvedValueOnce(sharedHouseSample)
      .mockResolvedValue({ ...sharedHouseSample, version: 5, dailyCapacity: 20, bookingWindowDays: 8 });
    mocks.savePolicy.mockResolvedValueOnce(policy(4, 8)).mockResolvedValueOnce(policy(6, 9));
    await act(async () => root.render(<SeasonHouseSettings onBack={vi.fn()} />));
    // We save version 3 -> 4. A partner changes capacity 12 -> 20 at version 5
    // before our follow-up GET returns. That GET updates only the parent's house.
    await changeWindowAndSave('8');
    expect(container.querySelector<HTMLInputElement>('[aria-label="일일 정원"]')!.value).toBe('12');
    await changeWindowAndSave('9');
    // Keeping the form's snapshot version would cause the server to reject a stale write.
    // Attaching 5 instead lets old capacity=12 overwrite the partner's capacity=20.
    expect(mocks.savePolicy.mock.calls[1][1]).toEqual(expect.objectContaining({ expectedVersion: 4, dailyCapacity: 12 }));
  });

  it('does not roll back a policy version when older post-save GET arrives last', async () => {
    let releaseOldRefresh!: (value: SeasonHouseDetailView) => void;
    mocks.getSeasonHouseForCrew.mockResolvedValueOnce(sharedHouseSample)
      .mockImplementationOnce(() => new Promise<SeasonHouseDetailView>(resolve => { releaseOldRefresh = resolve; }))
      .mockResolvedValue({ ...sharedHouseSample, version: 5, bookingWindowDays: 9 });
    mocks.savePolicy.mockResolvedValueOnce(policy(4, 8)).mockResolvedValueOnce(policy(5, 9)).mockResolvedValueOnce(policy(6, 10));
    await act(async () => root.render(<SeasonHouseSettings onBack={vi.fn()} />));
    await changeWindowAndSave('8');
    await changeWindowAndSave('9');
    await act(async () => releaseOldRefresh({ ...sharedHouseSample, version: 4, bookingWindowDays: 8 }));
    await changeWindowAndSave('10');
    // Our own successful second save established version 5; the delayed first GET must not replace it.
    expect(mocks.savePolicy.mock.calls[2][1].expectedVersion).toBe(5);
  });
});

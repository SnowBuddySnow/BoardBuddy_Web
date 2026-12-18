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

  it('renders shared house quotas, saves common policy with expectedVersion, and creates invite links', async () => {
    await act(async () => root.render(<SeasonHouseSettings onBack={vi.fn()} />));

    expect(container.textContent).toContain('2개 크루가 공동으로 사용하는 시즌방입니다');
    expect(container.textContent).toContain('보장석 합계 10명 · 누구나 예약 2석 (정원 12명)');
    expect(container.textContent).toContain('연대보드');
    expect(container.textContent).toContain('고대스키');
    expect(container.textContent).toContain(
      '이 공통 설정은 연결된 연세대학교 스노보드 동아리, 고려대학교 스키보드 연합 크루 모든 크루에 즉시 함께 적용'
    );

    const saveCommonBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.getAttribute('aria-label') === '시즌방 이름 저장'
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

    // No per-card save buttons: one save bar appears once a card changes.
    expect(Array.from(container.querySelectorAll('button')).some(b => b.textContent?.includes('이 크루 저장'))).toBe(false);
    expect(Array.from(container.querySelectorAll('button')).some(b => b.textContent === '크루 설정 저장')).toBe(false);
    await edit('연세대학교 스노보드 동아리 약칭', '연대보드2');
    await edit('고려대학교 스키보드 연합 크루 약칭', '고대스키2');
    expect(container.textContent).toContain('2개 변경됨');
    await click('크루 설정 저장');

    // Partner crew -> must omit crew-local options; it goes second with the version after our first write.
    expect(mocks.updateSeasonHouseCrewLink).toHaveBeenLastCalledWith(50, 20, {
      expectedVersion: 4,
      guaranteedCapacity: 5,
      displayLabel: '고대스키2',
      clearDisplayLabel: false,
      badgeColor: 'EMERALD',
    });

    // Own crew -> includes crew-local options and the loaded version (3)
    expect(mocks.updateSeasonHouseCrewLink).toHaveBeenNthCalledWith(1, 50, 10, {
      expectedVersion: 3,
      guaranteedCapacity: 5,
      displayLabel: '연대보드2',
      clearDisplayLabel: false,
      badgeColor: 'BLUE',
      teachingEnabled: true,
      guestEnabled: true,
      guestApprovalMode: 'INVITE_REQUIRED',
      guestPerNightFeeKrw: 20000,
    });
  });

  it('saves a seat move between crews at full capacity by writing the decrease first', async () => {
    // Full house: 5 + 5 of 10 seats. Move 2 seats from the partner crew (listed second) to ours.
    const full = { ...sharedHouseSample, dailyCapacity: 10, totalGuaranteedCapacity: 10, sharedPoolCapacity: 0 };
    mocks.getSeasonHouseForCrew.mockResolvedValue(full);
    // The server checks each write alone: the other crews' seats plus the new value must fit the house.
    const server: Record<number, number> = { 10: 5, 20: 5 };
    mocks.updateSeasonHouseCrewLink.mockImplementation(async (_house: number, crewId: number, body: { guaranteedCapacity: number }) => {
      const others = Object.entries(server).filter(([id]) => Number(id) !== crewId).reduce((sum, [, seats]) => sum + seats, 0);
      if (others + body.guaranteedCapacity > 10) throw new Error('보장석 합계가 방 총 정원을 넘을 수 없습니다.');
      server[crewId] = body.guaranteedCapacity;
      return { ...full, version: full.version + Object.keys(server).length };
    });
    await act(async () => root.render(<SeasonHouseSettings onBack={vi.fn()} />));
    await edit('연세대학교 스노보드 동아리 보장석', '7');
    await edit('고려대학교 스키보드 연합 크루 보장석', '3');
    expect(container.textContent).toContain('보장석 합계 10명');
    await click('크루 설정 저장');

    expect(mocks.updateSeasonHouseCrewLink.mock.calls.map(call => call[1])).toEqual([20, 10]);
    expect(server).toEqual({ 10: 7, 20: 3 });
    expect(container.textContent).not.toContain('방 총 정원을 넘을 수 없습니다');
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

  const edit = async (label: string, value: string) => {
    const field = container.querySelector<HTMLInputElement>(`[aria-label="${label}"]`)!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field, value);
      field.dispatchEvent(new Event('input', { bubbles: true }));
    });
  };
  const click = async (text: string) => {
    await act(async () => Array.from(container.querySelectorAll('button')).find(b => b.textContent?.trim() === text || b.getAttribute('aria-label') === text)!.click());
  };
  const currentPolicy = (version: number, extra = {}) => ({ ...sharedHouseSample, teachingEnabled: true, guestEnabled: true,
    guestApprovalMode: 'INVITE_REQUIRED', guestPerNightFeeKrw: 20000, version, ...extra });
  const conflict = (errorCode: string) => ({ isAxiosError: true, response: { status: 409, data: { message: '다시 확인해 주세요.', data: { errorCode } } } });

  it('reloads the parent and policy together after an embedded 409', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    mocks.savePolicy.mockRejectedValueOnce(conflict('VERSION_CONFLICT'));
    await act(async () => root.render(<SeasonHouseSettings onBack={vi.fn()} />));
    await edit('신청 대상 숙박일 수', '8'); await click('설정 저장');
    mocks.getSeasonHouseForCrew.mockResolvedValue({ ...sharedHouseSample, version: 7, name: '최신 이름' });
    mocks.getPolicy.mockResolvedValue(currentPolicy(7));
    await click('다시 불러오기');
    expect(mocks.getPolicy).toHaveBeenCalledTimes(2);
    expect(container.querySelector<HTMLInputElement>('[aria-label="시즌방 이름"]')!.value).toBe('최신 이름');
    await edit('시즌방 이름', '새 이름'); await click('시즌방 이름 저장');
    expect(mocks.updateSeasonHousePolicy).toHaveBeenLastCalledWith(50, { expectedVersion: 7, name: '새 이름' });
  });

  it('merges clean parent drafts after policy save without granting dirty drafts a newer version', async () => {
    mocks.getSeasonHouseForCrew.mockResolvedValueOnce(sharedHouseSample).mockResolvedValue({ ...sharedHouseSample, version: 5,
      name: '상대 변경 이름', crews: sharedHouseSample.crews.map(c => c.crewId === 10 ? { ...c, displayLabel: '새 약칭', guestPerNightFeeKrw: 29000 } : c) });
    mocks.savePolicy.mockResolvedValue(currentPolicy(4, { bookingWindowDays: 8 }));
    await act(async () => root.render(<SeasonHouseSettings onBack={vi.fn()} />));
    await edit('시즌방 이름', '저장 전 이름');
    await edit('신청 대상 숙박일 수', '8'); await click('설정 저장');
    expect(container.querySelector<HTMLInputElement>('[aria-label="시즌방 이름"]')!.value).toBe('저장 전 이름');
    // A clean crew draft accepts the fetched fields + matching version5.
    expect(container.querySelector<HTMLInputElement>('[aria-label="연세대학교 스노보드 동아리 약칭"]')!.value).toBe('새 약칭');
    await edit('연세대학교 스노보드 동아리 약칭', '새 약칭2');
    await click('크루 설정 저장');
    expect(mocks.updateSeasonHouseCrewLink).toHaveBeenCalledWith(50, 10, expect.objectContaining({ expectedVersion: 5, displayLabel: '새 약칭2', guestPerNightFeeKrw: 29000 }));
    // The dirty name base advanced only for our own policy write (3->4), never for the partner's v5 GET.
    await click('시즌방 이름 저장');
    expect(mocks.updateSeasonHousePolicy).toHaveBeenLastCalledWith(50, { expectedVersion: 4, name: '저장 전 이름' });
  });

  it('renders null partner options privately and includes disconnect CAS before reloading policy', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const masked = { ...sharedHouseSample, crews: sharedHouseSample.crews.map(c => c.crewId === 20 ? { ...c, teachingEnabled: null, guestEnabled: null, guestApprovalMode: null, guestPerNightFeeKrw: null } : c) };
    mocks.getSeasonHouseForCrew.mockResolvedValueOnce(masked).mockResolvedValue({ ...sharedHouseSample, version: 4, shared: false, crews: [sharedHouseSample.crews[0]] });
    mocks.disconnectSeasonHouseCrew.mockResolvedValue({ ...sharedHouseSample, version: 4 });
    mocks.getPolicy.mockResolvedValueOnce(currentPolicy(3)).mockResolvedValue(currentPolicy(4, { dailyCapacity: 14 }));
    await act(async () => root.render(<SeasonHouseSettings onBack={vi.fn()} />));
    expect(container.textContent).toContain('해당 크루 전용 설정 · 비공개');
    expect(container.textContent).not.toContain('25,000원');
    await click('연결 해제');
    expect(mocks.disconnectSeasonHouseCrew).toHaveBeenCalledWith(50, 20, false, 3);
    expect(mocks.getPolicy).toHaveBeenCalledTimes(2);
    await edit('신청 대상 숙박일 수', '8'); await click('설정 저장');
    expect(mocks.savePolicy).toHaveBeenLastCalledWith(10, expect.objectContaining({ expectedVersion: 4, dailyCapacity: 14 }));
  });

  it('does not offer forced disconnect for a version conflict and protects dirty browser unload', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    mocks.disconnectSeasonHouseCrew.mockRejectedValue(conflict('VERSION_CONFLICT'));
    await act(async () => root.render(<SeasonHouseSettings onBack={vi.fn()} />));
    await click('연결 해제');
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(mocks.disconnectSeasonHouseCrew).toHaveBeenCalledTimes(1);
    await edit('시즌방 이름', '미저장');
    const unload = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(unload);
    expect(unload.defaultPrevented).toBe(true);
  });

  it('shows a retryable error state instead of the empty create form when loading fails', async () => {
    mocks.getSeasonHouseForCrew.mockRejectedValueOnce({
      isAxiosError: true,
      response: { status: 404, data: { message: '시즌방 설정 API를 찾을 수 없습니다.' } },
    });
    await act(async () => root.render(<SeasonHouseSettings onBack={vi.fn()} />));

    expect(container.querySelector('[role="alert"]')?.textContent).toContain('시즌방 설정 API를 찾을 수 없습니다.');
    expect(container.textContent).not.toContain('연결된 시즌방이 없습니다');
    expect(container.textContent).not.toContain('새 시즌방 만들기');

    mocks.getSeasonHouseForCrew.mockResolvedValueOnce(sharedHouseSample);
    await click('다시 시도');
    expect(container.textContent).toContain('2개 크루가 공동으로 사용하는 시즌방입니다');
  });

  it('hides the season house name input for standalone houses and shows creation errors visibly', async () => {
    const standaloneHouse: SeasonHouseDetailView = {
      ...sharedHouseSample,
      shared: false,
      name: '연세대학교 스노보드 동아리 시즌방',
      crews: [sharedHouseSample.crews[0]],
    };
    mocks.getSeasonHouseForCrew.mockResolvedValueOnce(null);
    mocks.createSeasonHouseForCrew
      .mockRejectedValueOnce({ isAxiosError: true, response: { status: 409, data: { message: '이미 연결된 활성 시즌방이 있습니다.' } } })
      .mockResolvedValueOnce(standaloneHouse);

    await act(async () => root.render(<SeasonHouseSettings onBack={vi.fn()} />));

    expect(container.textContent).toContain('연결된 시즌방이 없습니다');
    expect(container.querySelector('[aria-label="시즌방 이름"]')).toBeNull();

    await click('새 시즌방 만들기');
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('이미 연결된 활성 시즌방이 있습니다.');

    await click('새 시즌방 만들기');
    expect(mocks.createSeasonHouseForCrew).toHaveBeenLastCalledWith(10, {
      name: '연세대학교 스노보드 동아리 시즌방',
      dailyCapacity: 12,
      capacityLimited: true,
    });
    expect(container.querySelector('[aria-label="시즌방 이름"]')).toBeNull();
    expect(container.textContent).toContain('새 시즌방을 생성했습니다.');
  });

  it('allows clearing 0 and strips leading zeros on guest fee and quota inputs', async () => {
    const zeroFeeHouse: SeasonHouseDetailView = {
      ...sharedHouseSample,
      crews: sharedHouseSample.crews.map(c => c.crewId === 10 ? { ...c, guaranteedCapacity: 0, guestPerNightFeeKrw: 0 } : c),
    };
    mocks.getSeasonHouseForCrew.mockResolvedValueOnce(zeroFeeHouse);
    await act(async () => root.render(<SeasonHouseSettings onBack={vi.fn()} />));

    const feeInput = container.querySelector<HTMLInputElement>('[aria-label="게스트 기본 1박 이용금 (원)"]')!;
    expect(feeInput.value).toBe('0');

    await edit('게스트 기본 1박 이용금 (원)', '');
    expect(feeInput.value).toBe('');

    await edit('게스트 기본 1박 이용금 (원)', '020000');
    expect(feeInput.value).toBe('20000');

    const quotaInput = container.querySelector<HTMLInputElement>('[aria-label="연세대학교 스노보드 동아리 보장석"]')!;
    await edit('연세대학교 스노보드 동아리 보장석', '');
    expect(quotaInput.value).toBe('');
    await edit('연세대학교 스노보드 동아리 보장석', '05');
    expect(quotaInput.value).toBe('5');

    await click('크루 설정 저장');
    expect(mocks.updateSeasonHouseCrewLink).toHaveBeenLastCalledWith(50, 10, expect.objectContaining({
      guaranteedCapacity: 5,
      guestPerNightFeeKrw: 20000,
    }));
  });

  it('saves the crew PAYG rate with its version and never exposes a partner rate editor', async () => {
    await act(async () => root.render(<SeasonHouseSettings onBack={vi.fn()} />));
    const inputs = container.querySelectorAll<HTMLInputElement>('[aria-label="방문형 이용권 1박 이용금 (원)"]');
    expect(inputs).toHaveLength(1);
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(inputs[0], '17000');
      inputs[0].dispatchEvent(new Event('input', { bubbles: true }));
    });
    const save = Array.from(container.querySelectorAll('button')).find(b => b.textContent?.trim() === '크루 설정 저장')!;
    await act(async () => save.click());
    expect(mocks.updateSeasonHouseCrewLink).toHaveBeenLastCalledWith(50, 10, expect.objectContaining({ expectedVersion: 3, paygPerNightFeeKrw: 17000 }));
  });

});

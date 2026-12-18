// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  previewPublicSeasonHouseInvitation: vi.fn(),
  previewSeasonHouseInvitation: vi.fn(),
  acceptSeasonHouseInvitation: vi.fn(),
}));

const sessionMock = vi.hoisted(() => ({
  token: '' as string | null,
}));

vi.mock('../services/seasonHouse', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/seasonHouse')>();
  return {
    ...actual,
    previewPublicSeasonHouseInvitation: api.previewPublicSeasonHouseInvitation,
    previewSeasonHouseInvitation: api.previewSeasonHouseInvitation,
    acceptSeasonHouseInvitation: api.acceptSeasonHouseInvitation,
  };
});

vi.mock('@boardbuddy/shared/lib/session', () => ({
  getAccessToken: () => sessionMock.token,
}));

import SeasonHouseInvite from './SeasonHouseInvite';
import {
  captureSeasonHouseInvitation,
  clearSeasonHouseInvitationIntent,
  getSeasonHouseInvitationIntent,
} from '../lib/seasonHouseInvitationIntent';

const VALID_TOKEN = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijk012345';

describe('SeasonHouseInvite A12 flow', () => {
  let root: Root;
  let container: HTMLDivElement;

  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    vi.stubGlobal('confirm', () => true);
    sessionStorage.clear();
    clearSeasonHouseInvitationIntent();
    sessionMock.token = '';
    window.history.replaceState(null, '', '/');
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  });

  it('captures fragment invite token, previews while signed out, and preserves intent when moving to login', async () => {
    window.history.replaceState(null, '', `/?view=season_house_invite#seasonHouseInvite=${VALID_TOKEN}`);
    expect(captureSeasonHouseInvitation()).toBe(true);
    expect(window.location.hash).toBe('');
    expect(getSeasonHouseInvitationIntent()?.token).toBe(VALID_TOKEN);

    api.previewPublicSeasonHouseInvitation.mockResolvedValue({
      seasonHouseName: '휘닉스 공동 시즌방',
      dailyCapacity: 12,
      capacityLimited: true,
      proposedGuaranteedCapacity: 4,
      invitedByCrewName: '연대보드',
      connectedCrewCount: 1,
      expiresAt: '2026-12-05T12:00:00',
    });

    const onLogin = vi.fn();
    await act(async () =>
      root.render(<SeasonHouseInvite onLogin={onLogin} onAccepted={vi.fn()} onExit={vi.fn()} />),
    );

    expect(api.previewPublicSeasonHouseInvitation).toHaveBeenCalledWith(VALID_TOKEN);
    expect(container.textContent).toContain('휘닉스 공동 시즌방');
    expect(container.textContent).toContain('연대보드에서 초대함');

    const loginBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('로그인하고 초대 수락 계속하기'),
    )!;
    await act(async () => loginBtn.click());
    expect(onLogin).toHaveBeenCalledOnce();
    // Intent remains stored so returning from login resumes the invite
    expect(getSeasonHouseInvitationIntent()?.token).toBe(VALID_TOKEN);
  });

  it('preserves displayLabel and badgeColor across transient accept failure and succeeds on retry', async () => {
    window.history.replaceState(null, '', `/?seasonHouseInvite=${VALID_TOKEN}`);
    expect(captureSeasonHouseInvitation()).toBe(true);
    sessionMock.token = 'access-jwt';

    api.previewSeasonHouseInvitation.mockResolvedValue({
      seasonHouseId: 7,
      seasonHouseCode: 'SH000000007',
      seasonHouseName: '휘닉스 공동 시즌방',
      dailyCapacity: 12,
      capacityLimited: true,
      proposedGuaranteedCapacity: 4,
      invitedByCrewName: '연대보드',
      expiresAt: '2026-12-05T12:00:00',
      connectedCrews: [
        { crewId: 1, crewName: '연세대학교 스노보드', shortName: '연대보드', badgeColor: 'BLUE', guaranteedCapacity: 4 },
      ],
      callerCrewId: 2,
      callerCrewName: '고려대학교 알파인',
      callerIsManager: true,
      alreadyConnected: false,
      hasExistingSeasonHouse: false,
      existingSeasonHouseName: null,
      existingSeasonHouseShared: false,
      existingUpcomingBookingCount: 0,
    });

    const transientError = { response: { status: 503, data: { message: 'Service Unavailable' } } };
    api.acceptSeasonHouseInvitation
      .mockRejectedValueOnce(transientError)
      .mockResolvedValueOnce({ seasonHouse: { seasonHouseId: 7 }, appliedGuaranteedCapacity: 4, quotaAdjusted: false });

    const onAccepted = vi.fn();
    await act(async () =>
      root.render(<SeasonHouseInvite onLogin={vi.fn()} onAccepted={onAccepted} onExit={vi.fn()} />),
    );

    const input = container.querySelector('input')!;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    await act(async () => {
      setter.call(input, '고대스키');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });

    const roseBtn = container.querySelector('button[aria-label="배지 색상 분홍"]') as HTMLButtonElement;
    await act(async () => roseBtn.click());

    expect(getSeasonHouseInvitationIntent()?.displayLabel).toBe('고대스키');
    expect(getSeasonHouseInvitationIntent()?.badgeColor).toBe('ROSE');

    const acceptBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('공동 사용 수락'),
    )!;
    await act(async () => acceptBtn.click());

    expect(container.textContent).toContain('일시적인 오류가 발생했어요');
    const retryBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('입력값 유지하고 다시 시도'),
    )!;
    expect(input.value).toBe('고대스키');

    await act(async () => retryBtn.click());

    expect(api.acceptSeasonHouseInvitation).toHaveBeenLastCalledWith(VALID_TOKEN, {
      displayLabel: '고대스키',
      badgeColor: 'ROSE',
      replaceEmptyExisting: false,
    });
    expect(container.textContent).toContain('공동 시즌방 연결이 완료되었어요!');
    expect(getSeasonHouseInvitationIntent()).toBeNull();
  });

  it.each([
    { code: 'INVITATION_EXPIRED', expectedTitle: '만료된 초대 링크예요' },
    { code: 'INVITATION_REVOKED', expectedTitle: '회수된 초대 링크예요' },
    { code: 'INVITATION_USED', expectedTitle: '이미 사용된 초대 링크예요' },
  ])('distinguishes permanent error $code without showing a retry button', async ({ code, expectedTitle }) => {
    api.previewPublicSeasonHouseInvitation.mockRejectedValue({
      response: { status: 409, data: { message: 'fail', data: { errorCode: code } } },
    });

    await act(async () =>
      root.render(
        <SeasonHouseInvite token={VALID_TOKEN} onLogin={vi.fn()} onAccepted={vi.fn()} onExit={vi.fn()} />,
      ),
    );

    expect(container.textContent).toContain(expectedTitle);
    expect(container.textContent).not.toContain('다시 시도');
  });
});

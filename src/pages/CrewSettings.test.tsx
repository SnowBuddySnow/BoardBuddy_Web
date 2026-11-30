// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
    getUserInfo: vi.fn(),
    getCrewInfo: vi.fn(),
    updateCrew: vi.fn(),
    resetCrewPin: vi.fn(),
}));

vi.mock('../services/crew', () => api);
vi.mock('../services/user', () => ({ getUserInfo: api.getUserInfo }));
vi.mock('../services/schools', () => ({ getSchools: async () => [] }));
vi.mock('./Promote', () => ({ default: () => null }));
vi.mock('../components/onboarding/CrewInvitationPanel', () => ({ CrewInvitationPanel: () => null }));

import CrewSettings from './CrewSettings';

describe('CrewSettings separation from SeasonHouseSettings', () => {
    let root: Root;
    let container: HTMLDivElement;

    beforeEach(() => {
        vi.resetAllMocks();
        vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
        vi.stubGlobal('confirm', () => true);
        vi.stubGlobal('alert', vi.fn());
        api.getUserInfo.mockResolvedValue({ userId: 1, role: 'CREW_CAPTAIN', crew: { crewId: 11 } });
        api.updateCrew.mockResolvedValue(undefined);
        container = document.createElement('div');
        document.body.append(container);
        root = createRoot(container);
    });

    afterEach(async () => {
        await act(async () => root.unmount());
        container.remove();
        vi.unstubAllGlobals();
    });

    it.each([
        { savedValue: undefined, nextValue: true },
        { savedValue: true, nextValue: false },
    ])('persists invitation auto-join as $nextValue from Danger Zone', async ({ savedValue, nextValue }) => {
        api.getCrewInfo.mockResolvedValue({
            name: 'Snow Crew',
            dailyCapacity: 10,
            isCapacityLimited: true,
            schoolVerificationRequired: false,
            inviteLinkAutoJoinEnabled: savedValue,
        });
        await act(async () => root.render(<CrewSettings onBack={vi.fn()} />));
        const dangerZone = container.querySelector('section[aria-labelledby="crew-danger-zone"]')!;
        const checkbox = dangerZone.querySelector('input')!;
        expect(checkbox.checked).toBe(savedValue === true);
        await act(async () => checkbox.click());

        const save = Array.from(container.querySelectorAll('button')).find(node => node.textContent?.trim() === '저장하기')!;
        await act(async () => save.click());

        expect(api.updateCrew).toHaveBeenCalledWith(11, expect.objectContaining({ inviteLinkAutoJoinEnabled: nextValue }));
    });

    it('separates season house settings into a navigation card and persists only crew-level fields', async () => {
        api.getCrewInfo.mockResolvedValue({
            name: 'Snow Crew',
            dailyCapacity: 12,
            isCapacityLimited: true,
            seasonHouseId: 5,
            seasonHouseName: '휘닉스 공동 시즌방',
            seasonHouseShared: true,
            schoolVerificationRequired: false,
            schoolVerificationEnforcementEnabled: false,
            verifiedSchoolAutoJoinEnabled: false,
        });
        const onSaved = vi.fn();
        const onSeasonHouseSettingsClick = vi.fn();

        await act(async () =>
            root.render(
                <CrewSettings
                    onBack={vi.fn()}
                    onSaved={onSaved}
                    onSeasonHouseSettingsClick={onSeasonHouseSettingsClick}
                />,
            ),
        );

        expect(container.textContent).not.toContain('예약 오픈 설정');
        expect(container.textContent).not.toContain('시즌방 게스트 예약 사용');
        expect(container.textContent).toContain('공동 사용 중');
        expect(container.textContent).toContain('휘닉스 공동 시즌방');

        const houseLink = Array.from(container.querySelectorAll('button')).find(node =>
            node.textContent?.includes('시즌방 설정으로 이동'),
        )!;
        await act(async () => houseLink.click());
        expect(onSeasonHouseSettingsClick).toHaveBeenCalledOnce();

        const save = Array.from(container.querySelectorAll('button')).find(node => node.textContent?.trim() === '저장하기')!;
        await act(async () => save.click());

        expect(api.updateCrew).toHaveBeenCalledOnce();
        const payload = api.updateCrew.mock.calls[0][1];
        expect(payload.name).toBe('Snow Crew');
        expect(payload).not.toHaveProperty('dailyCapacity');
        expect(payload).not.toHaveProperty('seasonHouseGuestEnabled');
        expect(payload).not.toHaveProperty('teachingEnabled');
        expect(payload).not.toHaveProperty('inviteLinkAutoJoinEnabled');
        expect(onSaved).toHaveBeenCalledOnce();
    });

    it('allows a crew manager to save auto-join policy without sending crew name', async () => {
        api.getUserInfo.mockResolvedValue({ userId: 2, role: 'CREW_MANAGER', crew: { crewId: 11 } });
        api.getCrewInfo.mockResolvedValue({
            name: 'Snow Crew',
            dailyCapacity: 10,
            isCapacityLimited: true,
            schoolVerificationRequired: false,
            schoolVerificationEnforcementEnabled: false,
            verifiedSchoolAutoJoinEnabled: false,
        });

        await act(async () => root.render(<CrewSettings onBack={vi.fn()} />));

        const label = Array.from(container.querySelectorAll('label')).find(node =>
            node.textContent?.includes('학교 이메일 인증 시 자동 승인'),
        )!;
        const checkbox = label.querySelector('input')!;
        await act(async () => checkbox.click());

        const save = Array.from(container.querySelectorAll('button')).find(node => node.textContent?.trim() === '저장하기')!;
        await act(async () => save.click());

        expect(api.updateCrew).toHaveBeenCalledOnce();
        expect(api.updateCrew.mock.calls[0][1].verifiedSchoolAutoJoinEnabled).toBe(true);
        expect(api.updateCrew.mock.calls[0][1]).not.toHaveProperty('crewName');
    });
});

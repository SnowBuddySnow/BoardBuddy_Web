// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
    getUserInfo: vi.fn(),
    getCrewInfo: vi.fn(),
    updateCrew: vi.fn(),
    getApplicants: vi.fn(),
    updateJoinRequests: vi.fn(),
    listCrewInvitations: vi.fn(),
}));

vi.mock('../services/crew', () => api);
vi.mock('../services/user', () => ({ getUserInfo: api.getUserInfo }));
vi.mock('../services/onboarding', () => ({ listCrewInvitations: api.listCrewInvitations }));
vi.mock('../services/schools', () => ({ getSchools: async () => [] }));
vi.mock('./Promote', () => ({ default: () => null }));
vi.mock('../components/onboarding/CrewInvitationPanel', () => ({ CrewInvitationPanel: () => null }));

import CrewSettings from './CrewSettings';

describe('CrewSettings season house guest toggle', () => {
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
    ])('persists 무조건 승인 모드 as $nextValue from the caution settings', async ({ savedValue, nextValue }) => {
        api.getCrewInfo.mockResolvedValue({
            name: 'Snow Crew',
            dailyCapacity: 10,
            isCapacityLimited: true,
            schoolVerificationRequired: false,
            inviteLinkAutoJoinEnabled: savedValue,
        });
        await act(async () => root.render(<CrewSettings onBack={vi.fn()} />));
        const dangerZone = container.querySelector('section[aria-labelledby="crew-caution-settings"]')!;
        const checkbox = dangerZone.querySelector('input')!;
        expect(checkbox.checked).toBe(savedValue === true);
        await act(async () => checkbox.click());

        const save = Array.from(container.querySelectorAll('button')).find(node => node.textContent?.trim() === '저장하기')!;
        await act(async () => save.click());

        expect(api.updateCrew).toHaveBeenCalledWith(11, expect.objectContaining({ inviteLinkAutoJoinEnabled: nextValue }));
    });

    it.each(['CREW_CAPTAIN', 'CREW_MANAGER'])('does not edit or overwrite house policies from crew settings for %s', async role => {
        api.getUserInfo.mockResolvedValue({ userId: 2, role, crew: { crewId: 11 } });
        api.getCrewInfo.mockResolvedValue({ name: 'Snow Crew', dailyCapacity: 10, isCapacityLimited: true, seasonHouseGuestEnabled: false, schoolVerificationRequired: false });
        const onSaved = vi.fn();
        await act(async () => root.render(<CrewSettings onBack={vi.fn()} onSaved={onSaved} />));
        expect(container.textContent).not.toContain('시즌방 게스트 예약 사용');
        expect(container.textContent).not.toContain('예약 오픈 설정');
        expect(container.textContent).not.toContain('운영진 관리');
        const save = Array.from(container.querySelectorAll('button')).find(node => node.textContent?.trim() === '저장하기')!;
        await act(async () => save.click());
        expect(api.updateCrew).toHaveBeenCalledOnce();
        for (const key of ['seasonHouseGuestEnabled', 'dailyCapacity', 'reservationWindowDays', 'reservationOpenDay', 'teachingEnabled']) expect(api.updateCrew.mock.calls[0][1]).not.toHaveProperty(key);
        expect(onSaved).toHaveBeenCalledOnce();
    });

    const button = (name: string) => Array.from(container.querySelectorAll('button')).find(node => node.textContent?.trim() === name)!;

    it('closes join requests after asking about live links and waiting applicants, and turns unconditional approval off', async () => {
        api.getCrewInfo.mockResolvedValue({ name: 'Snow Crew', schoolVerificationRequired: false, inviteLinkAutoJoinEnabled: true });
        api.listCrewInvitations.mockResolvedValue([
            { id: 'live', expiresAt: '2999-01-01T00:00:00Z', maxUses: 5, useCount: 1, revokedAt: null, createdAt: '2026-12-01T00:00:00Z' },
            { id: 'used-up', expiresAt: '2999-01-01T00:00:00Z', maxUses: 1, useCount: 1, revokedAt: null, createdAt: '2026-12-01T00:00:00Z' },
        ]);
        api.getApplicants.mockResolvedValue([{ applicationId: 1, status: 'PENDING' }, { applicationId: 2, status: 'PENDING' }]);
        api.updateJoinRequests.mockResolvedValue({ closed: true, revokedInviteLinks: 1, approvedApplications: 0, rejectedApplications: 2 });
        await act(async () => root.render(<CrewSettings onBack={vi.fn()} />));

        const toggle = container.querySelector<HTMLButtonElement>('button[role="switch"]')!;
        expect(toggle.getAttribute('aria-checked')).toBe('true');
        await act(async () => toggle.click());
        expect(container.textContent).toContain('사용 중인 초대 링크 1개도 파기할게요.');
        expect(container.textContent).toContain('승인을 기다리는 신청이 2건 있어요.');
        expect(button('가입 신청 막기').disabled).toBe(true);

        const revoke = Array.from(container.querySelectorAll('label')).find(node => node.textContent?.includes('초대 링크 1개'))!.querySelector('input')!;
        await act(async () => revoke.click());
        const reject = Array.from(container.querySelectorAll('label')).find(node => node.textContent?.trim() === '모두 거절')!.querySelector('input')!;
        await act(async () => reject.click());
        await act(async () => button('가입 신청 막기').click());

        expect(api.updateJoinRequests).toHaveBeenCalledWith(11, { closed: true, revokeInviteLinks: true, approvePendingApplications: false });
        expect(toggle.getAttribute('aria-checked')).toBe('false');
        expect(container.textContent).toContain('대기 중이던 2명의 신청을 거절했어요.');
        const caution = container.querySelector('section[aria-labelledby="crew-caution-settings"]')!;
        expect(caution.querySelector('input')!.checked).toBe(false);
        expect(api.updateCrew).not.toHaveBeenCalled();
    });

    it('reopens join requests at once without extra questions', async () => {
        api.getCrewInfo.mockResolvedValue({ name: 'Snow Crew', schoolVerificationRequired: false, joinRequestsClosed: true });
        api.updateJoinRequests.mockResolvedValue({ closed: false, revokedInviteLinks: 0, approvedApplications: 0, rejectedApplications: 0 });
        await act(async () => root.render(<CrewSettings onBack={vi.fn()} />));
        const toggle = container.querySelector<HTMLButtonElement>('button[role="switch"]')!;
        expect(toggle.getAttribute('aria-checked')).toBe('false');
        await act(async () => toggle.click());
        expect(api.updateJoinRequests).toHaveBeenCalledWith(11, { closed: false });
        expect(toggle.getAttribute('aria-checked')).toBe('true');
        expect(api.listCrewInvitations).not.toHaveBeenCalled();
    });
});

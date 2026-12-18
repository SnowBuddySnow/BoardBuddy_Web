// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const api = vi.hoisted(() => ({ getDeveloperControls: vi.fn() }));
vi.mock('@boardbuddy/shared/services/developerControls', () => api);
vi.mock('../components/FeatureFlagSettings', () => ({ default: () => <div>flag-panel</div> }));
vi.mock('../components/SignupPolicySettings', () => ({ default: () => <div>policy-panel</div> }));
import DeveloperCenter from './DeveloperCenter';

describe('developer center', () => {
    let root: Root;
    let container: HTMLDivElement;
    const navigate = vi.fn();
    beforeEach(() => {
        vi.resetAllMocks(); vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
        api.getDeveloperControls.mockResolvedValue({ environment: 'staging', settings: {
            seasonHouseReservations: true, crewSchoolVerification: false, eventGuestVerification: false,
            schoolImport: false, phoneVerificationRequired: true, smsTransport: true, schoolEmailTransport: false, backgroundJobs: true,
        } });
        container = document.createElement('div'); document.body.append(container); root = createRoot(container);
    });
    afterEach(async () => { await act(async () => root.unmount()); container.remove(); vi.unstubAllGlobals(); });
    const render = async () => { await act(async () => root.render(<DeveloperCenter onBack={() => {}} onNavigate={navigate} />)); };
    const click = async (text: string) => { const button = Array.from(container.querySelectorAll('button')).find(b => b.textContent?.startsWith(text))!; await act(async () => button.click()); };
    it('does not mount settings for an unauthorized direct visit', async () => {
        api.getDeveloperControls.mockRejectedValue({ isAxiosError: true, response: { status: 403 } }); await render();
        expect(container.textContent).toContain('개발자 계정으로 로그인');
        expect(container.textContent).not.toContain('flag-panel'); expect(container.querySelector('nav')).toBeNull();
    });
    it('groups existing policies with flags and read-only deployment settings', async () => {
        await render(); expect(container.textContent).toContain('staging'); expect(container.textContent).toContain('flag-panel');
        await click('가입 정책'); expect(container.textContent).toContain('policy-panel'); expect(container.textContent).not.toContain('flag-panel');
        await click('배포 설정'); expect(container.textContent).toContain('VITE_EVENTS_ENABLED');
        expect(container.textContent).toContain('SOLAPI_ENABLED'); expect(container.textContent).toContain('배포로 변경');
        expect(container.querySelector('input')).toBeNull(); expect(container.querySelector('select')).toBeNull();
        await click('관리 도구'); await click('사용자 권한'); expect(navigate).toHaveBeenCalledWith('user_admin');
    });
});

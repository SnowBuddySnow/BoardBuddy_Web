// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ registerUnmanagedCrews: vi.fn(), createCrew: vi.fn(), getCrewAdminData: vi.fn(), reviewCrew: vi.fn(), affiliateCrewSchool: vi.fn() }));
vi.mock('@boardbuddy/shared/services/crewAdmin', () => api);
import CrewAdmin from './CrewAdmin';

describe('immediate crew creation', () => {
    let container: HTMLDivElement;
    let root: Root;
    const onCreated = vi.fn();
    beforeEach(() => {
        vi.resetAllMocks();
        vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
        api.getCrewAdminData.mockResolvedValue({ crews: [], schools: [], developerAccess: false });
        container = document.createElement('div'); document.body.append(container); root = createRoot(container);
    });
    afterEach(async () => { await act(async () => root.unmount()); container.remove(); vi.unstubAllGlobals(); });
    const render = async () => { await act(async () => root.render(<CrewAdmin onBack={vi.fn()} onCreated={onCreated} />)); };
    const submit = async () => {
        const input = container.querySelector('input')!;
        await act(async () => {
            Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, '  New Crew  ');
            input.dispatchEvent(new Event('input', { bubbles: true }));
        });
        await act(async () => container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    };
    it('validates pasted schools and registers the directory without creating a captain', async () => {
        api.getCrewAdminData.mockResolvedValue({ crews: [], schools: [{ id: 3, name: '테스트대학교' }], developerAccess: true });
        api.registerUnmanagedCrews.mockResolvedValue([{ id: 1 }]);
        await act(async () => root.render(<CrewAdmin mode="review" onBack={vi.fn()} />));
        const field = container.querySelector('textarea')!;
        const send = async (value: string) => {
            await act(async () => {
                Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(field, value);
                field.dispatchEvent(new Event('input', { bubbles: true }));
            });
            await act(async () => field.form!.requestSubmit());
        };
        await send('가, 없는학교');
        expect(container.textContent).toContain('학교를 찾지 못했어요');
        expect(api.registerUnmanagedCrews).not.toHaveBeenCalled();
        await send('가, 테스트대학교\n나');
        expect(api.registerUnmanagedCrews).toHaveBeenCalledWith([{ name: '가', schoolId: 3 }, { name: '나', schoolId: null }]);
        expect(container.textContent).toContain('새로 등록한 크루 1개 · 중복으로 건너뛴 크루 1개');
        expect(api.createCrew).not.toHaveBeenCalled();
    });
    it('continues immediately after creation without a developer review', async () => {
        api.createCrew.mockResolvedValue({ id: 17, name: 'New Crew', status: 'ACTIVE', approvalStatus: 'APPROVED' });
        await render();
        expect(container.textContent).toContain('바로 회장으로 연결되어');
        expect(container.textContent).not.toContain('관리자 승인 후');
        await submit();
        expect(api.createCrew).toHaveBeenCalledExactlyOnceWith({ name: 'New Crew', profileImageUrl: null });
        expect(onCreated).toHaveBeenCalledOnce();
        expect(api.reviewCrew).not.toHaveBeenCalled();
    });
    it('keeps the name and does not continue after a failed creation', async () => {
        api.createCrew.mockRejectedValue(new Error('A crew with this name already exists'));
        await render(); await submit();
        expect(onCreated).not.toHaveBeenCalled();
        expect(container.querySelector('input')!.value).toBe('  New Crew  ');
        expect(container.textContent).toContain('같은 이름의 크루가 이미 있어요.');
        expect(container.textContent).not.toContain('A crew with this name already exists');
    });
    it('preserves the existing pending request safeguard', async () => {
        api.getCrewAdminData.mockResolvedValue({ crews: [{ id: 1, name: 'Beta Crew', approvalStatus: 'PENDING' }], schools: [], developerAccess: false });
        await render();
        const button = Array.from(container.querySelectorAll('button')).find(item => item.textContent === '기존 요청을 검토 중입니다')!;
        expect(button.disabled).toBe(true);
        expect(api.createCrew).not.toHaveBeenCalled();
    });
});

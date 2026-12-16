// @vitest-environment jsdom
import { act, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('@boardbuddy/shared/lib/axios', () => ({ default: http }));
import MemberStats from './MemberStats';
import Promote from './Promote';
import CrewDetail from './CrewDetail';
import CrewMember from './CrewMember';

/** A failed load must read as a failure with a retry, never as "nothing here" (synthetic HTTP only). */
describe('load failures show an error with retry instead of an empty result', () => {
    let root: Root;
    let container: HTMLDivElement;
    let failing: boolean;
    const result = (data: unknown) => ({ data: { data } });

    beforeEach(() => {
        vi.resetAllMocks(); vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        failing = true;
        http.get.mockImplementation(async (path: string) => {
            if (failing) throw new Error('network down');
            if (path === '/users/me') return result({ userId: 7, role: 'CREW_MEMBER', crew: { crewId: 1, crewName: '보드버디' } });
            if (/^\/crews\/1$/.test(path)) return result({ crew_id: 1, name: '보드버디', univ: '버디대', president_name: '', member_count: 0 });
            if (/\/(usage-statistics|managers|members)$/.test(path) || path.includes('usage-statistics')) return result([]);
            throw new Error(`Unexpected synthetic GET: ${path}`);
        });
        container = document.createElement('div'); document.body.append(container); root = createRoot(container);
    });
    afterEach(() => { act(() => root.unmount()); container.remove(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

    const render = async (element: ReactElement) => { await act(async () => { root.render(element); }); await act(async () => { await Promise.resolve(); }); };
    const retry = async () => {
        failing = false;
        const button = [...container.querySelectorAll('button')].find((item) => item.textContent?.includes('다시 시도'));
        expect(button).toBeTruthy();
        await act(async () => { button!.click(); });
        await act(async () => { await Promise.resolve(); });
    };

    it('member stats: failure is an alert, retry shows the real empty state', async () => {
        await render(<MemberStats crewId={1} onBack={() => undefined} />);
        expect(container.querySelector('[role="alert"]')?.textContent).toContain('이용 기록을 불러오지 못했어요');
        expect(container.textContent).not.toContain('기록이 없습니다');
        await retry();
        expect(container.querySelector('[role="alert"]')).toBeNull();
        expect(container.textContent).toContain('기록이 없습니다');
    });

    it('promote: failure is an alert instead of an empty manager list', async () => {
        await render(<Promote crewId={1} onBack={() => undefined} />);
        expect(container.querySelector('[role="alert"]')?.textContent).toContain('목록을 불러오지 못했어요');
        expect(container.textContent).not.toContain('운영진이 없습니다');
        await retry();
        expect(container.textContent).toContain('운영진이 없습니다');
    });

    it('crew detail: failure is an alert instead of "crew not found"', async () => {
        await render(<CrewDetail onBack={() => undefined} onCalendarClick={() => undefined} onMemberClick={() => undefined} seasonAvailable />);
        expect(container.querySelector('[role="alert"]')?.textContent).toContain('크루 정보를 불러오지 못했어요');
        expect(container.textContent).not.toContain('찾을 수 없습니다');
        await retry();
        expect(container.querySelector('[role="alert"]')).toBeNull();
    });

    it('crew members: failure is an alert and hides the empty role sections', async () => {
        await render(<CrewMember onBack={() => undefined} />);
        expect(container.querySelector('[role="alert"]')?.textContent).toContain('크루 멤버를 불러오지 못했어요');
        expect(container.textContent).not.toContain('부원 (0)');
        await retry();
        expect(container.querySelector('[role="alert"]')).toBeNull();
    });
});

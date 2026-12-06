// @vitest-environment jsdom
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('../lib/axios', () => ({ default: http }));
// Exercise page effects without conflating them with the unchanged calendar widget.
vi.mock('../components/Calendar', () => ({ Calendar: ({ onDayClick, headerRight }: { onDayClick: (day: number) => void; headerRight?: ReactNode }) => (
    <div>{headerRight}<button onClick={() => onDayClick(19)}>Synthetic day 19</button></div>
) }));
import MemberStats from './MemberStats';
import Promote from './Promote';
import Reservation from './Reservation';
import ReservationStats from './ReservationStats';
import MyReservations from './MyReservations';

describe('page fetch dependencies and reservation cache refresh (synthetic HTTP only)', () => {
    let root: Root;
    let container: HTMLDivElement;
    let dayData: unknown;
    const result = (data: unknown) => ({ data: { data } });
    beforeEach(() => {
        vi.resetAllMocks(); vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true); vi.stubGlobal('alert', vi.fn());
        vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-02-19T09:00:00Z'));
        localStorage.clear(); sessionStorage.clear();
        dayData = { bookable: true, date: '2026-02-19', confirmedCount: 0, reservations: [] };
        http.get.mockImplementation(async (path: string) => {
            if (path.endsWith('/season-stays/pass')) return result({ registered: false });
            if (path === '/users/me') return result({ userId: 7, crew: { crewId: 1 } });
            if (path === '/users/me/reservations') return result([]);
            if (/^\/crews\/[12]$/.test(path)) return result({ dailyCapacity: 2 });
            if (/\/(usage-statistics|managers|members)$/.test(path)) return result([]);
            if (path.includes('/calendar/my?')) return result({ my_reservations: [], usage_count: 0 });
            if (path.includes('/calendar?')) return result({ calendar: [], my_reservations: [] });
            if (path.includes('/reservations/days/')) return result(dayData);
            throw new Error(`Unexpected synthetic GET: ${path}`);
        });
        http.post.mockResolvedValue(result({ results: [{ date: '2026-02-19', success: true, status: 'CONFIRMED' }] }));
        container = document.createElement('div'); document.body.append(container); root = createRoot(container);
    });
    afterEach(async () => {
        await act(async () => root.unmount()); container.remove(); localStorage.clear();
        vi.useRealTimers(); vi.unstubAllGlobals();
    });
    const countGets = (fragment: string) => http.get.mock.calls.filter(([path]) => String(path).includes(fragment)).length;
    const agree = async () => { await act(async () => (container.querySelector('[aria-label="숙박일 안내"] input') as HTMLInputElement).click()); };
    const click = async (text: string) => {
        const button = Array.from(container.querySelectorAll('button')).find(node => node.textContent?.trim() === text);
        expect(button, text).toBeTruthy(); await act(async () => button!.click());
    };

    it('keeps roster crowns and gender filters when toggling neutral-name gender marks', async () => {
        dayData = { bookable: true, confirmedCount: 2, reservations: [
            { reservationId: 1, status: 'CONFIRMED', participantName: '가나', participantGender: 'MALE', memberRole: 'CREW_CAPTAIN', crewId: 1 },
            { reservationId: 2, status: 'CONFIRMED', participantName: '다라', participantGender: 'FEMALE', memberRole: 'CREW_MEMBER', crewId: 1 },
            { reservationId: 3, status: 'WAITING', participantName: '숨긴대기자', participantGender: 'MALE', participantAccountId: 99, crewId: 1 },
        ] };
        await act(async () => root.render(<ReservationStats onBack={vi.fn()} />));
        await click('Synthetic day 19');
        const rows = () => Array.from(container.querySelectorAll('.reservation-member-row'));
        expect(rows()).toHaveLength(2);
        expect(rows()[0].textContent).toContain('가나');
        expect(container.querySelector('[data-role="CREW_CAPTAIN"]')).toBeTruthy();
        const genderSwitch = Array.from(container.querySelectorAll('[role="switch"]')).find(node => node.textContent?.includes('성별 표시')) as HTMLButtonElement;
        expect(genderSwitch).toBeTruthy();
        if (genderSwitch.getAttribute('aria-checked') !== 'true') await act(async () => genderSwitch.click());
        expect(container.querySelectorAll('[data-gender]')).toHaveLength(2);
        await act(async () => genderSwitch.click());
        expect(container.querySelectorAll('[data-gender]')).toHaveLength(0);
        expect(container.querySelector('[data-role="CREW_CAPTAIN"]')).toBeTruthy();
        await click('여 1');
        expect(rows()).toHaveLength(1);
        expect(rows()[0].textContent).toContain('다라');
        expect(container.textContent).not.toContain('숨긴대기자');
        expect(http.post).not.toHaveBeenCalled();
    });

    it('refetches usage stats for a new crew/sort, not for unrelated parent renders', async () => {
        await act(async () => root.render(<MemberStats crewId={1} onBack={vi.fn()} />));
        await act(async () => root.render(<MemberStats crewId={1} onBack={vi.fn()} />));
        expect(countGets('/usage-statistics')).toBe(1);
        await act(async () => root.render(<MemberStats crewId={2} onBack={vi.fn()} />));
        expect(countGets('/usage-statistics')).toBe(2);
        await act(async () => {
            const select = container.querySelector('select')!;
            select.value = 'usageCount-desc'; select.dispatchEvent(new Event('change', { bubbles: true }));
        });
        expect(countGets('/usage-statistics')).toBe(3);
        expect(http.get).toHaveBeenLastCalledWith('/crews/2/usage-statistics', expect.objectContaining({ params: expect.objectContaining({ sortBy: 'usageCount', sortOrder: 'desc' }) }));
    });

    it('reloads manager/member lists only when the crew changes, without role writes', async () => {
        await act(async () => root.render(<Promote crewId={1} onBack={vi.fn()} />));
        await act(async () => root.render(<Promote crewId={1} onBack={vi.fn()} />));
        expect(countGets('/managers')).toBe(1);
        await act(async () => root.render(<Promote crewId={2} onBack={vi.fn()} />));
        expect(countGets('/managers')).toBe(2); expect(countGets('/members')).toBe(2);
        expect(http.post).not.toHaveBeenCalled();
    });

    it('reloads guest reservation settings for a new crew without fetching a member identity', async () => {
        await act(async () => root.render(<Reservation isGuest guestCrewId={1} onBack={vi.fn()} />));
        await act(async () => root.render(<Reservation isGuest guestCrewId={1} onBack={vi.fn()} />));
        expect(http.get).toHaveBeenCalledTimes(1);
        await act(async () => root.render(<Reservation isGuest guestCrewId={2} onBack={vi.fn()} />));
        expect(http.get).toHaveBeenCalledTimes(2); expect(http.get).toHaveBeenLastCalledWith('/crews/2');
    });

    it('fetches the initial personal calendar once after resolving the crew', async () => {
        await act(async () => root.render(<MyReservations onBack={vi.fn()} />));
        expect(countGets('/calendar/my?')).toBe(1);
        await act(async () => root.render(<MyReservations onBack={vi.fn()} />));
        expect(countGets('/calendar/my?')).toBe(1);
    });

    it('caches an empty day without starting a fetch loop on state updates', async () => {
        dayData = null;
        await act(async () => root.render(<ReservationStats onBack={vi.fn()} />));
        await act(async () => root.render(<ReservationStats onBack={vi.fn()} />));
        await click('Synthetic day 19');
        expect(countGets('/reservations/days/')).toBe(1);
        expect(http.post).not.toHaveBeenCalled();
    });

    it('refreshes cached day details after a successful reservation write', async () => {
        await act(async () => root.render(<ReservationStats onBack={vi.fn()} />));
        await click('Synthetic day 19');
        expect(container.textContent).toContain('2월 19일');
        expect(countGets('/reservations/days/')).toBe(1);
        dayData = { bookable: true, date: '2026-02-19', confirmedCount: 1, reservations: [] };
        await agree(); await click('예약하기');
        expect(http.post).toHaveBeenCalledOnce();
        expect(countGets('/reservations/days/')).toBe(2);
        expect(container.textContent).toContain('확정 1/2');
    });
    it('does not report a rejected booking as success or issue a refresh', async () => {
        http.post.mockResolvedValue(result({ results: [{ date: '2026-02-19', success: false, message: '접수 전입니다.' }] }));
        await act(async () => root.render(<ReservationStats onBack={vi.fn()} />));
        await agree(); await click('예약하기');
        expect(alert).toHaveBeenCalledWith(expect.stringContaining('접수 전입니다.'));
        expect(countGets('/reservations/days/')).toBe(1);
    });

    it('coalesces repeated clicks while a booking is pending', async () => {
        let finish!: (value: unknown) => void;
        http.post.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
        await act(async () => root.render(<ReservationStats onBack={vi.fn()} />));
        await agree();
        const button = Array.from(container.querySelectorAll('button')).find(node => node.textContent?.trim() === '예약하기')!;
        await act(async () => { button.click(); button.click(); });
        expect(http.post).toHaveBeenCalledOnce();
        expect((button as HTMLButtonElement).disabled).toBe(true);
        await act(async () => finish(result({ results: [{ date: '2026-02-19', success: true, status: 'CONFIRMED' }] })));
    });

    it('shows a processing notice for a delayed request and closes it after the response', async () => {
        vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
        vi.setSystemTime(new Date('2026-02-19T09:00:00Z'));
        let finish!: (value: unknown) => void;
        http.post.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
        await act(async () => root.render(<ReservationStats onBack={vi.fn()} />));
        await agree(); await click('예약하기');
        await act(async () => vi.advanceTimersByTime(800));
        expect(container.textContent).toContain('예약 요청을 처리하고 있어요');
        expect(http.post).toHaveBeenCalledOnce();
        await act(async () => finish(result({ results: [{ date: '2026-02-19', success: true, status: 'CONFIRMED' }] })));
        expect(container.textContent).not.toContain('예약 요청을 처리하고 있어요');
    });

    it('toggles the personal overlay by pointer and keyboard without refetching the active member month', async () => {
        await act(async () => root.render(<ReservationStats onBack={vi.fn()} />));
        const toggle = container.querySelector('[role="switch"]') as HTMLElement;
        expect(toggle.getAttribute('aria-checked')).toBe('false');
        await act(async () => toggle.click());
        expect(toggle.getAttribute('aria-checked')).toBe('true');
        await act(async () => toggle.click());
        expect(toggle.getAttribute('aria-checked')).toBe('false');
        await act(async () => toggle.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })));
        expect(toggle.getAttribute('aria-checked')).toBe('true');
        expect(countGets('/calendar?')).toBe(1);
    });

    it('disables unopened dates and displays the server opening time', async () => {
        dayData = { bookable: false, opensAt: '2026-02-20T18:00:00', unavailableReason: 'NOT_OPEN_YET', confirmedCount: 0, reservations: [] };
        await act(async () => root.render(<ReservationStats onBack={vi.fn()} />));
        expect(container.textContent).toContain('2026.02.20 18:00 오픈 예정');
        const button = Array.from(container.querySelectorAll('button')).find(node => node.textContent?.trim() === '예약 오픈 전') as HTMLButtonElement;
        expect(button.disabled).toBe(true);
        await act(async()=>button.click()); expect(http.post).not.toHaveBeenCalled();
    });

    it('labels a closed booking period as closed and prevents another application', async () => {
        dayData = { bookable: false, cancellable: false, unavailableReason: 'BOOKING_CLOSED', confirmedCount: 0, reservations: [] };
        await act(async () => root.render(<ReservationStats onBack={vi.fn()} />));
        expect(container.textContent).toContain('신청·취소가 마감되었어요.');
        const button = Array.from(container.querySelectorAll('button')).find(node => node.textContent?.trim() === '신청 마감') as HTMLButtonElement;
        expect(button.disabled).toBe(true);
        await act(async () => button.click()); expect(http.post).not.toHaveBeenCalled();
    });

    it('disables cancellation of an existing reservation when the server closes cancellation', async () => {
        dayData = { bookable: false, cancellable: false, unavailableReason: 'BOOKING_CLOSED', confirmedCount: 1, reservations: [] };
        const get = http.get.getMockImplementation()!;
        http.get.mockImplementation(async (path: string) => path.includes('/calendar?')
            ? result({ calendar: [], my_reservations: [{ date: '2026-02-19', status: 'confirmed', reservation_id: 19 }] })
            : get(path));
        await act(async () => root.render(<ReservationStats onBack={vi.fn()} />));
        const button = Array.from(container.querySelectorAll('button')).find(node => node.textContent?.trim() === '취소 불가') as HTMLButtonElement;
        expect(button.disabled).toBe(true);
        await act(async () => button.click());
        expect(container.textContent).not.toContain('예약을 취소할까요?');
    });

});

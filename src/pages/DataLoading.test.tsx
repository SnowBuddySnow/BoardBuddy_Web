// @vitest-environment jsdom
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), bookingPost: vi.fn() }));
vi.mock('../lib/axios', () => ({ default: http }));
// Exercise page effects without conflating them with the unchanged calendar widget.
vi.mock('../components/Calendar', () => ({ Calendar: ({ onDayClick, renderDay, headerRight }: { onDayClick?: (day: number) => void; renderDay?: (day: number) => ReactNode; headerRight?: ReactNode }) => (
    <div>{headerRight}{[19, 20].map(day => <span key={day} data-synthetic-day={day}>{!onDayClick && renderDay ? renderDay(day) : <button onClick={() => onDayClick?.(day)}>Synthetic day {day}</button>}</span>)}</div>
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
        http.bookingPost.mockResolvedValue(result({ results: [{ date: '2026-02-19', success: true, status: 'CONFIRMED' }] }));
        http.post.mockImplementation((path: string, payload: unknown) => path.endsWith('/admission')
            ? Promise.resolve(result({ status: 'ADMITTED', sequence: 1, position: 1, expiresAt: Date.now() + 30_000, pollAfterMs: 500 }))
            : http.bookingPost(path, payload));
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
        // The 성별 표시 switch lives in the roster's 보기 menu, not in the panel (#9).
        const findSwitch = () => Array.from(container.querySelectorAll('[role="switch"]')).find(node => node.textContent?.includes('성별 표시')) as HTMLButtonElement | undefined;
        expect(findSwitch()).toBeUndefined();
        const view = container.querySelector<HTMLButtonElement>('button[aria-label^="보기"]')!;
        await act(async () => view.click());
        expect(view.getAttribute('aria-expanded')).toBe('true');
        expect(Array.from(container.querySelectorAll('input[type="radio"]')).map(input => input.parentElement?.textContent)).toEqual(['기본', '예약순', '이름순']);
        const genderSwitch = findSwitch()!;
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

    it('folds a manager\'s own booking into one line under the roster (#9)', async () => {
        dayData = { bookable: true, date: '2026-02-19', confirmedCount: 1, canManageReservations: true, reservations: [
            { reservationId: 1, status: 'CONFIRMED', participantName: '가나', crewId: 1 },
        ] };
        await act(async () => root.render(<ReservationStats onBack={vi.fn()} />));
        await click('Synthetic day 19');
        const fold = container.querySelector<HTMLButtonElement>('button[aria-controls="my-booking-for-day"]')!;
        expect(fold.textContent).toBe('내 예약 · 예약 없음');
        expect(fold.getAttribute('aria-expanded')).toBe('false');
        expect(container.querySelector<HTMLElement>('#my-booking-for-day')!.hidden).toBe(true);
        await act(async () => fold.click());
        expect(container.querySelector<HTMLElement>('#my-booking-for-day')!.hidden).toBe(false);
        expect(container.querySelector('#my-booking-for-day')!.textContent).toContain('예약하기');
    });

    it('hides the disabled cancel button on a past night', async () => {
        http.get.mockImplementation(async (path: string) => {
            if (path.endsWith('/season-stays/pass')) return result({ registered: false });
            if (path === '/users/me') return result({ userId: 7, crew: { crewId: 1 } });
            if (/^\/crews\/[12]$/.test(path)) return result({ dailyCapacity: 2 });
            if (path.includes('/calendar?')) return result({ calendar: [], my_reservations: [{ date: '2026-02-19', status: 'confirmed' }] });
            if (path.includes('/reservations/days/')) return result({ bookable: false, unavailableReason: 'PAST_DATE', cancellable: false, date: '2026-02-19', confirmedCount: 1, reservations: [] });
            return result([]);
        });
        await act(async () => root.render(<ReservationStats onBack={vi.fn()} />));
        await click('Synthetic day 19');
        expect(container.textContent).not.toContain('취소 불가');
        expect(container.textContent).not.toContain('예약 취소하기');
        // It is the user's own booked night, so no booking button either.
        expect(Array.from(container.querySelectorAll('button')).some(button => /예약하기|신청 마감|예약 오픈 전/.test(button.textContent ?? ''))).toBe(false);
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
        expect(http.bookingPost).toHaveBeenCalledOnce();
        expect(countGets('/reservations/days/')).toBe(2);
        expect(container.textContent).toContain('확정 1/2');
    });
    it('does not report a rejected booking as success or issue a refresh', async () => {
        http.bookingPost.mockResolvedValue(result({ results: [{ date: '2026-02-19', success: false, message: '접수 전입니다.' }] }));
        await act(async () => root.render(<ReservationStats onBack={vi.fn()} />));
        await agree(); await click('예약하기');
        expect(alert).toHaveBeenCalledWith(expect.stringContaining('접수 전입니다.'));
        expect(countGets('/reservations/days/')).toBe(1);
    });

    it('coalesces repeated clicks while a booking is pending', async () => {
        let finish!: (value: unknown) => void;
        http.bookingPost.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
        await act(async () => root.render(<ReservationStats onBack={vi.fn()} />));
        await agree();
        const button = Array.from(container.querySelectorAll('button')).find(node => node.textContent?.trim() === '예약하기')!;
        await act(async () => { button.click(); button.click(); });
        expect(http.bookingPost).toHaveBeenCalledOnce();
        expect((button as HTMLButtonElement).disabled).toBe(true);
        await act(async () => finish(result({ results: [{ date: '2026-02-19', success: true, status: 'CONFIRMED' }] })));
    });

    it('shows a processing notice for a delayed request and closes it after the response', async () => {
        vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
        vi.setSystemTime(new Date('2026-02-19T09:00:00Z'));
        let finish!: (value: unknown) => void;
        http.bookingPost.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
        await act(async () => root.render(<ReservationStats onBack={vi.fn()} />));
        await agree(); await click('예약하기');
        await act(async () => vi.advanceTimersByTime(800));
        expect(container.textContent).toContain('예약 요청을 처리하고 있어요');
        expect(http.bookingPost).toHaveBeenCalledOnce();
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

    it.each(['crew', 'personal'])('shows admission before quick booking from the %s calendar', async page => {
        vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
        vi.setSystemTime(new Date('2026-02-19T09:00:00Z'));
        http.post.mockImplementation((path: string, payload: { action?: string }) => {
            if (path.endsWith('/admission')) return Promise.resolve(result({
                status: payload.action === 'JOIN' ? 'WAITING' : 'ADMITTED', sequence: 1,
                position: payload.action === 'JOIN' ? 2 : 1, expiresAt: null, pollAfterMs: 500,
            }));
            return http.bookingPost(path, payload);
        });
        await act(async () => root.render(page === 'crew'
            ? <ReservationStats initialDate="2026-02-19" onBack={vi.fn()} />
            : <MyReservations initialDate="2026-02-19" onBack={vi.fn()} />));
        await agree(); await click('예약하기');
        expect(container.querySelector('[aria-label="신청 대기실"]')).not.toBeNull();
        expect(http.bookingPost).not.toHaveBeenCalled();
        await act(async () => { await vi.advanceTimersByTimeAsync(500); });
        expect(http.bookingPost).toHaveBeenCalledWith('/crews/1/reservations', { dates: ['2026-02-19'], guestId: undefined, stayPolicyVersion: 1 });
        expect(http.bookingPost).toHaveBeenCalledTimes(1);
        expect(alert).toHaveBeenCalledWith(expect.stringContaining('예약이 확정됐어요'));
    });

    it.each(['crew', 'personal', 'batch'])('shows the admission business reason on the %s reservation screen', async page => {
        localStorage.setItem('phone_sharing_consent_preference', 'always');
        http.post.mockRejectedValue({ isAxiosError: true, message: 'Request failed with status code 409',
            response: { status: 409, data: { message: '신청 기간이 마감되었습니다.' } } });
        await act(async () => root.render(page === 'crew'
            ? <ReservationStats initialDate="2026-02-19" onBack={vi.fn()} />
            : page === 'personal' ? <MyReservations initialDate="2026-02-19" onBack={vi.fn()} />
                : <Reservation initialDate="2026-02-19" onBack={vi.fn()} />));
        await agree(); await click(page === 'batch' ? '1일 예약 신청' : '예약하기');
        expect(http.bookingPost).not.toHaveBeenCalled();
        if (page === 'personal') {
            expect(container.textContent).toContain('신청 기간이 마감되었습니다.');
            expect(container.textContent).not.toContain('Request failed with status code');
        } else {
            expect(alert).toHaveBeenCalledWith(expect.stringContaining('신청 기간이 마감되었습니다.'));
            if (page === 'batch') expect(alert).not.toHaveBeenCalledWith(expect.stringContaining('일부 날짜'));
        }
    });

    it('does not keep a carried-over date that cannot be booked yet, but keeps a bookable one', async () => {
        // 2026-02-21 opens on Saturday 00:00 (crew default), after the faked "now" of 2026-02-19.
        await act(async () => root.render(<Reservation initialDate="2026-02-21" onBack={vi.fn()} />));
        expect(container.textContent).not.toContain('1일 선택');
        expect(container.textContent).not.toContain('2/21');
        await act(async () => root.unmount());
        root = createRoot(container);
        await act(async () => root.render(<Reservation initialDate="2026-02-19" onBack={vi.fn()} />));
        expect(container.textContent).toContain('1일 선택');
        expect(container.textContent).toContain('2/19');
    });

    it('shows Korean instead of an English server reason when a booking is refused', async () => {
        localStorage.setItem('phone_sharing_consent_preference', 'always');
        http.post.mockRejectedValue({ isAxiosError: true, message: 'Request failed with status code 400',
            response: { status: 400, data: { message: 'The waiting room opens 30 minutes before applications open' } } });
        await act(async () => root.render(<Reservation initialDate="2026-02-19" onBack={vi.fn()} />));
        await agree(); await click('1일 예약 신청');
        const shown = [container.textContent, ...vi.mocked(alert).mock.calls.map(([text]) => String(text))].join('\n');
        expect(shown).not.toMatch(/waiting room|Request failed/);
        expect(shown).toContain('선택한 날짜를 지금은 신청할 수 없어요.');
    });

    it('books every selected date in one admitted request and shows the server reason for a failed date', async () => {
        localStorage.setItem('phone_sharing_consent_preference', 'always');
        http.bookingPost.mockResolvedValue(result({ results: [
            { date: '2026-02-19', success: true, status: 'CONFIRMED' },
            { date: '2026-02-20', success: false, message: '두 번째 날짜의 접수가 마감되었습니다.' },
        ] }));
        await act(async () => root.render(<Reservation initialDate="2026-02-19" onBack={vi.fn()} />));
        await act(async () => (container.querySelector('[data-synthetic-day="20"] button') as HTMLButtonElement).click());
        await agree(); await click('2일 예약 신청');
        const admissions = http.post.mock.calls.filter(([path]) => String(path).endsWith('/admission'));
        expect(admissions.map(([, payload]) => (payload as { action: string }).action)).toEqual(['JOIN', 'LEAVE']);
        expect(http.bookingPost).toHaveBeenCalledExactlyOnceWith('/crews/1/reservations',
            { dates: ['2026-02-19', '2026-02-20'], guestId: undefined, stayPolicyVersion: 1, phoneSharingConsent: true });
        expect(alert).toHaveBeenCalledWith(expect.stringContaining('예약하지 못한 날짜가 있어요'));
        expect(alert).toHaveBeenCalledWith(expect.stringContaining('두 번째 날짜의 접수가 마감되었습니다.'));
    });

});

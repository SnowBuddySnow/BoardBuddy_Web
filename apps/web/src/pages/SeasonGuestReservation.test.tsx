// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const api = vi.hoisted(() => ({ previewGuestInvitation: vi.fn(), startSeasonGuestPhone: vi.fn(), confirmSeasonGuestPhone: vi.fn(), getSeasonGuestAvailability: vi.fn(), getSeasonGuestReservations: vi.fn(), reserveSeasonGuest: vi.fn(), guestClient: {} }));
const admission = vi.hoisted(() => ({ run: vi.fn(), view: null, cancel: vi.fn() }));
vi.mock('@boardbuddy/shared/services/seasonGuest', () => api);
vi.mock('../hooks/useApplicationAdmission', () => ({ useApplicationAdmission: () => admission }));
import { AdmissionCancelled } from '@boardbuddy/shared/lib/applicationAdmission';
import SeasonGuestReservation from './SeasonGuestReservation';

describe('season guest self booking', () => {
    let root: Root; let container: HTMLDivElement;
    const token = 't'.repeat(43); const proof = 'p'.repeat(43);
    const button = (text: string) => Array.from(container.querySelectorAll('button')).find(node => node.textContent?.trim() === text)!;
    const field = (name: string) => Array.from(container.querySelectorAll('label')).find(node => node.textContent?.startsWith(name))!.querySelector('input')!;
    const fill = async (name: string, value: string) => { await act(async () => { const input = field(name); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value); input.dispatchEvent(new Event('input', { bubbles: true })); }); };
    beforeEach(async () => {
        vi.resetAllMocks(); vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
        api.previewGuestInvitation.mockResolvedValue({ targetType: 'SEASON', crewName: '초대한 크루', perNightFeeKrw: 15000, partnerCrewNames: ['함께 쓰는 크루'] });
        api.startSeasonGuestPhone.mockResolvedValue({ challengeId: 'otp-1', retryAfterSeconds: 0 });
        api.confirmSeasonGuestPhone.mockResolvedValue({ bookingToken: proof, name: '게스트', expiresAt: '2026-12-12T11:00:00' });
        api.getSeasonGuestAvailability.mockResolvedValue([{ date: '2026-12-14', bookable: true }, { date: '2026-12-15', bookable: true }]);
        api.getSeasonGuestReservations.mockResolvedValue([]);
        admission.run.mockImplementation(async (_request, submit) => submit('ticket'));
        vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-12T00:00:00Z'));
        container = document.createElement('div'); document.body.append(container); root = createRoot(container);
        await act(async () => root.render(<SeasonGuestReservation token={token} onBack={vi.fn()} />));
    });
    afterEach(async () => { await act(async () => root.unmount()); container.remove(); vi.useRealTimers(); vi.unstubAllGlobals(); });
    async function verify() {
        await fill('이름', '게스트'); await fill('휴대전화번호', '01012345678');
        await act(async () => container.querySelector<HTMLInputElement>('input[type=checkbox]')!.click());
        await act(async () => button('인증번호 받기').click()); await fill('인증번호', '123456');
        // Collection alone is not enough: provision to the crews is its own agreement.
        expect(button('본인 인증하고 날짜 선택').disabled).toBe(true);
        await act(async () => container.querySelectorAll<HTMLInputElement>('input[type=checkbox]')[1].click());
        await act(async () => button('본인 인증하고 날짜 선택').click());
    }
    const day = (n: number) => container.querySelector<HTMLButtonElement>(`button[aria-label="2026년 12월 ${n}일"]`)!;
    it('requires phone verification and privacy consent before exposing dates, and binds booking to its proof', async () => {
        expect(day(14)).toBeNull(); expect(button('본인 인증하고 날짜 선택').disabled).toBe(true);
        expect(container.textContent).toContain('초대한 크루 운영진'); expect(container.textContent).toContain('함께 쓰는 크루');
        await verify();
        expect(api.confirmSeasonGuestPhone).toHaveBeenCalledExactlyOnceWith(token, 'otp-1', '123456', '게스트', true, true);
        expect(day(13).disabled).toBe(true);
        await act(async () => day(14).click()); expect(button('1박 예약 신청').disabled).toBe(true);
        await act(async () => container.querySelector<HTMLInputElement>('input[type=checkbox]')!.click());
        api.reserveSeasonGuest.mockResolvedValue([{ date: '2026-12-14', success: true, status: 'PENDING_APPROVAL', reservationCode: 'RE-1' }]);
        await act(async () => { button('1박 예약 신청').click(); button('1박 예약 신청').click(); });
        expect(admission.run).toHaveBeenCalledTimes(1);
        expect(api.reserveSeasonGuest).toHaveBeenCalledExactlyOnceWith(proof, ['2026-12-14'], 'ticket');
        expect(container.textContent).toContain('운영진 승인 대기'); expect(container.textContent).toContain('예약번호 RE-1');
    });
    it('keeps dates and consent for retry without an error when the guest leaves the queue', async () => {
        await verify();
        await act(async () => day(14).click());
        await act(async () => container.querySelector<HTMLInputElement>('input[type=checkbox]')!.click());
        // The shared admission runner rejects with AdmissionCancelled, an Error, not a DOMException.
        admission.run.mockRejectedValueOnce(new AdmissionCancelled());
        await act(async () => button('1박 예약 신청').click());
        expect(container.querySelector('[role="alert"]')).toBeNull();
        expect(api.reserveSeasonGuest).not.toHaveBeenCalled();
        expect(button('1박 예약 신청').disabled).toBe(false);
        api.reserveSeasonGuest.mockResolvedValue([{ date: '2026-12-14', success: true, status: 'CONFIRMED', reservationCode: 'RE-retry' }]);
        await act(async () => button('1박 예약 신청').click());
        expect(api.reserveSeasonGuest).toHaveBeenCalledExactlyOnceWith(proof, ['2026-12-14'], 'ticket');
    });
    it('invalidates an OTP when the phone changes and keeps calendar hidden on invalid verification', async () => {
        await fill('이름', '게스트'); await fill('휴대전화번호', '01012345678');
        await act(async () => container.querySelector<HTMLInputElement>('input[type=checkbox]')!.click());
        await act(async () => button('인증번호 받기').click());
        await fill('휴대전화번호', '01087654321');
        expect(Array.from(container.querySelectorAll('label')).some(node => node.textContent?.startsWith('인증번호'))).toBe(false);
        expect(button('본인 인증하고 날짜 선택').disabled).toBe(true);
        expect(api.confirmSeasonGuestPhone).not.toHaveBeenCalled(); expect(day(14)).toBeNull();
    });
    it('resets stay consent when dates change and retains only failed dates on a partial booking', async () => {
        await verify(); await act(async () => day(14).click());
        await act(async () => container.querySelector<HTMLInputElement>('input[type=checkbox]')!.click());
        await act(async () => day(15).click()); expect(button('2박 예약 신청').disabled).toBe(true);
        await act(async () => container.querySelector<HTMLInputElement>('input[type=checkbox]')!.click());
        api.reserveSeasonGuest.mockResolvedValue([{ date: '2026-12-14', success: true, status: 'WAITING', reservationCode: 'RE-2', waitlistPosition: 2 }, { date: '2026-12-15', success: false, message: '예약 마감' }]);
        await act(async () => button('2박 예약 신청').click());
        expect(container.textContent).toContain('예약 마감'); expect(container.textContent).toContain('대기 접수');
        expect(day(15).getAttribute('aria-pressed')).toBe('true'); expect(day(14).disabled).toBe(true);
        expect(button('1박 예약 신청').disabled).toBe(true);
    });
    it('keeps successful receipts visible when verification expires between dates', async () => {
        await verify(); await act(async () => { day(14).click(); day(15).click(); });
        await act(async () => container.querySelector<HTMLInputElement>('input[type=checkbox]')!.click());
        api.reserveSeasonGuest.mockResolvedValue([
            { date: '2026-12-14', success: true, status: 'CONFIRMED', reservationCode: 'RE-before-expiry' },
            { date: '2026-12-15', success: false, message: '인증 만료', verificationRequired: true },
        ]);
        await act(async () => button('2박 예약 신청').click());
        expect(day(14)).toBeNull();
        expect(container.textContent).toContain('같은 휴대전화로 다시 인증');
        expect(container.textContent).toContain('예약번호 RE-before-expiry');
        expect(container.textContent).toContain('2026-12-15: 인증 만료');
        expect(button('예약 결과 새로고침').disabled).toBe(true);
        // An unsuccessful lookup after expiry must not replace the visible successful result.
        expect(api.getSeasonGuestReservations).toHaveBeenCalledTimes(1);
    });
    it('returns to verification on an expired proof instead of allowing another booking', async () => {
        await verify();
        api.getSeasonGuestReservations.mockRejectedValue({ isAxiosError: true, response: { status: 403, data: { message: '인증 만료' } } });
        await act(async () => button('예약 결과 새로고침').click());
        expect(day(14)).toBeNull(); expect(container.textContent).toContain('같은 휴대전화로 다시 인증');
    });
    it('accepts an international-format Korean number from mobile autofill', async () => {
        await fill('휴대전화번호', '+82 10-1234-5678');
        await act(async () => container.querySelector<HTMLInputElement>('input[type=checkbox]')!.click());
        expect(button('인증번호 받기').disabled).toBe(false);
        await act(async () => button('인증번호 받기').click());
        expect(api.startSeasonGuestPhone).toHaveBeenCalledExactlyOnceWith(token, '+82 10-1234-5678', true);
    });
    it('never shows an English library error when the server message is not Korean', async () => {
        const failure = Object.assign(new Error('Request failed with status code 400'), { isAxiosError: true, response: { status: 400, data: { message: 'Wait 60 seconds before requesting another verification code' } } });
        api.startSeasonGuestPhone.mockRejectedValueOnce(failure);
        await fill('휴대전화번호', '01012345678');
        await act(async () => container.querySelector<HTMLInputElement>('input[type=checkbox]')!.click());
        await act(async () => button('인증번호 받기').click());
        expect(container.textContent).not.toContain('Request failed');
        expect(container.textContent).toContain('요청을 처리하지 못했어요. 다시 시도해 주세요.');
    });

});

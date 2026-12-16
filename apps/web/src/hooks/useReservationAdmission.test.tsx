// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useReservationAdmission, ReservationDateFailed } from './useReservationAdmission';
const http = vi.hoisted(() => ({ post: vi.fn() }));
vi.mock('@boardbuddy/shared/lib/axios', () => ({ default: http }));
let root: Root;
let container: HTMLDivElement;
let admission: ReturnType<typeof useReservationAdmission>;
function Screen() { admission = useReservationAdmission(); return null; }
beforeEach(async () => {
    vi.resetAllMocks(); vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    container = document.createElement('div'); document.body.append(container); root = createRoot(container);
    await act(async () => root.render(<Screen />));
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); vi.unstubAllGlobals(); });
const response = (data: unknown) => ({ data: { data } });

it('books every selected date in one request with the ticket, then frees the place', async () => {
    const created = { crewId: 7, accountId: 1, results: [
        { date: '2030-01-01', success: true, status: 'CONFIRMED' }, { date: '2030-01-02', success: false, message: 'Closed' }] };
    http.post.mockImplementation(async (path: string) => response(path.endsWith('/admission')
        ? { status: 'ADMITTED', sequence: 1, position: null, pollAfterMs: 30_000, ticket: 'v1.house.sig' } : created));
    let result: unknown;
    await act(async () => { result = await admission.reserveDates(7, ['2030-01-01', '2030-01-02'], undefined, '2030-01-02'); });
    // Per-date failures come back inside the response for the screen to report.
    expect(result).toEqual(created);
    expect(http.post.mock.calls.map(call => call[0])).toEqual(['/crews/7/reservations/admission', '/crews/7/reservations', '/crews/7/reservations/admission']);
    expect(http.post.mock.calls[0][1]).toEqual({ date: '2030-01-02', guestId: undefined, action: 'JOIN' });
    expect(http.post.mock.calls[1]).toEqual(['/crews/7/reservations', { dates: ['2030-01-01', '2030-01-02'], guestId: undefined, stayPolicyVersion: 1 },
        { headers: { 'X-Admission-Ticket': 'v1.house.sig' } }]);
    expect(http.post).toHaveBeenLastCalledWith('/crews/7/reservations/admission',
        { date: '2030-01-02', guestId: undefined, action: 'LEAVE' }, { timeout: 5000 });
});

it.each([
    { results: [] },
    { results: [{ date: '2030-01-02', success: true }] },
    { results: [{ date: '2030-01-01', success: false, message: 'Closed' }] },
])('a single-date booking never reports a missing or rejected date as successful: %j', async body => {
    http.post.mockImplementation(async (path: string) => response(path.endsWith('/admission')
        ? { status: 'ADMITTED', sequence: 1, position: null, pollAfterMs: 30_000, ticket: 'v1.house.sig' } : body));
    let failure: unknown;
    await act(async () => { failure = await admission.reserveDate(7, '2030-01-01').catch(error => error); });
    expect(failure).toBeInstanceOf(ReservationDateFailed);
    expect((failure as ReservationDateFailed).result).toMatchObject({ date: '2030-01-01', success: false });
    expect(http.post).toHaveBeenLastCalledWith('/crews/7/reservations/admission',
        { date: '2030-01-01', guestId: undefined, action: 'LEAVE' }, { timeout: 5000 });
});

it.each([undefined, 5])('preserves the admission ticket and shares only the member booking consent (guest: %s)', async guestId => {
    http.post.mockImplementation(async (path: string) => response(path.endsWith('/admission')
        ? { status: 'ADMITTED', sequence: 1, position: null, pollAfterMs: 30_000, ticket: 'v1.house.sig' }
        : { results: [{ date: '2030-01-01', success: true }] }));
    await act(async () => { await admission.reserveDates(7, ['2030-01-01'], guestId, '2030-01-01', true); });
    expect(http.post.mock.calls[1]).toEqual(['/crews/7/reservations', {
        dates: ['2030-01-01'], guestId, stayPolicyVersion: 1,
        ...(guestId === undefined ? { phoneSharingConsent: true } : {}),
    }, { headers: { 'X-Admission-Ticket': 'v1.house.sig' } }]);
});

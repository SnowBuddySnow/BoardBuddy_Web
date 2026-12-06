// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useReservationAdmission, ReservationDateFailed } from './useReservationAdmission';
const http = vi.hoisted(() => ({ post: vi.fn() }));
vi.mock('../lib/axios', () => ({ default: http }));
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

it.each([
    { results: [] },
    { results: [{ date: '2030-01-02', success: true }] },
    { results: [{ date: '2030-01-01', success: false, message: 'Closed' }] },
])('never reports a missing or rejected date as successful and releases its turn: %j', async body => {
    http.post.mockImplementation(async (path: string) => response(path.endsWith('/admission')
        ? { status: 'ADMITTED', sequence: 1, position: 1, pollAfterMs: 500 } : body));
    let failure: unknown;
    await act(async () => { failure = await admission.reserveDate(7, '2030-01-01').catch(error => error); });
    expect(failure).toBeInstanceOf(ReservationDateFailed);
    expect((failure as ReservationDateFailed).result).toMatchObject({ date: '2030-01-01', success: false });
    expect(http.post).toHaveBeenLastCalledWith('/crews/7/reservations/admission',
        { date: '2030-01-01', guestId: undefined, action: 'LEAVE' }, { timeout: 5000 });
});

// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useApplicationAdmission, type AdmissionView } from './useApplicationAdmission';
import ApplicationQueueNotice from '../components/ApplicationQueueNotice';
const http = vi.hoisted(() => ({ post: vi.fn() }));
vi.mock('@boardbuddy/shared/lib/axios', () => ({ default: http }));
let root: Root;
let container: HTMLDivElement;
let admission: ReturnType<typeof useApplicationAdmission>;
const response = (status: AdmissionView['status'], position = 1, extra: Partial<AdmissionView> = {}) => ({ data: { data: {
    status, position, sequence: 7, expiresAt: Date.now() + 600_000, pollAfterMs: 2000,
    ticket: status === 'ADMITTED' ? 'v1.ticket.sig' : null, ...extra } } });
function Screen() {
    admission = useApplicationAdmission();
    return <ApplicationQueueNotice view={admission.view} onCancel={admission.cancel} />;
}
beforeEach(async () => {
    vi.resetAllMocks(); vi.useFakeTimers();
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    container = document.createElement('div'); document.body.append(container);
    root = createRoot(container);
    await act(async () => root.render(<Screen />));
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); vi.useRealTimers(); vi.unstubAllGlobals(); });
it('shows server position, polls without rejoining, submits once with the ticket, then frees the place', async () => {
    http.post.mockResolvedValueOnce(response('WAITING', 4)).mockResolvedValueOnce(response('ADMITTED')).mockResolvedValue(response('LEFT'));
    const submit = vi.fn().mockResolvedValue('receipt');
    let result!: Promise<string>;
    await act(async () => { result = admission.run({ path: '/queue' }, submit); });
    expect(container.textContent).toContain('앞에 3명');
    expect(submit).not.toHaveBeenCalled();
    await act(async () => { await vi.advanceTimersByTimeAsync(2000); expect(await result).toBe('receipt'); });
    expect(http.post.mock.calls[0][1]).toEqual({ action: 'JOIN' });
    expect(http.post.mock.calls[1][1]).toEqual({ action: 'STATUS' });
    expect(submit).toHaveBeenCalledTimes(1);
    expect(submit).toHaveBeenCalledWith('v1.ticket.sig');
    expect(http.post).toHaveBeenLastCalledWith('/queue', { action: 'LEAVE' }, { timeout: 5000 });
    expect(container.textContent).toBe('');
});
it('explicit cancellation leaves the queue and never submits', async () => {
    http.post.mockResolvedValue(response('WAITING', 3));
    const submit = vi.fn();
    let result!: Promise<unknown>;
    await act(async () => { result = admission.run({ path: '/queue', payload: { proofToken: 'proof' } }, submit).catch(error => error); });
    await act(async () => { container.querySelector('button')!.click(); });
    expect(await result).toMatchObject({ name: 'AbortError' });
    expect(submit).not.toHaveBeenCalled();
    expect(http.post).toHaveBeenLastCalledWith('/queue', { proofToken: 'proof', action: 'LEAVE' }, { timeout: 5000 });
});
it('expiry stops processing and a failed mutation releases its turn', async () => {
    http.post.mockResolvedValueOnce(response('EXPIRED')).mockResolvedValue(response('LEFT'));
    await act(async () => { await expect(admission.run({ path: '/queue' }, vi.fn())).rejects.toThrow('만료'); });
    http.post.mockResolvedValueOnce(response('ADMITTED')).mockResolvedValue(response('LEFT'));
    await act(async () => { await expect(admission.run({ path: '/queue' }, () => Promise.reject(new Error('full')))).rejects.toThrow('full'); });
    expect(http.post).toHaveBeenLastCalledWith('/queue', { action: 'LEAVE' }, { timeout: 5000 });
});
it('unmount stops polling while retaining the server entry for reconnect', async () => {
    http.post.mockResolvedValue(response('WAITING', 3));
    const submit = vi.fn();
    let result!: Promise<unknown>;
    await act(async () => { result = admission.run({ path: '/queue' }, submit).catch(error => error); });
    await act(async () => root.render(null));
    expect(await result).toMatchObject({ name: 'AbortError' });
    await vi.advanceTimersByTimeAsync(6000);
    expect(http.post).toHaveBeenCalledTimes(1);
    expect(submit).not.toHaveBeenCalled();
});


it('retains a valid server position after a disconnected poll so a retry can resume', async () => {
    http.post.mockResolvedValueOnce(response('WAITING', 2)).mockRejectedValueOnce(new Error('offline'));
    const submit = vi.fn().mockResolvedValue('receipt');
    let result!: Promise<unknown>;
    await act(async () => { result = admission.run({ path: '/queue' }, submit).catch(error => error); });
    await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
    expect(await result).toMatchObject({ message: 'offline' });
    expect(http.post.mock.calls.map(call => call[1].action)).toEqual(['JOIN', 'STATUS']);
    http.post.mockResolvedValueOnce(response('ADMITTED')).mockResolvedValue(response('LEFT'));
    await act(async () => { expect(await admission.run({ path: '/queue' }, submit)).toBe('receipt'); });
    expect(submit).toHaveBeenCalledTimes(1);
});

it('does not start the next date after unmounting during an admitted booking', async () => {
    http.post.mockResolvedValue(response('ADMITTED'));
    let finish!: (value: string) => void;
    const first = vi.fn(() => new Promise<string>(resolve => { finish = resolve; }));
    const next = vi.fn().mockResolvedValue('second receipt');
    let result!: Promise<unknown>;
    await act(async () => {
        result = (async () => {
            await admission.run({ path: '/first-date' }, first);
            return admission.run({ path: '/next-date' }, next);
        })().catch(error => error);
    });
    expect(first).toHaveBeenCalledTimes(1);
    await act(async () => root.render(null));
    await act(async () => finish('first receipt'));
    expect(await result).toMatchObject({ name: 'AbortError' });
    expect(http.post).toHaveBeenCalledTimes(1);
    expect(next).not.toHaveBeenCalled();
});

it('rejoins when the ticket ended before the application reached the server', async () => {
    http.post.mockResolvedValueOnce(response('ADMITTED')).mockResolvedValueOnce(response('ADMITTED', 1, { ticket: 'v1.renewed.sig' }))
        .mockResolvedValue(response('LEFT'));
    const submit = vi.fn()
        .mockRejectedValueOnce(Object.assign(new Error('turn ended'), { isAxiosError: true, response: { status: 429, data: {} } }))
        .mockResolvedValue('receipt');
    await act(async () => { expect(await admission.run({ path: '/queue' }, submit)).toBe('receipt'); });
    expect(http.post.mock.calls.map(call => call[1].action)).toEqual(['JOIN', 'JOIN', 'LEAVE']);
    expect(submit.mock.calls).toEqual([['v1.ticket.sig'], ['v1.renewed.sig']]);
});

it('explains that arrivals before opening are ordered at random at the opening time', async () => {
    const opensAt = Date.parse('2030-01-09T11:00:00Z'); // 20:00 in Korea
    http.post.mockResolvedValue(response('WAITING', 0, { position: null, opensAt, pollAfterMs: 15_000 }));
    let result!: Promise<unknown>;
    await act(async () => { result = admission.run({ path: '/queue' }, vi.fn()).catch(error => error); });
    expect(container.textContent).toContain('오후 8:00 오픈 때 순서를 정해요');
    expect(container.textContent).toContain('무작위');
    await act(async () => { container.querySelector('button')!.click(); });
    expect(await result).toMatchObject({ name: 'AbortError' });
});

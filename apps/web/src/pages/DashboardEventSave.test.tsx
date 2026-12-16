// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn() }));
vi.mock('@boardbuddy/shared/lib/axios', () => ({ default: http }));
vi.mock('../services/devMocks', async original => ({
    ...await original<typeof import('../services/devMocks')>(), isDevMode: () => false,
}));
import DashboardEventNew from './DashboardEventNew';
import DashboardEventEdit from './DashboardEventEdit';

const result = (data: unknown = {}) => ({ data: { data } });
const event = { id: 1, title: 'STG synthetic draft', startsAt: '2026-10-25T18:00:00',
    endsAt: '2026-10-25T20:00:00', capacity: 2, visibilityType: 'LINK_ONLY', joinPolicy: 'INSTANT',
    planningMode: 'MANAGER_PLANNED', organizerGroupId: 2, status: 'DRAFT', kusbfAssociated: false };
const consent = { configurationLocked: false, consentWindowMinutes: 10, items: [{ id: 101, category: 'OTHER', title: 'TEST ONLY',
    content: 'No legal effect.', responseType: 'CHECKBOX', required: true, displayOrder: 0 }] };
function deferred() {
    let resolve!: (value: ReturnType<typeof result>) => void;
    const promise = new Promise<ReturnType<typeof result>>(done => { resolve = done; });
    return { promise, resolve };
}
const httpError = (status?: number) => ({ isAxiosError: true, response: status ? { status, data: { message: '서버가 보낸 저장 실패 사유' } } : undefined });

describe('rendered create/edit forms with real save orchestration and synthetic HTTP (not live acceptance)', () => {
    let root: Root;
    let container: HTMLDivElement;
    let success: Mock<(id?: number) => void>;
    let back: Mock<() => void>;
    beforeEach(() => {
        vi.resetAllMocks();
        vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
        vi.stubGlobal('alert', vi.fn());
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        success = vi.fn(); back = vi.fn();
        http.get.mockImplementation(async (path: string) => {
            if (path === '/dashboard/organizer-groups') return result([{ id: 2, name: 'Synthetic hosts' }]);
            if (path.endsWith('/consents')) return result(consent);
            if (path.endsWith('/refund-policy')) return result({ refundPolicy: 'TEST ONLY no payment' });
            if (path === '/dashboard/events/1') return result(event);
            throw new Error(`Unexpected synthetic GET: ${path}`);
        });
        http.post.mockResolvedValue(result(event));
        http.patch.mockResolvedValue(result(event));
        http.put.mockResolvedValue(result(event));
        container = document.createElement('div'); document.body.append(container);
        root = createRoot(container);
    });
    afterEach(async () => {
        await act(async () => root.unmount());
        container.remove();
        vi.restoreAllMocks(); vi.unstubAllGlobals();
    });

    const button = (text: string) => {
        const found = Array.from(container.querySelectorAll('button')).find(node => node.textContent?.includes(text));
        expect(found, `button: ${text}`).toBeTruthy(); return found!;
    };
    const fill = async (element: HTMLInputElement | HTMLTextAreaElement, value: string) => {
        expect(element, 'Expected rendered form field').not.toBeNull();
        await act(async () => {
            const prototype = Object.getPrototypeOf(element);
            Object.getOwnPropertyDescriptor(prototype, 'value')!.set!.call(element, value);
            element.dispatchEvent(new Event('input', { bubbles: true }));
        });
    };
    const submit = async () => { await act(async () => { container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); }); };
    const renderNew = async () => {
        await act(async () => root.render(<DashboardEventNew onBack={back} onSuccess={success} />));
        await fill(container.querySelector<HTMLInputElement>('input[type="text"][required]')!, event.title);
        await fill(container.querySelectorAll<HTMLInputElement>('input[type="datetime-local"]')[1], '2026-10-25T18:00');
        await act(async () => button('맞춤 항목 추가').click());
        await fill(container.querySelector<HTMLInputElement>('input[placeholder="항목 제목"]')!, 'TEST ONLY');
        await fill(container.querySelector<HTMLTextAreaElement>('textarea[placeholder="참가자에게 보여줄 설명 또는 안내문"]')!, 'No legal effect.');
        await fill(container.querySelector<HTMLTextAreaElement>('textarea[placeholder^="템플릿을 선택하거나"]')!, 'TEST ONLY no payment');
    };

    it.each([true, undefined])('locks historical or unknown document configuration (%s) and saves ordinary edits without configuration writes', async locked => {
        const get = http.get.getMockImplementation()!;
        http.get.mockImplementation(path => path.endsWith('/consents')
            ? Promise.resolve(result({ ...consent, configurationLocked: locked })) : get(path));
        await act(async () => root.render(<DashboardEventEdit eventId={1} onBack={back} onSuccess={success} />));
        expect(container.querySelector('input[placeholder="항목 제목"]')?.matches(':disabled')).toBe(true);
        expect(container.querySelector('textarea[placeholder^="템플릿을 선택하거나"]')?.matches(':disabled')).toBe(true);
        await fill(container.querySelector<HTMLInputElement>('input[type="text"][required]')!, 'Ordinary title edit');
        await submit();
        expect(http.patch).toHaveBeenCalledWith('/dashboard/events/1', expect.objectContaining({ title: 'Ordinary title edit' }));
        expect(http.put).not.toHaveBeenCalled(); expect(success).toHaveBeenCalledOnce();
    });

    it('creates a crew-hosted event without querying or submitting a host group', async () => {
        await act(async () => root.render(<DashboardEventNew hostCrew={{ id: 42, name: 'Host Crew' }} onBack={back} onSuccess={success} />));
        expect(container.textContent).toContain('Host Crew');
        await fill(container.querySelector<HTMLInputElement>('input[type="text"][required]')!, event.title);
        await fill(container.querySelectorAll<HTMLInputElement>('input[type="datetime-local"]')[1], '2026-10-25T18:00');
        await submit();
        expect(http.get).not.toHaveBeenCalledWith('/dashboard/organizer-groups');
        expect(http.post).toHaveBeenCalledWith('/dashboard/events/configurations', expect.objectContaining({
            event: expect.objectContaining({ hostCrewId: 42 }),
        }));
        expect(http.post.mock.calls[0][1].event).not.toHaveProperty('organizerGroupId');
        expect(success).toHaveBeenCalledWith(1);
    });

    it('edits a crew-hosted event for a collaborating manager with no legacy group', async () => {
        const get = http.get.getMockImplementation()!;
        http.get.mockImplementation(path => path === '/dashboard/events/1'
            ? Promise.resolve(result({ ...event, organizerGroupId: null, hostCrewId: 42, hostCrewName: 'Host Crew' }))
            : get(path));
        await act(async () => root.render(<DashboardEventEdit eventId={1} onBack={back} onSuccess={success} />));
        expect(container.textContent).toContain('Host Crew');
        await submit();
        expect(http.get).not.toHaveBeenCalledWith('/dashboard/organizer-groups');
        expect(http.put.mock.calls[0][1].event).not.toHaveProperty('organizerGroupId');
        expect(success).toHaveBeenCalledOnce();
    });

    it('creates once, blocks double submits, and navigates only after the atomic commit', async () => {
        const pending = deferred(); http.post.mockReturnValueOnce(pending.promise);
        await renderNew(); await submit(); await submit();
        expect(http.post).toHaveBeenCalledTimes(1);
        expect(http.post).toHaveBeenCalledWith('/dashboard/events/configurations', expect.objectContaining({
            consents: expect.objectContaining({ items: [expect.objectContaining({ title: 'TEST ONLY' })] }),
            refundPolicy: 'TEST ONLY no payment',
        }));
        expect(http.put).not.toHaveBeenCalled(); expect(success).not.toHaveBeenCalled();
        await act(async () => pending.resolve(result(event)));
        expect(success).toHaveBeenCalledWith(1);
    });

    it.each([undefined, 500])('blocks blind create retries after an ambiguous POST failure (%s)', async status => {
        http.post.mockRejectedValue(httpError(status));
        await renderNew(); await submit(); await submit();
        expect(http.post).toHaveBeenCalledTimes(1);
        expect(button('준비 중으로 저장하기').disabled).toBe(true);
        expect(container.querySelector('[role="alert"]')?.textContent).toContain('목록에서');
        await act(async () => button('목록에서 확인').click());
        expect(back).toHaveBeenCalledOnce(); expect(success).not.toHaveBeenCalled();
    });

    it('allows correcting an explicit create validation error without inventing a draft ID', async () => {
        http.post.mockRejectedValueOnce(httpError(400)).mockResolvedValue(result(event));
        await renderNew(); await submit();
        expect(container.querySelector('[role="alert"]')?.textContent).toContain('서버가 보낸 저장 실패 사유');
        expect(button('준비 중으로 저장하기').disabled).toBe(false);
        await submit(); expect(success).toHaveBeenCalledWith(1);
    });

    it.each(['2026-10-25T18:00:00', '2026-10-25T09:00:00Z', '2026-10-25T02:00:00-07:00'])(
        'edits %s as Korean wall-clock time without silently moving the event', async startsAt => {
            const get = http.get.getMockImplementation()!;
            http.get.mockImplementation(path => path === '/dashboard/events/1'
                ? Promise.resolve(result({ ...event, startsAt })) : get(path));
            await act(async () => root.render(<DashboardEventEdit eventId={1} onBack={back} onSuccess={success} />));
            expect(container.querySelectorAll<HTMLInputElement>('input[type="datetime-local"]')[1].value).toBe('2026-10-25T18:00');
            await submit();
            expect(http.put).toHaveBeenCalledWith('/dashboard/events/1/configuration', expect.objectContaining({ event: expect.objectContaining({ startsAt: '2026-10-25T18:00:00' }) }));
        },
    );

    it('keeps unsaved edits when only the parent back callback changes', async () => {
        await act(async () => root.render(<DashboardEventEdit eventId={1} onBack={back} onSuccess={success} />));
        await fill(container.querySelector<HTMLInputElement>('input[type="text"][required]')!, 'Unsaved synthetic change');
        await act(async () => root.render(<DashboardEventEdit eventId={1} onBack={vi.fn()} onSuccess={success} />));
        expect(container.querySelector<HTMLInputElement>('input[type="text"][required]')!.value).toBe('Unsaved synthetic change');
        expect(http.get.mock.calls.filter(([path]) => path === '/dashboard/events/1')).toHaveLength(1);
    });

    it('ignores an older event load that completes after switching to another draft', async () => {
        const pending = deferred(); const get = http.get.getMockImplementation()!;
        http.get.mockImplementation(path => {
            if (path === '/dashboard/events/1') return pending.promise;
            if (path === '/dashboard/events/2') return Promise.resolve(result({ ...event, id: 2, title: 'Second synthetic draft' }));
            if (path === '/dashboard/events/2/consents') return Promise.resolve(result(consent));
            if (path === '/dashboard/events/2/refund-policy') return Promise.resolve(result({ refundPolicy: 'TEST ONLY' }));
            return get(path);
        });
        await act(async () => root.render(<DashboardEventEdit eventId={1} onBack={back} onSuccess={success} />));
        await act(async () => root.render(<DashboardEventEdit eventId={2} onBack={back} onSuccess={success} />));
        const title = () => container.querySelector<HTMLInputElement>('input[type="text"][required]')!;
        expect(title().value).toBe('Second synthetic draft');
        await fill(title(), 'Unsaved second-draft change');
        await act(async () => pending.resolve(result(event)));
        expect(title().value).toBe('Unsaved second-draft change');
        expect(back).not.toHaveBeenCalled(); expect(http.patch).not.toHaveBeenCalled();
    });

    it('edits with one atomic request and navigates only after commit', async () => {
        const pending = deferred(); http.put.mockReturnValueOnce(pending.promise);
        await act(async () => root.render(<DashboardEventEdit eventId={1} onBack={back} onSuccess={success} />));
        await submit(); await submit();
        expect(http.patch).not.toHaveBeenCalled(); expect(http.post).not.toHaveBeenCalled();
        expect(http.put).toHaveBeenCalledTimes(1); expect(success).not.toHaveBeenCalled();
        expect(http.put).toHaveBeenCalledWith('/dashboard/events/1/configuration', expect.objectContaining({ refundPolicy: 'TEST ONLY no payment' }));
        await act(async () => pending.resolve(result(event)));
        expect(success).toHaveBeenCalledOnce();
    });

    it('shows a conflict as incomplete editing, preserving entered fields and suppressing success', async () => {
        http.put.mockRejectedValueOnce(httpError(409));
        await act(async () => root.render(<DashboardEventEdit eventId={1} onBack={back} onSuccess={success} />));
        await submit();
        expect(container.querySelector('[role="alert"]')?.textContent).toContain('충돌');
        expect(container.querySelector<HTMLInputElement>('input[placeholder="항목 제목"]')!.value).toBe('TEST ONLY');
        expect(success).not.toHaveBeenCalled(); expect(http.put).toHaveBeenCalledTimes(1);
    });
});

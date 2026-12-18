// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import PublicEvents from './PublicEvents';
import { getInitialView } from '../navigation/routes';
import { navigationUrl } from '../navigation/useBrowserNavigation';
const api = vi.hoisted(() => ({ listPublicEvents: vi.fn() }));
vi.mock('@boardbuddy/shared/services/publicEvents', () => api);
let root: Root;
let container: HTMLDivElement;
const onOpenEvent = vi.fn();
const onLogin = vi.fn();
const event = { eventCode: 'EV-12345678', title: 'Public snow day', startsAt: '2035-01-03T09:00:00',
    hostName: 'Snow hosts', joinedCount: 3, capacity: 10, capacityLimited: true, registrationState: 'UPCOMING',
    applicationStartsAt: '2035-01-01T09:00:00', allowNonMemberApplications: true };
beforeEach(() => {
    vi.resetAllMocks(); vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true); localStorage.clear();
    window.history.replaceState(null, '', '/');
    container = document.createElement('div'); document.body.append(container); root = createRoot(container);
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); vi.unstubAllGlobals(); });
it('lets a signed-out visitor browse and open an event with a shareable link', async () => {
    api.listPublicEvents.mockResolvedValue({ items: [event], hasNext: false });
    await act(async () => root.render(<PublicEvents onOpenEvent={onOpenEvent} onLogin={onLogin} />));
    expect(container.textContent).toContain('Draft');
    expect(container.textContent).toContain('신청 예정');
    expect(container.textContent).toContain('Public snow day');
    expect(container.textContent).toContain('비회원 신청 가능');
    const link = container.querySelector('a')!;
    expect(link.href).toContain('view=public_event&code=EV-12345678');
    await act(async () => link.click());
    expect(onOpenEvent).toHaveBeenCalledWith('EV-12345678');
    expect(onLogin).not.toHaveBeenCalled();
});
it('retries a failed public request and renders an empty result', async () => {
    api.listPublicEvents.mockRejectedValueOnce(new Error('offline')).mockResolvedValue({ items: [], hasNext: false });
    await act(async () => root.render(<PublicEvents onOpenEvent={onOpenEvent} onLogin={onLogin} />));
    expect(container.querySelector('[role="alert"]')).not.toBeNull();
    await act(async () => [...container.querySelectorAll('button')].find(button => button.textContent === '다시 시도')!.click());
    expect(container.textContent).toContain('아직 공개된 이벤트가 없어요');
    expect(api.listPublicEvents).toHaveBeenCalledTimes(2);
});
it('admits only the public list route without weakening protected route gates', () => {
    for (const path of ['/?view=public_events', '/events']) {
        window.history.replaceState(null, '', path);
        expect(getInitialView()).toBe('public_events');
    }
    window.history.replaceState(null, '', '/events?view=dashboard_event_edit&eventId=42');
    expect(getInitialView()).toBe('login');
    window.history.replaceState(null, '', '/events/EV-12345678');
    expect(getInitialView()).toBe('public_event');
    const url = navigationUrl({ view: 'public_events', eventId: null, groupId: null, organizerInviteToken: '' });
    expect(url).toBe('/?view=public_events');
    window.history.replaceState(null, '', url);
    expect(getInitialView()).toBe('public_events');
});
it('keeps the public list hidden until events launch', () => {
    vi.stubEnv('VITE_EVENTS_ENABLED', 'false');
    try {
        for (const path of ['/?view=public_events', '/events']) {
            window.history.replaceState(null, '', path);
            expect(getInitialView()).toBe('login');
        }
        // Share links to a single event keep working.
        window.history.replaceState(null, '', '/events/EV-12345678');
        expect(getInitialView()).toBe('public_event');
    } finally { vi.unstubAllEnvs(); }
});

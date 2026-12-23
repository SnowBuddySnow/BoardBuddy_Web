// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() }));
vi.mock('@boardbuddy/shared/lib/axios', () => ({ default: http }));
vi.mock('./services/devMocks', async original => ({
    ...await original<typeof import('./services/devMocks')>(), isDevMode: () => false,
}));
vi.mock('./components/DevPanel', () => ({ default: () => null }));
vi.mock('./pages/LoginLanding', () => ({ default: ({ onLogin }: { onLogin: () => void }) => (
    <button onClick={() => { localStorage.setItem('accessToken', 'synthetic-session'); onLogin(); }}>합성 로그인</button>
) }));
vi.mock('./pages/EventDetail', () => ({ default: ({ eventId, isGuestApplication }: { eventId: number; isGuestApplication: boolean }) => (
    <p>이벤트 {eventId} {isGuestApplication ? '게스트' : '회원'}</p>
) }));
import App from './App';

let root: Root;
let container: HTMLDivElement;
beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }));
    localStorage.clear(); sessionStorage.clear();
    http.get.mockImplementation(async (path: string) => ({ data: { data:
        path === '/users/me' ? { userId: 7, userType: 'REGULAR', name: 'Synthetic', role: 'CREW_MEMBER', crew: null }
            : path === '/operations/context' ? { permissions: [] }
                : path === '/notifications' ? { items: [], unreadCount: 0 } : [] } }));
    container = document.createElement('div'); document.body.append(container); root = createRoot(container);
});
afterEach(async () => {
    await act(async () => root.unmount()); container.remove();
    localStorage.clear(); sessionStorage.clear(); window.history.replaceState(null, '', '/'); vi.unstubAllGlobals();
});
const settle = () => act(async () => { await vi.dynamicImportSettled(); });
const signInFrom = async (url: string, mode: string) => {
    localStorage.setItem('dev_operating_mode', mode);
    window.history.replaceState(null, '', url);
    await act(async () => root.render(<App />)); await settle();
    await act(async () => container.querySelector<HTMLButtonElement>('button')!.click()); await settle();
};

it('continues to the event opened before sign-in although the session starts again', async () => {
    await signInFrom('/?view=event_detail&eventId=18', 'OFF_SEASON');
    expect(container.textContent).toContain('이벤트 18 회원');
    expect(window.location.search).toBe('?view=event_detail&eventId=18');
});

it('goes home when events are closed or no event was opened', async () => {
    await signInFrom('/?view=event_detail&eventId=18', 'SEASON');
    expect(new URL(window.location.href).searchParams.get('view')).toBe('home');
    expect(container.textContent).not.toContain('이벤트 18');
});

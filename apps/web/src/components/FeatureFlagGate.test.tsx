// @vitest-environment jsdom
import { act, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import FeatureFlagGate from './FeatureFlagGate';
import { useFeatureFlagState } from '../hooks/useFeatureFlags';
import { publicFlagKeys, type PublicFlagKey } from '@boardbuddy/shared/types/featureFlags.generated';
import { createFeatureFlagStore } from '@boardbuddy/shared/lib/featureFlagStore';

vi.mock('../hooks/useFeatureFlags', () => ({ useFeatureFlagState: vi.fn() }));

afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); vi.useRealTimers(); });

it('blocks OFF values at the shared screen boundary without mounting the screen', async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    const node = document.createElement('div');
    const root = createRoot(node);
    const back = vi.fn();
    const mounted = vi.fn();
    function Screen() { mounted(); return <h1>Released screen</h1>; }
    try {
        vi.mocked(useFeatureFlagState).mockReturnValue({ flags: { 'apple-sign-in': false, 'season-guest-self-booking': false, 'cleaning-draw': false, 'season-late-application': false }, status: 'ready' });
        const render = () => root.render(<FeatureFlagGate flag={'season-guest-self-booking' as PublicFlagKey} onBack={back}><Screen /></FeatureFlagGate>);
        await act(async () => render());
        expect(node.textContent).toContain('페이지를 찾을 수 없습니다');
        expect(mounted).not.toHaveBeenCalled();
        await act(async () => node.querySelector('button')!.click());
        expect(back).toHaveBeenCalledOnce();
        vi.mocked(useFeatureFlagState).mockReturnValue({ flags: { 'apple-sign-in': false, 'season-guest-self-booking': true, 'cleaning-draw': false, 'season-late-application': false }, status: 'ready' });
        await act(async () => render());
        expect(node.textContent).toBe('Released screen');
        vi.mocked(useFeatureFlagState).mockReturnValue({ flags: { 'apple-sign-in': false, 'season-guest-self-booking': false, 'cleaning-draw': false, 'season-late-application': false }, status: 'ready' });
        await act(async () => render());
        expect(node.textContent).toContain('페이지를 찾을 수 없습니다');
    } finally { await act(async () => root.unmount()); }
});

it('shows initial loading instead of not-found without blocking an unflagged screen', async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    const node = document.createElement('div');
    const root = createRoot(node);
    const mounted = vi.fn();
    function Screen() { mounted(); return <h1>Released screen</h1>; }
    try {
        vi.mocked(useFeatureFlagState).mockReturnValue({ flags: { 'apple-sign-in': false, 'season-guest-self-booking': false, 'cleaning-draw': false, 'season-late-application': false }, status: 'loading' });
        const render = (flag?: PublicFlagKey) => root.render(<FeatureFlagGate flag={flag} onBack={vi.fn()}><Screen /></FeatureFlagGate>);
        await act(async () => render('season-guest-self-booking' as PublicFlagKey));
        expect(node.querySelector('[role="status"]')).not.toBeNull();
        expect(node.querySelector('[role="alert"]')).toBeNull();
        expect(mounted).not.toHaveBeenCalled();
        await act(async () => render());
        expect(node.textContent).toBe('Released screen');
        vi.mocked(useFeatureFlagState).mockReturnValue({ flags: { 'apple-sign-in': false, 'season-guest-self-booking': false, 'cleaning-draw': false, 'season-late-application': false }, status: 'unavailable' });
        await act(async () => render('season-guest-self-booking' as PublicFlagKey));
        expect(node.textContent).toContain('페이지를 찾을 수 없습니다');
    } finally { await act(async () => root.unmount()); }
});

it('keeps the current form mounted through a failed refresh and closes it on confirmed OFF', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    const load = vi.fn().mockResolvedValueOnce({ 'apple-sign-in': false, 'season-guest-self-booking': true })
        .mockRejectedValueOnce(new Error('mobile timeout')).mockResolvedValue({ 'apple-sign-in': false, 'season-guest-self-booking': false });
    const store = createFeatureFlagStore(publicFlagKeys, load);
    function useScenarioFlags() {
        return useSyncExternalStore(store.subscribe, store.getState, store.getState);
    }
    vi.mocked(useFeatureFlagState).mockImplementation(useScenarioFlags);
    const node = document.createElement('div');
    const root = createRoot(node);
    try {
        await act(async () => {
            root.render(<FeatureFlagGate flag={'season-guest-self-booking' as PublicFlagKey} onBack={vi.fn()}>
                <input aria-label="Draft" defaultValue="" />
            </FeatureFlagGate>);
            await store.refresh();
        });
        const input = node.querySelector('input')!;
        input.value = 'Unsaved draft';
        await act(async () => { await vi.advanceTimersByTimeAsync(5_000); });
        expect(node.querySelector('input')).toBe(input);
        expect(input.value).toBe('Unsaved draft');
        expect(node.querySelector('[role="alert"]')).toBeNull();
        await act(async () => { await vi.advanceTimersByTimeAsync(5_000); });
        expect(node.querySelector('input')).toBeNull();
        expect(node.querySelector('[role="alert"]')).not.toBeNull();
    } finally { await act(async () => root.unmount()); }
});

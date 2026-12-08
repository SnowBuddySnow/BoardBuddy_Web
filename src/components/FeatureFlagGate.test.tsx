// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import FeatureFlagGate from './FeatureFlagGate';
import { useFeatureFlags } from '../hooks/useFeatureFlags';
import type { PublicFlagKey } from '../types/featureFlags.generated';

vi.mock('../hooks/useFeatureFlags', () => ({ useFeatureFlags: vi.fn() }));

afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); });

it('blocks OFF and missing values at the shared screen boundary without mounting the screen', async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    const node = document.createElement('div');
    const root = createRoot(node);
    const back = vi.fn();
    const mounted = vi.fn();
    function Screen() { mounted(); return <h1>Released screen</h1>; }
    try {
        vi.mocked(useFeatureFlags).mockReturnValue({});
        const render = () => root.render(<FeatureFlagGate flag={'synthetic-release' as PublicFlagKey} onBack={back}><Screen /></FeatureFlagGate>);
        await act(async () => render());
        expect(node.textContent).toContain('페이지를 찾을 수 없습니다');
        expect(mounted).not.toHaveBeenCalled();
        await act(async () => node.querySelector('button')!.click());
        expect(back).toHaveBeenCalledOnce();
        vi.mocked(useFeatureFlags).mockReturnValue({ 'synthetic-release': true });
        await act(async () => render());
        expect(node.textContent).toBe('Released screen');
        vi.mocked(useFeatureFlags).mockReturnValue({ 'synthetic-release': false });
        await act(async () => render());
        expect(node.textContent).toContain('페이지를 찾을 수 없습니다');
    } finally { await act(async () => root.unmount()); }
});

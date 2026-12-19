// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import NativeHandoffConfirm from './NativeHandoffConfirm';

describe('NativeHandoffConfirm', () => {
    let root: Root;
    let container: HTMLDivElement;
    beforeEach(() => {
        vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
        container = document.createElement('div');
        document.body.appendChild(container);
        root = createRoot(container);
    });
    afterEach(() => {
        act(() => root.unmount());
        container.remove();
        vi.unstubAllGlobals();
    });

    const button = (label: string) => [...container.querySelectorAll('button')].find(b => b.textContent === label)!;

    it('names the account and hands over only when the member confirms', async () => {
        const onConfirm = vi.fn().mockResolvedValue('boardbuddy://auth?code=abc');
        const onCancel = vi.fn();
        const onSignInAgain = vi.fn();
        act(() => root.render(<NativeHandoffConfirm name="김보드" onConfirm={onConfirm} onCancel={onCancel} onSignInAgain={onSignInAgain} />));
        expect(container.querySelector('[role="dialog"] h1')?.textContent).toBe('김보드 계정으로 BoardBuddy 앱에 로그인할까요?');
        expect(onConfirm).not.toHaveBeenCalled();

        act(() => button('취소').click());
        expect(onCancel).toHaveBeenCalledOnce();
        await act(async () => button('앱으로 로그인').click());
        expect(onConfirm).toHaveBeenCalledOnce();

        // Once handed off, the spent session cannot be offered again.
        expect(container.querySelector('[role="status"] h1')?.textContent).toBe('앱으로 이동했어요');
        expect(button('앱으로 로그인')).toBeUndefined();
        // A tap on the link opens the app if the browser blocked the automatic redirect.
        expect(container.querySelector('a')?.getAttribute('href')).toBe('boardbuddy://auth?code=abc');
        act(() => button('웹에서 로그인').click());
        expect(onSignInAgain).toHaveBeenCalledOnce();
    });
});

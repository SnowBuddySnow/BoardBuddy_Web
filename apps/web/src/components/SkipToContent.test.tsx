// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import SkipToContent, { MAIN_CONTENT_ID } from './SkipToContent';

describe('SkipToContent', () => {
    let container: HTMLDivElement;
    let root: ReturnType<typeof createRoot>;

    beforeEach(() => {
        vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
        container = document.createElement('div');
        document.body.appendChild(container);
        root = createRoot(container);
    });

    afterEach(() => {
        act(() => root.unmount());
        document.body.innerHTML = '';
        vi.unstubAllGlobals();
    });

    it('moves keyboard focus to the main landmark without changing the route', () => {
        const main = document.createElement('main');
        main.id = MAIN_CONTENT_ID;
        main.tabIndex = -1;
        main.scrollIntoView = vi.fn();
        document.body.appendChild(main);
        const before = window.location.href;

        act(() => root.render(<SkipToContent />));
        const link = container.querySelector('a')!;
        expect(link.textContent).toBe('본문으로 바로가기');
        act(() => link.click());

        expect(document.activeElement).toBe(main);
        expect(window.location.href).toBe(before);
    });
});

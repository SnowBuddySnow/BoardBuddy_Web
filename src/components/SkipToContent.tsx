import type { MouseEvent } from 'react';

export const MAIN_CONTENT_ID = 'main-content';

/**
 * WCAG 2.4.1 Bypass Blocks: the first focusable element on every screen. Hidden until it receives
 * keyboard focus, then moves focus past the sidebar and account toolbar to the screen's content (#100).
 * Focus is moved in script so the address bar keeps its ?view= route instead of gaining a #hash.
 */
export default function SkipToContent() {
    const skip = (event: MouseEvent<HTMLAnchorElement>) => {
        const main = document.getElementById(MAIN_CONTENT_ID);
        if (!main) return;
        event.preventDefault();
        main.focus();
        main.scrollIntoView({ block: 'start' });
    };
    return (
        <a
            href={`#${MAIN_CONTENT_ID}`}
            onClick={skip}
            className="sr-only rounded-xl bg-[#162660] px-4 text-sm font-bold !text-white no-underline shadow-lg focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[1000] focus:inline-flex focus:min-h-11 focus:items-center focus:outline-2 focus:outline-offset-2 focus:outline-[#FCCA59]"
        >
            본문으로 바로가기
        </a>
    );
}

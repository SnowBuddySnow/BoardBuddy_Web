// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getInitialView } from '../navigation/routes';
import { navigationUrl } from '../navigation/useBrowserNavigation';
import LegalDocumentPage from './LegalDocumentPage';

describe('direct /privacy and /terms legal document access', () => {
    let container: HTMLDivElement;
    let root: Root;

    beforeEach(() => {
        vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
        localStorage.clear();
        sessionStorage.clear();
        container = document.createElement('div');
        document.body.append(container);
        root = createRoot(container);
    });

    afterEach(async () => {
        await act(async () => root.unmount());
        container.remove();
        vi.unstubAllGlobals();
        window.history.replaceState(null, '', '/');
    });

    it('resolves /privacy and /terms paths both logged out and logged in', () => {
        window.history.replaceState(null, '', '/privacy');
        expect(getInitialView()).toBe('privacy_policy');
        expect(navigationUrl({ view: 'privacy_policy', eventId: null, groupId: null, organizerInviteToken: '' })).toBe('/privacy');

        window.history.replaceState(null, '', '/terms');
        expect(getInitialView()).toBe('terms_of_service');
        expect(navigationUrl({ view: 'terms_of_service', eventId: null, groupId: null, organizerInviteToken: '' })).toBe('/terms');

        localStorage.setItem('accessToken', 'active-token');
        localStorage.setItem('autoLogin', 'true');
        window.history.replaceState(null, '', '/privacy');
        expect(getInitialView()).toBe('privacy_policy');
    });

    it('renders privacy policy, switches to terms, and invokes back navigation', async () => {
        const onSelectDocument = vi.fn();
        const onBack = vi.fn();
        await act(async () => {
            root.render(
                <LegalDocumentPage
                    documentKey="privacy"
                    onSelectDocument={onSelectDocument}
                    onBack={onBack}
                />,
            );
        });

        expect(container.textContent).toContain('보드버디 개인정보처리방침');
        expect(container.textContent).toContain('시행일: 2026년 12월 9일');
        expect(container.textContent).toContain('privacy@boardbuddy.kr');

        const termsTab = Array.from(container.querySelectorAll('button')).find(btn => btn.textContent === '이용약관')!;
        await act(async () => { termsTab.click(); });
        expect(onSelectDocument).toHaveBeenCalledWith('terms');

        const backButton = container.querySelector<HTMLButtonElement>('button[aria-label="보드버디로 돌아가기"]')!;
        await act(async () => { backButton.click(); });
        expect(onBack).toHaveBeenCalledOnce();
    });
});

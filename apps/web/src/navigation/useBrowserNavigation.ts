import { validStayKey } from '@boardbuddy/shared/lib/stayDate';
import { getAccessToken } from '@boardbuddy/shared/lib/session';
import { useEffect, useRef } from 'react';
import { getInitialView, readPublicEventCodeFromUrl, type View } from './routes';

export interface NavigationState {
    view: View;
    stayDate?: string | null;
    managementSection?: string;
    eventId: number | null;
    groupId: number | null;
    organizerInviteToken: string;
    publicEventCode?: string;
    receiptCode?: string;
}

const positiveId = (value: string | null): number | null => {
    if (!value || !/^\d+$/.test(value)) return null;
    const id = Number(value);
    return Number.isSafeInteger(id) && id > 0 ? id : null;
};

export const readNavigation = (): NavigationState => {
    const params = new URLSearchParams(window.location.search);
    const requested = getInitialView();
    return {
        stayDate: validStayKey(params.get('date')) ? params.get('date') : null,
        managementSection: params.get('section') ?? 'permissions',
        view: requested === 'login' && getAccessToken() ? 'home' : requested,
        eventId: positiveId(params.get('eventId')),
        groupId: positiveId(params.get('groupId')),
        organizerInviteToken: params.get('organizerInvite') || '',
        publicEventCode: readPublicEventCodeFromUrl(window.location.href),
        receiptCode: params.get('receipt') || '',
    };
};

export const navigationUrl = (route: NavigationState): string => {
    if (route.view === 'privacy_policy') return '/privacy';
    if (route.view === 'terms_of_service') return '/terms';
    const url = new URL(window.location.href);
    if (/^\/(?:events|privacy|terms)(?:\/|$)/i.test(url.pathname)) url.pathname = '/';
    url.searchParams.set('view', route.view === 'stats' ? 'season_calendar' : route.view);
    if (validStayKey(route.stayDate)) url.searchParams.set('date', route.stayDate); else url.searchParams.delete('date');
    if (route.view === 'crew_permissions' && route.managementSection) url.searchParams.set('section', route.managementSection); else url.searchParams.delete('section');
    if (['event_detail', 'dashboard_event_detail', 'dashboard_event_edit'].includes(route.view) && route.eventId != null) {
        url.searchParams.set('eventId', String(route.eventId));
    } else url.searchParams.delete('eventId');
    if (route.view === 'dashboard_group_detail' && route.groupId != null) url.searchParams.set('groupId', String(route.groupId));
    else url.searchParams.delete('groupId');
    if (route.view === 'organizer_invite' && route.organizerInviteToken) url.searchParams.set('organizerInvite', route.organizerInviteToken);
    else url.searchParams.delete('organizerInvite');
    if (route.view === 'public_event' && route.publicEventCode) url.searchParams.set('code', route.publicEventCode);
    else url.searchParams.delete('code');
    if (route.view === 'non_member_lookup' && route.receiptCode) url.searchParams.set('receipt', route.receiptCode);
    else url.searchParams.delete('receipt');
    if (route.view !== 'student_verification') url.searchParams.delete('token');
    if (route.view !== 'guest_access') {
        url.searchParams.delete('type');
        url.searchParams.delete('id');
        url.searchParams.delete('guestInvite');
        const fragment = new URLSearchParams(url.hash.slice(1));
        if (fragment.has('guestInvite')) {
            fragment.delete('guestInvite');
            url.hash = fragment.toString();
        }
    }
    return url.pathname + url.search + url.hash;
};

/** Keep existing query links while making navigation, reload and back/forward agree. */
export function useBrowserNavigation(route: NavigationState, onRestore: (route: NavigationState) => void) {
    const initial = useRef(true);
    const previousView = useRef(route.view);
    const restoringUrl = useRef<string | null>(null);
    const restore = useRef(onRestore);
    useEffect(() => { restore.current = onRestore; }, [onRestore]);
    useEffect(() => {
        const handlePopState = () => {
            const next = readNavigation();
            restoringUrl.current = navigationUrl(next);
            const current = window.location.pathname + window.location.search + window.location.hash;
            // A cached entry may normalize to the already-rendered view, so no React effect fires.
            if (current !== restoringUrl.current) window.history.replaceState(window.history.state, '', restoringUrl.current);
            restore.current(next);
        };
        const handlePageShow = (event: PageTransitionEvent) => { if (event.persisted) handlePopState(); };
        window.addEventListener('popstate', handlePopState);
        window.addEventListener('pageshow', handlePageShow);
        return () => { window.removeEventListener('popstate', handlePopState); window.removeEventListener('pageshow', handlePageShow); };
    }, []);
    const { view, eventId, groupId, organizerInviteToken, publicEventCode, receiptCode, stayDate, managementSection } = route;
    useEffect(() => {
        const next = navigationUrl({ view, eventId, groupId, organizerInviteToken, publicEventCode, receiptCode, stayDate, managementSection });
        const current = window.location.pathname + window.location.search + window.location.hash;
        const authFlow = ['login', 'user_info', 'profile_type_confirmation'];
        const leavingAuthentication = authFlow.includes(previousView.current) && previousView.current !== view;
        const replace = initial.current || restoringUrl.current === next || view === 'login'
            || (leavingAuthentication && (getAccessToken() || authFlow.includes(view)));
        previousView.current = view;
        initial.current = false;
        restoringUrl.current = null;
        if (current === next) return;
        if (replace) window.history.replaceState(null, '', next);
        else window.history.pushState(null, '', next);
    }, [view, eventId, groupId, organizerInviteToken, publicEventCode, receiptCode, stayDate, managementSection]);
}

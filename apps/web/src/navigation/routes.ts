import { rememberEvent } from '../lib/eventSignup';
import { rememberStayEntry } from '../lib/stayNavigationIntent';
import { eventsEnabled } from '../constants/operatingSeason';
import { getAccessToken, getSignupToken, hasDevOverride } from '@boardbuddy/shared/lib/session';
import { isSchoolEmailActivationEntry } from '@boardbuddy/shared/lib/schoolEmailActivation';
import { captureCrewInvitation } from '../lib/onboardingIntent';
import { captureSeasonHouseInvitation } from '../lib/seasonHouseInvitationIntent';
import { readGuestInvitationEntryFromUrl } from '../lib/guestInvitation';

export type Tab = 'home' | 'events' | 'calendar' | 'edit' | 'heart' | 'user' | 'season';
export type View =
  | 'season_calendar'
  | 'crew_invite'
  | 'onboarding'
  | 'login'
  | 'home'
  | 'reservation'
  | 'stats'
  | 'season_house_settings'
  | 'season_passes'
  | 'guest_invite_send'
  | 'season_house_matrix'
  | 'season_house_invite'
  | 'my_reservations'
  | 'crew_detail'
  | 'search_crew'
  | 'user_info'
  | 'profile_type_confirmation'
  | 'student_verification'
  | 'crew_member'
  | 'crew_settings'
  | 'guest_reservation'
  | 'guest_access'
  | 'my_page'
  | 'account_info'
  | 'crew_create'
  | 'crew_admin'
  | 'school_admin'
  | 'user_admin'
  | 'developer_center'
  | 'signup_audit'
  | 'crew_permissions'
  | 'role_guide'
  | 'notifications'
  | 'parties'
  | 'event_detail'
  | 'my_parties'
  | 'operations_center'
  | 'dashboard_parties'
  | 'dashboard_event_new'
  | 'dashboard_event_detail'
  | 'dashboard_event_edit'
  | 'dashboard_groups'
  | 'dashboard_group_detail'
  | 'organizer_invite'
  | 'public_events'
  | 'public_event'
  | 'non_member_lookup'
  | 'privacy_policy'
  | 'terms_of_service';

const knownViews = new Set<View>([
  'season_calendar',
  'crew_invite', 'onboarding',
  'login',
  'home',
  'reservation',
  'stats',
  'season_house_matrix', 'season_house_settings', 'season_house_invite', 'season_passes', 'guest_invite_send',
  'my_reservations',
  'crew_detail',
  'search_crew',
  'user_info',
  'profile_type_confirmation',
  'student_verification',
  'crew_member',
  'crew_settings',
  'guest_reservation',
  'guest_access',
  'my_page',
  'account_info',
  'crew_create',
  'crew_admin',
  'school_admin',
  'user_admin',
  'developer_center',
  'signup_audit',
  'crew_permissions',
  'role_guide',
  'notifications',
  'parties',
  'event_detail',
  'my_parties',
  'operations_center',
  'dashboard_parties',
  'dashboard_event_new',
  'dashboard_event_detail',
  'dashboard_event_edit',
  'dashboard_groups',
  'dashboard_group_detail',
  'organizer_invite',
  'public_events',
  'public_event',
  'non_member_lookup',
  'privacy_policy',
  'terms_of_service',
]);

const publicEntryViews = new Set<View>(['login', 'guest_access', 'guest_reservation', 'crew_invite', 'season_house_invite', 'public_events', 'public_event', 'non_member_lookup', 'privacy_policy', 'terms_of_service']);

export const viewAfterSessionExpiry = (view: View): View => publicEntryViews.has(view) ? view : 'login';

/**
 * What an open screen does when another tab signs in, switches account or signs out.
 * - keep: guest forms, receipts and documents do not use the account, so nothing typed is lost.
 *   An event opened from a guest invitation is not one of them: it shows the member's chat and consents.
 * - reload: an invitation stays open and continues with the account now in the browser.
 * - restart: member screens and sign-in start again from the beginning.
 */
export const onAccountChange = (view: View): 'keep' | 'reload' | 'restart' => {
  if (view === 'crew_invite' || view === 'season_house_invite') return 'reload';
  return view !== 'login' && publicEntryViews.has(view) ? 'keep' : 'restart';
};
const signupViews = new Set<View>(['user_info', 'profile_type_confirmation', 'student_verification']);
export const eventGuideEntryViews = new Set<View>(['home', 'my_page', 'operations_center', 'dashboard_groups', 'dashboard_parties']);

const parseView = (value: string | null): View | null => {
  if (!value || !knownViews.has(value as View)) return null;
  return value === 'stats' ? 'season_calendar' : value as View;
};

export const viewTabs: Partial<Record<View, Tab>> = {
  season_calendar: 'season',
  operations_center: 'home',
  season_house_matrix: 'home',
  season_house_settings: 'home',
  season_passes: 'home',
  crew_permissions: 'home',
  home: 'home',
  parties: 'events',
  event_detail: 'events',
  my_parties: 'home',
  my_reservations: 'season',
  reservation: 'season',
  guest_reservation: 'season',
  crew_detail: 'heart',
  crew_settings: 'home',
  crew_member: 'heart',
  stats: 'season',
  my_page: 'user',
  account_info: 'user',
};

export const tabViews: Record<Tab, View> = {
  season: 'season_calendar',
  home: 'home',
  events: 'parties',
  calendar: 'my_reservations',
  edit: 'reservation',
  heart: 'crew_detail',
  user: 'my_page',
};

/** Settings screens keep the top bar but give the lower tab bar's space to their save bar. */
export const viewsWithoutLowerMenu: View[] = ['season_house_settings', 'crew_settings'];

export const viewsWithoutBottomNav: View[] = [
  'developer_center',
  'crew_invite', 'season_house_invite', 'onboarding',
  'event_detail',
  'login',
  'user_info',
  'profile_type_confirmation',
  'student_verification',
  'crew_create',
  'reservation',
  'guest_reservation',
  'crew_admin',
  'school_admin',
  'user_admin',
  'signup_audit',
  'role_guide',
  'organizer_invite',
  'public_events',
  'public_event',
  'non_member_lookup',
  'privacy_policy',
  'terms_of_service',
];

export const readPublicEventCodeFromUrl = (url = window.location.href): string => {
  try {
    const parsed = new URL(url, window.location.origin);
    const fromParam = parsed.searchParams.get('code')?.trim();
    if (fromParam && /^EV-[A-Za-z0-9]+$/i.test(fromParam)) return fromParam.toUpperCase();
    const pathMatch = parsed.pathname.match(/^\/events\/(EV-[A-Za-z0-9]+)\/?$/i);
    if (pathMatch) return pathMatch[1].toUpperCase();
  } catch {
    // ignore invalid url
  }
  return '';
};

export const getInitialView = (): View => {
  captureCrewInvitation();
  const capturedSeasonHouseInvite = captureSeasonHouseInvitation();
  const params = new URLSearchParams(window.location.search);
  let requestedView = parseView(params.get('view'));
  // Event discovery stays hidden for every visitor until events launch.
  if (requestedView === 'public_events' && !eventsEnabled()) requestedView = null;
  if (requestedView === 'crew_permissions' && params.get('section') === 'passes') requestedView = 'season_passes';
  if (!getAccessToken() && requestedView) rememberStayEntry(requestedView, params.get('date'));
  const hasOrganizerInvite = params.has('organizerInvite');
  if (requestedView === 'privacy_policy' || /^\/privacy\/?$/i.test(window.location.pathname)) return 'privacy_policy';
  if (requestedView === 'terms_of_service' || /^\/terms\/?$/i.test(window.location.pathname)) return 'terms_of_service';
  if (capturedSeasonHouseInvite) return 'season_house_invite';
  if (hasOrganizerInvite) return 'organizer_invite';
  if (readPublicEventCodeFromUrl(window.location.href) && !['public_events', 'login', 'non_member_lookup'].includes(requestedView || '')) return 'public_event';
  if (!requestedView && eventsEnabled() && /^\/events\/?$/.test(window.location.pathname)) return 'public_events';
  if (isSchoolEmailActivationEntry(requestedView, params.get('token'))) return 'student_verification';
  if (readGuestInvitationEntryFromUrl(window.location.href)) return 'guest_access';
  if (getAccessToken() && (requestedView === 'login' || requestedView === 'user_info')) return 'home';
  if (requestedView === 'event_detail' && !getAccessToken() && eventsEnabled()) {
    const eventId = params.get('eventId');
    if (eventId && /^\d+$/.test(eventId) && Number.isSafeInteger(Number(eventId)) && Number(eventId) > 0) {
      rememberEvent(Number(eventId));
    }
  }
  if (requestedView && publicEntryViews.has(requestedView)) return requestedView;
  if (requestedView && getAccessToken()) return requestedView;
  if (requestedView && signupViews.has(requestedView) && getSignupToken()) return requestedView;
  if (hasDevOverride()) {
    return requestedView || 'home';
  }
  if (getAccessToken()) {
    return 'home';
  }
  return 'login';
};

export const seasonMemberViews: View[] = ['reservation'];
export const offSeasonViews: View[] = [
  'parties',
  'event_detail',
  'my_parties',
  'dashboard_parties',
  'dashboard_event_new',
  'dashboard_event_detail',
  'dashboard_event_edit',
  'dashboard_groups',
  'dashboard_group_detail',
];

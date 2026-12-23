import { validStayKey } from '@boardbuddy/shared/lib/stayDate';
import { consumeAccountEntry, consumeStayEntry } from './lib/stayNavigationIntent';
import ManagerFeatureOnboarding from './components/ManagerFeatureOnboarding';
import { claimEventManagerOnboarding, completeEventManagerOnboarding, dismissEventManagerOnboarding, hasEventManagementAccess } from './lib/eventManagerOnboarding';
import EventManagerOnboarding, { EventManagerOnboardingReturnButton, type EventManagerOnboardingDestination } from './components/EventManagerOnboarding';
import { lazy, useState, useEffect, useRef } from 'react';
import AccountToolbar from './components/AccountToolbar';
import { LowerMenuBar } from './components/LowerMenuBar';
import Home from './pages/Home';
import LoginLanding from './pages/LoginLanding';
import DesktopShell, { type DesktopDestination, type OperationsLink } from './components/DesktopShell';
import { useOperationsToday } from './hooks/useOperationsToday';
import SkipToContent from './components/SkipToContent';
import SeasonCalendar from './pages/SeasonCalendar';
import FeatureFlagGate from './components/FeatureFlagGate';
import { viewFeatureFlags } from './navigation/featureFlags';

import PageBoundary from './components/PageBoundary';
import DevPanel from './components/DevPanel';
import CaptainOnboarding, { CaptainOnboardingReturnButton, type CaptainOnboardingDestination } from './components/CaptainOnboarding';
import { AUTH_SESSION_EXPIRED, getAccessToken } from '@boardbuddy/shared/lib/session';
import { accountChangedElsewhere } from './lib/browserSession';
import { useDocumentTitle } from './navigation/viewTitles';
import { getInitialView, onAccountChange, viewAfterSessionExpiry, viewTabs, tabViews, viewsWithoutBottomNav, viewsWithoutLowerMenu, seasonMemberViews, offSeasonViews, eventGuideEntryViews, type View } from './navigation/routes';
import { readNavigation, useBrowserNavigation } from './navigation/useBrowserNavigation';
import { claimCaptainOnboarding, completeCaptainOnboarding, dismissCaptainOnboarding } from './lib/captainOnboarding';
import { getOperationsContext, type OperationPermission } from './services/operations';
import { getUserInfo } from './services/user';
import { getCrewInfo, getMyApplications } from './services/crew';
import { rememberEvent, consumeEvent } from './lib/eventSignup';
import { getCrewAdminData } from '@boardbuddy/shared/services/crewAdmin';
import { useDesktopViewport } from './hooks/useDesktopViewport';
import { eventsEnabled, getOperatingFeatures, getOperatingMode } from './constants/operatingSeason';
import { listParties } from './services/event';
import type { CrewDetail as CrewDetailData } from '@boardbuddy/shared/types/api';
import { isCrewCaptainRole } from '@boardbuddy/shared/constants/crewRole';
import { isEventRegistrationAvailable } from '@boardbuddy/shared/lib/eventDateTime';
import { captureCrewInvitation, CREW_INVITATION_CHANGED, getCrewInvitationIntent } from './lib/onboardingIntent';
import {
  captureSeasonHouseInvitation,
  getSeasonHouseInvitationIntent,
  SEASON_HOUSE_INVITATION_CHANGED,
} from './lib/seasonHouseInvitationIntent';
import { readGuestInvitationEntryFromUrl } from './lib/guestInvitation';
import {
  clearNonMemberConversionIntent,
  getNonMemberConversionToken,
  hasPendingNonMemberPostSignup,
  saveNonMemberConversionIntent,
} from './lib/nonMemberConversion';
import { linkNonMemberConversion } from '@boardbuddy/shared/services/nonMemberEvent';
import { cancelNativeHandoff, captureNativeHandoffIntent, completeNativeHandoff, hasNativeHandoffIntent } from './lib/nativeHandoff';
import NativeHandoffConfirm from './components/NativeHandoffConfirm';

// Before the first render, so the app's sign-in parameters never reach routing or analytics.
captureNativeHandoffIntent();

// Keep login/home immediate; fetch heavier screens only when their existing route is entered.
const Reservation = lazy(() => import('./pages/Reservation'));
const SeasonGuestReservation = lazy(() => import('./pages/SeasonGuestReservation'));
const SeasonHouseMatrix = lazy(() => import('./pages/SeasonHouseMatrix'));
const SeasonHouseSettings = lazy(() => import('./pages/SeasonHouseSettings'));
const SeasonHouseInvite = lazy(() => import('./pages/SeasonHouseInvite'));
const MyReservations = lazy(() => import('./pages/MyReservations'));
const SeasonPasses = lazy(() => import('./pages/SeasonPasses'));
const GuestInviteSend = lazy(() => import('./pages/GuestInviteSend'));
const CrewDetail = lazy(() => import('./pages/CrewDetail'));
const UserInfoInput = lazy(() => import('./pages/UserInfoInput'));
const ProfileTypeConfirmation = lazy(() => import('./pages/ProfileTypeConfirmation'));
const StudentVerification = lazy(() => import('./pages/StudentVerification'));
const CrewMember = lazy(() => import('./pages/CrewMember'));
const SearchCrew = lazy(() => import('./pages/SearchCrew'));
const CrewInvite = lazy(() => import('./pages/CrewInvite'));
const Onboarding = lazy(() => import('./pages/Onboarding'));
const CrewSettings = lazy(() => import('./pages/CrewSettings'));
const MyPage = lazy(() => import('./pages/MyPage'));
const AccountInfo = lazy(() => import('./pages/AccountInfo'));
const CrewAdmin = lazy(() => import('./pages/CrewAdmin'));
const SchoolAdmin = lazy(() => import('./pages/SchoolAdmin'));
const UserAdmin = lazy(() => import('./pages/UserAdmin'));
const DeveloperCenter = lazy(() => import('./pages/DeveloperCenter'));
const SignupAudit = lazy(() => import('./pages/SignupAudit'));
const Notifications = lazy(() => import('./pages/Notifications'));
const Parties = lazy(() => import('./pages/Parties'));
const EventDetail = lazy(() => import('./pages/EventDetail'));
const MyParties = lazy(() => import('./pages/MyParties'));
const DashboardParties = lazy(() => import('./pages/DashboardParties'));
const DashboardEventNew = lazy(() => import('./pages/DashboardEventNew'));
const DashboardEventDetail = lazy(() => import('./pages/DashboardEventDetail'));
const DashboardEventEdit = lazy(() => import('./pages/DashboardEventEdit'));
const DashboardGroups = lazy(() => import('./pages/DashboardGroups'));
const DashboardGroupDetail = lazy(() => import('./pages/DashboardGroupDetail'));
const OperationsCenter = lazy(() => import('./pages/OperationsCenter'));
const CrewPermissions = lazy(() => import('./pages/CrewPermissions'));
const RoleGuide = lazy(() => import('./pages/RoleGuide'));
const GuestAccess = lazy(() => import('./pages/GuestAccess'));
const OrganizerInviteAccept = lazy(() => import('./pages/OrganizerInviteAccept'));
const PublicEvents = lazy(() => import('./pages/PublicEvents'));
const PublicEventApply = lazy(() => import('./pages/PublicEventApply'));
const NonMemberLookup = lazy(() => import('./pages/NonMemberLookup'));
const LegalDocumentPage = lazy(() => import('./pages/LegalDocumentPage'));

function FeatureUnavailable({ title, description, onBack }: { title: string; description: string; onBack: () => void }) {
  return (
    <div className="flex h-full items-center justify-center bg-[#FAF8F3] px-6">
      <div role="alert" className="max-w-md rounded-3xl border border-zinc-200 bg-white p-8 text-center shadow-sm">
        <h1 className="text-xl font-black text-zinc-900">{title}</h1>
        <p className="mt-2 text-sm leading-6 text-zinc-500">{description}</p>
        <button type="button" onClick={onBack} className="mt-6 rounded-xl border-0 bg-[#162660] px-5 py-3 text-sm font-bold text-white cursor-pointer">
          홈으로 돌아가기
        </button>
      </div>
    </div>
  );
}

interface SessionEntry {
  view?: View;
  eventId?: number;
  organizerInviteToken?: string;
}

function App() {
  // All member state (including loaded permissions, nested dialogs and stale async callbacks)
  // belongs to one sign-in. A new sign-in or expiration must start with a clean tree.
  const [session, setSession] = useState<SessionEntry & { id: number }>({ id: 0 });
  return <SessionApp key={session.id} entry={session} restart={entry => {
    setSession(current => current.id === session.id ? { ...entry, id: current.id + 1 } : current);
  }} />;
}

function SessionApp({ entry, restart }: { entry: SessionEntry; restart: (entry: SessionEntry) => void }) {
  const [selectedStayDate, setSelectedStayDate] = useState<string | null>(() => readNavigation().stayDate ?? null);
  const [invalidStayEntry, setInvalidStayEntry] = useState(() => { const p = new URLSearchParams(window.location.search); return ['my_reservations', 'season_calendar', 'stats', 'reservation'].includes(p.get('view') ?? '') && p.has('date') && !validStayKey(p.get('date')); });
  const [seasonGuideOpen, setSeasonGuideOpen] = useState(false);
  const openStay = (view: View, date?: string) => { if (date) setSelectedStayDate(date); setCurrentView(view); };

  const [currentView, setCurrentView] = useState<View>(() => entry.view ?? getInitialView());
  useEffect(() => {
    // Guest OTP proofs and drafts are independent of account sessions in other tabs.
    const expired = () => {
      if (viewAfterSessionExpiry(currentView) !== currentView) restart({ view: 'login' });
    };
    const checkOwner = () => {
      if (!accountChangedElsewhere()) return;
      const action = onAccountChange(currentView);
      if (action === 'keep') return;
      // The current document cannot use the replacement account's credentials. Discard
      // its route and pending callbacks before reading a new account from browser storage.
      cancelNativeHandoff();
      if (action === 'reload' && (getCrewInvitationIntent() || getSeasonHouseInvitationIntent())) window.location.reload();
      else window.location.replace('/');
    };
    window.addEventListener(AUTH_SESSION_EXPIRED, expired);
    window.addEventListener('storage', checkOwner);
    window.addEventListener('pageshow', checkOwner);
    document.addEventListener('visibilitychange', checkOwner);
    checkOwner();
    return () => {
      window.removeEventListener(AUTH_SESSION_EXPIRED, expired);
      window.removeEventListener('storage', checkOwner);
      window.removeEventListener('pageshow', checkOwner);
      document.removeEventListener('visibilitychange', checkOwner);
    };
  }, [currentView, restart]);
  useDocumentTitle(currentView);
  const [crewInviteRevision, setCrewInviteRevision] = useState(0);
  const [seasonHouseInviteRevision, setSeasonHouseInviteRevision] = useState(0);
  useEffect(() => {
    const capture = () => {
      captureCrewInvitation();
      captureSeasonHouseInvitation();
    };
    const changed = () => { setCrewInviteRevision(value => value + 1); setCurrentView('crew_invite'); };
    const houseInviteChanged = () => { setSeasonHouseInviteRevision(value => value + 1); setCurrentView('season_house_invite'); };
    window.addEventListener('hashchange', capture);
    window.addEventListener(CREW_INVITATION_CHANGED, changed);
    window.addEventListener(SEASON_HOUSE_INVITATION_CHANGED, houseInviteChanged);
    return () => {
      window.removeEventListener('hashchange', capture);
      window.removeEventListener(CREW_INVITATION_CHANGED, changed);
      window.removeEventListener(SEASON_HOUSE_INVITATION_CHANGED, houseInviteChanged);
    };
  }, []);
  const [hasCrew, setHasCrew] = useState(false);
  const [hasPendingCrewApplication, setHasPendingCrewApplication] = useState(false);
  const [selectedEventId, setSelectedEventId] = useState<number | null>(() => {
    return entry.eventId ?? readNavigation().eventId;
  });
  const [guestInviteToken, setGuestInviteToken] = useState<string | null>(null);
  const [pendingGuestCode, setPendingGuestCode] = useState<string | null>(() => readGuestInvitationEntryFromUrl());
  const [isGuestEventApplication, setIsGuestEventApplication] = useState(false);
  const [selectedGroupId, setSelectedGroupId] = useState<number | null>(() => readNavigation().groupId);
  const [organizerInviteToken, setOrganizerInviteToken] = useState(
    () => entry.organizerInviteToken || new URLSearchParams(window.location.search).get('organizerInvite') || '',
  );
  const [publicEventCode, setPublicEventCode] = useState(() => readNavigation().publicEventCode || '');
  const [lookupReceiptCode, setLookupReceiptCode] = useState(() => readNavigation().receiptCode || '');
  const [matrixInitialScope, setMatrixInitialScope] = useState<'all' | 'unpaid'>('all');
  const [crewManagementSection, setCrewManagementSection] = useState<'permissions'|'passes'|'applicants'>(() => readNavigation().managementSection === 'applicants' ? 'applicants' : 'permissions');
  useBrowserNavigation({
    view: currentView,
    stayDate: selectedStayDate,
    managementSection: crewManagementSection,
    eventId: selectedEventId,
    groupId: selectedGroupId,
    organizerInviteToken,
    publicEventCode,
    receiptCode: lookupReceiptCode,
  }, route => {
    setSelectedStayDate(route.stayDate ?? null);
    setCrewManagementSection(route.managementSection === 'applicants' ? 'applicants' : 'permissions');
    setCurrentView(route.view);
    setSelectedEventId(route.eventId);
    setSelectedGroupId(route.groupId);
    setOrganizerInviteToken(route.organizerInviteToken);
    setPublicEventCode(route.publicEventCode || '');
    setLookupReceiptCode(route.receiptCode || '');
    if (route.view === 'guest_access') {
      setPendingGuestCode(readGuestInvitationEntryFromUrl());
    }
  });
  const [notificationRefreshKey, setNotificationRefreshKey] = useState(0);
  const [notificationReturnView, setNotificationReturnView] = useState<View>('home');
  const [reservationReturnView, setReservationReturnView] = useState<View>('home');
  const [canManage, setCanManage] = useState(false);
  const [canReviewCrews, setCanReviewCrews] = useState(false);
  const [operationPermissions, setOperationPermissions] = useState<OperationPermission[]>([]);
  const [managementAccessResolved, setManagementAccessResolved] = useState(false);
  const [managementRefreshKey, setManagementRefreshKey] = useState(0);
  const [availableEventCount, setAvailableEventCount] = useState(0);
  const [crewDetail, setCrewDetail] = useState<CrewDetailData | null>(null);
  const [crewAccessResolved, setCrewAccessResolved] = useState(false);
  const [isCaptain, setIsCaptain] = useState(false);
  const [crewAccessRevision, setCrewAccessRevision] = useState(0);
  // Name shown while asking whether to hand this sign-in to the mobile app; null when not asking.
  const [nativeHandoffName, setNativeHandoffName] = useState<string | null>(null);
  const [crewSettingsReturnView, setCrewSettingsReturnView] = useState<View>('operations_center');
  const [seasonHouseSettingsReturnView, setSeasonHouseSettingsReturnView] = useState<View>('operations_center');
  const [crewSearchReturnView, setCrewSearchReturnView] = useState<View>('home');
  const [crewCreateReturnView, setCrewCreateReturnView] = useState<View>('home');
  const openCrewSearch = (from: View) => { setCrewSearchReturnView(from); setCurrentView('search_crew'); };
  const openCrewCreate = (from: View) => { setCrewCreateReturnView(from); setCurrentView('crew_create'); };
  const [crewManagementReturnView, setCrewManagementReturnView] = useState<View>('operations_center');
  const openCrewManagement = (section: 'permissions'|'passes', from: View) => { setCrewManagementSection(section); setCrewManagementReturnView(from); setCurrentView(section === 'passes' ? 'season_passes' : 'crew_permissions'); };
  const openCrewSettings = (from: View) => {
    setCrewSettingsReturnView(from);
    setCurrentView('crew_settings');
  };
  const openSeasonHouseSettings = (from: View) => {
    setSeasonHouseSettingsReturnView(from);
    setCurrentView('season_house_settings');
  };
  const [onboardingUserId, setOnboardingUserId] = useState<number | null>(null);
  const [captainOnboardingOpen, setCaptainOnboardingOpen] = useState(false);
  const [captainOnboardingDismissed, setCaptainOnboardingDismissed] = useState(false);
  const [captainOnboardingStep, setCaptainOnboardingStep] = useState(0);
  const [captainGuideReturnVisible, setCaptainGuideReturnVisible] = useState(false);
  const [eventManagerOnboardingOpen, setEventManagerOnboardingOpen] = useState(false);
  const [eventManagerOnboardingDismissed, setEventManagerOnboardingDismissed] = useState(false);
  const [eventManagerOnboardingStep, setEventManagerOnboardingStep] = useState(0);
  const [eventManagerGuideReturnVisible, setEventManagerGuideReturnVisible] = useState(false);
  const isDesktop = useDesktopViewport();
  const usedDesktopLanding = useRef(false);
  const shouldLoadPermissions = !['guest_access', 'guest_reservation', 'login', 'user_info', 'profile_type_confirmation', 'student_verification', 'crew_invite', 'season_house_invite', 'public_events', 'public_event', 'non_member_lookup', 'privacy_policy', 'terms_of_service'].includes(currentView);
  const operatingMode = getOperatingMode();
  const operatingFeatures = getOperatingFeatures(operatingMode);
  const seasonHouseAvailable = operatingFeatures.season
    && hasCrew
    && !hasPendingCrewApplication
    && crewDetail !== null
    && crewDetail.seasonHouseActive !== false;

  // PC sidebar: the 운영 센터 screens sit under the parent so managers move between them directly (#5).
  const seasonOps = operationPermissions.includes('RESERVATIONS_MANAGE');
  const crewOps = operationPermissions.some(x => x === 'CREW_MEMBERS_MANAGE' || x === 'CREW_MANAGERS_ASSIGN');
  const opsCrewId = crewDetail?.crew_id ?? null;
  const operationsToday = useOperationsToday(opsCrewId, isDesktop && canManage && (seasonOps || crewOps), currentView);
  const operationsLinks: OperationsLink[] = ([
    { key: 'matrix', label: '이용 현황', show: seasonOps && opsCrewId != null, active: currentView === 'season_house_matrix',
      badge: seasonHouseAvailable && operationsToday ? operationsToday.unpaidCharges + operationsToday.pendingGuestApprovals : 0, badgeLabel: '처리할 입금·승인',
      onSelect: () => { setMatrixInitialScope('all'); setCurrentView('season_house_matrix'); } },
    { key: 'passes', label: '이용권 관리', show: seasonOps, active: currentView === 'season_passes', onSelect: () => openCrewManagement('passes', 'operations_center') },
    { key: 'members', label: '멤버·권한', show: crewOps, active: currentView === 'crew_permissions',
      badge: operationsToday?.pendingJoinRequests ?? 0, badgeLabel: '가입 승인 대기', onSelect: () => openCrewManagement('permissions', 'operations_center') },
    { key: 'house', label: '시즌방 설정', show: seasonOps && opsCrewId != null, active: currentView === 'season_house_settings', onSelect: () => openSeasonHouseSettings('operations_center') },
    { key: 'crew', label: '크루 설정', show: crewOps, active: currentView === 'crew_settings', onSelect: () => openCrewSettings('operations_center') },
    { key: 'events', label: '이벤트 관리', show: operatingFeatures.offSeason && operationPermissions.some(x => x === 'PARTIES_CREATE' || x === 'PARTIES_MANAGE'),
      active: currentView === 'dashboard_parties' || currentView.startsWith('dashboard_event'), onSelect: () => setCurrentView('dashboard_parties') },
    { key: 'groups', label: '호스트 그룹', show: operatingFeatures.offSeason && operationPermissions.some(x => x.startsWith('EVENT_GROUPS_')),
      active: currentView === 'dashboard_groups' || currentView === 'dashboard_group_detail', onSelect: () => setCurrentView('dashboard_groups') },
  ] satisfies (OperationsLink & { show: boolean })[]).filter(link => link.show);

  useEffect(() => { if (currentView === 'public_events' && !eventsEnabled()) setCurrentView('login'); }, [currentView]);
  useEffect(() => { if (currentView === 'home' && hasCrew && crewAccessResolved) { const intent = consumeStayEntry(); if (intent) { usedDesktopLanding.current = true; setSelectedStayDate(intent.date); setCurrentView(intent.view); } } }, [currentView, hasCrew, crewAccessResolved]);
  // Account management and crew search links from the mobile app survive the browser's own sign-in.
  useEffect(() => { if (currentView === 'home' && crewAccessResolved) { const view = consumeAccountEntry(); if (view) { usedDesktopLanding.current = true; setCurrentView(view); } } }, [currentView, crewAccessResolved]);

  const canUseEventManagerGuide = shouldLoadPermissions
    && managementAccessResolved
    && onboardingUserId !== null
    && operatingFeatures.offSeason
    && hasEventManagementAccess(operationPermissions);

  useEffect(() => {
    if (!shouldLoadPermissions) {
      setCrewAccessResolved(true);
      return;
    }

    let cancelled = false;
    setCrewAccessResolved(false);
    const loadCrewAccess = async () => {
      try {
        const user = await getUserInfo();
        if (cancelled) return;
        if (user.userType === 'GENERAL') {
          setCurrentView('profile_type_confirmation');
          return;
        }
        // Opened from the mobile app's sign-in browser: once fully signed in, ask before going back to the app.
        if (hasNativeHandoffIntent()) {
          setNativeHandoffName(user.name?.trim() ?? '');
          return;
        }
        setIsCaptain(isCrewCaptainRole(user.role));
        setOnboardingUserId(user.userId);
        setHasCrew(Boolean(user.crew));
        if (user.crew) {
          setHasPendingCrewApplication(false);
          const detail = await getCrewInfo(user.crew.crewId);
          if (!cancelled) setCrewDetail(detail);
          return;
        }
        setCrewDetail(null);
        const applications = await getMyApplications();
        if (!cancelled) setHasPendingCrewApplication(applications.some(application => application.status === 'PENDING'));
      } catch {
        if (!cancelled) {
          setHasCrew(false);
          setHasPendingCrewApplication(false);
          setCrewDetail(null);
          setIsCaptain(false);
          setOnboardingUserId(null);
        }
      } finally {
        if (!cancelled) setCrewAccessResolved(true);
      }
    };

    void loadCrewAccess();
    return () => { cancelled = true; };
  }, [shouldLoadPermissions, crewAccessRevision]);

  useEffect(() => {
    if (currentView === 'onboarding' || currentView === 'crew_invite' || currentView === 'season_house_invite') return;
    if (!shouldLoadPermissions || !managementAccessResolved || !isCaptain || onboardingUserId == null) return;
    if (captainOnboardingDismissed || captainOnboardingOpen || eventManagerOnboardingOpen) return;
    if (claimCaptainOnboarding(onboardingUserId)) {
      setCaptainOnboardingStep(0);
      setCaptainOnboardingOpen(true);
    }
  }, [
    captainOnboardingDismissed,
    captainOnboardingOpen,
    eventManagerOnboardingOpen,
    onboardingUserId,
    isCaptain,
    managementAccessResolved,
    shouldLoadPermissions,
    currentView,
  ]);

  useEffect(() => {
    // Captains keep their existing first-run guide and can open the event guide
    // manually. Invitations and in-progress event edits must not be interrupted.
    if (!canUseEventManagerGuide || isCaptain || onboardingUserId === null) return;
    if (!eventGuideEntryViews.has(currentView) || captainOnboardingOpen || eventManagerOnboardingOpen || eventManagerOnboardingDismissed) return;
    if (claimEventManagerOnboarding(onboardingUserId)) {
      setEventManagerOnboardingStep(0);
      setEventManagerOnboardingOpen(true);
    }
  }, [canUseEventManagerGuide, isCaptain, onboardingUserId, currentView, captainOnboardingOpen, eventManagerOnboardingOpen, eventManagerOnboardingDismissed]);


  useEffect(() => {
    if (!shouldLoadPermissions) {
      setCanReviewCrews(false);
      return;
    }

    let cancelled = false;
    getCrewAdminData()
      .then(data => {
        if (!cancelled) setCanReviewCrews(data.developerAccess);
      })
      .catch(() => {
        if (!cancelled) setCanReviewCrews(false);
      });
    return () => { cancelled = true; };
  }, [shouldLoadPermissions]);

  useEffect(() => {
    if (!shouldLoadPermissions || !operatingFeatures.offSeason) {
      setAvailableEventCount(0);
      return;
    }

    let cancelled = false;
    listParties()
      .then((events) => {
        if (cancelled) return;
        const currentTime = Date.now();
        setAvailableEventCount(events.filter(event => isEventRegistrationAvailable(event, currentTime)).length);
      })
      .catch(() => {
        if (!cancelled) setAvailableEventCount(0);
      });

    return () => { cancelled = true; };
  }, [currentView, operatingFeatures.offSeason, shouldLoadPermissions]);

  useEffect(() => {
    if (!shouldLoadPermissions) {
      setCanManage(false);
      setManagementAccessResolved(false);
      return;
    }

    let cancelled = false;
    getOperationsContext()
      .then((context) => {
        if (!cancelled) {
          setOperationPermissions(context.permissions);
          setCanManage(context.permissions.length > 0);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setOperationPermissions([]);
          setCanManage(false);
        }
      })
      .finally(() => {
        if (!cancelled) setManagementAccessResolved(true);
      });

    return () => {
      cancelled = true;
    };
  }, [shouldLoadPermissions, managementRefreshKey]);

  useEffect(() => {
    if (!isDesktop) {
      usedDesktopLanding.current = false;
      // Mobile keeps the requested management destination and its permission checks.
      return;
    }

    if (
      managementAccessResolved
      && canManage
      && currentView === 'home'
      && !usedDesktopLanding.current
    ) {
      usedDesktopLanding.current = true;
      setCurrentView('operations_center');
    }
  }, [canManage, currentView, isDesktop, managementAccessResolved]);

  const isDashboardView = currentView.startsWith('dashboard_');
  // Event management and host groups are 운영 센터 work: on PC they keep the same sidebar layout (#95, A01·A18).
  const desktopShellDashboardViews: View[] = ['dashboard_parties', 'dashboard_groups'];
  const isManagementView = isDashboardView || ['operations_center', 'crew_permissions', 'crew_settings', 'season_house_matrix', 'season_house_settings', 'season_passes'].includes(currentView);
  const isPublicGuestFlow = currentView === 'guest_access' || currentView === 'guest_reservation'
    || (!getAccessToken() && currentView === 'event_detail' && isGuestEventApplication);
  // Guest invite is a tool, not a place under one tab: no bottom tab looks selected there (#14).
  const activeTab = isManagementView || currentView === 'guest_invite_send' ? null : viewTabs[currentView] || 'home';
  // Event and host group lists are 운영 센터 screens, so phones keep the account bar and bottom menu there too.
  const showBottomNav = !viewsWithoutBottomNav.includes(currentView) && (!isDashboardView || desktopShellDashboardViews.includes(currentView)) && !isPublicGuestFlow;

  const getDesktopDestination = (): DesktopDestination => {
    if (currentView === 'developer_center') return 'developer_center';
    if (currentView === 'season_calendar') return 'season_calendar';
    if (currentView === 'crew_admin') return 'crew_admin';
    if (currentView === 'school_admin') return 'school_admin';
    if (currentView === 'user_admin') return 'user_admin';
    if (currentView === 'signup_audit') return 'signup_audit';
    if (['operations_center', 'crew_permissions', 'crew_settings', 'season_house_matrix', 'season_house_settings', 'season_passes', ...desktopShellDashboardViews].includes(currentView)) return 'operations_center';
    if (currentView === 'parties' || currentView === 'event_detail') return 'parties';
    if (currentView === 'my_parties') return 'my_parties';
    if (currentView === 'my_reservations') return 'my_reservations';
    if (currentView === 'reservation' || currentView === 'guest_reservation') return 'reservation';
    if (currentView === 'guest_access') return 'reservation';
    if (['crew_detail', 'crew_settings', 'season_house_settings', 'crew_member', 'stats', 'search_crew'].includes(currentView)) return 'crew_detail';
    if (currentView === 'my_page' || currentView === 'account_info' || currentView === 'role_guide') return 'my_page';
    return 'home';
  };

  const handleDesktopNavigate = (destination: DesktopDestination) => {
    setCurrentView(destination);
  };

  const handleCaptainOnboardingClose = () => {
    if (onboardingUserId != null) dismissCaptainOnboarding(onboardingUserId);
    setCaptainOnboardingOpen(false);
    setCaptainOnboardingDismissed(true);
    setCaptainGuideReturnVisible(false);
  };

  const handleCaptainOnboardingComplete = () => {
    if (onboardingUserId != null) completeCaptainOnboarding(onboardingUserId);
    setCaptainOnboardingOpen(false);
    setCaptainOnboardingDismissed(true);
    setCaptainGuideReturnVisible(false);
  };

  const handleCaptainOnboardingNavigate = (destination: CaptainOnboardingDestination, stepIndex: number) => {
    setCaptainOnboardingStep(stepIndex);
    setCaptainOnboardingOpen(false);
    setCaptainOnboardingDismissed(true);
    setCaptainGuideReturnVisible(true);
    setCurrentView(destination);
  };

  const openCaptainOnboarding = () => {
    setEventManagerOnboardingOpen(false);
    setEventManagerGuideReturnVisible(false);
    setCaptainOnboardingStep(0);
    setCaptainGuideReturnVisible(false);
    setCaptainOnboardingOpen(true);
  };

  const handleEventManagerOnboardingClose = () => {
    if (onboardingUserId !== null) dismissEventManagerOnboarding(onboardingUserId);
    setEventManagerOnboardingOpen(false);
    setEventManagerOnboardingDismissed(true);
    setEventManagerGuideReturnVisible(false);
  };

  const handleEventManagerOnboardingComplete = () => {
    if (onboardingUserId !== null) completeEventManagerOnboarding(onboardingUserId);
    setEventManagerOnboardingOpen(false);
    setEventManagerOnboardingDismissed(true);
    setEventManagerGuideReturnVisible(false);
  };

  const handleEventManagerOnboardingNavigate = (destination: EventManagerOnboardingDestination, stepIndex: number) => {
    setEventManagerOnboardingStep(stepIndex);
    setEventManagerOnboardingOpen(false);
    setEventManagerOnboardingDismissed(true);
    setEventManagerGuideReturnVisible(true);
    setCurrentView(destination);
  };

  const openEventManagerOnboarding = () => {
    setCaptainOnboardingOpen(false);
    setCaptainGuideReturnVisible(false);
    setEventManagerOnboardingStep(0);
    setEventManagerGuideReturnVisible(false);
    setEventManagerOnboardingOpen(true);
  };

  const openEventDetail = (id: number, destination: View = 'event_detail') => {
    setIsGuestEventApplication(false);
    setSelectedEventId(id);
    setCurrentView(destination);
  };

  /** Where sign-in or signup leads. An event opened before it continues, unless an invitation comes first. */
  const afterAuthentication = (destination: View): { view: View; eventId?: number } => {
    if (destination === 'student_verification' || destination === 'profile_type_confirmation') return { view: destination };
    const eventId = consumeEvent();
    return eventId && operatingFeatures.offSeason && (destination === 'home' || destination === 'onboarding')
      ? { view: 'event_detail', eventId } : { view: destination };
  };

  const finishAuthentication = (destination: View) => {
    const { view, eventId } = afterAuthentication(destination);
    if (eventId) openEventDetail(eventId); else setCurrentView(view);
  };

  const openGuestEventApplication = (id: number) => {
    setIsGuestEventApplication(true);
    setSelectedEventId(id);
    setCurrentView('event_detail');
  };

  const renderCurrentView = () => {
    if (seasonMemberViews.includes(currentView) && !seasonHouseAvailable) {
      return (
        <FeatureUnavailable
          title="시즌방 예약을 이용할 수 없습니다"
          description={operatingFeatures.season
            ? '소속 크루의 시즌방이 아직 오픈되지 않았습니다.'
            : '현재 시즌방 예약은 운영하지 않습니다.'}
          onBack={() => setCurrentView('home')}
        />
      );
    }

    if (currentView === 'guest_reservation' && !operatingFeatures.season) {
      return (
        <FeatureUnavailable
          title="시즌방 예약을 이용할 수 없습니다"
          description="현재는 오프시즌 운영 중입니다. 이벤트 초대 코드는 게스트 이용 화면에서 계속 사용할 수 있습니다."
          onBack={() => setCurrentView('guest_access')}
        />
      );
    }

    if (offSeasonViews.includes(currentView) && !operatingFeatures.offSeason) {
      return (
        <FeatureUnavailable
          title={eventsEnabled() ? '오프시즌 기능을 이용할 수 없습니다' : '이벤트 기능은 준비 중이에요'}
          description={eventsEnabled() ? '현재는 시즌 운영 중입니다. 오프시즌 또는 동시 운영 모드에서 이벤트 기능이 열립니다.' : '이벤트 기능은 아직 열리지 않았어요. 열리면 알려드릴게요.'}
          onBack={() => setCurrentView('home')}
        />
      );
    }

    if (isManagementView && !managementAccessResolved) {
      return (
        <div className="flex h-full items-center justify-center bg-[#FAF8F3]">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-zinc-200 border-t-[#162660]" aria-label="관리 권한 확인 중" />
        </div>
      );
    }

    if (isManagementView && managementAccessResolved && !canManage) {
      return (
        <div className="flex h-full items-center justify-center bg-[#FAF8F3] px-6">
          <div role="alert" className="max-w-md rounded-3xl border border-zinc-200 bg-white p-8 text-center shadow-sm">
            <h1 className="text-xl font-black text-zinc-900">관리 권한이 없습니다</h1>
            <p className="mt-2 text-sm text-zinc-500">크루장·매니저 또는 해당 이벤트의 운영 권한이 필요합니다.</p>
            <button onClick={() => setCurrentView('home')} className="mt-6 rounded-xl border-0 bg-[#162660] px-5 py-3 text-sm font-bold text-white cursor-pointer">
              홈으로 돌아가기
            </button>
          </div>
        </div>
      );
    }

    switch (currentView) {
      case 'login':
        return (
          <LoginLanding
            onBrowseEvents={eventsEnabled() ? () => setCurrentView('public_events') : undefined}
            organizerInviteToken={organizerInviteToken}
            onLogin={async (restoredOrganizerInviteToken) => {
              const effectiveOrganizerInvite = restoredOrganizerInviteToken || organizerInviteToken;
              const pendingConversionToken = getNonMemberConversionToken();
              let linkedFromNonMember = false;
              if (pendingConversionToken) {
                try {
                  await linkNonMemberConversion(pendingConversionToken);
                  linkedFromNonMember = true;
                } catch {
                  // Ignore expired or already-used conversion tokens on ordinary logins.
                } finally {
                  clearNonMemberConversionIntent();
                }
              }
              restart({
                organizerInviteToken: effectiveOrganizerInvite,
                ...afterAuthentication(getSeasonHouseInvitationIntent()
                  ? 'season_house_invite'
                  : getCrewInvitationIntent()
                    ? 'crew_invite'
                    : effectiveOrganizerInvite
                      ? 'organizer_invite'
                      : linkedFromNonMember
                        ? 'my_parties'
                        : 'home'),
              });
            }}
            onSignupNeeded={() => restart({ view: 'user_info', organizerInviteToken })}
            onProfileTypeNeeded={() => restart({ view: 'profile_type_confirmation', organizerInviteToken })}
            onDebugUserInfo={() => setCurrentView('user_info')}
          />
        );
      case 'public_events':
        // Event discovery stays hidden for every visitor until events launch.
        if (!eventsEnabled()) return null;
        return <PublicEvents onLogin={() => setCurrentView('login')} onOpenEvent={code => { setPublicEventCode(code); setCurrentView('public_event'); }} />;
      case 'public_event':
        return (
          <PublicEventApply
            key={publicEventCode}
            eventCode={publicEventCode}
            onBrowseEvents={eventsEnabled() ? () => setCurrentView('public_events') : undefined}
            onLoginClick={eventId => {
              if (eventId && operatingFeatures.offSeason && getAccessToken()) {
                openEventDetail(eventId);
                return;
              }
              if (eventId && operatingFeatures.offSeason) rememberEvent(eventId);
              setCurrentView('login');
            }}
            onLookupClick={(receipt) => {
              setLookupReceiptCode(receipt || '');
              setCurrentView('non_member_lookup');
            }}
            onConvertToStudent={(conversionToken, crewName) => {
              saveNonMemberConversionIntent(conversionToken, crewName);
              setCurrentView('login');
            }}
          />
        );
      case 'non_member_lookup':
        return (
          <NonMemberLookup
            initialReceiptCode={lookupReceiptCode}
            onBack={() => setCurrentView(publicEventCode ? 'public_event' : getAccessToken() ? 'home' : 'login')}
            onConvertToStudent={(conversionToken, crewName) => {
              saveNonMemberConversionIntent(conversionToken, crewName);
              setCurrentView('login');
            }}
          />
        );
      case 'privacy_policy':
      case 'terms_of_service':
        return (
          <LegalDocumentPage
            documentKey={currentView === 'privacy_policy' ? 'privacy' : 'terms'}
            onSelectDocument={(key) => setCurrentView(key === 'privacy' ? 'privacy_policy' : 'terms_of_service')}
            onBack={() => setCurrentView(getAccessToken() ? 'home' : 'login')}
          />
        );
      case 'reservation':
        return <Reservation initialDate={selectedStayDate} onDateChange={setSelectedStayDate} onBack={() => openStay('season_calendar')} />;
      case 'guest_reservation':
        return <SeasonGuestReservation key={guestInviteToken} token={guestInviteToken} onBack={() => setCurrentView('guest_access')} />;
      case 'guest_access':
        return <GuestAccess
          onBack={() => setCurrentView(getAccessToken() ? 'home' : 'login')}
          onSeasonHouseAccess={(token) => { setGuestInviteToken(token); setCurrentView('guest_reservation'); }}
          onEventAccess={openGuestEventApplication}
          seasonAvailable={operatingFeatures.season}
          offSeasonAvailable={operatingFeatures.offSeason}
          initialCode={pendingGuestCode}
          accessResolved={crewAccessResolved}
          onInitialCodeConsumed={() => setPendingGuestCode(null)}
        />;
      case 'season_calendar':
      case 'stats':
        return <SeasonCalendar initialDate={selectedStayDate} onDateChange={setSelectedStayDate} onBack={() => setCurrentView('home')} onMyCalendarClick={(date) => openStay('my_reservations', date)} onReservationClick={(date) => openStay('reservation', date)} />;
      case 'season_passes':
        return <SeasonPasses onBack={() => setCurrentView('operations_center')} />;
      case 'guest_invite_send':
        return <GuestInviteSend crewId={crewDetail?.crew_id ?? null} enabled={seasonHouseAvailable && crewDetail?.seasonHouseGuestEnabled !== false} onBack={() => setCurrentView('home')} />;
      case 'season_house_matrix':
        return (
          <SeasonHouseMatrix
            key={matrixInitialScope}
            initialScope={matrixInitialScope}
            crewId={crewDetail?.crew_id ?? null}
            crewResolved={crewAccessResolved}
            onOpenCalendar={() => openStay('season_calendar')}
            onBack={() => setCurrentView('operations_center')}
            onOpenSettings={() => openSeasonHouseSettings('season_house_matrix')}
          />
        );
      case 'season_house_settings':
        return (
          <SeasonHouseSettings
            onBack={() => setCurrentView(seasonHouseSettingsReturnView)}
            onSaved={() => {
              setCrewAccessRevision(revision => revision + 1);
              setManagementRefreshKey(key => key + 1);
            }}
          />
        );
      case 'season_house_invite':
        return (
          <SeasonHouseInvite
            key={seasonHouseInviteRevision}
            onLogin={() => setCurrentView('login')}
            onAccepted={() => {
              setCrewAccessRevision(revision => revision + 1);
              setManagementRefreshKey(key => key + 1);
              openSeasonHouseSettings('operations_center');
            }}
            onExit={() => setCurrentView(getAccessToken() ? 'home' : 'login')}
          />
        );
      case 'my_reservations':
        return <MyReservations canBook={seasonHouseAvailable} initialDate={selectedStayDate} onDateChange={setSelectedStayDate} onBack={() => { setCurrentView(reservationReturnView); setReservationReturnView('home'); }} onCrewClick={(date) => openStay('season_calendar', date)} />;
      case 'crew_detail':
        return (
          <CrewDetail
            onBack={() => setCurrentView('home')}
            onCalendarClick={() => setCurrentView('season_calendar')}
            onMemberClick={() => setCurrentView('crew_member')}
            onOpenOperations={() => setCurrentView('operations_center')}
            seasonAvailable={seasonHouseAvailable}
          />
        );
      case 'crew_settings':
        return (
          <CrewSettings
            onBack={() => setCurrentView(crewSettingsReturnView)}
            onSaved={() => setCrewAccessRevision(revision => revision + 1)}
            onCaptainGuideClick={isCaptain ? openCaptainOnboarding : undefined}
          />
        );
      case 'crew_member':
        return <CrewMember onBack={() => setCurrentView('crew_detail')} />;
      case 'search_crew':
        return <SearchCrew
          forSchoolEvent={crewSearchReturnView === 'event_detail'}
          onBack={() => setCurrentView(crewSearchReturnView)}
          onSkip={crewSearchReturnView === 'event_detail' ? undefined : () => setCurrentView('home')}
          onApplied={() => setCurrentView('onboarding')}
          onJoined={() => {
            setHasCrew(true);
            setHasPendingCrewApplication(false);
            setCrewAccessRevision(revision => revision + 1);
            setCurrentView(crewSearchReturnView === 'event_detail' && selectedEventId ? 'event_detail' : 'crew_detail');
          }}
        />;
      case 'user_info':
        return (
          <UserInfoInput
            onBack={() => setCurrentView('login')}
            onLinkedExistingAccount={(userType) => finishAuthentication(
              userType === 'GENERAL'
                ? 'profile_type_confirmation'
                : getSeasonHouseInvitationIntent()
                  ? 'season_house_invite'
                  : getCrewInvitationIntent()
                    ? 'crew_invite'
                    : organizerInviteToken
                      ? 'organizer_invite'
                      : 'home'
            )}
            onSuccess={(requiresStudentVerification) => {
              if (requiresStudentVerification) {
                setCurrentView('student_verification');
                return;
              }
              if (getSeasonHouseInvitationIntent()) {
                finishAuthentication('season_house_invite');
                return;
              }
              if (getCrewInvitationIntent()) {
                finishAuthentication('crew_invite');
                return;
              }
              if (organizerInviteToken) {
                finishAuthentication('organizer_invite');
                return;
              }
              if (hasPendingNonMemberPostSignup()) {
                setCrewSearchReturnView('my_parties');
                finishAuthentication('search_crew');
                return;
              }
              finishAuthentication('onboarding');
            }}
          />
        );
      case 'profile_type_confirmation':
        return (
          <ProfileTypeConfirmation
            onSuccess={(requiresStudentVerification) => finishAuthentication(
              requiresStudentVerification ? 'student_verification' : getSeasonHouseInvitationIntent() ? 'season_house_invite' : getCrewInvitationIntent() ? 'crew_invite' : organizerInviteToken ? 'organizer_invite' : 'home'
            )}
          />
        );
      case 'student_verification':
        return (
          <StudentVerification
            onDone={() => {
              window.history.replaceState({}, '', window.location.pathname);
              finishAuthentication(getAccessToken() ? (getSeasonHouseInvitationIntent() ? 'season_house_invite' : getCrewInvitationIntent() ? 'crew_invite' : organizerInviteToken ? 'organizer_invite' : 'home') : 'login');
            }}
          />
        );
      case 'organizer_invite':
        return (
          <OrganizerInviteAccept
            token={organizerInviteToken}
            onDone={() => {
              setOrganizerInviteToken('');
              setManagementRefreshKey(key => key + 1);
              setCurrentView('home');
            }}
            onCancel={() => {
              window.history.replaceState({}, '', window.location.pathname);
              setOrganizerInviteToken('');
              setCurrentView('home');
            }}
          />
        );
      case 'my_page':
        return (
          <MyPage
            onBack={() => setCurrentView('home')}
            onDeveloperCenterClick={canReviewCrews ? () => setCurrentView('developer_center') : undefined}
            onCalendarClick={() => setCurrentView('my_reservations')}
            seasonAvailable={seasonHouseAvailable}
            onAccountInfoClick={() => setCurrentView('account_info')}
            onRoleGuideClick={() => setCurrentView('role_guide')}
          />
        );
      case 'account_info':
        return (
          <AccountInfo
            onBack={() => setCurrentView('my_page')}
            onStudentVerificationClick={() => setCurrentView('student_verification')}
          />
        );
      case 'role_guide':
        return <RoleGuide onBack={() => setCurrentView('my_page')} />;
      case 'crew_admin':
        return <CrewAdmin mode="review" onBack={() => setCurrentView('developer_center')} />;
      case 'developer_center':
        return <DeveloperCenter onBack={() => setCurrentView('home')} onNavigate={destination => setCurrentView(destination)} />;
      case 'crew_create':
        return <CrewAdmin mode="create" onBack={() => setCurrentView(crewCreateReturnView)} onSearch={() => openCrewSearch('crew_create')} onCreated={() => {
          setCrewAccessRevision(value => value + 1);
          setManagementRefreshKey(value => value + 1);
          setCurrentView('onboarding');
        }} />;
      case 'crew_invite':
        return <CrewInvite key={crewInviteRevision} onLogin={() => setCurrentView('login')} onSignup={() => setCurrentView('user_info')}
          onExit={() => setCurrentView(getAccessToken() ? 'home' : 'login')} onEvents={operatingFeatures.offSeason ? () => setCurrentView('parties') : undefined}
          onDone={(eventId) => { setCrewAccessRevision(value => value + 1); setManagementRefreshKey(value => value + 1); if (eventId) openEventDetail(eventId); else setCurrentView('crew_detail'); }} />;
      case 'onboarding':
        return <Onboarding onBack={() => setCurrentView('home')} onSearch={() => openCrewSearch('onboarding')} onCreate={() => openCrewCreate('onboarding')}
          onEvents={operatingFeatures.offSeason ? () => setCurrentView('parties') : undefined} onFirstEvent={operatingFeatures.offSeason ? (hasGroup) => setCurrentView(hasGroup ? 'dashboard_event_new' : 'dashboard_groups') : undefined}
          onCrew={(eventId) => { setCrewAccessRevision(value => value + 1); setManagementRefreshKey(value => value + 1); if (eventId) openEventDetail(eventId); else setCurrentView('crew_detail'); }} />;
      case 'school_admin':
        return <SchoolAdmin onBack={() => setCurrentView('developer_center')} />;
      case 'user_admin':
        return <UserAdmin onBack={() => setCurrentView('developer_center')} />;
      case 'signup_audit':
        return <SignupAudit onBack={() => setCurrentView('developer_center')} />;
      case 'crew_permissions':
        return (
          <CrewPermissions
            onBack={() => setCurrentView(crewManagementReturnView)}
            initialSection={crewManagementSection}
            canAssignRoles={operationPermissions.includes('CREW_MANAGERS_ASSIGN')}
            onSectionChange={(section) => setCrewManagementSection(section)}
            onPermissionsChanged={() => { setManagementRefreshKey(key => key + 1); setCrewAccessRevision(key => key + 1); }}
          />
        );
      case 'notifications':
        return <Notifications onBack={() => setCurrentView(notificationReturnView)} onChanged={() => setNotificationRefreshKey(key => key + 1)} onOnboarding={() => setCurrentView('onboarding')} onMyReservations={(date) => { setReservationReturnView('notifications'); openStay('my_reservations', date); }} onOperationsCenter={() => setCurrentView('operations_center')} onSeasonHouseSettings={() => openSeasonHouseSettings('notifications')} />;
      case 'parties':
        return (
          <Parties
            onBack={() => setCurrentView('home')}
            onEventClick={(id) => openEventDetail(id)}
            onCreateClick={() => setCurrentView('dashboard_event_new')}
            canCreate={operationPermissions.includes('PARTIES_CREATE')}
          />
        );
      case 'event_detail':
        return <EventDetail key={selectedEventId}
          eventId={selectedEventId || 0}
          onFindCrew={crewAccessResolved && !hasCrew && onboardingUserId != null ? () => openCrewSearch('event_detail') : undefined}
          onBack={() => setCurrentView(isGuestEventApplication ? 'guest_access' : 'parties')}
          isGuestApplication={isGuestEventApplication}
          onOpenEvent={(id) => openEventDetail(id)}
        />;
      case 'my_parties':
        return <MyParties onBack={() => setCurrentView('home')} onEventClick={(id) => openEventDetail(id)} />;
      case 'operations_center':
        return (
          <OperationsCenter
            permissions={operationPermissions}
            operatingMode={operatingMode}
            seasonAvailable={seasonHouseAvailable}
            onReservationsClick={() => openStay('season_calendar')}
            onPassesClick={() => setCurrentView('season_passes')}
            onEventManagerOnboardingClick={canUseEventManagerGuide ? openEventManagerOnboarding : undefined}
            onSeasonGuideClick={operationPermissions.includes('RESERVATIONS_MANAGE') ? () => setSeasonGuideOpen(true) : undefined}
            onCaptainGuideClick={isCaptain ? openCaptainOnboarding : undefined}
            onSeasonMatrixClick={crewDetail?.crew_id ? () => { setMatrixInitialScope('all'); setCurrentView('season_house_matrix'); } : undefined}
            crewId={crewDetail?.crew_id ?? null}
            onJoinRequestsClick={() => { setCrewManagementSection('applicants'); setCrewManagementReturnView('operations_center'); setCurrentView('crew_permissions'); }}
            onUnpaidClick={crewDetail?.crew_id ? () => { setMatrixInitialScope('unpaid'); setCurrentView('season_house_matrix'); } : undefined}
            onTonightClick={() => { const now = new Date(); openStay('season_calendar', `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`); }}
            onSeasonHouseSettingsClick={crewDetail?.crew_id ? () => openSeasonHouseSettings('operations_center') : undefined}
            onPartiesClick={() => setCurrentView('dashboard_parties')}
            onGroupsClick={() => setCurrentView('dashboard_groups')}
            onCrewClick={() => openCrewManagement('permissions','operations_center')}
            onCrewSettingsClick={() => openCrewSettings('operations_center')}
          />
        );
      case 'dashboard_parties':
        return (
          <DashboardParties
            canCreate={operationPermissions.includes('PARTIES_CREATE')}
            onCreateEventClick={() => setCurrentView('dashboard_event_new')}
            onEditEventClick={(id) => openEventDetail(id, 'dashboard_event_edit')}
            onViewDetailClick={(id) => openEventDetail(id, 'dashboard_event_detail')}
            onBack={() => setCurrentView('operations_center')}
            onGroupsClick={() => setCurrentView('dashboard_groups')}
            inDesktopShell={usesDesktopShell}
          />
        );
      case 'dashboard_event_new':
        return (
          <DashboardEventNew
            hostCrew={crewDetail?.crew_id ? { id: crewDetail.crew_id, name: crewDetail.name, kusbfAssociated: crewDetail.kusbfAssociated } : undefined}
            onBack={() => setCurrentView('dashboard_parties')}
            onSuccess={(id) => openEventDetail(id, 'dashboard_event_detail')}
          />
        );
      case 'dashboard_event_detail':
        return (
          <DashboardEventDetail
            eventId={selectedEventId || 0}
            onBack={() => setCurrentView('dashboard_parties')}
            onEditClick={(id) => openEventDetail(id, 'dashboard_event_edit')}
            onOpenEvent={(id) => openEventDetail(id, 'dashboard_event_detail')}
          />
        );
      case 'dashboard_event_edit':
        return (
          <DashboardEventEdit
            eventId={selectedEventId || 0}
            onBack={() => setCurrentView('dashboard_parties')}
            onSuccess={() => setCurrentView('dashboard_parties')}
          />
        );
      case 'dashboard_groups':
        return (
          <DashboardGroups
            canCreate={operationPermissions.includes('EVENT_GROUPS_CREATE')}
            inDesktopShell={usesDesktopShell}
            onBack={() => setCurrentView('operations_center')}
            onPartiesClick={() => setCurrentView('dashboard_parties')}
            onViewGroupDetailClick={(id) => {
              setSelectedGroupId(id);
              setCurrentView('dashboard_group_detail');
            }}
          />
        );
      case 'dashboard_group_detail':
        return (
          <DashboardGroupDetail
            groupId={selectedGroupId || 0}
            developerAccess={canReviewCrews}
            onBack={() => setCurrentView('dashboard_groups')}
          />
        );
      case 'home':
      default:
        return (
          <Home
            onMakeReservationClick={() => { setSelectedStayDate(null); setCurrentView('reservation'); }}
            onGuestReservationClick={() => setCurrentView(hasCrew ? 'guest_invite_send' : 'guest_access')}
            onCalendarClick={() => setCurrentView('my_reservations')}
            onTeamClick={() => setCurrentView('crew_detail')}
            onSearchClick={() => openCrewSearch('home')}
            onCreateCrewClick={() => openCrewCreate('home')}
            onOnboardingClick={() => setCurrentView('onboarding')}
            hasCrew={hasCrew}
            onJoinCrew={() => setHasCrew(true)}
            onEventClick={(id) => openEventDetail(id)}
            onSeeAllPartiesClick={() => setCurrentView('parties')}
            onMyPlansClick={() => setCurrentView('my_parties')}
            onDashboardClick={() => setCurrentView('operations_center')}
            onStudentVerificationClick={() => setCurrentView('student_verification')}
            operatingMode={operatingMode}
            crewDetail={crewDetail}
          />
        );
    }
  };

  const usesDesktopShell = isDesktop
    && (!isDashboardView || desktopShellDashboardViews.includes(currentView))
    && !isPublicGuestFlow
    && !['login', 'user_info', 'profile_type_confirmation', 'student_verification', 'organizer_invite', 'crew_invite', 'season_house_invite', 'onboarding', 'public_events', 'public_event', 'non_member_lookup', 'privacy_policy', 'terms_of_service'].includes(currentView);

  const currentContent = <FeatureFlagGate flag={viewFeatureFlags[currentView]} onBack={() => setCurrentView('home')}>
    {renderCurrentView()}
  </FeatureFlagGate>;

  if (nativeHandoffName !== null) {
    const stayOnWeb = () => {
      cancelNativeHandoff();
      setNativeHandoffName(null);
      setCrewAccessRevision(revision => revision + 1);
    };
    return <NativeHandoffConfirm name={nativeHandoffName}
      onConfirm={async () => {
        const appUrl = await completeNativeHandoff();
        if (!appUrl) stayOnWeb();
        return appUrl;
      }}
      onCancel={stayOnWeb}
      onSignInAgain={() => { setNativeHandoffName(null); setCurrentView('login'); }} />;
  }

  return (
    <div className="w-full h-dvh bg-zinc-100 dark:bg-zinc-900 flex items-center justify-center overflow-hidden">
      <SkipToContent />
      {seasonGuideOpen && <ManagerFeatureOnboarding open={seasonGuideOpen} crewName={crewDetail?.name ?? '내 크루'} onClose={() => setSeasonGuideOpen(false)} onOpenMatrix={() => { setSeasonGuideOpen(false); setCurrentView('season_house_matrix'); }} />}
      <div className={isDesktop || isDashboardView || usesDesktopShell || ['login', 'user_info', 'crew_invite', 'season_house_invite', 'onboarding'].includes(currentView) || (['developer_center', 'crew_admin', 'school_admin', 'user_admin', 'signup_audit'].includes(currentView) && canReviewCrews)
        ? "w-full h-full bg-brand-cream relative overflow-hidden flex flex-col" 
        : 'w-full h-full bg-[#FAF8F3] relative overflow-hidden flex flex-col'
      }>
        {showBottomNav && !isDesktop && <AccountToolbar onHome={() => setCurrentView('home')} onProfile={() => setCurrentView('my_page')}
            managementActive={getDesktopDestination() === 'operations_center'} onManage={canManage ? () => setCurrentView('operations_center') : undefined}
            notificationRefreshKey={notificationRefreshKey} onNotifications={() => { if (currentView === 'notifications') return; setNotificationReturnView(currentView); setCurrentView('notifications'); }} />}
        {invalidStayEntry && <p role="alert" className="bg-amber-50 px-4 py-2 text-sm text-amber-900">숙박일을 확인할 수 없어 기본 날짜를 표시합니다. <button onClick={() => setInvalidStayEntry(false)}>닫기</button></p>}
        {/* One main landmark per screen; screens render their content in a plain [data-page-main] block (#96). */}
        {usesDesktopShell ? (
          <DesktopShell
            activeDestination={getDesktopDestination()}
            operationsLinks={operationsLinks}
            canManage={canManage}
            canReviewCrews={canReviewCrews}
            hasCrew={hasCrew && !hasPendingCrewApplication}
            seasonAvailable={seasonHouseAvailable}
            offSeasonAvailable={operatingFeatures.offSeason}
            availableEventCount={availableEventCount}
            onNavigate={handleDesktopNavigate}
            notificationRefreshKey={notificationRefreshKey}
            onNotificationsClick={() => {
              setNotificationReturnView(currentView);
              setCurrentView('notifications');
            }}
          >
            <PageBoundary key={currentView} view={currentView} onBack={() => setCurrentView('home')}>{currentContent}</PageBoundary>
          </DesktopShell>
        ) : <main id="main-content" tabIndex={-1} className="min-h-0 flex-1 flex flex-col focus:outline-none"><PageBoundary key={currentView} view={currentView} onBack={() => setCurrentView('home')}>{currentContent}</PageBoundary></main>}

        {showBottomNav && !isDesktop && !viewsWithoutLowerMenu.includes(currentView) && (
          <LowerMenuBar
            activeTab={activeTab}
            availableEventCount={availableEventCount}
            hasCrew={hasCrew && !hasPendingCrewApplication}
            offSeasonAvailable={operatingFeatures.offSeason}
            onTabChange={(tab) => {
              setCurrentView(tabViews[tab]);
            }}
          />
        )}

        <CaptainOnboarding
          open={captainOnboardingOpen}
          isDesktop={isDesktop}
          initialStep={captainOnboardingStep}
          onClose={handleCaptainOnboardingClose}
          onComplete={handleCaptainOnboardingComplete}
          onNavigate={handleCaptainOnboardingNavigate}
        />

        <EventManagerOnboarding
          open={canUseEventManagerGuide && eventManagerOnboardingOpen && !captainOnboardingOpen}
          isDesktop={isDesktop}
          canCreateEvents={operationPermissions.includes('PARTIES_CREATE')}
          initialStep={eventManagerOnboardingStep}
          onClose={handleEventManagerOnboardingClose}
          onComplete={handleEventManagerOnboardingComplete}
          onNavigate={handleEventManagerOnboardingNavigate}
        />

        {canUseEventManagerGuide && eventManagerGuideReturnVisible && !eventManagerOnboardingOpen && !captainOnboardingOpen && (
          <EventManagerOnboardingReturnButton
            onReturn={() => {
              setEventManagerGuideReturnVisible(false);
              setEventManagerOnboardingOpen(true);
            }}
            onDismiss={() => setEventManagerGuideReturnVisible(false)}
          />
        )}

        {isCaptain && captainGuideReturnVisible && !captainOnboardingOpen && (
          <CaptainOnboardingReturnButton
            onReturn={() => {
              setCaptainGuideReturnVisible(false);
              setCaptainOnboardingOpen(true);
            }}
            onDismiss={() => setCaptainGuideReturnVisible(false)}
          />
        )}
      </div>
      {import.meta.env.DEV && (
        <DevPanel
          onOpenDeveloperCenter={() => setCurrentView('developer_center')}
          onOpenCrewAdmin={() => setCurrentView('crew_admin')}
          onOpenSchoolAdmin={() => setCurrentView('school_admin')}
          onOpenUserAdmin={() => setCurrentView('user_admin')}
          deployedDeveloperAccess={canReviewCrews}
        />
      )}
    </div>
  );
}

export default App;

import { useFeatureFlags } from '../hooks/useFeatureFlags';
import { overlayMotion } from '../lib/motion';
import PersonalCalendarPreview from '../components/PersonalCalendarPreview';
import ResortShortcuts from '../components/ResortShortcuts';
import NextStayCard from '../components/reservation/NextStayCard';
import { m, AnimatePresence } from 'motion/react';
import KpiStat from '../components/KpiStat';
import { tapPress } from '../lib/motion';
import { useState, useEffect } from 'react';
import { getUserInfo } from '../services/user';
import { getMyApplications, withdrawCrewApplication } from '../services/crew';
import { listParties } from '../services/event';
import { UserDetail, CrewDetail, MyApplication, Event } from '@boardbuddy/shared/types/api';
import { UserPlus, Sparkles, Users, Calendar as CalendarIcon, ChevronRight, Clock3, ShieldCheck, X, TentTree, CalendarHeart, CloudSun, LockKeyhole } from 'lucide-react';
import { getWeather, WeatherData } from '@boardbuddy/shared/services/weather';
import { getEventActivityLabel } from '@boardbuddy/shared/constants/eventActivity';
import { getOperatingFeatures, OperatingMode } from '../constants/operatingSeason';
import { isCrewManagerRole } from '@boardbuddy/shared/constants/crewRole';
import { PendingCrewVerificationNotice } from '../components/PendingCrewVerificationNotice';
import { formatEventDateTime, isEventRegistrationAvailable, parseEventDateTime } from '@boardbuddy/shared/lib/eventDateTime';
import { ErrorState } from '../components/LoadState';

interface HomeProps {
    onMakeReservationClick: () => void;
    onGuestReservationClick: () => void;
    onCalendarClick: () => void;
    onTeamClick: () => void;
    onCrewSettingsClick?: () => void;
    onSearchClick: () => void;
    onCreateCrewClick: () => void;
    onOnboardingClick?: () => void;
    hasCrew?: boolean;
    onJoinCrew?: () => void;
    onEventClick: (eventId: number) => void;
    onSeeAllPartiesClick: () => void;
    onMyPlansClick: () => void;
    onDashboardClick: () => void;
    onStudentVerificationClick: () => void;
    operatingMode: OperatingMode;
    crewDetail: CrewDetail | null;
}

export default function Home({
    onMakeReservationClick,
    onGuestReservationClick,
    onCalendarClick,
    onTeamClick,
    onSearchClick,
    onCreateCrewClick,
    onOnboardingClick,
    hasCrew: initialHasCrew = true,
    onEventClick,
    onSeeAllPartiesClick,
    onMyPlansClick,
    onStudentVerificationClick,
    onDashboardClick,
    operatingMode,
    crewDetail,
}: HomeProps) {
    const [userInfo, setUserInfo] = useState<UserDetail | null>(null);
    const [myApplications, setMyApplications] = useState<MyApplication[]>([]);
    const [hasCrew, setHasCrew] = useState(initialHasCrew);
    const [weather, setWeather] = useState<WeatherData | null>(null);
    const [weatherFailed, setWeatherFailed] = useState(false);
    const [currentDate, setCurrentDate] = useState<string>('');
    const [applicationToWithdraw, setApplicationToWithdraw] = useState<MyApplication | null>(null);
    const [isWithdrawing, setIsWithdrawing] = useState(false);
    const [withdrawError, setWithdrawError] = useState('');
    const [userInfoFailed, setUserInfoFailed] = useState(false);
    const [userInfoRetry, setUserInfoRetry] = useState(0);

    // Small gathering related states
    const [parties, setParties] = useState<Event[]>([]);
    const guestSelfBookingEnabled = useFeatureFlags()['season-guest-self-booking'] === true;
    const operatingFeatures = getOperatingFeatures(operatingMode);

    useEffect(() => {
        const fetchData = async () => {
            setUserInfoFailed(false);
            try {
                const data = await getUserInfo();
                setUserInfo(data);
                if (data.crew) {
                    setHasCrew(true);
                } else {
                    setHasCrew(false);
                    try {
                        const apps = await getMyApplications();
                        setMyApplications(apps);
                    } catch (e) {
                        console.error("Failed to fetch applications", e);
                    }
                }

                // Fetch Reservations
                // (Removed unused myReservations fetch)

            } catch (err) {
                console.error("Failed to fetch user info", err);
                setUserInfoFailed(true);
            }
        };

        const fetchEventData = async () => {
            try {
                // Fetch public small gatherings
                const partiesList = await listParties();
                // Show only OPEN parties in recommended lists
                setParties(partiesList);

            } catch (err) {
                console.error("Failed to fetch small gathering data for home screen", err);
            }
        };

        fetchData();
        if (operatingFeatures.offSeason) fetchEventData();

        // Fetch Weather
        if (operatingFeatures.season) {
            setWeatherFailed(false);
            getWeather().then(data => {
                setWeather(data);
            }).catch(err => { setWeatherFailed(true); console.error("Weather fetch failed", err); });
        }

        // Set Current Date
        const now = new Date();
        const month = String(now.getMonth() + 1).padStart(2, '0');
        const day = String(now.getDate()).padStart(2, '0');
        const days = ['일', '월', '화', '수', '목', '금', '토'];
        const weekday = days[now.getDay()];
        setCurrentDate(`${month}.${day} (${weekday})`);

    }, [operatingFeatures.offSeason, operatingFeatures.season, userInfoRetry]);

    // Helper to format small gathering date
    const formatEventDate = formatEventDateTime;

    // Filter logic for sections
    const nowTime = Date.now();
    const upcomingParties = parties.filter(event => isEventRegistrationAvailable(event, nowTime))
        .sort((a, b) => parseEventDateTime(a.startsAt).getTime() - parseEventDateTime(b.startsAt).getTime());

    const seasonHouseUnavailable = operatingFeatures.season && crewDetail?.seasonHouseActive === false;
    const seasonHouseAvailable = operatingFeatures.season && crewDetail !== null && crewDetail.seasonHouseActive !== false;

    // Plans user has joined or has pending
    const myPlansCount = parties.filter(p => (
        p.currentUserStatus === 'JOINED'
        || p.currentUserStatus === 'PENDING'
        || p.currentUserStatus === 'CONSENT_PENDING'
    )).length;
    const pendingApplication = myApplications.find(app => app.status === 'PENDING');

    const formatApplicationDate = (date: string) => new Intl.DateTimeFormat('ko-KR', {
        year: 'numeric',
        month: 'long',
        day: 'numeric'
    }).format(new Date(date));

    const handleWithdrawApplication = async () => {
        if (!applicationToWithdraw) return;
        setIsWithdrawing(true);
        setWithdrawError('');
        try {
            await withdrawCrewApplication(applicationToWithdraw.application_id);
            setMyApplications(current => current.filter(app => app.application_id !== applicationToWithdraw.application_id));
            setApplicationToWithdraw(null);
        } catch (error) {
            console.error('Failed to withdraw crew application', error);
            setWithdrawError('신청을 철회하지 못했습니다. 잠시 후 다시 시도해 주세요.');
        } finally {
            setIsWithdrawing(false);
        }
    };

    return (
        <div className="flex-1 flex flex-col h-full overflow-hidden bg-[#FAF8F3] relative">
            {/* Content Area */}
            <div data-page-main className="mx-auto w-full max-w-6xl flex-1 overflow-y-auto px-4 pt-5 pb-6 space-y-5 sm:px-6 lg:px-8 lg:pt-6">
                {userInfoFailed && <ErrorState message="내 정보와 크루 상태를 불러오지 못했어요. 연결을 확인하고 다시 시도해 주세요." onRetry={() => setUserInfoRetry(count => count + 1)} />}

                        {operatingFeatures.season && (
                            <section aria-label="휘닉스파크 날씨">
                                <div className="flex items-center justify-between rounded-2xl border border-zinc-200 bg-white px-4 py-3">
                                    <span className="flex items-center gap-3">
                                        <CloudSun className="h-5 w-5 text-sky-600" />
                                        <span>
                                            <span className="block text-xs font-black text-zinc-800">휘닉스파크</span>
                                            <span className="block text-xs text-zinc-600">{currentDate} · {weather?.weatherLabel || (weatherFailed ? '날씨를 불러오지 못했어요' : '날씨 확인 중')}</span>
                                        </span>
                                    </span>
                                    <span className="text-xl font-black text-zinc-800">{weather ? Math.round(weather.temperature) : '--'}°</span>
                                </div>
                                <ResortShortcuts />
                            </section>
                        )}

                {/* Pending applications remain visible without repeating the member's crew name. */}
                {!hasCrew && onOnboardingClick && <div><button type="button" onClick={onOnboardingClick} className="flex min-h-12 w-full items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-left text-sm font-semibold text-[#162660]"><span>가입·크루 진행 상태</span><span className="flex shrink-0 items-center gap-1 text-xs text-slate-500">이어보기<ChevronRight className="h-4 w-4" /></span></button></div>}
                {!hasCrew && pendingApplication && (
                    <div>
                        <div className="overflow-hidden rounded-3xl border border-blue-100 bg-white shadow-sm">
                            <div className="bg-gradient-to-br from-[#162660] to-[#273c83] px-5 py-5 text-white">
                                <div className="mb-4 flex items-center justify-between">
                                    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-2.5 py-1 text-xs font-black text-blue-100">
                                        <Clock3 className="h-3.5 w-3.5" /> 승인 대기 중
                                    </span>
                                    <span className="text-xs font-semibold text-blue-200">{formatApplicationDate(pendingApplication.created_at)} 신청</span>
                                </div>
                                <p className="text-xs font-bold text-blue-200">가입을 기다리는 크루</p>
                                <h2 className="mt-1 text-xl font-black tracking-tight">{pendingApplication.crew_name}</h2>
                                <p className="mt-2 text-xs leading-5 text-blue-100">크루 운영진이 신청을 확인하고 있어요. 승인되면 크루 예약과 파티 기능을 이용할 수 있습니다.</p>
                            </div>
                            {userInfo && <PendingCrewVerificationNotice crewId={pendingApplication.crew_id} user={userInfo} onVerify={onStudentVerificationClick} />}
                            <div className="flex items-center justify-between gap-4 px-5 py-4">
                                <div className="flex min-w-0 items-center gap-2 text-xs font-semibold text-zinc-500">
                                    <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
                                    <span>결과는 승인 후 바로 반영됩니다.</span>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setApplicationToWithdraw(pendingApplication)}
                                    className="shrink-0 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-black text-zinc-600 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                                >
                                    신청 철회
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {!hasCrew && !pendingApplication && (
                    <section>
                        <div className="mb-3">
                            <h2 className="text-base font-black text-zinc-900">시작하기</h2>
                            <p className="mt-0.5 text-xs font-medium text-zinc-500">내게 맞는 방식으로 지금 바로 이용해 보세요.</p>
                        </div>
                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
                            <button type="button" onClick={onSearchClick} className="col-span-2 sm:col-span-1 flex min-h-[152px] sm:min-h-48 items-center justify-between overflow-hidden rounded-3xl bg-[#162660] p-6 text-left text-white shadow-sm transition-transform hover:bg-[#0f1b48] active:scale-[0.99]">
                                <span>
                                    <span className="mb-3 flex h-11 w-11 -rotate-6 items-center justify-center rounded-2xl border border-white/20 bg-white/15 shadow-sm"><Sparkles className="h-5 w-5 text-amber-200" /></span>
                                    <span className="block text-base font-black">크루 가입하기</span>
                                    <span className="mt-1.5 block text-xs font-medium text-blue-100">크루를 찾아 가입 신청하세요.</span>
                                </span>
                                <span className="flex h-11 w-11 rotate-6 items-center justify-center rounded-full bg-white/10"><ChevronRight className="h-5 w-5 text-blue-100" /></span>
                            </button>
                            <button type="button" onClick={onCreateCrewClick} className="min-h-[164px] sm:min-h-48 rounded-3xl border border-sky-100 bg-sky-50 p-5 text-left transition-colors hover:bg-sky-100 active:scale-[0.99]">
                                <span className="mb-4 flex h-11 w-11 rotate-3 items-center justify-center rounded-2xl border border-sky-100 bg-white text-sky-700 shadow-sm"><TentTree className="h-5 w-5" /></span>
                                <span className="block text-base font-black text-zinc-900">크루 만들기</span>
                                <span className="mt-1.5 block text-xs leading-4 font-medium text-zinc-500">새 크루를 등록하고 운영을 시작하세요.</span>
                            </button>
                            {(!operatingFeatures.season || guestSelfBookingEnabled) && <button type="button" onClick={onGuestReservationClick} className="min-h-[164px] sm:min-h-48 rounded-3xl border border-rose-100 bg-rose-50 p-5 text-left transition-colors hover:bg-rose-100 active:scale-[0.99]">
                                <span className="mb-4 flex h-11 w-11 -rotate-3 items-center justify-center rounded-2xl border border-rose-100 bg-white text-rose-500 shadow-sm"><CalendarHeart className="h-5 w-5" /></span>
                                <span className="block text-base font-black text-zinc-900">{operatingFeatures.season ? '게스트 예약하기' : '게스트 이벤트 참여'}</span>
                                <span className="mt-1.5 block text-xs leading-4 font-medium text-zinc-600">{operatingFeatures.season ? '게스트 신청 방법을 확인해 보세요.' : '초대 코드로 이벤트에 참여할 수 있어요.'}</span>
                            </button>}
                        </div>
                    </section>
                )}

                <AnimatePresence>{applicationToWithdraw && (
                    <m.div {...overlayMotion} className="fixed inset-0 z-50 flex items-end justify-center bg-zinc-950/45 p-4 backdrop-blur-[2px] sm:items-center" role="dialog" aria-modal="true" aria-labelledby="withdraw-title">
                        <div className="w-full max-w-sm rounded-3xl bg-white p-5 shadow-2xl">
                            <div className="flex items-start justify-between gap-4">
                                <div>
                                    <p className="text-xs font-black text-red-600">가입 신청 철회</p>
                                    <h2 id="withdraw-title" className="mt-1 text-lg font-black text-zinc-900">{applicationToWithdraw.crew_name} 신청을 철회할까요?</h2>
                                </div>
                                <button type="button" onClick={() => setApplicationToWithdraw(null)} disabled={isWithdrawing} className="rounded-full p-1.5 text-zinc-500 hover:bg-zinc-100" aria-label="닫기">
                                    <X className="h-5 w-5" />
                                </button>
                            </div>
                            <p className="mt-3 text-sm leading-6 text-zinc-500">철회하면 승인 대기 목록에서 사라집니다. 다시 가입하려면 크루를 검색해 새로 신청해야 해요.</p>
                            {withdrawError && <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs font-bold text-red-600">{withdrawError}</p>}
                            <div className="mt-5 flex gap-2">
                                <button type="button" onClick={() => setApplicationToWithdraw(null)} disabled={isWithdrawing} className="flex-1 rounded-xl bg-zinc-100 px-4 py-3 text-sm font-black text-zinc-700 hover:bg-zinc-200 disabled:opacity-50">계속 기다리기</button>
                                <button type="button" onClick={handleWithdrawApplication} disabled={isWithdrawing} className="flex-1 rounded-xl bg-red-600 px-4 py-3 text-sm font-black text-white hover:bg-red-700 disabled:opacity-50">
                                    {isWithdrawing ? '철회 중...' : '신청 철회하기'}
                                </button>
                            </div>
                        </div>
                    </m.div>
                )}</AnimatePresence>

                {hasCrew && (
                    <>
                        {/* PC: 다음 숙박 and 시즌방 예약 on the left, 나의 달력 kept at its phone size on the right like a widget. */}
                        {seasonHouseAvailable && (
                        <div className="space-y-5 lg:grid lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start lg:gap-5 lg:space-y-0">
                        {userInfo?.crew && <div className="lg:col-start-1 lg:row-start-1"><NextStayCard crewId={userInfo.crew.crewId} teachingEnabled={crewDetail?.teachingEnabled === true} onOpenCalendar={onCalendarClick} /></div>}
                        {userInfo?.crew && <div className="lg:col-start-2 lg:row-span-2 lg:row-start-1"><PersonalCalendarPreview crewId={userInfo.crew.crewId} onOpen={onCalendarClick} /></div>}
                            <section className="lg:col-start-1 lg:row-start-2">
                                <button
                                    type="button"
                                    onClick={onMakeReservationClick}
                                    className="flex w-full items-center justify-between rounded-2xl border-0 bg-[#162660] p-4 text-left text-white shadow-sm transition-colors hover:bg-[#0f1b48]"
                                >
                                    <span className="flex min-w-0 items-center gap-3">
                                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10">
                                            <CalendarIcon className="h-5 w-5 text-blue-100" />
                                        </span>
                                        <span className="min-w-0">
                                            <span className="block text-sm font-black">시즌방 예약</span>
                                            <span className="mt-0.5 block truncate text-xs text-blue-100">예약 가능한 날짜와 현황을 확인하세요.</span>
                                        </span>
                                    </span>
                                    <ChevronRight className="h-5 w-5 shrink-0 text-blue-200" />
                                </button>
                            </section>
                        </div>
                        )}
                        {/* New managers rarely recognise the top shield icon, so the home screen names it once more. */}
                        {userInfo && isCrewManagerRole(userInfo.role) && (
                            <section>
                                <button type="button" onClick={onDashboardClick} className="flex w-full items-center justify-between gap-3 rounded-2xl border border-[#162660]/20 bg-white p-4 text-left shadow-sm hover:bg-blue-50/40">
                                    <span className="flex min-w-0 items-center gap-3">
                                        <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#162660] text-white"><ShieldCheck className="h-5 w-5" /></span>
                                        <span className="min-w-0">
                                            <span className="block text-sm font-black text-brand-navy">운영 센터</span>
                                            <span className="mt-0.5 block truncate text-xs text-zinc-500">지금 할 일과 크루 관리를 여기서 시작해요. 위쪽 방패 아이콘도 같은 곳이에요.</span>
                                        </span>
                                    </span>
                                    <ChevronRight className="h-5 w-5 shrink-0 text-zinc-300" />
                                </button>
                            </section>
                        )}
                        {operatingFeatures.offSeason && (
                        <section>
                            <button type="button" onClick={onMyPlansClick} className="flex w-full items-center justify-between gap-3 rounded-2xl border border-zinc-200 bg-white p-4 text-left transition-colors hover:bg-zinc-50">
                                <span className="flex min-w-0 items-center gap-3">
                                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-navy/5"><CalendarHeart className="h-5 w-5 text-brand-navy" /></span>
                                    <span className="min-w-0">
                                        <span className="block text-sm font-black text-brand-navy">내 참여 일정</span>
                                        <span className="mt-0.5 block truncate text-xs text-zinc-500">참여·대기 중인 이벤트를 확인해요.</span>
                                    </span>
                                </span>
                                <ChevronRight className="h-5 w-5 shrink-0 text-zinc-300" />
                            </button>
                        </section>
                        )}

                        {operatingFeatures.offSeason && <section className="space-y-2.5">
                            <div className="flex items-end justify-between gap-3">
                                <div>
                                    <p className="text-xs font-black text-[#162660]">CREW EVENTS</p>
                                    <h2 className="mt-0.5 text-base font-black text-zinc-900">지금 참여할 이벤트</h2>
                                </div>
                                <button
                                    type="button"
                                    onClick={onSeeAllPartiesClick}
                                    className="flex shrink-0 items-center gap-0.5 border-0 bg-transparent text-xs font-black text-[#162660]"
                                >
                                    신청 가능 {upcomingParties.length}개 <ChevronRight className="h-3.5 w-3.5" />
                                </button>
                            </div>

                            {upcomingParties.length > 0 ? (
                                <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm">
                                    {upcomingParties.slice(0, 3).map((event, index) => (
                                        <button
                                            key={event.id}
                                            type="button"
                                            onClick={() => onEventClick(event.id)}
                                            className={`flex w-full items-center gap-3 bg-white px-4 py-3.5 text-left transition-colors hover:bg-zinc-50 ${
                                                index > 0 ? 'border-t border-zinc-100' : 'border-x-0 border-b-0 border-t-0'
                                            }`}
                                        >
                                            <span className="flex w-14 shrink-0 flex-col">
                                                <span className="text-xs font-black text-[#162660]">{getEventActivityLabel(event.activityType)}</span>
                                                <span className="mt-0.5 text-xs font-bold text-zinc-500">{formatEventDate(event.startsAt)}</span>
                                            </span>
                                            <span className="min-w-0 flex-1">
                                                <span className="block truncate text-sm font-black text-zinc-900">{event.title}</span>
                                                <span className="mt-0.5 block truncate text-xs font-medium text-zinc-500">
                                                    {event.locationName || '참가자와 장소 협의'}
                                                </span>
                                            </span>
                                            <span className="shrink-0 text-xs font-black text-zinc-500">{event.joinedCount || 0}/{event.capacityLimited === false ? '제한 없음' : event.capacity}</span>
                                            <ChevronRight className="h-4 w-4 shrink-0 text-zinc-300" />
                                        </button>
                                    ))}
                                </div>
                            ) : (
                                <button
                                    type="button"
                                    onClick={onSeeAllPartiesClick}
                                    className="flex w-full items-center justify-between rounded-2xl border border-dashed border-zinc-300 bg-white/60 px-4 py-4 text-left"
                                >
                                    <span className="flex items-center gap-3">
                                        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-zinc-100 text-zinc-600"><Sparkles className="h-4 w-4" /></span>
                                        <span>
                                            <span className="block text-sm font-black text-zinc-700">현재 신청 가능한 이벤트가 없어요</span>
                                            <span className="mt-0.5 block text-xs text-zinc-500">전체 이벤트와 예정된 모집을 확인할 수 있어요.</span>
                                        </span>
                                    </span>
                                    <ChevronRight className="h-4 w-4 shrink-0 text-zinc-300" />
                                </button>
                            )}
                        </section>}

                        {operatingFeatures.offSeason && myPlansCount > 0 && (
                            <section>
                                <button
                                    type="button"
                                    onClick={onMyPlansClick}
                                    className="flex w-full items-center justify-between rounded-2xl border border-blue-100 bg-blue-50 px-4 py-3 text-left transition-colors hover:bg-blue-100"
                                >
                                    <span className="flex items-center gap-3">
                                        <CalendarHeart className="h-5 w-5 text-[#162660]" />
                                        <span>
                                            <span className="block text-sm font-black text-zinc-900">내 참여 일정</span>
                                            <span className="block text-xs font-medium text-zinc-500">예정된 이벤트 {myPlansCount}개</span>
                                        </span>
                                    </span>
                                    <ChevronRight className="h-4 w-4 text-zinc-400" />
                                </button>
                            </section>
                        )}

                        {seasonHouseUnavailable && (
                            <section>
                                <div className="flex items-center gap-3 rounded-2xl border border-zinc-200 bg-white px-4 py-3.5">
                                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-zinc-100 text-zinc-600">
                                        <LockKeyhole className="h-4 w-4" />
                                    </span>
                                    <span className="min-w-0">
                                        <span className="block text-sm font-black text-zinc-800">현재 시즌방이 오픈되지 않았습니다.</span>
                                        <span className="mt-0.5 block text-xs font-medium text-zinc-500">오픈되면 홈에서 바로 예약할 수 있어요.</span>
                                    </span>
                                </div>
                            </section>
                        )}

                        <section>
                            <h2 className="mb-2.5 text-xs font-black text-zinc-500">바로가기</h2>
                            {(() => {
                                const seasonHouseGuestAvailable = seasonHouseAvailable && crewDetail?.seasonHouseGuestEnabled !== false && guestSelfBookingEnabled;
                                const gridColumns = !seasonHouseAvailable ? 'grid-cols-1' : seasonHouseGuestAvailable ? 'grid-cols-3' : 'grid-cols-2';
                                return (
                            <div className={`grid gap-2 ${gridColumns}`}>
                                {seasonHouseAvailable && (
                                    <button type="button" onClick={onCalendarClick} className="flex min-h-20 flex-col items-center justify-center gap-2 rounded-2xl border border-zinc-200 bg-white px-2 py-3 text-xs font-black text-zinc-700 transition-colors hover:bg-zinc-50">
                                        <CalendarIcon className="h-5 w-5 text-[#162660]" />
                                        <span>나의 달력</span>
                                    </button>
                                )}
                                {seasonHouseGuestAvailable && (
                                    <button type="button" onClick={onGuestReservationClick} className="flex min-h-20 flex-col items-center justify-center gap-2 rounded-2xl border border-zinc-200 bg-white px-2 py-3 text-xs font-black text-zinc-700 transition-colors hover:bg-zinc-50">
                                        <UserPlus className="h-5 w-5 text-[#162660]" />
                                        <span>게스트 초대</span>
                                    </button>
                                )}
                                <button type="button" onClick={onTeamClick} className="flex min-h-20 flex-col items-center justify-center gap-2 rounded-2xl border border-zinc-200 bg-white px-2 py-3 text-xs font-black text-zinc-700 transition-colors hover:bg-zinc-50">
                                    <Users className="h-5 w-5 text-[#162660]" />
                                    <span>나의 크루</span>
                                </button>
                            </div>
                                );
                            })()}
                        </section>
                        {/* Both shortcuts lead to events, which stay hidden until launch. */}
                        {operatingFeatures.offSeason && (
                        <section>
                            <div className="rounded-3xl bg-brand-navy p-5 text-white sm:p-6">
                                <div className="flex items-center justify-between gap-3">
                                    <p className="text-xs font-bold text-blue-200">MY CREW</p>
                                </div>
                                <h2 className="mt-1.5 text-xl font-black leading-snug sm:text-2xl">{userInfo?.crew?.crewName || crewDetail?.crewName || '내 크루'}와 함께하는 오늘</h2>
                                <div className="mt-4 grid grid-cols-2 gap-3">
                                    <m.button type="button" onClick={onMyPlansClick} whileTap={tapPress} className="min-h-16 rounded-2xl bg-white/10 p-3 text-left transition-colors hover:bg-white/15"><KpiStat value={myPlansCount} label="내 참여·대기 일정" valueClassName="text-2xl font-black text-white" labelClassName="text-xs text-blue-100" /></m.button>
                                    <m.button type="button" onClick={onSeeAllPartiesClick} whileTap={tapPress} className="min-h-16 rounded-2xl bg-white/10 p-3 text-left transition-colors hover:bg-white/15"><KpiStat value={upcomingParties.length} label="지금 신청 가능한 이벤트" valueClassName="text-2xl font-black text-white" labelClassName="text-xs text-blue-100" /></m.button>
                                </div>
                            </div>
                        </section>
                        )}


                    </>
                )}
            </div>
        </div>
    );
}

import { LEGAL_CONTACT_EMAIL } from '../content/legalDocuments';
import { Button } from '../components/Button';
import { CalendarDays, ChevronLeftIcon, ChevronRightIcon, Crown, GraduationCap, LayoutDashboard, UsersRound } from 'lucide-react';
import { useEffect, useState } from 'react';
import { getCrewInfo } from '../services/crew';
import { getUserInfo } from '../services/user';
import { CrewDetail as CrewDetailType } from '@boardbuddy/shared/types/api';
import { isCrewManagerRole } from '@boardbuddy/shared/constants/crewRole';
import { ErrorState, LoadingState } from '../components/LoadState';


interface CrewDetailProps {
    onBack: () => void;
    onCalendarClick: () => void;
    onMemberClick: () => void;
    onSettingsClick?: () => void;
    onOpenOperations?: () => void;
    onPassesClick?: () => void;
    onSeasonMatrixClick?: () => void;
    seasonAvailable: boolean;
}

// Navigation panels on this screen share one look so each reads as a tappable row.
const crewNavPanel = 'mt-4 flex min-h-16 w-full items-center justify-between gap-3 rounded-2xl border bg-white px-5 py-4 text-left transition-colors hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#162660] dark:bg-zinc-900 dark:hover:bg-zinc-800';

export default function CrewDetail({ onBack, onCalendarClick, onMemberClick, onOpenOperations }: CrewDetailProps) {
    const [crewInfo, setCrewInfo] = useState<CrewDetailType | null>(null);
    const [loading, setLoading] = useState(true);
    const [isManager, setIsManager] = useState(false);
    const [loadError, setLoadError] = useState(false);
    const [reloadKey, setReloadKey] = useState(0);

    useEffect(() => {
        const fetchData = async () => {
            setLoading(true);
            setLoadError(false);
            try {
                // 1. Get User Info
                const userData = await getUserInfo();

                // 2. Extract Crew Info from User Data
                if (userData.crew) {
                    const crewId = userData.crew.crewId;

                    const crewData = await getCrewInfo(crewId);
                    setCrewInfo(crewData);
                    setIsManager(isCrewManagerRole(userData.role));
                } else {
                    console.warn('User does not belong to a crew.');
                }
            } catch (err: unknown) {
                console.error('Failed to fetch data:', err);
                setLoadError(true);
            } finally {
                setLoading(false);
            }
        };

        fetchData();
    }, [reloadKey]);

    if (loading) {
        return <div className="flex-1 h-full bg-[#FAF8F3] px-4 py-6"><LoadingState label="크루 정보를 불러오는 중" cards={2} /></div>;
    }

    if (loadError) {
        return (
            <div className="flex-1 flex flex-col items-center justify-center gap-4 h-full bg-[#FAF8F3] px-6">
                <ErrorState message="크루 정보를 불러오지 못했어요. 연결을 확인하고 다시 시도해 주세요." onRetry={() => setReloadKey(key => key + 1)} className="w-full max-w-sm" />
                <Button variant="ghost" onClick={onBack}>돌아가기</Button>
            </div>
        );
    }

    if (!crewInfo) {
        // Fallback if no crew info found (e.g. user not in crew)
        return (
            <div className="flex-1 flex flex-col items-center justify-center h-full bg-white dark:bg-zinc-950">
                <p className="text-zinc-600">크루 정보를 찾을 수 없습니다.</p>
                <Button variant="ghost" onClick={onBack} className="mt-4">
                    돌아가기
                </Button>
            </div>
        );
    }

    return (
        <div className="flex-1 flex flex-col h-full overflow-hidden bg-[#FAF8F3] dark:bg-zinc-950">
            {/* Header */}
            {/* Equal side columns centre the title without transforms or :has(), so older phone browsers centre it too. */}
            <header className="relative grid grid-cols-[3rem_minmax(0,1fr)_3rem] items-center border-b border-zinc-100 bg-white px-4 py-3 dark:border-zinc-800 dark:bg-zinc-950">
                <Button variant="ghost" onClick={onBack} aria-label="뒤로 가기" className="-ml-2 justify-self-start text-zinc-900 dark:text-zinc-100">
                    <ChevronLeftIcon className="w-6 h-6" />
                </Button>
                <h1 className="truncate text-center text-lg font-black text-zinc-900 dark:text-zinc-100">나의 크루</h1>
                <span aria-hidden="true" />
            </header>

            <div data-page-main className="flex-1 overflow-y-auto px-5 pt-6 pb-[120px] sm:px-8 sm:pt-8">
                <div className="mx-auto w-full max-w-3xl">

                    {/* Main Card */}
                    <section aria-labelledby="crew-name" className="overflow-hidden rounded-[28px] border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
                        <div className="flex items-start gap-4 bg-[#162660] px-6 py-7 sm:gap-5 sm:px-8 sm:py-8">
                            {crewInfo.profile_image_url ? (
                                <img src={crewInfo.profile_image_url} alt="" className="h-16 w-16 shrink-0 rounded-2xl border border-white/20 object-cover sm:h-20 sm:w-20" />
                            ) : (
                                <div aria-hidden="true" className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-white/20 bg-white/10 text-3xl font-black text-white sm:h-20 sm:w-20 sm:text-4xl">
                                    {Array.from(crewInfo.name.trim())[0] || <UsersRound className="h-8 w-8" />}
                                </div>
                            )}

                            <div className="min-w-0 flex-1">
                                {crewInfo.univ && <p className="mb-2 flex items-start gap-1.5 text-xs font-semibold leading-5 text-blue-100">
                                    <GraduationCap className="mt-0.5 h-4 w-4 shrink-0" />
                                    <span className="break-keep [overflow-wrap:anywhere]">{crewInfo.univ}</span>
                                </p>}
                                <h2 id="crew-name" className="break-keep text-xl font-black leading-tight tracking-tight text-white [overflow-wrap:anywhere] sm:text-2xl">{crewInfo.name}</h2>
                            </div>
                        </div>

                        {/* Stats Row */}
                        <div className="grid grid-cols-2 divide-x divide-zinc-100 dark:divide-zinc-800">
                            <div className="min-w-0 px-5 py-5 sm:px-8">
                                <p className="flex items-center gap-1.5 text-xs font-semibold text-zinc-500 dark:text-zinc-400"><Crown className="h-4 w-4" />크루장</p>
                                <p className="mt-2 break-keep text-base font-bold leading-6 text-zinc-900 [overflow-wrap:anywhere] dark:text-zinc-100">{crewInfo.president_name || '미지정'}</p>
                            </div>
                            <button
                                type="button"
                                onClick={onMemberClick}
                                disabled={crewInfo.unmanaged}
                                aria-label={crewInfo.unmanaged ? undefined : `멤버 ${crewInfo.member_count}명 보기`}
                                className="min-w-0 px-5 py-5 text-left transition-colors hover:bg-zinc-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#162660] dark:hover:bg-zinc-800 sm:px-8"
                            >
                                <span className="flex items-center gap-1.5 text-xs font-semibold text-zinc-500 dark:text-zinc-400"><UsersRound className="h-4 w-4" />멤버</span>
                                <span className="mt-2 flex items-center justify-between gap-2 text-zinc-900 dark:text-zinc-100">
                                    <span className="text-xl font-black leading-6 tabular-nums">{crewInfo.member_count}<span className="ml-1 text-sm font-semibold">명</span></span>
                                    {!crewInfo.unmanaged && <ChevronRightIcon className="h-4 w-4 shrink-0 text-zinc-400" />}
                                </span>
                            </button>
                        </div>
                    </section>

                    {crewInfo.unmanaged && (
                        <section className="mt-4 rounded-2xl border border-blue-100 bg-blue-50 p-5 text-[#162660]">
                            <h2 className="font-black">아직 크루 운영 전이에요</h2>
                            <p className="mt-2 text-sm leading-6">지금도 멤버로 이벤트에 신청할 수 있어요. 크루장이라면 도입 문의를 보내 주세요. 운영자가 소속과 역할을 확인하면 기존 멤버와 함께 운영을 시작할 수 있어요.</p>
                            <a className="mt-3 inline-flex min-h-11 items-center rounded-xl bg-[#162660] px-4 text-sm font-bold text-white"
                                href={`mailto:${LEGAL_CONTACT_EMAIL}?subject=${encodeURIComponent(crewInfo.name + ' 크루 도입 문의')}`}>
                                크루 도입 문의
                            </a>
                        </section>
                    )}

                    {isManager && onOpenOperations && (
                        <button type="button" onClick={onOpenOperations} className={`${crewNavPanel} border-[#162660]/20`}>
                            <span className="flex min-w-0 items-center gap-3">
                                <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#162660] text-white"><LayoutDashboard className="h-5 w-5" /></span>
                                <span className="font-bold text-[#162660] dark:text-blue-200">운영 센터로 이동</span>
                            </span>
                            <ChevronRightIcon aria-hidden="true" className="h-5 w-5 shrink-0 text-[#162660] dark:text-blue-200" />
                        </button>
                    )}

                    {/* Calendar remains readable while new reservations are held. */}
                    {!crewInfo.unmanaged && (
                        <>
                            <button type="button" onClick={onCalendarClick} className={`${crewNavPanel} mb-4 border-zinc-200 dark:border-zinc-800`}>
                                <span className="flex min-w-0 items-center gap-3">
                                    <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"><CalendarDays className="h-5 w-5" /></span>
                                    <span className="font-bold text-zinc-800 dark:text-zinc-100">크루 달력</span>
                                </span>
                                <span className="flex items-center gap-1 text-zinc-600 dark:text-zinc-400">
                                    <span className="text-sm font-medium">확인하기</span>
                                    <ChevronRightIcon aria-hidden="true" className="h-5 w-5" />
                                </span>
                            </button>


                        </>
                    )}

                </div>
            </div>

        </div >
    );
}

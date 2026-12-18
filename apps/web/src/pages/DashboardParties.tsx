import { useState, useEffect } from 'react';
import { formatEventDateTime } from '@boardbuddy/shared/lib/eventDateTime';
import { Button } from '../components/Button';
import { IncomingEventCrewInvitations } from '../components/event/IncomingEventCrewInvitations';
import { listDashboardParties, updateEvent, deleteEvent } from '../services/event';
import { Event } from '@boardbuddy/shared/types/api';
import { ChevronLeft, Plus, Edit2, Play, Power, Trash2, Users, ShieldAlert } from 'lucide-react';
import { getApiErrorStatus } from '@boardbuddy/shared/lib/apiError';
import { PlanningModeBadge } from '../components/event/PlanningModeBadge';
import { eventStatusLabel, joinPolicyLabel, visibilityTypeLabel } from '@boardbuddy/shared/constants/displayLabels';
import { LoadingState } from '../components/LoadState';

interface DashboardPartiesProps {
    onCreateEventClick: () => void;
    onEditEventClick: (eventId: number) => void;
    onViewDetailClick: (eventId: number) => void;
    /** Back to 운영 센터 on phones; the PC sidebar covers it there. */
    onBack: () => void;
    onGroupsClick: () => void;
    canCreate?: boolean;
    /** On PC the app sidebar already provides the way back to 운영 센터. */
    inDesktopShell?: boolean;
}

export default function DashboardParties({
    onCreateEventClick,
    onEditEventClick,
    onViewDetailClick,
    onBack,
    inDesktopShell = false,
    onGroupsClick,
    canCreate = true
}: DashboardPartiesProps) {
    const [parties, setParties] = useState<Event[]>([]);
    const [loading, setLoading] = useState(true);
    const [actionLoadingId, setActionLoadingId] = useState<number | null>(null);

    const fetchManagedParties = async () => {
        try {
            setLoading(true);
            const data = await listDashboardParties();
            setParties(data);
        } catch (error) {
            console.error('Failed to fetch dashboard parties:', error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchManagedParties();
    }, []);

    const handleOpenRegistration = async (eventId: number) => {
        try {
            setActionLoadingId(eventId);
            await updateEvent(eventId, { status: 'OPEN' });
            alert('이벤트가 오픈되었습니다! 일반 멤버들의 참여 신청을 받습니다.');
            fetchManagedParties();
        } catch (error) {
            console.error('Failed to open registration:', error);
            alert('이벤트 오픈 처리에 실패했습니다.');
        } finally {
            setActionLoadingId(null);
        }
    };

    const handleCloseRegistration = async (eventId: number) => {
        try {
            setActionLoadingId(eventId);
            await updateEvent(eventId, { status: 'CLOSED' });
            alert('이벤트 모집이 마감되었습니다.');
            fetchManagedParties();
        } catch (error) {
            console.error('Failed to close registration:', error);
            alert('이벤트 마감 처리에 실패했습니다.');
        } finally {
            setActionLoadingId(null);
        }
    };

    const handleDelete = async (eventId: number) => {
        const confirmDelete = window.confirm('정말 이 이벤트를 삭제하시겠습니까? 삭제된 정보는 복구할 수 없습니다.');
        if (!confirmDelete) return;

        try {
            setActionLoadingId(eventId);
            await deleteEvent(eventId);
            alert('이벤트가 성공적으로 삭제되었습니다.');
            fetchManagedParties();
        } catch (error: unknown) {
            console.error('Failed to delete event:', error);
            if (getApiErrorStatus(error) === 403) {
                alert('이 이벤트를 관리할 권한이 없습니다.');
            } else {
                alert('이벤트 삭제에 실패했습니다.');
            }
        } finally {
            setActionLoadingId(null);
        }
    };

    const formatDate = formatEventDateTime;

    const getStatusStyle = (status: string) => {
        switch (status) {
            case 'DRAFT':
                return 'bg-amber-50 text-amber-700 border-amber-200 font-bold';
            case 'OPEN':
                return 'bg-emerald-50 text-emerald-700 border-emerald-200 font-bold';
            case 'CLOSED':
                return 'bg-zinc-50 text-zinc-500 border-zinc-200 font-medium';
            case 'CANCELLED':
                return 'bg-red-50 text-red-600 border-red-200 font-medium';
            default:
                return 'bg-zinc-100 text-zinc-800 border-zinc-200';
        }
    };

    return (
        <div className="flex-1 flex flex-col h-full bg-[#FAF8F3] overflow-hidden">
            {/* Top Desktop Navigation */}
            <header className="bg-white border-b border-zinc-100 px-4 py-3 flex flex-wrap items-center gap-3 sm:px-6 sm:py-4">
                <div className="flex min-w-0 basis-full items-center gap-3 sm:basis-auto sm:gap-6">
                    {!inDesktopShell && (
                        <button
                            type="button"
                            onClick={onBack}
                            aria-label="운영 센터로 돌아가기"
                            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
                        >
                            <ChevronLeft aria-hidden="true" className="h-5 w-5" />
                        </button>
                    )}
                    <h1 className="text-lg font-black text-zinc-900 whitespace-nowrap">이벤트 관리</h1>
                </div>
                    {/* On phones the title has the first row; the tab toggle (as wide as its two tabs) and the create button share the second. */}
                    <div>
                    <nav aria-label="이벤트 운영 메뉴" className="flex w-fit gap-1 bg-zinc-100 p-1 rounded-full text-xs font-bold">
                        <button
                            type="button"
                            aria-current="page"
                            className="px-4 py-1.5 rounded-full bg-[#162660] text-white border-none shadow-sm cursor-default"
                        >
                            이벤트 관리
                        </button>
                        {parties.some(event => event.organizerGroupId != null) && (
                            <button
                                onClick={onGroupsClick}
                                className="px-4 py-1.5 rounded-full text-zinc-600 hover:text-zinc-800 bg-transparent border-none cursor-pointer font-bold"
                            >
                                그룹 관리
                            </button>
                        )}
                    </nav>
                    </div>
                <div className="ml-auto flex items-center gap-2">
                    <Button
                        variant="primary"
                        onClick={onCreateEventClick}
                        disabled={!canCreate}
                        className="h-9 min-h-0 px-3 text-sm bg-[#162660] hover:bg-[#1e3a8a] text-white border-none rounded-full font-bold flex items-center gap-1 shadow-sm sm:h-10 sm:px-4"
                    >
                        <Plus aria-hidden="true" className="w-4 h-4" />
                        <span className="sm:hidden">새 이벤트</span>
                        <span className="hidden sm:inline">새 이벤트 만들기</span>
                    </Button>
                </div>
            </header>

            {/* Main Content Area */}
            <div data-page-main className="flex-1 overflow-y-auto p-4 sm:p-6 max-w-7xl w-full mx-auto">
                <IncomingEventCrewInvitations onAccept={onViewDetailClick} />
                {loading ? (
                    <LoadingState label="이벤트 관리 데이터를 가져오는 중" className="py-6" />
                ) : parties.length === 0 ? (
                    <div className="bg-white border border-zinc-100 rounded-3xl p-6 sm:p-10 text-center text-zinc-500 shadow-sm flex flex-col items-center justify-center max-w-2xl mx-auto mt-6">
                        <ShieldAlert className="w-16 h-16 stroke-[1.2] mb-3 text-zinc-300" />
                        <h2 className="text-xl font-bold text-zinc-900 mb-1">관리 중인 이벤트가 없습니다</h2>
                        <p className="text-sm max-w-md mt-1 mb-6">
                            관리 중인 이벤트가 목록에 표시됩니다.
                        </p>
                        <Button
                            variant="primary"
                            onClick={onCreateEventClick}
                        disabled={!canCreate}
                            className="bg-[#162660] rounded-full font-bold px-6"
                        >
                            첫 번째 이벤트 개설하기
                        </Button>
                    </div>
                ) : (
                    <div className="md:bg-white md:border md:border-zinc-100 md:rounded-3xl md:shadow-sm md:overflow-hidden">
                        {/* Table layout for Desktop */}
                        <div className="overflow-x-auto">
                            <table className="participant-table is-ruled w-full text-left border-collapse">
                                <thead>
                                    <tr className="bg-zinc-50 border-b border-zinc-100 text-xs text-zinc-600 font-bold uppercase tracking-wider">
                                        <th className="px-6 py-4">이벤트 / 주최</th>
                                        <th className="px-6 py-4">상태</th>
                                        <th className="px-6 py-4">시작 일시</th>
                                        <th className="px-6 py-4">공개 / 신청 정책</th>
                                        <th className="px-6 py-4">참여 / 정원</th>
                                        <th className="px-6 py-4 text-right">관리</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-zinc-50 text-sm text-zinc-700">
                                    {parties.map(event => {
                                        const isDraft = event.status === 'DRAFT';
                                        const isOpen = event.status === 'OPEN';
                                        const isDisabled = actionLoadingId === event.id;

                                        return (
                                            <tr key={event.id} className="bg-white hover:bg-zinc-50/50 transition-colors md:bg-transparent">
                                                <td data-label="이벤트 / 주최" className="md:px-6 md:py-4.5">
                                                    <div>
                                                    <div className="font-bold text-zinc-900 hover:text-[#162660] cursor-pointer" onClick={() => onViewDetailClick(event.id)}>
                                                        {event.title}
                                                    </div>
                                                    <div className="text-xs text-zinc-500 font-medium mt-1">
                                                        {event.organizerGroupName
                                                            || (event.coHostCrewName
                                                                ? `${event.hostCrewName} × ${event.coHostCrewName}`
                                                                : event.hostCrewName)}
                                                    </div>
                                                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                                                        <PlanningModeBadge mode={event.planningMode} compact />
                                                        {event.coHostCrewName && (
                                                            <span className="inline-flex items-center rounded-full bg-blue-50 px-2 py-0.5 text-xs font-bold text-[#162660]">
                                                                공동 운영
                                                            </span>
                                                        )}
                                                        {event.allowNonMemberApplications && (
                                                            <span className="inline-flex items-center rounded-full bg-amber-50 px-2 py-0.5 text-xs font-bold text-amber-800">
                                                                비회원 허용
                                                            </span>
                                                        )}
                                                    </div>
                                                    </div>
                                                </td>
                                                <td data-label="상태" className="md:px-6 md:py-4.5">
                                                    <span className={`inline-flex w-fit items-center whitespace-nowrap px-2.5 py-0.5 rounded-full text-xs border ${getStatusStyle(event.status)}`}>
                                                        {eventStatusLabel[event.status]}
                                                    </span>
                                                </td>
                                                <td data-label="일정" className="md:px-6 md:py-4.5 font-medium text-zinc-500">
                                                    {formatDate(event.startsAt)}
                                                </td>
                                                <td data-label="공개 / 신청" className="md:px-6 md:py-4.5">
                                                    <div>
                                                        <div className="font-semibold text-zinc-800">{visibilityTypeLabel[event.visibilityType]}</div>
                                                        <div className="text-xs text-zinc-500 font-medium mt-0.5">{joinPolicyLabel[event.joinPolicy]}</div>
                                                    </div>
                                                </td>
                                                <td data-label="참가 인원" className="md:px-6 md:py-4.5">
                                                    <div className="flex items-center gap-2 font-bold text-zinc-800">
                                                        <Users className="w-4 h-4 text-zinc-400" />
                                                        <span>{event.joinedCount || 0} / {event.capacityLimited === false ? '제한 없음' : event.capacity} 명</span>
                                                    </div>
                                                </td>
                                                <td data-label="관리" className="md:px-6 md:py-4.5 md:text-right">
                                                    <div className="flex flex-wrap items-center justify-start gap-1.5 md:justify-end">
                                                        {/* Quick status transitions */}
                                                        {isDraft && (
                                                            <Button
                                                                variant="outline"
                                                                size="small"
                                                                onClick={() => handleOpenRegistration(event.id)}
                                                                disabled={isDisabled}
                                                                className="h-8 min-h-0 px-3 border-emerald-200 text-emerald-700 hover:bg-emerald-50 rounded-full font-bold text-xs"
                                                            >
                                                                <Play aria-hidden="true" className="w-3.5 h-3.5" />오픈
                                                            </Button>
                                                        )}
                                                        {isOpen && (
                                                            <Button
                                                                variant="outline"
                                                                size="small"
                                                                onClick={() => handleCloseRegistration(event.id)}
                                                                disabled={isDisabled}
                                                                className="h-8 min-h-0 px-3 border-zinc-200 text-zinc-500 hover:bg-zinc-100 rounded-full font-semibold text-xs"
                                                            >
                                                                <Power aria-hidden="true" className="w-3.5 h-3.5" />마감
                                                            </Button>
                                                        )}

                                                        <Button
                                                            variant="outline"
                                                            size="small"
                                                            onClick={() => onViewDetailClick(event.id)}
                                                            className="h-8 min-h-0 px-3 border-zinc-200 text-zinc-700 hover:bg-zinc-100 rounded-full font-semibold text-xs"
                                                        >
                                                            상세
                                                        </Button>

                                                        <Button
                                                            variant="outline"
                                                            size="small"
                                                            onClick={() => onEditEventClick(event.id)}
                                                            disabled={isDisabled}
                                                            aria-label="이벤트 수정"
                                                            className="h-8 w-8 min-h-0 p-0 border-zinc-200 text-zinc-700 hover:bg-zinc-100 rounded-full"
                                                        >
                                                            <Edit2 aria-hidden="true" className="w-3.5 h-3.5" />
                                                        </Button>

                                                        <Button
                                                            variant="ghost"
                                                            size="small"
                                                            onClick={() => handleDelete(event.id)}
                                                            aria-label="이벤트 삭제"
                                                            disabled={isDisabled}
                                                            className="h-8 w-8 min-h-0 p-0 text-red-500 hover:bg-red-50 hover:text-red-700 rounded-full"
                                                        >
                                                            <Trash2 aria-hidden="true" className="w-4 h-4" />
                                                        </Button>
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}

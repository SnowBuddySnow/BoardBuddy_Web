import { overlayMotion, dialogMotion } from '../lib/motion';
import { m, AnimatePresence } from 'motion/react';
import { useState, useEffect } from 'react';
import { Button } from '../components/Button';
import { acceptOrganizerGroupInvitation, createOrganizerGroup, declineOrganizerGroupInvitation, listMyOrganizerGroupInvitations, listOrganizerGroups } from '../services/organizerGroup';
import { OrganizerGroup, OrganizerGroupInvitation } from '../types/api';
import { Users, ArrowRight, ShieldAlert, Award, Check, Home, Mail, Plus, X } from 'lucide-react';
import boardBuddyLogo from '../assets/boardbuddy-logo.png';
import { eventGroupRoleLabel } from '../constants/displayLabels';
import { ErrorState, LoadingState } from '../components/LoadState';

interface DashboardGroupsProps {
    canCreate: boolean;
    onBackToHomeClick: () => void;
    onPartiesClick: () => void;
    onViewGroupDetailClick: (groupId: number) => void;
    /** On PC the app sidebar already provides the logo and the way home. */
    inDesktopShell?: boolean;
}

export default function DashboardGroups({
    canCreate,
    onBackToHomeClick,
    onPartiesClick,
    onViewGroupDetailClick,
    inDesktopShell = false,
}: DashboardGroupsProps) {
    const [groups, setGroups] = useState<OrganizerGroup[]>([]);
    const [invitations, setInvitations] = useState<OrganizerGroupInvitation[]>([]);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState(false);
    const [isCreateOpen, setIsCreateOpen] = useState(false);
    const [newGroupName, setNewGroupName] = useState('');
    const [actionLoading, setActionLoading] = useState(false);

    const fetchGroups = async () => {
        try {
            setLoading(true);
            setLoadError(false);
            const [data, pendingInvitations] = await Promise.all([
                listOrganizerGroups(),
                listMyOrganizerGroupInvitations(),
            ]);
            setGroups(data);
            setInvitations(pendingInvitations);
        } catch (error) {
            console.error('Failed to fetch organizer groups:', error);
            setLoadError(true);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchGroups();
    }, []);

    const handleCreateGroup = async (event: React.FormEvent) => {
        event.preventDefault();
        if (!newGroupName.trim()) return;
        try {
            setActionLoading(true);
            const created = await createOrganizerGroup(newGroupName.trim());
            setGroups(current => [...current, created]);
            setNewGroupName('');
            setIsCreateOpen(false);
        } catch (error) {
            console.error('Failed to create organizer group:', error);
            alert('활성 크루 운영진만 호스트 그룹을 만들 수 있습니다.');
        } finally {
            setActionLoading(false);
        }
    };

    const handleInvitation = async (invitationId: number, accept: boolean) => {
        try {
            setActionLoading(true);
            if (accept) {
                await acceptOrganizerGroupInvitation(invitationId);
            } else {
                await declineOrganizerGroupInvitation(invitationId);
            }
            await fetchGroups();
        } catch (error) {
            console.error('Failed to respond to organizer group invitation:', error);
            alert('초대 응답에 실패했습니다. 현재 크루 운영진 권한을 확인해 주세요.');
        } finally {
            setActionLoading(false);
        }
    };

    return (
        <div className="flex-1 flex flex-col h-full bg-[#FAF8F3] overflow-hidden">
            {/* Top Desktop Navigation */}
            <header className="bg-white border-b border-zinc-100 px-4 py-3 flex flex-wrap items-center gap-3 sm:px-6 sm:py-4">
                <div className="flex min-w-0 items-center gap-3 sm:gap-6">
                    {!inDesktopShell && <><img src={boardBuddyLogo} alt="BoardBuddy" className="h-8 w-32 object-cover object-center" /><span aria-hidden="true" className="h-4 w-px bg-zinc-200"></span></>}
                    <h1 className="text-lg font-black text-zinc-900 whitespace-nowrap">호스트 그룹</h1>
                </div>
                    <nav aria-label="이벤트 운영 메뉴" className="order-last flex w-fit gap-1 bg-zinc-100 p-1 rounded-full text-xs font-bold shrink-0 basis-full sm:order-none sm:basis-auto">
                        <button
                            type="button"
                            onClick={onPartiesClick}
                            className="px-4 py-1.5 rounded-full text-zinc-600 hover:text-zinc-800 bg-transparent border-none cursor-pointer font-bold"
                        >
                            이벤트 관리
                        </button>
                        <button
                            type="button"
                            aria-current="page"
                            className="px-4 py-1.5 rounded-full bg-[#162660] text-white border-none shadow-sm cursor-default"
                        >
                            <Users aria-hidden="true" className="w-3.5 h-3.5 inline mr-1" /> 그룹 관리
                        </button>
                    </nav>
                <div className="ml-auto flex items-center gap-2">
                    {!inDesktopShell && <Button
                        variant="outline"
                        onClick={onBackToHomeClick}
                        aria-label="홈으로"
                        title="홈으로"
                        className="h-10 w-10 min-h-0 rounded-full border-zinc-200 p-0 text-zinc-600 hover:bg-zinc-50"
                    >
                        <Home aria-hidden="true" className="w-5 h-5" />
                    </Button>}
                    {canCreate && (
                        <Button
                            variant="primary"
                            onClick={() => setIsCreateOpen(true)}
                            aria-label="그룹 만들기"
                            title="그룹 만들기"
                            className="h-10 w-10 min-h-0 p-0 bg-[#162660] hover:bg-[#1e3a8a] text-white border-none rounded-full font-bold flex items-center gap-1.5 shadow-sm sm:w-auto sm:px-4"
                        >
                            <Plus aria-hidden="true" className="w-5 h-5 sm:w-4 sm:h-4" />
                            <span className="hidden sm:inline">그룹 만들기</span>
                        </Button>
                    )}
                </div>
            </header>

            {/* Main Content Area */}
            <div data-page-main className="flex-1 overflow-y-auto p-4 sm:p-6 max-w-7xl w-full mx-auto">
                <div className="flex flex-col gap-6">
                    {invitations.length > 0 && (
                        <section className="border-y border-zinc-200 bg-white px-5 py-4 space-y-3">
                            <div className="flex items-center gap-2">
                                <Mail className="w-4 h-4 text-[#162660]" />
                                <h2 className="text-sm font-bold text-zinc-900">받은 호스트 그룹 초대</h2>
                            </div>
                            {invitations.map(invitation => (
                                <div key={invitation.id} className="flex items-center justify-between gap-4 text-sm">
                                    <div className="min-w-0">
                                        <p className="font-bold text-zinc-800 truncate">{invitation.groupName}</p>
                                        <p className="text-xs text-zinc-500">{invitation.invitedCrewName} · {eventGroupRoleLabel[invitation.proposedRole]}</p>
                                    </div>
                                    <div className="flex items-center gap-2 shrink-0">
                                        <button
                                            onClick={() => handleInvitation(invitation.id, false)}
                                            disabled={actionLoading}
                                            className="w-8 h-8 border border-zinc-200 rounded-full flex items-center justify-center text-zinc-500 hover:bg-zinc-50"
                                            title="초대 거절"
                                        >
                                            <X className="w-4 h-4" />
                                        </button>
                                        <button
                                            onClick={() => handleInvitation(invitation.id, true)}
                                            disabled={actionLoading}
                                            className="w-8 h-8 border border-emerald-200 bg-emerald-50 rounded-full flex items-center justify-center text-emerald-700 hover:bg-emerald-100"
                                            title="초대 수락"
                                        >
                                            <Check className="w-4 h-4" />
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </section>
                    )}
                    <div>
                        <h2 className="text-lg font-black text-zinc-950 lg:text-xl">호스트 그룹 설정</h2>
                        <p className="text-sm text-zinc-500 mt-1">접근 가능한 호스트 그룹입니다. 내 역할은 각 그룹의 멤버 목록에서 확인하세요.</p>
                    </div>

                    {loading ? (
                        <LoadingState label="그룹 정보를 가져오는 중" className="py-6" />
                    ) : loadError ? (
                        <ErrorState message="호스트 그룹을 불러오지 못했어요. 연결을 확인하고 다시 시도해 주세요." onRetry={() => void fetchGroups()} className="mx-auto mt-12 max-w-2xl" />
                    ) : groups.length === 0 ? (
                        <div className="bg-white border border-zinc-100 rounded-3xl p-6 sm:p-10 text-center text-zinc-600 shadow-sm flex flex-col items-center justify-center max-w-2xl mx-auto mt-6">
                            <ShieldAlert className="w-16 h-16 stroke-[1.2] mb-3 text-zinc-300" />
                            <h2 className="text-xl font-bold text-zinc-900 mb-1">가입된 그룹이 없습니다</h2>
                            <p className="text-sm max-w-md mt-1 mb-6">
                                현재 이벤트를 생성하거나 멤버 관리를 수행할 수 있는 권한 그룹이 존재하지 않습니다.
                            </p>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                            {groups.map((group) => {
                                return (
                                    <div 
                                        key={group.id} 
                                        className="bg-white border border-zinc-100 rounded-3xl p-6 shadow-sm hover:shadow-md hover:border-zinc-200/80 transition-all flex flex-col justify-between gap-4"
                                    >
                                        <div className="space-y-3">
                                            <div className="flex items-center justify-between">
                                                <div className="p-2 bg-zinc-50 rounded-2xl border border-zinc-100/60 w-max text-[#162660]">
                                                    <Users className="w-5 h-5" />
                                                </div>
                                                <span className="text-xs font-black px-2.5 py-1 rounded-full bg-zinc-50 text-zinc-600 border border-zinc-200">
                                                    호스트 그룹
                                                </span>
                                            </div>
                                            <div>
                                                <h3 className="text-base font-bold text-zinc-900 leading-snug">{group.name}</h3>
                                                <p className="text-xs text-zinc-500 mt-1">그룹 ID: #{group.id}</p>
                                            </div>
                                        </div>
                                        
                                        <div className="border-t border-zinc-50 pt-4 flex items-center justify-between">
                                            <div className="flex items-center gap-1 text-xs font-bold text-zinc-500">
                                                <Award className="w-3.5 h-3.5 text-zinc-400" />
                                                <span>멤버별 권한 확인</span>
                                            </div>
                                            <Button 
                                                variant="ghost" 
                                                onClick={() => onViewGroupDetailClick(group.id)}
                                                className="text-[#162660] hover:bg-zinc-50 hover:text-blue-900 font-bold text-xs flex items-center gap-1 px-3 py-1.5 rounded-full"
                                            >
                                                <span>그룹 상세</span>
                                                <ArrowRight className="w-3.5 h-3.5" />
                                            </Button>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            </div>

            <AnimatePresence>{canCreate && isCreateOpen && (
                <m.div {...overlayMotion} className="fixed inset-0 bg-black/30 z-[9999] flex items-center justify-center p-4">
                    <m.form {...dialogMotion} onSubmit={handleCreateGroup} className="bg-white border border-zinc-200 rounded-2xl w-full max-w-md p-6 shadow-2xl space-y-5">
                        <div className="flex items-center justify-between">
                            <h2 className="text-base font-bold text-zinc-900">호스트 그룹 만들기</h2>
                            <button type="button" onClick={() => setIsCreateOpen(false)} className="p-1 text-zinc-500 hover:text-zinc-700" title="닫기">
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                        <div className="space-y-1.5">
                            <label className="text-xs font-bold text-zinc-500">그룹 이름</label>
                            <input
                                value={newGroupName}
                                onChange={event => setNewGroupName(event.target.value)}
                                maxLength={100}
                                required
                                placeholder="예: 수도권 연합 호스트"
                                className="w-full px-4 py-2.5 border border-zinc-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#162660]/20"
                            />
                        </div>
                        <Button type="submit" disabled={actionLoading} className="w-full bg-[#162660] text-white border-none rounded-xl h-11 font-bold">
                            만들기
                        </Button>
                    </m.form>
                </m.div>
            )}</AnimatePresence>
        </div>
    );
}

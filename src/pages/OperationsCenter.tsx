import { CalendarDays, ChevronRight, Map, Settings, Sparkles, Ticket, UsersRound, ShieldCheck } from 'lucide-react';
import type { OperationPermission } from '../services/operations';
import { getOperatingFeatures, type OperatingMode } from '../constants/operatingSeason';
import { useState } from 'react';
import OperationsTodayCard from '../components/OperationsTodayCard';
import type { OperationsToday } from '../services/operations';
interface Props {
  permissions: OperationPermission[]; operatingMode: OperatingMode; seasonAvailable: boolean;
  onReservationsClick: () => void; onSeasonMatrixClick?: () => void; onSeasonHouseSettingsClick?: () => void;
  onPassesClick?: () => void; onPartiesClick: () => void; onGroupsClick: () => void; onCrewClick: () => void;
  onCrewSettingsClick?: () => void; onEventManagerOnboardingClick?: () => void; onSeasonGuideClick?: () => void; onCaptainGuideClick?: () => void;
  crewId?: number | null; onJoinRequestsClick?: () => void; onUnpaidClick?: () => void; onTonightClick?: () => void;
}
export default function OperationsCenter(p: Props) {
  const has = (...permissions: OperationPermission[]) => permissions.some(x => p.permissions.includes(x));
  const season = has('RESERVATIONS_MANAGE');
  const crew = has('CREW_MEMBERS_MANAGE', 'CREW_MANAGERS_ASSIGN');
  const features = getOperatingFeatures(p.operatingMode);
  const [today, setToday] = useState<OperationsToday | null>(null);
  const entries = [
    { group: '시즌방', title: '이용 현황', text: '연속 이용표·달력·이용 요약·입금·숙박자 관리를 한곳에서', icon: CalendarDays, show: season, action: p.onSeasonMatrixClick ?? p.onReservationsClick, badge: today ? today.unpaidCharges + today.pendingGuestApprovals : 0, badgeLabel: '처리할 입금·승인' },
    { group: '시즌방', title: '이용권 관리', text: '이용권 상품·멤버 배정·잔여 박수', icon: Ticket, show: season && Boolean(p.onPassesClick), action: p.onPassesClick },
    { group: '시즌방', title: '시즌방 설정', text: '예약 오픈·취소 마감·정원·개별 게스트 정책', icon: Settings, show: season && Boolean(p.onSeasonHouseSettingsClick), action: p.onSeasonHouseSettingsClick },
    { group: '크루', title: '멤버·권한 관리', text: '멤버 목록·가입 승인·운영진 권한', icon: UsersRound, show: crew, action: p.onCrewClick, badge: today?.pendingJoinRequests ?? 0, badgeLabel: '가입 승인 대기' },
    { group: '크루', title: '크루 설정', text: '크루 정보·가입 초대·학교·가입 정책', icon: Settings, show: crew && Boolean(p.onCrewSettingsClick), action: p.onCrewSettingsClick },
    { group: '이벤트', title: '이벤트 관리', text: '이벤트 생성·참가자 운영', icon: Sparkles, show: features.offSeason && has('PARTIES_CREATE', 'PARTIES_MANAGE'), action: p.onPartiesClick },
    { group: '이벤트', title: '호스트 그룹', text: '이벤트 공동 주최와 운영 권한', icon: ShieldCheck, show: features.offSeason && has('EVENT_GROUPS_CREATE', 'EVENT_GROUPS_MANAGE', 'EVENT_GROUPS_VIEW'), action: p.onGroupsClick },
  ];
  const guides = [
    { title: '시즌방 운영 가이드', icon: CalendarDays, action: p.onSeasonGuideClick },
    { title: '크루장 시작 가이드', icon: Map, action: p.onCaptainGuideClick },
    { title: '이벤트 운영 가이드', icon: Sparkles, action: p.onEventManagerOnboardingClick },
  ].filter((guide): guide is { title: string; icon: typeof CalendarDays; action: () => void } => Boolean(guide.action));
  return <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[#FAF8F3]"><header className="border-b border-zinc-200 bg-white px-6 py-5"><h1 className="text-2xl font-black text-[#162660]">운영 센터</h1><p className="mt-1 text-sm text-slate-500">크루와 시즌방의 관리 업무를 여기서 시작하세요.</p></header><div data-page-main className="min-h-0 flex-1 space-y-6 overflow-y-auto p-5">
    {p.crewId != null && p.crewId > 0 && (season || crew) && <OperationsTodayCard crewId={p.crewId} showCrew={crew} showSeason={season && p.seasonAvailable} onLoaded={setToday}
      onJoinRequests={p.onJoinRequestsClick} onUnpaid={p.onUnpaidClick} onGuestApprovals={p.onSeasonMatrixClick} onTonight={p.onTonightClick} />}
    {['시즌방', '크루', '이벤트'].map(group => { const visible = entries.filter(x => x.group === group && x.show); return visible.length ? <section key={group}><h2 className="mb-3 text-sm font-bold text-slate-600">{group}</h2><div className="grid gap-3 sm:grid-cols-2">{visible.map(({ title, text, icon: Icon, action, badge, badgeLabel }) => <button key={title} aria-label={badge ? `${title}, ${badgeLabel} ${badge}건` : title} onClick={action} type="button" className="relative flex min-h-24 items-center gap-4 rounded-xl border border-slate-200 bg-white p-5 text-left transition-colors hover:border-blue-400 hover:bg-blue-50/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#162660]"><Icon className="h-5 w-5 shrink-0 text-[#162660]" /><span><span className="block font-bold text-[#162660]">{title}</span><span className="mt-1 block text-xs leading-5 text-slate-500">{text}</span></span>{badge ? <span aria-hidden="true" className="absolute right-3 top-3 min-w-6 rounded-full bg-rose-600 px-1.5 text-center text-xs font-black leading-6 text-white">{badge}</span> : null}</button>)}</div></section> : null; })}
    {guides.length > 0 && <section aria-labelledby="operations-guides"><h2 id="operations-guides" className="mb-3 text-sm font-bold text-slate-600">운영 가이드</h2><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{guides.map(({ title, icon: Icon, action }) => <button key={title} type="button" onClick={action} className="group flex min-h-16 items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-left transition-colors hover:border-blue-400 hover:bg-blue-50/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#162660]"><span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#162660]/[0.06] text-[#162660]"><Icon className="h-4 w-4" /></span><span className="min-w-0 flex-1 text-sm font-bold text-[#162660]">{title}</span><ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-slate-400 transition-colors group-hover:text-[#162660]" /></button>)}</div></section>}
  </div></div>;
}

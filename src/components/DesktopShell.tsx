import type { ReactNode } from 'react';
import boardBuddyLogo from '../assets/boardbuddy-logo.svg';
import {
  CalendarDays,
  ClipboardPenLine,
  FlaskConical,
  Home,
  LayoutDashboard,
  ShieldCheck,
  School,
  Sparkles,
  UserCog,
  UsersRound,
} from 'lucide-react';
import { m } from 'motion/react';
import AccountToolbar from './AccountToolbar';
import { springSnappy } from '../lib/motion';

export type DesktopDestination =
  | 'season_calendar'
  | 'home'
  | 'my_reservations'
  | 'reservation'
  | 'crew_detail'
  | 'parties'
  | 'my_parties'
  | 'my_page'
  | 'operations_center'
  | 'crew_admin'
  | 'school_admin'
  | 'user_admin'
  | 'signup_audit';

/** One 운영 센터 screen listed under the parent in the PC sidebar (#5). */
export interface OperationsLink {
  key: string;
  label: string;
  active: boolean;
  /** What still waits there, from 지금 할 일. */
  badge?: number;
  badgeLabel?: string;
  onSelect: () => void;
}

interface DesktopShellProps {
  activeDestination: DesktopDestination;
  /** 운영 센터 screens the manager can open, shown indented under 운영 센터. */
  operationsLinks?: OperationsLink[];
  canManage: boolean;
  canReviewCrews: boolean;
  hasCrew: boolean;
  seasonAvailable: boolean;
  offSeasonAvailable: boolean;
  availableEventCount?: number;
  children: ReactNode;
  onNavigate: (destination: DesktopDestination) => void;
  notificationRefreshKey?: number;
  onNotificationsClick: () => void;
}

const primaryItems = [
  { id: 'home', label: '홈', icon: Home },
  { id: 'season_calendar', label: '크루 달력', icon: CalendarDays },
  { id: 'my_reservations', label: '나의 달력', icon: CalendarDays },
  { id: 'reservation', label: '예약하기', icon: ClipboardPenLine },
  { id: 'crew_detail', label: '나의 크루', icon: UsersRound },
  { id: 'parties', label: '크루 이벤트', icon: Sparkles },
  { id: 'my_parties', label: '내 이벤트', icon: CalendarDays },
] as const;

export default function DesktopShell({
  activeDestination,
  operationsLinks = [],
  canManage,
  canReviewCrews,
  hasCrew,
  seasonAvailable,
  offSeasonAvailable,
  availableEventCount = 0,
  children,
  onNavigate,
  notificationRefreshKey = 0,
  onNotificationsClick,
}: DesktopShellProps) {
  return (
    <div className="flex h-full min-h-0 w-full bg-[#F5F4F0]">
      <aside aria-label="사이드바" className="flex min-h-0 w-64 shrink-0 flex-col overflow-y-auto border-r border-zinc-200 bg-white px-4 py-6">
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="mb-8 h-10 w-44 border-0 bg-transparent px-3 text-left cursor-pointer"
          aria-label="BoardBuddy 홈"
        >
          <img src={boardBuddyLogo} alt="BoardBuddy" className="h-full w-full object-contain object-left" />
        </button>

        <nav className="flex flex-1 flex-col gap-1" aria-label="주요 메뉴">
          {primaryItems.filter(({ id }) => {
            if (!hasCrew && ['season_calendar', 'my_reservations', 'reservation', 'crew_detail'].includes(id)) return false;
            if (!seasonAvailable && ['my_reservations', 'reservation'].includes(id)) return false;
            if (!offSeasonAvailable && ['parties', 'my_parties'].includes(id)) return false;
            return true;
          }).map(({ id, label, icon: Icon }) => {
            const active = activeDestination === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onNavigate(id)}
                aria-current={active ? 'page' : undefined}
                className={`relative flex items-center gap-3 rounded-xl border-0 bg-transparent px-3 py-2.5 text-left text-sm font-bold transition-colors duration-150 cursor-pointer ${
                  active
                    ? 'text-white'
                    : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950'
                }`}
              >
                {active && <m.span layoutId="desktop-nav-active" transition={springSnappy} aria-hidden="true" className="absolute inset-0 rounded-xl bg-brand-navy" />}
                <Icon className="relative h-4.5 w-4.5" />
                <span className="relative min-w-0 flex-1">{label}</span>
                {id === 'parties' && availableEventCount > 0 && (
                  <span className={`relative flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-black ${
                    active ? 'bg-white text-[#162660]' : 'bg-rose-600 text-white'
                  }`}>
                    {availableEventCount > 99 ? '99+' : availableEventCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {canManage && (() => {
          const childActive = operationsLinks.some(link => link.active);
          const centerActive = activeDestination === 'operations_center' && !childActive;
          return (
            <nav aria-label="운영" className="border-t border-zinc-100 pt-4">
              <p className="mb-2 px-3 text-xs font-black text-zinc-500">운영</p>
              <button
                type="button"
                onClick={() => onNavigate('operations_center')}
                aria-current={centerActive ? 'page' : undefined}
                className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left text-sm font-black cursor-pointer ${
                  centerActive
                    ? 'border-[#162660] bg-[#162660] text-white'
                    : childActive
                    ? 'border-[#162660]/25 bg-[#162660]/10 text-[#162660] hover:bg-[#162660]/15'
                    : 'border-[#162660]/10 bg-[#162660]/5 text-[#162660] hover:bg-[#162660]/10'
                }`}
              >
                <LayoutDashboard aria-hidden="true" className="h-4.5 w-4.5" />
                운영 센터
              </button>
              {operationsLinks.length > 0 && (
                <ul className="mt-1 ml-5 flex flex-col gap-0.5 border-l border-zinc-200 pl-2">
                  {operationsLinks.map(link => (
                    <li key={link.key}>
                      <button
                        type="button"
                        onClick={link.onSelect}
                        aria-current={link.active ? 'page' : undefined}
                        aria-label={link.badge ? `${link.label}, ${link.badgeLabel ?? '처리할 일'} ${link.badge}건` : undefined}
                        className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm cursor-pointer ${
                          link.active ? 'bg-[#162660] font-bold text-white' : 'font-semibold text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950'
                        }`}
                      >
                        <span className="min-w-0 flex-1 truncate">{link.label}</span>
                        {link.badge ? (
                          <span aria-hidden="true" className={`flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-black ${
                            link.active ? 'bg-white text-[#162660]' : 'bg-rose-600 text-white'
                          }`}>
                            {link.badge > 99 ? '99+' : link.badge}
                          </span>
                        ) : null}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </nav>
          );
        })()}

        {canReviewCrews && (
          <div className="mt-3 border-t border-zinc-100 pt-4">
            <p className="mb-2 px-3 text-xs font-black uppercase tracking-[0.18em] text-zinc-500">
              Developer
            </p>
            <button
              type="button"
              onClick={() => onNavigate('crew_admin')}
              className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left text-sm font-black cursor-pointer ${
                activeDestination === 'crew_admin'
                  ? 'border-[#162660] bg-[#162660] text-white'
                  : 'border-[#162660]/10 bg-[#162660]/5 text-[#162660] hover:bg-[#162660]/10'
              }`}
            >
              <ShieldCheck className="h-4.5 w-4.5" />
              크루 생성 검토
            </button>
            <button
              type="button"
              onClick={() => onNavigate('school_admin')}
              className={`mt-1 flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left text-sm font-black cursor-pointer ${
                activeDestination === 'school_admin'
                  ? 'border-[#162660] bg-[#162660] text-white'
                  : 'border-[#162660]/10 bg-[#162660]/5 text-[#162660] hover:bg-[#162660]/10'
              }`}
            >
              <School className="h-4.5 w-4.5" />
              학교 카탈로그
            </button>
            <button
              type="button"
              onClick={() => onNavigate('user_admin')}
              className={`mt-1 flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left text-sm font-black cursor-pointer ${
                activeDestination === 'user_admin'
                  ? 'border-[#162660] bg-[#162660] text-white'
                  : 'border-[#162660]/10 bg-[#162660]/5 text-[#162660] hover:bg-[#162660]/10'
              }`}
            >
              <UserCog className="h-4.5 w-4.5" />
              사용자 권한
            </button>
            <button
              type="button"
              onClick={() => onNavigate('signup_audit')}
              className={`mt-1 flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left text-sm font-black cursor-pointer ${
                activeDestination === 'signup_audit'
                  ? 'border-[#162660] bg-[#162660] text-white'
                  : 'border-[#162660]/10 bg-[#162660]/5 text-[#162660] hover:bg-[#162660]/10'
              }`}
            >
              <FlaskConical className="h-4.5 w-4.5" />
              가입 점검
            </button>
          </div>
        )}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <AccountToolbar showLogo={false} onHome={() => onNavigate('home')} onProfile={() => onNavigate('my_page')} onNotifications={onNotificationsClick} notificationRefreshKey={notificationRefreshKey} />
        {/* The one main landmark: the account toolbar above stays the only banner and the sidebar the only navigation (#96). */}
        <main id="main-content" tabIndex={-1} data-desktop-page className={`mx-auto focus:outline-none flex flex-1 min-h-0 w-full flex-col overflow-hidden bg-[#FAF8F3] shadow-[0_0_40px_rgba(24,24,27,0.06)] ${
          ['crew_admin', 'school_admin', 'user_admin', 'signup_audit'].includes(activeDestination) ? 'max-w-none' : 'max-w-page-wide'
        }`}>
          {children}
        </main>
      </div>
    </div>
  );
}

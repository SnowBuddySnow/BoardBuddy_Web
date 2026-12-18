import { Home, CalendarDays, Sparkles, UsersRound } from 'lucide-react';
import { m } from 'motion/react';
import { cn } from '../lib/utils';
import { springSnappy, tapPress } from '../lib/motion';
import { useFeatureFlags } from '../hooks/useFeatureFlags';
import { isFlagVisible } from '@boardbuddy/shared/lib/featureFlagStore';
import { viewFeatureFlags } from '../navigation/featureFlags';
import { tabViews } from '../navigation/routes';

type Tab = 'home' | 'events' | 'calendar' | 'edit' | 'heart' | 'user' | 'season';
interface Props {
    className?: string;
    activeTab?: Tab | null;
    availableEventCount?: number;
    hasCrew?: boolean;
    offSeasonAvailable?: boolean;
    onTabChange?: (tab: Tab) => void;
}

export function LowerMenuBar({ className, activeTab = 'home', availableEventCount = 0, hasCrew = false, offSeasonAvailable = false, onTabChange }: Props) {
    const flags = useFeatureFlags();
    const items = [
        { id: 'home', label: '홈', icon: Home, visible: true },
        { id: 'season', label: '시즌방', icon: CalendarDays, visible: hasCrew },
        { id: 'events', label: '이벤트', icon: Sparkles, visible: offSeasonAvailable },
        { id: 'heart', label: '나의 크루', icon: UsersRound, visible: hasCrew },
    ] as const;
    const navigation = items.map(item => ({ ...item, flag: viewFeatureFlags[tabViews[item.id]] }));
    return <nav aria-label="하단 메뉴" className={cn('relative z-50 mx-3 mt-2 mb-[max(0.75rem,env(safe-area-inset-bottom))] flex h-16 shrink-0 items-stretch rounded-[22px] border border-zinc-200/80 bg-white px-1.5 py-1.5 shadow-lg', className)}>
        {navigation.filter(item => item.visible && isFlagVisible(item, flags)).map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return <m.button key={id} type="button" onClick={() => onTabChange?.(id)} aria-current={active ? 'page' : undefined} whileTap={tapPress} transition={springSnappy}
                className={cn('relative flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-2xl text-xs font-bold transition-colors duration-150', active ? 'text-white' : 'text-zinc-500 hover:bg-zinc-100')}>
                {active && <m.span layoutId="lower-menu-active" transition={springSnappy} aria-hidden="true" className="absolute inset-0 rounded-2xl bg-brand-navy" />}
                <span className="relative"><Icon className="h-5 w-5" />{id === 'events' && availableEventCount > 0 && <span className="absolute -right-3 -top-2 rounded-full bg-rose-600 px-1 text-[11px] text-white">{availableEventCount > 99 ? '99+' : availableEventCount}</span>}</span>
                <span className="relative">{label}</span>
            </m.button>;
        })}
    </nav>;
}
export default LowerMenuBar;

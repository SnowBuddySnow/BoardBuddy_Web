import { CircleUserRound, ShieldCheck } from 'lucide-react';
import NotificationBell from './NotificationBell';
import boardBuddyLogo from '../assets/boardbuddy-logo.svg';

export default function AccountToolbar({ onHome, onProfile, onNotifications, onManage, managementActive = false, notificationRefreshKey = 0, showLogo = true }: {
    onHome: () => void;
    onProfile: () => void;
    onNotifications: () => void;
    onManage?: () => void;
    managementActive?: boolean;
    notificationRefreshKey?: number;
    /** PC hides it: the sidebar already carries the logo (#16). */
    showLogo?: boolean;
}) {
    return <header aria-label="계정 메뉴" className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-zinc-100 bg-white px-4">
        {showLogo ? <button type="button" onClick={onHome} aria-label="BoardBuddy 홈" className="h-8 w-[152px] shrink-0 border-0 bg-transparent p-0">
            <img src={boardBuddyLogo} alt="BoardBuddy" className="h-full w-full object-contain object-left" />
        </button> : <span aria-hidden="true" />}
        <div className="flex items-center gap-1">
            {onManage && <button type="button" onClick={onManage} aria-label="운영 센터" title="운영 센터" aria-current={managementActive ? "page" : undefined} className={`flex h-10 w-10 items-center justify-center rounded-full text-[#162660] ${managementActive ? "bg-[#162660]/10" : "hover:bg-blue-50"}`}><ShieldCheck aria-hidden="true" className="h-5 w-5" strokeWidth={managementActive ? 2.5 : 2} /></button>}
            <button type="button" onClick={onProfile} aria-label="내 정보" className="flex h-10 w-10 items-center justify-center rounded-full text-[#162660] hover:bg-blue-50"><CircleUserRound aria-hidden="true" className="h-5 w-5" /></button>
            <NotificationBell variant="icon" refreshKey={notificationRefreshKey} onClick={onNotifications} />
        </div>
    </header>;
}

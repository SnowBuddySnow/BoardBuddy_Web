import { Crown } from 'lucide-react';
import type { CrewLeadRole } from '@boardbuddy/shared/lib/rosterOrder';

/** 크루장 gets a filled gold crown, 운영진 an outlined navy one. */
export function RoleCrown({ role }: { role: CrewLeadRole | null }) {
    if (!role) return null;
    const captain = role === 'CREW_CAPTAIN';
    const label = captain ? '크루장' : '운영진';
    return <span role="img" aria-label={label} title={label} data-role={role}
        className={`inline-flex shrink-0 items-center ${captain ? 'text-amber-500' : 'text-[#162660]'}`}>
        <Crown className="h-4 w-4" strokeWidth={2.4} fill={captain ? 'currentColor' : 'none'} aria-hidden="true" />
    </span>;
}

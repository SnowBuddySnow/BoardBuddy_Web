export type CrewRole = 'CREW_MEMBER' | 'CREW_MANAGER' | 'CREW_CAPTAIN';

/**
 * Service terms (#98): 크루장 = CREW_CAPTAIN, 크루 매니저 = CREW_MANAGER,
 * 운영진 = both together (the server's manager access: hasManagerAccess / requireManager).
 */
export const CREW_MANAGER_LABEL = '크루 매니저';
export const MANAGEMENT_TEAM_LABEL = '운영진(크루장·크루 매니저)';
/** One sentence for pass permissions, matching SeasonPassService.requireManager. */
export const PASS_PERMISSION_NOTE = `이용권 할당·변경은 ${MANAGEMENT_TEAM_LABEL}이 할 수 있어요.`;

export const normalizeCrewRole = (role?: string | null): CrewRole => {
    switch (role) {
        case 'CREW_CAPTAIN':
        case 'PRESIDENT':
            return 'CREW_CAPTAIN';
        case 'CREW_MANAGER':
        case 'MANAGER':
        case 'ADMIN':
            return 'CREW_MANAGER';
        default:
            return 'CREW_MEMBER';
    }
};

export const isCrewCaptainRole = (role?: string | null) => normalizeCrewRole(role) === 'CREW_CAPTAIN';

export const isCrewManagerRole = (role?: string | null) => {
    const normalized = normalizeCrewRole(role);
    return normalized === 'CREW_MANAGER' || normalized === 'CREW_CAPTAIN';
};

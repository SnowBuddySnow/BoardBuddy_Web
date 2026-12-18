import apiClient from '../lib/axios';

export interface DeploymentSettings {
    seasonHouseReservations: boolean;
    crewSchoolVerification: boolean;
    eventGuestVerification: boolean;
    schoolImport: boolean;
    phoneVerificationRequired: boolean;
    smsTransport: boolean;
    schoolEmailTransport: boolean;
    backgroundJobs: boolean;
}

export interface DeveloperControls {
    environment: string;
    settings: DeploymentSettings;
}

export interface FlagAudit {
    id: number;
    key: string;
    previousEnabled: boolean;
    newEnabled: boolean;
    changedBy: number;
    reason: string;
    recordedAt: string;
}

interface ActiveFlagMetadata {
    key: string;
    kind: 'RELEASE' | 'OPS';
    clientVisible: boolean;
    owner: string | null;
    ticket: number | null;
    removeBy: string | null;
}
interface RetiredFlagMetadata { key: string; final: boolean; clientVisible: boolean }

export type OperatorFlag = {
    key: string;
    enabled: boolean;
    lastChange: FlagAudit | null;
} & (
    { source: 'DEFAULT' | 'ROW'; metadata: ActiveFlagMetadata }
    | { source: 'RETIRED'; metadata: RetiredFlagMetadata }
);

export async function getDeveloperControls(): Promise<DeveloperControls> {
    return (await apiClient.get<DeveloperControls>('/operator/developer-controls')).data;
}
export async function getOperatorFlags(): Promise<OperatorFlag[]> {
    return (await apiClient.get<{ flags: OperatorFlag[] }>('/operator/feature-flags')).data.flags;
}
export async function changeOperatorFlag(key: string, enabled: boolean, expectedEnabled: boolean, reason: string) {
    return (await apiClient.put<{ enabled: boolean; changed: boolean }>(`/operator/feature-flags/${encodeURIComponent(key)}`, {
        enabled, expectedEnabled, reason: reason.trim(),
    })).data;
}
export async function getFlagAuditLogs(key: string): Promise<FlagAudit[]> {
    return (await apiClient.get<{ auditLogs: FlagAudit[] }>(`/operator/feature-flags/${encodeURIComponent(key)}/audit-logs`, {
        params: { limit: 200 },
    })).data.auditLogs;
}

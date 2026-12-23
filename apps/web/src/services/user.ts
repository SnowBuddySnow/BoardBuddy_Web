import apiClient from '@boardbuddy/shared/lib/axios';
import { ApiResponse, UserDetail } from '@boardbuddy/shared/types/api';
import { fetchCurrentUser } from '@boardbuddy/shared/services/member';
import { LEGAL_DOCUMENT_VERSION } from '../content/legalDocuments';
import { updatePhoneSharing as saveSharedPhoneSharing } from '@boardbuddy/shared/services/stayBooking';
import { getDevUser, isDevMode } from './devMocks';

export { getMyReservations } from '@boardbuddy/shared/services/member';

export const getUserInfo = async (): Promise<UserDetail> => {
    if (isDevMode()) {
        return getDevUser();
    }

    return fetchCurrentUser();
};

export const confirmProfileType = async (request: {
    userType: 'REGULAR' | 'KUSBF';
    displayName?: string;
    email?: string;
    schoolId?: number;
    studentNumber?: string;
}): Promise<{ universityVerificationStatus: string }> => {
    const response = await apiClient.put<ApiResponse<{ universityVerificationStatus: string }>>(
        '/accounts/profile-type',
        request,
    );
    return response.data.data;
};

/** 항상 동의 (true) or ask each time I book (false). Returns what the server kept. */
export const updatePhoneSharing = async (always: boolean): Promise<boolean> => {
    if (isDevMode()) return always;
    return saveSharedPhoneSharing(always, LEGAL_DOCUMENT_VERSION);
};

export const deleteAccount = async (): Promise<void> => {
    await apiClient.delete<ApiResponse<null>>('/users/me');
};

export const downloadPersonalData = async (): Promise<string> => {
    const data = isDevMode()
        ? { exportedAt: new Date().toISOString(), account: getDevUser(), developmentSimulation: true }
        : (await apiClient.get<ApiResponse<unknown>>('/users/me/personal-data')).data.data;
    const filename = `boardbuddy-personal-data-${new Date().toISOString().slice(0, 10)}.json`;
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    return filename;
};

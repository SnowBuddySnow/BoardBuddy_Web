import apiClient from '../lib/axios';
import type { ApiResponse, CrewDetail, MyReservation, ReservationResultResponse, UserDetail } from '../types/api';

/** The signed-in account, its profile type and its crew. */
export const fetchCurrentUser = async (): Promise<UserDetail> => {
    const response = await apiClient.get<ApiResponse<UserDetail>>('/users/me');
    return response.data.data;
};

/** Every active stay (confirmed, waiting or awaiting approval) in date order, across crews. */
export const getMyReservations = async (): Promise<MyReservation[]> => {
    const response = await apiClient.get<ApiResponse<MyReservation[]>>('/users/me/reservations');
    return response.data.data;
};

/** Cancels a stay, a waitlist place or a late application. */
export const cancelReservation = async (crewId: number, reservationId: number): Promise<ReservationResultResponse> => {
    const response = await apiClient.delete<ApiResponse<ReservationResultResponse>>(`/crews/${crewId}/reservations/${reservationId}`);
    return response.data.data;
};

/** A crew's details, including whether its season house is active and takes guests. */
export const fetchCrewDetail = async (crewId: number): Promise<CrewDetail> => {
    const response = await apiClient.get<ApiResponse<CrewDetail>>(`/crews/${crewId}`);
    return response.data.data;
};

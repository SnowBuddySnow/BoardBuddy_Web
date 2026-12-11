import apiClient from '../lib/axios';
import type { ApiResponse } from '../types/api';

export interface CleaningPerson { accountId: number; name: string }
export interface CleaningDraw {
  id: number; date: string; candidates: CleaningPerson[]; winners: CleaningPerson[];
  createdByAccountId: number; createdAt: string; confirmedAt: string | null; previousDrawId: number | null; redrawReason: string | null;
}
export interface CleaningDay { date: string; eligibleMembers: CleaningPerson[]; draws: CleaningDraw[] }
export const getCleaningDay = async (crewId: number, date: string): Promise<CleaningDay> =>
  (await apiClient.get<ApiResponse<CleaningDay>>(`/crews/${crewId}/season-house/cleaning-draws`, { params: { date } })).data.data;
export const previewCleaningDraw = async (crewId: number, input: { date: string; requestKey: string; candidateAccountIds: number[]; winnerCount: number }): Promise<CleaningDraw> =>
  (await apiClient.post<ApiResponse<CleaningDraw>>(`/crews/${crewId}/season-house/cleaning-draws/preview`, input)).data.data;
export const confirmCleaningDraw = async (crewId: number, drawId: number, redrawReason?: string): Promise<CleaningDraw> =>
  (await apiClient.post<ApiResponse<CleaningDraw>>(`/crews/${crewId}/season-house/cleaning-draws/${drawId}/confirm`, { redrawReason: redrawReason?.trim() || null })).data.data;

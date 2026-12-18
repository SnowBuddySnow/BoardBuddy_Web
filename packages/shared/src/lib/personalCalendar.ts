import type { MyReservation } from '../types/api';
export const localDateKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
export type ReservationState = 'confirmed' | 'waiting' | 'pending_approval';
export const reservationState = (status?: string): ReservationState | null => {
  const value = status?.toLowerCase() ?? '';
  if (value === 'confirmed') return 'confirmed';
  if (value === 'pending_approval') return 'pending_approval';
  return ['waiting', 'pending'].includes(value) ? 'waiting' : null;
};
export const reservationOn = (items: MyReservation[], date: string) => items.find(item => item.date.slice(0,10) === date && reservationState(item.status));

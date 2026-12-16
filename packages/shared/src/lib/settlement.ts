import type { ReservationBookingResponse } from '../types/api';
import type { StayChargeStatus } from '../services/seasonHouseMatrix';
export const settlementLabel: Record<StayChargeStatus, string> = { UNPAID: '미입금', PAID: '입금 완료', WAIVED: '면제', REFUNDED: '환불' };
export const effectiveSettlement = (m: ReservationBookingResponse): StayChargeStatus | null => m.settlementStatus !== undefined ? m.settlementStatus : m.paymentStatus ?? null;
export const canConfirmUnpaid = (m: ReservationBookingResponse) => m.settlementStatus === 'UNPAID' && Boolean(m.settlementUpdatedAt);

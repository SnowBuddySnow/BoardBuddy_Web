import { expect, it } from 'vitest';
import { canConfirmUnpaid, effectiveSettlement, settlementLabel } from './settlement';
import type { ReservationBookingResponse } from '../types/api';
it('never classifies waived/refunded/missing/legacy-unknown charges as eligible unpaid writes', () => {
  for (const settlementStatus of ['WAIVED', 'REFUNDED', 'PAID', null, undefined] as const) {
    const row: ReservationBookingResponse = { reservationId: 1, guestId: 2, status: 'CONFIRMED', paymentStatus: null, settlementStatus, settlementUpdatedAt: 'stamp' };
    expect(canConfirmUnpaid(row)).toBe(false);
    expect(effectiveSettlement(row)).toBe(settlementStatus ?? null);
  }
  expect(canConfirmUnpaid({ reservationId: 1, status: 'CONFIRMED', settlementStatus: 'UNPAID' })).toBe(false);
  expect(canConfirmUnpaid({ reservationId: 1, status: 'CONFIRMED', settlementStatus: 'UNPAID', settlementUpdatedAt: 'stamp' })).toBe(true);
  expect(settlementLabel.REFUNDED).toBe('환불'); expect(settlementLabel.WAIVED).toBe('면제');
});

it('does not override an authoritative absence with a stale legacy status',()=>{expect(effectiveSettlement({settlementStatus:null,paymentStatus:'UNPAID'} as ReservationBookingResponse)).toBeNull();});

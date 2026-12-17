import { expect, it } from 'vitest';
import { draftForKind, passInput, validPassDraft } from './passDraft';

it('rejects blank, fractional and out-of-range custom quotas without interpreting unlimited as zero', () => {
  for (const nights of ['', '0', '1.5', '367']) expect(validPassDraft({ kind: 'custom', name: '테스트', nights })).toBe(false);
  expect(validPassDraft({ kind: 'custom', name: '  ', nights: '17' })).toBe(false);
  expect(passInput(draftForKind('unlimited'))).toEqual({ name: '풀상주권', totalNights: null, passType: 'ALLOWANCE' });
  expect(passInput(draftForKind('15'))).toEqual({ name: '15박권', totalNights: 15, passType: 'ALLOWANCE' });
});

it('distinguishes a no-prepaid-night PAYG pass from an unlimited allowance', () => {
  const draft = draftForKind('payg');
  expect(validPassDraft(draft)).toBe(true);
  expect(passInput(draft)).toEqual({ name: '방문형 이용권', totalNights: null, passType: 'PAYG' });
  expect(passInput(draftForKind('unlimited')).passType).toBe('ALLOWANCE');
});

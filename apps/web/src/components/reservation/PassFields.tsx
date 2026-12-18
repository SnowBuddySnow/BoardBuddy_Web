import { PASS_KINDS } from '@boardbuddy/shared/lib/passChange';

import { draftForKind, type PassDraft } from "@boardbuddy/shared/lib/passDraft";

export default function PassFields({ value, onChange, disabled = false, paygNightFeeKrw }: { value: PassDraft; onChange: (draft: PassDraft) => void; disabled?: boolean; paygNightFeeKrw?: number }) {
  return <fieldset disabled={disabled} className="min-w-0 space-y-3">
    <legend className="mb-2 text-sm font-bold">이용권 종류</legend>
    <div className="grid grid-cols-2 gap-2" role="group" aria-label="이용권 종류">
      {[...PASS_KINDS, ['custom', '직접 입력']].map(([kind, label]) => <button key={kind} type="button" aria-pressed={value.kind === kind}
        onClick={() => onChange(draftForKind(kind))}
        className={`min-h-12 min-w-0 rounded-xl border px-3 py-3 text-sm font-bold disabled:opacity-60 ${value.kind === kind ? 'border-brand-navy bg-brand-navy text-white' : 'border-slate-300 bg-white text-brand-navy'}`}>
        {label}
      </button>)}
    </div>
    {value.kind === 'payg' && <div className="rounded-xl bg-blue-50 p-3 text-sm text-brand-navy">
      <p className="font-bold">선불 박수 없이, 이용할 때마다 정산</p>
      <p className="mt-1 text-xs leading-5">{paygNightFeeKrw == null ? '1박 요금은 크루 운영진이 시즌방 설정에서 정해요.' : `우리 크루 1박 이용금 ${paygNightFeeKrw.toLocaleString()}원 · 시즌방 설정에서 변경할 수 있어요.`}</p>
    </div>}
    {value.kind === 'custom' && <div className="grid gap-3 rounded-xl bg-slate-50 p-3">
      <label className="text-sm font-semibold">이용권 이름 *<input aria-label="이용권 이름" maxLength={60} value={value.name}
        onChange={e => onChange({ ...value, name: e.target.value })} className="reservation-input mt-1 w-full" /></label>
      <label className="text-sm font-semibold">총 박수 *<input aria-label="이용권 총 박수" type="number" inputMode="numeric" min={1} max={366} step={1} value={value.nights}
        onChange={e => onChange({ ...value, nights: e.target.value })} className="reservation-input mt-1 w-full" /></label>
      <p className="text-xs text-slate-600">1~366박 사이의 정수로 입력해 주세요.</p>
    </div>}
  </fieldset>;
}

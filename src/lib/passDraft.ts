import { passKindName } from "./passChange";

export interface PassDraft { kind: string; name: string; nights: string }
export const draftForKind = (kind: string): PassDraft => ({
  kind, name: kind === 'custom' ? '이용권' : passKindName(kind),
  nights: kind === 'unlimited' ? '' : kind === 'custom' ? '1' : kind,
});
export const passInput = (draft: PassDraft) => ({ name: draft.name.trim(), totalNights: draft.kind === 'unlimited' ? null : Number(draft.nights) });
export const validPassDraft = (draft: PassDraft) => draft.name.trim().length > 0 && draft.name.trim().length <= 60
  && (draft.kind === 'unlimited' || (Number.isInteger(Number(draft.nights)) && Number(draft.nights) >= 1 && Number(draft.nights) <= 366));


import type { SeasonPassInput, SeasonPassSummary } from "../services/seasonStays";
import { stayKey } from "./stayDate";

/** The passes a manager can hand out in bulk. Removing a pass has no API yet. */
export const PASS_KINDS: [string, string][] = [["5", "5박권"], ["10", "10박권"], ["15", "15박권"], ["unlimited", "풀상주권"], ["payg", "방문형 이용권"]];
export const passKindName = (kind: string) => (kind === "payg" ? "방문형 이용권" : kind === "unlimited" ? "풀상주권" : `${kind}박권`);
const remainingText = (nights: number | null) => (nights == null ? "무제한" : `${nights}박`);

/**
 * What changes for one member: pass name and remaining nights, counting nights already used or booked.
 *
 * The server edits the pass that covers today, or else the next one. When the member only has a pass
 * that has ended it issues a new one for the coming season, which starts with nothing used or booked
 * (`renewal`), so last season's nights are not subtracted.
 */
export function passChange(pass: SeasonPassSummary, kind: string | SeasonPassInput, today = stayKey(new Date())) {
  const payg = typeof kind === "string" ? kind === "payg" : kind.passType === "PAYG";
  const total = typeof kind === 'string' ? (kind === "unlimited" || kind === "payg") ? null : Number(kind) : kind.totalNights;
  const renewal = pass.registered && pass.endsOn != null && pass.endsOn < today;
  const spent = pass.registered && !renewal ? pass.usedNights + pass.reservedNights : 0;
  return {
    renewal,
    from: pass.registered ? pass.name ?? "이용권" : "없음",
    to: typeof kind === 'string' ? passKindName(kind) : kind.name,
    overCommitted: total != null && spent > total,
    remainingFrom: pass.registered ? pass.passType === "PAYG" ? "방문 시 정산" : remainingText(pass.remainingNights) : "–",
    remainingTo: payg ? "방문 시 정산" : remainingText(total == null ? null : Math.max(0, total - spent)),
  };
}

import type { SeasonPassSummary } from "../services/seasonStays";

/** The passes a manager can hand out in bulk. Removing a pass has no API yet. */
export const PASS_KINDS: [string, string][] = [["5", "5박권"], ["10", "10박권"], ["unlimited", "풀상주권"]];
export const passKindName = (kind: string) => (kind === "unlimited" ? "풀상주권" : `${kind}박권`);
const remainingText = (nights: number | null) => (nights == null ? "무제한" : `${nights}박`);

/** What changes for one member: pass name and remaining nights, counting nights already used or booked. */
export function passChange(pass: SeasonPassSummary, kind: string) {
  const total = kind === "unlimited" ? null : Number(kind);
  const spent = pass.registered ? pass.usedNights + pass.reservedNights : 0;
  return {
    from: pass.registered ? pass.name ?? "이용권" : "없음",
    to: passKindName(kind),
    remainingFrom: pass.registered ? remainingText(pass.remainingNights) : "–",
    remainingTo: remainingText(total == null ? null : Math.max(0, total - spent)),
  };
}

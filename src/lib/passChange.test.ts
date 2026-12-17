import { describe, expect, it } from "vitest";
import { passChange } from "./passChange";
import type { SeasonPassSummary } from "../services/seasonStays";

const pass = (over: Partial<SeasonPassSummary> = {}): SeasonPassSummary => ({
  registered: true, name: "5박권", totalNights: 5, usedNights: 2, reservedNights: 0, remainingNights: 3,
  startsOn: "2025-10-01", endsOn: "2026-03-31", ...over,
});

describe("passChange mirrors what the server does when it changes a pass", () => {
  it("counts nights already used or booked when the pass covers today", () => {
    const change = passChange(pass({ startsOn: "2026-10-01", endsOn: "2027-03-31", usedNights: 1, reservedNights: 1, remainingNights: 3 }), "10", "2026-12-10");
    expect(change).toMatchObject({ from: "5박권", to: "10박권", remainingFrom: "3박", remainingTo: "8박", renewal: false });
  });

  it("counts them for the next pass too, which is the one the server edits when none covers today", () => {
    const change = passChange(pass({ startsOn: "2026-10-01", endsOn: "2027-03-31", usedNights: 0, reservedNights: 2, remainingNights: 3 }), "5", "2026-09-20");
    expect(change).toMatchObject({ remainingTo: "3박", renewal: false });
  });

  it("starts from zero when the only pass has already ended, because the server issues a new one", () => {
    // Used 2 of 5 last season; the 10박권 the server issues for this season has all 10 nights.
    const change = passChange(pass(), "10", "2026-12-10");
    expect(change).toMatchObject({ from: "5박권", to: "10박권", remainingFrom: "3박", remainingTo: "10박", renewal: true });
  });

  it("treats the last day of a pass as still covering it", () => {
    expect(passChange(pass({ endsOn: "2026-12-10" }), "10", "2026-12-10")).toMatchObject({ remainingTo: "8박", renewal: false });
    expect(passChange(pass({ endsOn: "2026-12-09" }), "10", "2026-12-10")).toMatchObject({ remainingTo: "10박", renewal: true });
  });

  it("is unlimited for 풀상주권 and has nothing to subtract without a registered pass", () => {
    expect(passChange(pass({ endsOn: "2026-12-01" }), "unlimited", "2026-12-10")).toMatchObject({ to: "풀상주권", remainingTo: "무제한", renewal: true });
    expect(passChange({ registered: false, name: null, startsOn: null, endsOn: null, totalNights: null, usedNights: 0, reservedNights: 0, remainingNights: null }, "5", "2026-12-10"))
      .toMatchObject({ from: "없음", remainingFrom: "–", remainingTo: "5박", renewal: false });
  });
});

it('shows PAYG as per-visit settlement without inventing a remaining allowance', () => {
  const source = pass({ endsOn: '2027-03-31', usedNights: 3, reservedNights: 4 });
  expect(passChange(source, 'payg', '2026-12-12')).toMatchObject({ to: '방문형 이용권', remainingTo: '방문 시 정산', overCommitted: false });
  expect(passChange({ ...source, passType: 'PAYG', totalNights: null, remainingNights: null }, '10', '2026-12-12'))
    .toMatchObject({ remainingFrom: '방문 시 정산', remainingTo: '3박' });
});

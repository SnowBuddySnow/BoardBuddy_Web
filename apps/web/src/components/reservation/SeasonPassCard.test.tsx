// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { LazyMotion, domMax } from "motion/react";
const api = vi.hoisted(() => ({ pass: vi.fn(), history: vi.fn() }));
vi.mock("@boardbuddy/shared/services/seasonStays", () => ({ getSeasonPass: api.pass, getMemberStayHistory: api.history }));
vi.mock("@boardbuddy/shared/lib/session", () => ({ getAccountId: () => "41" }));
import SeasonPassCard from "./SeasonPassCard";

let root: ReturnType<typeof createRoot>, container: HTMLDivElement;
const pass = { registered: true, name: "10박권", totalNights: 10, usedNights: 0, reservedNights: 1, remainingNights: 9, startsOn: "2026-10-01", endsOn: "2027-03-31" };
const confirmed = { reservationId: 7, date: "2026-12-05", status: "CONFIRMED", completed: false };
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  api.pass.mockResolvedValue(pass);
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); vi.unstubAllGlobals(); });
const render = (refreshKey: number) => act(async () => root.render(<LazyMotion features={domMax}><SeasonPassCard crewId={3} refreshKey={refreshKey} /></LazyMotion>));

it("reloads the open usage history after a booking change (Web #76)", async () => {
  api.history.mockResolvedValueOnce({ items: [confirmed] });
  await render(0);
  const toggle = Array.from(container.querySelectorAll("button")).find((el) => el.textContent?.includes("사용 이력"))!;
  await act(async () => toggle.click());
  expect(container.textContent).toContain("2026.12.05");

  api.pass.mockResolvedValue({ ...pass, reservedNights: 0, remainingNights: 10 });
  api.history.mockResolvedValueOnce({ items: [] });
  await render(1);
  expect(api.history).toHaveBeenCalledTimes(2);
  expect(container.textContent).not.toContain("2026.12.05");
  expect(container.textContent).toContain("아직 이용한 날이 없어요.");
});

it('shows PAYG nightly pricing without calling it a free unlimited balance', async () => {
  api.pass.mockResolvedValue({ ...pass, name: '방문형 이용권', totalNights: null, remainingNights: null, passType: 'PAYG', perNightFeeKrw: 17000 });
  await render(0);
  expect(container.textContent).toContain('1박 이용금');
  expect(container.textContent).toContain('17,000원');
  expect(container.textContent).toContain('선불 박수 없이');
  expect(container.textContent).not.toContain('무제한');
  expect(container.querySelector('[role="progressbar"]')).toBeNull();
});

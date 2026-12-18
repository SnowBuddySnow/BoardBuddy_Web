// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, afterEach, expect, it, vi } from "vitest";
const api = vi.hoisted(() => ({
  list: vi.fn(),
  assign: vi.fn(),
  get: vi.fn(),
  history: vi.fn(),
  save: vi.fn(),
}));
vi.mock("@boardbuddy/shared/services/seasonStays", () => ({
  listSeasonPassMembers: api.list,
  assignSeasonPasses: api.assign,
  getSeasonPass: api.get,
  getMemberStayHistory: api.history,
  saveSeasonPass: api.save,
}));
import SeasonPassManager from "./SeasonPassManager";
let root: ReturnType<typeof createRoot>, container: HTMLDivElement;
const pass = {
  registered: true,
  name: "5박권",
  totalNights: 5,
  usedNights: 1,
  reservedNights: 1,
  remainingNights: 3,
  startsOn: "2026-10-01",
  endsOn: "2027-03-31",
};
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  api.list.mockResolvedValue({
    items: [
      {
        accountId: 1,
        name: "김버디",
        role: "CREW_MEMBER",
        studentNumber: "20260001",
        pass,
        completedNights: 1,
      },
      {
        accountId: 2,
        name: "이눈꽃",
        role: "CREW_MEMBER",
        studentNumber: "20260002",
        pass,
        completedNights: 1,
      },
    ],
    total: 2,
    page: 0,
    size: 30,
  });
  api.get.mockResolvedValue(pass);
  api.history.mockResolvedValue({
    items: [
      {
        reservationId: 3,
        date: "2026-11-12",
        status: "CONFIRMED",
        completed: true,
      },
    ],
    total: 1,
    page: 0,
    size: 10,
  });
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
const render = async () =>
  act(async () => root.render(<SeasonPassManager crewId={17} />));
const choosePass = async (value: string) => {
  const select = container.querySelector('select') as HTMLSelectElement;
  await act(async () => {
    select.value = value;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
};
const button = (label: string) =>
  Array.from(container.querySelectorAll("button")).find(
    (node) => node.textContent?.trim() === label,
  )!;
it("shows every member balance without a dropdown and loads only an opened member history", async () => {
  await render();
  expect(container.textContent).toContain("김버디");
  expect(container.textContent).toContain("이눈꽃");
  expect(container.querySelector("select")).toBeNull();
  expect(api.history).not.toHaveBeenCalled();
  await act(async () =>
    (
      container.querySelector(
        '[aria-label="김버디 이력·수정"]',
      ) as HTMLButtonElement
    ).click(),
  );
  expect(api.history).toHaveBeenCalledWith(17, 1, 0);
  expect(container.querySelector('[role="dialog"]')?.textContent).toContain(
    "2026.11.12",
  );
});
it("keeps bulk selection after a rejected assignment and retries the same members explicitly", async () => {
  await render();
  await act(async () =>
    (
      container.querySelector(
        '[aria-label="현재 목록 전체 선택"]',
      ) as HTMLInputElement
    ).click(),
  );
  await choosePass("unlimited");
  api.assign
    .mockRejectedValueOnce(new Error("quota"))
    .mockResolvedValueOnce({ updated: 2 });
  await act(async () => button("2명 이용권 바꾸기").click());
  expect(container.querySelector('[role="dialog"]')).not.toBeNull();
  await act(async () => button("2명 이용권 바꾸기").click());
  expect(api.assign).toHaveBeenCalledWith(
    17,
    [1, 2],
    { name: "풀상주권", totalNights: null, passType: "ALLOWANCE" },
  );
  expect(container.querySelector('[role="dialog"]')).toBeNull();
  expect(container.textContent).toContain("2명의 이용권을 바꿨어요.");
});
it("asks to pick members first, then shows what each pass change does before saving", async () => {
  vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2026-12-10T03:00:00Z"));
  await render();
  expect(container.textContent).toContain("이용권을 바꿀 부원을 먼저 고르세요.");
  await act(async () => (container.querySelector('[aria-label="김버디 선택"]') as HTMLInputElement).click());
  expect(container.textContent).toContain("1명 선택");
  await choosePass("10");
  const changes = container.querySelector('[aria-label="바뀌는 내용"]')!;
  // One night used and one booked stay counted: 10 - 2 = 8 left.
  expect(changes.textContent).toBe("김버디5박권 → 10박권 · 잔여 3박 → 8박");
  expect(api.assign).not.toHaveBeenCalled();
});
it("previews a member whose only pass has ended as a new pass, with the nights not carried over", async () => {
  vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2026-12-10T03:00:00Z"));
  const lastSeason = { ...pass, startsOn: "2025-10-01", endsOn: "2026-03-31", usedNights: 2, reservedNights: 0, remainingNights: 3 };
  api.list.mockResolvedValue({
    items: [{ accountId: 1, name: "김버디", role: "CREW_MEMBER", studentNumber: "20260001", pass: lastSeason, completedNights: 2 }],
    total: 1, page: 0, size: 30,
  });
  await render();
  await act(async () => (container.querySelector('[aria-label="김버디 선택"]') as HTMLInputElement).click());
  await choosePass("10");
  expect(container.querySelector('[aria-label="바뀌는 내용"]')!.textContent)
    .toBe("김버디5박권 → 10박권 · 잔여 3박 → 10박지난 시즌 이용권이라 새 시즌 이용권으로 새로 만들어져요.");
});
it("debounces member search and clears the prior selection", async () => {
  vi.useFakeTimers();
  await render();
  await act(async () =>
    (
      container.querySelector(
        '[aria-label="현재 목록 전체 선택"]',
      ) as HTMLInputElement
    ).click(),
  );
  const search = container.querySelector(
    '[aria-label="부원 검색"]',
  ) as HTMLInputElement;
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )!.set!.call(search, "이눈꽃");
    search.dispatchEvent(new Event("input", { bubbles: true }));
  });
  expect(container.textContent).toContain("0명 선택");
  await act(async () => vi.advanceTimersByTime(300));
  expect(api.list).toHaveBeenLastCalledWith(17, "이눈꽃", 0);
});

it('keeps the custom bulk draft on failure and submits the same name and quota on retry', async () => {
  await render();
  await act(async () => (container.querySelector('[aria-label="김버디 선택"]') as HTMLInputElement).click());
  await choosePass('custom');
  const change = async (label: string, value: string) => act(async () => {
    const input = container.querySelector(`[aria-label="${label}"]`) as HTMLInputElement;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await change('이용권 이름', '주말 17박');
  await change('이용권 총 박수', '0');
  expect(button('1명 이용권 바꾸기').disabled).toBe(true);
  await change('이용권 총 박수', '17');
  api.assign.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ updated: 1 });
  await act(async () => button('1명 이용권 바꾸기').click());
  expect((container.querySelector('[aria-label="이용권 이름"]') as HTMLInputElement).value).toBe('주말 17박');
  await act(async () => button('1명 이용권 바꾸기').click());
  expect(api.assign).toHaveBeenLastCalledWith(17, [1], { name: '주말 17박', totalNights: 17, passType: 'ALLOWANCE' });
});

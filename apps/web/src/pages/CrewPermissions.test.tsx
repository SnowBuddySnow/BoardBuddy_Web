// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, afterEach, expect, it, vi } from "vitest";
const api = vi.hoisted(() => ({
  user: vi.fn(),
  list: vi.fn(),
  grant: vi.fn(),
  revoke: vi.fn(),
  impact: vi.fn(),
  remove: vi.fn(),
  passes: vi.fn(),
}));
const viewport = vi.hoisted(() => ({ desktop: false }));
vi.mock("../services/crew", () => ({ getApplicants: vi.fn().mockResolvedValue([]) }));
vi.mock("../services/user", () => ({ getUserInfo: api.user }));
vi.mock("../services/crewPermissions", () => ({
  listCrewMemberAccess: api.list,
  grantCrewManager: api.grant,
  revokeCrewManager: api.revoke,
  getMemberRemovalImpact: api.impact,
  removeCrewMember: api.remove,
}));
vi.mock("@boardbuddy/shared/services/seasonStays", () => ({ listSeasonPassMembers: api.passes }));
import CrewPermissions from "./CrewPermissions";
let root: ReturnType<typeof createRoot>, container: HTMLDivElement;
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  viewport.desktop = false;
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: viewport.desktop, media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  api.user.mockResolvedValue({ role: "CREW_MANAGER", crew: { crewId: 17 } });
  api.list.mockResolvedValue([
    {
      accountId: 2,
      displayName: "부원",
      crewRole: "CREW_MEMBER",
    },
  ]);
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});
it("keeps manager role assignments read-only and keeps join approvals in the member workspace", async () => {
  await act(async () =>
    root.render(<CrewPermissions onBack={vi.fn()} canAssignRoles={false} />),
  );
  // Without role permission, roles show as badges only: no assign or revoke control.
  const roleButtons = Array.from(container.querySelectorAll("button")).filter(
    (node) => /매니저 지정|매니저 해제|크루 매니저/.test(node.textContent ?? ""),
  );
  expect(roleButtons).toHaveLength(0);
  expect(container.textContent).toContain("크루 매니저");
  expect(api.grant).not.toHaveBeenCalled();
  expect(container.textContent).toContain("가입 승인");
  expect(container.textContent).not.toContain("이용권 관리");
});
it("names the role change as a verb and flips it after grant and revoke", async () => {
  api.user.mockResolvedValue({ role: "CREW_CAPTAIN", crew: { crewId: 17 } });
  await act(async () =>
    root.render(<CrewPermissions onBack={vi.fn()} canAssignRoles />),
  );
  const roleButton = () => Array.from(container.querySelectorAll("button")).find(
    (node) => /매니저 지정|매니저 해제/.test(node.textContent ?? ""),
  )!;
  expect(roleButton().textContent).toBe("매니저 지정");
  expect(roleButton().getAttribute("aria-label")).toBe("부원 매니저 지정");
  await act(async () => roleButton().click());
  expect(api.grant).toHaveBeenCalledWith(17, 2);
  expect(roleButton().textContent).toBe("매니저 해제");
  await act(async () => roleButton().click());
  expect(api.revoke).toHaveBeenCalledWith(17, 2);
  expect(roleButton().textContent).toBe("매니저 지정");
});
it("filters members by name and by role", async () => {
  api.user.mockResolvedValue({ role: "CREW_CAPTAIN", crew: { crewId: 17 } });
  await act(async () =>
    root.render(<CrewPermissions onBack={vi.fn()} canAssignRoles />),
  );
  const search = container.querySelector<HTMLInputElement>('input[aria-label="멤버 이름 검색"]')!;
  const setValue = async (element: HTMLInputElement | HTMLSelectElement, value: string, event: string) => act(async () => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(element), "value")!.set!.call(element, value);
    element.dispatchEvent(new Event(event, { bubbles: true }));
  });
  await setValue(search, "부원", "input");
  expect(container.textContent).toContain("부원");
  await setValue(search, "없는 이름", "input");
  expect(container.textContent).toContain("조건에 맞는 멤버가 없어요.");
  await setValue(search, "", "input");
  const role = container.querySelector<HTMLSelectElement>('select[aria-label="역할로 거르기"]')!;
  await setValue(role, "CREW_CAPTAIN", "change");
  expect(container.textContent).toContain("조건에 맞는 멤버가 없어요.");
});

const renderRemovableMember = async (future: number) => {
  api.user.mockResolvedValue({userId:1,role:'CREW_MANAGER',crew:{crewId:17}});
  api.list.mockResolvedValue([{membershipId:102,accountId:2,displayName:'부원',crewRole:'CREW_MEMBER'}]);
  api.impact.mockResolvedValue({membershipId:102,accountId:2,alreadyRemoved:false,futureReservationCount:future,futureReservationDates:future?['2026-12-01']:[],retainedPassCount:1,unpaidChargeCount:2});
  await act(async()=>root.render(<CrewPermissions onBack={vi.fn()} />));
  const button=[...container.querySelectorAll('button')].find(b=>b.getAttribute('aria-label')==='부원 크루에서 내보내기')!;
  await act(async()=>button.click());
};
const fillReason = async () => {
  const input=container.querySelector('textarea')!;
  await act(async()=>{Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value')!.set!.call(input,'운영 규칙 위반');input.dispatchEvent(new Event('input',{bubbles:true}));});
};
it('blocks removal when future bookings or waitlists remain',async()=>{
  await renderRemovableMember(2);await fillReason();
  const dialog=container.querySelector('[role="dialog"]')!;
  expect(dialog.textContent).toContain('미래 숙박 예약·대기 2건을 먼저 정리');
  expect([...dialog.querySelectorAll('button')].find(b=>b.textContent==='내보내기')!.disabled).toBe(true);
  expect(api.remove).not.toHaveBeenCalled();
});
it('keeps reason on failure and retries the exact membership without deleting the account',async()=>{
  await renderRemovableMember(0);await fillReason();
  api.remove.mockRejectedValueOnce(new Error('temporary')).mockResolvedValueOnce({alreadyRemoved:true});
  const confirm=()=>[...container.querySelectorAll('[role="dialog"] button')].find(b=>b.textContent==='내보내기') as HTMLButtonElement;
  await act(async()=>confirm().click());
  expect(container.querySelector('textarea')!.value).toBe('운영 규칙 위반');
  await act(async()=>confirm().click());
  expect(api.remove).toHaveBeenLastCalledWith(17,102,'운영 규칙 위반');
  expect(container.querySelector('[role="dialog"]')).toBeNull();
  expect(container.textContent).not.toContain('부원');
});

it("shows members as a table with pass and join date on PC", async () => {
  viewport.desktop = true;
  api.list.mockResolvedValue([
    { accountId: 2, displayName: "부원", crewRole: "CREW_MEMBER", joinedAt: "2026-11-03T10:00:00" },
    { accountId: 3, displayName: "매니저", crewRole: "CREW_MANAGER", joinedAt: null },
  ]);
  api.passes.mockResolvedValue({ items: [
    { accountId: 2, name: "부원", studentNumber: null, role: "CREW_MEMBER", completedNights: 1,
      pass: { registered: true, name: "10박권", startsOn: null, endsOn: null, totalNights: 10, usedNights: 2, reservedNights: 0, remainingNights: 8 } },
  ], total: 1, page: 0, size: 30 });
  await act(async () => root.render(<CrewPermissions onBack={vi.fn()} />));
  expect(api.passes).toHaveBeenCalledWith(17, "", 0);
  const headers = Array.from(container.querySelectorAll("thead th")).map(th => th.textContent);
  expect(headers).toEqual(["이름", "역할", "이용권", "잔여", "가입일", "작업"]);
  const rows = Array.from(container.querySelectorAll("tbody tr")).map(tr => Array.from(tr.children).slice(0, 5).map(td => td.textContent));
  expect(rows).toContainEqual(["부원", "일반 멤버", "10박권", "8/10박", "2026.11.03"]);
  expect(rows).toContainEqual(["매니저", "크루 매니저", "–", "–", "–"]);
});

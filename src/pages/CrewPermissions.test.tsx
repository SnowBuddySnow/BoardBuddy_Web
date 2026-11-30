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
}));
vi.mock("../services/crew", () => ({ getApplicants: vi.fn().mockResolvedValue([]) }));
vi.mock("../services/user", () => ({ getUserInfo: api.user }));
vi.mock("../services/crewPermissions", () => ({
  listCrewMemberAccess: api.list,
  grantCrewManager: api.grant,
  revokeCrewManager: api.revoke,
  getMemberRemovalImpact: api.impact,
  removeCrewMember: api.remove,
}));
import CrewPermissions from "./CrewPermissions";
let root: ReturnType<typeof createRoot>, container: HTMLDivElement;
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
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
  const buttons = Array.from(container.querySelectorAll("button")).filter(
    (node) => node.textContent?.trim() === "크루 매니저",
  );
  expect(buttons).toHaveLength(1);
  expect(buttons.every((button) => button.disabled)).toBe(true);
  await act(async () => buttons.forEach((button) => button.click()));
  expect(api.grant).not.toHaveBeenCalled();
  expect(container.textContent).toContain("가입 승인");
  expect(container.textContent).not.toContain("이용권 관리");
});
it("uses one control to grant and revoke the crew manager role", async () => {
  api.user.mockResolvedValue({ role: "CREW_CAPTAIN", crew: { crewId: 17 } });
  await act(async () =>
    root.render(<CrewPermissions onBack={vi.fn()} canAssignRoles />),
  );
  const button = Array.from(container.querySelectorAll("button")).find(
    (node) => node.textContent?.trim() === "크루 매니저",
  )!;
  expect(button.disabled).toBe(false);
  await act(async () => button.click());
  expect(api.grant).toHaveBeenCalledWith(17, 2);
  expect(button.getAttribute("aria-pressed")).toBe("true");
  await act(async () => button.click());
  expect(api.revoke).toHaveBeenCalledWith(17, 2);
  expect(button.getAttribute("aria-pressed")).toBe("false");
});

const renderRemovableMember = async (future: number) => {
  api.user.mockResolvedValue({userId:1,role:'CREW_MANAGER',crew:{crewId:17}});
  api.list.mockResolvedValue([{membershipId:102,accountId:2,displayName:'부원',crewRole:'CREW_MEMBER'}]);
  api.impact.mockResolvedValue({membershipId:102,accountId:2,alreadyRemoved:false,futureReservationCount:future,futureReservationDates:future?['2026-12-01']:[],retainedPassCount:1,unpaidChargeCount:2});
  await act(async()=>root.render(<CrewPermissions onBack={vi.fn()} />));
  const button=[...container.querySelectorAll('button')].find(b=>b.textContent==='크루에서 내보내기')!;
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

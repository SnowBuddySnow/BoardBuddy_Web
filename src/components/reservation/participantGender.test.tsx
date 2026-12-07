// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ParticipantGenderToggle } from "./participantGender";
import { useShowParticipantGender } from "./useShowParticipantGender";

let root: ReturnType<typeof createRoot>, container: HTMLDivElement;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  localStorage.clear();
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

function Harness() {
  const [show, setShow] = useShowParticipantGender();
  return <ParticipantGenderToggle checked={show} onChange={setShow} />;
}

it("starts on, switches off and remembers the choice on this device", async () => {
  await act(async () => root.render(<Harness />));
  const toggle = () => container.querySelector('[role="switch"]')!;
  expect(toggle().getAttribute("aria-checked")).toBe("true");
  expect(toggle().textContent).toContain("성별 표시");
  await act(async () => (toggle() as HTMLButtonElement).click());
  expect(toggle().getAttribute("aria-checked")).toBe("false");
  expect(localStorage.getItem("boardbuddy_show_participant_gender")).toBe("off");

  await act(async () => root.unmount());
  root = createRoot(container);
  await act(async () => root.render(<Harness />));
  expect(toggle().getAttribute("aria-checked")).toBe("false");
});

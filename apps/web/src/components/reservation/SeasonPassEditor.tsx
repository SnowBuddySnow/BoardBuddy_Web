import { useCallback, useEffect, useRef, useState } from "react";
import { getApiErrorMessage } from "@boardbuddy/shared/lib/apiError";
import {
  getSeasonPass,
  saveSeasonPass,
  type SeasonPassSummary,
} from "@boardbuddy/shared/services/seasonStays";

import PassFields from "./PassFields";
import { passInput, validPassDraft } from "@boardbuddy/shared/lib/passDraft";
import { passChange } from "@boardbuddy/shared/lib/passChange";

export default function SeasonPassEditor({
  crewId,
  memberId,
  onSaved,
}: {
  crewId: number;
  memberId: number;
  onSaved: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [pass, setPass] = useState<SeasonPassSummary>();
  const [name, setName] = useState("5박권");
  const [nights, setNights] = useState("5");
  const [kind, setKind] = useState("5");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const restoreDraft = useCallback((value: SeasonPassSummary) => {
    setKind(
      !value.registered
        ? "5"
        : value.passType === "PAYG"
          ? "payg"
        : value.totalNights == null
          ? "unlimited"
          : [5, 10, 15].includes(value.totalNights) && value.name === `${value.totalNights}박권`
            ? String(value.totalNights)
            : "custom",
    );
    setName(value.name ?? "5박권");
    setNights(
      value.registered
        ? value.totalNights == null
          ? ""
          : String(value.totalNights)
        : "5",
    );
  }, []);
  useEffect(() => {
    setEditing(false);
    if (!memberId) return;
    let cancelled = false;
    setLoading(true);
    setPass(undefined);
    setMessage("");
    void getSeasonPass(crewId, Number(memberId))
      .then((value) => {
        if (cancelled) return;
        setPass(value);
        restoreDraft(value);
      })
      .catch(() => {
        if (!cancelled) setMessage("이용권을 불러오지 못했습니다.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [crewId, memberId, restoreDraft]);
  const save = async () => {
    if (lock.current || !pass || !memberId || !validPassDraft({ kind, name, nights })) return;
    lock.current = true;
    setBusy(true);
    setMessage("");
    try {
      const value = await saveSeasonPass(crewId, Number(memberId), {
        ...passInput({ kind, name, nights }),
      });
      setPass(value);
      setEditing(false);
      setMessage("이용권을 저장했습니다.");
      onSaved();
    } catch (err) {
      setMessage(
        getApiErrorMessage(err) ||
          "저장하지 못했습니다. 입력값과 권한을 확인해 주세요.",
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  return (
    <section
      aria-label="부원 이용권 정보"
      className="rounded-2xl border border-slate-200 bg-white p-4"
    >
      <h3 className="text-sm font-bold text-[#162660]">이용권 정보</h3>
      <div className="space-y-3 py-2 text-xs">
        {loading && <p role="status">이용권을 확인하고 있어요.</p>}
        {pass && (
          <section
            aria-label="선택한 부원 이용권"
            className="rounded-xl bg-slate-50 p-3 text-[#162660]"
          >
            <h3 className="text-sm font-bold">
              {pass.registered ? pass.name : "이용권 미등록"}
            </h3>
            {pass.registered && (
              <>
                <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {[
                    [
                      "총 박수",
                      pass.passType === "PAYG" ? "선불 박수 없음" : pass.totalNights == null
                        ? "무제한"
                        : `${pass.totalNights}박`,
                    ],
                    ["이용 완료", `${pass.usedNights}박`],
                    ["확정 예약", `${pass.reservedNights}박`],
                    [
                      "잔여",
                      pass.passType === "PAYG" ? "방문 시 정산" : pass.remainingNights == null
                        ? "무제한"
                        : `${pass.remainingNights}박`,
                    ],
                  ].map(([label, value]) => (
                    <div key={label}>
                      <dt className="text-xs text-slate-500">{label}</dt>
                      <dd className="mt-1 text-sm font-bold">{value}</dd>
                    </div>
                  ))}
                </dl>
              </>
            )}
          </section>
        )}
        {pass && !editing && (
          <button
            type="button"
            onClick={() => {
              restoreDraft(pass);
              setEditing(true);
            }}
            className="reservation-secondary min-h-11 w-full"
          >
            {pass.registered ? "이용권 수정" : "이용권 등록"}
          </button>
        )}
        {pass && editing && (
          <div className="space-y-3 border-t border-slate-100 pt-3">
            <PassFields paygNightFeeKrw={pass.paygPerNightFeeKrw} value={{ kind, name, nights }} disabled={busy} onChange={draft => { setKind(draft.kind); setName(draft.name); setNights(draft.nights); }} />
            {validPassDraft({ kind, name, nights }) && <div className="rounded-xl bg-slate-50 p-3 text-sm leading-6" aria-label="이용권 변경 미리보기">
              <p>{pass.name || '이용권 없음'} → {name.trim()} · {kind === "payg" ? "이용 방식 " : "잔여 "}{passChange(pass, passInput({ kind, name, nights })).remainingTo}</p>
              {passChange(pass, passInput({ kind, name, nights })).overCommitted && <p className="text-amber-800">이미 이용하거나 확정한 박수가 한도보다 많아 잔여는 0박입니다. 기존 예약은 유지돼요.</p>}
            </div>}
            <p className="leading-5 text-slate-500">
              이용 {pass.usedNights}박 · 확정 예약 {pass.reservedNights}박
              <br />
              풀상주권도 날짜별 정원을 초과하면 대기해요.
            </p>
            <button
              onClick={() => void save()}
              disabled={busy || !validPassDraft({ kind, name, nights })}
              className="reservation-primary min-h-10 w-full px-3 py-2"
            >
              {busy ? "저장 중…" : "이용권 저장"}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => setEditing(false)}
              className="min-h-11 w-full text-slate-500"
            >
              수정 취소
            </button>
          </div>
        )}
        {message && (
          <p role="status" className="leading-5 text-slate-600">
            {message}
          </p>
        )}
      </div>
    </section>
  );
}

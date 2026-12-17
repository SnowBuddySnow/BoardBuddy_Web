import { useEffect, useState } from "react";
import { Skeleton } from "./Skeleton";
import { getMyCrewCalendar } from "../services/crew";
import {
  localDateKey,
  reservationOn,
  reservationState,
} from "@boardbuddy/shared/lib/personalCalendar";
import type { MyReservation } from "@boardbuddy/shared/types/api";

export default function PersonalCalendarPreview({
  crewId,
  onOpen,
}: {
  crewId: number;
  onOpen: () => void;
}) {
  const [days] = useState(() =>
    Array.from({ length: 14 }, (_, offset) => {
      const date = new Date();
      date.setHours(12, 0, 0, 0);
      date.setDate(date.getDate() - date.getDay() + offset);
      return date;
    }),
  );
  const [items, setItems] = useState<MyReservation[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let cancelled = false;
    const months = [
      ...new Set(days.map((date) => localDateKey(date).slice(0, 7))),
    ];
    setLoading(true);
    setFailed(false);
    setItems([]);
    void Promise.all(
      months.map((month) => getMyCrewCalendar(crewId, `${month}-01`)),
    )
      .then((results) => {
        if (!cancelled)
          setItems(results.flatMap((item) => item.my_reservations));
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [crewId, days]);
  return (
    <section
      aria-label="나의 2주 달력"
      className="rounded-[20px] bg-brand-navy-tint p-3"
    >
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-bold text-[#162660]">
          나의 달력{" "}
          <span className="ml-1 text-xs font-normal text-slate-600">
            {[...new Set(days.map((date) => date.getMonth() + 1))].join("·")}월
          </span>
        </h2>
        <button onClick={onOpen} className="min-h-10 text-xs text-blue-700">
          전체 보기 →
        </button>
      </div>
      {failed ? (
        <p role="status" className="text-xs text-slate-500">
          현황을 불러오지 못했습니다. 전체 보기에서 다시 확인해 주세요.
        </p>
      ) : loading ? (
        <div role="status" aria-label="일정을 확인하고 있어요" className="grid grid-cols-7 gap-1 rounded-2xl bg-white p-2">
          {Array.from({ length: 14 }, (_, index) => <Skeleton key={index} className="h-11 rounded-lg" />)}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-7 gap-1 rounded-2xl bg-white p-2">
            {["일", "월", "화", "수", "목", "금", "토"].map((day) => (
              <span
                key={day}
                className="pb-1 text-center text-xs text-slate-500"
              >
                {day}
              </span>
            ))}
            {days.map((date) => {
              const key = localDateKey(date);
              const state = reservationState(reservationOn(items, key)?.status);
              return (
                <button
                  key={key}
                  onClick={onOpen}
                  aria-label={`${key} ${state === "confirmed" ? "예약 확정" : state === "pending_approval" ? "승인 대기" : state === "waiting" ? "예약 대기" : "예약 없음"}`}
                  className="flex min-h-11 min-w-0 flex-col items-center justify-center gap-1 rounded-lg bg-white text-xs"
                >
                  <span
                    className={`flex h-6 w-6 items-center justify-center rounded-full ${state === "confirmed" ? "bg-[#162660] text-white" : state === "waiting" || state === "pending_approval" ? "bg-slate-500 text-white" : "text-slate-700"}`}
                  >
                    {date.getDate()}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="mt-3 flex justify-end gap-3 text-xs text-slate-600">
            <span className="flex items-center gap-1">
              <i
                aria-hidden="true"
                className="h-2 w-2 rounded-full bg-[#162660]"
              />
              확정
            </span>
            <span className="flex items-center gap-1">
              <i
                aria-hidden="true"
                className="h-2 w-2 rounded-full bg-slate-500"
              />
              대기
            </span>
          </div>
        </>
      )}
    </section>
  );
}

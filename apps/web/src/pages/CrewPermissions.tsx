import CrewMember from './CrewMember';
import { getApplicants } from '../services/crew';
import { getApiErrorMessage } from '@boardbuddy/shared/lib/apiError';
import { getMemberRemovalImpact, removeCrewMember, type MemberRemovalImpact } from '../services/crewPermissions';
import { useEffect, useState } from "react";
import { ChevronLeft, UserRound } from "lucide-react";
import { getUserInfo } from "../services/user";
import {
  grantCrewManager,
  listCrewMemberAccess,
  revokeCrewManager,
  type CrewMemberAccess,
} from "../services/crewPermissions";
import { crewRoleLabel } from "@boardbuddy/shared/constants/displayLabels";
import SearchField from "../components/SearchField";
import MemberDetailSheet from "../components/MemberDetailSheet";
import { isCrewManagerRole, PASS_PERMISSION_NOTE } from "@boardbuddy/shared/constants/crewRole";
import "../components/reservation/reservation.css";
import { useDesktopViewport } from "../hooks/useDesktopViewport";
import { listSeasonPassMembers, type SeasonPassSummary } from "@boardbuddy/shared/services/seasonStays";

interface CrewPermissionsProps {
  onBack: () => void;
  onPermissionsChanged?: () => void;
  initialSection?: "permissions" | "passes" | "applicants";
  onSectionChange?: (section: "permissions" | "applicants") => void;
  canAssignRoles?: boolean;
}

export default function CrewPermissions({
  onBack,
  onPermissionsChanged,
  initialSection = "permissions",
  canAssignRoles = false,
  onSectionChange,
}: CrewPermissionsProps) {
  const [section, setSection] = useState(initialSection === 'applicants' ? 'applicants' : 'permissions');
  const [crewName, setCrewName] = useState('현재 크루');
  const [actorId, setActorId] = useState<number>();
  const [pendingCount, setPendingCount] = useState<number>();
  const [captain, setCaptain] = useState(false);
  const [transferred, setTransferred] = useState(false);
  const [notice, setNotice] = useState('');
  const canEditRoles = canAssignRoles && !transferred;
  const [removal, setRemoval] = useState<CrewMemberAccess>();
  const [impact, setImpact] = useState<MemberRemovalImpact>();
  const [reason, setReason] = useState('');
  const [removing, setRemoving] = useState(false);
  const [removalError, setRemovalError] = useState('');
  useEffect(() => { setSection(initialSection === 'applicants' ? 'applicants' : 'permissions'); }, [initialSection]);
  const inspectRemoval = async (member: CrewMemberAccess, retry = false) => {
    if (!crewId || !member.membershipId) return;
    setRemoval(member); setImpact(undefined); if (!retry) setReason(''); setRemovalError('');
    try { setImpact(await getMemberRemovalImpact(crewId, member.membershipId)); }
    catch (e) { setRemovalError(getApiErrorMessage(e) || '내보내기 영향을 확인하지 못했습니다.'); }
  };
  const confirmRemoval = async () => {
    if (!crewId || !removal?.membershipId || !impact || impact.futureReservationCount || !reason.trim() || removing) return;
    setRemoving(true); setRemovalError('');
    try { await removeCrewMember(crewId, removal.membershipId, reason); setMembers(current => current.filter(m => m.membershipId !== removal.membershipId)); setRemoval(undefined); onPermissionsChanged?.(); }
    catch (e) { setRemovalError(getApiErrorMessage(e) || '내보내지 못했습니다. 현재 상태를 다시 확인해 주세요.'); }
    finally { setRemoving(false); }
  };
  const [canManageCrew, setCanManageCrew] = useState(false);
  const [crewId, setCrewId] = useState<number | null>(null);
  const [members, setMembers] = useState<CrewMemberAccess[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<"ALL" | CrewMemberAccess["crewRole"]>("ALL");
  const [sort, setSort] = useState<"name" | "joined">("name");
  const [detail, setDetail] = useState<CrewMemberAccess>();
  const [changingRole, setChangingRole] = useState(false);
  const [error, setError] = useState("");
  const isDesktop = useDesktopViewport();
  // PC shows passes as table columns (#16). Null means not loaded or not allowed: the columns show "–".
  const [passes, setPasses] = useState<Map<number, SeasonPassSummary> | null>(null);
  useEffect(() => {
    if (!isDesktop || !crewId || section !== "permissions") return;
    let alive = true;
    void (async () => {
      const found = new Map<number, SeasonPassSummary>();
      try {
        for (let page = 0; page < 20; page += 1) {
          const result = await listSeasonPassMembers(crewId, "", page);
          result.items.forEach(item => found.set(item.accountId, item.pass));
          if ((page + 1) * result.size >= result.total || result.items.length === 0) break;
        }
        if (alive) setPasses(found);
      } catch {
        if (alive) setPasses(null);
      }
    })();
    return () => { alive = false; };
  }, [isDesktop, crewId, section]);

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const user = await getUserInfo();
      if (!user.crew?.crewId) {
        setError("소속 크루를 찾을 수 없습니다.");
        return;
      }
      if (!isCrewManagerRole(user.role)) {
        setError("크루장과 크루 매니저만 크루를 관리할 수 있어요.");
        return;
      }
      setActorId(user.userId);
      setCaptain(user.role === 'CREW_CAPTAIN');
      setCanManageCrew(true);
      setCrewId(user.crew.crewId);
      setCrewName(user.crew.crewName || '현재 크루');
      void getApplicants(user.crew.crewId).then(items => setPendingCount(items.length)).catch(() => setPendingCount(undefined));
    } catch {
      setError("크루 권한 정보를 불러오지 못했습니다.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);
  useEffect(() => {
    if (!canManageCrew || !crewId || section !== "permissions") return;
    let cancelled = false;
    setLoading(true);
    setError("");
    void listCrewMemberAccess(crewId)
      .then((value) => {
        if (!cancelled) setMembers(value);
      })
      .catch(() => {
        if (!cancelled) setError("크루 권한 정보를 불러오지 못했습니다.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [canManageCrew, crewId, section]);

  const toggleCrewManager = async (member: CrewMemberAccess) => {
    if (!canEditRoles || changingRole || crewId == null || member.crewRole === "CREW_CAPTAIN")
      return;
    const nextRole = member.crewRole === "CREW_MANAGER" ? "CREW_MEMBER" : "CREW_MANAGER";
    setChangingRole(true);
    setError("");
    try {
      if (nextRole === "CREW_MEMBER") {
        await revokeCrewManager(crewId, member.accountId);
      } else {
        await grantCrewManager(crewId, member.accountId);
      }
      setMembers((current) =>
        current.map((item) =>
          item.accountId === member.accountId
            ? { ...item, crewRole: nextRole }
            : item,
        ),
      );
      onPermissionsChanged?.();
    } catch {
      setError(
        "크루 매니저 권한을 변경할 수 없습니다. 계정 권한을 확인해 주세요.",
      );
    } finally {
      setChangingRole(false);
    }
  };

  const normalizedQuery = query.trim().toLowerCase();
  const visibleMembers = members.filter(member =>
    (roleFilter === "ALL" || member.crewRole === roleFilter)
    && (!normalizedQuery || (member.displayName || `User ${member.accountId}`).toLowerCase().includes(normalizedQuery)))
    .sort((a, b) => sort === "joined"
      ? (b.joinedAt ?? "").localeCompare(a.joinedAt ?? "")
      : (a.displayName ?? "").localeCompare(b.displayName ?? "", "ko"));

  const roleBadge = (member: CrewMemberAccess) => (
    <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold ${
      member.crewRole === "CREW_CAPTAIN"
        ? "bg-[#162660] text-white"
        : member.crewRole === "CREW_MANAGER"
          ? "bg-blue-50 text-blue-800 ring-1 ring-blue-200"
          : "bg-zinc-100 text-zinc-700"
    }`}>
      {crewRoleLabel[member.crewRole]}
    </span>
  );
  const memberActions = (member: CrewMemberAccess, name: string) => {
    const canRemove = member.accountId !== actorId && member.crewRole !== 'CREW_CAPTAIN' && (captain || member.crewRole === 'CREW_MEMBER');
    const canToggleRole = canEditRoles && member.crewRole !== "CREW_CAPTAIN";
    const roleAction = member.crewRole === "CREW_MANAGER" ? "매니저 해제" : "매니저 지정";
    if (!canRemove && !canToggleRole) return null;
    return (
      <div className="flex shrink-0 items-center justify-end gap-1.5">
        {canRemove && <button type="button" aria-label={`${name} 크루에서 내보내기`} disabled={!member.membershipId || changingRole || removing} onClick={() => void inspectRemoval(member)} className="h-8 whitespace-nowrap rounded-lg border border-red-200 px-2.5 text-xs font-bold text-red-700 hover:bg-red-50 disabled:opacity-50">내보내기</button>}
        {canToggleRole && (
          <button
            type="button"
            disabled={changingRole}
            onClick={() => void toggleCrewManager(member)}
            aria-label={`${name} ${roleAction}`}
            className={`h-8 whitespace-nowrap rounded-lg border px-2.5 text-xs font-bold transition-colors disabled:opacity-50 ${
              member.crewRole === "CREW_MANAGER"
                ? "border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50"
                : "border-[#162660] bg-[#162660] text-white hover:bg-[#233d88]"
            }`}
          >
            {roleAction}
          </button>
        )}
      </div>
    );
  };
  const passCells = (member: CrewMemberAccess) => {
    const pass = passes?.get(member.accountId);
    if (!pass) return { name: "–", remaining: "–" };
    if (!pass.registered) return { name: "없음", remaining: "–" };
    return {
      name: pass.name ?? "이용권",
      remaining: pass.totalNights == null ? "무제한" : `${pass.remainingNights ?? 0}/${pass.totalNights}박`,
    };
  };
  const joinedLabel = (joinedAt?: string | null) => joinedAt ? joinedAt.slice(0, 10).replace(/-/g, ".") : "–";

  return (
    <div className="reservation-shell flex h-full flex-1 flex-col overflow-hidden bg-[#FAF8F3]">
      <header className="reservation-header">
        <button type="button" onClick={onBack} aria-label="뒤로 가기" className="reservation-back">
          <ChevronLeft className="h-5 w-5" />
        </button>
        <h1>멤버·권한 관리</h1>
        <div className="reservation-header-action" />
      </header>

      <div data-page-main className="flex-1 overflow-y-auto p-6">
        {canManageCrew && (
          <nav
            aria-label="멤버 관리 메뉴"
            className="mx-auto mb-4 grid max-w-3xl grid-cols-2 gap-2 rounded-2xl bg-slate-100 p-1"
          >
            {(
              [
                ["permissions", "멤버·권한"],
                ["applicants", "가입 승인"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-current={section === key ? "page" : undefined}
                onClick={() => { setSection(key); onSectionChange?.(key); }}
                className={`min-h-11 rounded-xl text-sm font-semibold ${section === key ? "bg-white text-[#162660] shadow-sm" : "text-slate-500"}`}
              >
                {label}{key === 'applicants' && pendingCount !== undefined && <span className="ml-2 rounded-full bg-blue-100 px-2 py-0.5">{pendingCount}</span>}
              </button>
            ))}
          </nav>
        )}
        {section === "permissions" && !loading && members.length > 0 && (
          <div className="mx-auto mb-3 flex max-w-3xl flex-col gap-2 sm:flex-row">
            <SearchField
              type="search"
              aria-label="멤버 이름 검색"
              placeholder="이름으로 검색"
              value={query}
              onChange={event => setQuery(event.target.value)}
              className="flex-1"
            />
            <select
              aria-label="역할로 거르기"
              value={roleFilter}
              onChange={event => setRoleFilter(event.target.value as typeof roleFilter)}
              className="min-h-12 rounded-2xl border border-zinc-200 bg-white px-4 text-sm font-semibold text-zinc-800"
            >
              <option value="ALL">모든 역할</option>
              <option value="CREW_CAPTAIN">{crewRoleLabel.CREW_CAPTAIN}</option>
              <option value="CREW_MANAGER">{crewRoleLabel.CREW_MANAGER}</option>
              <option value="CREW_MEMBER">{crewRoleLabel.CREW_MEMBER}</option>
            </select>
            <select
              aria-label="정렬"
              value={sort}
              onChange={event => setSort(event.target.value as typeof sort)}
              className="min-h-12 rounded-2xl border border-zinc-200 bg-white px-4 text-sm font-semibold text-zinc-800"
            >
              <option value="name">이름순</option>
              <option value="joined">최근 가입순</option>
            </select>
          </div>
        )}
        {error && (!canManageCrew || section === "permissions") && (
          <p
            role="alert"
            className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            {error}
          </p>
        )}
        {canManageCrew && crewId && section === "applicants" ? (
          <CrewMember key="join-requests" embedded management onPendingCountChange={setPendingCount} initialTab="applicants" onBack={onBack} />
        ) : loading ? (
          <div className="flex h-40 items-center justify-center text-sm text-zinc-500">
            권한 정보를 불러오는 중...
          </div>
        ) : (
          <div className="mx-auto max-w-3xl overflow-hidden rounded-lg border border-zinc-200 bg-white">
            {!canAssignRoles && canManageCrew && (
              <p className="border-b border-slate-100 px-5 py-3 text-xs text-slate-500">
                역할 변경은 크루장만 할 수 있어요. {PASS_PERMISSION_NOTE}
              </p>
            )}
            <p className="border-b border-slate-100 px-5 py-2.5 text-xs font-semibold text-slate-600">
              멤버 {members.length}명{visibleMembers.length !== members.length ? ` 중 ${visibleMembers.length}명 표시` : ''} · 이름을 누르면 운영진 전용 상세를 볼 수 있어요.
            </p>
            {visibleMembers.length === 0 && (
              <p role="status" className="px-5 py-6 text-center text-sm text-zinc-600">조건에 맞는 멤버가 없어요.</p>
            )}
            {isDesktop && visibleMembers.length > 0 ? (
              <table className="w-full text-left text-sm">
                <caption className="sr-only">멤버 목록: 이름, 역할, 이용권, 잔여, 가입일</caption>
                <thead className="bg-slate-50 text-xs font-bold text-slate-600">
                  <tr>
                    <th scope="col" className="px-5 py-2.5">이름</th>
                    <th scope="col" className="px-3 py-2.5">역할</th>
                    <th scope="col" className="px-3 py-2.5">이용권</th>
                    <th scope="col" className="px-3 py-2.5">잔여</th>
                    <th scope="col" className="px-3 py-2.5">가입일</th>
                    <th scope="col" className="px-5 py-2.5 text-right"><span className="sr-only">작업</span></th>
                  </tr>
                </thead>
                <tbody>
                  {visibleMembers.map((member) => {
                    const name = member.displayName || `User ${member.accountId}`;
                    const pass = passCells(member);
                    return (
                      <tr key={member.accountId} className="border-t border-zinc-100">
                        <th scope="row" className="px-5 py-2 font-normal">
                          <button type="button" onClick={() => setDetail(member)} aria-label={`${name} 상세 보기`} className="min-h-9 max-w-48 truncate text-left text-sm font-bold text-zinc-900 underline-offset-2 hover:underline">
                            {name}
                          </button>
                        </th>
                        <td className="px-3 py-2">{roleBadge(member)}</td>
                        <td className="px-3 py-2 text-zinc-700">{pass.name}</td>
                        <td className="px-3 py-2 tabular-nums text-zinc-700">{pass.remaining}</td>
                        <td className="px-3 py-2 tabular-nums text-zinc-600">{joinedLabel(member.joinedAt)}</td>
                        <td className="px-5 py-2">{memberActions(member, name)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : visibleMembers.map((member) => {
              const name = member.displayName || `User ${member.accountId}`;
              return (
              <div
                key={member.accountId}
                className="flex items-center justify-between gap-3 border-b border-zinc-100 px-4 py-3 last:border-b-0 sm:px-5"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <UserRound aria-hidden="true" className="h-4 w-4 shrink-0 text-zinc-400" />
                    <button type="button" onClick={() => setDetail(member)} aria-label={`${name} 상세 보기`} className="min-h-9 truncate text-left text-sm font-bold text-zinc-900 underline-offset-2 hover:underline">
                      {name}
                    </button>
                  </div>
                  <span className="mt-1 block">{roleBadge(member)}</span>
                </div>
                {memberActions(member, name)}
              </div>
              );
            })}
          </div>
        )}
        {notice && <p role="status" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-950">{notice}</p>}
        {detail && crewId && <MemberDetailSheet key={detail.accountId} crewId={crewId} member={members.find(item => item.accountId === detail.accountId) ?? detail} showSeason
          canChangeRole={canEditRoles} roleBusy={changingRole}
          onTransferCaptain={captain && detail.accountId !== actorId && detail.crewRole !== 'CREW_CAPTAIN' ? () => {
            setMembers(current => current.map(member => member.accountId === detail.accountId ? { ...member, crewRole: 'CREW_CAPTAIN' } : member.accountId === actorId ? { ...member, crewRole: 'CREW_MANAGER' } : member));
            setCaptain(false); setTransferred(true); setDetail(undefined);
            setNotice('크루장을 넘겼어요. 나는 크루 매니저로 남아요.');
            onPermissionsChanged?.();
          } : undefined}
          onToggleRole={() => void toggleCrewManager(members.find(item => item.accountId === detail.accountId) ?? detail)} onClose={() => setDetail(undefined)} />}
        {removal && <div role="dialog" aria-modal="true" aria-labelledby="member-removal-title" className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"><section className="max-h-[85dvh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-5"><h2 id="member-removal-title" className="text-lg font-bold">{removal.displayName || '이 멤버'}님을 크루에서 내보낼까요?</h2><p className="mt-2 text-sm text-slate-600">{crewName}의 소속만 종료합니다. 계정과 과거 기록은 삭제되지 않습니다. 이벤트 참가는 자동 취소되지 않으며, 기존 이용권은 새 소속으로 자동 이전되지 않습니다.</p>{impact ? <div className="my-3 rounded-xl bg-slate-50 p-3 text-sm"><p>보존할 이용권 {impact.retainedPassCount}개 · 미입금 정산 {impact.unpaidChargeCount}건</p>{impact.futureReservationCount > 0 ? <p role="alert" className="mt-2 font-bold text-red-700">미래 숙박 예약·대기 {impact.futureReservationCount}건을 먼저 정리해 주세요: {impact.futureReservationDates.join(', ')}</p> : <p className="mt-2">미래 숙박 예약·대기가 없어 소속을 종료할 수 있습니다.</p>}</div> : !removalError && <p role="status" className="my-3">예약·이용권 영향을 확인하고 있어요…</p>}<label className="mt-3 block text-sm font-bold">내보내기 사유<textarea aria-label="내보내기 사유" value={reason} onChange={e => setReason(e.target.value)} disabled={removing} maxLength={300} rows={3} className="reservation-input mt-1 w-full" /></label>{removalError && <p role="alert" className="mt-3 text-sm text-red-700">{removalError}</p>}<div className="mt-4 flex gap-3"><button disabled={removing} onClick={() => setRemoval(undefined)} className="reservation-secondary flex-1 py-3">취소</button>{removalError && <button disabled={removing} onClick={() => void inspectRemoval(removal, true)} className="reservation-secondary flex-1">다시 확인</button>}<button disabled={removing || !impact || impact.futureReservationCount > 0 || !reason.trim()} onClick={() => void confirmRemoval()} className="flex-1 rounded-xl bg-red-700 py-3 font-bold text-white disabled:opacity-40">{removing ? '처리 중…' : '내보내기'}</button></div></section></div>}
      </div>
    </div>
  );
}

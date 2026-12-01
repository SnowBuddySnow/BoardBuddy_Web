import SeasonHousePolicySettings from './SeasonHousePolicySettings';
import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Home,
  Link2,
  RefreshCw,
  Save,
  Trash2,
  Users,
} from 'lucide-react';
import { ReservationLayout } from '../components/reservation/ReservationLayout';
import { getUserInfo } from '../services/user';
import { isCrewManagerRole } from '../constants/crewRole';
import {
  BADGE_COLOR_STYLES,
  buildSeasonHouseInviteUrl,
  createSeasonHouseForCrew,
  createSeasonHouseInvitation,
  disconnectSeasonHouseCrew,
  getBadgeColorStyle,
  getSeasonHouseForCrew,
  listSeasonHouseInvitations,
  revokeSeasonHouseInvitation,
  updateSeasonHouseCrewLink,
  updateSeasonHousePolicy,
  type ConnectedCrewView,
  type SeasonHouseBadgeColor,
  type SeasonHouseDetailView,
  type SeasonHouseInvitationView,
} from '../services/seasonHouse';
import type { GuestApprovalMode } from '../services/seasonHouseMatrix';
import { getApiErrorMessage, getApiErrorStatus } from '../lib/apiError';

interface SeasonHouseSettingsProps {
  onBack: () => void;
  onSaved?: () => void;
}

const BADGE_COLORS: SeasonHouseBadgeColor[] = ['BLUE', 'EMERALD', 'AMBER', 'VIOLET', 'ROSE', 'SLATE'];

const GUEST_MODES: { value: GuestApprovalMode; label: string }[] = [
  { value: 'INVITE_REQUIRED', label: '초대 링크 필수 (자동 접수)' },
  { value: 'INVITE_WITH_MANAGER_APPROVAL', label: '초대 링크 + 운영진 승인 필요' },
  { value: 'OPEN_LINK', label: '열린 링크' },
];

export default function SeasonHouseSettings({ onBack, onSaved }: SeasonHouseSettingsProps) {
  const [loading, setLoading] = useState(true);
  const [crewId, setCrewId] = useState<number | null>(null);
  const [canManage, setCanManage] = useState(false);
  const [house, setHouse] = useState<SeasonHouseDetailView | null>(null);
  const [invitations, setInvitations] = useState<SeasonHouseInvitationView[]>([]);
  const [error, setError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [versionConflict, setVersionConflict] = useState(false);

  // Common policy form
  const [name, setName] = useState('');
  const [savingPolicy, setSavingPolicy] = useState(false);
  const [policyDirty, setPolicyDirty] = useState(false);
  const [policyReloadKey, setPolicyReloadKey] = useState(0);

  // Per-crew editable drafts keyed by crewId
  const [crewDrafts, setCrewDrafts] = useState<
    Record<
      number,
      {
        guaranteedCapacity: number;
        displayLabel: string;
        badgeColor: SeasonHouseBadgeColor;
        teachingEnabled: boolean;
        guestEnabled: boolean;
        guestApprovalMode: GuestApprovalMode;
        guestPerNightFeeKrw: number;
      }
    >
  >({});
  const [savingCrewId, setSavingCrewId] = useState<number | null>(null);

  // Create house form (when crew has no active season house)
  const [newHouseName, setNewHouseName] = useState('');
  const [newHouseCapacity, setNewHouseCapacity] = useState(12);
  const [creatingHouse, setCreatingHouse] = useState(false);

  // Invitation form
  const [proposedQuota, setProposedQuota] = useState(0);
  const [inviteHours, setInviteHours] = useState(72);
  const [issuedUrl, setIssuedUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const [creatingInvite, setCreatingInvite] = useState(false);

  const hydrate = useCallback((detail: SeasonHouseDetailView | null) => {
    setHouse(detail);
    if (!detail) return;
    setName(detail.name);
    const drafts: typeof crewDrafts = {};
    detail.crews.forEach((c) => {
      drafts[c.crewId] = {
        guaranteedCapacity: c.guaranteedCapacity,
        displayLabel: c.displayLabel ?? '',
        badgeColor: c.badgeColor,
        teachingEnabled: c.teachingEnabled,
        guestEnabled: c.guestEnabled,
        guestApprovalMode: c.guestApprovalMode,
        guestPerNightFeeKrw: c.guestPerNightFeeKrw,
      };
    });
    setCrewDrafts(drafts);
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    setVersionConflict(false);
    try {
      const user = await getUserInfo();
      if (!user.crew || !isCrewManagerRole(user.role)) {
        setCanManage(false);
        setLoading(false);
        return;
      }
      setCrewId(user.crew.crewId);
      setCanManage(true);
      setNewHouseName(`${user.crew.crewName} 시즌방`);
      const detail = await getSeasonHouseForCrew(user.crew.crewId);
      hydrate(detail);
      setPolicyReloadKey((k) => k + 1);
      if (detail) {
        const invList = await listSeasonHouseInvitations(detail.seasonHouseId);
        setInvitations(invList);
      } else {
        setInvitations([]);
      }
    } catch (err) {
      setError(getApiErrorMessage(err) || '시즌방 설정을 불러오지 못했습니다.');
    } finally {
      setLoading(false);
    }
  }, [hydrate]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const totalDraftGuaranteed = house
    ? house.crews.reduce((sum, c) => sum + (crewDrafts[c.crewId]?.guaranteedCapacity ?? c.guaranteedCapacity), 0)
    : 0;
  const dailyCapacity = house?.dailyCapacity ?? 12;
  const remainingSharedPool = Math.max(0, dailyCapacity - totalDraftGuaranteed);
  const nameDirty = Boolean(house && name.trim() !== house.name);
  const crewDraftsDirty = Boolean(
    house?.crews.some((c) => {
      const d = crewDrafts[c.crewId];
      if (!d) return false;
      const isOwnCrew = c.crewId === house.myCrewId;
      const sharedChanged =
        d.guaranteedCapacity !== c.guaranteedCapacity ||
        d.displayLabel.trim() !== (c.displayLabel ?? '') ||
        d.badgeColor !== c.badgeColor;
      const ownOnlyChanged =
        isOwnCrew &&
        (d.teachingEnabled !== c.teachingEnabled ||
          d.guestEnabled !== c.guestEnabled ||
          d.guestApprovalMode !== c.guestApprovalMode ||
          d.guestPerNightFeeKrw !== c.guestPerNightFeeKrw);
      return sharedChanged || ownOnlyChanged;
    })
  );
  const hasUnsavedChanges = policyDirty || nameDirty || crewDraftsDirty;

  const handleSaveCommonPolicy = async () => {
    if (!house || savingPolicy) return;
    setSavingPolicy(true);
    setError('');
    setStatusMessage('');
    setVersionConflict(false);
    try {
      const updated = await updateSeasonHousePolicy(house.seasonHouseId, { expectedVersion: house.version, name: name.trim() });
      hydrate(updated);
      setStatusMessage('시즌방 공통 설정을 저장했습니다.');
      onSaved?.();
    } catch (err) {
      if (getApiErrorStatus(err) === 409) {
        setVersionConflict(true);
      }
      setError(getApiErrorMessage(err) || '시즌방 공통 설정 저장에 실패했습니다.');
    } finally {
      setSavingPolicy(false);
    }
  };

  const handleSaveCrewLink = async (crew: ConnectedCrewView) => {
    if (!house || savingCrewId != null) return;
    const draft = crewDrafts[crew.crewId];
    if (!draft) return;
    setSavingCrewId(crew.crewId);
    setError('');
    setStatusMessage('');
    setVersionConflict(false);
    try {
      const isOwnCrew = crew.crewId === house.myCrewId;
      const updated = await updateSeasonHouseCrewLink(house.seasonHouseId, crew.crewId, {
        expectedVersion: house.version,
        guaranteedCapacity: draft.guaranteedCapacity,
        displayLabel: draft.displayLabel.trim(),
        clearDisplayLabel: draft.displayLabel.trim() === '',
        badgeColor: draft.badgeColor,
        ...(isOwnCrew
          ? {
              teachingEnabled: draft.teachingEnabled,
              guestEnabled: draft.guestEnabled,
              guestApprovalMode: draft.guestApprovalMode,
              guestPerNightFeeKrw: draft.guestPerNightFeeKrw,
            }
          : {}),
      });
      hydrate(updated);
      setStatusMessage(`'${crew.crewName}' 설정을 저장했습니다.`);
      onSaved?.();
    } catch (err) {
      if (getApiErrorStatus(err) === 409) {
        setVersionConflict(true);
      }
      setError(getApiErrorMessage(err) || '크루별 시즌방 설정 저장에 실패했습니다.');
    } finally {
      setSavingCrewId(null);
    }
  };

  const handleCreateHouse = async () => {
    if (!crewId || creatingHouse || !newHouseName.trim()) return;
    setCreatingHouse(true);
    setError('');
    try {
      const created = await createSeasonHouseForCrew(crewId, {
        name: newHouseName.trim(),
        dailyCapacity: newHouseCapacity,
        capacityLimited: true,
      });
      hydrate(created);
      setStatusMessage('새 시즌방을 생성했습니다.');
      onSaved?.();
    } catch (err) {
      setError(getApiErrorMessage(err) || '시즌방 생성에 실패했습니다.');
    } finally {
      setCreatingHouse(false);
    }
  };

  const handleCreateInvite = async () => {
    if (!house || creatingInvite) return;
    setCreatingInvite(true);
    setError('');
    setIssuedUrl('');
    try {
      const created = await createSeasonHouseInvitation(house.seasonHouseId, {
        proposedGuaranteedCapacity: proposedQuota,
        expiresInHours: inviteHours,
      });
      setIssuedUrl(buildSeasonHouseInviteUrl(created.token));
      setInvitations((prev) => [created.invitation, ...prev]);
      setStatusMessage('공동 사용 초대 링크를 발급했습니다. 평문 링크는 지금 한 번만 표시됩니다.');
    } catch (err) {
      setError(getApiErrorMessage(err) || '초대 링크를 만들지 못했습니다.');
    } finally {
      setCreatingInvite(false);
    }
  };

  const handleRevokeInvite = async (invitationId: string) => {
    if (!house) return;
    try {
      await revokeSeasonHouseInvitation(house.seasonHouseId, invitationId);
      setInvitations((prev) =>
        prev.map((inv) => (inv.id === invitationId ? { ...inv, status: 'REVOKED' } : inv))
      );
    } catch (err) {
      setError(getApiErrorMessage(err) || '초대 링크를 회수하지 못했습니다.');
    }
  };

  const handleDisconnect = async (target: ConnectedCrewView) => {
    if (!house) return;
    const isSelf = target.crewId === house.myCrewId;
    const ok = window.confirm(
      isSelf
        ? `'${house.name}' 공동 시즌방에서 우리 크루 연결을 해제할까요?`
        : `'${target.crewName}' 크루를 이 시즌방에서 연결 해제할까요?`
    );
    if (!ok) return;
    setError('');
    try {
      const updated = await disconnectSeasonHouseCrew(house.seasonHouseId, target.crewId, false);
      if (isSelf) {
        await loadAll();
      } else {
        hydrate(updated);
      }
      setStatusMessage(`'${target.crewName}' 연결을 해제했습니다.`);
      onSaved?.();
    } catch (err) {
      if (getApiErrorStatus(err) === 409) {
        const force = window.confirm(
          `${getApiErrorMessage(err)}\n\n예정된 예약을 일괄 취소하고 연결을 해제할까요?`
        );
        if (!force) return;
        try {
          const updated = await disconnectSeasonHouseCrew(house.seasonHouseId, target.crewId, true);
          if (isSelf) await loadAll();
          else hydrate(updated);
          setStatusMessage(`예정 예약을 취소하고 '${target.crewName}' 연결을 해제했습니다.`);
          onSaved?.();
        } catch (retryErr) {
          setError(getApiErrorMessage(retryErr) || '연결 해제에 실패했습니다.');
        }
      } else {
        setError(getApiErrorMessage(err) || '연결 해제에 실패했습니다.');
      }
    }
  };

  const copyInviteUrl = async () => {
    if (!issuedUrl) return;
    try {
      await navigator.clipboard.writeText(issuedUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('클립보드 복사에 실패했습니다. 링크를 직접 선택해 복사해 주세요.');
    }
  };

  return (
    <ReservationLayout title="시즌방 설정" onBack={() => { if (!hasUnsavedChanges || window.confirm('저장하지 않은 변경을 취소하고 나갈까요?')) onBack(); }}>
      <div className="mx-auto w-full max-w-3xl space-y-5 px-4 pb-16 pt-4">
        {loading ? (
          <p role="status" className="py-12 text-center text-sm text-zinc-500">
            시즌방 설정을 불러오는 중...
          </p>
        ) : !canManage ? (
          <div className="rounded-2xl border border-zinc-200 bg-white p-6 text-center text-sm text-zinc-600">
            크루 운영진만 시즌방 설정을 관리할 수 있습니다.
          </div>
        ) : !house ? (
          <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
            <div className="flex items-center gap-2 text-[#162660]">
              <Home className="h-5 w-5" />
              <h2 className="text-lg font-black">연결된 시즌방이 없습니다</h2>
            </div>
            <p className="mt-2 text-sm text-zinc-600">
              새 시즌방을 직접 만들거나, 다른 크루 운영진이 공유한 공동 시즌방 초대 링크로 합류할 수 있습니다.
            </p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-bold text-zinc-700">
                시즌방 이름
                <input
                  value={newHouseName}
                  onChange={(e) => setNewHouseName(e.target.value)}
                  maxLength={80}
                  className="mt-1 w-full rounded-xl border border-zinc-300 px-3 py-2 text-sm"
                />
              </label>
              <label className="text-xs font-bold text-zinc-700">
                일일 총 정원
                <input
                  type="number"
                  min={1}
                  value={newHouseCapacity}
                  onChange={(e) => setNewHouseCapacity(Math.max(1, Number(e.target.value) || 1))}
                  className="mt-1 w-full rounded-xl border border-zinc-300 px-3 py-2 text-sm"
                />
              </label>
            </div>
            <button
              type="button"
              onClick={handleCreateHouse}
              disabled={creatingHouse || !newHouseName.trim()}
              className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#162660] px-5 text-sm font-bold text-white disabled:opacity-50"
            >
              {creatingHouse ? '생성 중...' : '새 시즌방 만들기'}
            </button>
          </section>
        ) : (
          <>
            {house.shared && (
              <div className="flex items-start gap-3 rounded-2xl border border-blue-200 bg-blue-50 p-4 text-xs text-blue-900">
                <Users className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
                <div>
                  <p className="font-bold">
                    {house.crews.length}개 크루가 공동으로 사용하는 시즌방입니다
                  </p>
                  <p className="mt-1 leading-5 text-blue-800">
                    연결된 모든 크루 운영진이 공통 정책(총 정원·오픈 시각·취소 마감)과 보장석을 동등하게 수정할 수 있으며, 변경 시 상대 크루 운영진에게 알림이 전송됩니다.
                  </p>
                </div>
              </div>
            )}

            {versionConflict && (
              <div role="alert" className="flex items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-900">
                <span className="flex items-center gap-2 font-semibold">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  다른 운영진이 설정을 먼저 변경했습니다. 최신 값을 불러와 주세요.
                </span>
                <button
                  type="button"
                  onClick={() => void loadAll()}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-amber-900 px-3 py-1.5 font-bold text-white"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> 새로고침
                </button>
              </div>
            )}

            {error && (
              <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
                {error}
              </p>
            )}
            {statusMessage && (
              <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
                {statusMessage}
              </p>
            )}

            <section className="rounded-2xl border bg-white p-5">
              <h2 className="font-bold">시즌방 이름</h2>
              <label className="mt-3 block text-sm">이름<input aria-label="시즌방 이름" value={name} onChange={e => setName(e.target.value)} maxLength={80} className="reservation-input mt-1 w-full" /></label>
              <button disabled={savingPolicy || !name.trim()} onClick={() => void handleSaveCommonPolicy()} className="reservation-primary mt-3 min-h-11 px-4">이름 저장</button>
            </section>
            {crewId && (
              <SeasonHousePolicySettings
                crewId={crewId}
                embedded
                commonOnly
                externalVersion={house.version}
                reloadKey={policyReloadKey}
                affectedCrewNames={house.shared ? house.crews.map((c) => c.crewName) : undefined}
                onDirtyChange={setPolicyDirty}
                onBack={onBack}
                onSaved={() => {
                  void getSeasonHouseForCrew(crewId)
                    .then(setHouse)
                    .catch(() => setError('저장 후 공동 설정을 갱신하지 못했습니다. 새로고침해 주세요.'));
                  onSaved?.();
                }}
              />
            )}

            {/* 2. Connected Crews & Guaranteed Quotas */}
            <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-black text-[#162660]">참여 크루 · 보장석 · 캘린더 표시</h2>
                  <p className="text-xs text-zinc-500">
                    각 크루의 일일 보장석과 캘린더에 표시할 짧은 약칭·색상을 설정합니다. 보장석이 찬 이후에는 대기자 명단에서 운영진이 직접 승인할 수 있습니다.
                  </p>
                </div>
                <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-800">
                  보장석 {totalDraftGuaranteed} / {dailyCapacity}명 (공용 {remainingSharedPool}석)
                </span>
              </div>

              {totalDraftGuaranteed > dailyCapacity && (
                <p role="alert" className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
                  보장석 합계({totalDraftGuaranteed}명)가 일일 총 정원({dailyCapacity}명)을 초과합니다.
                </p>
              )}

              <div className="mt-4 space-y-4">
                {house.crews.map((crew) => {
                  const draft = crewDrafts[crew.crewId];
                  if (!draft) return null;
                  const style = getBadgeColorStyle(draft.badgeColor);
                  const isOwnCrew = crew.crewId === house.myCrewId;
                  const guestModeLabel =
                    GUEST_MODES.find((m) => m.value === crew.guestApprovalMode)?.label ?? crew.guestApprovalMode;
                  const canDisconnect =
                    house.crews.length > 1 &&
                    (isOwnCrew || house.myCrewRole === 'OWNER');
                  return (
                    <div
                      key={crew.crewId}
                      className="rounded-2xl border border-zinc-200 bg-zinc-50/70 p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold ${style.pill}`}
                          >
                            <span className={`h-2 w-2 rounded-full ${style.dot}`} />
                            {draft.displayLabel.trim() || crew.effectiveShortName}
                          </span>
                          <span className="text-sm font-black text-zinc-900">{crew.crewName}</span>
                          <span className="rounded bg-zinc-200 px-1.5 py-0.5 text-[10px] font-bold text-zinc-700">
                            {crew.role === 'OWNER' ? '대표 크루' : '공동 크루'}
                          </span>
                        </div>
                        {canDisconnect && (
                          <button
                            type="button"
                            onClick={() => void handleDisconnect(crew)}
                            className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1 text-xs font-bold text-red-700 hover:bg-red-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            {crew.crewId === house.myCrewId ? '연결 탈퇴' : '연결 해제'}
                          </button>
                        )}
                      </div>

                      <div className="mt-3 grid gap-3 sm:grid-cols-3">
                        <label className="text-xs font-bold text-zinc-700">
                          일일 보장석 (명)
                          <input
                            aria-label={`${crew.crewName} 보장석`}
                            type="number"
                            min={0}
                            max={dailyCapacity}
                            value={draft.guaranteedCapacity}
                            onChange={(e) =>
                              setCrewDrafts((prev) => ({
                                ...prev,
                                [crew.crewId]: {
                                  ...draft,
                                  guaranteedCapacity: Math.max(0, Number(e.target.value) || 0),
                                },
                              }))
                            }
                            className="mt-1 w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm font-normal"
                          />
                        </label>

                        <label className="text-xs font-bold text-zinc-700">
                          캘린더 약칭 (최대 6자 권장)
                          <input
                            aria-label={`${crew.crewName} 약칭`}
                            value={draft.displayLabel}
                            maxLength={12}
                            placeholder={crew.effectiveShortName}
                            onChange={(e) =>
                              setCrewDrafts((prev) => ({
                                ...prev,
                                [crew.crewId]: { ...draft, displayLabel: e.target.value },
                              }))
                            }
                            className="mt-1 w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm font-normal"
                          />
                        </label>

                        <div className="text-xs font-bold text-zinc-700">
                          배지 색상
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            {BADGE_COLORS.map((color) => {
                              const cStyle = BADGE_COLOR_STYLES[color];
                              const selected = draft.badgeColor === color;
                              return (
                                <button
                                  key={color}
                                  type="button"
                                  aria-label={`${crew.crewName} 색상 ${cStyle.label}`}
                                  onClick={() =>
                                    setCrewDrafts((prev) => ({
                                      ...prev,
                                      [crew.crewId]: { ...draft, badgeColor: color },
                                    }))
                                  }
                                  className={`flex h-7 w-7 items-center justify-center rounded-full border-2 ${
                                    selected ? 'border-zinc-900 scale-110' : 'border-transparent'
                                  }`}
                                >
                                  <span className={`h-5 w-5 rounded-full ${cStyle.dot}`} />
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>

                      <div className="mt-3 border-t border-zinc-200/80 pt-3">
                        {isOwnCrew ? (
                          <div className="grid gap-3 sm:grid-cols-3">
                            <p className="text-[11px] font-bold text-zinc-500 sm:col-span-3">
                              우리 크루 개별 운영 옵션 (우리 크루 운영진 전용)
                            </p>
                            <label className="flex items-center gap-2 text-xs font-semibold text-zinc-700">
                              <input
                                type="checkbox"
                                checked={draft.teachingEnabled}
                                onChange={(e) =>
                                  setCrewDrafts((prev) => ({
                                    ...prev,
                                    [crew.crewId]: { ...draft, teachingEnabled: e.target.checked },
                                  }))
                                }
                              />
                              강습 신청 사용
                            </label>

                            <label className="flex items-center gap-2 text-xs font-semibold text-zinc-700">
                              <input
                                type="checkbox"
                                checked={draft.guestEnabled}
                                onChange={(e) =>
                                  setCrewDrafts((prev) => ({
                                    ...prev,
                                    [crew.crewId]: { ...draft, guestEnabled: e.target.checked },
                                  }))
                                }
                              />
                              게스트 예약 허용
                            </label>

                            <label className="text-xs font-semibold text-zinc-700">
                              게스트 1박 요금 (원)
                              <input
                                type="number"
                                min={0}
                                value={draft.guestPerNightFeeKrw}
                                onChange={(e) =>
                                  setCrewDrafts((prev) => ({
                                    ...prev,
                                    [crew.crewId]: {
                                      ...draft,
                                      guestPerNightFeeKrw: Math.max(0, Number(e.target.value) || 0),
                                    },
                                  }))
                                }
                                className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs"
                              />
                            </label>

                            <label className="text-xs font-semibold text-zinc-700 sm:col-span-2">
                              게스트 승인 방식
                              <select
                                value={draft.guestApprovalMode}
                                onChange={(e) =>
                                  setCrewDrafts((prev) => ({
                                    ...prev,
                                    [crew.crewId]: {
                                      ...draft,
                                      guestApprovalMode: e.target.value as GuestApprovalMode,
                                    },
                                  }))
                                }
                                className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs"
                              >
                                {GUEST_MODES.map((m) => (
                                  <option key={m.value} value={m.value}>
                                    {m.label}
                                  </option>
                                ))}
                              </select>
                            </label>

                            <div className="flex items-end justify-end">
                              <button
                                type="button"
                                onClick={() => void handleSaveCrewLink(crew)}
                                disabled={savingCrewId === crew.crewId}
                                className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-zinc-900 px-4 text-xs font-bold text-white hover:bg-zinc-700 disabled:opacity-50"
                              >
                                <Save className="h-3.5 w-3.5" />
                                {savingCrewId === crew.crewId ? '저장 중...' : '이 크루 저장'}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="space-y-1 text-xs text-zinc-600">
                              <p className="font-semibold text-zinc-700">
                                강습 {crew.teachingEnabled ? '사용' : '미사용'} · 게스트 {crew.guestEnabled ? '허용' : '미허용'}
                                {crew.guestEnabled && ` (${guestModeLabel}, 1박 ${crew.guestPerNightFeeKrw.toLocaleString()}원)`}
                              </p>
                              <p className="text-[11px] text-zinc-500">
                                강습·게스트 요금 및 승인 방식은 해당 크루 운영진만 변경할 수 있습니다.
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => void handleSaveCrewLink(crew)}
                              disabled={savingCrewId === crew.crewId}
                              className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-zinc-900 px-4 text-xs font-bold text-white hover:bg-zinc-700 disabled:opacity-50"
                            >
                              <Save className="h-3.5 w-3.5" />
                              {savingCrewId === crew.crewId ? '저장 중...' : '이 크루 저장'}
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* 3. Shared Season House Invitation Link */}
            <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
              <div className="flex items-center gap-2 text-[#162660]">
                <Link2 className="h-5 w-5" />
                <h2 className="text-base font-black">다른 크루 초대 링크</h2>
              </div>
              <p className="mt-1 text-xs text-zinc-500">
                초대 링크를 상대 크루 운영진에게 공유하면, 수락 즉시 이 시즌방을 공동으로 사용할 수 있습니다.
              </p>

              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <label className="text-xs font-bold text-zinc-700">
                  제안 보장석 (최대 {remainingSharedPool}석)
                  <input
                    aria-label="제안 보장석"
                    type="number"
                    min={0}
                    max={remainingSharedPool}
                    value={proposedQuota}
                    onChange={(e) => setProposedQuota(Math.max(0, Number(e.target.value) || 0))}
                    className="mt-1 w-full rounded-xl border border-zinc-300 px-3 py-2 text-sm font-normal"
                  />
                </label>
                <label className="text-xs font-bold text-zinc-700">
                  유효 시간 (시간)
                  <input
                    type="number"
                    min={1}
                    max={168}
                    value={inviteHours}
                    onChange={(e) => setInviteHours(Math.min(168, Math.max(1, Number(e.target.value) || 72)))}
                    className="mt-1 w-full rounded-xl border border-zinc-300 px-3 py-2 text-sm font-normal"
                  />
                </label>
                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={handleCreateInvite}
                    disabled={creatingInvite}
                    className="inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-[#162660] px-4 text-xs font-bold text-white hover:bg-[#243878] disabled:opacity-50"
                  >
                    <Link2 className="h-4 w-4" />
                    {creatingInvite ? '생성 중...' : '초대 링크 만들기'}
                  </button>
                </div>
              </div>

              {issuedUrl && (
                <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50 p-3">
                  <p className="text-xs font-bold text-blue-900">새 공동 사용 초대 링크 (1회 표시)</p>
                  <div className="mt-2 flex items-center gap-2">
                    <input
                      readOnly
                      value={issuedUrl}
                      className="min-w-0 flex-1 rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-xs text-zinc-700"
                    />
                    <button
                      type="button"
                      onClick={() => void copyInviteUrl()}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#162660] px-3 py-1.5 text-xs font-bold text-white"
                    >
                      {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      {copied ? '복사됨' : '복사'}
                    </button>
                  </div>
                </div>
              )}

              {invitations.length > 0 && (
                <div className="mt-4 space-y-2">
                  <h3 className="text-xs font-bold text-zinc-600">발급된 초대 링크 이력</h3>
                  {invitations.map((inv) => (
                    <div
                      key={inv.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 px-3 py-2 text-xs"
                    >
                      <div>
                        <span className="font-bold text-zinc-800">
                          제안 보장석 {inv.proposedGuaranteedCapacity}석
                        </span>
                        <span className="ml-2 text-zinc-500">
                          {inv.status === 'AVAILABLE'
                            ? '사용 가능'
                            : inv.status === 'USED'
                              ? `수락됨 (${inv.usedByCrewName ?? '크루'})`
                              : inv.status === 'REVOKED'
                                ? '회수됨'
                                : '만료됨'}
                        </span>
                      </div>
                      {inv.status === 'AVAILABLE' && (
                        <button
                          type="button"
                          onClick={() => void handleRevokeInvite(inv.id)}
                          className="rounded-lg border border-zinc-300 px-2.5 py-1 text-[11px] font-bold text-zinc-700 hover:bg-zinc-100"
                        >
                          회수
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </ReservationLayout>
  );
}

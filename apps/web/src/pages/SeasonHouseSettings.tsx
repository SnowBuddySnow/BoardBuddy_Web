import SeasonHousePolicySettings from './SeasonHousePolicySettings';
import { useCallback, useEffect, useRef, useState, type SetStateAction } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Home,
  Link2,
  RefreshCw,
  Trash2,
  Users,
} from 'lucide-react';
import { crewDraftValues, draftDirty, editorDirty, mergeHouseEditor, type CrewDrafts, type HouseEditor, type PolicyVersionAdvance, type SelfWrite } from '../lib/seasonHouseSettingsState';
import { ErrorState } from '../components/LoadState';
import { SaveBar } from '../components/SaveBar';
import { ReservationLayout } from '../components/reservation/ReservationLayout';
import { getUserInfo } from '../services/user';
import { isCrewManagerRole } from '@boardbuddy/shared/constants/crewRole';
import {
  BADGE_COLOR_STYLES,
  buildSeasonHouseInviteUrl,
  createSeasonHouseForCrew,
  createSeasonHouseInvitation,
  disconnectSeasonHouseCrew,
  getBadgeColorStyle,
  getSeasonHouseErrorCode,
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
import type { GuestApprovalMode, SeasonHousePolicyView } from '@boardbuddy/shared/services/seasonHouseMatrix';
import { getApiErrorMessage, getApiErrorStatus } from '@boardbuddy/shared/lib/apiError';

interface SeasonHouseSettingsProps {
  onBack: () => void;
  onSaved?: () => void;
}

const BADGE_COLORS: SeasonHouseBadgeColor[] = ['BLUE', 'EMERALD', 'AMBER', 'VIOLET', 'ROSE', 'SLATE'];

const GUEST_MODES: { value: GuestApprovalMode; label: string }[] = [
  { value: 'INVITE_REQUIRED', label: '크루원 초대 필수' },
  { value: 'INVITE_WITH_MANAGER_APPROVAL', label: '초대 링크 + 운영진 승인 필요' },
  { value: 'OPEN_LINK', label: '링크로 자유롭게 신청' },
];

const sanitizeUnsignedInt = (raw: string) => raw.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
const parseUnsignedInt = (raw: string, fallback = 0) => (raw === '' ? fallback : Number(raw));

export default function SeasonHouseSettings({ onBack, onSaved }: SeasonHouseSettingsProps) {
  const [loading, setLoading] = useState(true);
  const [crewId, setCrewId] = useState<number | null>(null);
  const [canManage, setCanManage] = useState(false);
  const [editor, setEditor] = useState<HouseEditor | null>(null);
  const house = editor?.house ?? null;
  const name = editor?.name.value ?? '';
  const crewDrafts = crewDraftValues(editor);
  const detailRequest = useRef(0);
  const invalidateReads = useCallback(() => { detailRequest.current++; }, []);
  const [versionAdvances, setVersionAdvances] = useState<PolicyVersionAdvance[]>([]);
  const setName = (value: string) => setEditor(old => old ? { ...old, name: { ...old.name, value } } : old);
  const setCrewDrafts = (update: SetStateAction<CrewDrafts>) => setEditor(old => {
    if (!old) return old;
    const values = typeof update === 'function' ? update(crewDraftValues(old)) : update;
    return { ...old, crews: Object.fromEntries(Object.entries(old.crews).map(([id, entry]) => [id, { ...entry, value: values[Number(id)] ?? entry.value }])) };
  });
  const [invitations, setInvitations] = useState<SeasonHouseInvitationView[]>([]);
  const [loadError, setLoadError] = useState('');
  const [error, setError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [versionConflict, setVersionConflict] = useState(false);

  // Common policy form
  const [savingPolicy, setSavingPolicy] = useState(false);
  const [policyDirty, setPolicyDirty] = useState(false);
  const [policySaving, setPolicySaving] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);

  const [savingCrewId, setSavingCrewId] = useState<number | null>(null);

  // Create house form (when crew has no active season house)
  const [defaultHouseName, setDefaultHouseName] = useState('시즌방');
  const [newHouseCapacity, setNewHouseCapacity] = useState('12');
  const [creatingHouse, setCreatingHouse] = useState(false);

  // Invitation form
  const [proposedQuota, setProposedQuota] = useState('0');
  const [inviteHours, setInviteHours] = useState('72');
  const [issuedUrl, setIssuedUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const [creatingInvite, setCreatingInvite] = useState(false);
  // One page held three jobs; tabs keep the house rules, the joined crews and invitations apart (#12).
  const [tab, setTab] = useState<'rules' | 'crews' | 'invite'>('rules');

  const hydrate = useCallback((detail: SeasonHouseDetailView | null, selfWrite?: SelfWrite, reset = false) => {
    setEditor(old => detail ? mergeHouseEditor(old, detail, selfWrite, reset) : null);
  }, []);

  const loadAll = useCallback(async () => {
    const request = ++detailRequest.current;
    setLoading(true); setLoadError(''); setError(''); setVersionConflict(false);
    try {
      const user = await getUserInfo();
      if (request !== detailRequest.current) return;
      if (!user.crew || !isCrewManagerRole(user.role)) { setCanManage(false); return; }
      setCrewId(user.crew.crewId); setCanManage(true);
      setDefaultHouseName(`${user.crew.crewName} 시즌방`.slice(0, 80));
      const detail = await getSeasonHouseForCrew(user.crew.crewId);
      if (request !== detailRequest.current) return;
      hydrate(detail, undefined, true);
      setVersionAdvances([]);
      if (detail) {
        try {
          const links = await listSeasonHouseInvitations(detail.seasonHouseId);
          if (request === detailRequest.current) setInvitations(links);
        } catch (inviteErr) {
          if (request === detailRequest.current) {
            setInvitations([]);
            setError(getApiErrorMessage(inviteErr) || '초대 링크 이력을 불러오지 못했습니다.');
          }
        }
      } else {
        setInvitations([]);
      }
    } catch (err) {
      if (request === detailRequest.current) {
        setLoadError(getApiErrorMessage(err) || '시즌방 설정을 불러오지 못했습니다.');
      }
    } finally { if (request === detailRequest.current) setLoading(false); }
  }, [hydrate]);

  useEffect(() => { void loadAll(); return invalidateReads; }, [loadAll, invalidateReads]);

  const handlePolicyBusyChange = useCallback((busy: boolean) => {
    if (busy) detailRequest.current++; // A new write invalidates older follow-up reads.
    setPolicySaving(busy);
  }, []);
  const handlePolicySaved = (policy: SeasonHousePolicyView, expectedVersion: number | undefined) => {
    // A policy write cannot have changed name/link fields; advance only their matching draft bases.
    if (policy.version != null) setEditor(old => old ? mergeHouseEditor(old,
      { ...old.house, ...policy, version: policy.version! },
      { fromVersion: expectedVersion ?? -1, toVersion: policy.version! }) : old);
    const request = ++detailRequest.current;
    if (crewId) void getSeasonHouseForCrew(crewId).then(detail => {
      if (request === detailRequest.current) hydrate(detail);
    }).catch(() => { if (request === detailRequest.current) setError('저장 후 공동 설정을 갱신하지 못했습니다. 새로고침해 주세요.'); });
    onSaved?.();
  };
  const acknowledgeNonPolicyWrite = (detail: SeasonHouseDetailView, fromVersion: number, reset: 'name' | number) => {
    hydrate(detail, { fromVersion, toVersion: detail.version, reset });
    if (detail.version === fromVersion + 1) setVersionAdvances(old => [...old, { fromVersion, toVersion: detail.version }]);
  };

  const totalDraftGuaranteed = house
    ? house.crews.reduce((sum, c) => {
        const draftValue = crewDrafts[c.crewId]?.guaranteedCapacity;
        return sum + (draftValue == null ? c.guaranteedCapacity : parseUnsignedInt(draftValue, 0));
      }, 0)
    : 0;
  const dailyCapacity = house?.dailyCapacity ?? 12;
  const remainingSharedPool = Math.max(0, dailyCapacity - totalDraftGuaranteed);
  const hasUnsavedChanges = policyDirty || editorDirty(editor);
  const reloadAll = () => { if (!hasUnsavedChanges || window.confirm('입력한 변경을 버리고 저장된 설정을 다시 불러올까요?')) void loadAll(); };
  useEffect(() => {
    if (!hasUnsavedChanges) return;
    const beforeUnload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', beforeUnload);
    return () => window.removeEventListener('beforeunload', beforeUnload);
  }, [hasUnsavedChanges]);

  const handleSaveCommonPolicy = async () => {
    if (!house || !editor || savingPolicy) return;
    detailRequest.current++;
    const expectedVersion = editor.name.version;
    setSavingPolicy(true);
    setError('');
    setStatusMessage('');
    setVersionConflict(false);
    try {
      const updated = await updateSeasonHousePolicy(house.seasonHouseId, { expectedVersion, name: name.trim() });
      acknowledgeNonPolicyWrite(updated, expectedVersion, 'name');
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

  const dirtyCrewIds = house && editor ? house.crews.filter(c => editor.crews[c.crewId] && draftDirty(editor.crews[c.crewId])).map(c => c.crewId) : [];
  // One save bar for the tab: every changed card is written in turn. Each write moves the house
  // version on, so the next card sends the version its draft would have after that write.
  // The server checks each write alone (other crews' seats + this one <= house capacity), so
  // crews giving seats up are written before crews taking them: a move at full capacity then fits.
  const handleSaveCrewLinks = async () => {
    if (!house || !editor || savingCrewId != null || dirtyCrewIds.length === 0) return;
    detailRequest.current++;
    const versions = new Map(dirtyCrewIds.map(id => [id, editor.crews[id].version]));
    const saved: string[] = [];
    setError('');
    setStatusMessage('');
    setVersionConflict(false);
    try {
      const seatChange = (id: number) =>
        parseUnsignedInt(crewDrafts[id].guaranteedCapacity, 0) - (house.crews.find(c => c.crewId === id)?.guaranteedCapacity ?? 0);
      const writeOrder = [...dirtyCrewIds].sort((a, b) => seatChange(a) - seatChange(b));
      for (const id of writeOrder) {
        const crew = house.crews.find(c => c.crewId === id)!;
        const draft = crewDrafts[id];
        const expectedVersion = versions.get(id)!;
        setSavingCrewId(id);
        const isOwnCrew = id === house.myCrewId;
        const updated = await updateSeasonHouseCrewLink(house.seasonHouseId, id, {
          expectedVersion,
          guaranteedCapacity: Math.max(0, parseUnsignedInt(draft.guaranteedCapacity, 0)),
          displayLabel: draft.displayLabel.trim(),
          clearDisplayLabel: draft.displayLabel.trim() === '',
          badgeColor: draft.badgeColor,
          ...(isOwnCrew
            ? {
                teachingEnabled: draft.teachingEnabled ?? undefined,
                guestEnabled: draft.guestEnabled ?? undefined,
                guestApprovalMode: draft.guestApprovalMode ?? undefined,
                guestPerNightFeeKrw: draft.guestPerNightFeeKrw == null ? undefined : Math.max(0, parseUnsignedInt(draft.guestPerNightFeeKrw, 0)),
                paygPerNightFeeKrw: draft.paygPerNightFeeKrw == null ? undefined : Math.max(0, parseUnsignedInt(draft.paygPerNightFeeKrw, 0)),
              }
            : {}),
        });
        acknowledgeNonPolicyWrite(updated, expectedVersion, id);
        for (const [other, version] of versions) if (version === expectedVersion) versions.set(other, updated.version);
        saved.push(crew.crewName);
      }
      setStatusMessage(`${saved.map(name => `'${name}'`).join(', ')} 설정을 저장했습니다.`);
      onSaved?.();
    } catch (err) {
      if (getApiErrorStatus(err) === 409) {
        setVersionConflict(true);
      }
      if (saved.length) setStatusMessage(`${saved.map(name => `'${name}'`).join(', ')} 설정은 저장했습니다.`);
      setError(getApiErrorMessage(err) || '크루별 시즌방 설정 저장에 실패했습니다.');
    } finally {
      setSavingCrewId(null);
    }
  };
  const resetCrewDrafts = () => setEditor(old => old && {
    ...old,
    crews: Object.fromEntries(Object.entries(old.crews).map(([id, entry]) => [id, { ...entry, value: entry.base }])),
  });

  const handleCreateHouse = async () => {
    if (!crewId || creatingHouse) return;
    setCreatingHouse(true);
    setError('');
    try {
      const capacity = Math.max(1, parseUnsignedInt(newHouseCapacity, 12));
      const created = await createSeasonHouseForCrew(crewId, {
        name: defaultHouseName.trim() || '시즌방',
        dailyCapacity: capacity,
        capacityLimited: true,
      });
      hydrate(created, undefined, true);
      setInvitations([]);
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
        proposedGuaranteedCapacity: Math.max(0, parseUnsignedInt(proposedQuota, 0)),
        expiresInHours: Math.min(168, Math.max(1, parseUnsignedInt(inviteHours, 72))),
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
    if (!house || disconnecting) return;
    const isSelf = target.crewId === house.myCrewId;
    if (!window.confirm((isSelf ? `'${house.name}' 공동 시즌방에서 우리 크루 연결을 해제할까요?` : `'${target.crewName}' 크루를 이 시즌방에서 연결 해제할까요?`) +
      (hasUnsavedChanges ? '\n저장하지 않은 입력은 다시 불러오면서 취소됩니다.' : ''))) return;
    const expectedVersion = house.version;
    detailRequest.current++; setDisconnecting(true); setError(''); setVersionConflict(false);
    try {
      try { await disconnectSeasonHouseCrew(house.seasonHouseId, target.crewId, false, expectedVersion); }
      catch (err) {
        if (getSeasonHouseErrorCode(err) !== 'UPCOMING_BOOKINGS_EXIST') throw err;
        if (!window.confirm(`${getApiErrorMessage(err) || '이 크루에 예정된 숙박 예약이 있어요.'}\n\n예정된 예약을 일괄 취소하고 연결을 해제할까요?`)) return;
        await disconnectSeasonHouseCrew(house.seasonHouseId, target.crewId, true, expectedVersion);
      }
      // Membership/quotas changed: reload both parent and embedded policy, never patch its version.
      await loadAll();
      setStatusMessage(`'${target.crewName}' 연결을 해제했습니다.`); onSaved?.();
    } catch (err) {
      if (getSeasonHouseErrorCode(err) === 'VERSION_CONFLICT') setVersionConflict(true);
      setError(getApiErrorMessage(err) || '연결 해제에 실패했습니다.');
    } finally { setDisconnecting(false); }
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
    <ReservationLayout title="시즌방 설정" className="form-controls settings-type" onBack={() => { if (!hasUnsavedChanges || window.confirm('저장하지 않은 변경을 취소하고 나갈까요?')) onBack(); }}>
      {/* The settings form is its own scroll area; the shell around it does not scroll. */}
      <div className="min-h-0 flex-1 overflow-y-auto">
      <fieldset disabled={savingPolicy || savingCrewId != null || policySaving || disconnecting} className="mx-auto w-full min-w-0 max-w-3xl space-y-5 px-4 pb-16 pt-4">
        {loading ? (
          <p role="status" className="py-12 text-center text-sm text-zinc-500">
            시즌방 설정을 불러오는 중...
          </p>
        ) : loadError ? (
          <ErrorState message={loadError} onRetry={() => void loadAll()} />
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
            {error && (
              <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
                {error}
              </p>
            )}
            <div className="mt-4 max-w-xs">
              <label className="text-xs font-bold text-zinc-700">
                일일 총 정원
                <input
                  aria-label="일일 총 정원"
                  type="text"
                  inputMode="numeric"
                  value={newHouseCapacity}
                  onChange={(e) => setNewHouseCapacity(sanitizeUnsignedInt(e.target.value))}
                  onBlur={() => setNewHouseCapacity((prev) => String(Math.max(1, parseUnsignedInt(prev, 1))))}
                  className="mt-1 w-full rounded-xl border border-zinc-300 px-3 py-2 text-sm"
                />
              </label>
            </div>
            <button
              type="button"
              onClick={handleCreateHouse}
              disabled={creatingHouse}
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
                  onClick={reloadAll}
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

            <div role="tablist" aria-label="시즌방 설정 영역" className="grid grid-cols-3 gap-1 rounded-2xl bg-slate-100 p-1">
              {([['rules', '시즌방 규칙'], ['crews', '참여 크루'], ['invite', '공동 사용 초대']] as const).map(([key, label]) => (
                <button key={key} type="button" role="tab" id={`sh-tab-${key}`} aria-controls={`sh-panel-${key}`} aria-selected={tab === key}
                  onClick={() => setTab(key)}
                  className={`min-h-11 rounded-xl text-sm font-semibold ${tab === key ? 'bg-white text-[#162660] shadow-sm' : 'text-slate-600'}`}>
                  {label}{key === 'rules' && policyDirty ? <span className="ml-1 text-rose-600" aria-label="저장하지 않은 변경 있음">•</span> : null}
                </button>
              ))}
            </div>
            <div role="tabpanel" id="sh-panel-rules" aria-labelledby="sh-tab-rules" hidden={tab !== 'rules'} className="space-y-5">
            {house.shared && (
              <section className="rounded-2xl border bg-white p-5">
                <h2 className="settings-card-title font-bold">공동 시즌방 이름</h2>
                <label htmlFor="season-house-name" className="mt-3 block text-sm">이름</label>
                <div className="mt-1 flex items-center gap-2">
                  <input id="season-house-name" aria-label="시즌방 이름" value={name} onChange={e => setName(e.target.value)} maxLength={80} className="reservation-input min-w-0 flex-1" />
                  <button disabled={savingPolicy || !name.trim()} onClick={() => void handleSaveCommonPolicy()} aria-label="시즌방 이름 저장" className="reservation-primary min-h-11 shrink-0 px-4">저장</button>
                </div>
              </section>
            )}
            {crewId && (
              <SeasonHousePolicySettings
                crewId={crewId}
                shareTitle={house.name}
                embedded
                commonOnly
                versionAdvances={versionAdvances}
                affectedCrewNames={house.shared ? house.crews.map((c) => c.crewName) : undefined}
                onDirtyChange={setPolicyDirty}
                onBack={onBack}
                onSaved={handlePolicySaved}
                onReload={reloadAll}
                onBusyChange={handlePolicyBusyChange}
              />
            )}

            </div>
            <div role="tabpanel" id="sh-panel-crews" aria-labelledby="sh-tab-crews" hidden={tab !== 'crews'} className="space-y-5">
            {/* 2. Connected Crews & Guaranteed Quotas */}
            <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="settings-card-title font-black text-[#162660]">참여 크루 · 보장석 · 캘린더 표시</h2>
                  <p className="text-xs text-zinc-500">
                    보장석은 각 크루 몫으로 매일 비워 두는 자리예요. 정원에서 보장석을 뺀 나머지는 어느 크루든 먼저 예약해요. 보장석이 찬 뒤에는 대기자 명단에서 운영진이 직접 승인할 수 있어요.
                  </p>
                </div>
                <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-800">
                  보장석 합계 {totalDraftGuaranteed}명 · 누구나 예약 {remainingSharedPool}석 (정원 {dailyCapacity}명)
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
                          {/* The badge already names the crew; repeat the full name only when the badge shortens it (#14). */}
                          {(draft.displayLabel.trim() || crew.effectiveShortName) !== crew.crewName && (
                            <span className="text-sm font-black text-zinc-900">{crew.crewName}</span>
                          )}
                          <span className="rounded bg-zinc-200 px-1.5 py-0.5 text-xs font-bold text-zinc-700">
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
                          <span className="block font-normal text-zinc-500">이 크루 몫으로 매일 비워 둘 자리</span>
                          <input
                            aria-label={`${crew.crewName} 보장석`}
                            type="text"
                            inputMode="numeric"
                            value={draft.guaranteedCapacity}
                            onChange={(e) =>
                              setCrewDrafts((prev) => ({
                                ...prev,
                                [crew.crewId]: {
                                  ...draft,
                                  guaranteedCapacity: sanitizeUnsignedInt(e.target.value),
                                },
                              }))
                            }
                            onBlur={() =>
                              setCrewDrafts((prev) => ({
                                ...prev,
                                [crew.crewId]: {
                                  ...draft,
                                  guaranteedCapacity: String(Math.max(0, parseUnsignedInt(draft.guaranteedCapacity, 0))),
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

                        <div className="settings-label font-bold text-zinc-700">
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
                            <p className="text-xs font-bold text-zinc-600 sm:col-span-3">
                              우리 크루 개별 운영 옵션 (우리 크루 운영진 전용)
                            </p>
                            <label className="flex items-center gap-2 text-xs font-semibold text-zinc-700">
                              <input
                                type="checkbox"
                                checked={draft.teachingEnabled === true}
                                onChange={(e) =>
                                  setCrewDrafts((prev) => ({
                                    ...prev,
                                    [crew.crewId]: { ...draft, teachingEnabled: e.target.checked },
                                  }))
                                }
                              />
                              시즌방 강습 신청 사용
                            </label>

                            <label className="flex items-center gap-2 text-xs font-semibold text-zinc-700">
                              <input
                                type="checkbox"
                                checked={draft.guestEnabled === true}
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
                              게스트 기본 1박 이용금 (원)
                              <input
                                aria-label="게스트 기본 1박 이용금 (원)"
                                type="text"
                                inputMode="numeric"
                                value={draft.guestPerNightFeeKrw ?? '0'}
                                onChange={(e) =>
                                  setCrewDrafts((prev) => ({
                                    ...prev,
                                    [crew.crewId]: {
                                      ...draft,
                                      guestPerNightFeeKrw: sanitizeUnsignedInt(e.target.value),
                                    },
                                  }))
                                }
                                onBlur={() =>
                                  setCrewDrafts((prev) => ({
                                    ...prev,
                                    [crew.crewId]: {
                                      ...draft,
                                      guestPerNightFeeKrw: String(Math.max(0, parseUnsignedInt(draft.guestPerNightFeeKrw ?? '', 0))),
                                    },
                                  }))
                                }
                                className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs"
                              />
                            </label>
                            <label className="text-xs font-semibold text-zinc-700">
                              방문형 이용권 1박 이용금 (원)
                              <input
                                aria-label="방문형 이용권 1박 이용금 (원)"
                                type="text"
                                inputMode="numeric"
                                value={draft.paygPerNightFeeKrw ?? '0'}
                                onChange={(e) =>
                                  setCrewDrafts((prev) => ({
                                    ...prev,
                                    [crew.crewId]: {
                                      ...draft,
                                      paygPerNightFeeKrw: sanitizeUnsignedInt(e.target.value),
                                    },
                                  }))
                                }
                                onBlur={() =>
                                  setCrewDrafts((prev) => ({
                                    ...prev,
                                    [crew.crewId]: {
                                      ...draft,
                                      paygPerNightFeeKrw: String(Math.max(0, parseUnsignedInt(draft.paygPerNightFeeKrw ?? '', 0))),
                                    },
                                  }))
                                }
                                className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs"
                              />
                            </label>
                            <p className="text-xs leading-5 text-zinc-500 sm:col-span-3">방문형은 선불 박수 없이 이용할 때마다 정산하는 부원용 이용권이에요. 요금 변경은 새 예약부터 적용되며, 이미 기록된 정산 금액은 유지돼요.</p>

                            <label className="text-xs font-semibold text-zinc-700 sm:col-span-2">
                              게스트 승인 방식
                              <select
                                value={draft.guestApprovalMode ?? 'INVITE_REQUIRED'}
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

                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="space-y-1 text-xs text-zinc-600">
                              <p className="font-semibold text-zinc-700">해당 크루 전용 설정 · 비공개</p>
                              <p className="text-xs text-zinc-600">강습·게스트 요금 및 승인 방식은 해당 크루 운영진만 변경할 수 있습니다.</p>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
            <SaveBar dirty={dirtyCrewIds.length > 0} changedCount={dirtyCrewIds.length} busy={savingCrewId != null}
              saveLabel="크루 설정 저장" onSave={() => void handleSaveCrewLinks()} onReset={resetCrewDrafts} />

            </div>
            <div role="tabpanel" id="sh-panel-invite" aria-labelledby="sh-tab-invite" hidden={tab !== 'invite'} className="space-y-5">
            {/* 3. Shared Season House Invitation Link */}
            <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
              <div className="flex items-center gap-2 text-[#162660]">
                <Link2 className="h-5 w-5" />
                <h2 className="settings-card-title font-black">다른 크루 초대 링크</h2>
              </div>
              <p className="mt-1 text-xs text-zinc-500">
                초대 링크를 상대 크루 운영진에게 공유하면, 수락 즉시 이 시즌방을 공동으로 사용할 수 있습니다.
              </p>

              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <label className="text-xs font-bold text-zinc-700">
                  제안 보장석 (최대 {remainingSharedPool}석)
                  <input
                    aria-label="제안 보장석"
                    type="text"
                    inputMode="numeric"
                    value={proposedQuota}
                    onChange={(e) => setProposedQuota(sanitizeUnsignedInt(e.target.value))}
                    onBlur={() => setProposedQuota((prev) => String(Math.max(0, parseUnsignedInt(prev, 0))))}
                    className="mt-1 w-full rounded-xl border border-zinc-300 px-3 py-2 text-sm font-normal"
                  />
                </label>
                <label className="text-xs font-bold text-zinc-700">
                  유효 시간 (시간)
                  <input
                    aria-label="유효 시간 (시간)"
                    type="text"
                    inputMode="numeric"
                    value={inviteHours}
                    onChange={(e) => setInviteHours(sanitizeUnsignedInt(e.target.value))}
                    onBlur={() => setInviteHours((prev) => String(Math.min(168, Math.max(1, parseUnsignedInt(prev, 72)))))}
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
                          className="rounded-lg border border-zinc-300 px-2.5 py-1 text-xs font-bold text-zinc-700 hover:bg-zinc-100"
                        >
                          회수
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
            </div>
          </>
        )}
      </fieldset>
      </div>
    </ReservationLayout>
  );
}

import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Home, LogIn, RefreshCw, ShieldAlert, Users } from 'lucide-react';
import {
  acceptSeasonHouseInvitation,
  BADGE_COLOR_STYLES,
  getBadgeColorStyle,
  getSeasonHouseErrorCode,
  isTransientSeasonHouseError,
  previewPublicSeasonHouseInvitation,
  previewSeasonHouseInvitation,
  type SeasonHouseBadgeColor,
  type SeasonHouseInvitationPreview,
  type SeasonHousePublicInvitationPreview,
} from '../services/seasonHouse';
import { getApiErrorMessage, getApiErrorStatus } from '@boardbuddy/shared/lib/apiError';
import { getAccessToken } from '@boardbuddy/shared/lib/session';
import {
  clearSeasonHouseInvitationIntent,
  getSeasonHouseInvitationIntent,
  updateSeasonHouseInvitationDraft,
} from '../lib/seasonHouseInvitationIntent';

interface SeasonHouseInviteProps {
  token?: string;
  onLogin: () => void;
  onAccepted: () => void;
  onExit: () => void;
}

type FailureState = {
  title: string;
  message: string;
  transient: boolean;
};

const BADGE_COLORS: SeasonHouseBadgeColor[] = ['BLUE', 'EMERALD', 'AMBER', 'VIOLET', 'ROSE', 'SLATE'];

function describeFailure(err: unknown, fallbackMessage: string): FailureState {
  if (isTransientSeasonHouseError(err)) {
    return {
      title: '일시적인 오류가 발생했어요',
      message: '네트워크 또는 서버 응답이 지연되었어요. 잠시 후 다시 시도해 주세요.',
      transient: true,
    };
  }
  const code = getSeasonHouseErrorCode(err);
  const apiMessage = getApiErrorMessage(err);
  switch (code) {
    case 'INVITATION_EXPIRED':
      return {
        title: '만료된 초대 링크예요',
        message: apiMessage || '초대 링크의 유효 기간이 지났습니다. 상대 크루 운영진에게 새 초대 링크를 요청해 주세요.',
        transient: false,
      };
    case 'INVITATION_REVOKED':
      return {
        title: '회수된 초대 링크예요',
        message: apiMessage || '발급한 운영진이 초대를 취소했습니다. 새 초대 링크를 요청해 주세요.',
        transient: false,
      };
    case 'INVITATION_USED':
      return {
        title: '이미 사용된 초대 링크예요',
        message: apiMessage || '이 초대 링크는 1회용으로 이미 수락이 완료되었습니다.',
        transient: false,
      };
    case 'ALREADY_CONNECTED':
      return {
        title: '이미 연결된 시즌방이에요',
        message: apiMessage || '이미 이 시즌방에 연결되어 있는 크루입니다.',
        transient: false,
      };
    case 'CURRENTLY_IN_SHARED_HOUSE':
      return {
        title: '다른 공동 시즌방에 연결되어 있어요',
        message: apiMessage || '먼저 기존 공동 시즌방 연결을 해제한 뒤 수락해 주세요.',
        transient: false,
      };
    case 'EXISTING_HOUSE_HAS_UPCOMING_BOOKINGS':
      return {
        title: '기존 시즌방에 예정된 예약이 있어요',
        message: apiMessage || '기존 시즌방의 예정된 예약을 정리한 뒤 다시 수락해 주세요.',
        transient: false,
      };
    default:
      if (getApiErrorStatus(err) === 404) {
        return {
          title: '유효하지 않은 초대 링크예요',
          message: apiMessage || '존재하지 않거나 잘못된 초대 링크입니다.',
          transient: false,
        };
      }
      return {
        title: '초대 링크를 처리할 수 없어요',
        message: apiMessage || fallbackMessage,
        transient: false,
      };
  }
}

export default function SeasonHouseInvite({ token, onLogin, onAccepted, onExit }: SeasonHouseInviteProps) {
  const savedIntent = getSeasonHouseInvitationIntent();
  const activeToken = (token || savedIntent?.token || '').trim();
  const authenticated = Boolean(getAccessToken());

  const [loading, setLoading] = useState(true);
  const [publicPreview, setPublicPreview] = useState<SeasonHousePublicInvitationPreview | null>(null);
  const [preview, setPreview] = useState<SeasonHouseInvitationPreview | null>(null);
  const [displayLabel, setDisplayLabel] = useState(savedIntent?.displayLabel ?? '');
  const [badgeColor, setBadgeColor] = useState<SeasonHouseBadgeColor>(savedIntent?.badgeColor ?? 'EMERALD');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [loadFailure, setLoadFailure] = useState<FailureState | null>(null);
  const [acceptFailure, setAcceptFailure] = useState<FailureState | null>(null);

  const load = useCallback(async () => {
    if (!activeToken) {
      setLoading(false);
      setLoadFailure({
        title: '유효하지 않은 초대 링크예요',
        message: '초대 링크 정보가 없거나 형식이 올바르지 않습니다.',
        transient: false,
      });
      return;
    }
    setLoading(true);
    setLoadFailure(null);
    setAcceptFailure(null);
    try {
      if (!authenticated) {
        const data = await previewPublicSeasonHouseInvitation(activeToken);
        setPublicPreview(data);
        setPreview(null);
      } else {
        const data = await previewSeasonHouseInvitation(activeToken);
        setPreview(data);
        setPublicPreview(null);
        const currentDraft = getSeasonHouseInvitationIntent();
        if (!currentDraft?.displayLabel && data.callerCrewName) {
          setDisplayLabel((prev) => prev || data.callerCrewName!.trim().slice(0, 6));
        }
        if (!currentDraft?.badgeColor) {
          const used = new Set(data.connectedCrews.map((c) => c.badgeColor));
          const availableColor = BADGE_COLORS.find((c) => !used.has(c)) ?? 'EMERALD';
          setBadgeColor(availableColor);
        }
      }
    } catch (err) {
      setLoadFailure(describeFailure(err, '시즌방 초대 링크를 확인할 수 없습니다.'));
    } finally {
      setLoading(false);
    }
  }, [activeToken, authenticated]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleLabelChange = (next: string) => {
    setDisplayLabel(next);
    updateSeasonHouseInvitationDraft({ displayLabel: next });
  };

  const handleColorChange = (next: SeasonHouseBadgeColor) => {
    setBadgeColor(next);
    updateSeasonHouseInvitationDraft({ badgeColor: next });
  };

  const handleAccept = async (replaceEmptyExisting = false) => {
    if (!preview || busy || !activeToken) return;
    setBusy(true);
    setAcceptFailure(null);
    try {
      await acceptSeasonHouseInvitation(activeToken, {
        displayLabel: displayLabel.trim() || undefined,
        badgeColor,
        replaceEmptyExisting,
      });
      clearSeasonHouseInvitationIntent();
      setDone(true);
    } catch (err) {
      const code = getSeasonHouseErrorCode(err);
      if (
        getApiErrorStatus(err) === 409 &&
        !replaceEmptyExisting &&
        (code === 'EXISTING_HOUSE_REPLACEMENT_REQUIRED' ||
          (preview.hasExistingSeasonHouse &&
            preview.existingUpcomingBookingCount === 0 &&
            !preview.existingSeasonHouseShared))
      ) {
        const msg = getApiErrorMessage(err) || '기존 단독 시즌방을 비활성화하고 전환할까요?';
        const ok = window.confirm(`${msg}\n\n계속 진행할까요?`);
        if (ok) {
          setBusy(false);
          await handleAccept(true);
          return;
        }
      }
      setAcceptFailure(describeFailure(err, '초대 수락에 실패했습니다.'));
    } finally {
      setBusy(false);
    }
  };

  const handleExit = () => {
    clearSeasonHouseInvitationIntent();
    onExit();
  };

  return (
    <div data-page-main className="min-h-0 flex-1 overflow-y-auto bg-[#FAF8F3] px-4 py-6 text-[#162660] sm:px-8 lg:py-12">
      <div className="mx-auto max-w-2xl">
        <button
          type="button"
          onClick={handleExit}
          className="mb-6 flex min-h-11 items-center gap-2 text-sm font-bold"
        >
          <ArrowLeft className="h-4 w-4" />
          돌아가기
        </button>

        <p className="text-sm font-black">BoardBuddy · 공동 시즌방 초대</p>

        <section className="mt-4 rounded-3xl bg-white p-6 shadow-sm sm:p-8">
          {loading ? (
            <p role="status" className="py-8 text-sm text-zinc-500">
              시즌방 초대 정보를 확인하고 있어요...
            </p>
          ) : done ? (
            <div className="space-y-4">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
                <CheckCircle2 className="h-7 w-7" />
              </div>
              <h1 className="text-2xl font-black">공동 시즌방 연결이 완료되었어요!</h1>
              <p className="text-sm leading-6 text-zinc-600">
                이제 두 크루가 같은 시즌방 정원·오픈 시간·예약 캘린더를 함께 사용합니다. 시즌방 설정에서 보장석과 약칭을 언제든 조정할 수 있어요.
              </p>
              <button
                type="button"
                onClick={onAccepted}
                className="min-h-12 w-full rounded-2xl bg-[#162660] text-sm font-bold text-white"
              >
                시즌방 설정 열기
              </button>
            </div>
          ) : loadFailure ? (
            <div className="space-y-4">
              <h1 className="text-xl font-black">{loadFailure.title}</h1>
              <p role="alert" className="text-sm leading-6 text-zinc-600">
                {loadFailure.message}
              </p>
              {loadFailure.transient && (
                <button
                  type="button"
                  onClick={() => void load()}
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl bg-[#162660] px-5 text-sm font-bold text-white hover:bg-[#243878]"
                >
                  <RefreshCw className="h-4 w-4" />
                  다시 시도
                </button>
              )}
            </div>
          ) : !authenticated && publicPreview ? (
            <div className="space-y-5">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FCCA59] text-[#162660]">
                  <Home className="h-6 w-6" />
                </div>
                <div>
                  <p className="text-xs font-bold text-zinc-500">{publicPreview.invitedByCrewName}에서 초대함</p>
                  <h1 className="text-xl font-black">{publicPreview.seasonHouseName}</h1>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 rounded-2xl bg-[#FAF8F3] p-4 text-xs">
                <div>
                  <span className="text-zinc-500">일일 총 정원</span>
                  <p className="mt-0.5 text-base font-black">
                    {publicPreview.capacityLimited ? `${publicPreview.dailyCapacity}명` : '제한 없음'}
                  </p>
                </div>
                <div>
                  <span className="text-zinc-500">제안 보장석</span>
                  <p className="mt-0.5 text-base font-black">{publicPreview.proposedGuaranteedCapacity}석</p>
                </div>
              </div>

              <p className="rounded-2xl bg-blue-50 p-4 text-xs leading-5 text-blue-900">
                현재 <strong>{publicPreview.connectedCrewCount}개 크루</strong>가 연결된 시즌방이에요. 크루 운영진 계정으로 로그인하면 이 초대 화면으로 자동 복귀해 바로 수락할 수 있어요.
              </p>

              <button
                type="button"
                onClick={onLogin}
                className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#162660] text-sm font-bold text-white hover:bg-[#243878]"
              >
                <LogIn className="h-4 w-4" />
                로그인하고 초대 수락 계속하기
              </button>
            </div>
          ) : !preview ? (
            <div className="space-y-3">
              <h1 className="text-xl font-black">초대 링크를 사용할 수 없어요</h1>
              <p className="text-sm text-zinc-600">만료되었거나 회수된 초대 링크입니다.</p>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FCCA59] text-[#162660]">
                  <Home className="h-6 w-6" />
                </div>
                <div>
                  <p className="text-xs font-bold text-zinc-500">{preview.invitedByCrewName}에서 초대함</p>
                  <h1 className="text-xl font-black">{preview.seasonHouseName}</h1>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 rounded-2xl bg-[#FAF8F3] p-4 text-xs">
                <div>
                  <span className="text-zinc-500">일일 총 정원</span>
                  <p className="mt-0.5 text-base font-black">
                    {preview.capacityLimited ? `${preview.dailyCapacity}명` : '제한 없음'}
                  </p>
                </div>
                <div>
                  <span className="text-zinc-500">제안 보장석</span>
                  <p className="mt-0.5 text-base font-black">{preview.proposedGuaranteedCapacity}석</p>
                </div>
              </div>

              <div>
                <p className="flex items-center gap-1.5 text-xs font-bold text-zinc-600">
                  <Users className="h-3.5 w-3.5" /> 현재 참여 크루
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {preview.connectedCrews.map((c) => {
                    const style = getBadgeColorStyle(c.badgeColor);
                    return (
                      <span
                        key={c.crewId}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${style.pill}`}
                      >
                        <span className={`h-2 w-2 rounded-full ${style.dot}`} />
                        {c.crewName} (보장 {c.guaranteedCapacity}석)
                      </span>
                    );
                  })}
                </div>
              </div>

              {!preview.callerIsManager ? (
                <div className="flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                  <p>크루 운영진(캡틴/매니저) 계정으로 로그인해야 공동 시즌방 초대를 수락할 수 있습니다.</p>
                </div>
              ) : preview.alreadyConnected ? (
                <p className="rounded-2xl bg-blue-50 p-4 text-xs font-bold text-blue-800">
                  이미 이 시즌방에 연결되어 있는 크루입니다.
                </p>
              ) : (
                <>
                  {preview.hasExistingSeasonHouse && (
                    <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs leading-5 text-amber-900">
                      <p className="font-bold">기존 시즌방 안내 ({preview.existingSeasonHouseName})</p>
                      {preview.existingUpcomingBookingCount > 0 ? (
                        <p className="mt-1">
                          예정된 예약이 {preview.existingUpcomingBookingCount}건 남아 있어 바로 전환할 수 없습니다. 기존 예약을 먼저 정리해 주세요.
                        </p>
                      ) : preview.existingSeasonHouseShared ? (
                        <p className="mt-1">
                          다른 공동 시즌방에 연결되어 있습니다. 먼저 기존 시즌방에서 연결을 해제해 주세요.
                        </p>
                      ) : (
                        <p className="mt-1">
                          수락 시 기존 단독 시즌방은 비활성화되고 이 공동 시즌방으로 전환됩니다.
                        </p>
                      )}
                    </div>
                  )}

                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="text-xs font-bold text-zinc-700">
                      캘린더 표시 약칭 (최대 6자 권장)
                      <input
                        value={displayLabel}
                        maxLength={12}
                        onChange={(e) => handleLabelChange(e.target.value)}
                        placeholder={preview.callerCrewName?.slice(0, 6) || '크루 약칭'}
                        className="mt-1 w-full rounded-xl border border-zinc-300 px-3 py-2 text-sm font-normal"
                      />
                    </label>
                    <div className="text-xs font-bold text-zinc-700">
                      크루 배지 색상
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {BADGE_COLORS.map((color) => {
                          const style = BADGE_COLOR_STYLES[color];
                          return (
                            <button
                              key={color}
                              type="button"
                              aria-label={`배지 색상 ${style.label}`}
                              aria-pressed={badgeColor === color}
                              onClick={() => handleColorChange(color)}
                              className={`flex h-7 w-7 items-center justify-center rounded-full border-2 ${
                                badgeColor === color ? 'scale-110 border-zinc-900' : 'border-transparent'
                              }`}
                            >
                              <span className={`h-5 w-5 rounded-full ${style.dot}`} />
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={
                      busy ||
                      preview.existingUpcomingBookingCount > 0 ||
                      preview.existingSeasonHouseShared
                    }
                    onClick={() => void handleAccept(false)}
                    className="min-h-12 w-full rounded-2xl bg-[#162660] text-sm font-bold text-white hover:bg-[#243878] disabled:opacity-50"
                  >
                    {busy ? '연결하는 중...' : `'${preview.callerCrewName}' 크루로 공동 사용 수락`}
                  </button>
                </>
              )}

              {acceptFailure && (
                <div role="alert" className="space-y-2 rounded-2xl border border-red-200 bg-red-50 p-4 text-xs text-red-800">
                  <p className="font-bold">{acceptFailure.title}</p>
                  <p>{acceptFailure.message}</p>
                  {acceptFailure.transient && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleAccept(false)}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-red-700 px-3.5 font-bold text-white hover:bg-red-800 disabled:opacity-50"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      입력값 유지하고 다시 시도
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

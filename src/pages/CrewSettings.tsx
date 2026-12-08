import { ReservationLayout } from '../components/reservation/ReservationLayout';
import { CheckCircle2Icon, ChevronRightIcon, CopyIcon, Link2Icon, MapIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { getCrewInfo, updateCrew } from '../services/crew';
import { getUserInfo } from '../services/user';
import { getSchools, type SchoolOption } from '../services/schools';
import { CrewInfoUpdateRequest } from '../types/api';
import { isCrewCaptainRole, isCrewManagerRole, MANAGEMENT_TEAM_LABEL } from '../constants/crewRole';
import { CrewInvitationPanel } from '../components/onboarding/CrewInvitationPanel';
import { LoadingState } from '../components/LoadState';
import { JoinRequestsSetting } from '../components/crew/JoinRequestsSetting';
import { SaveBar } from '../components/SaveBar';

/** One way to approve applicants, stored as two flags: 무조건 승인 covers every applicant. */
type ApprovalMode = 'manager' | 'school' | 'all';
const approvalModeOf = (form: CrewInfoUpdateRequest): ApprovalMode =>
    form.inviteLinkAutoJoinEnabled ? 'all' : form.verifiedSchoolAutoJoinEnabled ? 'school' : 'manager';
/** The fields this screen saves; the season-house fields in the request belong to other screens. */
const EDITABLE_FIELDS = ['crewName', 'verifiedSchoolAutoJoinEnabled', 'schoolVerificationRequired', 'inviteLinkAutoJoinEnabled'] as const;

interface CrewSettingsProps {
    onBack: () => void;
    onSaved?: () => void;
    onCaptainGuideClick?: () => void;
}

export default function CrewSettings({ onBack, onSaved, onCaptainGuideClick }: CrewSettingsProps) {
    const [loading, setLoading] = useState(true);
    const [crewId, setCrewId] = useState<number | null>(null);
    const [isCaptain, setIsCaptain] = useState(false);
    const [canConfigure, setCanConfigure] = useState(false);
    const [loadFailed, setLoadFailed] = useState(false);
    const [verificationEnforced, setVerificationEnforced] = useState(false);
    const [savedInviteLinkAutoJoinEnabled, setSavedInviteLinkAutoJoinEnabled] = useState(false);
    const [schools, setSchools] = useState<SchoolOption[]>([]);
    const [selectedSchoolId, setSelectedSchoolId] = useState('');
    const [affiliatedSchoolName, setAffiliatedSchoolName] = useState('');
    const [requestCopied, setRequestCopied] = useState(false);
    const [formData, setFormData] = useState<CrewInfoUpdateRequest>({
        crewName: '',
        seasonHouseGuestEnabled: true,
        teachingEnabled: false,
        reservationOpenDay: 'FRIDAY',
        reservationOpenTime: '18:00',
        reservationOpenOffsetDays: 3,
        dailyCapacity: 0,
        isCapacityLimited: false,
        reservationPeriodLimitDays: 7,
        schoolVerificationRequired: false,
        verifiedSchoolAutoJoinEnabled: false,
    });

    const [joinRequestsClosed, setJoinRequestsClosed] = useState(false);
    const [savedForm, setSavedForm] = useState<CrewInfoUpdateRequest | null>(null);
    const [saving, setSaving] = useState(false);
    const [saveMessage, setSaveMessage] = useState('');
    const [saveError, setSaveError] = useState('');

    useEffect(() => {
        const fetchData = async () => {
            try {
                const user = await getUserInfo();
                if (!user.crew || !isCrewManagerRole(user.role)) return;
                setCanConfigure(true);
                if (user.crew) {
                    const cId = user.crew.crewId;
                    setCrewId(cId);
                    setIsCaptain(isCrewCaptainRole(user.role));
                    const [info, schoolOptions] = await Promise.all([
                        getCrewInfo(cId),
                        getSchools(),
                    ]);

                    setSchools(schoolOptions);
                    setVerificationEnforced(info.schoolVerificationEnforcementEnabled === true);
                    setSavedInviteLinkAutoJoinEnabled(info.inviteLinkAutoJoinEnabled === true);
                    if (info.kusbfAssociated && info.univ) {
                        setAffiliatedSchoolName(info.univ);
                        const affiliatedSchool = schoolOptions.find((school) => school.name === info.univ);
                        if (affiliatedSchool) setSelectedSchoolId(String(affiliatedSchool.id));
                    }

                    const loaded: CrewInfoUpdateRequest = {
                        crewName: info.name,
                        reservationOpenDay: info.reservationOpenDay || 'FRIDAY',
                        reservationOpenTime: info.reservationOpenTime || '18:00',
                        reservationOpenOffsetDays: info.reservationOpenOffsetDays ?? 3, // Default fallback
                        dailyCapacity: info.dailyCapacity,
                        isCapacityLimited: info.isCapacityLimited,
                        seasonHouseGuestEnabled: info.seasonHouseGuestEnabled !== false,
                        teachingEnabled: info.teachingEnabled === true,
                        reservationPeriodLimitDays: info.reservationPeriodLimitDays ?? 7,
                        reservationWindowDays: info.reservationWindowDays ?? ((info.reservationPeriodLimitDays ?? 7) > 0 ? (info.reservationPeriodLimitDays ?? 7) + 1 : 0),
                        schoolVerificationRequired: info.configuredSchoolVerificationRequired ?? info.schoolVerificationRequired,
                        verifiedSchoolAutoJoinEnabled: info.verifiedSchoolAutoJoinEnabled ?? false,
                        inviteLinkAutoJoinEnabled: info.inviteLinkAutoJoinEnabled ?? false,
                    };
                    setFormData(loaded);
                    setSavedForm(loaded);
                    setJoinRequestsClosed(info.joinRequestsClosed === true);
                }
            } catch (error) {
                setLoadFailed(true);
                console.error("Failed to fetch crew settings", error);
            } finally {
                setLoading(false);
            }
        };
        fetchData();
    }, []);

    const handleChange = (field: keyof CrewInfoUpdateRequest, value: CrewInfoUpdateRequest[keyof CrewInfoUpdateRequest]) => {
        setSaveMessage('');
        setFormData(prev => ({ ...prev, [field]: value }));
    };
    const setApprovalMode = (mode: ApprovalMode) => {
        setSaveMessage('');
        setFormData(prev => ({
            ...prev,
            inviteLinkAutoJoinEnabled: mode === 'all',
            // 무조건 승인 already admits everyone, so the school flag keeps its value underneath it.
            verifiedSchoolAutoJoinEnabled: mode === 'school' ? true : mode === 'manager' ? false : prev.verifiedSchoolAutoJoinEnabled,
        }));
    };
    const changedCount = savedForm ? EDITABLE_FIELDS.filter(field => (formData[field] ?? false) !== (savedForm[field] ?? false)).length : 0;
    const dirty = changedCount > 0;
    const leave = () => { if (!dirty || window.confirm('저장하지 않은 변경을 취소하고 나갈까요?')) onBack(); };

    const handleSave = async () => {
        if (!crewId || !canConfigure || loadFailed) return;

        // Construct payload with possible aliases to handle API strictness
        // Only the crew captain can change the crew name.
        const payload: Partial<CrewInfoUpdateRequest> & { id: number; name?: string } = {
            ...formData,
            id: crewId,
        };
        delete payload.reservationOpenDay;
        delete payload.reservationOpenTime;
        delete payload.reservationOpenOffsetDays;
        delete payload.reservationPeriodLimitDays;
        delete payload.reservationWindowDays;
        delete payload.reservationAlwaysOpen;
        delete payload.dailyCapacity;
        delete payload.isCapacityLimited;
        delete payload.seasonHouseGuestEnabled;
        delete payload.teachingEnabled;

        if (!isCaptain) {
            delete payload.crewName;
        } else {
            payload.name = formData.crewName;
        }
        if (!verificationEnforced) delete payload.schoolVerificationRequired;
        if (payload.inviteLinkAutoJoinEnabled === savedInviteLinkAutoJoinEnabled) delete payload.inviteLinkAutoJoinEnabled;

        setSaving(true);
        setSaveError('');
        setSaveMessage('');
        try {
            await updateCrew(crewId, payload);
            if (payload.inviteLinkAutoJoinEnabled !== undefined) {
                setSavedInviteLinkAutoJoinEnabled(payload.inviteLinkAutoJoinEnabled);
            }
            setSavedForm(formData);
            setSaveMessage('크루 설정을 저장했어요.');
            onSaved?.();
        } catch (error) {
            console.error("Failed to update crew", error);
            setSaveError('설정을 저장하지 못했어요. 입력한 값은 그대로예요. 잠시 후 다시 시도해 주세요.');
        } finally {
            setSaving(false);
        }
    };

    const handleCopySchoolRequest = async () => {
        const school = schools.find((option) => String(option.id) === selectedSchoolId);
        if (!school || !crewId) return;

        const requestText = [
            '[BoardBuddy 학교 연동 승인 요청]',
            `크루명: ${formData.crewName}`,
            `크루 ID: ${crewId}`,
            `요청 학교: ${school.name}`,
            '위 크루의 소속 학교 연동 검토 및 승인을 요청드립니다.',
        ].join('\n');

        try {
            await navigator.clipboard.writeText(requestText);
            setRequestCopied(true);
            window.setTimeout(() => setRequestCopied(false), 2500);
        } catch {
            window.prompt('아래 내용을 복사해 개발자 또는 서비스 관리자에게 전달해 주세요.', requestText);
        }
    };

    if (loading) return <div className="flex-1 overflow-y-auto bg-[#FAF8F3] px-4 py-6"><LoadingState label="크루 설정을 불러오는 중" /></div>;

    if (!canConfigure || loadFailed) return <ReservationLayout title="크루 설정" onBack={onBack}><div data-page-main className="reservation-content"><p role="alert" className="rounded-2xl border border-slate-200 bg-white p-4 text-sm leading-6 text-slate-600">{loadFailed ? '크루 설정을 불러오지 못했습니다. 잠시 후 다시 들어와 주세요.' : `${MANAGEMENT_TEAM_LABEL}만 설정을 관리할 수 있어요.`}</p></div></ReservationLayout>;

    const approvalMode = approvalModeOf(formData);
    const groupTitle = 'text-xs font-black tracking-wide text-slate-500';
    return (
        <ReservationLayout title="크루 설정" onBack={leave}>

            <div data-page-main className="reservation-content reservation-settings-content">
                {/* Grouped by what managers change most: who can apply, how they are approved, then the crew itself. */}
                <div className="space-y-8">
                    <section aria-labelledby="crew-settings-join" className="space-y-3">
                        <h2 id="crew-settings-join" className={groupTitle}>가입</h2>
                        {crewId !== null && (
                            <JoinRequestsSetting
                                crewId={crewId}
                                closed={joinRequestsClosed}
                                onChanged={(closed) => {
                                    setJoinRequestsClosed(closed);
                                    if (closed) {
                                        // The server turns 무조건 승인 모드 off together with closing.
                                        setSavedInviteLinkAutoJoinEnabled(false);
                                        handleChange('inviteLinkAutoJoinEnabled', false);
                                        setSavedForm(prev => prev && { ...prev, inviteLinkAutoJoinEnabled: false });
                                    }
                                }}
                            />
                        )}
                        {verificationEnforced ? (
                            <label className="reservation-panel flex cursor-pointer items-start gap-3">
                                <span className="min-w-0 flex-1">
                                    <span className="block text-sm font-bold text-zinc-900">학교 인증 필수 가입</span>
                                    <span className="mt-1 block text-xs leading-5 text-zinc-500">
                                        켜면 학교 인증을 완료한 계정만 새로 가입하거나 승인받을 수 있습니다. 이미 승인된 현재 멤버는 영향을 받지 않습니다.
                                        {approvalMode !== 'manager' && ' 자동 승인이 켜져 있어 이 제한은 적용되지 않고, 미인증 멤버도 운영진 검토로 가입할 수 있습니다.'}
                                    </span>
                                </span>
                                <input
                                    type="checkbox"
                                    checked={formData.schoolVerificationRequired}
                                    disabled={formData.verifiedSchoolAutoJoinEnabled}
                                    onChange={(event) => handleChange('schoolVerificationRequired', event.target.checked)}
                                    className="mt-1 h-5 w-5 shrink-0 rounded border-zinc-300 text-[#162660] focus:ring-[#162660]"
                                />
                            </label>
                        ) : (
                            <p className="px-1 text-xs leading-5 text-slate-500">
                                <span className="font-bold text-slate-600">학교 인증 필수 가입 · 일시 중지</span> — 준비 기간에는 학교 인증 없이 신청하고 운영진 승인을 받을 수 있어요.
                            </p>
                        )}
                    </section>

                    <section aria-labelledby="crew-settings-approval" className="space-y-3">
                        <h2 id="crew-settings-approval" className={groupTitle}>승인 방식</h2>
                        <fieldset className="reservation-panel space-y-1">
                            <legend className="sr-only">가입 신청 승인 방식</legend>
                            <label className="flex cursor-pointer items-start gap-3 rounded-xl p-2">
                                <input type="radio" name="crew-approval-mode" checked={approvalMode === 'manager'} onChange={() => setApprovalMode('manager')} className="mt-1 h-4 w-4 shrink-0 accent-[#162660]" />
                                <span className="min-w-0 flex-1">
                                    <span className="block text-sm font-bold text-zinc-900">운영진 승인</span>
                                    <span className="mt-0.5 block text-xs leading-5 text-zinc-500">모든 신청을 운영진이 검토해요.</span>
                                </span>
                            </label>
                            <label className="flex cursor-pointer items-start gap-3 rounded-xl p-2">
                                <input type="radio" name="crew-approval-mode" checked={approvalMode === 'school'} onChange={() => setApprovalMode('school')} className="mt-1 h-4 w-4 shrink-0 accent-[#162660]" />
                                <span className="min-w-0 flex-1">
                                    <span className="block text-sm font-bold text-zinc-900">학교 이메일 인증 시 자동 승인</span>
                                    <span className="mt-0.5 block text-xs leading-5 text-zinc-500">소속 학교 이메일 인증을 마친 사람은 신청하는 즉시 가입해요. 나머지는 운영진이 검토해요.</span>
                                </span>
                            </label>
                            <details className="pb-1 pl-9 text-xs leading-5 text-zinc-500">
                                <summary className="cursor-pointer font-bold text-zinc-600">학교 자동 승인 자세히</summary>
                                <p className="mt-1">가입 신청 후 인증을 마쳐도 대기 중인 신청이 자동 승인돼요. 인증하지 않았거나 다른 학교 사람의 신청은 운영진이 검토해요. 크루에 연동된 학교가 없으면 모든 신청을 운영진이 검토해요. 끄면 이후 신청은 운영진 승인으로 처리되고, 기존 멤버는 그대로예요.</p>
                            </details>
                            <label className="flex cursor-pointer items-start gap-3 rounded-xl p-2">
                                <input type="radio" name="crew-approval-mode" aria-describedby="crew-invite-auto-join-description" checked={approvalMode === 'all'} onChange={() => setApprovalMode('all')} className="mt-1 h-4 w-4 shrink-0 accent-red-700" />
                                <span className="min-w-0 flex-1">
                                    <span className="block text-sm font-bold text-zinc-900">무조건 승인</span>
                                    <span id="crew-invite-auto-join-description" className="mt-0.5 block text-xs leading-5 text-red-700">
                                        {joinRequestsClosed
                                            ? '주의: 초대 링크로 들어온 사람은 운영진 승인 없이 바로 가입해요.'
                                            : '주의: 초대 링크나 크루 검색으로 신청한 사람은 누구나 운영진 승인 없이 바로 가입해요.'}
                                    </span>
                                </span>
                            </label>
                        </fieldset>
                    </section>

                    {/* The invite panel is long; it follows the two settings managers change most. */}
                    {isCaptain && crewId !== null && <CrewInvitationPanel crewId={crewId} />}

                    <section aria-labelledby="crew-settings-info" className="space-y-3">
                        <h2 id="crew-settings-info" className={groupTitle}>크루 정보</h2>
                        <div className="reservation-panel space-y-2">
                            <label htmlFor="crew-settings-name" className="text-sm font-bold text-zinc-900">크루 이름</label>
                            <input
                                id="crew-settings-name"
                                type="text"
                                value={formData.crewName}
                                onChange={(e) => handleChange('crewName', e.target.value)}
                                disabled={!isCaptain}
                                className={`w-full px-4 py-3 rounded-xl border-none focus:ring-2 focus:ring-blue-500/20 ${!isCaptain ? 'bg-zinc-100 text-zinc-600 cursor-not-allowed' : 'bg-zinc-50'}`}
                            />
                            {!isCaptain && <p className="text-xs text-zinc-500">크루 이름은 크루장만 바꿀 수 있어요.</p>}
                        </div>

                        <div className="reservation-panel space-y-4">
                            <div className="flex items-start gap-3">
                                <div className="rounded-lg bg-blue-50 p-2 text-[#162660]">
                                    <Link2Icon className="h-5 w-5" />
                                </div>
                                <div className="min-w-0 flex-1">
                                    <div className="flex items-center justify-between gap-2">
                                        <h3 className="text-sm font-bold text-zinc-900">소속 학교 연동{!isCaptain && ' · 크루장 전용'}</h3>
                                        {affiliatedSchoolName && (
                                            <span className="flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-1 text-xs font-bold text-emerald-700">
                                                <CheckCircle2Icon className="h-3.5 w-3.5" /> 승인 완료
                                            </span>
                                        )}
                                    </div>
                                    <p className="mt-1 text-xs leading-5 text-zinc-500">
                                        크루 생성 후 개발자 또는 서비스 관리자의 승인을 받아 연동됩니다.
                                    </p>
                                </div>
                            </div>

                            {affiliatedSchoolName ? (
                                <div className="rounded-lg bg-zinc-50 px-3 py-3">
                                    <p className="text-xs text-zinc-500">현재 소속 학교</p>
                                    <p className="mt-1 text-sm font-bold text-zinc-900">{affiliatedSchoolName}</p>
                                </div>
                            ) : isCaptain ? (
                                <div className="space-y-3">
                                    <label className="block text-xs font-bold text-zinc-500">
                                        연동 요청 학교
                                        <select
                                            value={selectedSchoolId}
                                            onChange={(event) => setSelectedSchoolId(event.target.value)}
                                            className="mt-1.5 w-full rounded-xl border-none bg-zinc-50 px-3 py-3 text-sm text-zinc-900 focus:ring-2 focus:ring-blue-500/20"
                                        >
                                            <option value="">학교를 선택해 주세요</option>
                                            {schools.map((school) => (
                                                <option key={school.id} value={school.id}>{school.name}</option>
                                            ))}
                                        </select>
                                    </label>
                                    <button
                                        type="button"
                                        onClick={() => void handleCopySchoolRequest()}
                                        disabled={!selectedSchoolId}
                                        className="flex w-full items-center justify-center gap-2 rounded-xl border border-zinc-200 bg-white py-3 text-sm font-bold text-zinc-800 transition-colors hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-40"
                                    >
                                        {requestCopied ? <CheckCircle2Icon className="h-4 w-4 text-emerald-600" /> : <CopyIcon className="h-4 w-4" />}
                                        {requestCopied ? '요청 문구가 복사되었습니다' : '승인 요청 문구 복사'}
                                    </button>
                                    <p className="text-xs leading-4 text-zinc-500">복사한 요청 내용을 개발자 또는 서비스 관리자에게 전달해 주세요.</p>
                                </div>
                            ) : (
                                <p className="rounded-lg bg-zinc-50 px-3 py-3 text-xs leading-5 text-zinc-600">
                                    학교 연동 요청은 크루장만 진행할 수 있습니다.
                                </p>
                            )}
                        </div>

                        {isCaptain && onCaptainGuideClick && (
                            <button
                                type="button"
                                onClick={onCaptainGuideClick}
                                className="flex w-full items-center gap-3 rounded-2xl border border-blue-200 bg-blue-50 p-4 text-left transition-colors hover:bg-blue-100"
                            >
                                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-blue-900">
                                    <MapIcon className="h-5 w-5" />
                                </span>
                                <span className="min-w-0 flex-1">
                                    <span className="block text-sm font-black text-blue-950">크루장 시작 가이드</span>
                                    <span className="mt-1 block text-xs leading-5 text-blue-800">필요할 때 크루 운영 흐름을 다시 확인하세요.</span>
                                </span>
                                <ChevronRightIcon className="h-5 w-5 shrink-0 text-blue-800" />
                            </button>
                        )}
                    </section>

                    {saveMessage && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">{saveMessage}</p>}
                    {saveError && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">{saveError}</p>}
                    <SaveBar dirty={dirty} changedCount={changedCount} busy={saving} canSave={!isCaptain || formData.crewName.trim() !== ''}
                        onSave={() => void handleSave()}
                        onReset={() => { if (savedForm) { setFormData(savedForm); setSaveError(''); setSaveMessage('저장된 설정으로 되돌렸어요.'); } }} />
                </div>
            </div>
        </ReservationLayout>
    );
}

import { ReservationLayout } from '../components/reservation/ReservationLayout';
import { BadgeCheckIcon, CheckCircle2Icon, ChevronRightIcon, CopyIcon, HomeIcon, KeyRoundIcon, Link2Icon, MapIcon, RefreshCwIcon, SaveIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { getCrewInfo, resetCrewPin, updateCrew } from '../services/crew';
import { getUserInfo } from '../services/user';
import { getSchools, type SchoolOption } from '../services/schools';
import { CrewInfoUpdateRequest } from '../types/api';
import { isCrewCaptainRole, isCrewManagerRole } from '../constants/crewRole';
import Promote from './Promote';
import { SEASON_HOUSE_RESERVATIONS_ENABLED } from '../constants/operatingSeason';
import { CrewInvitationPanel } from '../components/onboarding/CrewInvitationPanel';

interface CrewSettingsProps {
    onBack: () => void;
    onSaved?: () => void;
    onCaptainGuideClick?: () => void;
    onSeasonHouseSettingsClick?: () => void;
}

export default function CrewSettings({ onBack, onSaved, onCaptainGuideClick, onSeasonHouseSettingsClick }: CrewSettingsProps) {
    const [loading, setLoading] = useState(true);
    const [crewId, setCrewId] = useState<number | null>(null);
    const [showPromote, setShowPromote] = useState(false);
    const [isCaptain, setIsCaptain] = useState(false);
    const [canConfigure, setCanConfigure] = useState(false);
    const [loadFailed, setLoadFailed] = useState(false);
    const [verificationEnforced, setVerificationEnforced] = useState(false);
    const [savedInviteLinkAutoJoinEnabled, setSavedInviteLinkAutoJoinEnabled] = useState(false);
    const [seasonHouseName, setSeasonHouseName] = useState<string | null>(null);
    const [seasonHouseShared, setSeasonHouseShared] = useState(false);
    const [schools, setSchools] = useState<SchoolOption[]>([]);
    const [selectedSchoolId, setSelectedSchoolId] = useState('');
    const [affiliatedSchoolName, setAffiliatedSchoolName] = useState('');
    const [requestCopied, setRequestCopied] = useState(false);
    const [formData, setFormData] = useState<CrewInfoUpdateRequest>({
        crewName: '',
        reservationOpenDay: 'FRIDAY',
        reservationOpenTime: '18:00',
        reservationOpenOffsetDays: 3,
        dailyCapacity: 0,
        isCapacityLimited: false,
        reservationPeriodLimitDays: 7,
        schoolVerificationRequired: false,
        verifiedSchoolAutoJoinEnabled: false,
        inviteLinkAutoJoinEnabled: false,
    });

    const [crewPin, setCrewPin] = useState('');
    const [resettingPin, setResettingPin] = useState(false);
    const [pinCopied, setPinCopied] = useState(false);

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
                    setSeasonHouseName(info.seasonHouseName ?? null);
                    setSeasonHouseShared(info.seasonHouseShared === true);
                    if (info.kusbfAssociated && info.univ) {
                        setAffiliatedSchoolName(info.univ);
                        const affiliatedSchool = schoolOptions.find((school) => school.name === info.univ);
                        if (affiliatedSchool) setSelectedSchoolId(String(affiliatedSchool.id));
                    }

                    setFormData({
                        crewName: info.name,
                        reservationOpenDay: info.reservationOpenDay || 'FRIDAY',
                        reservationOpenTime: info.reservationOpenTime || '18:00',
                        reservationOpenOffsetDays: info.reservationOpenOffsetDays ?? 3,
                        dailyCapacity: info.dailyCapacity,
                        isCapacityLimited: info.isCapacityLimited,
                        reservationPeriodLimitDays: info.reservationPeriodLimitDays ?? 7,
                        schoolVerificationRequired: info.configuredSchoolVerificationRequired ?? info.schoolVerificationRequired,
                        verifiedSchoolAutoJoinEnabled: info.verifiedSchoolAutoJoinEnabled ?? false,
                        inviteLinkAutoJoinEnabled: info.inviteLinkAutoJoinEnabled ?? false,
                    });
                    setCrewPin(info.crewPin || '');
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
        setFormData(prev => ({ ...prev, [field]: value }));
    };

    const handleSave = async () => {
        if (!crewId || !canConfigure || loadFailed) return;

        // Crew Settings only persists crew-level identity & join policy.
        // Season house capacity/schedule/quotas live in SeasonHouseSettings.
        const payload: Partial<CrewInfoUpdateRequest> & { id: number; name?: string } = {
            id: crewId,
            verifiedSchoolAutoJoinEnabled: formData.verifiedSchoolAutoJoinEnabled ?? false,
        };
        if (verificationEnforced) {
            payload.schoolVerificationRequired = formData.schoolVerificationRequired;
        }
        if (isCaptain) {
            payload.crewName = formData.crewName;
            payload.name = formData.crewName;
        }
        if ((formData.inviteLinkAutoJoinEnabled === true) !== savedInviteLinkAutoJoinEnabled) {
            payload.inviteLinkAutoJoinEnabled = formData.inviteLinkAutoJoinEnabled === true;
        }

        const confirmed = window.confirm(`크루 설정을 저장하시겠습니까?`);
        if (!confirmed) return;

        try {
            console.log("Saving Crew Settings:", { crewId, payload });
            await updateCrew(crewId, payload);
            if (payload.inviteLinkAutoJoinEnabled !== undefined) {
                setSavedInviteLinkAutoJoinEnabled(payload.inviteLinkAutoJoinEnabled);
            }
            onSaved?.();
            alert("설정이 저장되었습니다.");
            onBack();
        } catch (error) {
            console.error("Failed to update crew", error);
            alert("설정을 저장하지 못했습니다. 잠시 후 다시 시도해주세요.");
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

    const handleCopyPin = async () => {
        if (!crewPin) return;
        try {
            await navigator.clipboard.writeText(crewPin);
            setPinCopied(true);
            window.setTimeout(() => setPinCopied(false), 2000);
        } catch {
            window.prompt('가입 PIN을 복사해 주세요.', crewPin);
        }
    };

    const handleResetPin = async () => {
        if (!crewId || !window.confirm('가입 PIN을 새로 발급할까요? 기존 PIN은 즉시 사용할 수 없게 됩니다.')) return;
        setResettingPin(true);
        try {
            setCrewPin(await resetCrewPin(crewId));
            setPinCopied(false);
        } catch (error) {
            console.error('Failed to reset crew PIN', error);
            alert('PIN을 재발급하지 못했습니다.');
        } finally {
            setResettingPin(false);
        }
    };

    if (loading) return <div className="flex-1 flex items-center justify-center">로딩 중...</div>;

    if (!canConfigure || loadFailed) return <ReservationLayout title="크루 설정" onBack={onBack}><main className="reservation-content"><p role="alert" className="rounded-2xl border border-slate-200 bg-white p-4 text-sm leading-6 text-slate-600">{loadFailed ? '크루 설정을 불러오지 못했습니다. 잠시 후 다시 들어와 주세요.' : '크루장과 임원진만 설정을 관리할 수 있어요.'}</p></main></ReservationLayout>;

    if (showPromote && crewId) {
        return <Promote crewId={crewId} onBack={() => setShowPromote(false)} />;
    }

    return (
        <ReservationLayout title="크루 설정" onBack={onBack}>

            <main className="reservation-content reservation-settings-content">
                <div className="space-y-6">
                    {isCaptain && crewId !== null && <CrewInvitationPanel crewId={crewId} />}
                    {/* Crew Name */}
                    <div className="space-y-2">
                        <label htmlFor="crew-settings-name" className="text-sm font-bold text-zinc-900">크루 이름</label>
                        <input
                            id="crew-settings-name"
                            type="text"
                            value={formData.crewName}
                            onChange={(e) => handleChange('crewName', e.target.value)}
                            disabled={!isCaptain}
                            className={`w-full px-4 py-3 rounded-xl border-none focus:ring-2 focus:ring-blue-500/20 ${!isCaptain ? 'bg-zinc-100 text-zinc-500 cursor-not-allowed' : 'bg-zinc-50'
                                }`}
                        />
                    </div>

                    {isCaptain && (
                        <section className="rounded-2xl border border-blue-100 bg-blue-50 p-4">
                            <div className="flex items-start gap-3">
                                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#162660] shadow-sm">
                                    <KeyRoundIcon className="h-5 w-5" />
                                </span>
                                <div className="min-w-0 flex-1">
                                    <p className="text-xs font-bold text-blue-700">현재 가입 PIN</p>
                                    <p className="mt-1 font-mono text-3xl font-black tracking-[0.3em] text-[#162660]">{crewPin || '----'}</p>
                                    <p className="mt-1 text-xs leading-5 text-blue-700/70">가입할 멤버에게 이 번호를 전달하세요.</p>
                                </div>
                            </div>
                            <div className="mt-4 grid grid-cols-2 gap-2">
                                <button type="button" onClick={() => void handleCopyPin()} disabled={!crewPin} className="flex items-center justify-center gap-2 rounded-xl bg-white px-3 py-2.5 text-xs font-black text-[#162660] shadow-sm disabled:opacity-40">
                                    <CopyIcon className="h-4 w-4" /> {pinCopied ? '복사됨' : 'PIN 복사'}
                                </button>
                                <button type="button" onClick={() => void handleResetPin()} disabled={resettingPin} className="flex items-center justify-center gap-2 rounded-xl bg-[#162660] px-3 py-2.5 text-xs font-black text-white disabled:opacity-50">
                                    <RefreshCwIcon className={`h-4 w-4 ${resettingPin ? 'animate-spin' : ''}`} /> {resettingPin ? '재발급 중' : 'PIN 재발급'}
                                </button>
                            </div>
                        </section>
                    )}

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

                    {/* School affiliation */}
                    <section className="reservation-panel space-y-4">
                        <div className="flex items-start gap-3">
                            <div className="rounded-lg bg-blue-50 p-2 text-[#162660]">
                                <Link2Icon className="h-5 w-5" />
                            </div>
                            <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-2">
                                    <h2 className="text-sm font-bold text-zinc-900">소속 학교 연동</h2>
                                    {affiliatedSchoolName && (
                                        <span className="flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-1 text-[11px] font-bold text-emerald-700">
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
                                <p className="text-[11px] leading-4 text-zinc-400">복사한 요청 내용을 개발자 또는 서비스 관리자에게 전달해 주세요.</p>
                            </div>
                        ) : (
                            <p className="rounded-lg bg-zinc-50 px-3 py-3 text-xs leading-5 text-zinc-500">
                                학교 연동 요청은 크루장만 진행할 수 있습니다.
                            </p>
                        )}
                    </section>

                    <section className="reservation-panel">
                        <label className="flex cursor-pointer items-start gap-3">
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                                <BadgeCheckIcon className="h-5 w-5" />
                            </span>
                            <span className="min-w-0 flex-1">
                                <span className="block text-sm font-bold text-zinc-900">학교 이메일 인증 시 자동 승인</span>
                                <span className="mt-1 block text-xs leading-5 text-zinc-500">
                                    켜면 가입 PIN이 맞고 크루 소속 학교 이메일 인증을 완료한 멤버는 바로 가입합니다.
                                    가입 신청 후 인증을 완료해도 대기 중인 신청이 자동 승인됩니다.
                                    미인증 또는 다른 학교 멤버의 신청은 운영진이 검토합니다.
                                    크루에 연동된 학교가 없으면 모든 신청을 운영진이 검토합니다.
                                    끄면 이후 가입 신청은 운영진 승인으로 처리되며, 기존 멤버는 유지됩니다.
                                </span>
                            </span>
                            <input
                                type="checkbox"
                                checked={formData.verifiedSchoolAutoJoinEnabled ?? false}
                                onChange={(event) => handleChange('verifiedSchoolAutoJoinEnabled', event.target.checked)}
                                className="mt-2 h-5 w-5 rounded border-zinc-300 text-[#162660] focus:ring-[#162660]"
                            />
                        </label>
                    </section>

                    <section className="reservation-panel">
                        <label className="flex cursor-pointer items-start gap-3">
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[#162660]">
                                <BadgeCheckIcon className="h-5 w-5" />
                            </span>
                            <span className="min-w-0 flex-1">
                                <span className="block text-sm font-bold text-zinc-900">학교 인증 필수 가입{!verificationEnforced && ' (일시 중지)'}</span>
                                <span className="mt-1 block text-xs leading-5 text-zinc-500">
                                    {!verificationEnforced
                                        ? '학교 이메일 인증 준비 기간에는 모든 학교에서 이 제한을 적용하지 않습니다. 학교 인증 없이 PIN으로 신청하고 운영진 승인을 받을 수 있습니다.'
                                        : '켜면 학교 인증을 완료한 계정만 새로 가입하거나 승인받을 수 있습니다. 이미 승인된 현재 멤버는 영향을 받지 않습니다.'}
                                    {formData.verifiedSchoolAutoJoinEnabled && ' 자동 가입이 켜져 있어 이 제한은 적용되지 않고, 미인증 멤버도 운영진 검토로 가입할 수 있습니다.'}
                                </span>
                            </span>
                            <input
                                type="checkbox"
                                checked={verificationEnforced && formData.schoolVerificationRequired}
                                disabled={!verificationEnforced || formData.verifiedSchoolAutoJoinEnabled}
                                onChange={(event) => handleChange('schoolVerificationRequired', event.target.checked)}
                                className="mt-2 h-5 w-5 rounded border-zinc-300 text-[#162660] focus:ring-[#162660]"
                            />
                        </label>
                    </section>

                    {/* Season house settings navigation card (separated from crew settings) */}
                    {SEASON_HOUSE_RESERVATIONS_ENABLED && onSeasonHouseSettingsClick && (
                        <button
                            type="button"
                            onClick={onSeasonHouseSettingsClick}
                            className="flex w-full items-center gap-3 rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4 text-left transition-colors hover:bg-indigo-100/70"
                        >
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#162660] shadow-sm">
                                <HomeIcon className="h-5 w-5" />
                            </span>
                            <span className="min-w-0 flex-1">
                                <span className="flex items-center gap-2 text-sm font-black text-[#162660]">
                                    시즌방 설정으로 이동
                                    {seasonHouseShared && (
                                        <span className="rounded-full bg-[#162660] px-2 py-0.5 text-[10px] font-bold text-white">공동 사용 중</span>
                                    )}
                                </span>
                                <span className="mt-1 block text-xs leading-5 text-zinc-600">
                                    {seasonHouseName
                                        ? `'${seasonHouseName}'의 정원·오픈 시간·취소 마감·크루별 보장석·공동 사용 초대는 시즌방 설정에서 관리합니다.`
                                        : '정원·예약 오픈 시간·취소 마감·게스트·강습 설정과 공동 시즌방 초대는 시즌방 설정에서 관리합니다.'}
                                </span>
                            </span>
                            <ChevronRightIcon className="h-5 w-5 shrink-0 text-[#162660]" />
                        </button>
                    )}
                    <section aria-labelledby="crew-danger-zone" className="space-y-3 rounded-3xl border border-red-200 bg-red-50 p-4">
                        <h2 id="crew-danger-zone" className="text-sm font-bold text-red-800">Danger Zone</h2>
                        <label className="flex cursor-pointer items-start justify-between gap-3">
                            <span className="min-w-0 flex-1">
                                <span className="block text-sm font-bold text-zinc-900">크루 초대 링크로 바로 가입</span>
                                <span id="crew-invite-auto-join-description" className="mt-1 block text-xs leading-5 text-zinc-600">
                                    켜면 유효한 초대 링크나 QR을 사용하는 사람이 학교 이메일 인증과 운영진 승인 없이 바로 멤버가 됩니다.
                                    이미 공유한 링크에도 적용됩니다.
                                </span>
                            </span>
                            <input
                                type="checkbox"
                                aria-label="크루 초대 링크로 바로 가입"
                                aria-describedby="crew-invite-auto-join-description"
                                checked={formData.inviteLinkAutoJoinEnabled === true}
                                onChange={(event) => handleChange('inviteLinkAutoJoinEnabled', event.target.checked)}
                                className="mt-1 h-5 w-5 rounded border-zinc-300 text-red-700 focus:ring-red-700"
                            />
                        </label>
                    </section>
                    <button
                        onClick={handleSave}
                        className="reservation-primary w-full py-4 mt-8 flex items-center justify-center gap-2"
                    >
                        <SaveIcon className="w-5 h-5" />
                        저장하기
                    </button>

                    {/* Manage Managers Button */}
                    {isCaptain && (
                        <button
                            onClick={() => setShowPromote(true)}
                            className="reservation-secondary w-full py-4 text-sm"
                        >
                            운영진 관리
                        </button>
                    )}

                    <div className="h-10" />
                </div>
            </main>
        </ReservationLayout>
    );
}

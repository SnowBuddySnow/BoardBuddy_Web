import BuddyMascot from '../components/BuddyMascot';
import KakaoSignupImport from "../components/KakaoSignupImport";
import SignupSchoolEmailVerification, {
  type VerifiedSignupEmail,
} from "../components/SignupSchoolEmailVerification";
import { SchoolEmailInput } from "../components/SchoolEmailInput";
import { getSignupPrefill, setSignupPrefill } from "@boardbuddy/shared/lib/signupPrefill";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  ArrowLeft,
  Check,
  GraduationCap,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { Button } from "../components/Button";
import { SchoolPicker } from "../components/SchoolPicker";
import { TermsModal } from "../components/TermsModal";
import { SIGNUP_TERMS } from "../content/signupTerms";
import { LEGAL_DOCUMENT_VERSION } from "../content/legalDocuments";
import apiClient from "@boardbuddy/shared/lib/axios";
import {
  clearTempAccessToken,
  getAccountId,
  getSignupToken,
  saveAccountId,
  saveAuthTokens,
  saveTempAccessToken,
} from "@boardbuddy/shared/lib/session";
import {
  confirmPhoneVerification,
  requestPhoneVerification,
} from "@boardbuddy/shared/services/phoneVerification";
import { getSchools, type SchoolOption } from "../services/schools";
import { getApiErrorMessage, getApiErrorStatus } from "@boardbuddy/shared/lib/apiError";
import { cachePhoneSharing, savePhoneSharing } from "../lib/phoneSharing";
import { useFeedback } from "../components/feedback/feedbackContext";
import { SCHOOL_EMAIL_AUTH_AVAILABLE } from "../config/features";
import { getSignupPolicy, type SignupPolicy } from "@boardbuddy/shared/services/signupPolicy";
import { getOnboardingStatus } from "@boardbuddy/shared/services/onboarding";
import {
  clearNonMemberConversionIntent,
  getNonMemberConversionToken,
  markNonMemberConversionCompleted,
} from "../lib/nonMemberConversion";
import {
  prefillNonMemberConversion,
  type NonMemberConversionPrefill,
} from "@boardbuddy/shared/services/nonMemberEvent";
import type { UserType } from "@boardbuddy/shared/types/api";

interface UserInfoInputProps {
  onBack: () => void;
  onSuccess?: (requiresStudentVerification?: boolean) => void;
  onLinkedExistingAccount?: (userType: UserType) => void;
}
const inputClass =
  "mt-2 h-12 w-full min-w-0 rounded-2xl border border-zinc-300 bg-white px-4 text-base text-zinc-900 focus-visible:outline-2 focus-visible:outline-[#162660] disabled:bg-zinc-100";
const steps = ["정보·인증", "약관·가입"];
const providerLabels: Record<string, string> = { KAKAO: "카카오", NAVER: "네이버", APPLE: "Apple" };
const formatLinkedProviders = (providers?: Array<"KAKAO" | "NAVER" | "APPLE">) => {
  const labels = (providers ?? []).map((provider) => providerLabels[provider] ?? provider);
  return labels.length > 0 ? labels.join(" · ") : "카카오 · 네이버";
};

export default function UserInfoInput({
  onBack,
  onSuccess,
  onLinkedExistingAccount,
}: UserInfoInputProps) {
  const { toast } = useFeedback();
  const [step, setStep] = useState(0);
  const [profileType, setProfileType] = useState<"GENERAL" | "STUDENT">(
    "STUDENT",
  );
  const [editProviderName, setEditProviderName] = useState(
    () => !getSignupPrefill().name,
  );
  const [name, setName] = useState(() => getSignupPrefill().name || "");
  const [school, setSchool] = useState<SchoolOption | null>(null);
  const [studentNumber, setStudentNumber] = useState("");
  const [gender, setGender] = useState<"FEMALE" | "MALE" | null>(
    () => getSignupPrefill().gender ?? null,
  );
  const [schoolEmailProof, setSchoolEmailProof] =
    useState<VerifiedSignupEmail | null>(null);
  const [schoolOwnerRevision, setSchoolOwnerRevision] = useState(0);
  const [email, setEmail] = useState("");
  const [phoneNumber, setPhoneNumber] = useState(() => {
    let digits = (getSignupPrefill().phoneNumber || "").replace(/\D/g, "");
    if (digits.startsWith("82")) digits = "0" + digits.slice(2);
    return /^0[17]0\d{8}$/.test(digits)
      ? `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}`
      : "";
  });
  const [phoneChallengeId, setPhoneChallengeId] = useState<string | null>(null);
  const [phoneCode, setPhoneCode] = useState("");
  const [phoneVerified, setPhoneVerified] = useState(false);
  const [phoneVerificationSkipped, setPhoneVerificationSkipped] =
    useState(false);
  const [phoneRetryAfter, setPhoneRetryAfter] = useState(0);
  const [phoneBusy, setPhoneBusy] = useState(false);
  const [phoneNotice, setPhoneNotice] = useState("");
  const [linkedExistingAccount, setLinkedExistingAccount] = useState<{
    userType: UserType;
    linkedProviders: Array<"KAKAO" | "NAVER" | "APPLE">;
  } | null>(null);
  const [showPausedAccountLink, setShowPausedAccountLink] = useState(false);
  const [terms, setTerms] = useState({
    service: false,
    privacy: false,
    thirdParty: false,
    over14: false,
  });
  const [phoneConsentPreference, setPhoneConsentPreference] = useState<
    "each_time" | "always"
  >("each_time");
  const [activeModal, setActiveModal] = useState<
    keyof typeof SIGNUP_TERMS | null
  >(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [schools, setSchools] = useState<SchoolOption[]>([]);
  const [schoolsLoading, setSchoolsLoading] = useState(false);
  const [schoolsError, setSchoolsError] = useState("");
  const [schoolsAttempt, setSchoolsAttempt] = useState(0);
  const [signupPolicy, setSignupPolicy] = useState<SignupPolicy | null>(null);
  const [policyError, setPolicyError] = useState("");
  const [policyAttempt, setPolicyAttempt] = useState(0);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const allTermsRef = useRef<HTMLInputElement>(null);
  const phoneEdited = useRef(false);
  const nameEdited = useRef(false);
  const genderEdited = useRef(false);
  const [missingKakaoScopes, setMissingKakaoScopes] = useState(
    () => getSignupPrefill().missingConsentScopes ?? [],
  );
  const [conversionToken] = useState<string | null>(() =>
    getNonMemberConversionToken(),
  );
  const [conversionPrefill, setConversionPrefill] =
    useState<NonMemberConversionPrefill | null>(null);
  const [conversionVerifiedPhone, setConversionVerifiedPhone] = useState<
    string | null
  >(null);
  const schoolEdited = useRef(false);
  const signupAllowed =
    !!signupPolicy &&
    (profileType === "STUDENT"
      ? signupPolicy.studentEnabled
      : signupPolicy.regularEnabled);
  const busy = phoneBusy || isLoading;

  useEffect(() => {
    if (!conversionToken) return;
    let cancelled = false;
    prefillNonMemberConversion(conversionToken)
      .then((prefill) => {
        if (cancelled || !prefill?.valid) return;
        setConversionPrefill(prefill);
        setProfileType("STUDENT");
        if (prefill.name && !nameEdited.current) {
          setName(prefill.name);
          setEditProviderName(true);
        }
        let digits = (prefill.phoneNumber || "").replace(/\D/g, "");
        if (digits.startsWith("82")) digits = "0" + digits.slice(2);
        const formatted = /^0[17]0\d{8}$/.test(digits)
          ? `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}`
          : prefill.phoneNumber;
        if (!phoneEdited.current && formatted) {
          setPhoneNumber(formatted);
        }
        if (!prefill.existingPhoneConflict && formatted) {
          setConversionVerifiedPhone(formatted);
          if (!phoneEdited.current) {
            setPhoneVerified(true);
            setPhoneVerificationSkipped(false);
          }
        } else if (prefill.existingPhoneConflict) {
          setPhoneNotice(
            "해당 번호로 이미 가입된 계정이 있어요. 아래에서 SMS 인증을 완료하면 기존 계정과 연결됩니다.",
          );
        }
      })
      .catch(() => {
        // Ignore expired or unavailable non-member conversion prefill.
      });
    return () => {
      cancelled = true;
    };
  }, [conversionToken]);

  useEffect(() => {
    if (!conversionPrefill || schoolEdited.current || schools.length === 0)
      return;
    const matched =
      (conversionPrefill.schoolId != null
        ? schools.find((item) => item.id === conversionPrefill.schoolId)
        : undefined) ??
      (conversionPrefill.schoolName
        ? schools.find((item) => item.name === conversionPrefill.schoolName)
        : undefined);
    if (matched) {
      setSchool((current) => current ?? matched);
    }
  }, [conversionPrefill, schools]);

  useEffect(() => {
    let cancelled = false;
    const accountId = getAccountId();
    if (!accountId || !getSignupToken()) return;
    getOnboardingStatus()
      .then((status) => {
        if (
          cancelled ||
          phoneEdited.current ||
          getAccountId() !== accountId ||
          !status.verifiedPhoneNumber
        )
          return;
        let digits = status.verifiedPhoneNumber.replace(/\D/g, "");
        if (digits.startsWith("82")) digits = "0" + digits.slice(2);
        if (!/^0[17]0\d{8}$/.test(digits)) return;
        setPhoneNumber(
          `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}`,
        );
        setPhoneVerified(true);
      })
      .catch(() => {
        /* Keep the ordinary phone-verification path available. */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    getSignupPolicy()
      .then((policy) => {
        if (cancelled) return;
        setSignupPolicy(policy);
        if (policy.studentEnabled !== policy.regularEnabled)
          setProfileType(policy.studentEnabled ? "STUDENT" : "GENERAL");
      })
      .catch(() => {
        if (!cancelled)
          setPolicyError(
            "가입 접수 상태를 불러오지 못했습니다. 다시 시도해 주세요.",
          );
      });
    return () => {
      cancelled = true;
    };
  }, [policyAttempt]);
  useEffect(() => {
    if (!signupPolicy?.studentEnabled || profileType !== "STUDENT") return;
    let cancelled = false;
    setSchoolsLoading(true);
    setSchoolsError("");
    getSchools({ allowDevFallback: false })
      .then((data) => {
        if (!cancelled) setSchools(data);
      })
      .catch(() => {
        if (!cancelled) setSchoolsError("학교 목록을 불러오지 못했습니다.");
      })
      .finally(() => {
        if (!cancelled) setSchoolsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [profileType, signupPolicy?.studentEnabled, schoolsAttempt]);
  useEffect(() => {
    if (phoneRetryAfter <= 0) return;
    const timer = window.setTimeout(
      () => setPhoneRetryAfter((seconds) => Math.max(0, seconds - 1)),
      1000,
    );
    return () => window.clearTimeout(timer);
  }, [phoneRetryAfter]);
  useEffect(() => {
    scrollRef.current?.scrollTo?.({ top: 0 });
    titleRef.current?.focus({ preventScroll: true });
  }, [step]);
  const allRequiredTermsChecked =
    terms.service && terms.privacy && terms.thirdParty && terms.over14;
  const someRequiredTermsChecked =
    terms.service || terms.privacy || terms.thirdParty || terms.over14;
  useEffect(() => {
    if (allTermsRef.current)
      allTermsRef.current.indeterminate =
        someRequiredTermsChecked && !allRequiredTermsChecked;
  }, [step, allRequiredTermsChecked, someRequiredTermsChecked]);

  const personalError = () => {
    if (!name.trim())
      return profileType === "STUDENT"
        ? "실명을 입력해 주세요."
        : "닉네임을 입력해 주세요.";
    if (
      profileType === "STUDENT" &&
      (!school || !schools.some((option) => option.id === school.id))
    )
      return "검색 결과에서 학교를 선택해 주세요.";
    if (profileType === "STUDENT" && !studentNumber.trim())
      return "학번을 입력해 주세요.";
    if (!gender) return "성별을 선택해 주세요.";
    const visibleEmail =
      profileType === "GENERAL" || SCHOOL_EMAIL_AUTH_AVAILABLE;
    if (
      visibleEmail &&
      email.trim() &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
    )
      return "이메일 형식을 확인해 주세요.";
    if (
      SCHOOL_EMAIL_AUTH_AVAILABLE &&
      profileType === "STUDENT" &&
      email.trim() &&
      school?.emailDomains.length
    ) {
      const domain = email.trim().toLowerCase().split("@")[1] || "";
      if (
        !school.emailDomains.some(
          (item) =>
            domain === item.toLowerCase() ||
            domain.endsWith(`.${item.toLowerCase()}`),
        )
      )
        return "선택한 학교의 이메일을 입력해 주세요.";
    }
    return "";
  };
  const phoneError = () =>
    !/^0[17]0-\d{4}-\d{4}$/.test(phoneNumber)
      ? "전화번호를 확인해 주세요. (010 또는 070으로 시작하는 11자리)"
      : phoneNumber.startsWith("070-") && !signupPolicy?.phone070Enabled
        ? "현재 070 번호로 신규 가입할 수 없습니다. 010 번호를 사용해 주세요."
      : !phoneVerified
        ? "전화번호 인증을 완료해 주세요."
        : "";
  const move = (next: number) => {
    setError("");
    setStep(next);
  };
  const sendCode = async () => {
    if (phoneBusy || phoneRetryAfter > 0) return;
    if (!/^0[17]0-\d{4}-\d{4}$/.test(phoneNumber)) {
      setError("전화번호를 확인해 주세요. (010 또는 070으로 시작하는 11자리)");
      return;
    }
    setPhoneBusy(true);
    setError("");
    setPhoneNotice("");
    try {
      const challenge = await requestPhoneVerification(phoneNumber);
      setPhoneChallengeId(challenge.challengeId);
      setPhoneCode("");
      setPhoneVerified(false);
      setPhoneVerificationSkipped(false);
      setPhoneRetryAfter(challenge.retryAfterSeconds);
      setPhoneNotice("문자로 받은 인증번호를 입력해 주세요.");
    } catch (requestError) {
      setError(
        getApiErrorStatus(requestError) === 503
          ? "문자 발송이 지연되고 있습니다. 잠시 후 다시 시도해 주세요."
          : getApiErrorMessage(requestError) ||
              "인증번호를 보내지 못했습니다. 다시 시도해 주세요.",
      );
    } finally {
      setPhoneBusy(false);
    }
  };
  const confirmCode = async () => {
    if (phoneBusy || !phoneChallengeId || !/^\d{6}$/.test(phoneCode)) return;
    setPhoneBusy(true);
    setError("");
    try {
      const result = await confirmPhoneVerification(
        phoneChallengeId,
        phoneCode,
      );
      if (String(result.accountId) !== getAccountId()) {
        setSchoolEmailProof(null);
        setSchoolOwnerRevision((value) => value + 1);
      }
      saveAccountId(result.accountId);
      saveTempAccessToken(result.accessToken);
      setPhoneVerified(true);
      setPhoneVerificationSkipped(false);
      if (
        result.resolution === "LINKED_EXISTING_ACCOUNT" &&
        result.status === "ACTIVE"
      ) {
        saveAuthTokens(result.accessToken, result.refreshToken);
        clearTempAccessToken();
        setSignupPrefill(result.accountId);
        setLinkedExistingAccount({
          userType: result.userType,
          linkedProviders: result.linkedProviders ?? [],
        });
        setPhoneNotice("");
        return;
      }
      if (result.resolution === "LINKED_EXISTING_ACCOUNT") {
        setPhoneNotice(
          "이전에 시작한 가입 정보와 연결되었습니다. 남은 정보를 입력해 가입을 완료해 주세요.",
        );
      } else if (
        signupPolicy &&
        !signupPolicy.regularEnabled &&
        !signupPolicy.studentEnabled
      ) {
        setPhoneNotice(
          "해당 번호로 가입된 기존 계정이 없습니다. 현재 신규 회원가입은 일시 중단 상태입니다.",
        );
      } else {
        setPhoneNotice("");
      }
    } catch (requestError) {
      setError(
        getApiErrorMessage(requestError) ||
          "인증번호가 올바르지 않거나 만료되었습니다.",
      );
    } finally {
      setPhoneBusy(false);
    }
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (!signupAllowed) {
      setError("선택한 유형의 신규 가입은 일시 중단되었습니다.");
      return;
    }
    const firstError = personalError();
    if (firstError) {
      setStep(0);
      setError(firstError);
      return;
    }
    const secondError = phoneError();
    if (secondError) {
      setStep(0);
      setError(secondError);
      return;
    }
    if (
      profileType === "STUDENT" &&
      SCHOOL_EMAIL_AUTH_AVAILABLE &&
      email.trim() &&
      school?.emailDomains.length &&
      (!schoolEmailProof ||
        schoolEmailProof.schoolId !== school.id ||
        schoolEmailProof.email !== email.trim().toLowerCase() ||
        schoolEmailProof.expiresAt <= Date.now())
    ) {
      setStep(0);
      setError("입력한 학교 이메일을 먼저 인증해 주세요.");
      return;
    }
    if (step === 0) {
      move(1);
      return;
    }
    if (!allRequiredTermsChecked) {
      setError("필수 약관, 개인정보 동의 및 만 14세 이상 확인을 모두 완료해 주세요.");
      return;
    }
    const token = getSignupToken();
    const accountId = getAccountId();
    if (!token || !accountId) {
      setError("로그인 정보가 만료되었습니다. 다시 로그인해 주세요.");
      return;
    }
    setIsLoading(true);
    setError("");
    try {
      const response = await apiClient.put(
        `/accounts/${accountId}/profile`,
        {
          userType: profileType === "STUDENT" ? "KUSBF" : "REGULAR",
          displayName: name.trim(),
          email:
            profileType === "STUDENT" && !SCHOOL_EMAIL_AUTH_AVAILABLE
              ? undefined
              : email.trim() || undefined,
          schoolId: profileType === "STUDENT" ? school?.id : undefined,
          studentNumber:
            profileType === "STUDENT" ? studentNumber.trim() : undefined,
          gender,
          phoneNumber,
          schoolEmailChallengeId:
            profileType === "STUDENT"
              ? schoolEmailProof?.challengeId
              : undefined,
          nonMemberConversionToken: conversionToken || undefined,
          // All four are required above, so reaching this point means each was ticked.
          consents: (
            ["TERMS_OF_SERVICE", "PRIVACY_COLLECTION", "THIRD_PARTY_PROVISION", "AGE_OVER_14"] as const
          ).map((kind) => ({ kind, version: LEGAL_DOCUMENT_VERSION })),
        },
        { headers: { Authorization: `Bearer ${token}` } },
      );
      const completed = response.data.data as {
        accessToken: string;
        refreshToken: string;
        universityVerificationStatus?: string;
      };
      saveAuthTokens(completed.accessToken, completed.refreshToken);
      clearTempAccessToken();
      // 항상 동의 lives on the server (managers read it there); "ask each time" is the server default.
      // The account already exists, so a failed save must not read as a failed signup.
      if (phoneConsentPreference === "always") {
        try {
          await savePhoneSharing("always");
        } catch (saveError) {
          console.error("Failed to save phone sharing preference", saveError);
          // Kept in this browser so the account screen can still carry it over to the server.
          cachePhoneSharing("always");
          toast({
            tone: "error",
            message:
              "가입은 완료됐지만 '항상 동의' 설정은 저장하지 못했어요. 내 정보 > 계정 관리에서 다시 설정해 주세요.",
          });
        }
      } else {
        cachePhoneSharing("each_time");
      }
      if (conversionToken) {
        markNonMemberConversionCompleted(
          conversionPrefill?.linkedEventCount ?? 0,
          conversionPrefill?.crewName ?? null,
        );
      }
      if (onSuccess) onSuccess(false);
      else onBack();
    } catch (requestError) {
      setError(
        getApiErrorMessage(requestError) ||
          "가입을 완료하지 못했습니다. 입력한 정보는 유지됩니다. 다시 시도해 주세요.",
      );
      if (getApiErrorStatus(requestError) === 403) {
        setStep(0);
        setSignupPolicy(null);
        setPolicyError("");
        setPolicyAttempt((value) => value + 1);
      }
    } finally {
      setIsLoading(false);
    }
  };

  if (linkedExistingAccount)
    return (
      <div className="flex h-full flex-1 items-center justify-center bg-[#FAF8F3] p-6">
        <div data-page-main className="w-full max-w-md rounded-3xl bg-white p-6 text-center shadow-sm">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
            <ShieldCheck className="h-6 w-6" />
          </span>
          <h1 className="mt-4 text-xl font-black text-[#162660]">
            기존 계정과 연결되었습니다
          </h1>
          <p role="status" className="mt-3 text-sm leading-6 text-zinc-600">
            동일한 휴대전화번호로 가입된 기존 계정을 찾아 통합했습니다. 이제{" "}
            <strong className="font-bold text-[#162660]">
              {formatLinkedProviders(linkedExistingAccount.linkedProviders)}
            </strong>{" "}
            모두로 같은 계정에 로그인할 수 있어요.
          </p>
          <Button
            type="button"
            onClick={() => {
              if (onLinkedExistingAccount) {
                onLinkedExistingAccount(linkedExistingAccount.userType);
              } else {
                onSuccess?.();
              }
            }}
            className="mt-6 w-full rounded-2xl border-[#162660] bg-[#162660]"
          >
            기존 계정으로 계속하기
          </Button>
        </div>
      </div>
    );

  if (
    !signupPolicy ||
    (!signupPolicy.regularEnabled && !signupPolicy.studentEnabled)
  )
    return (
      <div className="flex h-full flex-1 items-center justify-center overflow-y-auto bg-[#FAF8F3] p-6">
        <div data-page-main className="w-full max-w-md rounded-3xl bg-white p-6 text-center shadow-sm">
          <h1 className="text-xl font-bold text-[#162660]">회원가입 안내</h1>
          <p
            role={policyError ? "alert" : "status"}
            className="mt-4 text-sm leading-6 text-zinc-600"
          >
            {policyError ||
              (signupPolicy
                ? "현재 신규 회원가입을 일시 중단했습니다. 기존 회원은 계속 로그인할 수 있습니다."
                : "가입 접수 상태를 확인하는 중...")}
          </p>
          {signupPolicy && !policyError && !showPausedAccountLink && (
            <Button
              type="button"
              variant="secondary"
              onClick={() => setShowPausedAccountLink(true)}
              className="mt-5 w-full rounded-2xl"
            >
              이미 가입한 계정 연결하기
            </Button>
          )}
          {signupPolicy && !policyError && showPausedAccountLink && (
            <div className="mt-5 rounded-2xl bg-[#FAF8F3] p-4 text-left">
              <p className="text-xs font-bold text-[#162660]">
                이미 다른 소셜 계정으로 가입하셨나요?
              </p>
              <p className="mt-1 text-xs leading-5 text-zinc-600">
                기존에 인증한 휴대전화번호를 확인하면 현재 로그인 수단을 기존
                계정에 연결해 바로 이용할 수 있어요.
              </p>
              <div className="mt-3 flex gap-2">
                <input
                  id="paused-link-phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel-national"
                  aria-label="기존 계정 휴대전화번호"
                  value={phoneNumber}
                  disabled={phoneBusy}
                  className="h-11 min-w-0 flex-1 rounded-xl border border-zinc-300 bg-white px-3 text-sm"
                  placeholder="010-1234-5678"
                  onChange={(event) => {
                    phoneEdited.current = true;
                    const digits = event.target.value
                      .replace(/\D/g, "")
                      .slice(0, 11);
                    setPhoneNumber(
                      digits.length > 7
                        ? `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}`
                        : digits.length > 3
                          ? `${digits.slice(0, 3)}-${digits.slice(3)}`
                          : digits,
                    );
                    setPhoneChallengeId(null);
                    setPhoneCode("");
                    setPhoneVerified(false);
                    setPhoneNotice("");
                  }}
                />
                <Button
                  type="button"
                  onClick={sendCode}
                  disabled={phoneBusy || phoneRetryAfter > 0}
                  className="h-11 shrink-0 rounded-xl border-[#162660] bg-[#162660] px-3 text-xs"
                >
                  {phoneBusy
                    ? "확인 중"
                    : phoneRetryAfter > 0
                      ? `${phoneRetryAfter}초`
                      : phoneChallengeId
                        ? "재인증"
                        : "인증"}
                </Button>
              </div>
              {phoneChallengeId && (
                <div className="mt-2 flex gap-2">
                  <input
                    id="paused-link-phone-code"
                    value={phoneCode}
                    disabled={phoneBusy}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    onChange={(event) =>
                      setPhoneCode(
                        event.target.value.replace(/\D/g, "").slice(0, 6),
                      )
                    }
                    className="h-11 min-w-0 flex-1 rounded-xl border border-zinc-300 bg-white px-3 text-sm"
                    placeholder="6자리 인증번호"
                  />
                  <Button
                    type="button"
                    onClick={confirmCode}
                    disabled={phoneBusy || phoneCode.length !== 6}
                    className="h-11 shrink-0 rounded-xl border-[#162660] bg-[#162660] px-3 text-xs"
                  >
                    인증번호 확인
                  </Button>
                </div>
              )}
              {phoneNotice && (
                <p role="status" className="mt-2 text-xs leading-5 text-zinc-600">
                  {phoneNotice}
                </p>
              )}
              {error && (
                <p role="alert" className="mt-2 text-xs font-semibold text-red-600">
                  {error}
                </p>
              )}
            </div>
          )}
          {policyError && (
            <Button
              type="button"
              onClick={() => {
                setPolicyError("");
                setPolicyAttempt((value) => value + 1);
              }}
              className="mt-5"
            >
              다시 시도
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            onClick={onBack}
            className="mt-5 text-[#162660]"
          >
            로그인으로 돌아가기
          </Button>
        </div>
      </div>
    );
  return (
    <div
      ref={scrollRef}
      className="min-h-0 flex-1 overflow-y-auto bg-[#FAF8F3] text-zinc-900"
    >
      <div className="mx-auto w-full max-w-6xl px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-5 sm:px-8 lg:grid lg:grid-cols-[0.8fr_1.2fr] lg:gap-8 lg:py-8">
        <aside className="mb-4 lg:mb-0 lg:pt-8">
          <p className="text-sm font-black tracking-wide text-[#162660]">
            BoardBuddy
          </p>
          <p className="mt-4 text-2xl font-black leading-snug text-[#162660] sm:text-3xl">
            가입하고 함께해요.
          </p>
          <ol
            aria-label="회원가입 진행 단계"
            className="mt-6 flex gap-2 lg:flex-col lg:gap-3"
          >
            {steps.map((label, index) => (
              <li key={label} className="min-w-0 flex-1">
                <button
                  type="button"
                  aria-current={step === index ? "step" : undefined}
                  disabled={index > step || busy}
                  onClick={() => move(index)}
                  className={`flex min-h-12 w-full items-center gap-2 rounded-2xl px-3 py-3 text-left text-xs font-bold sm:text-sm lg:px-4 ${index === step ? "bg-[#162660] text-white" : index < step ? "bg-white text-[#162660]" : "text-zinc-500"}`}
                >
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${index === step ? "bg-[#FCCA59] text-[#162660]" : "bg-zinc-200 text-zinc-700"}`}
                  >
                    {index < step ? <Check className="h-4 w-4" /> : index + 1}
                  </span>
                  {label}
                </button>
              </li>
            ))}
          </ol>
          <div className="mt-6 hidden lg:block"><BuddyMascot size={144} /></div>
        </aside>
        <div data-page-main className="min-w-0 rounded-3xl bg-white p-4 shadow-sm sm:p-6">
          <button
            type="button"
            disabled={busy}
            onClick={() => (step > 0 ? move(step - 1) : onBack())}
            className="mb-3 flex min-h-10 items-center gap-1 text-sm font-bold text-[#162660]"
          >
            <ArrowLeft className="h-4 w-4" />
            {step > 0 ? "이전 단계" : "로그인으로"}
          </button>
          <p className="text-xs font-bold text-zinc-500">
            {step + 1} / 2 · {steps[step]}
          </p>
          <h1
            ref={titleRef}
            tabIndex={-1}
            className="mt-2 scroll-mt-5 text-2xl font-black leading-snug text-[#162660]"
          >
            {["내 정보와 인증", "약관에 동의해 주세요."][step]}
          </h1>

          <form noValidate onSubmit={submit} className="mt-5 space-y-4">
            {step === 0 && (
              <>
                {conversionPrefill && (
                  <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 px-4 py-3 text-xs leading-5 text-emerald-950">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-black text-[#162660]">
                          비회원 이벤트 신청 정보가 자동으로 채워졌어요
                        </p>
                        <p className="mt-1 text-zinc-700">
                          인증된 휴대전화번호와 소속 학교가 미리 입력되었습니다. 학번을 입력하고 가입을 완료하면 신청한 이벤트{" "}
                          <strong>{conversionPrefill.linkedEventCount}건</strong>이 내 계정으로 자동 이전되며, 이어서 크루 가입을 진행할 수 있어요.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          clearNonMemberConversionIntent();
                          setConversionPrefill(null);
                          setConversionVerifiedPhone(null);
                          setPhoneVerified(false);
                        }}
                        className="shrink-0 text-xs font-bold text-zinc-500 underline"
                      >
                        해제
                      </button>
                    </div>
                  </div>
                )}
                <p className="rounded-2xl bg-[#FAF8F3] px-4 py-3 text-xs leading-5 text-zinc-600">
                  이미 가입한 계정이 있나요? 아래 휴대전화번호 인증을 완료하면
                  기존 계정과 자동으로 통합되어 카카오·네이버 모두로 로그인할 수
                  있어요.
                </p>
                <KakaoSignupImport
                  scopes={missingKakaoScopes}
                  onImported={(value) => {
                    if (value.name && !nameEdited.current) {
                      setName(value.name);
                      setEditProviderName(false);
                    }
                    if (value.gender && !genderEdited.current)
                      setGender(value.gender);
                    if (value.phoneNumber && !phoneEdited.current) {
                      let digits = value.phoneNumber.replace(/\D/g, "");
                      if (digits.startsWith("82"))
                        digits = "0" + digits.slice(2);
                      if (/^0[17]0\d{8}$/.test(digits))
                        setPhoneNumber(
                          `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}`,
                        );
                    }
                    setMissingKakaoScopes(value.missingConsentScopes ?? []);
                  }}
                />
                <div className="grid grid-cols-2 gap-3">
                  {(["STUDENT", "GENERAL"] as const).map((type) => {
                    const Icon = type === "STUDENT" ? GraduationCap : UserRound;
                    const allowed =
                      type === "STUDENT"
                        ? signupPolicy.studentEnabled
                        : signupPolicy.regularEnabled;
                    return (
                      <button
                        key={type}
                        type="button"
                        aria-pressed={profileType === type}
                        disabled={!allowed}
                        onClick={() => {
                          setProfileType(type);
                          setSchoolEmailProof(null);
                          setError("");
                        }}
                        className={`min-h-16 min-w-0 rounded-2xl border-2 p-3 text-left disabled:opacity-50 sm:p-4 ${profileType === type ? "border-[#162660] bg-[#FAF8F3]" : "border-zinc-200"}`}
                      >
                        <span className="flex items-center gap-2 text-sm font-black text-[#162660]">
                          <Icon className="h-5 w-5 shrink-0" />
                          {type === "STUDENT" ? "학생" : "일반"}
                        </span>
                        <span className="mt-2 block text-xs leading-5 text-zinc-600">
                          {allowed
                            ? type === "STUDENT"
                              ? "학교 정보를 등록합니다."
                              : "학교 정보 없이 가입합니다."
                            : "신규 가입 일시 중단"}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <label className="block text-sm font-bold text-[#162660]">
                  {profileType === "STUDENT" ? "실명" : "닉네임"} *
                  <input
                    readOnly={!editProviderName}
                    autoComplete="name"
                    maxLength={50}
                    value={name}
                    onChange={(event) => {
                      nameEdited.current = true;
                      setName(event.target.value);
                    }}
                    className={inputClass}
                    placeholder={
                      profileType === "STUDENT" ? "김보드" : "보드버디"
                    }
                  />
                </label>
                {!editProviderName && (
                  <button
                    type="button"
                    onClick={() => {
                      nameEdited.current = true;
                      setEditProviderName(true);
                    }}
                    className="min-h-11 text-sm font-bold text-[#162660] underline"
                  >
                    내 이름이 아니에요 · 수정하기
                  </button>
                )}
                {profileType === "STUDENT" && (
                  <div className="grid min-w-0 gap-5 sm:grid-cols-2">
                    <SchoolPicker
                      value={school}
                      options={schools}
                      loading={schoolsLoading}
                      error={schoolsError}
                      onRetry={() => setSchoolsAttempt((value) => value + 1)}
                      onChange={(selected) => {
                        schoolEdited.current = true;
                        setSchool(selected);
                        setSchoolEmailProof(null);
                        setEmail((current) => {
                          const local = current.split("@")[0];
                          return selected?.emailDomains.length && local
                            ? `${local}@${selected.emailDomains[0]}`
                            : local;
                        });
                      }}
                    />
                    <label className="block min-w-0 text-sm font-bold text-[#162660]">
                      학번 *
                      <input
                        value={studentNumber}
                        maxLength={30}
                        onChange={(event) =>
                          setStudentNumber(event.target.value)
                        }
                        className={inputClass}
                        placeholder="학교에서 사용하는 학번"
                      />
                      <span className="mt-2 block text-xs font-normal leading-5 text-zinc-600">
                        동명이인 구분을 위해 필수입니다.
                      </span>
                    </label>
                  </div>
                )}
                <fieldset>
                  <legend className="text-sm font-bold text-[#162660]">
                    성별 *
                  </legend>
                  <div className="mt-2 flex flex-wrap gap-3">
                    {(["FEMALE", "MALE"] as const).map((value) => (
                      <label
                        key={value}
                        className="flex min-h-12 flex-1 items-center gap-3 rounded-2xl border border-zinc-200 px-4 text-sm"
                      >
                        <input
                          type="radio"
                          name="gender"
                          checked={gender === value}
                          onChange={() => {
                            genderEdited.current = true;
                            setGender(value);
                          }}
                          className="h-5 w-5 accent-[#162660]"
                        />
                        {value === "FEMALE" ? "여자" : "남자"}
                      </label>
                    ))}
                  </div>
                </fieldset>
                {profileType === "STUDENT" && SCHOOL_EMAIL_AUTH_AVAILABLE ? (
                  <div>
                    <SchoolEmailInput
                      key={school?.id ?? "none"}
                      domains={school?.emailDomains ?? []}
                      value={email}
                      onChange={(value) => {
                        setEmail(value);
                        setSchoolEmailProof(null);
                      }}
                    />
                    {school && (
                      <SignupSchoolEmailVerification
                        key={`${school.id}-${schoolOwnerRevision}`}
                        schoolId={school.id}
                        email={email}
                        supported={school.emailDomains.length > 0}
                        disabled={busy}
                        proof={schoolEmailProof}
                        onVerified={setSchoolEmailProof}
                      />
                    )}
                  </div>
                ) : (
                  profileType === "GENERAL" && (
                    <label className="block text-sm font-bold text-[#162660]">
                      이메일 (선택)
                      <input
                        type="email"
                        autoComplete="email"
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                        className={inputClass}
                        placeholder="name@example.com"
                      />
                    </label>
                  )
                )}
                <div className="border-t border-zinc-100 pt-4">
                  <label
                    htmlFor="signup-phone"
                    className="block text-sm font-bold text-[#162660]"
                  >
                    휴대전화번호 *
                  </label>
                  <p className="mt-1 text-xs leading-5 text-zinc-500">
                    한 번호당 하나의 계정만 유지됩니다. 같은 번호의 기존 계정이
                    있으면 두 로그인 수단이 하나로 연결돼요.
                    {signupPolicy.phone070Enabled
                      ? " 010 또는 070으로 시작하는 11자리 번호를 사용할 수 있어요."
                      : " 신규 가입은 010으로 시작하는 11자리 번호를 사용해 주세요."}
                  </p>
                  <div className="mt-2 flex gap-2">
                    <input
                      id="signup-phone"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel-national"
                      value={phoneNumber}
                      disabled={phoneBusy}
                      className="h-12 min-w-0 flex-1 rounded-2xl border border-zinc-300 px-3 text-base"
                      placeholder="010-1234-5678"
                      onChange={(event) => {
                        phoneEdited.current = true;
                        const digits = event.target.value
                          .replace(/\D/g, "")
                          .slice(0, 11);
                        const nextPhone =
                          digits.length > 7
                            ? `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}`
                            : digits.length > 3
                              ? `${digits.slice(0, 3)}-${digits.slice(3)}`
                              : digits;
                        setPhoneNumber(nextPhone);
                        setPhoneChallengeId(null);
                        setPhoneCode("");
                        if (
                          conversionVerifiedPhone &&
                          nextPhone === conversionVerifiedPhone
                        ) {
                          setPhoneVerified(true);
                          setPhoneVerificationSkipped(false);
                          setPhoneNotice("");
                        } else {
                          setPhoneVerified(false);
                          setPhoneVerificationSkipped(false);
                          setPhoneNotice(
                            conversionVerifiedPhone
                              ? "전화번호가 변경되었습니다. 변경된 번호로 SMS 재인증이 필요해요."
                              : "",
                          );
                        }
                      }}
                    />
                    <Button
                      type="button"
                      onClick={sendCode}
                      disabled={
                        phoneBusy || phoneRetryAfter > 0 || phoneVerified
                      }
                      aria-label={
                        phoneVerified
                          ? "전화번호 인증 완료"
                          : phoneChallengeId
                            ? "전화번호 재인증"
                            : "전화번호 인증"
                      }
                      className="h-12 shrink-0 rounded-2xl border-[#162660] bg-[#162660] px-4 text-sm"
                    >
                      {phoneVerified
                        ? "완료"
                        : phoneBusy
                          ? "확인 중"
                          : phoneRetryAfter > 0
                            ? `${phoneRetryAfter}초`
                            : phoneChallengeId
                              ? "재인증"
                              : "인증"}
                    </Button>
                  </div>
                  {phoneVerified ? (
                    <p
                      role="status"
                      className="mt-2 flex items-center gap-1 text-xs font-semibold text-emerald-700"
                    >
                      <ShieldCheck className="h-4 w-4" />
                      {phoneVerificationSkipped
                        ? "개발환경 인증 생략 상태"
                        : conversionVerifiedPhone &&
                            phoneNumber === conversionVerifiedPhone
                          ? "비회원 신청 SMS 인증 연동됨 (번호 변경 시 재인증 필요)"
                          : "본인 확인 완료"}
                    </p>
                  ) : (
                    phoneChallengeId && (
                      <div className="mt-3">
                        <label
                          htmlFor="signup-phone-code"
                          className="text-xs font-semibold text-[#162660]"
                        >
                          인증번호
                        </label>
                        <div className="mt-1 flex gap-2">
                          <input
                            id="signup-phone-code"
                            value={phoneCode}
                            disabled={phoneBusy}
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            maxLength={6}
                            onChange={(event) =>
                              setPhoneCode(
                                event.target.value
                                  .replace(/\D/g, "")
                                  .slice(0, 6),
                              )
                            }
                            className="h-11 min-w-0 flex-1 rounded-xl border border-zinc-300 px-3 text-base"
                            placeholder="6자리 인증번호"
                          />
                          <Button
                            type="button"
                            onClick={confirmCode}
                            disabled={phoneBusy || phoneCode.length !== 6}
                            className="h-11 shrink-0 rounded-xl border-[#162660] bg-[#162660] px-4 text-sm"
                          >
                            인증번호 확인
                          </Button>
                        </div>
                      </div>
                    )
                  )}
                  {phoneNotice && (
                    <p
                      role="status"
                      className="text-sm leading-6 text-zinc-600"
                    >
                      {phoneNotice}
                    </p>
                  )}
                  {import.meta.env.DEV && !phoneVerified && (
                    <button
                      type="button"
                      onClick={() => {
                        if (/^0[17]0-\d{4}-\d{4}$/.test(phoneNumber)) {
                          setPhoneVerified(true);
                          setPhoneVerificationSkipped(true);
                        } else
                          setError(
                            "개발 테스트용 전화번호 형식을 확인해 주세요.",
                          );
                      }}
                      className="min-h-11 text-xs text-zinc-500 underline"
                    >
                      개발환경에서만 인증 생략
                    </button>
                  )}
                </div>
              </>
            )}
            {step === 1 && (
              <>
                <label className="flex min-h-14 items-center gap-3 rounded-2xl bg-[#FAF8F3] p-4 text-sm font-bold text-[#162660]">
                  <input
                    ref={allTermsRef}
                    type="checkbox"
                    aria-checked={
                      someRequiredTermsChecked && !allRequiredTermsChecked
                        ? "mixed"
                        : allRequiredTermsChecked
                    }
                    checked={allRequiredTermsChecked}
                    onChange={(event) =>
                      setTerms({
                        service: event.target.checked,
                        privacy: event.target.checked,
                        thirdParty: event.target.checked,
                        over14: event.target.checked,
                      })
                    }
                    className="h-5 w-5 shrink-0 accent-[#162660]"
                  />
                  필수 약관 모두 동의
                </label>
                {(["service", "privacy", "thirdParty"] as const).map((key) => (
                  <div
                    key={key}
                    className="rounded-2xl border border-zinc-200 p-4"
                  >
                    <label className="flex min-h-11 items-start gap-3 text-sm font-semibold leading-6">
                      <input
                        type="checkbox"
                        checked={terms[key]}
                        onChange={(event) =>
                          setTerms((current) => ({
                            ...current,
                            [key]: event.target.checked,
                          }))
                        }
                        className="mt-0.5 h-5 w-5 shrink-0 accent-[#162660]"
                      />
                      <span>
                        {SIGNUP_TERMS[key].title}{" "}
                        <span className="font-normal text-zinc-600">
                          (필수)
                        </span>
                      </span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setActiveModal(key)}
                      aria-label={`${SIGNUP_TERMS[key].title} 자세히 보기`}
                      className="ml-8 min-h-11 text-sm text-[#162660] underline"
                    >
                      자세히 보기
                    </button>
                  </div>
                ))}
                <div className="rounded-2xl border border-zinc-200 p-4">
                  <label className="flex min-h-11 items-start gap-3 text-sm font-semibold leading-6">
                    <input
                      type="checkbox"
                      checked={terms.over14}
                      onChange={(event) =>
                        setTerms((current) => ({
                          ...current,
                          over14: event.target.checked,
                        }))
                      }
                      className="mt-0.5 h-5 w-5 shrink-0 accent-[#162660]"
                    />
                    <span>
                      만 14세 이상입니다{" "}
                      <span className="font-normal text-zinc-600">
                        (필수)
                      </span>
                    </span>
                  </label>
                  <p className="ml-8 text-xs leading-5 text-zinc-600">
                    만 14세 미만은 회원으로 가입할 수 없습니다.
                  </p>
                </div>
                <fieldset className="border-t border-zinc-200 pt-5">
                  <legend className="text-sm font-bold text-[#162660]">
                    전화번호 제공 방식 (선택)
                  </legend>
                  <p className="mt-2 text-xs leading-6 text-zinc-600">
                    시즌방 이용 안내와 비상 연락을 위해 가입한 크루의 운영진에게 휴대전화번호를 제공할지 정해요. 항상 동의하면 철회하거나 크루를 나갈 때까지 볼 수 있어요. 동의하지 않아도 가입하고 예약할 수 있으며, 내 정보 &gt; 계정 관리에서 언제든지 바꿀 수 있어요.
                  </p>
                  {(["each_time", "always"] as const).map((value) => (
                    <label
                      key={value}
                      className="mt-2 flex min-h-12 items-center gap-3 text-sm"
                    >
                      <input
                        type="radio"
                        name="phoneConsentPref"
                        checked={phoneConsentPreference === value}
                        onChange={() => setPhoneConsentPreference(value)}
                        className="h-5 w-5 accent-[#162660]"
                      />
                      {value === "each_time"
                        ? "제공할 때마다 확인"
                        : "항상 동의"}
                    </label>
                  ))}
                </fieldset>
              </>
            )}
            {error && (
              <p
                role="alert"
                className="rounded-2xl bg-red-50 p-4 text-sm leading-6 text-red-800"
              >
                {error}
              </p>
            )}
            <Button
              type="submit"
              disabled={
                busy ||
                !signupAllowed ||
                (step === 1 && !allRequiredTermsChecked)
              }
              className="min-h-14 w-full rounded-2xl border-[#162660] bg-[#162660] font-bold hover:bg-[#243878]"
            >
              {isLoading
                ? "가입 중..."
                : step === 1
                  ? "전체 동의 후 가입 완료"
                  : "동의 단계로"}
            </Button>
          </form>
        </div>
      </div>
      <TermsModal
        isOpen={activeModal !== null}
        onClose={() => setActiveModal(null)}
        title={activeModal ? SIGNUP_TERMS[activeModal].title : ""}
        content={activeModal ? SIGNUP_TERMS[activeModal].content : ""}
        onAgree={() => {
          if (activeModal)
            setTerms((current) => ({ ...current, [activeModal]: true }));
          setActiveModal(null);
        }}
      />
    </div>
  );
}

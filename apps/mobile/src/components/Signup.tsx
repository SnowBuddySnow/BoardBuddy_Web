import { router } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';
import { getSignupPrefill } from '@boardbuddy/shared/lib/signupPrefill';
import { getAccessToken, getAuthSessionLineage, getRefreshToken, getSignupToken, saveAuthTokens, saveTempAccessToken } from '@boardbuddy/shared/lib/session';
import { signOutSession } from '@boardbuddy/shared/services/authSession';
import { completeSignup, confirmType, consentKinds, schools, verifiedSession, type Profile, type School } from '@boardbuddy/shared/services/memberAccount';
import { confirmPhoneVerification, requestPhoneVerification } from '@boardbuddy/shared/services/phoneVerification';
import { getSignupPolicy } from '@boardbuddy/shared/services/signupPolicy';
import { SIGNUP_TERMS } from '../../../web/src/content/signupTerms';
import { SchoolEmail } from './SchoolEmail';
import { Field, Option, Page, useAction } from '../lib/memberUi';
import { Body, Card, ErrorNotice, Muted, PrimaryButton, SecondaryButton, TextButton } from '../lib/ui';
import { useFocusedLoad } from '../lib/useFocusedLoad';

// Only a direct sign-in response starts this flow. No deep link can seed a profile or credentials.
export function beginProfileSelection() {
    const refresh = getRefreshToken();
    const access = getAccessToken();
    if (!refresh || !access) throw new Error('Missing profile session');
    saveTempAccessToken(access);
    return refresh;
}

const documents = [SIGNUP_TERMS.service, SIGNUP_TERMS.privacy, SIGNUP_TERMS.thirdParty,
    { title: '만 14세 이상입니다.', content: '' }];

export function Signup({ pendingRefresh, cancel }: { pendingRefresh: string | null; cancel: () => void }) {
    const [refresh, setRefresh] = useState(pendingRefresh);
    const [phone, setPhone] = useState(() => getSignupPrefill().phoneNumber ?? '');
    const [challenge, setChallenge] = useState('');
    const [code, setCode] = useState('');
    const [verified, setVerified] = useState(false);
    const [name, setName] = useState(() => getSignupPrefill().name ?? '');
    const [gender, setGender] = useState(() => getSignupPrefill().gender);
    const [student, setStudent] = useState(false);
    const [query, setQuery] = useState('');
    const [school, setSchool] = useState<School>();
    const [number, setNumber] = useState('');
    const [email, setEmail] = useState('');
    const [proof, setProof] = useState<{ key: string; id: string }>();
    const [accepted, setAccepted] = useState<boolean[]>(documents.map(() => false));
    const [open, setOpen] = useState<number>();
    const policy = useFocusedLoad(getSignupPolicy, '가입 가능 여부를 확인하지 못했어요.');
    const list = useFocusedLoad(schools, '학교를 불러오지 못했어요.');
    const action = useAction();
    const key = school?.id + ':' + email.trim().toLowerCase();
    const identity = phone.replace(/\D/g, '').replace(/^82/, '0').replace(/^(\d{3})(\d{4})(\d{4})$/, '$1-$2-$3');
    // The server permits linking an existing 070 member even while new 070 signup is paused.
    const phoneOk = /^0[17]0-\d{4}-\d{4}$/.test(identity);
    const allowed = !!refresh || (!policy.error && (student ? policy.data?.studentEnabled : policy.data?.regularEnabled));
    const needsSchoolProof = !refresh && student && !!school?.emailDomains.length && !!email.trim();
    const canFinish = allowed && (!student || (school && number.trim() && name.trim()))
        && (!needsSchoolProof || proof?.key === key)
        && (refresh || (gender && name.trim() && verified && accepted.every(Boolean)));

    function leave() {
        if (action.busy) return;
        void action.run(async () => {
            try { await signOutSession(refresh ?? undefined); } finally { cancel(); }
        });
    }
    async function verify() {
        const owner = getAuthSessionLineage();
        const result = await confirmPhoneVerification(challenge, code);
        const outcome = verifiedSession(result, owner);
        if (outcome === 'signed-in') {
            Alert.alert('기존 계정과 연결했어요.');
            router.replace('/home');
        } else if (outcome === 'profile-type-needed') setRefresh(beginProfileSelection());
        else setVerified(true);
    }
    async function submit() {
        if (!canFinish) return;
        const profile: Profile = student ? { userType: 'KUSBF', displayName: name.trim(), schoolId: school?.id,
            studentNumber: number.trim(), email: email.trim() || undefined } : { userType: 'REGULAR', displayName: name.trim() };
        if (refresh) {
            const owner = getAuthSessionLineage();
            await confirmType(profile);
            const access = getSignupToken();
            if (!access || owner !== getAuthSessionLineage()) return;
            saveAuthTokens(access, refresh);
        } else if (gender) {
            await completeSignup({ ...profile, gender, phoneNumber: identity,
                schoolEmailChallengeId: student && proof?.key === key ? proof.id : undefined });
        } else return;
        router.replace('/home');
    }

    return <Page title={refresh ? '회원 유형 선택' : '회원 가입'} back={leave}>
        {!refresh && !verified ? <>
            <Field label="휴대전화 번호" keyboardType="phone-pad" value={phone} editable={!action.busy}
                onChangeText={value => { setPhone(value); setCode(''); setChallenge(''); }} />
            <Muted>본인 번호를 사용해 주세요. 이미 가입한 번호를 인증하면 기존 계정에 연결돼요.</Muted>
            {identity.startsWith('070') && policy.data?.phone070Enabled === false ?
                <Muted>지금은 070 번호로 기존 계정에만 연결할 수 있어요.</Muted> : null}
            <SecondaryButton label={challenge ? '인증번호 다시 받기' : '문자 인증번호 받기'}
                disabled={action.busy || !phoneOk} onPress={() => void action.run(async () => {
                    setCode('');
                    setChallenge((await requestPhoneVerification(identity)).challengeId);
                })} />
            {challenge ? <>
                <Field label="문자 인증번호" keyboardType="number-pad" maxLength={6} value={code} onChangeText={setCode} />
                <PrimaryButton label="본인 인증" disabled={action.busy || !/^\d{6}$/.test(code)}
                    onPress={() => void action.run(verify)} />
            </> : null}
        </> : <>
            <Option label="일반 회원" checked={!student} toggle={() => setStudent(false)} />
            <Option label="학생 회원" checked={student} toggle={() => setStudent(true)} />
            {policy.error && !refresh ? <ErrorNotice message={policy.error} onRetry={policy.refresh} /> : null}
            {!allowed && policy.data ? <Muted>현재 이 유형의 신규 가입은 중단되어 있어요.</Muted> : null}
            {!refresh || student ? <Field label={student ? '실명' : '이름 또는 닉네임'} value={name} maxLength={50} onChangeText={setName} /> : null}
            {student ? <>
                <Field label="학교 검색" value={query} onChangeText={value => { setQuery(value); setSchool(undefined); setProof(undefined); }} />
                {list.error ? <ErrorNotice message={list.error} onRetry={list.refresh} /> : null}
                {school ? <Muted>{school.name} 선택됨</Muted> : list.data?.filter(s => s.name.includes(query.trim()) ||
                    s.aliases.some(a => a.includes(query.trim()))).slice(0, 6).map(s =>
                    <SecondaryButton key={s.id} label={s.name} onPress={() => { setSchool(s); setQuery(s.name); }} />)}
                <Field label="학번" value={number} maxLength={30} onChangeText={setNumber} />
                <Field label="학교 이메일 (선택)" keyboardType="email-address" value={email}
                    onChangeText={value => { setEmail(value); setProof(undefined); }} maxLength={150} />
                {needsSchoolProof ? proof?.key === key ? <Muted>이메일 인증 완료</Muted> :
                    <SchoolEmail key={key} email={email} schoolId={school?.id} verified={id => setProof({ key, id })} /> : null}
            </> : null}
            {!refresh ? <>
                <Body>성별</Body>
                <Option label="여성" checked={gender === 'FEMALE'} toggle={() => setGender('FEMALE')} />
                <Option label="남성" checked={gender === 'MALE'} toggle={() => setGender('MALE')} />
                {documents.map((doc, i) => <Card key={consentKinds[i]}>
                    {doc.content ? <TextButton label={open === i ? '내용 닫기' : doc.title + ' 보기'}
                        onPress={() => setOpen(open === i ? undefined : i)} /> : null}
                    {open === i ? <Body>{doc.content}</Body> : null}
                    <Option label={'(필수) ' + doc.title} checked={accepted[i]}
                        toggle={() => setAccepted(accepted.map((v, j) => i === j ? !v : v))} />
                </Card>)}
            </> : null}
            <PrimaryButton label={refresh ? '회원 유형 저장' : '가입 완료'} disabled={!canFinish || action.busy}
                onPress={() => void action.run(submit)} />
        </>}
        {action.notice}
    </Page>;
}

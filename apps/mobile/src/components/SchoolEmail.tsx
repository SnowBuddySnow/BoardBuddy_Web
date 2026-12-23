import { useState } from 'react';
import { confirmSchoolEmailCode, confirmSignupSchoolEmail, requestSchoolEmailVerification, requestSignupSchoolEmail } from '@boardbuddy/shared/services/schoolEmailVerification';
import { Field, useAction } from '../lib/memberUi';
import { Muted, SecondaryButton } from '../lib/ui';

export function SchoolEmail({ schoolId, email, verified }: {
    schoolId?: number; email: string; verified: (challenge: string) => void;
}) {
    const action = useAction();
    const [challenge, setChallenge] = useState('');
    const [code, setCode] = useState('');
    return <>
        <SecondaryButton label={challenge ? '인증 메일 다시 받기' : '학교 이메일 인증'}
            disabled={action.busy || !email.trim()} onPress={() => void action.run(async () => {
                const response = schoolId ? await requestSignupSchoolEmail(schoolId, email.trim())
                    : await requestSchoolEmailVerification(email.trim());
                setCode('');
                setChallenge(response.challengeId);
            })} />
        {challenge ? <>
            <Muted>학교 메일로 받은 인증번호를 입력해 주세요.</Muted>
            <Field label="이메일 인증번호" keyboardType="number-pad" maxLength={6} value={code} onChangeText={setCode} />
            <SecondaryButton label="인증번호 확인" disabled={action.busy || !/^\d{6}$/.test(code)}
                onPress={() => void action.run(async () => {
                    if (schoolId) {
                        const proof = await confirmSignupSchoolEmail(challenge, code);
                        if (!proof.verified || proof.challengeId !== challenge) throw new Error('Unverified');
                    } else await confirmSchoolEmailCode(challenge, code);
                    verified(challenge);
                })} />
        </> : null}
        {action.notice}
    </>;
}

import { CameraView, useCameraPermissions } from 'expo-camera';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Alert, Linking } from 'react-native';
import { getAccessToken } from '@boardbuddy/shared/lib/session';
import { acceptCrewInvitation, previewCrewInvitation, type InvitationPreview } from '@boardbuddy/shared/services/onboarding';
import { invitation } from '../lib/invitations';
import { webUrl } from '../lib/platform';
import { Field, Page, useAction } from '../lib/memberUi';
import { Body, Card, Muted, PrimaryButton, SecondaryButton } from '../lib/ui';

export default function Scan() {
    const [permission, request] = useCameraPermissions();
    const [scanning, setScanning] = useState(false);
    const [text, setText] = useState('');
    const [crew, setCrew] = useState<{ token: string; preview: InvitationPreview }>();
    const scanningRef = useRef(false);
    const action = useAction();
    useFocusEffect(useCallback(() => () => { scanningRef.current = false; setScanning(false); }, []));

    function inspect(value: string) {
        scanningRef.current = false;
        setScanning(false);
        setText('');
        const link = invitation(value, webUrl);
        if (!link) return Alert.alert('현재 환경에서 사용할 수 있는 보드버디 초대가 아니에요.');
        if (link.kind === 'guest') {
            Alert.alert('게스트 초대', '웹에서 본인 인증 후 예약을 진행할 수 있어요.', [
                { text: '취소', style: 'cancel' }, { text: '웹에서 열기', onPress: () => void action.run(() => Linking.openURL(link.href)) },
            ]);
        } else {
            void action.run(async () => setCrew({ token: link.token, preview: await previewCrewInvitation(link.token) }));
        }
    }
    return <Page title="초대 확인">
        {action.notice}
        {crew ? <Card>
            <Body>{crew.preview.crewName}</Body>
            <Muted>{crew.preview.approvalRequired ? '가입 신청 후 운영진 승인이 필요해요.' : '수락하면 바로 가입돼요.'}</Muted>
            {getAccessToken() ? <PrimaryButton label="초대 수락" disabled={action.busy} onPress={() => void action.run(async () => {
                const receipt = await acceptCrewInvitation(crew.token);
                Alert.alert(receipt.status === 'JOINED' ? '가입이 완료됐어요.' : '가입 신청을 보냈어요.');
                router.replace('/crew');
            })} /> : <Muted>로그인한 후 초대를 다시 열어 주세요.</Muted>}
            <SecondaryButton label="닫기" disabled={action.busy} onPress={() => setCrew(undefined)} />
        </Card> : <>
            {scanning && permission?.granted ? <>
                <CameraView style={{ aspectRatio: 1 }} barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                    onBarcodeScanned={result => { if (scanningRef.current) inspect(result.data); }} />
                <SecondaryButton label="스캔 중지" onPress={() => { scanningRef.current = false; setScanning(false); }} />
            </> : <PrimaryButton label="QR 코드 스캔" disabled={action.busy} onPress={() => void action.run(async () => {
                if (!permission?.granted && !(await request()).granted) {
                    Alert.alert('카메라 권한이 없어요.', '아래에 초대 링크를 붙여넣거나 설정에서 권한을 허용해 주세요.');
                    return;
                }
                scanningRef.current = true;
                setScanning(true);
            })} />}
            <Field label="크루 또는 게스트 초대 링크" value={text} onChangeText={setText} maxLength={512} />
            <SecondaryButton label="초대 확인" disabled={!text.trim() || action.busy} onPress={() => inspect(text)} />
        </>}
    </Page>;
}

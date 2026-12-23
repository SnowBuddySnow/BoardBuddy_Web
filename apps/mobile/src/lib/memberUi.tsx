import { router } from 'expo-router';
import { useRef, useState, type ReactNode } from 'react';
import { Pressable, Text, TextInput, type TextInputProps } from 'react-native';
import { getApiErrorMessage } from '@boardbuddy/shared/lib/apiError';
import { isAdmissionCancelled } from '@boardbuddy/shared/lib/applicationAdmission';
import { colors } from './theme';
import { Body, ErrorNotice, TabScreen, TextButton } from './ui';

export function Page({ title, children, back }: { title: string; children: ReactNode; back?: () => void }) {
    return <TabScreen title={title} header={<TextButton label="돌아가기" onPress={back ?? (() => {
        if (router.canGoBack()) router.back();
        else router.replace('/');
    })} />}>{children}</TabScreen>;
}

export function Field({ label, ...props }: TextInputProps & { label: string }) {
    return <>
        <Body>{label}</Body>
        <TextInput accessibilityLabel={label} autoCapitalize="none" autoCorrect={false}
            placeholderTextColor={colors.muted} maxLength={200}
            style={{ borderWidth: 1, borderColor: colors.border, backgroundColor: colors.white,
                borderRadius: 12, padding: 13, minHeight: 48, color: colors.text, fontSize: 16 }} {...props} />
    </>;
}

export function Option({ label, checked, toggle }: { label: string; checked: boolean; toggle: () => void }) {
    return <Pressable accessibilityRole="checkbox" accessibilityState={{ checked }} onPress={toggle}
        style={{ minHeight: 48, justifyContent: 'center', padding: 12, borderRadius: 12,
            backgroundColor: checked ? colors.lightBlue : colors.slateSurface }}>
        <Text style={{ fontSize: 16, color: colors.navy }}>{checked ? '✓  ' : '○  '}{label}</Text>
    </Pressable>;
}

export function useAction() {
    const lock = useRef(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    async function run(work: () => Promise<void>) {
        if (lock.current) return;
        lock.current = true;
        setBusy(true);
        setError('');
        try { await work(); }
        catch (e) {
            if (!isAdmissionCancelled(e)) setError(getApiErrorMessage(e) ?? '처리하지 못했어요. 다시 시도해 주세요.');
        } finally { setBusy(false); lock.current = false; }
    }
    return { busy, run, notice: error ? <ErrorNotice message={error} /> : null };
}

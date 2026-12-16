import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors } from './theme';

export function Screen({ children }: { children: ReactNode }) {
    return (
        <SafeAreaView style={styles.screen}>
            <View style={styles.body}>{children}</View>
        </SafeAreaView>
    );
}

export function Title({ children }: { children: ReactNode }) {
    return <Text accessibilityRole="header" style={styles.title}>{children}</Text>;
}

export function Body({ children }: { children: ReactNode }) {
    return <Text style={styles.text}>{children}</Text>;
}

export function PrimaryButton({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
    return (
        <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: Boolean(disabled) }}
            disabled={disabled}
            onPress={onPress}
            style={({ pressed }) => [styles.button, pressed && styles.buttonPressed, disabled && styles.buttonDisabled]}
        >
            <Text style={styles.buttonLabel}>{label}</Text>
        </Pressable>
    );
}

const styles = StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.paper },
    body: { flex: 1, padding: 24, gap: 16, justifyContent: 'center' },
    title: { fontSize: 24, fontWeight: '700', color: colors.navy },
    text: { fontSize: 16, lineHeight: 24, color: colors.text },
    button: { minHeight: 52, borderRadius: 12, backgroundColor: colors.navy, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
    buttonPressed: { backgroundColor: colors.navyPressed },
    buttonDisabled: { opacity: 0.5 },
    buttonLabel: { color: colors.white, fontSize: 16, fontWeight: '600' },
});

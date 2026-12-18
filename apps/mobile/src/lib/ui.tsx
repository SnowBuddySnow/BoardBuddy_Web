import type { ReactNode } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors } from './theme';

export function Screen({ children }: { children: ReactNode }) {
    return (
        <SafeAreaView style={styles.screen}>
            <View style={styles.body}>{children}</View>
        </SafeAreaView>
    );
}

/**
 * A tab screen: scrolls, pulls to refresh, and leaves the bottom edge to the tab bar.
 */
export function TabScreen({ title, children, refreshing, onRefresh, header }: {
    title: string;
    children: ReactNode;
    refreshing?: boolean;
    onRefresh?: () => void;
    header?: ReactNode;
}) {
    return (
        <SafeAreaView edges={['top', 'left', 'right']} style={styles.screen}>
            <ScrollView
                contentContainerStyle={styles.tabBody}
                contentInsetAdjustmentBehavior="automatic"
                refreshControl={onRefresh ? <RefreshControl refreshing={Boolean(refreshing)} onRefresh={onRefresh} tintColor={colors.navy} /> : undefined}
            >
                <View style={styles.tabHeader}>
                    <Text accessibilityRole="header" style={styles.title}>{title}</Text>
                    {header}
                </View>
                {children}
            </ScrollView>
        </SafeAreaView>
    );
}

export function Title({ children }: { children: ReactNode }) {
    return <Text accessibilityRole="header" style={styles.title}>{children}</Text>;
}

export function Body({ children }: { children: ReactNode }) {
    return <Text style={styles.text}>{children}</Text>;
}

export function Muted({ children }: { children: ReactNode }) {
    return <Text style={styles.muted}>{children}</Text>;
}

export function SectionTitle({ children }: { children: ReactNode }) {
    return <Text accessibilityRole="header" style={styles.sectionTitle}>{children}</Text>;
}

export function ErrorNotice({ message, onRetry }: { message: string; onRetry?: () => void }) {
    return (
        <View accessibilityRole="alert" style={styles.error}>
            <Text style={styles.errorText}>{message}</Text>
            {onRetry ? <TextButton label="다시 불러오기" onPress={onRetry} /> : null}
        </View>
    );
}

export function Card({ children, onPress, highlighted, accessibilityLabel }: {
    children: ReactNode;
    onPress?: () => void;
    highlighted?: boolean;
    accessibilityLabel?: string;
}) {
    const style = [styles.card, highlighted && styles.cardHighlighted];
    if (!onPress) return <View style={style} accessibilityLabel={accessibilityLabel}>{children}</View>;
    return (
        <Pressable
            accessibilityRole="button"
            accessibilityLabel={accessibilityLabel}
            onPress={onPress}
            style={({ pressed }) => [...style, pressed && styles.cardPressed]}
        >
            {children}
        </Pressable>
    );
}

export function Badge({ label, tone = 'navy' }: { label: string; tone?: 'navy' | 'slate' | 'amber' }) {
    return (
        <View style={[styles.badge, tone === 'slate' && styles.badgeSlate, tone === 'amber' && styles.badgeAmber]}>
            <Text style={[styles.badgeLabel, tone !== 'navy' && styles.badgeLabelDark]}>{label}</Text>
        </View>
    );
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

export function SecondaryButton({ label, onPress, disabled, destructive }: { label: string; onPress: () => void; disabled?: boolean; destructive?: boolean }) {
    return (
        <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: Boolean(disabled) }}
            disabled={disabled}
            onPress={onPress}
            style={({ pressed }) => [styles.secondary, pressed && styles.secondaryPressed, disabled && styles.buttonDisabled]}
        >
            <Text style={[styles.secondaryLabel, destructive && styles.destructiveLabel]}>{label}</Text>
        </Pressable>
    );
}

export function TextButton({ label, onPress }: { label: string; onPress: () => void }) {
    return (
        <Pressable accessibilityRole="button" onPress={onPress} hitSlop={8} style={styles.textButton}>
            <Text style={styles.textButtonLabel}>{label}</Text>
        </Pressable>
    );
}

/** A label and value on one line, for profile details. */
export function Row({ label, value }: { label: string; value: string }) {
    return (
        <View style={styles.row}>
            <Text style={styles.rowLabel}>{label}</Text>
            <Text style={styles.rowValue} numberOfLines={1}>{value}</Text>
        </View>
    );
}

const styles = StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.paper },
    body: { flex: 1, padding: 24, gap: 16, justifyContent: 'center' },
    tabBody: { padding: 20, gap: 12, paddingBottom: 32 },
    tabHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
    title: { fontSize: 24, fontWeight: '700', color: colors.navy },
    sectionTitle: { fontSize: 13, fontWeight: '700', color: colors.muted, marginTop: 12 },
    text: { fontSize: 16, lineHeight: 24, color: colors.text },
    muted: { fontSize: 14, lineHeight: 20, color: colors.muted },
    error: { borderRadius: 14, borderWidth: 1, borderColor: colors.dangerBorder, backgroundColor: colors.dangerSurface, padding: 14, gap: 6 },
    errorText: { fontSize: 14, fontWeight: '600', color: colors.danger },
    card: { borderRadius: 16, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.white, padding: 16, gap: 6 },
    cardHighlighted: { borderColor: colors.navy, borderWidth: 2 },
    cardPressed: { opacity: 0.85 },
    badge: { alignSelf: 'flex-start', borderRadius: 999, backgroundColor: colors.navy, paddingHorizontal: 10, paddingVertical: 3 },
    badgeSlate: { backgroundColor: colors.slateSurface },
    badgeAmber: { backgroundColor: colors.amberSurface },
    badgeLabel: { fontSize: 12, fontWeight: '700', color: colors.white },
    badgeLabelDark: { color: colors.text },
    button: { minHeight: 52, borderRadius: 12, backgroundColor: colors.navy, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
    buttonPressed: { backgroundColor: colors.navyPressed },
    buttonDisabled: { opacity: 0.5 },
    buttonLabel: { color: colors.white, fontSize: 16, fontWeight: '600' },
    secondary: { minHeight: 48, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
    secondaryPressed: { backgroundColor: colors.paper },
    secondaryLabel: { color: colors.navy, fontSize: 15, fontWeight: '600' },
    destructiveLabel: { color: colors.danger },
    textButton: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' },
    textButtonLabel: { color: colors.navy, fontSize: 14, fontWeight: '700' },
    row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 4 },
    rowLabel: { fontSize: 14, color: colors.muted },
    rowValue: { flexShrink: 1, fontSize: 14, fontWeight: '600', color: colors.text },
});

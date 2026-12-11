import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { C, GOLD_GRADIENT, R, S } from '@/theme';

export function tap(strong = false) {
  if (Platform.OS === 'web') return;
  Haptics.impactAsync(strong ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

export function Avatar({ name, hue, size = 48, live }: { name: string; hue: number; size?: number; live?: boolean }) {
  return (
    <View style={[live && { borderWidth: 2, borderColor: C.live, borderRadius: size, padding: 2 }]}>
      <LinearGradient
        colors={[`hsl(${hue}, 70%, 55%)`, `hsl(${(hue + 50) % 360}, 65%, 30%)`]}
        style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: '#fff', fontWeight: '800', fontSize: size * 0.38 }}>{name.slice(0, 2).toUpperCase()}</Text>
      </LinearGradient>
    </View>
  );
}

export function Chip({ label, active, onPress, icon }: { label: string; active?: boolean; onPress?: () => void; icon?: keyof typeof Ionicons.glyphMap }) {
  return (
    <Pressable
      onPress={() => {
        tap();
        onPress?.();
      }}
      style={[st.chip, active && { backgroundColor: C.gold, borderColor: C.gold }]}>
      {icon && <Ionicons name={icon} size={13} color={active ? '#1a1400' : C.muted} />}
      <Text style={[st.chipText, active && { color: '#1a1400' }]}>{label}</Text>
    </Pressable>
  );
}

export function GoldButton({ label, onPress, disabled, icon, style }: { label: string; onPress: () => void; disabled?: boolean; icon?: keyof typeof Ionicons.glyphMap; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable
      disabled={disabled}
      onPress={() => {
        tap(true);
        onPress();
      }}
      style={({ pressed }) => [{ opacity: disabled ? 0.35 : pressed ? 0.85 : 1 }, style]}>
      <LinearGradient colors={GOLD_GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={st.gold}>
        {icon && <Ionicons name={icon} size={18} color="#1a1400" />}
        <Text style={st.goldText}>{label}</Text>
      </LinearGradient>
    </Pressable>
  );
}

export function GhostButton({ label, onPress, icon, style }: { label: string; onPress: () => void; icon?: keyof typeof Ionicons.glyphMap; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => [st.ghost, { opacity: pressed ? 0.7 : 1 }, style]}>
      {icon && <Ionicons name={icon} size={17} color={C.text} />}
      <Text style={st.ghostText}>{label}</Text>
    </Pressable>
  );
}

export function Section({ title, hint, right, children }: { title: string; hint?: string; right?: ReactNode; children: ReactNode }) {
  return (
    <View style={{ marginTop: S.xl }}>
      <View style={st.sectionHead}>
        <View style={{ flex: 1 }}>
          <Text style={st.sectionTitle}>{title}</Text>
          {hint && <Text style={st.sectionHint}>{hint}</Text>}
        </View>
        {right}
      </View>
      {children}
    </View>
  );
}

export function Pill({ children, color = C.gold }: { children: ReactNode; color?: string }) {
  return (
    <View style={[st.pill, { borderColor: color + '55', backgroundColor: color + '1A' }]}>
      <Text style={{ color, fontSize: 11, fontWeight: '700', letterSpacing: 0.3 }}>{children}</Text>
    </View>
  );
}

export function SparkBalance({ value }: { value: number }) {
  return (
    <View style={st.spark}>
      <Ionicons name="flash" size={13} color={C.gold} />
      <Text style={{ color: C.gold, fontWeight: '800', fontSize: 13 }}>{value}</Text>
    </View>
  );
}

export const st = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  pad: { paddingHorizontal: S.lg },
  card: { backgroundColor: C.card, borderRadius: R.lg, borderWidth: 1, borderColor: C.border, padding: S.lg },
  h1: { color: C.text, fontSize: 30, fontWeight: '800', letterSpacing: -0.6 },
  body: { color: C.muted, fontSize: 14, lineHeight: 20 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 13, paddingVertical: 8, borderRadius: R.pill, borderWidth: 1, borderColor: C.border, backgroundColor: C.card },
  chipText: { color: C.text, fontSize: 13, fontWeight: '600' },
  gold: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', paddingVertical: 15, paddingHorizontal: 20, borderRadius: R.md },
  goldText: { color: '#1a1400', fontWeight: '800', fontSize: 16 },
  ghost: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', paddingVertical: 14, paddingHorizontal: 18, borderRadius: R.md, borderWidth: 1, borderColor: C.border, backgroundColor: C.card },
  ghostText: { color: C.text, fontWeight: '700', fontSize: 15 },
  sectionHead: { flexDirection: 'row', alignItems: 'flex-end', paddingHorizontal: S.lg, marginBottom: S.md },
  sectionTitle: { color: C.text, fontSize: 20, fontWeight: '800', letterSpacing: -0.3 },
  sectionHint: { color: C.muted, fontSize: 12.5, marginTop: 2 },
  pill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: R.pill, borderWidth: 1, alignSelf: 'flex-start' },
  spark: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: R.pill, backgroundColor: C.gold + '1A', borderWidth: 1, borderColor: C.gold + '44' },
});

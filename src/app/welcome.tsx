import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { GhostButton, GoldButton, Pill, st, tap } from '@/components/ui';
import { useStore } from '@/state/store';
import { C, GOLD_GRADIENT, R, S } from '@/theme';

const input = { backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: R.md, color: C.text, fontSize: 18, fontWeight: '700' as const, paddingHorizontal: 16, paddingVertical: 15 };

export default function Welcome() {
  const { onboard, founderNo, handle: savedHandle, onboarded } = useStore();
  const [step, setStep] = useState(0);
  const [code, setCode] = useState('');
  const [role, setRole] = useState<'fan' | 'creator'>('creator');
  const [handle, setHandle] = useState('');
  const clean = handle.replace(/[^a-zA-Z0-9_]/g, '');
  const invited = code.trim().length >= 6;

  return (
    <SafeAreaView style={st.screen}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, padding: S.xl, justifyContent: 'space-between' }}>
        <Text style={{ color: C.gold, fontWeight: '900', letterSpacing: 6, fontSize: 16 }}>ONYX</Text>

        {step === 0 && (
          <View style={{ gap: S.lg }}>
            <Pill>GRÜNDUNGSPHASE · LIMITIERT</Pill>
            <Text style={[st.h1, { fontSize: 38, lineHeight: 42 }]}>Das Book, in dem{'\n'}jeder Creator{'\n'}stehen will.</Text>
            <Text style={st.body}>Hier zählt nicht, wie groß du bist – sondern wie schnell du wächst. Die ersten 1.000 Mitglieder bekommen eine Founder-Nummer. Für immer.</Text>
            <TextInput value={code} onChangeText={setCode} placeholder="Einladungscode (optional)" placeholderTextColor={C.muted} autoCapitalize="characters" style={input} />
            <Text style={{ color: invited ? C.green : C.muted, fontSize: 12.5 }}>{invited ? '✓ Mit Einladung: +100 Sparks Startbonus' : 'Mit Einladungscode startest du mit 150 statt 50 Sparks.'}</Text>
          </View>
        )}

        {step === 1 && (
          <View style={{ gap: S.lg }}>
            <Text style={st.h1}>Sichere dir{'\n'}deinen Namen.</Text>
            <Text style={st.body}>Jeder Name wird nur einmal vergeben. Wer zuerst kommt, behält ihn.</Text>
            <View style={{ flexDirection: 'row', gap: S.sm }}>
              {(['creator', 'fan'] as const).map((r) => (
                <Pressable key={r} onPress={() => { tap(); setRole(r); }} style={[st.card, { flex: 1, padding: S.md }, role === r && { borderColor: C.gold }]}>
                  <Text style={{ color: role === r ? C.gold : C.text, fontWeight: '800', fontSize: 16 }}>{r === 'creator' ? 'Creator' : 'Fan / Scout'}</Text>
                  <Text style={{ color: C.muted, fontSize: 12, marginTop: 3 }}>{r === 'creator' ? 'Ich will gesehen werden' : 'Ich entdecke Talente zuerst'}</Text>
                </Pressable>
              ))}
            </View>
            <TextInput value={clean} onChangeText={setHandle} placeholder="deinname" placeholderTextColor={C.muted} autoCapitalize="none" autoCorrect={false} maxLength={18} style={input} />
          </View>
        )}

        {step === 2 && (
          <View style={{ gap: S.lg, alignItems: 'center' }}>
            <Text style={[st.body, { letterSpacing: 2 }]}>WILLKOMMEN IM BOOK</Text>
            <LinearGradient colors={GOLD_GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: '100%', borderRadius: R.lg, padding: S.xl, gap: 30 }}>
              <Text style={{ color: '#1a1400', fontWeight: '900', letterSpacing: 5 }}>ONYX · FOUNDER</Text>
              <Text style={{ color: '#1a1400', fontWeight: '900', fontSize: 52, letterSpacing: -1 }}>#{String(founderNo).padStart(4, '0')}</Text>
              <Text style={{ color: '#1a1400', fontWeight: '800', fontSize: 18 }}>@{savedHandle}</Text>
            </LinearGradient>
            <Text style={[st.body, { textAlign: 'center' }]}>Deine Founder-Nummer bleibt für immer auf deinem Profil sichtbar. Sie kann nicht gekauft werden.</Text>
          </View>
        )}

        <View style={{ gap: S.sm }}>
          {step === 0 && <GoldButton label="Platz sichern" onPress={() => setStep(1)} />}
          {step === 1 && (
            <>
              <GoldButton label="Namen sichern" disabled={clean.length < 3} onPress={() => { onboard({ handle: clean, role, invited }); setStep(2); }} />
              <GhostButton label="Zurück" onPress={() => setStep(0)} />
            </>
          )}
          {step === 2 && onboarded && <GoldButton label="Book öffnen" icon="arrow-forward" onPress={() => router.replace('/(tabs)')} />}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

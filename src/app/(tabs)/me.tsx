import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { GhostButton, GoldButton, Pill, Section, SparkBalance, st } from '@/components/ui';
import { SPARK_PACKS, useStore } from '@/state/store';
import { C, GOLD_GRADIENT, R, S } from '@/theme';

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={[st.card, { flex: 1, padding: S.md }]}>
      <Text style={{ color: C.text, fontSize: 20, fontWeight: '800' }}>{value}</Text>
      <Text style={{ color: C.muted, fontSize: 12 }}>{label}</Text>
    </View>
  );
}

const PRO = ['Analytics: wer dich findet und über welche Suche', 'Eigenes Profil-Design und Link-Hub', '1 × 24h Spotlight pro Monat inklusive', 'Früher Zugriff auf neue Funktionen'];

export default function Me() {
  const s = useStore();
  return (
    <SafeAreaView style={st.screen} edges={['top']}>
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
        <View style={[st.pad, { paddingTop: S.sm }]}>
          <LinearGradient colors={GOLD_GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: R.lg, padding: S.xl, gap: 22 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ color: '#1a1400', fontWeight: '900', letterSpacing: 5 }}>ONYX · FOUNDER</Text>
              {s.pro && <Text style={{ color: '#1a1400', fontWeight: '900' }}>PRO</Text>}
            </View>
            <Text style={{ color: '#1a1400', fontWeight: '900', fontSize: 46, letterSpacing: -1 }}>#{String(s.founderNo).padStart(4, '0')}</Text>
            <Text style={{ color: '#1a1400', fontWeight: '800', fontSize: 17 }}>@{s.handle} · {s.role === 'creator' ? 'Creator' : 'Scout'}</Text>
          </LinearGradient>
        </View>

        <View style={[st.pad, { flexDirection: 'row', gap: S.sm, marginTop: S.md }]}>
          <Stat label="Hypes heute" value={`${s.hypesLeft}/${s.dailyHypes}`} />
          <Stat label="Scout-Punkte" value={String(s.scout)} />
          <Stat label={s.me ? 'Rookie-Rang' : 'Einladungen'} value={s.me ? `#${s.me.leagueRank}` : String(s.invites)} />
        </View>

        {s.me && (
          <View style={[st.pad, { marginTop: S.sm }]}>
            <GhostButton label="Mein Profil im Book ansehen" icon="eye-outline" onPress={() => router.push({ pathname: '/creator/[id]', params: { id: 'me' } })} />
          </View>
        )}

        <Section title="Sparks" hint="Für Extra-Hypes und Spotlights" right={<SparkBalance value={s.sparks} />}>
          <View style={[st.pad, { gap: S.sm }]}>
            {SPARK_PACKS.map((p) => (
              <View key={p.id} style={[st.card, { flexDirection: 'row', alignItems: 'center', gap: S.md }]}>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={{ color: C.text, fontWeight: '800', fontSize: 17 }}>⚡ {p.sparks} Sparks</Text>
                  {'tag' in p && <Pill>{p.tag}</Pill>}
                </View>
                <GhostButton label={p.price} onPress={() => s.buySparks(p.sparks)} />
              </View>
            ))}
            <Text style={{ color: C.muted, fontSize: 12 }}>Prototyp: Käufe werden hier ohne Zahlung gutgeschrieben. Im Store-Build läuft das über In-App-Käufe von Apple und Google.</Text>
          </View>
        </Section>

        <Section title="ONYX Pro" hint="Für Creator, die es ernst meinen · 9,99 € / Monat">
          <View style={[st.pad]}>
            <View style={[st.card, { gap: S.md }]}>
              {PRO.map((line) => (
                <Text key={line} style={{ color: C.text, fontSize: 14 }}>✦ {line}</Text>
              ))}
              {s.pro ? <GhostButton label="Pro aktiv · verwalten" onPress={() => s.setPro(false)} /> : <GoldButton label="Pro freischalten" onPress={() => s.setPro(true)} />}
            </View>
          </View>
        </Section>

        {__DEV__ && (
          <View style={[st.pad, { marginTop: S.xl }]}>
            <GhostButton label="Demo zurücksetzen" icon="refresh" onPress={() => { s.reset(); router.replace('/welcome'); }} />
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

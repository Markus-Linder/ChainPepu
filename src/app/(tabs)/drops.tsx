import { router } from 'expo-router';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CreatorRow } from '@/components/creator';
import { GhostButton, GoldButton, Pill, Section, SparkBalance, st } from '@/components/ui';
import { clock, DROP_SLOTS, dropState } from '@/lib/ranking';
import { BOOSTS, useNow, useStore } from '@/state/store';
import { C, R, S } from '@/theme';

export default function Drops() {
  const { ranked, me, hyped, dropCycle, claimDrop, sparks, boost, isBoosted, boosts } = useStore();
  const now = useNow();
  const raw = dropState(now);
  const claimed = dropCycle === raw.cycle;
  const drop = { ...raw, remaining: Math.max(0, raw.remaining - (claimed ? 1 : 0)) };

  // Creator sichern den Platz für sich, Fans für ihren meistgehypten Creator.
  const favId = me?.id ?? Object.entries(hyped).sort((a, b) => b[1] - a[1])[0]?.[0];
  const fav = ranked.find((c) => c.id === favId);
  const boosted = ranked.filter((c) => isBoosted(c.id));

  return (
    <SafeAreaView style={st.screen} edges={['top']}>
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
        <View style={[st.pad, { paddingTop: S.sm, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }]}>
          <Text style={st.h1}>Drops</Text>
          <SparkBalance value={sparks} />
        </View>

        <View style={[st.pad, { marginTop: S.lg }]}>
          <View style={[st.card, { borderColor: C.gold + '66', gap: S.md }]}>
            <Pill color={drop.remaining > 0 ? C.green : C.muted}>{drop.remaining > 0 ? 'DROP LÄUFT' : 'AUSVERKAUFT'}</Pill>
            <Text style={{ color: C.text, fontSize: 24, fontWeight: '800', letterSpacing: -0.4 }}>Gratis-Spotlight · 1 Stunde</Text>
            <Text style={st.body}>{DROP_SLOTS} Plätze pro Drop. Kostenlos. Wer zuerst zugreift, steht oben – egal wie groß.</Text>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {Array.from({ length: DROP_SLOTS }, (_, i) => (
                <View key={i} style={{ flex: 1, height: 8, borderRadius: R.pill, backgroundColor: i < drop.remaining ? C.gold : C.border }} />
              ))}
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ color: C.text, fontWeight: '700' }}>{drop.remaining} von {DROP_SLOTS} frei</Text>
              <Text style={{ color: C.muted }}>Nächster Drop in {clock(drop.nextIn)}</Text>
            </View>
            {claimed ? (
              <Text style={{ color: C.green, fontWeight: '700' }}>✓ Gesichert{fav ? ` für ${fav.name}` : ''}. Beim nächsten Drop wieder dabei sein.</Text>
            ) : fav ? (
              <GoldButton label={drop.remaining > 0 ? `Für ${fav.isMe ? 'mich' : fav.name} sichern` : 'Zu spät – nächster Drop'} disabled={drop.remaining === 0} icon="flash" onPress={() => claimDrop(drop.cycle, fav.id)} />
            ) : (
              <Text style={st.body}>Hype zuerst einen Creator – dann kannst du Drops für ihn sichern.</Text>
            )}
          </View>
        </View>

        <Section title="Spotlight buchen" hint="Garantierte Sichtbarkeit in Suche und Startseite – als Anzeige gekennzeichnet">
          <View style={[st.pad, { gap: S.sm }]}>
            {BOOSTS.map((b) => (
              <View key={b.id} style={[st.card, { flexDirection: 'row', alignItems: 'center', gap: S.md }]}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: C.text, fontWeight: '700', fontSize: 16 }}>{b.label}</Text>
                  <Text style={{ color: C.muted, fontSize: 12.5 }}>{fav ? `Für ${fav.isMe ? 'dein Profil' : fav.name}` : 'Wähle zuerst einen Creator'}</Text>
                </View>
                <GhostButton
                  label={`⚡ ${b.cost}`}
                  onPress={() => {
                    if (!fav) return router.push('/(tabs)');
                    if (!boost(fav.id, b.hours, b.cost)) router.push('/(tabs)/me');
                  }}
                />
              </View>
            ))}
            <Text style={{ color: C.muted, fontSize: 12 }}>Fans können Spotlights für ihre Lieblings-Creator buchen. Charts und Open Stage bleiben davon unberührt.</Text>
          </View>
        </Section>

        {boosted.length > 0 && (
          <Section title="Aktuell im Spotlight">
            <View style={[st.pad, { gap: S.sm }]}>
              {boosted.map((c) => (
                <View key={c.id} style={{ gap: 4 }}>
                  <CreatorRow c={c} sponsored />
                  <Text style={{ color: C.muted, fontSize: 12, textAlign: 'right' }}>noch {clock(boosts[c.id] - now)}</Text>
                </View>
              ))}
            </View>
          </Section>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

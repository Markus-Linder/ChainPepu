import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { ScrollView, Share, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Delta, HypeButton } from '@/components/creator';
import { Avatar, GhostButton, Pill, Section, st } from '@/components/ui';
import { LEAGUE_WEIGHT, stakeShare } from '@/lib/economy';
import { fmt } from '@/lib/ranking';
import { BOOSTS, useStore } from '@/state/store';
import { C, S } from '@/theme';

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={[st.card, { flex: 1, padding: S.md, alignItems: 'center' }]}>
      <Text style={{ color: C.text, fontSize: 19, fontWeight: '800' }}>{value}</Text>
      <Text style={{ color: C.muted, fontSize: 11.5 }}>{label}</Text>
    </View>
  );
}

export default function CreatorScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { byId, boost, isBoosted, inviteCode, hypesLeft, sparks, stakes } = useStore();
  const c = byId(id);

  if (!c) {
    return (
      <SafeAreaView style={[st.screen, { alignItems: 'center', justifyContent: 'center', gap: S.lg }]}>
        <Text style={st.body}>Dieser Creator steht nicht im Book.</Text>
        <GhostButton label="Zurück" onPress={() => router.back()} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={st.screen}>
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
        <View style={[st.pad, { flexDirection: 'row', justifyContent: 'space-between', paddingTop: S.sm }]}>
          <Ionicons name="chevron-down" size={28} color={C.text} onPress={() => router.back()} />
          <Ionicons name="share-outline" size={24} color={C.text} onPress={() => Share.share({ message: `${c.name} steht im ONYX Book. Hype mit: https://onyx.app/c/${c.handle}?i=${inviteCode}` }).catch(() => {})} />
        </View>

        <View style={{ alignItems: 'center', gap: 10, marginTop: S.md }}>
          <Avatar name={c.name} hue={c.hue} size={104} live={c.live} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text style={[st.h1, { fontSize: 28 }]}>{c.name}</Text>
            {c.verified && <Ionicons name="checkmark-circle" size={20} color={C.gold} />}
          </View>
          <Text style={st.body}>@{c.handle} · {c.platform} · {c.category} · {c.lang}</Text>
          <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', justifyContent: 'center' }}>
            <Pill>FOUNDER #{String(c.founderNo).padStart(4, '0')}</Pill>
            <Pill color={C.violet}>{c.league.toUpperCase()} · PLATZ {c.leagueRank}</Pill>
            {c.live && <Pill color={C.live}>● LIVE · {fmt(c.viewers)}</Pill>}
            {isBoosted(c.id) && <Pill>SPOTLIGHT</Pill>}
          </View>
          <Text style={[st.body, { textAlign: 'center', paddingHorizontal: S.xl }]}>{c.bio}</Text>
          <HypeButton id={c.id} />
          <Text style={{ color: C.muted, fontSize: 12 }}>{hypesLeft > 0 ? `${hypesLeft} Gratis-Hypes übrig heute` : `Gratis-Hypes aufgebraucht · Extra-Hype kostet 5 Sparks (du hast ${sparks})`}</Text>
        </View>

        <View style={[st.pad, { flexDirection: 'row', gap: S.sm, marginTop: S.xl }]}>
          <Stat label="Momentum" value={`⚡ ${c.momentum}`} />
          <Stat label="Hype 24h" value={fmt(c.hype24h)} />
          <Stat label="Follower" value={fmt(c.followers)} />
        </View>
        <View style={[st.pad, { flexDirection: 'row', gap: S.sm, marginTop: S.sm }]}>
          <Stat label="Gesamtrang" value={`#${c.rank}`} />
          <Stat label="Streak" value={`${c.streakDays} Tage`} />
          <View style={[st.card, { flex: 1, padding: S.md, alignItems: 'center', justifyContent: 'center' }]}>
            <Delta value={c.delta} />
            <Text style={{ color: C.muted, fontSize: 11.5 }}>vs. gestern</Text>
          </View>
        </View>

        {!c.isMe && (
          <View style={[st.pad, { marginTop: S.lg }]}>
            <View style={[st.card, { gap: 6, borderColor: C.violet + '66' }]}>
              <Text style={{ color: C.violet, fontWeight: '800', fontSize: 12, letterSpacing: 1.5 }}>SCOUT-ANTEIL</Text>
              {stakes[c.id] ? (
                <Text style={{ color: C.text, fontSize: 15, fontWeight: '700' }}>Du hältst {(stakeShare(c, stakes[c.id].w) * 100).toFixed(2).replace('.', ',')} % vom Scout-Topf von {c.name}.</Text>
              ) : (
                <Text style={{ color: C.text, fontSize: 15, fontWeight: '700' }}>Noch kein Anteil. Ein Gratis-Hype sichert dir einen.</Text>
              )}
              <Text style={{ color: C.muted, fontSize: 12.5 }}>20 % aller bezahlten Sparks für {c.name} gehen an die Scouts. In der {c.league}-Liga zählt jeder Gratis-Hype {String(LEAGUE_WEIGHT[c.league]).replace('.', ',')}-fach.</Text>
            </View>
          </View>
        )}

        <Section title={c.isMe ? 'Spotlight buchen' : 'Spotlight schenken'} hint={c.isMe ? 'Garantiert oben in Suche und Startseite' : `Bring ${c.name} nach vorne – als Anzeige gekennzeichnet`}>
          <View style={[st.pad, { gap: S.sm }]}>
            {BOOSTS.map((b) => (
              <GhostButton
                key={b.id}
                label={`${b.label} · ⚡ ${b.cost}`}
                icon="flash-outline"
                onPress={() => {
                  if (!boost(c.id, b.hours, b.cost)) router.push('/(tabs)/me');
                }}
              />
            ))}
          </View>
        </Section>
      </ScrollView>
    </SafeAreaView>
  );
}

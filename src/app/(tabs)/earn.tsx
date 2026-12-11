import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Share, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Avatar, GhostButton, GoldButton, Pill, Section, st } from '@/components/ui';
import { eur, PAYOUT_MIN_CENTS, scoutAccrued, SPLIT, stakeShare } from '@/lib/economy';
import { INVITE_TIERS, useEarnings, useNow, useStore } from '@/state/store';
import { C, R, S } from '@/theme';

const PARTS = [
  { key: 'creator', label: 'Creator', color: C.gold, pct: SPLIT.creator },
  { key: 'scouts', label: 'Scouts', color: C.violet, pct: SPLIT.scouts },
  { key: 'inviter', label: 'Einlader', color: C.green, pct: SPLIT.inviter },
  { key: 'platform', label: 'ONYX', color: C.muted, pct: SPLIT.platform },
] as const;

function Source({ label, hint, cents, color }: { label: string; hint: string; cents: number; color: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
      <View style={{ width: 8, height: 34, borderRadius: 4, backgroundColor: color }} />
      <View style={{ flex: 1 }}>
        <Text style={{ color: C.text, fontWeight: '700', fontSize: 15 }}>{label}</Text>
        <Text style={{ color: C.muted, fontSize: 12 }}>{hint}</Text>
      </View>
      <Text style={{ color: C.text, fontWeight: '800', fontSize: 15, fontVariant: ['tabular-nums'] }}>{eur(cents, 3)}</Text>
    </View>
  );
}

export default function Earn() {
  const { inviteCode, invites, addInvite, role, stakes, byId, me } = useStore();
  const now = useNow();
  const earned = useEarnings(now);
  const held = Object.entries(stakes)
    .map(([id, stake]) => ({ c: byId(id), stake }))
    .filter((x) => x.c)
    .map((x) => ({ c: x.c!, stake: x.stake, share: stakeShare(x.c!, x.stake.w), live: scoutAccrued(x.c!, x.stake, now) }))
    .sort((a, b) => b.share - a.share);
  const [copied, setCopied] = useState(false);
  const link = `https://onyx.app/i/${inviteCode}`;
  const next = INVITE_TIERS.find((t) => invites < t.at);
  const message =
    role === 'creator'
      ? `Ich stehe im ONYX Book. Hype mich dort, damit ich in die Charts komme: ${link}`
      : `Ich entdecke Creator auf ONYX, bevor sie groß werden. Mit meinem Code startest du mit Bonus: ${link}`;

  return (
    <SafeAreaView style={st.screen} edges={['top']}>
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
        <View style={[st.pad, { paddingTop: S.sm, gap: 6 }]}>
          <Text style={st.h1}>Verdienen</Text>
          <Text style={st.body}>Von jedem bezahlten Spark geht der größte Teil zurück an die Community – an Creator, an die Scouts, die sie früh entdeckt haben, und an den, der eingeladen hat.</Text>
        </View>

        <View style={[st.pad, { marginTop: S.lg }]}>
          <View style={[st.card, { gap: S.lg, borderColor: C.gold + '66' }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ color: C.muted, fontSize: 12, letterSpacing: 2 }}>DEIN GUTHABEN</Text>
              <Pill color={C.muted}>DEMO-SIMULATION</Pill>
            </View>
            <Text style={{ color: C.gold, fontSize: 44, fontWeight: '900', letterSpacing: -1, fontVariant: ['tabular-nums'] }}>{eur(earned.total, 3)}</Text>
            <View style={{ gap: S.md }}>
              {me && <Source label="Als Creator" hint="50 % von allem, was Fans für dich ausgeben" cents={earned.creator} color={C.gold} />}
              <Source label="Als Scout" hint="Dein Anteil an Creatorn, die du früh gehypt hast" cents={earned.scout} color={C.violet} />
              <Source label="Aus deinem Circle" hint="10 % von allem, was deine Eingeladenen ausgeben" cents={earned.circle} color={C.green} />
            </View>
            <View style={{ gap: 6 }}>
              <View style={{ height: 6, borderRadius: R.pill, backgroundColor: C.border }}>
                <View style={{ height: 6, borderRadius: R.pill, width: `${Math.min(100, (earned.total / PAYOUT_MIN_CENTS) * 100)}%`, backgroundColor: C.gold }} />
              </View>
              <Text style={{ color: C.muted, fontSize: 12 }}>Auszahlung ab {eur(PAYOUT_MIN_CENTS)} · im Prototyp noch nicht möglich. Die Aktivität anderer Nutzer ist hier simuliert.</Text>
            </View>
          </View>
        </View>

        <Section title="Der ONYX Split" hint="So wird jeder gekaufte Spark verteilt, der für einen Creator ausgegeben wird">
          <View style={[st.pad, { gap: S.md }]}>
            <View style={{ flexDirection: 'row', height: 14, borderRadius: R.pill, overflow: 'hidden', gap: 2 }}>
              {PARTS.map((p) => (
                <View key={p.key} style={{ flex: p.pct, backgroundColor: p.color }} />
              ))}
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              {PARTS.map((p) => (
                <View key={p.key}>
                  <Text style={{ color: p.color, fontWeight: '800', fontSize: 17 }}>{p.pct * 100} %</Text>
                  <Text style={{ color: C.muted, fontSize: 12 }}>{p.label}</Text>
                </View>
              ))}
            </View>
          </View>
        </Section>

        <Section title="Deine Scout-Anteile" hint="Gratis-Hypes sichern Anteile. Je kleiner der Creator, desto größer dein Stück. Anteile sind nicht käuflich.">
          <View style={[st.pad, { gap: S.sm }]}>
            {held.length === 0 && (
              <View style={[st.card, { gap: S.md }]}>
                <Text style={st.body}>Noch keine Anteile. Hype einen Creator, bevor ihn alle kennen – wenn er wächst, verdienst du mit.</Text>
                <GhostButton label="Rookies entdecken" icon="search" onPress={() => router.push('/(tabs)/charts')} />
              </View>
            )}
            {held.map(({ c, share, live }) => (
              <Pressable key={c.id} onPress={() => router.push({ pathname: '/creator/[id]', params: { id: c.id } })} style={[st.card, { flexDirection: 'row', alignItems: 'center', gap: S.md, padding: S.md }]}>
                <Avatar name={c.name} hue={c.hue} size={42} live={c.live} />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: C.text, fontWeight: '700', fontSize: 15 }}>{c.name}</Text>
                  <Text style={{ color: C.muted, fontSize: 12 }}>{c.league} · Platz {c.leagueRank} · {(share * 100).toFixed(2).replace('.', ',')} % vom Scout-Topf</Text>
                </View>
                <Text style={{ color: C.violet, fontWeight: '800', fontVariant: ['tabular-nums'] }}>+{eur(live, 3)}</Text>
              </Pressable>
            ))}
          </View>
        </Section>

        <View style={[st.pad, { marginTop: S.xl }]}>
          <Text style={st.sectionTitle}>Dein Circle</Text>
          <Text style={st.sectionHint}>
            {role === 'creator' ? 'Jeder Fan, den du mitbringst, hypt dich nach oben – und du verdienst an allem mit, was er ausgibt.' : 'Du verdienst 10 % an allem mit, was deine Eingeladenen ausgeben. Nur direkt, eine Ebene.'}
          </Text>
        </View>

        <View style={[st.pad, { marginTop: S.lg }]}>
          <View style={[st.card, { gap: S.md, borderColor: C.gold + '66' }]}>
            <Text style={{ color: C.muted, fontSize: 12, letterSpacing: 2 }}>DEIN CODE</Text>
            <Text selectable style={{ color: C.gold, fontSize: 26, fontWeight: '900', letterSpacing: 1 }}>{inviteCode}</Text>
            <View style={{ flexDirection: 'row', gap: S.sm }}>
              <GoldButton style={{ flex: 1 }} label="Teilen" icon="share-outline" onPress={() => Share.share({ message }).catch(() => {})} />
              <GhostButton
                label={copied ? 'Kopiert' : 'Kopieren'}
                icon={copied ? 'checkmark' : 'copy-outline'}
                onPress={() => Clipboard.setStringAsync(link).then(() => setCopied(true)).catch(() => {})}
              />
            </View>
            <Text style={{ color: C.muted, fontSize: 12.5 }}>Dein Freund startet mit 150 statt 50 Sparks. Du bekommst 50 Sparks für die erste und 25 für jede weitere Einladung.</Text>
          </View>
        </View>

        <Section title={`${invites} ${invites === 1 ? 'Einladung' : 'Einladungen'}`} hint={next ? `Noch ${next.at - invites} bis „${next.title}“` : 'Alle Stufen freigeschaltet'}>
          <View style={[st.pad, { gap: S.sm }]}>
            {INVITE_TIERS.map((t) => {
              const done = invites >= t.at;
              return (
                <View key={t.at} style={[st.card, { gap: 10 }, done && { borderColor: C.green + '66' }]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: C.text, fontWeight: '700', fontSize: 16 }}>{t.title}</Text>
                      <Text style={{ color: C.muted, fontSize: 12.5 }}>{t.desc}</Text>
                    </View>
                    <Pill color={done ? C.green : C.muted}>{done ? '✓ FREI' : `${Math.min(invites, t.at)}/${t.at}`}</Pill>
                  </View>
                  <View style={{ height: 5, borderRadius: R.pill, backgroundColor: C.border }}>
                    <View style={{ height: 5, borderRadius: R.pill, width: `${Math.min(100, (invites / t.at) * 100)}%`, backgroundColor: done ? C.green : C.gold }} />
                  </View>
                </View>
              );
            })}
          </View>
        </Section>

        {__DEV__ && (
          <View style={[st.pad, { marginTop: S.xl }]}>
            <GhostButton label="Demo: Einladung eingelöst" icon="bug-outline" onPress={addInvite} />
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

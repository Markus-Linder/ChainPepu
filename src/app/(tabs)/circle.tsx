import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { ScrollView, Share, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { GhostButton, GoldButton, Pill, Section, st } from '@/components/ui';
import { INVITE_TIERS, useStore } from '@/state/store';
import { C, R, S } from '@/theme';

export default function Circle() {
  const { inviteCode, invites, addInvite, role } = useStore();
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
          <Text style={st.h1}>Circle</Text>
          <Text style={st.body}>
            {role === 'creator' ? 'Jeder Fan, den du mitbringst, hypt dich nach oben. Deine Community ist dein Ranking.' : 'Bring Freunde mit und schalte dauerhafte Vorteile frei.'}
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

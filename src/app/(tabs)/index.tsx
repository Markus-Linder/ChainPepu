import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { Platform, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CreatorRow, CreatorTile } from '@/components/creator';
import { Chip, Pill, Section, SparkBalance, st } from '@/components/ui';
import { CATEGORIES, PLATFORMS } from '@/lib/data';
import { clock, hasFilters, openStage, search, STAGE_MS, type Filters } from '@/lib/ranking';
import { useNow, useStore } from '@/state/store';
import { C, R, S } from '@/theme';

export default function Book() {
  const { ranked, sparks, isBoosted, hypesLeft, dailyHypes } = useStore();
  const now = useNow();
  const [f, setF] = useState<Filters>({ query: '', live: false, platform: null, category: null });
  const active = hasFilters(f);

  const results = useMemo(() => search(ranked, f), [ranked, f]);
  const boosted = ranked.filter((c) => isBoosted(c.id));
  const sponsoredHit = active ? results.find((c) => isBoosted(c.id)) : undefined;
  const live = ranked.filter((c) => c.live).slice(0, 10);
  const stage = openStage(ranked, now);
  const newest = [...ranked].sort((a, b) => b.founderNo - a.founderNo).slice(0, 8);

  return (
    <SafeAreaView style={st.screen} edges={['top']}>
      <ScrollView keyboardShouldPersistTaps="handled" stickyHeaderIndices={[1]} contentContainerStyle={{ paddingBottom: 40 }}>
        <View style={[st.pad, { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: S.sm }]}>
          <Text style={{ color: C.gold, fontWeight: '900', letterSpacing: 6, fontSize: 18 }}>ONYX</Text>
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <Pill color={C.text}>🔥 {hypesLeft}/{dailyHypes}</Pill>
            <SparkBalance value={sparks} />
          </View>
        </View>

        <View style={{ backgroundColor: C.bg, paddingTop: S.md, paddingBottom: S.sm }}>
          <View style={[st.pad]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.card, borderRadius: R.pill, borderWidth: 1, borderColor: active ? C.gold : C.border, paddingHorizontal: 18, height: 54 }}>
              <Ionicons name="search" size={20} color={C.gold} />
              <TextInput
                value={f.query}
                onChangeText={(query) => setF({ ...f, query })}
                placeholder="Creator, Game oder Vibe suchen"
                placeholderTextColor={C.muted}
                autoCorrect={false}
                style={[{ flex: 1, color: C.text, fontSize: 16, fontWeight: '600', height: '100%' }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object)]}
              />
              {active && <Ionicons name="close-circle" size={20} color={C.muted} onPress={() => setF({ query: '', live: false, platform: null, category: null })} />}
            </View>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: S.lg, paddingTop: S.md }}>
            <Chip label="Live" icon="radio" active={f.live} onPress={() => setF({ ...f, live: !f.live })} />
            {PLATFORMS.map((p) => (
              <Chip key={p} label={p} active={f.platform === p} onPress={() => setF({ ...f, platform: f.platform === p ? null : p })} />
            ))}
            {CATEGORIES.map((c) => (
              <Chip key={c} label={c} active={f.category === c} onPress={() => setF({ ...f, category: f.category === c ? null : c })} />
            ))}
          </ScrollView>
        </View>

        {active ? (
          <View style={[st.pad, { gap: S.sm, marginTop: S.md }]}>
            <Text style={st.body}>{results.length} Treffer · sortiert nach Relevanz und Momentum</Text>
            {sponsoredHit && <CreatorRow c={sponsoredHit} sponsored />}
            {results.filter((c) => c.id !== sponsoredHit?.id).map((c) => (
              <CreatorRow key={c.id} c={c} />
            ))}
            {results.length === 0 && <Text style={[st.body, { textAlign: 'center', marginTop: 40 }]}>Niemand gefunden. Vielleicht bist du der oder die Erste?</Text>}
          </View>
        ) : (
          <>
            {boosted.length > 0 && (
              <Section title="Spotlight" hint="Bezahlte Platzierung · klar gekennzeichnet">
                <View style={[st.pad, { gap: S.sm }]}>
                  {boosted.slice(0, 3).map((c) => (
                    <CreatorRow key={c.id} c={c} sponsored />
                  ))}
                </View>
              </Section>
            )}

            <Section title="Im Trend" hint="Momentum = Wachstum relativ zur eigenen Größe">
              <View style={[st.pad, { gap: S.sm }]}>
                {ranked.slice(0, 5).map((c, i) => (
                  <CreatorRow key={c.id} c={c} position={i + 1} />
                ))}
              </View>
            </Section>

            <Section title="Jetzt live">
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: S.sm, paddingHorizontal: S.lg }}>
                {live.map((c) => (
                  <CreatorTile key={c.id} c={c} />
                ))}
              </ScrollView>
            </Section>

            <Section title="Open Stage" hint="Nicht käuflich. Jeder kommt dran." right={<Pill color={C.violet}>wechselt in {clock(STAGE_MS - (now % STAGE_MS))}</Pill>}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: S.sm, paddingHorizontal: S.lg }}>
                {stage.map((c) => (
                  <CreatorTile key={c.id} c={c} badge="OPEN STAGE" />
                ))}
              </ScrollView>
            </Section>

            <Section title="Neu im Book">
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: S.sm, paddingHorizontal: S.lg }}>
                {newest.map((c) => (
                  <CreatorTile key={c.id} c={c} badge={`FOUNDER #${c.founderNo}`} />
                ))}
              </ScrollView>
            </Section>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

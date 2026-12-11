import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CreatorRow } from '@/components/creator';
import { Chip, st } from '@/components/ui';
import { LEAGUES, type League } from '@/lib/data';
import { useStore } from '@/state/store';
import { C, S } from '@/theme';

const RANGE: Record<League, string> = { Rookie: 'unter 10k', Rising: '10k – 100k', Pro: '100k – 1 Mio.', Icon: 'über 1 Mio.' };

export default function Charts() {
  const { ranked, me } = useStore();
  const [league, setLeague] = useState<League | 'Alle'>(me ? 'Rookie' : 'Alle');
  const list = league === 'Alle' ? ranked : ranked.filter((c) => c.league === league);

  return (
    <SafeAreaView style={st.screen} edges={['top']}>
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
        <View style={[st.pad, { paddingTop: S.sm, gap: 6 }]}>
          <Text style={st.h1}>Charts</Text>
          <Text style={st.body}>Vier Ligen, vier Nummer-1-Plätze. Du trittst gegen Creator deiner Größe an – Platzierungen sind nicht käuflich.</Text>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, padding: S.lg }}>
          {(['Alle', ...LEAGUES] as const).map((l) => (
            <Chip key={l} label={l} active={league === l} onPress={() => setLeague(l)} />
          ))}
        </ScrollView>
        {league !== 'Alle' && <Text style={[st.pad, { color: C.muted, fontSize: 12.5, marginBottom: S.sm }]}>{league}-Liga · {RANGE[league]} Follower</Text>}
        <View style={[st.pad, { gap: S.sm }]}>
          {list.map((c, i) => (
            <CreatorRow key={c.id} c={c} position={i + 1} />
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

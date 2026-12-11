import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { fmt, type Ranked } from '@/lib/ranking';
import { useStore } from '@/state/store';
import { C, R, S } from '@/theme';

import { Avatar, Pill, st, tap } from './ui';

const open = (id: string) => {
  tap();
  router.push({ pathname: '/creator/[id]', params: { id } });
};

export function Delta({ value }: { value: number }) {
  const up = value >= 0;
  return (
    <Text style={{ color: up ? C.green : C.live, fontSize: 12, fontWeight: '700' }}>
      {up ? '▲' : '▼'} {Math.abs(value)}%
    </Text>
  );
}

export function HypeButton({ id, compact }: { id: string; compact?: boolean }) {
  const { hype, hyped } = useStore();
  const mine = hyped[id] ?? 0;
  return (
    <Pressable
      hitSlop={8}
      onPress={() => {
        tap(true);
        if (hype(id) === 'empty') router.push('/(tabs)/me');
      }}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        paddingHorizontal: compact ? 11 : 16,
        paddingVertical: compact ? 8 : 11,
        borderRadius: R.pill,
        backgroundColor: mine ? C.gold : C.cardHi,
        borderWidth: 1,
        borderColor: mine ? C.gold : C.border,
        transform: [{ scale: pressed ? 0.94 : 1 }],
      })}>
      <Ionicons name="flame" size={15} color={mine ? '#1a1400' : C.gold} />
      <Text style={{ color: mine ? '#1a1400' : C.text, fontWeight: '800', fontSize: 13 }}>{mine ? `Hype ×${mine}` : 'Hype'}</Text>
    </Pressable>
  );
}

/** Listenzeile – wird in Suche, Charts und Trends verwendet. */
export function CreatorRow({ c, position, sponsored }: { c: Ranked; position?: number; sponsored?: boolean }) {
  return (
    <Pressable onPress={() => open(c.id)} style={({ pressed }) => [st.card, { flexDirection: 'row', alignItems: 'center', gap: S.md, padding: S.md, opacity: pressed ? 0.8 : 1 }, sponsored && { borderColor: C.gold + '66' }, c.isMe && { borderColor: C.violet }]}>
      {position !== undefined && (
        <Text style={{ width: 26, textAlign: 'center', color: position <= 3 ? C.gold : C.muted, fontWeight: '800', fontSize: position <= 3 ? 20 : 15 }}>{position}</Text>
      )}
      <Avatar name={c.name} hue={c.hue} live={c.live} />
      <View style={{ flex: 1, gap: 3 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          <Text numberOfLines={1} style={{ color: C.text, fontWeight: '700', fontSize: 16, flexShrink: 1 }}>{c.name}</Text>
          {c.verified && <Ionicons name="checkmark-circle" size={14} color={C.gold} />}
          {c.isMe && <Pill color={C.violet}>DU</Pill>}
          {sponsored && <Pill>ANZEIGE</Pill>}
        </View>
        <Text numberOfLines={1} style={{ color: C.muted, fontSize: 12.5 }}>
          {c.platform} · {c.category} · {fmt(c.followers)}
        </Text>
        <Text numberOfLines={1} style={{ color: C.text, fontSize: 12, fontWeight: '700' }}>
          ⚡ {c.momentum}{'  '}
          <Text style={{ color: c.delta >= 0 ? C.green : C.live }}>{c.delta >= 0 ? '▲' : '▼'} {Math.abs(c.delta)}%</Text>
          {c.live && <Text style={{ color: C.live }}>{'  '}● {fmt(c.viewers)}</Text>}
        </Text>
      </View>
      <HypeButton id={c.id} compact />
    </Pressable>
  );
}

/** Hochkant-Karte für horizontale Reihen. */
export function CreatorTile({ c, badge }: { c: Ranked; badge?: string }) {
  return (
    <Pressable onPress={() => open(c.id)} style={({ pressed }) => [st.card, { width: 148, alignItems: 'center', gap: 8, opacity: pressed ? 0.8 : 1 }]}>
      <Avatar name={c.name} hue={c.hue} size={64} live={c.live} />
      <Text numberOfLines={1} style={{ color: C.text, fontWeight: '700', fontSize: 15 }}>{c.name}</Text>
      <Text numberOfLines={1} style={{ color: C.muted, fontSize: 12 }}>{c.category}</Text>
      {badge ? <Pill>{badge}</Pill> : c.live ? <Pill color={C.live}>● {fmt(c.viewers)} LIVE</Pill> : <Pill color={C.muted}>{c.league}</Pill>}
    </Pressable>
  );
}

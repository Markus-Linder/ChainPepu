import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { SEED_CREATORS, type Creator } from '@/lib/data';
import { circleAccrued, creatorAccrued, LEAGUE_WEIGHT, scoutAccrued, spend, splitCents, stakeShare, type Stake } from '@/lib/economy';
import { rank, type Ranked } from '@/lib/ranking';

const KEY = 'onyx.state.v2';
export const FREE_HYPES = 5;
export const HYPE_SPARK_COST = 5;
export const BOOSTS = [
  { id: 'b1', label: '1 Stunde Spotlight', hours: 1, cost: 60 },
  { id: 'b24', label: '24 Stunden Spotlight', hours: 24, cost: 900 },
] as const;
export const SPARK_PACKS = [
  { id: 's1', sparks: 100, price: '1,99 €' },
  { id: 's2', sparks: 600, price: '9,99 €', tag: 'Beliebt' },
  { id: 's3', sparks: 1500, price: '19,99 €', tag: '+25 % Bonus' },
] as const;
export const INVITE_TIERS = [
  { at: 1, title: '+50 Sparks', desc: 'Für deine erste Einladung' },
  { at: 3, title: 'Connector-Badge', desc: '+2 Hypes pro Tag, dauerhaft' },
  { at: 10, title: '24h Spotlight', desc: 'Für einen Creator deiner Wahl' },
  { at: 25, title: '1 Monat ONYX Pro', desc: 'Geschenkt' },
] as const;

type Persisted = {
  onboarded: boolean;
  role: 'fan' | 'creator';
  handle: string;
  founderNo: number;
  inviteCode: string;
  sparks: number;
  hypeDay: string;
  hypesUsed: number;
  hyped: Record<string, number>;
  scout: number;
  invites: number;
  boosts: Record<string, number>;
  pro: boolean;
  dropCycle: number;
  /** Anteil von `sparks`, der gekauft wurde – nur dieser löst Ausschüttungen aus. */
  paidSparks: number;
  stakes: Record<string, Stake>;
  /** Bereits verbuchte Einnahmen in Cent. */
  realized: { scout: number; creator: number; circle: number };
  joinedAt: number;
  inviteTimes: number[];
};

const INITIAL: Persisted = {
  onboarded: false,
  role: 'fan',
  handle: '',
  founderNo: 0,
  inviteCode: '',
  sparks: 0,
  hypeDay: '',
  hypesUsed: 0,
  hyped: {},
  scout: 0,
  invites: 0,
  boosts: {},
  pro: false,
  dropCycle: -1,
  paidSparks: 0,
  stakes: {},
  realized: { scout: 0, creator: 0, circle: 0 },
  joinedAt: 0,
  inviteTimes: [],
};

const today = () => new Date().toISOString().slice(0, 10);
const hash = (s: string) => [...s].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);

type Store = Persisted & {
  ready: boolean;
  ranked: Ranked[];
  byId: (id: string) => Ranked | undefined;
  me: Ranked | undefined;
  hypesLeft: number;
  dailyHypes: number;
  isBoosted: (id: string) => boolean;
  onboard: (p: { handle: string; role: 'fan' | 'creator'; invited: boolean }) => void;
  hype: (id: string) => 'free' | 'paid' | 'empty';
  buySparks: (amount: number) => void;
  boost: (id: string, hours: number, cost: number) => boolean;
  claimDrop: (cycle: number, creatorId: string) => void;
  addInvite: () => void;
  setPro: (v: boolean) => void;
  reset: () => void;
};

const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [s, setS] = useState<Persisted>(INITIAL);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => raw && setS({ ...INITIAL, ...JSON.parse(raw) }))
      .catch(() => {})
      .finally(() => setReady(true));
  }, []);

  const update = useCallback((fn: (p: Persisted) => Persisted) => {
    setS((prev) => {
      const next = fn(prev);
      AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  const ranked = useMemo(() => {
    const list: Creator[] = SEED_CREATORS.map((c) => ({ ...c, hype24h: c.hype24h + (s.hyped[c.id] ?? 0) }));
    if (s.onboarded && s.role === 'creator') {
      list.push({
        id: 'me',
        name: s.handle,
        handle: s.handle.toLowerCase(),
        platform: 'Twitch',
        category: 'Just Chatting',
        lang: 'DE',
        followers: 240,
        hype24h: 6 + (s.hyped.me ?? 0) + s.invites * 4,
        hypePrev24h: 4,
        live: false,
        viewers: 0,
        streakDays: 1,
        founderNo: s.founderNo,
        verified: false,
        bio: 'Neu im Book. Founding Member.',
        hue: hash(s.handle) % 360,
        isMe: true,
      });
    }
    return rank(list);
  }, [s.hyped, s.onboarded, s.role, s.handle, s.founderNo, s.invites]);

  const store = useMemo<Store>(() => {
    const dailyHypes = FREE_HYPES + (s.invites >= 3 ? 2 : 0);
    const used = s.hypeDay === today() ? s.hypesUsed : 0;
    const hypesLeft = Math.max(0, dailyHypes - used);
    const map = new Map(ranked.map((c) => [c.id, c]));
    return {
      ...s,
      ready,
      ranked,
      byId: (id) => map.get(id),
      me: map.get('me'),
      hypesLeft,
      dailyHypes,
      isBoosted: (id) => (s.boosts[id] ?? 0) > Date.now(),
      onboard: ({ handle, role, invited }) =>
        update((p) => ({
          ...p,
          onboarded: true,
          handle,
          role,
          // Im echten Betrieb vergibt der Server die Nummer in Reihenfolge der Anmeldung.
          founderNo: 100 + (hash(handle) % 900),
          inviteCode: `ONYX-${handle.toUpperCase().slice(0, 6)}-${(hash(handle) % 9000) + 1000}`,
          sparks: invited ? 150 : 50,
          joinedAt: Date.now(),
        })),
      hype: (id) => {
        const target = map.get(id);
        const paid = hypesLeft === 0;
        if (paid && s.sparks < HYPE_SPARK_COST) return 'empty';
        // Scout-Punkte: wer früh auf kleine Creator setzt, wird belohnt.
        const scoutGain = target && (target.league === 'Rookie' || target.league === 'Rising') && target.leagueRank > 3 ? 10 : 2;
        update((p) => {
          const now = Date.now();
          const old = p.stakes[id];
          const wallet = paid ? spend(p.sparks, p.paidSparks, HYPE_SPARK_COST) : { sparks: p.sparks, paidSparks: p.paidSparks, paidUsed: 0 };
          let scoutCents = 0;
          let stakes = p.stakes;
          if (target && !target.isMe) {
            if (paid) {
              // Bezahlter Hype: kein neuer Anteil, aber der eigene Anteil am Scout-Topf fließt zurück.
              scoutCents = splitCents(wallet.paidUsed).scouts * stakeShare(target, old?.w ?? 0);
            } else {
              // Gratis-Hype: bisher Aufgelaufenes verbuchen, dann Anteil erhöhen.
              scoutCents = old ? scoutAccrued(target, old, now) : 0;
              stakes = { ...p.stakes, [id]: { w: (old?.w ?? 0) + LEAGUE_WEIGHT[target.league], since: now } };
            }
          }
          return {
            ...p,
            ...{ sparks: wallet.sparks, paidSparks: wallet.paidSparks },
            hypeDay: today(),
            hypesUsed: paid ? used : used + 1,
            hyped: { ...p.hyped, [id]: (p.hyped[id] ?? 0) + 1 },
            scout: p.scout + scoutGain,
            stakes,
            realized: { ...p.realized, scout: p.realized.scout + scoutCents },
          };
        });
        return paid ? 'paid' : 'free';
      },
      buySparks: (amount) => update((p) => ({ ...p, sparks: p.sparks + amount, paidSparks: p.paidSparks + amount })),
      boost: (id, hours, cost) => {
        if (s.sparks < cost) return false;
        const target = map.get(id);
        update((p) => {
          const wallet = spend(p.sparks, p.paidSparks, cost);
          const share = target && !target.isMe ? stakeShare(target, p.stakes[id]?.w ?? 0) : 0;
          return {
            ...p,
            sparks: wallet.sparks,
            paidSparks: wallet.paidSparks,
            realized: { ...p.realized, scout: p.realized.scout + splitCents(wallet.paidUsed).scouts * share },
            boosts: { ...p.boosts, [id]: Math.max(p.boosts[id] ?? 0, Date.now()) + hours * 3_600_000 },
          };
        });
        return true;
      },
      claimDrop: (cycle, creatorId) =>
        update((p) => ({
          ...p,
          dropCycle: cycle,
          boosts: { ...p.boosts, [creatorId]: Math.max(p.boosts[creatorId] ?? 0, Date.now()) + 3_600_000 },
        })),
      addInvite: () =>
        update((p) => {
          const n = p.invites + 1;
          return { ...p, invites: n, inviteTimes: [...p.inviteTimes, Date.now()], sparks: p.sparks + (n === 1 ? 50 : 25), pro: p.pro || n >= 25 };
        }),
      setPro: (v) => update((p) => ({ ...p, pro: v })),
      reset: () => update(() => INITIAL),
    };
  }, [s, ready, ranked, update]);

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const v = useContext(Ctx);
  if (!v) throw new Error('StoreProvider fehlt');
  return v;
}

export function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

/** Einnahmen in Cent, aufgeteilt nach den drei Quellen. Tickt live mit `now`. */
export function useEarnings(now: number) {
  const s = useStore();
  const scout = s.realized.scout + Object.entries(s.stakes).reduce((sum, [id, stake]) => {
    const c = s.byId(id);
    return c ? sum + scoutAccrued(c, stake, now) : sum;
  }, 0);
  const creator = s.realized.creator + (s.me ? creatorAccrued(s.me, s.joinedAt, now) : 0);
  const circle = s.realized.circle + circleAccrued(s.inviteTimes, now);
  return { scout, creator, circle, total: scout + creator + circle };
}

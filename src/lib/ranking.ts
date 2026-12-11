import type { Creator, League, Platform } from './data';

export function leagueOf(followers: number): League {
  if (followers < 10_000) return 'Rookie';
  if (followers < 100_000) return 'Rising';
  if (followers < 1_000_000) return 'Pro';
  return 'Icon';
}

/**
 * Momentum – das Herz der App.
 * Bewusst NICHT die absolute Größe: Hype wird relativ zur eigenen Reichweite gemessen
 * (Exponent 0.55), dazu Beschleunigung ggü. gestern, Live-Bonus und Streak.
 * Ein Creator mit 2.000 Followern kann so einen mit 2 Mio. überholen.
 * Bezahlte Boosts fließen hier NICHT ein – Charts bleiben organisch.
 */
export function momentumRaw(c: Creator): number {
  const rate = c.hype24h / Math.pow(Math.max(c.followers, 50), 0.55);
  const accel = Math.min(c.hype24h / Math.max(c.hypePrev24h, 1), 3) / 3;
  const live = c.live ? 1.12 : 1;
  const streak = 1 + Math.min(c.streakDays, 30) / 120;
  return rate * (0.55 + 0.45 * accel) * live * streak;
}

export type Ranked = Creator & { momentum: number; league: League; rank: number; leagueRank: number; delta: number };

export function rank(creators: Creator[]): Ranked[] {
  const max = Math.max(...creators.map(momentumRaw), 0.0001);
  const scored = creators
    .map((c) => ({ ...c, momentum: Math.round((momentumRaw(c) / max) * 999), league: leagueOf(c.followers) }))
    .sort((a, b) => b.momentum - a.momentum);
  const perLeague: Record<string, number> = {};
  return scored.map((c, i) => {
    perLeague[c.league] = (perLeague[c.league] ?? 0) + 1;
    const delta = Math.round(((c.hype24h - c.hypePrev24h) / Math.max(c.hypePrev24h, 1)) * 100);
    return { ...c, rank: i + 1, leagueRank: perLeague[c.league], delta };
  });
}

export type Filters = { query: string; live: boolean; platform: Platform | null; category: string | null };

export const hasFilters = (f: Filters) => !!(f.query.trim() || f.live || f.platform || f.category);

/** Suche: Relevanz zuerst, bei Gleichstand entscheidet Momentum. */
export function search(ranked: Ranked[], f: Filters): Ranked[] {
  const tokens = f.query.toLowerCase().split(/\s+/).filter(Boolean);
  return ranked
    .filter((c) => (!f.live || c.live) && (!f.platform || c.platform === f.platform) && (!f.category || c.category === f.category))
    .map((c) => {
      const hay = [c.name, c.handle, c.category, c.platform, c.league, c.lang].map((s) => s.toLowerCase());
      let score = 0;
      for (const t of tokens) {
        const hit = hay.findIndex((h) => h.includes(t));
        if (hit === -1) return null;
        score += hit <= 1 ? (hay[hit].startsWith(t) ? 3 : 2) : 1;
      }
      return { c, score };
    })
    .filter((x): x is { c: Ranked; score: number } => x !== null)
    .sort((a, b) => b.score - a.score || b.c.momentum - a.c.momentum)
    .map((x) => x.c);
}

/**
 * Open Stage: feste, nicht käufliche Rotation. Jede Runde rücken die nächsten drei
 * Creator auf die Startseite – so steht garantiert jeder einmal oben.
 */
export const STAGE_MS = 10 * 60 * 1000;
export function openStage(ranked: Ranked[], now: number): Ranked[] {
  const order = [...ranked].sort((a, b) => a.id.localeCompare(b.id));
  const round = Math.floor(now / STAGE_MS);
  return [0, 1, 2].map((i) => order[(round * 3 + i) % order.length]);
}

/** Spotlight Drops: limitierte Gratis-Plätze, wer zuerst kommt, gewinnt. */
export const DROP_MS = 15 * 60 * 1000;
export const DROP_SLOTS = 5;
export function dropState(now: number) {
  const cycle = Math.floor(now / DROP_MS);
  const elapsed = now - cycle * DROP_MS;
  // Demo-Simulation: andere Nutzer sichern sich nach und nach Plätze.
  const taken = Math.min(DROP_SLOTS, Math.floor(elapsed / (70_000 + (cycle % 5) * 9_000)));
  return { cycle, remaining: DROP_SLOTS - taken, nextIn: DROP_MS - elapsed };
}

export function fmt(n: number): string {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1).replace('.0', '') + ' Mio.';
  if (n >= 1_000) return (n / 1_000).toFixed(n >= 10_000 ? 0 : 1).replace('.0', '') + 'k';
  return String(n);
}

export function clock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const pad = (x: number) => String(x).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s % 60)}` : `${pad(m)}:${pad(s % 60)}`;
}

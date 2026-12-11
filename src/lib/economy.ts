import type { League } from './data';

/**
 * ONYX Split – jeder bezahlte Spark, der für einen Creator ausgegeben wird, wird geteilt.
 * Nur GEKAUFTE Sparks lösen eine Ausschüttung aus; geschenkte Bonus-Sparks nie.
 * Sonst könnte man sich mit Gratis-Guthaben selbst Geld auszahlen.
 */
export const SPLIT = { creator: 0.5, scouts: 0.2, inviter: 0.1, platform: 0.2 } as const;

/** Ausschüttbarer Wert eines gekauften Sparks in Cent (nach Store-Gebühr, konservativ). */
export const CENT_PER_SPARK = 1;
export const PAYOUT_MIN_CENTS = 2000;

/**
 * Scout-Anteile: Ein Gratis-Hype sichert einen Anteil am Scout-Topf des Creators.
 * Je kleiner der Creator zum Zeitpunkt des Hypes, desto schwerer wiegt der Anteil.
 * Bezahlte Hypes zählen fürs Ranking, erzeugen aber KEINEN Anteil – Anteile kann man
 * nur durch frühes Entdecken verdienen, nicht kaufen.
 */
export const LEAGUE_WEIGHT: Record<League, number> = { Rookie: 3, Rising: 2, Pro: 1.5, Icon: 1 };

export type Stake = { w: number; since: number };
type Earner = { momentum: number; hype24h: number };

export function splitCents(paidSparks: number) {
  const total = paidSparks * CENT_PER_SPARK;
  return {
    creator: total * SPLIT.creator,
    scouts: total * SPLIT.scouts,
    inviter: total * SPLIT.inviter,
    platform: total * SPLIT.platform,
  };
}

/** Sparks verbrauchen: Bonus-Guthaben zuerst, erst danach gekaufte Sparks. */
export function spend(sparks: number, paidSparks: number, cost: number) {
  const fromBonus = Math.min(sparks - paidSparks, cost);
  const paidUsed = cost - fromBonus;
  return { sparks: sparks - cost, paidSparks: paidSparks - paidUsed, paidUsed };
}

/** Anteil eines Scouts am Scout-Topf eines Creators (0..1). */
export function stakeShare(c: Earner, w: number): number {
  if (w <= 0) return 0;
  return w / (w + communityWeight(c));
}

// ---- Demo-Simulation -------------------------------------------------------------
// Ohne Backend gibt es keine anderen Nutzer. Damit das Verdienen im Prototyp sichtbar
// wird, simulieren wir deren Ausgaben. Im echten Betrieb ersetzt das Server-Ledger
// diese drei Funktionen durch echte Buchungen.

/** Simulierte bezahlte Sparks pro Stunde, die andere Fans für diesen Creator ausgeben. */
export const sparkRate = (c: Earner) => 5 + c.momentum * 0.5;
/** Simuliertes Gesamtgewicht aller anderen Scouts dieses Creators. */
export const communityWeight = (c: Earner) => c.hype24h * 3;
/** Simulierte bezahlte Sparks pro Stunde, die ein eingeladener Freund ausgibt. */
export const INVITEE_RATE = 2;

const hours = (from: number, to: number) => Math.max(0, to - from) / 3_600_000;

export function scoutAccrued(c: Earner, s: Stake, now: number): number {
  return splitCents(sparkRate(c) * hours(s.since, now)).scouts * stakeShare(c, s.w);
}
export function creatorAccrued(c: Earner, since: number, now: number): number {
  return splitCents(sparkRate(c) * hours(since, now)).creator;
}
export function circleAccrued(inviteTimes: number[], now: number): number {
  return inviteTimes.reduce((sum, t) => sum + splitCents(INVITEE_RATE * hours(t, now)).inviter, 0);
}

export function eur(cents: number, digits = 2): string {
  return (cents / 100).toFixed(digits).replace('.', ',') + ' €';
}

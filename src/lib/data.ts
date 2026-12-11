export type Platform = 'Twitch' | 'YouTube' | 'Kick' | 'TikTok';
export type League = 'Rookie' | 'Rising' | 'Pro' | 'Icon';

export type Creator = {
  id: string;
  name: string;
  handle: string;
  platform: Platform;
  category: string;
  lang: 'DE' | 'EN';
  followers: number;
  hype24h: number;
  hypePrev24h: number;
  live: boolean;
  viewers: number;
  streakDays: number;
  founderNo: number;
  verified: boolean;
  bio: string;
  hue: number;
  isMe?: boolean;
};

export const PLATFORMS: Platform[] = ['Twitch', 'YouTube', 'Kick', 'TikTok'];
export const CATEGORIES = ['Gaming', 'Just Chatting', 'IRL', 'Musik', 'Fitness', 'Kochen', 'Art', 'Tech'];
export const LEAGUES: League[] = ['Rookie', 'Rising', 'Pro', 'Icon'];

// Frei erfundene Demo-Creator – werden später durch echte Profile aus dem Backend ersetzt.
const NAMES = [
  'NovaRay', 'Kiyomi', 'DerFuchs', 'LunaByte', 'Maxxon', 'Pixelina', 'TurboTim', 'Seraphine', 'Brokkoli', 'ZenoLive',
  'MiraMoon', 'Kaltstart', 'VibeViktor', 'Yuna', 'Grindhaus', 'Fenja', 'OkayOskar', 'Nachtwerk', 'Cleo', 'Bassbert',
  'Elif', 'Rakete', 'SoftSina', 'Jannik', 'Wolke7', 'Tariq', 'Mochi', 'Henrike', 'Dario', 'Glitchi',
  'Leonie', 'Samu', 'Kettenhund', 'Ayla', 'Finn', 'Oda',
];

const BIOS = [
  'Jeden Abend live. Community first.',
  'Chaos, Kaffee und gute Laune.',
  'Kleine Bühne, große Träume.',
  'Ranked Grind & ehrliche Gespräche.',
  'Kochen, quatschen, eskalieren.',
  'Von 0 auf Bühne – begleite die Reise.',
];

/** Kleiner deterministischer Zufallsgenerator, damit die Demo-Daten stabil bleiben. */
function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

export const SEED_CREATORS: Creator[] = NAMES.map((name, i) => {
  const r = rng(i * 97 + 13);
  const tier = i % 4; // sorgt für gleichmäßig gefüllte Ligen
  const followers = Math.round([800 + r() * 8000, 12000 + r() * 80000, 120000 + r() * 800000, 1200000 + r() * 4000000][tier]);
  const base = Math.pow(followers, 0.55);
  const heat = 0.3 + r() * 2.2;
  const hype24h = Math.round(base * heat);
  const hypePrev24h = Math.round(base * (0.3 + r() * 1.6));
  const live = r() > 0.6;
  return {
    id: `c${i + 1}`,
    name,
    handle: name.toLowerCase(),
    platform: PLATFORMS[Math.floor(r() * PLATFORMS.length)],
    category: CATEGORIES[Math.floor(r() * CATEGORIES.length)],
    lang: r() > 0.25 ? 'DE' : 'EN',
    followers,
    hype24h,
    hypePrev24h,
    live,
    viewers: live ? Math.round(followers * (0.005 + r() * 0.03)) : 0,
    streakDays: Math.floor(r() * 40),
    founderNo: 1 + Math.floor(r() * 990),
    verified: tier >= 2 || r() > 0.7,
    bio: BIOS[Math.floor(r() * BIOS.length)],
    hue: Math.floor(r() * 360),
  };
});

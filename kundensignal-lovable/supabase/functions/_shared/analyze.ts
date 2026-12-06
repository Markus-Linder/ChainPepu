// Pure website analysis: decides how urgently a business needs a new website.
// Shared by the edge function (Deno) and the tests (Vitest), so it must not use Deno or DOM APIs.

export const AI_BOTS = ["GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-SearchBot", "PerplexityBot", "Google-Extended"];
const FREE_BUILDERS = /\.(jimdo(site)?|wixsite|webnode|site123|jimdofree|business\.site|wordpress)\.(com|de|me)/i;

export interface PageFacts {
  finalUrl: string;
  html: string;
  /** Load time in milliseconds. */
  ms: number;
  /** Contents of robots.txt ("" if missing). */
  robots: string;
  /** Whether a real llms.txt exists. */
  llms: boolean;
  httpsWorks: boolean;
}

export interface Analysis {
  score: number;
  findings: string[];
}

export function analyze({ finalUrl, html, ms, robots, llms, httpsWorks }: PageFacts, now = new Date()): Analysis {
  const findings: string[] = [];
  let score = 0;
  const add = (points: number, text: string) => {
    score += points;
    findings.push(text);
  };
  const lower = html.toLowerCase();
  const year = now.getFullYear();

  if (!httpsWorks) add(25, "Keine sichere Verbindung (Browser zeigt „Nicht sicher“)");
  if (!/<meta[^>]+name=["']viewport/i.test(html)) add(25, "Nicht für Handys optimiert");
  if (ms > 3000) add(10, `Lädt langsam (${(ms / 1000).toFixed(1)} s)`);
  const years = [...html.matchAll(/(?:©|&copy;|copyright)\s*(?:\d{4}\s*[-–]\s*)?((?:19|20)\d{2})/gi)].map((m) => Number(m[1]));
  const latest = years.length ? Math.max(...years) : null;
  if (latest && latest <= year - 3) add(15, `Seit Jahren nicht gepflegt (© ${latest})`);
  if (!/impressum/i.test(lower)) add(15, "Kein Impressum gefunden (Abmahnrisiko)");
  if (!/datenschutz|privacy/i.test(lower)) add(10, "Keine Datenschutzerklärung gefunden (Abmahnrisiko)");
  if (FREE_BUILDERS.test(finalUrl)) add(10, "Kostenloser Baukasten mit fremder Adresse");
  if (/<table[^>]+width=|<font\b|<marquee|<frameset|\.swf/i.test(html)) add(10, "Veraltete Technik (sieht nach 2000er-Jahren aus)");

  // AI visibility
  const ldBlocks = [...html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]);
  const hasLocalBusiness = ldBlocks.some((b) =>
    /LocalBusiness|Organization|Restaurant|Store|Service|Business|Contractor|Electrician|Plumber|Locksmith|Painter|Salon|Dentist|Physician|Bakery|Cafe|Bar|Hotel|AutoRepair|Shop/i.test(b)
  );
  if (!hasLocalBusiness) add(10, "Keine strukturierten Daten – KI-Assistenten und Google verstehen den Betrieb schlecht");
  const blocked = AI_BOTS.filter((bot) => new RegExp(`user-agent:\\s*${bot}[\\s\\S]*?disallow:\\s*/\\s`, "i").test(`${robots}\n`));
  if (blocked.length) add(10, `Sperrt KI-Suchen aus (${blocked.join(", ")})`);
  if (!llms) add(5, "Keine llms.txt (Kurzinfo für KI-Systeme)");
  const title = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "").trim();
  if (!title || title.length < 10) add(5, "Fehlender oder nichtssagender Seitentitel");
  if (!/<meta[^>]+name=["']description/i.test(html)) add(5, "Keine Beschreibung für Suchergebnisse");

  return { score, findings };
}

/** Rejects addresses that must never be fetched from the server (localhost, private networks). */
export function isPrivateAddress(ip: string): boolean {
  const v = ip.toLowerCase().replace(/^\[|\]$/g, "");
  if (v === "::1" || v === "::" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe80")) return true;
  const mapped = v.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  const v4 = mapped ? mapped[1] : v;
  const m = v4.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (!m) return false;
  const [a, b] = [Number(m[1]), Number(m[2])];
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
}

// Checks the websites of a list of businesses and ranks who needs a new website most.
// Usage: node tools/check-websites.js leads/augsburg.csv
// Input CSV (comma or semicolon): name,branche,adresse,telefon,website  (website may be empty)
// Output: <input>.ergebnis.csv and <input>.ergebnis.json, sorted by score (highest = best prospect).
import fs from 'node:fs';
import path from 'node:path';

const AI_BOTS = ['GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-SearchBot', 'PerplexityBot', 'Google-Extended'];
const FREE_BUILDERS = /\.(jimdo(site)?|wixsite|webnode|site123|jimdofree|business\.site|wordpress)\.(com|de|me)/i;

export function parseCsv(text) {
  const sep = text.split('\n')[0].includes(';') ? ';' : ',';
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === sep) { row.push(cell.trim()); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell.trim()); cell = '';
      if (row.some(Boolean)) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell.trim());
  if (row.some(Boolean)) rows.push(row);
  const [header, ...data] = rows;
  const keys = header.map((h) => h.toLowerCase());
  return data.map((r) => Object.fromEntries(keys.map((k, i) => [k, r[i] ?? ''])));
}

const toCsv = (rows, cols) =>
  [cols.join(';'), ...rows.map((r) => cols.map((c) => `"${String(r[c] ?? '').replace(/"/g, '""')}"`).join(';'))].join('\n');

async function get(url, timeoutMs = 15000) {
  const started = Date.now();
  const res = await fetch(url, {
    redirect: 'follow',
    signal: AbortSignal.timeout(timeoutMs),
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; website-check/1.0)' },
  });
  const body = await res.text();
  return { status: res.status, url: res.url, body, ms: Date.now() - started };
}

// Pure analysis of a fetched page, separated for testing.
export function analyze({ finalUrl, html, ms, robots, llms, httpsWorks }) {
  const findings = [];
  let score = 0;
  const add = (points, text) => { score += points; findings.push(text); };
  const lower = html.toLowerCase();
  const year = new Date().getFullYear();

  if (!httpsWorks) add(25, 'Keine sichere Verbindung (Browser zeigt „Nicht sicher“)');
  if (!/<meta[^>]+name=["']viewport/i.test(html)) add(25, 'Nicht für Handys optimiert');
  if (ms > 3000) add(10, `Lädt langsam (${(ms / 1000).toFixed(1)} s)`);
  const years = [...html.matchAll(/(?:©|&copy;|copyright)\s*(?:\d{4}\s*[-–]\s*)?((?:19|20)\d{2})/gi)].map((m) => Number(m[1]));
  const latest = years.length ? Math.max(...years) : null;
  if (latest && latest <= year - 3) add(15, `Seit Jahren nicht gepflegt (© ${latest})`);
  if (!/impressum/i.test(lower)) add(15, 'Kein Impressum gefunden (Abmahnrisiko)');
  if (!/datenschutz|privacy/i.test(lower)) add(10, 'Keine Datenschutzerklärung gefunden (Abmahnrisiko)');
  if (FREE_BUILDERS.test(finalUrl)) add(10, 'Kostenloser Baukasten mit fremder Adresse');
  if (/<table[^>]+width=|<font\b|<marquee|<frameset|\.swf/i.test(html)) add(10, 'Veraltete Technik (sieht nach 2000er-Jahren aus)');

  // AI visibility
  const ldBlocks = [...html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]);
  const hasLocalBusiness = ldBlocks.some((b) => /LocalBusiness|Organization|Restaurant|Store|Service|Business|Contractor|Electrician|Plumber|Locksmith|Painter|Salon|Dentist|Physician|Bakery|Cafe|Bar|Hotel|AutoRepair|Shop/i.test(b));
  if (!hasLocalBusiness) add(10, 'Keine strukturierten Daten – KI-Assistenten und Google verstehen den Betrieb schlecht');
  const blocked = AI_BOTS.filter((bot) => new RegExp(`user-agent:\\s*${bot}[\\s\\S]*?disallow:\\s*/\\s`, 'i').test(`${robots}\n`));
  if (blocked.length) add(10, `Sperrt KI-Suchen aus (${blocked.join(', ')})`);
  if (!llms) add(5, 'Keine llms.txt (Kurzinfo für KI-Systeme)');
  const title = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '').trim();
  if (!title || title.length < 10) add(5, 'Fehlender oder nichtssagender Seitentitel');
  if (!/<meta[^>]+name=["']description/i.test(html)) add(5, 'Keine Beschreibung für Suchergebnisse');

  return { score, findings };
}

async function checkBusiness(b) {
  let site = (b.website || '').trim();
  if (!site) return { ...b, score: 100, ergebnis: 'Keine Website – bester Kandidat', ladezeit_s: '' };
  if (!/^https?:\/\//i.test(site)) site = `https://${site}`;
  let page;
  let httpsWorks = true;
  try {
    page = await get(site.replace(/^http:/i, 'https:'));
    // A server error on https (or a proxy answering 503 for a failed TLS connection) → try plain http.
    if (page.status >= 500) throw new Error(`https ${page.status}`);
  } catch {
    httpsWorks = false;
    try {
      page = await get(site.replace(/^https:/i, 'http:'));
    } catch (err) {
      return { ...b, score: 90, ergebnis: `Website nicht erreichbar (${err.cause?.code ?? err.name})`, ladezeit_s: '' };
    }
  }
  if (page.status >= 400) return { ...b, score: 90, ergebnis: `Website defekt (Fehler ${page.status})`, ladezeit_s: '' };
  if (!page.url.startsWith('https:')) httpsWorks = false;
  const origin = new URL(page.url).origin;
  const robots = await get(`${origin}/robots.txt`, 8000).then((r) => (r.status < 400 ? r.body : '')).catch(() => '');
  const llms = await get(`${origin}/llms.txt`, 8000).then((r) => r.status < 400 && !/<html/i.test(r.body)).catch(() => false);
  const { score, findings } = analyze({ finalUrl: page.url, html: page.body, ms: page.ms, robots, llms, httpsWorks });
  return { ...b, website: page.url, score, ergebnis: findings.join(' | ') || 'Website in gutem Zustand', ladezeit_s: (page.ms / 1000).toFixed(1) };
}

async function main() {
  const input = process.argv[2];
  if (!input) {
    console.error('Usage: node tools/check-websites.js leads/<datei>.csv');
    process.exit(1);
  }
  const businesses = parseCsv(fs.readFileSync(input, 'utf8'));
  const results = [];
  const queue = [...businesses];
  // A few checks in parallel, politely.
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (queue.length) {
      const b = queue.shift();
      const r = await checkBusiness(b);
      console.log(`${String(r.score).padStart(3)}  ${b.name}  –  ${r.ergebnis}`);
      results.push(r);
    }
  }));
  results.sort((a, b) => b.score - a.score);
  const base = input.replace(/\.csv$/i, '');
  const known = ['score', 'name', 'branche', 'bundesland', 'ansprechpartner', 'strasse', 'plz_ort', 'adresse', 'telefon', 'website', 'quelle', 'ladezeit_s', 'ergebnis'];
  const cols = known.filter((c) => results.some((r) => r[c] !== undefined));
  fs.writeFileSync(`${base}.ergebnis.csv`, `﻿${toCsv(results, cols)}`);
  fs.writeFileSync(`${base}.ergebnis.json`, JSON.stringify(results, null, 2));
  console.log(`\n${results.length} Betriebe geprüft → ${path.basename(base)}.ergebnis.csv`);
}

if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) main();

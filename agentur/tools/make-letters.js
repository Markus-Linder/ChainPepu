// Creates one personal letter (PDF, DIN A4, window envelope DIN 5008 Form B) per business,
// with a screenshot of its draft website and a QR code to it.
// Usage: node tools/make-letters.js leads/briefe.csv
// CSV columns: firma,ansprechpartner,strasse,plz_ort,slug,paket,befund
//   slug    = folder under site/previews/ (the draft)
//   befund  = short finding about the current website, e.g. "Ihre Seite ist auf dem Handy kaum lesbar"
// Output: briefe/<slug>.pdf  – upload to an online letter service (e.g. Pingen, LetterXpress) to print and post.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import QRCode from 'qrcode';
import { parseCsv } from './check-websites.js';
import { startServer } from './serve.js';

const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'site', 'config.json'), 'utf8'));
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const eur = (n) => new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(n);

export function letterHtml(b, { qrSvg, screenshot, previewUrl }) {
  const pkg = cfg.packages.find((p) => p.id === (b.paket || 'website')) ?? cfg.packages[0];
  const what = pkg.id === 'app' ? 'eine eigene App' : pkg.id === 'kombi' ? 'eine neue Website und eine eigene App' : 'eine neue Website';
  const greeting = b.ansprechpartner ? `Guten Tag ${esc(b.ansprechpartner)},` : 'Sehr geehrte Damen und Herren,';
  const date = new Date().toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' });
  return `<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><style>
    @page { size: A4; margin: 0; }
    body { margin: 0; font: 10pt/1.42 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; color: #121217; }
    .page { position: relative; overflow: hidden; width: 210mm; height: 297mm; padding: 0 20mm 0 25mm; box-sizing: border-box; }
    .brand { position: absolute; top: 14mm; right: 20mm; text-align: right; font-size: 8.5pt; color: #646470; }
    .brand b { display: block; font-size: 16pt; color: #121217; letter-spacing: -.02em; }
    .brand b i { display: inline-block; width: 8px; height: 8px; border-radius: 50%; background: #ff5c35; margin-left: 3px; }
    .sender { position: absolute; top: 45mm; left: 25mm; font-size: 7pt; color: #646470; }
    .address { position: absolute; top: 50mm; left: 25mm; width: 85mm; height: 40mm; font-size: 11pt; }
    .date { position: absolute; top: 92mm; right: 20mm; }
    .body { position: absolute; top: 99mm; left: 25mm; right: 20mm; }
    h1 { font-size: 14pt; margin: 0 0 3mm; letter-spacing: -.01em; }
    .show { display: grid; grid-template-columns: 1fr 36mm; gap: 6mm; align-items: center; margin: 3mm 0; }
    .show img.shot { width: 100%; max-height: 62mm; object-fit: cover; object-position: top; border-radius: 3mm; box-shadow: 0 2mm 6mm rgba(0,0,0,.18); }
    .qr { text-align: center; font-size: 8pt; color: #646470; }
    .qr svg { width: 32mm; height: 32mm; }
    .url { font-family: ui-monospace, monospace; font-size: 8pt; word-break: break-all; }
    p { margin: 0 0 2.2mm; }
    .finding { border-left: 1mm solid #ff5c35; padding: 1mm 0 1mm 4mm; margin: 3mm 0; }
    .foot { position: absolute; bottom: 10mm; left: 25mm; right: 20mm; font-size: 7pt; color: #8a8a96; border-top: .2mm solid #ddd; padding-top: 2mm; }
  </style></head><body><div class="page">
    <div class="brand"><b>${esc(cfg.agencyName)}<i></i></b>${esc(cfg.domain)}<br>${esc(cfg.phone)}<br>${esc(cfg.email)}</div>
    <div class="sender">${esc(cfg.agencyName)} · ${esc(cfg.street)} · ${esc(cfg.city)}</div>
    <div class="address">${esc(b.firma)}<br>${b.ansprechpartner ? `${esc(b.ansprechpartner)}<br>` : ''}${esc(b.strasse)}<br>${esc(b.plz_ort)}</div>
    <div class="date">${date}</div>
    <div class="body">
      <h1>Wir haben ${what} für ${esc(b.firma)} gebaut.</h1>
      <p>${greeting}</p>
      <p>wir sind ${esc(cfg.agencyName)} und gestalten Websites und Apps für Betriebe wie Ihren. Statt Ihnen ein Angebot zu schicken, haben wir einfach losgelegt: Für ${esc(b.firma)} gibt es jetzt einen <b>fertigen, kostenlosen Entwurf</b> – exklusiv für Sie gestaltet.</p>
      ${b.befund ? `<div class="finding">Uns ist aufgefallen: ${esc(b.befund)}</div>` : ''}
      <div class="show">${screenshot ? `<img class="shot" src="data:image/png;base64,${screenshot}">` : '<div></div>'}
        <div class="qr">${qrSvg}<br>Mit dem Handy scannen<br><span class="url">${esc(previewUrl)}</span></div></div>
      <p>Der Entwurf ist so gebaut, dass Google und KI-Assistenten wie ChatGPT, Gemini und Claude Ihren Betrieb verstehen und empfehlen können. Gefällt er Ihnen, übernehmen Sie ihn direkt auf der Seite – ab ${eur(pkg.setupPrice)} einmalig, wir bauen dann Ihre echten Fotos und Texte ein. Gefällt er Ihnen nicht, passiert nichts: Der Entwurf wird nach ${cfg.previewDays} Tagen gelöscht.</p>
      <p>Fragen? Rufen Sie mich gern an: ${esc(cfg.phone)}.</p>
      <p>Mit freundlichen Grüßen<br><br>${esc(cfg.owner)}<br>${esc(cfg.agencyName)}</p>
    </div>
    <div class="foot">Ihre Adresse stammt aus öffentlich zugänglichen Quellen (Branchenverzeichnisse, Online-Karten). Sie können der Nutzung Ihrer Daten für Werbung jederzeit widersprechen – eine kurze Nachricht an ${esc(cfg.email)} genügt. Details: ${esc(cfg.baseUrl)}/datenschutz.html</div>
  </div></body></html>`;
}

async function main() {
  const input = process.argv[2];
  if (!input) { console.error('Usage: node tools/make-letters.js leads/briefe.csv'); process.exit(1); }
  const rows = parseCsv(fs.readFileSync(input, 'utf8'));
  const { chromium } = require('playwright');
  const server = await startServer(0);
  const local = `http://localhost:${server.address().port}`;
  const browser = await chromium.launch();
  fs.mkdirSync(path.join(ROOT, 'briefe'), { recursive: true });
  try {
    for (const b of rows) {
      if (!fs.existsSync(path.join(ROOT, 'site', 'previews', b.slug, 'index.html'))) {
        console.warn(`⚠ Kein Entwurf unter site/previews/${b.slug}/ – übersprungen (${b.firma})`);
        continue;
      }
      const previewUrl = `${cfg.baseUrl}/previews/${b.slug}/`;
      const shotPage = await browser.newPage({ viewport: { width: 1280, height: 800 } });
      await shotPage.goto(`${local}/previews/${b.slug}/`, { waitUntil: 'networkidle' });
      await shotPage.waitForTimeout(3500); // let intro animations finish
      await shotPage.addStyleTag({ content: '.wv-bar{display:none!important}' });
      const screenshot = (await shotPage.screenshot({ type: 'png' })).toString('base64');
      await shotPage.close();
      const qrSvg = await QRCode.toString(previewUrl, { type: 'svg', margin: 0, errorCorrectionLevel: 'M' });
      const page = await browser.newPage();
      await page.setContent(letterHtml(b, { qrSvg, screenshot, previewUrl }), { waitUntil: 'load' });
      const out = path.join(ROOT, 'briefe', `${b.slug}.pdf`);
      await page.pdf({ path: out, format: 'A4', printBackground: true });
      await page.close();
      console.log(`✓ ${b.firma} → briefe/${b.slug}.pdf`);
    }
  } finally {
    await browser.close();
    server.close();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();

import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze, parseCsv } from './check-websites.js';

test('parses comma and semicolon CSV with quotes', () => {
  const rows = parseCsv('name;branche;website\n"Huber; Söhne";Dachdecker;huber.de\nSalon Anna;Friseur;\n');
  assert.equal(rows.length, 2);
  assert.equal(rows[0].name, 'Huber; Söhne');
  assert.equal(rows[1].website, '');
});

test('old, insecure page without AI signals scores high', () => {
  const html = '<html><head><title>Home</title></head><body><font>Willkommen</font> © 2015</body></html>';
  const r = analyze({ finalUrl: 'http://x.jimdofree.com', html, ms: 4200, robots: 'User-agent: GPTBot\nDisallow: /\n', llms: false, httpsWorks: false });
  assert.ok(r.score >= 120, String(r.score));
  assert.ok(r.findings.some((f) => f.includes('Handys')));
  assert.ok(r.findings.some((f) => f.includes('GPTBot')));
});

test('modern page with structured data scores low', () => {
  const html = `<html><head><title>Dachdecker Huber in Augsburg</title><meta name="viewport" content="width=device-width">
    <meta name="description" content="x"><script type="application/ld+json">{"@type":"RoofingContractor","@context":"https://schema.org","additionalType":"LocalBusiness"}</script></head>
    <body><a href="/impressum">Impressum</a><a href="/datenschutz">Datenschutz</a> © ${new Date().getFullYear()}</body></html>`;
  const r = analyze({ finalUrl: 'https://huber.de', html, ms: 800, robots: '', llms: true, httpsWorks: true });
  assert.equal(r.score, 0, r.findings.join(', '));
});

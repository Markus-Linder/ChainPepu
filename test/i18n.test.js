import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { BUILDINGS, CITIES, GOODS, VEHICLES } from '../src/config.js';

const load = (lang) => JSON.parse(fs.readFileSync(new URL(`../public/i18n/${lang}.json`, import.meta.url)));
const keys = (o, prefix = '') => Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' ? keys(v, `${prefix}${k}.`) : [`${prefix}${k}`]));

test('every language has the same keys as English', () => {
  const en = new Set(keys(load('en')));
  for (const lang of fs.readdirSync(new URL('../public/i18n/', import.meta.url)).map((f) => f.replace('.json', ''))) {
    assert.deepEqual(new Set(keys(load(lang))), en, lang);
  }
});

test('all game content and error codes are translated', () => {
  const en = load('en');
  for (const g of Object.keys(GOODS)) assert.ok(en.goods[g], g);
  for (const b of Object.keys(BUILDINGS)) assert.ok(en.buildings[b], b);
  for (const v of Object.keys(VEHICLES)) assert.ok(en.vehicles[v], v);
  for (const c of CITIES) assert.ok(en.cities[c.id], c.id);
  const src = fs.readFileSync(new URL('../src/game.js', import.meta.url), 'utf8') + fs.readFileSync(new URL('../src/server.js', import.meta.url), 'utf8');
  const codes = new Set([...src.matchAll(/GameError\('(\w+)'/g)].map((m) => m[1]));
  codes.delete('forbidden');
  for (const code of codes) assert.ok(en.errors[code], `missing error text: ${code}`);
});

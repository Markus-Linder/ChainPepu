import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { Game } from '../src/game.js';
import { createApp } from '../src/server.js';

test('HTTP API: register, session cookie, buy plot, translated error codes', async () => {
  const server = createApp(new Game(openDb(':memory:'))).listen(0);
  const base = `http://localhost:${server.address().port}/api`;
  try {
    const reg = await fetch(`${base}/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'tester', password: 'password1', company: 'Test Co' }),
    });
    assert.equal(reg.status, 200);
    const cookie = reg.headers.get('set-cookie').split(';')[0];
    assert.match(reg.headers.get('set-cookie'), /HttpOnly/i);

    assert.equal((await fetch(`${base}/me`)).status, 401);
    const me = await (await fetch(`${base}/me`, { headers: { cookie } })).json();
    assert.equal(me.player.company, 'Test Co');

    const world = await (await fetch(`${base}/world`)).json();
    const farm = world.plots.find((p) => p.type === 'farmland');
    const ok = await fetch(`${base}/plots/${farm.id}/buy`, { method: 'POST', headers: { cookie } });
    assert.equal(ok.status, 200);
    const again = await fetch(`${base}/plots/${farm.id}/buy`, { method: 'POST', headers: { cookie } });
    assert.equal(again.status, 400);
    assert.equal((await again.json()).error, 'plot_taken');

    const stats = await fetch(`${base}/admin/stats`);
    assert.equal(stats.status, 400);
  } finally {
    server.close();
  }
});

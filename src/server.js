import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BUILDINGS, CITIES, GOODS, MAP_HEIGHT, MAP_WIDTH, PLATFORM_FEE_BPS, START_BALANCE, TIME_SCALE, VEHICLES } from './config.js';
import { openDb } from './db.js';
import { Game, GameError } from './game.js';

export function createApp(game) {
  const app = express();
  const here = path.dirname(fileURLToPath(import.meta.url));
  app.use(express.json({ limit: '20kb' }));
  app.use(express.static(path.join(here, '..', 'public')));

  const tokenOf = (req) => {
    const header = req.get('authorization') ?? '';
    if (header.startsWith('Bearer ')) return header.slice(7);
    const cookie = (req.get('cookie') ?? '').split(';').map((c) => c.trim()).find((c) => c.startsWith('cp_session='));
    return cookie ? decodeURIComponent(cookie.slice('cp_session='.length)) : null;
  };

  // Wraps a handler: settles finished jobs/trips first, maps GameError to 400 with a translatable code.
  const handle = (fn, { auth = true } = {}) => (req, res) => {
    try {
      game.settle();
      let player = null;
      if (auth) {
        player = game.playerByToken(tokenOf(req));
        if (!player) return res.status(401).json({ error: 'not_logged_in' });
      }
      const result = fn(req, player, res);
      if (!res.headersSent) res.json(result ?? { ok: true });
    } catch (err) {
      if (err instanceof GameError) return res.status(400).json({ error: err.code, params: err.params });
      console.error(err);
      res.status(500).json({ error: 'server_error' });
    }
  };

  const setSession = (res, token) =>
    res.cookie?.('cp_session', token, { httpOnly: true, sameSite: 'lax', maxAge: 30 * 24 * 3600 * 1000 });

  app.get('/api/config', handle(() => ({
    goods: GOODS,
    buildings: BUILDINGS,
    vehicles: VEHICLES,
    cities: CITIES,
    map: { width: MAP_WIDTH, height: MAP_HEIGHT },
    feeBps: PLATFORM_FEE_BPS,
    startBalance: START_BALANCE,
    timeScale: TIME_SCALE,
  }), { auth: false }));

  app.post('/api/register', handle((req, _p, res) => {
    const { username, password, company } = req.body ?? {};
    game.register(username, password, company);
    const token = game.login(username, password);
    setSession(res, token);
    return { token };
  }, { auth: false }));

  app.post('/api/login', handle((req, _p, res) => {
    const token = game.login(req.body?.username, req.body?.password);
    setSession(res, token);
    return { token };
  }, { auth: false }));

  app.post('/api/logout', handle((req, _p, res) => {
    game.logout(tokenOf(req));
    res.clearCookie('cp_session');
  }, { auth: false }));

  app.get('/api/world', handle(() => game.world(), { auth: false }));
  app.get('/api/leaderboard', handle(() => game.leaderboard(), { auth: false }));
  app.get('/api/market', handle(() => game.market(), { auth: false }));
  app.get('/api/freight', handle(() => game.freight(), { auth: false }));
  app.get('/api/me', handle((_req, p) => game.state(p.id)));

  app.post('/api/plots/:id/buy', handle((req, p) => game.buyPlot(p.id, req.params.id)));
  app.post('/api/plots/:id/build', handle((req, p) => game.build(p.id, req.params.id, req.body?.building)));
  app.post('/api/plots/:id/produce', handle((req, p) => game.produce(p.id, req.params.id)));
  app.post('/api/plots/:id/vehicles', handle((req, p) => game.buyVehicle(p.id, req.params.id, req.body?.type)));

  app.post('/api/transport', handle((req, p) => ({ arriveAt: game.transport(p.id, req.body ?? {}) })));

  app.post('/api/market', handle((req, p) => ({ id: game.createSellOrder(p.id, req.body ?? {}) })));
  app.post('/api/market/:id/buy', handle((req, p) => game.buyFromOrder(p.id, req.params.id, req.body?.qty)));
  app.post('/api/market/:id/cancel', handle((req, p) => game.cancelOrder(p.id, req.params.id)));

  app.post('/api/freight', handle((req, p) => ({ id: game.postFreight(p.id, req.body ?? {}) })));
  app.post('/api/freight/:id/accept', handle((req, p) => ({ arriveAt: game.acceptFreight(p.id, req.params.id, req.body?.vehicleId) })));
  app.post('/api/freight/:id/cancel', handle((req, p) => game.cancelFreight(p.id, req.params.id)));

  app.post('/api/city/sell', handle((req, p) => ({ revenue: game.sellToCity(p.id, req.body ?? {}) })));

  // Platform revenue overview. Protected by ADMIN_TOKEN.
  app.get('/api/admin/stats', handle((req) => {
    if (!process.env.ADMIN_TOKEN || req.get('x-admin-token') !== process.env.ADMIN_TOKEN) throw new GameError('forbidden');
    return game.platformStats();
  }, { auth: false }));

  return app;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const game = new Game(openDb());
  setInterval(() => {
    try {
      game.settle();
    } catch (err) {
      console.error('settle failed', err);
    }
  }, 2000);
  const port = Number(process.env.PORT ?? 3000);
  createApp(game).listen(port, () => console.log(`ChainPepu running on http://localhost:${port} (TIME_SCALE=${TIME_SCALE})`));
}

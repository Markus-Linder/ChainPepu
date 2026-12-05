import crypto from 'node:crypto';
import {
  BUILDINGS,
  CITIES,
  CITY_DEMAND,
  DEMAND_WINDOW,
  GOODS,
  MIN_PRICE_FACTOR,
  PLATFORM_FEE_BPS,
  START_BALANCE,
  VEHICLES,
  scaled,
} from './config.js';

// Errors carry a code that the client translates (see public/i18n/*.json -> "errors").
export class GameError extends Error {
  constructor(code, params = {}) {
    super(code);
    this.code = code;
    this.params = params;
  }
}

const nowSeconds = () => Math.floor(Date.now() / 1000);

export const fee = (amount) => Math.floor((amount * PLATFORM_FEE_BPS) / 10_000);

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(password, salt, 32).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  const [salt, hash] = stored.split(':');
  const candidate = crypto.scryptSync(password, salt, 32);
  return crypto.timingSafeEqual(candidate, Buffer.from(hash, 'hex'));
}

function positiveInt(value, code = 'invalid_quantity') {
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) throw new GameError(code);
  return n;
}

export class Game {
  constructor(db, clock = nowSeconds) {
    this.db = db;
    this.now = clock;
  }

  // ---------- helpers ----------

  tx(fn) {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      this.db.exec('COMMIT');
      return result;
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  get(sql, ...args) {
    return this.db.prepare(sql).get(...args);
  }

  all(sql, ...args) {
    return this.db.prepare(sql).all(...args);
  }

  run(sql, ...args) {
    return this.db.prepare(sql).run(...args);
  }

  // amount > 0 credits, amount < 0 debits. playerId null = platform account.
  money(playerId, amount, kind, memo = null) {
    if (playerId !== null) {
      const p = this.get('SELECT balance FROM players WHERE id = ?', playerId);
      if (amount < 0 && p.balance + amount < 0) throw new GameError('not_enough_money');
      this.run('UPDATE players SET balance = balance + ? WHERE id = ?', amount, playerId);
    }
    this.run(
      'INSERT INTO ledger (player_id, amount, kind, memo, at) VALUES (?, ?, ?, ?, ?)',
      playerId,
      amount,
      kind,
      memo,
      this.now(),
    );
  }

  stock(playerId, plotId, good) {
    return this.get('SELECT qty FROM inventory WHERE player_id = ? AND plot_id = ? AND good = ?', playerId, plotId, good)?.qty ?? 0;
  }

  addGoods(playerId, plotId, good, qty) {
    if (!GOODS[good]) throw new GameError('unknown_good');
    if (qty < 0 && this.stock(playerId, plotId, good) + qty < 0) throw new GameError('not_enough_goods', { good });
    this.run(
      `INSERT INTO inventory (player_id, plot_id, good, qty) VALUES (?, ?, ?, ?)
       ON CONFLICT (player_id, plot_id, good) DO UPDATE SET qty = qty + excluded.qty`,
      playerId,
      plotId,
      good,
      qty,
    );
    this.run('DELETE FROM inventory WHERE qty = 0');
  }

  plot(plotId) {
    const p = this.get('SELECT * FROM plots WHERE id = ?', Number(plotId));
    if (!p) throw new GameError('unknown_plot');
    return p;
  }

  ownPlot(playerId, plotId) {
    const p = this.plot(plotId);
    if (p.owner_id !== playerId) throw new GameError('not_your_plot');
    return p;
  }

  // A delivery destination: one of your own plots or a city market.
  destination(playerId, plotId) {
    const p = this.plot(plotId);
    if (p.type !== 'market' && p.owner_id !== playerId) throw new GameError('invalid_destination');
    return p;
  }

  static distance(a, b) {
    return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
  }

  // ---------- accounts ----------

  register(username, password, company) {
    username = String(username ?? '').trim();
    company = String(company ?? '').trim();
    if (!/^[\p{L}\p{N}_.-]{3,20}$/u.test(username)) throw new GameError('invalid_username');
    if (String(password ?? '').length < 8) throw new GameError('password_too_short');
    if (company.length < 2 || company.length > 40) throw new GameError('invalid_company');
    if (this.get('SELECT id FROM players WHERE username = ?', username)) throw new GameError('username_taken');
    return this.tx(() => {
      const { lastInsertRowid } = this.run(
        'INSERT INTO players (username, password_hash, company, balance, created_at) VALUES (?, ?, ?, 0, ?)',
        username,
        hashPassword(password),
        company,
        this.now(),
      );
      const id = Number(lastInsertRowid);
      this.money(id, START_BALANCE, 'start_capital');
      return id;
    });
  }

  login(username, password) {
    const p = this.get('SELECT * FROM players WHERE username = ?', String(username ?? '').trim());
    if (!p || !verifyPassword(String(password ?? ''), p.password_hash)) throw new GameError('invalid_login');
    const token = crypto.randomBytes(24).toString('hex');
    this.run('INSERT INTO sessions (token, player_id, created_at) VALUES (?, ?, ?)', token, p.id, this.now());
    return token;
  }

  logout(token) {
    this.run('DELETE FROM sessions WHERE token = ?', token);
  }

  playerByToken(token) {
    if (!token) return null;
    return this.get(
      'SELECT p.id, p.username, p.company, p.balance, p.prestige FROM sessions s JOIN players p ON p.id = s.player_id WHERE s.token = ?',
      token,
    );
  }

  // ---------- time ----------

  // Resolves everything that has finished by now. Idempotent; called before every request and on a timer.
  settle() {
    const now = this.now();
    this.tx(() => {
      for (const job of this.all('SELECT * FROM production_jobs WHERE finished = 0 AND done_at <= ?', now)) {
        for (const [good, qty] of Object.entries(JSON.parse(job.outputs))) this.addGoods(job.player_id, job.plot_id, good, qty);
        this.run('UPDATE production_jobs SET finished = 1 WHERE id = ?', job.id);
      }
      for (const trip of this.all('SELECT * FROM trips WHERE arrived = 0 AND arrive_at <= ?', now)) {
        this.addGoods(trip.owner_id, trip.to_plot, trip.good, trip.qty);
        this.run('UPDATE trips SET arrived = 1 WHERE id = ?', trip.id);
        this.run('UPDATE vehicles SET plot_id = ? WHERE id = ?', trip.to_plot, trip.vehicle_id);
        if (trip.contract_id) {
          const c = this.get('SELECT * FROM freight_contracts WHERE id = ?', trip.contract_id);
          const cut = fee(c.reward);
          this.money(c.carrier_id, c.reward - cut, 'freight_income', `contract #${c.id}`);
          this.money(null, cut, 'platform_fee', `freight #${c.id}`);
          this.run("UPDATE freight_contracts SET status = 'delivered' WHERE id = ?", c.id);
        }
      }
    });
  }

  // ---------- land & buildings ----------

  buyPlot(playerId, plotId) {
    return this.tx(() => {
      const p = this.plot(plotId);
      if (p.type === 'market') throw new GameError('plot_not_for_sale');
      if (p.owner_id) throw new GameError('plot_taken');
      this.money(playerId, -p.price, 'buy_plot', `plot #${p.id}`);
      this.money(null, p.price, 'plot_sale', `plot #${p.id}`);
      this.run('UPDATE plots SET owner_id = ? WHERE id = ?', playerId, p.id);
    });
  }

  build(playerId, plotId, building) {
    return this.tx(() => {
      const p = this.ownPlot(playerId, plotId);
      const def = BUILDINGS[building];
      if (!def) throw new GameError('unknown_building');
      if (p.building) throw new GameError('plot_has_building');
      if (!def.plotTypes.includes(p.type)) throw new GameError('wrong_plot_type');
      this.money(playerId, -def.price, 'build', building);
      this.money(null, def.price, 'construction', building);
      this.run('UPDATE plots SET building = ? WHERE id = ?', building, p.id);
      if (def.prestige) this.run('UPDATE players SET prestige = prestige + ? WHERE id = ?', def.prestige, playerId);
    });
  }

  produce(playerId, plotId) {
    return this.tx(() => {
      const p = this.ownPlot(playerId, plotId);
      const def = BUILDINGS[p.building];
      if (!def?.run) throw new GameError('cannot_produce');
      if (this.get('SELECT id FROM production_jobs WHERE plot_id = ? AND finished = 0', p.id)) throw new GameError('already_producing');
      for (const [good, qty] of Object.entries(def.run.inputs)) this.addGoods(playerId, p.id, good, -qty);
      this.money(playerId, -def.run.cost, 'production_cost', p.building);
      this.money(null, def.run.cost, 'production_cost', p.building);
      const now = this.now();
      this.run(
        'INSERT INTO production_jobs (plot_id, player_id, outputs, started_at, done_at) VALUES (?, ?, ?, ?, ?)',
        p.id,
        playerId,
        JSON.stringify(def.run.outputs),
        now,
        now + scaled(def.run.seconds),
      );
    });
  }

  // ---------- logistics ----------

  buyVehicle(playerId, plotId, type) {
    return this.tx(() => {
      const p = this.ownPlot(playerId, plotId);
      if (p.building !== 'depot') throw new GameError('needs_depot');
      const def = VEHICLES[type];
      if (!def) throw new GameError('unknown_vehicle');
      this.money(playerId, -def.price, 'buy_vehicle', type);
      this.money(null, def.price, 'vehicle_sale', type);
      this.run('INSERT INTO vehicles (player_id, type, plot_id) VALUES (?, ?, ?)', playerId, type, p.id);
    });
  }

  vehicleFor(playerId, vehicleId, qty) {
    const v = this.get('SELECT * FROM vehicles WHERE id = ? AND player_id = ?', Number(vehicleId), playerId);
    if (!v) throw new GameError('unknown_vehicle');
    if (v.busy_until > this.now()) throw new GameError('vehicle_busy');
    if (qty > VEHICLES[v.type].capacity) throw new GameError('over_capacity', { capacity: VEHICLES[v.type].capacity });
    return v;
  }

  startTrip(vehicle, ownerId, from, to, good, qty, contractId = null) {
    const here = this.plot(vehicle.plot_id);
    const tiles = Game.distance(here, from) + Game.distance(from, to);
    const now = this.now();
    const arrive = now + scaled(Math.max(1, tiles) * VEHICLES[vehicle.type].secondsPerTile);
    this.run(
      `INSERT INTO trips (vehicle_id, owner_id, from_plot, to_plot, good, qty, contract_id, departed_at, arrive_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      vehicle.id,
      ownerId,
      from.id,
      to.id,
      good,
      qty,
      contractId,
      now,
      arrive,
    );
    this.run('UPDATE vehicles SET busy_until = ? WHERE id = ?', arrive, vehicle.id);
    return arrive;
  }

  // Move your own goods with your own vehicle.
  transport(playerId, { vehicleId, fromPlot, toPlot, good, qty }) {
    qty = positiveInt(qty);
    return this.tx(() => {
      const from = this.plot(fromPlot);
      const to = this.destination(playerId, toPlot);
      if (from.id === to.id) throw new GameError('same_location');
      const v = this.vehicleFor(playerId, vehicleId, qty);
      this.addGoods(playerId, from.id, good, -qty);
      return this.startTrip(v, playerId, from, to, good, qty);
    });
  }

  // Post a job for logistics companies. Goods and reward are held in escrow.
  postFreight(playerId, { fromPlot, toPlot, good, qty, reward }) {
    qty = positiveInt(qty);
    reward = positiveInt(reward, 'invalid_price');
    return this.tx(() => {
      const from = this.plot(fromPlot);
      const to = this.destination(playerId, toPlot);
      if (from.id === to.id) throw new GameError('same_location');
      this.addGoods(playerId, from.id, good, -qty);
      this.money(playerId, -reward, 'freight_escrow');
      const { lastInsertRowid } = this.run(
        `INSERT INTO freight_contracts (shipper_id, from_plot, to_plot, good, qty, reward, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 'open', ?)`,
        playerId,
        from.id,
        to.id,
        good,
        qty,
        reward,
        this.now(),
      );
      return Number(lastInsertRowid);
    });
  }

  acceptFreight(playerId, contractId, vehicleId) {
    return this.tx(() => {
      const c = this.get("SELECT * FROM freight_contracts WHERE id = ? AND status = 'open'", Number(contractId));
      if (!c) throw new GameError('contract_unavailable');
      if (c.shipper_id === playerId) throw new GameError('own_contract');
      const v = this.vehicleFor(playerId, vehicleId, c.qty);
      this.run("UPDATE freight_contracts SET status = 'in_transit', carrier_id = ? WHERE id = ?", playerId, c.id);
      return this.startTrip(v, c.shipper_id, this.plot(c.from_plot), this.plot(c.to_plot), c.good, c.qty, c.id);
    });
  }

  cancelFreight(playerId, contractId) {
    return this.tx(() => {
      const c = this.get("SELECT * FROM freight_contracts WHERE id = ? AND status = 'open' AND shipper_id = ?", Number(contractId), playerId);
      if (!c) throw new GameError('contract_unavailable');
      this.addGoods(playerId, c.from_plot, c.good, c.qty);
      this.money(playerId, c.reward, 'freight_refund');
      this.run("UPDATE freight_contracts SET status = 'cancelled' WHERE id = ?", c.id);
    });
  }

  // ---------- player market ----------

  createSellOrder(playerId, { plotId, good, qty, price }) {
    qty = positiveInt(qty);
    price = positiveInt(price, 'invalid_price');
    return this.tx(() => {
      const p = this.plot(plotId);
      this.addGoods(playerId, p.id, good, -qty);
      const { lastInsertRowid } = this.run(
        "INSERT INTO market_orders (seller_id, plot_id, good, qty, price, status, created_at) VALUES (?, ?, ?, ?, ?, 'open', ?)",
        playerId,
        p.id,
        good,
        qty,
        price,
        this.now(),
      );
      return Number(lastInsertRowid);
    });
  }

  // The buyer receives the goods at the seller's location and has to ship them away.
  buyFromOrder(playerId, orderId, qty) {
    qty = positiveInt(qty);
    return this.tx(() => {
      const o = this.get("SELECT * FROM market_orders WHERE id = ? AND status = 'open'", Number(orderId));
      if (!o) throw new GameError('order_unavailable');
      if (o.seller_id === playerId) throw new GameError('own_order');
      if (qty > o.qty) throw new GameError('not_enough_goods', { good: o.good });
      const total = qty * o.price;
      const cut = fee(total);
      this.money(playerId, -total, 'market_buy', `${qty} ${o.good}`);
      this.money(o.seller_id, total - cut, 'market_sale', `${qty} ${o.good}`);
      this.money(null, cut, 'platform_fee', `order #${o.id}`);
      this.addGoods(playerId, o.plot_id, o.good, qty);
      const left = o.qty - qty;
      this.run('UPDATE market_orders SET qty = ?, status = ? WHERE id = ?', left, left === 0 ? 'filled' : 'open', o.id);
    });
  }

  cancelOrder(playerId, orderId) {
    return this.tx(() => {
      const o = this.get("SELECT * FROM market_orders WHERE id = ? AND status = 'open' AND seller_id = ?", Number(orderId), playerId);
      if (!o) throw new GameError('order_unavailable');
      this.addGoods(playerId, o.plot_id, o.good, o.qty);
      this.run("UPDATE market_orders SET status = 'cancelled' WHERE id = ?", o.id);
    });
  }

  // ---------- city demand (NPC consumers) ----------

  recentlySold(city, good) {
    return this.get('SELECT COALESCE(SUM(qty), 0) AS n FROM city_sales WHERE city = ? AND good = ? AND at > ?', city, good, this.now() - scaled(DEMAND_WINDOW)).n;
  }

  priceAt(good, sold) {
    const factor = Math.max(MIN_PRICE_FACTOR, 1 - (0.65 * sold) / CITY_DEMAND[good]);
    return Math.max(1, Math.round(GOODS[good].basePrice * factor));
  }

  cityPrices() {
    const out = {};
    for (const c of CITIES) {
      out[c.id] = {};
      for (const good of Object.keys(GOODS)) out[c.id][good] = this.priceAt(good, this.recentlySold(c.id, good));
    }
    return out;
  }

  sellToCity(playerId, { plotId, good, qty }) {
    qty = positiveInt(qty);
    return this.tx(() => {
      const p = this.plot(plotId);
      if (p.type !== 'market') throw new GameError('not_a_market');
      if (!GOODS[good]) throw new GameError('unknown_good');
      const sold = this.recentlySold(p.city, good);
      // Average of price before and after the sale, so large dumps get a fair, lower price.
      const unit = (this.priceAt(good, sold) + this.priceAt(good, sold + qty)) / 2;
      const revenue = Math.round(unit * qty);
      this.addGoods(playerId, p.id, good, -qty);
      this.money(playerId, revenue, 'city_sale', `${qty} ${good} @ ${p.city}`);
      this.run('INSERT INTO city_sales (city, good, qty, at) VALUES (?, ?, ?, ?)', p.city, good, qty, this.now());
      return revenue;
    });
  }

  // ---------- views ----------

  world() {
    const plots = this.all(
      `SELECT pl.id, pl.x, pl.y, pl.type, pl.city, pl.price, pl.building, pl.owner_id, p.company AS owner
       FROM plots pl LEFT JOIN players p ON p.id = pl.owner_id ORDER BY pl.y, pl.x`,
    );
    return { plots, cityPrices: this.cityPrices(), now: this.now() };
  }

  state(playerId) {
    const player = this.get('SELECT id, username, company, balance, prestige FROM players WHERE id = ?', playerId);
    const plots = this.all('SELECT * FROM plots WHERE owner_id = ? ORDER BY id', playerId).map((p) => ({
      ...p,
      job: this.get('SELECT started_at, done_at, outputs FROM production_jobs WHERE plot_id = ? AND finished = 0', p.id) ?? null,
    }));
    const inventory = this.all(
      `SELECT i.plot_id, i.good, i.qty, pl.x, pl.y, pl.type, pl.city FROM inventory i JOIN plots pl ON pl.id = i.plot_id
       WHERE i.player_id = ? ORDER BY i.plot_id, i.good`,
      playerId,
    );
    const vehicles = this.all('SELECT * FROM vehicles WHERE player_id = ? ORDER BY id', playerId).map((v) => ({
      ...v,
      trip: this.get('SELECT * FROM trips WHERE vehicle_id = ? AND arrived = 0', v.id) ?? null,
    }));
    const ledger = this.all('SELECT amount, kind, memo, at FROM ledger WHERE player_id = ? ORDER BY id DESC LIMIT 30', playerId);
    return { player, plots, inventory, vehicles, ledger, now: this.now() };
  }

  market() {
    return this.all(
      `SELECT o.*, p.company AS seller, pl.x, pl.y, pl.city FROM market_orders o
       JOIN players p ON p.id = o.seller_id JOIN plots pl ON pl.id = o.plot_id
       WHERE o.status = 'open' ORDER BY o.good, o.price`,
    );
  }

  freight() {
    return this.all(
      `SELECT c.*, s.company AS shipper, k.company AS carrier,
              f.x AS from_x, f.y AS from_y, t.x AS to_x, t.y AS to_y, t.type AS to_type, t.city AS to_city
       FROM freight_contracts c JOIN players s ON s.id = c.shipper_id LEFT JOIN players k ON k.id = c.carrier_id
       JOIN plots f ON f.id = c.from_plot JOIN plots t ON t.id = c.to_plot
       WHERE c.status IN ('open', 'in_transit') ORDER BY c.status, c.reward DESC`,
    );
  }

  // Net worth uses book values: cash + land + buildings + vehicles.
  leaderboard() {
    return this.all(
      `SELECT p.id, p.company, p.username, p.prestige,
         p.balance
         + COALESCE((SELECT SUM(price) FROM plots WHERE owner_id = p.id), 0) AS base_worth
       FROM players p`,
    )
      .map((r) => {
        const pid = r.id;
        const buildings = this.all('SELECT building FROM plots WHERE owner_id = ? AND building IS NOT NULL', pid)
          .reduce((s, b) => s + BUILDINGS[b.building].price, 0);
        const vehicles = this.all('SELECT type FROM vehicles WHERE player_id = ?', pid).reduce((s, v) => s + VEHICLES[v.type].price, 0);
        return { company: r.company, username: r.username, prestige: r.prestige, net_worth: r.base_worth + buildings + vehicles };
      })
      .sort((a, b) => b.net_worth - a.net_worth)
      .slice(0, 50);
  }

  platformStats() {
    const rows = this.all('SELECT kind, SUM(amount) AS total, COUNT(*) AS n FROM ledger WHERE player_id IS NULL GROUP BY kind');
    const players = this.get('SELECT COUNT(*) AS n FROM players').n;
    return { players, revenue: rows };
  }
}

import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { CITIES, MAP_HEIGHT, MAP_WIDTH, PLOT_PRICES } from './config.js';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS players (
  id INTEGER PRIMARY KEY,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  company TEXT NOT NULL,
  balance INTEGER NOT NULL,
  prestige INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  player_id INTEGER NOT NULL REFERENCES players(id),
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS plots (
  id INTEGER PRIMARY KEY,
  x INTEGER NOT NULL,
  y INTEGER NOT NULL,
  type TEXT NOT NULL,
  city TEXT NOT NULL,
  price INTEGER NOT NULL,
  owner_id INTEGER REFERENCES players(id),
  building TEXT,
  UNIQUE (x, y)
);
-- Goods belong to a player and lie at a plot (which may belong to someone else, e.g. a market pickup).
CREATE TABLE IF NOT EXISTS inventory (
  player_id INTEGER NOT NULL REFERENCES players(id),
  plot_id INTEGER NOT NULL REFERENCES plots(id),
  good TEXT NOT NULL,
  qty INTEGER NOT NULL,
  PRIMARY KEY (player_id, plot_id, good)
);
CREATE TABLE IF NOT EXISTS production_jobs (
  id INTEGER PRIMARY KEY,
  plot_id INTEGER NOT NULL REFERENCES plots(id),
  player_id INTEGER NOT NULL REFERENCES players(id),
  outputs TEXT NOT NULL,
  started_at INTEGER NOT NULL,
  done_at INTEGER NOT NULL,
  finished INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS vehicles (
  id INTEGER PRIMARY KEY,
  player_id INTEGER NOT NULL REFERENCES players(id),
  type TEXT NOT NULL,
  plot_id INTEGER NOT NULL REFERENCES plots(id),
  busy_until INTEGER NOT NULL DEFAULT 0
);
-- A trip moves goods. For freight contracts, contract_id is set and the carrier is paid on arrival.
CREATE TABLE IF NOT EXISTS trips (
  id INTEGER PRIMARY KEY,
  vehicle_id INTEGER NOT NULL REFERENCES vehicles(id),
  owner_id INTEGER NOT NULL REFERENCES players(id),
  from_plot INTEGER NOT NULL REFERENCES plots(id),
  to_plot INTEGER NOT NULL REFERENCES plots(id),
  good TEXT NOT NULL,
  qty INTEGER NOT NULL,
  contract_id INTEGER REFERENCES freight_contracts(id),
  departed_at INTEGER NOT NULL,
  arrive_at INTEGER NOT NULL,
  arrived INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS freight_contracts (
  id INTEGER PRIMARY KEY,
  shipper_id INTEGER NOT NULL REFERENCES players(id),
  carrier_id INTEGER REFERENCES players(id),
  from_plot INTEGER NOT NULL REFERENCES plots(id),
  to_plot INTEGER NOT NULL REFERENCES plots(id),
  good TEXT NOT NULL,
  qty INTEGER NOT NULL,
  reward INTEGER NOT NULL,
  status TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS market_orders (
  id INTEGER PRIMARY KEY,
  seller_id INTEGER NOT NULL REFERENCES players(id),
  plot_id INTEGER NOT NULL REFERENCES plots(id),
  good TEXT NOT NULL,
  qty INTEGER NOT NULL,
  price INTEGER NOT NULL,
  status TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS city_sales (
  id INTEGER PRIMARY KEY,
  city TEXT NOT NULL,
  good TEXT NOT NULL,
  qty INTEGER NOT NULL,
  at INTEGER NOT NULL
);
-- Every money movement. player_id NULL = the platform account.
CREATE TABLE IF NOT EXISTS ledger (
  id INTEGER PRIMARY KEY,
  player_id INTEGER REFERENCES players(id),
  amount INTEGER NOT NULL,
  kind TEXT NOT NULL,
  memo TEXT,
  at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_jobs_open ON production_jobs(finished, done_at);
CREATE INDEX IF NOT EXISTS idx_trips_open ON trips(arrived, arrive_at);
CREATE INDEX IF NOT EXISTS idx_city_sales ON city_sales(city, good, at);
`;

export function plotLayout(x, y) {
  let nearest = CITIES[0];
  let best = Infinity;
  for (const c of CITIES) {
    const d = Math.max(Math.abs(c.x - x), Math.abs(c.y - y));
    if (d < best) {
      best = d;
      nearest = c;
    }
  }
  let type;
  if (best === 0) type = 'market';
  else if (best === 1) type = 'commercial';
  else if (best === 2) type = (x + y) % 2 === 0 ? 'residential' : 'commercial';
  else if (best === 3) type = 'industrial';
  else type = 'farmland';
  const price = type === 'market' ? 0 : PLOT_PRICES[type];
  return { type, city: nearest.id, price };
}

export function openDb(file = process.env.DB_FILE ?? 'data/chainpepu.db') {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  db.exec(SCHEMA);
  const count = db.prepare('SELECT COUNT(*) AS n FROM plots').get().n;
  if (count === 0) {
    const insert = db.prepare('INSERT INTO plots (x, y, type, city, price) VALUES (?, ?, ?, ?, ?)');
    db.exec('BEGIN');
    for (let y = 0; y < MAP_HEIGHT; y++) {
      for (let x = 0; x < MAP_WIDTH; x++) {
        const p = plotLayout(x, y);
        insert.run(x, y, p.type, p.city, p.price);
      }
    }
    db.exec('COMMIT');
  }
  return db;
}

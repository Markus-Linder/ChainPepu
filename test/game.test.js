import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { Game, GameError, fee } from '../src/game.js';
import { BUILDINGS, START_BALANCE, VEHICLES } from '../src/config.js';

function setup() {
  let t = 1_000_000;
  const game = new Game(openDb(':memory:'), () => t);
  const advance = (s) => {
    t += s;
    game.settle();
  };
  const plotOf = (type, skip = 0) => game.all('SELECT * FROM plots WHERE type = ? AND owner_id IS NULL ORDER BY id', type)[skip];
  return { game, advance, plotOf };
}

const balance = (game, id) => game.get('SELECT balance FROM players WHERE id = ?', id).balance;
const rejects = (fn, code) => assert.throws(fn, (e) => e instanceof GameError && e.code === code);

test('world map has every plot type and a market in each city', () => {
  const { game } = setup();
  const types = new Set(game.all('SELECT type FROM plots').map((r) => r.type));
  for (const t of ['farmland', 'industrial', 'commercial', 'residential', 'market']) assert.ok(types.has(t), t);
  assert.equal(game.all("SELECT * FROM plots WHERE type = 'market'").length, 3);
});

test('registration gives start capital and validates input', () => {
  const { game } = setup();
  const id = game.register('anna', 'secret123', 'Anna Farms');
  assert.equal(balance(game, id), START_BALANCE);
  rejects(() => game.register('anna', 'secret123', 'Again'), 'username_taken');
  rejects(() => game.register('bo', 'short', 'X Co'), 'invalid_username');
  rejects(() => game.register('bob', 'short', 'Bob Co'), 'password_too_short');
  const token = game.login('ANNA', 'secret123');
  assert.equal(game.playerByToken(token).id, id);
  rejects(() => game.login('anna', 'wrong-password'), 'invalid_login');
});

test('full supply chain: farm -> freight by another player -> mill -> market -> city', () => {
  const { game, advance, plotOf } = setup();
  const farmer = game.register('farmer', 'password1', 'Green Acres');
  const trucker = game.register('trucker', 'password2', 'Fast Freight');

  // Farmer: land + wheat field + mill.
  const farm = plotOf('farmland');
  game.buyPlot(farmer, farm.id);
  game.build(farmer, farm.id, 'wheat_field');
  const millPlot = plotOf('industrial');
  game.buyPlot(farmer, millPlot.id);
  game.build(farmer, millPlot.id, 'mill');

  game.produce(farmer, farm.id);
  rejects(() => game.produce(farmer, farm.id), 'already_producing');
  advance(BUILDINGS.wheat_field.run.seconds);
  assert.equal(game.stock(farmer, farm.id, 'wheat'), 40);

  // Trucker: depot + van.
  const depotPlot = plotOf('industrial');
  game.buyPlot(trucker, depotPlot.id);
  game.build(trucker, depotPlot.id, 'depot');
  game.buyVehicle(trucker, depotPlot.id, 'van');
  const van = game.get('SELECT * FROM vehicles WHERE player_id = ?', trucker);

  // Freight contract: escrow goods and reward.
  const before = balance(game, farmer);
  const contract = game.postFreight(farmer, { fromPlot: farm.id, toPlot: millPlot.id, good: 'wheat', qty: 40, reward: 300 });
  assert.equal(balance(game, farmer), before - 300);
  assert.equal(game.stock(farmer, farm.id, 'wheat'), 0);
  rejects(() => game.acceptFreight(farmer, contract, van.id), 'own_contract');

  const truckerBefore = balance(game, trucker);
  const arriveAt = game.acceptFreight(trucker, contract, van.id);
  assert.ok(arriveAt > game.now());
  rejects(() => game.transport(trucker, { vehicleId: van.id, fromPlot: depotPlot.id, toPlot: depotPlot.id, good: 'wheat', qty: 1 }), 'same_location');
  advance(arriveAt - game.now());
  assert.equal(game.stock(farmer, millPlot.id, 'wheat'), 40);
  assert.equal(balance(game, trucker), truckerBefore + 300 - fee(300));
  assert.equal(game.get('SELECT status FROM freight_contracts WHERE id = ?', contract).status, 'delivered');

  // Mill turns wheat into flour.
  game.produce(farmer, millPlot.id);
  advance(BUILDINGS.mill.run.seconds);
  assert.equal(game.stock(farmer, millPlot.id, 'flour'), 30);

  // Player market: trucker buys flour, platform takes its fee from the seller.
  const order = game.createSellOrder(farmer, { plotId: millPlot.id, good: 'flour', qty: 30, price: 15 });
  const farmerBefore = balance(game, farmer);
  game.buyFromOrder(trucker, order, 10);
  assert.equal(balance(game, farmer), farmerBefore + 150 - fee(150));
  assert.equal(game.stock(trucker, millPlot.id, 'flour'), 10);
  assert.equal(game.get('SELECT qty FROM market_orders WHERE id = ?', order).qty, 20);
  game.cancelOrder(farmer, order);
  assert.equal(game.stock(farmer, millPlot.id, 'flour'), 20);

  // Ship own flour to a city market with own van and sell it to NPC consumers.
  const market = game.get("SELECT * FROM plots WHERE type = 'market' LIMIT 1");
  const arrive2 = game.transport(trucker, { vehicleId: van.id, fromPlot: millPlot.id, toPlot: market.id, good: 'flour', qty: 10 });
  advance(arrive2 - game.now());
  const priceBefore = game.cityPrices()[market.city].flour;
  const revenue = game.sellToCity(trucker, { plotId: market.id, good: 'flour', qty: 10 });
  assert.ok(revenue > 0 && revenue <= priceBefore * 10);
  assert.ok(game.cityPrices()[market.city].flour <= priceBefore, 'selling lowers the city price');

  // Platform revenue includes both fees.
  const fees = game.platformStats().revenue.find((r) => r.kind === 'platform_fee');
  assert.equal(fees.total, fee(300) + fee(150));
});

test('rules: money, ownership, plot types, capacity', () => {
  const { game, plotOf } = setup();
  const a = game.register('alice', 'password1', 'Alice AG');
  const b = game.register('bruno', 'password2', 'Bruno GmbH');
  const farm = plotOf('farmland');
  game.buyPlot(a, farm.id);
  rejects(() => game.buyPlot(b, farm.id), 'plot_taken');
  rejects(() => game.build(b, farm.id, 'wheat_field'), 'not_your_plot');
  rejects(() => game.build(a, farm.id, 'mill'), 'wrong_plot_type');
  rejects(() => game.buyPlot(a, game.get("SELECT id FROM plots WHERE type = 'market'").id), 'plot_not_for_sale');
  rejects(() => game.build(a, plotOf('residential').id, 'villa'), 'not_your_plot');

  const depot = plotOf('industrial');
  game.buyPlot(a, depot.id);
  game.build(a, depot.id, 'depot');
  rejects(() => game.buyVehicle(a, depot.id, 'semi'), 'not_enough_money');
  game.buyVehicle(a, depot.id, 'van');
  const van = game.get('SELECT id FROM vehicles WHERE player_id = ?', a);
  rejects(
    () => game.transport(a, { vehicleId: van.id, fromPlot: farm.id, toPlot: depot.id, good: 'wheat', qty: VEHICLES.van.capacity + 1 }),
    'over_capacity',
  );
  rejects(() => game.transport(a, { vehicleId: van.id, fromPlot: farm.id, toPlot: depot.id, good: 'wheat', qty: 5 }), 'not_enough_goods');
  rejects(() => game.postFreight(a, { fromPlot: farm.id, toPlot: plotOf('farmland').id, good: 'wheat', qty: 1, reward: 1 }), 'invalid_destination');
  // Failed actions must not change the balance (transactions roll back).
  const bal = balance(game, a);
  rejects(() => game.produce(a, depot.id), 'cannot_produce');
  assert.equal(balance(game, a), bal);
});

test('cancelled freight returns goods and reward', () => {
  const { game, advance, plotOf } = setup();
  const a = game.register('carla', 'password1', 'Carla Ltd');
  const farm = plotOf('farmland');
  game.buyPlot(a, farm.id);
  game.build(a, farm.id, 'greenhouse');
  game.produce(a, farm.id);
  advance(BUILDINGS.greenhouse.run.seconds);
  const market = game.get("SELECT * FROM plots WHERE type = 'market' LIMIT 1");
  const bal = balance(game, a);
  const id = game.postFreight(a, { fromPlot: farm.id, toPlot: market.id, good: 'tomatoes', qty: 30, reward: 100 });
  game.cancelFreight(a, id);
  assert.equal(balance(game, a), bal);
  assert.equal(game.stock(a, farm.id, 'tomatoes'), 30);
});

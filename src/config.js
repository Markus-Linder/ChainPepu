// Game balance and world configuration.
// All money values are whole "Chain Credits" (CC). Durations are in seconds
// and get multiplied by TIME_SCALE (e.g. TIME_SCALE=0.1 for fast local testing).

export const TIME_SCALE = Number(process.env.TIME_SCALE ?? 1);

export const START_BALANCE = 25_000;

// Platform fee in basis points (500 = 5 %) on player-to-player trades and freight rewards.
export const PLATFORM_FEE_BPS = 500;

export const MAP_WIDTH = 18;
export const MAP_HEIGHT = 12;

export const GOODS = {
  wheat: { basePrice: 6 },
  tomatoes: { basePrice: 8 },
  flour: { basePrice: 14 },
  sauce: { basePrice: 22 },
  bread: { basePrice: 16 },
  pizza: { basePrice: 55 },
};

// plotTypes: where the building can be placed.
// inputs/outputs: goods per production run. cost: CC per run (seeds, energy, wages).
export const BUILDINGS = {
  wheat_field: {
    plotTypes: ['farmland'],
    price: 2_000,
    role: 'farmer',
    run: { inputs: {}, outputs: { wheat: 40 }, cost: 60, seconds: 60 },
  },
  greenhouse: {
    plotTypes: ['farmland'],
    price: 3_500,
    role: 'farmer',
    run: { inputs: {}, outputs: { tomatoes: 30 }, cost: 90, seconds: 90 },
  },
  mill: {
    plotTypes: ['industrial'],
    price: 7_000,
    role: 'producer',
    run: { inputs: { wheat: 40 }, outputs: { flour: 30 }, cost: 80, seconds: 60 },
  },
  sauce_factory: {
    plotTypes: ['industrial'],
    price: 7_500,
    role: 'producer',
    run: { inputs: { tomatoes: 30 }, outputs: { sauce: 20 }, cost: 90, seconds: 75 },
  },
  bakery: {
    plotTypes: ['commercial'],
    price: 9_000,
    role: 'producer',
    run: { inputs: { flour: 20 }, outputs: { bread: 40 }, cost: 120, seconds: 60 },
  },
  pizzeria: {
    plotTypes: ['commercial'],
    price: 12_000,
    role: 'producer',
    run: { inputs: { flour: 10, sauce: 10 }, outputs: { pizza: 20 }, cost: 150, seconds: 90 },
  },
  depot: {
    plotTypes: ['industrial', 'commercial'],
    price: 4_000,
    role: 'logistics',
    run: null,
  },
  // Status good: pure money sink, raises prestige. In the real-money phase these
  // "fun purchases" are what has to fund the economy (see README).
  villa: {
    plotTypes: ['residential'],
    price: 60_000,
    role: 'lifestyle',
    prestige: 100,
    run: null,
  },
};

// secondsPerTile: travel time per map tile (1 tile = 10 km).
export const VEHICLES = {
  van: { price: 6_000, capacity: 60, secondsPerTile: 6 },
  truck: { price: 18_000, capacity: 200, secondsPerTile: 5 },
  semi: { price: 45_000, capacity: 600, secondsPerTile: 4 },
};

export const CITIES = [
  { id: 'northport', x: 4, y: 3 },
  { id: 'riverside', x: 13, y: 4 },
  { id: 'hilltown', x: 8, y: 9 },
];

export const PLOT_PRICES = {
  farmland: 1_500,
  industrial: 4_000,
  commercial: 6_000,
  residential: 5_000,
};

// NPC city demand: price falls with what was sold there in the last DEMAND_WINDOW seconds
// and recovers afterwards. In the play-money phase this is the economy's end consumer.
export const DEMAND_WINDOW = 600;
export const CITY_DEMAND = {
  wheat: 400,
  tomatoes: 300,
  flour: 300,
  sauce: 200,
  bread: 500,
  pizza: 250,
};
export const MIN_PRICE_FACTOR = 0.35;

export const scaled = (seconds) => Math.max(1, Math.round(seconds * TIME_SCALE));

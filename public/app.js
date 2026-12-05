// ChainPepu client: plain JS, no build step.
const LANGS = { en: 'English', de: 'Deutsch' };
const ICONS = {
  wheat_field: '🌾', greenhouse: '🍅', mill: '🏭', sauce_factory: '🥫', bakery: '🥖', pizzeria: '🍕',
  depot: '🚚', villa: '🏡', market: '🏛️',
};
const GOOD_ICONS = { wheat: '🌾', tomatoes: '🍅', flour: '🌾', sauce: '🥫', bread: '🥖', pizza: '🍕' };

const S = {
  lang: localStorage.getItem('lang') || (navigator.language || 'en').slice(0, 2),
  dict: {},
  config: null,
  world: null,
  me: null,
  market: [],
  freight: [],
  ranking: [],
  tab: 'map',
  selected: null,
  registerMode: true,
  clockOffset: 0,
};
if (!LANGS[S.lang]) S.lang = 'en';

const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// ---------- i18n ----------
function t(key, params = {}) {
  const value = key.split('.').reduce((o, k) => (o && typeof o === 'object' ? o[k] : undefined), S.dict);
  const text = typeof value === 'string' ? value : key;
  return text.replace(/\{(\w+)\}/g, (_, k) => (params[k] ?? `{${k}}`));
}
async function loadLang(lang) {
  S.lang = lang;
  localStorage.setItem('lang', lang);
  S.dict = await (await fetch(`i18n/${lang}.json`)).json();
  document.documentElement.lang = lang;
  document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
}
const money = (n) => `${new Intl.NumberFormat(S.lang).format(n)} CC`;
const num = (n) => new Intl.NumberFormat(S.lang).format(n);
const goodName = (g) => `${GOOD_ICONS[g] ?? ''} ${t(`goods.${g}`)}`;
const now = () => Math.floor(Date.now() / 1000) + S.clockOffset;

// ---------- api ----------
async function api(method, path, body) {
  let res;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw Object.assign(new Error('network'), { code: 'network' });
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error), { code: data.error || 'server_error', params: data.params || {}, status: res.status });
  return data;
}

let toastTimer;
function toast(msg, isError = false) {
  const el = $('#toast');
  el.textContent = msg;
  el.className = `toast${isError ? ' error' : ''}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 3500);
}
const showError = (err) => toast(t(`errors.${err.code}`, err.params), true);

// Runs an action, shows success/error, refreshes data.
async function act(method, path, body, success = t('common.done')) {
  try {
    const result = await api(method, path, body);
    toast(success);
    await refresh();
    return result;
  } catch (err) {
    showError(err);
    return null;
  }
}

// ---------- data ----------
async function refresh() {
  const [world, market, freight, ranking] = await Promise.all([
    api('GET', '/world'), api('GET', '/market'), api('GET', '/freight'), api('GET', '/leaderboard'),
  ]);
  S.world = world;
  S.clockOffset = world.now - Math.floor(Date.now() / 1000);
  S.market = market;
  S.freight = freight;
  S.ranking = ranking;
  try {
    S.me = await api('GET', '/me');
  } catch (err) {
    if (err.status === 401) S.me = null; else throw err;
  }
  render();
}

// ---------- helpers ----------
const plotById = (id) => S.world.plots.find((p) => p.id === id);
function plotLabel(p) {
  if (typeof p === 'number') p = plotById(p);
  if (!p) return '?';
  if (p.type === 'market') return `🏛️ ${t('map.marketSquare', { city: t(`cities.${p.city}`) })}`;
  const b = p.building ? `${ICONS[p.building]} ${t(`buildings.${p.building}`)}` : t(`plotTypes.${p.type}`);
  return `${b} · ${t(`cities.${p.city}`)} (${p.x},${p.y})`;
}
const myId = () => S.me?.player.id;
const distance = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
function countdown(until, start) {
  const left = Math.max(0, until - now());
  const pct = start ? Math.min(100, Math.round(((now() - start) / (until - start)) * 100)) : 0;
  return `<span data-until="${until}">${left > 0 ? t('common.secondsLeft', { s: left }) : t('common.ready')}</span>` +
    (start ? `<div class="progress"><div data-start="${start}" data-until="${until}" style="width:${pct}%"></div></div>` : '');
}
function recipeText(def) {
  const list = (o) => Object.entries(o).map(([g, q]) => `${q} ${t(`goods.${g}`)}`).join(' + ') || t('map.noInputs');
  return t('map.recipe', { inputs: list(def.run.inputs), outputs: list(def.run.outputs), cost: money(def.run.cost), seconds: Math.max(1, Math.round(def.run.seconds * S.config.timeScale)) });
}
function destinations(excludeId) {
  const mine = S.me.plots.map((p) => plotById(p.id));
  const markets = S.world.plots.filter((p) => p.type === 'market');
  return [...mine, ...markets].filter((p) => p.id !== excludeId).map((p) => ({ value: p.id, label: plotLabel(p) }));
}
const idleVehicles = (minCapacity = 0) => S.me.vehicles
  .filter((v) => v.busy_until <= now() && S.config.vehicles[v.type].capacity >= minCapacity)
  .map((v) => ({ value: v.id, label: `${t(`vehicles.${v.type}`)} #${v.id} (${S.config.vehicles[v.type].capacity}) · ${plotLabel(v.plot_id)}` }));

// Generic form dialog. fields: [{name, label, type: 'number'|'select', value, options, min, max}]
function formDialog(title, fields, submitLabel, onSubmit) {
  const dlg = $('#dialog');
  const form = $('#dialog-form');
  form.innerHTML = `<h2>${esc(title)}</h2>` + fields.map((f) => {
    if (f.type === 'select') {
      return `<label><span>${esc(f.label)}</span><select name="${f.name}" required>${f.options.map((o) => `<option value="${o.value}">${esc(o.label)}</option>`).join('')}</select></label>`;
    }
    if (f.type === 'note') return `<p class="muted">${esc(f.label)}</p>`;
    return `<label><span>${esc(f.label)}</span><input name="${f.name}" type="number" inputmode="numeric" min="${f.min ?? 1}" ${f.max ? `max="${f.max}"` : ''} value="${f.value ?? ''}" required></label>`;
  }).join('') + `<div class="row"><button value="cancel" formnovalidate>${t('common.cancel')}</button><button value="ok" class="primary">${esc(submitLabel)}</button></div>`;
  dlg.showModal();
  form.onsubmit = async (e) => {
    if (e.submitter?.value !== 'ok') return;
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    for (const k in data) if (/^\d+$/.test(data[k])) data[k] = Number(data[k]);
    const ok = await onSubmit(data);
    if (ok !== null) dlg.close();
  };
}

// ---------- goods actions ----------
function goodsActions(item) {
  const plot = plotById(item.plot_id);
  const btn = (action, label) => `<button class="small" data-goods="${action}" data-plot="${item.plot_id}" data-good="${item.good}" data-qty="${item.qty}">${label}</button>`;
  return `<div class="actions">${btn('transport', t('company.transport'))}${btn('sell', t('company.sellMarket'))}${btn('freight', t('company.postFreight'))}${plot.type === 'market' ? btn('city', t('map.sellToCity')) : ''}</div>`;
}
function onGoodsAction(action, plotId, good, qty) {
  const fromLabel = `${goodName(good)} · ${plotLabel(plotId)}`;
  if (action === 'transport') {
    const vehicles = idleVehicles();
    if (!vehicles.length) return toast(t('errors.unknown_vehicle'), true);
    formDialog(t('company.transport'), [
      { type: 'note', label: fromLabel },
      { name: 'vehicleId', label: t('common.chooseVehicle'), type: 'select', options: vehicles },
      { name: 'toPlot', label: t('common.chooseDestination'), type: 'select', options: destinations(plotId) },
      { name: 'qty', label: t('common.qty'), value: qty, max: qty },
    ], t('company.transport'), (d) => act('POST', '/transport', { ...d, fromPlot: plotId, good }));
  } else if (action === 'sell') {
    formDialog(t('company.sellMarket'), [
      { type: 'note', label: `${fromLabel} · ${t('common.fee', { pct: S.config.feeBps / 100 })}` },
      { name: 'qty', label: t('common.qty'), value: qty, max: qty },
      { name: 'price', label: t('common.pricePerUnit'), value: S.config.goods[good].basePrice },
    ], t('company.sellMarket'), (d) => act('POST', '/market', { ...d, plotId, good }));
  } else if (action === 'freight') {
    formDialog(t('company.postFreight'), [
      { type: 'note', label: fromLabel },
      { name: 'toPlot', label: t('common.chooseDestination'), type: 'select', options: destinations(plotId) },
      { name: 'qty', label: t('common.qty'), value: qty, max: qty },
      { name: 'reward', label: t('common.reward'), value: Math.max(50, qty * 3) },
    ], t('company.postFreight'), (d) => act('POST', '/freight', { ...d, fromPlot: plotId, good }));
  } else if (action === 'city') {
    const plot = plotById(plotId);
    formDialog(t('map.sellToCity'), [
      { type: 'note', label: `${fromLabel} · ~${money(S.world.cityPrices[plot.city][good])} / ${t('common.qty')}` },
      { name: 'qty', label: t('common.qty'), value: qty, max: qty },
    ], t('map.sellToCity'), async (d) => {
      const r = await act('POST', '/city/sell', { ...d, plotId, good });
      if (r) toast(`+${money(r.revenue)}`);
      return r;
    });
  }
}

// ---------- views ----------
function renderTabs() {
  const tabs = ['map', 'company', 'market', 'freight', 'ranking', 'help'];
  $('#tabs').innerHTML = tabs.map((k) => `<button data-tab="${k}" class="${S.tab === k ? 'active' : ''}">${t(`tabs.${k}`)}</button>`).join('');
}

function viewMap() {
  const { width } = S.config.map;
  const busy = new Set((S.me?.plots ?? []).filter((p) => p.job).map((p) => p.id));
  const tiles = S.world.plots.map((p) => {
    const cls = ['tile', p.type, p.owner_id ? 'owned' : '', p.owner_id && p.owner_id === myId() ? 'mine' : '', S.selected === p.id ? 'selected' : '', busy.has(p.id) ? 'busy' : ''].join(' ');
    const icon = p.type === 'market' ? ICONS.market : ICONS[p.building] ?? '';
    return `<button class="${cls}" data-plot="${p.id}" title="${esc(plotLabel(p))}">${icon}</button>`;
  }).join('');
  const legend = ['farmland', 'industrial', 'commercial', 'residential', 'market']
    .map((k) => `<span><i style="background:var(--${k})"></i>${t(`plotTypes.${k}`)}</span>`).join('');
  return `<div class="grid-2">
    <div class="card"><div class="map" style="grid-template-columns:repeat(${width},1fr)">${tiles}</div>
      <div class="legend">${legend}</div><p class="muted">${t('map.legend')}</p></div>
    <div class="card" id="plot-detail">${viewPlotDetail()}</div></div>`;
}

function viewPlotDetail() {
  const p = plotById(S.selected);
  if (!p) return `<h2>${t('tabs.help')}</h2><p>${t('help.p1')}</p><p>${t('help.p3')}</p>`;
  const mine = p.owner_id === myId();
  let html = `<h2>${esc(plotLabel(p))}</h2>`;
  if (p.type !== 'market') {
    html += `<p>${t('common.owner')}: ${p.owner_id ? `<strong>${esc(p.owner)}</strong>${mine ? ` (${t('common.you')})` : ''}` : `<span class="pill ok">${t('common.free')}</span> ${money(p.price)}`}</p>`;
    if (!p.owner_id) html += `<button class="primary" data-buy-plot="${p.id}">${t('map.buyPlot', { price: money(p.price) })}</button>`;
  }
  if (mine && !p.building) {
    const options = Object.entries(S.config.buildings).filter(([, b]) => b.plotTypes.includes(p.type));
    html += `<h3 style="margin-top:1rem">${t('map.build')}</h3>` + options.map(([key, b]) => `<div class="option"><div><strong>${ICONS[key]} ${t(`buildings.${key}`)}</strong><br><span class="muted">${b.run ? recipeText(b) : ''}</span></div><button class="small" data-build="${key}" data-plot-id="${p.id}">${money(b.price)}</button></div>`).join('');
  }
  if (mine && p.building) {
    const def = S.config.buildings[p.building];
    const own = S.me.plots.find((x) => x.id === p.id);
    if (def.run) {
      html += `<p class="muted">${recipeText(def)}</p>`;
      html += own?.job ? `<p>${countdown(own.job.done_at, own.job.started_at)}</p>` : `<button class="primary" data-produce="${p.id}">${t('map.produce')}</button>`;
    }
    if (p.building === 'depot') {
      html += `<h3 style="margin-top:1rem">${t('map.buyVehicle')}</h3>` + Object.entries(S.config.vehicles).map(([key, v]) => `<div class="option"><div><strong>${t(`vehicles.${key}`)}</strong><br><span class="muted">${t('vehicles.spec', { capacity: v.capacity, speed: Math.max(1, Math.round(v.secondsPerTile * S.config.timeScale)) })}</span></div><button class="small" data-vehicle="${key}" data-plot-id="${p.id}">${money(v.price)}</button></div>`).join('');
    }
  }
  if (p.type === 'market') {
    const prices = S.world.cityPrices[p.city];
    html += `<h3>${t('map.cityPrices')}</h3><table>${Object.entries(prices).map(([g, pr]) => {
      const base = S.config.goods[g].basePrice;
      return `<tr><td>${goodName(g)}</td><td class="num">${money(pr)}</td><td class="num muted">${pr < base ? '▼' : ''}</td></tr>`;
    }).join('')}</table><p class="muted">${t('map.cityPricesHint')}</p>`;
  }
  const here = (S.me?.inventory ?? []).filter((i) => i.plot_id === p.id);
  if (here.length) {
    html += `<h3 style="margin-top:1rem">${t('map.yourGoodsHere')}</h3>` + here.map((i) => `<div class="option"><span>${goodName(i.good)} × ${num(i.qty)}</span>${goodsActions(i)}</div>`).join('');
  }
  return html;
}

function viewCompany() {
  const { player, plots, inventory, vehicles, ledger } = S.me;
  if (!plots.length && !inventory.length && !vehicles.length) {
    return `<div class="card"><h2>${esc(player.company)}</h2><p class="big">${money(player.balance)}</p><p>${t('company.emptyStart')}</p><button class="primary" data-tab="map">${t('tabs.map')}</button></div>`;
  }
  const plotRows = plots.map((p) => {
    const def = p.building ? S.config.buildings[p.building] : null;
    const status = p.job ? countdown(p.job.done_at, p.job.started_at) : def?.run ? `<button class="small primary" data-produce="${p.id}">${t('map.produce')}</button>` : '';
    return `<tr><td><button class="link" data-goto="${p.id}">${esc(plotLabel(plotById(p.id)))}</button></td><td>${status}</td></tr>`;
  }).join('');
  const invRows = inventory.map((i) => `<tr><td>${goodName(i.good)}</td><td class="num">${num(i.qty)}</td><td>${esc(plotLabel(i.plot_id))}</td><td>${goodsActions(i)}</td></tr>`).join('');
  const vehRows = vehicles.map((v) => {
    const status = v.trip
      ? `${t('company.onTheWay', { qty: v.trip.qty, good: t(`goods.${v.trip.good}`), to: plotLabel(v.trip.to_plot) })}${countdown(v.trip.arrive_at, v.trip.departed_at)}`
      : `<span class="pill ok">${t('company.idle')}</span> ${t('company.atLocation', { loc: plotLabel(v.plot_id) })}`;
    return `<tr><td>${t(`vehicles.${v.type}`)} #${v.id}</td><td>${status}</td></tr>`;
  }).join('');
  const ledgerRows = ledger.map((l) => `<tr><td>${new Date(l.at * 1000).toLocaleTimeString(S.lang)}</td><td>${t(`ledger.${l.kind}`)}</td><td class="num" style="color:${l.amount < 0 ? 'var(--warn)' : 'var(--accent)'}">${l.amount > 0 ? '+' : ''}${money(l.amount)}</td></tr>`).join('');
  const table = (head, rows) => rows ? `<table><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr>${rows}</table>` : `<p class="muted">${t('common.none')}</p>`;
  return `<div class="card spread"><div><h2>${esc(player.company)}</h2><span class="muted">@${esc(player.username)}</span></div>
      <div><div class="muted">${t('common.balance')}</div><div class="big">${money(player.balance)}</div></div>
      <div><div class="muted">${t('common.prestige')}</div><div class="big">${num(player.prestige)}</div></div></div>
    <div class="grid-2"><div>
      <div class="card"><h2>${t('company.plots')}</h2>${table([t('common.location'), t('common.status')], plotRows)}</div>
      <div class="card"><h2>${t('company.inventory')}</h2>${table([t('common.good'), t('common.qty'), t('common.location'), ''], invRows)}</div>
      <div class="card"><h2>${t('company.vehicles')}</h2>${table([t('common.vehicle'), t('common.status')], vehRows)}</div>
    </div><div class="card"><h2>${t('company.ledger')}</h2>${table(['', '', t('common.total')], ledgerRows)}</div></div>`;
}

function viewMarket() {
  const rows = S.market.map((o) => {
    const mine = o.seller_id === myId();
    const action = mine
      ? `<span class="pill">${t('market.yourOrder')}</span> <button class="small" data-cancel-order="${o.id}">${t('common.cancel')}</button>`
      : `<button class="small primary" data-buy-order="${o.id}" data-max="${o.qty}" data-price="${o.price}" data-good="${o.good}">${t('market.buy')}</button>`;
    return `<tr><td>${goodName(o.good)}</td><td class="num">${num(o.qty)}</td><td class="num">${money(o.price)}</td><td>${esc(o.seller)}</td><td>${esc(plotLabel(o.plot_id))}</td><td>${action}</td></tr>`;
  }).join('');
  return `<div class="card"><h2>${t('market.title')}</h2><p class="muted">${t('market.hint')} ${t('common.fee', { pct: S.config.feeBps / 100 })}</p>
    ${rows ? `<table><tr><th>${t('common.good')}</th><th class="num">${t('common.qty')}</th><th class="num">${t('common.pricePerUnit')}</th><th>${t('market.seller')}</th><th>${t('common.location')}</th><th></th></tr>${rows}</table>` : `<p class="muted">${t('common.none')}</p>`}</div>`;
}

function viewFreight() {
  const rows = S.freight.map((c) => {
    const mine = c.shipper_id === myId();
    let action = '';
    if (c.status === 'open' && mine) action = `<button class="small" data-cancel-freight="${c.id}">${t('common.cancel')}</button>`;
    else if (c.status === 'open') action = `<button class="small primary" data-accept-freight="${c.id}" data-qty="${c.qty}">${t('freight.accept')}</button>`;
    else action = esc(c.carrier);
    const tiles = distance({ x: c.from_x, y: c.from_y }, { x: c.to_x, y: c.to_y });
    return `<tr><td><span class="pill ${c.status === 'open' ? 'ok' : ''}">${t(`freight.${c.status}`)}</span></td><td>${goodName(c.good)} × ${num(c.qty)}</td><td>${esc(plotLabel(c.from_plot))}<br>→ ${esc(plotLabel(c.to_plot))} <span class="muted">(${t('freight.distance', { tiles })})</span></td><td class="num"><strong>${money(c.reward)}</strong></td><td>${esc(c.shipper)}${mine ? ` (${t('common.you')})` : ''}</td><td>${action}</td></tr>`;
  }).join('');
  return `<div class="card"><h2>${t('freight.title')}</h2><p class="muted">${t('freight.hint')} ${t('common.fee', { pct: S.config.feeBps / 100 })}</p>
    ${rows ? `<table><tr><th>${t('common.status')}</th><th>${t('common.good')}</th><th>${t('common.from')} / ${t('common.to')}</th><th class="num">${t('common.reward')}</th><th>${t('freight.shipper')}</th><th></th></tr>${rows}</table>` : `<p class="muted">${t('common.none')}</p>`}</div>`;
}

function viewRanking() {
  const rows = S.ranking.map((r, i) => `<tr><td>${i + 1}</td><td><strong>${esc(r.company)}</strong> <span class="muted">@${esc(r.username)}</span></td><td class="num">${money(r.net_worth)}</td><td class="num">${num(r.prestige)}</td></tr>`).join('');
  return `<div class="card"><h2>${t('ranking.title')}</h2><table><tr><th>${t('ranking.rank')}</th><th></th><th class="num">${t('ranking.netWorth')}</th><th class="num">${t('common.prestige')}</th></tr>${rows}</table></div>`;
}

function viewHelp() {
  return `<div class="card"><h2>${t('help.title')}</h2>${['p1', 'p2', 'p3', 'p4', 'p5'].map((k) => `<p>${t(`help.${k}`)}</p>`).join('')}</div>`;
}

function render() {
  const loggedIn = !!S.me;
  $('#auth').classList.toggle('hidden', loggedIn);
  $('#app').classList.toggle('hidden', !loggedIn);
  $('#logout').classList.toggle('hidden', !loggedIn);
  $('#balance').classList.toggle('hidden', !loggedIn);
  if (!loggedIn) return renderAuth();
  $('#balance').textContent = money(S.me.player.balance);
  renderTabs();
  const views = { map: viewMap, company: viewCompany, market: viewMarket, freight: viewFreight, ranking: viewRanking, help: viewHelp };
  $('#view').innerHTML = views[S.tab]();
}

function renderAuth() {
  document.querySelectorAll('.register-only').forEach((el) => el.classList.toggle('hidden', !S.registerMode));
  $('#auth-submit').textContent = t(S.registerMode ? 'auth.register' : 'auth.login');
  $('#auth-switch').textContent = t(S.registerMode ? 'auth.switchToLogin' : 'auth.switchToRegister');
  $('#start-capital').textContent = t('auth.startCapital', { amount: money(S.config.startBalance) });
  $('#auth-form [name=company]').required = S.registerMode;
}

// ---------- events ----------
document.addEventListener('click', async (e) => {
  const el = e.target.closest('button');
  if (!el) return;
  const d = el.dataset;
  if (d.tab) { S.tab = d.tab; render(); window.scrollTo(0, 0); }
  else if (d.plot && el.classList.contains('tile')) { S.selected = Number(d.plot); render(); if (window.innerWidth < 860) $('#plot-detail').scrollIntoView({ behavior: 'smooth' }); }
  else if (d.goto) { S.selected = Number(d.goto); S.tab = 'map'; render(); }
  else if (d.buyPlot) await act('POST', `/plots/${d.buyPlot}/buy`);
  else if (d.build) await act('POST', `/plots/${d.plotId}/build`, { building: d.build });
  else if (d.produce) await act('POST', `/plots/${d.produce}/produce`);
  else if (d.vehicle) await act('POST', `/plots/${d.plotId}/vehicles`, { type: d.vehicle });
  else if (d.goods) onGoodsAction(d.goods, Number(d.plot), d.good, Number(d.qty));
  else if (d.cancelOrder) await act('POST', `/market/${d.cancelOrder}/cancel`);
  else if (d.cancelFreight) await act('POST', `/freight/${d.cancelFreight}/cancel`);
  else if (d.buyOrder) {
    formDialog(`${t('market.buy')}: ${goodName(d.good)}`, [
      { type: 'note', label: `${money(Number(d.price))} / ${t('common.qty')}` },
      { name: 'qty', label: t('common.qty'), value: d.max, max: d.max },
    ], t('market.buy'), (f) => act('POST', `/market/${d.buyOrder}/buy`, f));
  } else if (d.acceptFreight) {
    const vehicles = idleVehicles(Number(d.qty));
    if (!vehicles.length) return toast(t('errors.over_capacity', { capacity: d.qty }), true);
    formDialog(t('freight.accept'), [{ name: 'vehicleId', label: t('common.chooseVehicle'), type: 'select', options: vehicles }],
      t('freight.accept'), (f) => act('POST', `/freight/${d.acceptFreight}/accept`, f));
  }
});

$('#auth-switch').addEventListener('click', () => { S.registerMode = !S.registerMode; renderAuth(); });
$('#auth-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(e.target));
  try {
    await api('POST', S.registerMode ? '/register' : '/login', data);
    S.tab = S.registerMode ? 'help' : 'map';
    await refresh();
  } catch (err) {
    showError(err);
  }
});
$('#logout').addEventListener('click', async () => { await api('POST', '/logout'); S.me = null; render(); });
$('#lang').addEventListener('change', async (e) => { await loadLang(e.target.value); render(); });

// Live countdowns without re-rendering (keeps forms intact).
setInterval(() => {
  document.querySelectorAll('span[data-until]').forEach((el) => {
    const left = Math.max(0, Number(el.dataset.until) - now());
    el.textContent = left > 0 ? t('common.secondsLeft', { s: left }) : t('common.ready');
  });
  document.querySelectorAll('.progress > div[data-until]').forEach((el) => {
    const start = Number(el.dataset.start);
    const until = Number(el.dataset.until);
    el.style.width = `${Math.min(100, ((now() - start) / (until - start)) * 100)}%`;
  });
}, 1000);

// Refresh data periodically, but not while a dialog is open.
setInterval(() => { if (S.me && !$('#dialog').open) refresh().catch(() => {}); }, 5000);

// ---------- start ----------
(async () => {
  $('#lang').innerHTML = Object.entries(LANGS).map(([k, v]) => `<option value="${k}" ${k === S.lang ? 'selected' : ''}>${v}</option>`).join('');
  await loadLang(S.lang);
  S.config = await api('GET', '/config');
  await refresh();
})();

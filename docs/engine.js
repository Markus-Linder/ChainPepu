/* Gold Sprint – live analysis engine (runs in the browser).
 * Data: PAXG/USDT candles from Binance public market data (CORS-enabled), Coinbase PAXG-USD as fallback.
 * PAXG tracks spot gold (hourly changes correlate ~0.99); prices are shifted by a user-calibrated
 * offset to match the broker (NAGA). Port of tools/confluence.py: strategies are weighted by their
 * walk-forward hit rate over the last ~500 H1 bars; only strategies with >= 53 % on >= 40 signals count.
 */
(function () {
  'use strict';
  const LOOK = 3, MIN_RATE = 0.53, MIN_SIG = 40, WIN = 500;

  // ---------- data ----------
  async function binance(interval, limit) {
    const u = `https://data-api.binance.vision/api/v3/klines?symbol=PAXGUSDT&interval=${interval}&limit=${limit}`;
    const r = await fetch(u, { cache: 'no-store' });
    if (!r.ok) throw new Error('binance ' + r.status);
    const j = await r.json();
    return j.map(k => ({ t: Math.floor(k[0] / 1000), o: +k[1], h: +k[2], l: +k[3], c: +k[4], v: +k[5] }));
  }
  async function coinbase(sec) {
    const r = await fetch(`https://api.exchange.coinbase.com/products/PAXG-USD/candles?granularity=${sec}`, { cache: 'no-store' });
    if (!r.ok) throw new Error('coinbase ' + r.status);
    const j = await r.json();
    return j.map(k => ({ t: k[0], l: +k[1], h: +k[2], o: +k[3], c: +k[4], v: +k[5] })).sort((a, b) => a.t - b.t);
  }
  const SEC = { '5m': 300, '15m': 900, '1h': 3600 };
  async function candles(interval, limit) {
    try { return await binance(interval, limit); }
    catch (e) { return (await coinbase(SEC[interval])).slice(-limit); }
  }
  // Gold (CFD) trading hours: Sun 23:00 – Fri 22:00 UTC (winter), daily break 22:00–23:00 UTC.
  // In summer (DST in the US) everything is one hour earlier.
  function goldOpen(ts) {
    const d = new Date(ts * 1000);
    const summer = isUsDst(d);
    const h = d.getUTCHours() + (summer ? 1 : 0), wd = d.getUTCDay();
    if (wd === 6) return false;
    if (wd === 0) return h >= 23;
    if (wd === 5) return h < 22;
    return h !== 22;
  }
  function isUsDst(d) {
    const y = d.getUTCFullYear();
    const mar = new Date(Date.UTC(y, 2, 1)); const start = 7 + ((7 - mar.getUTCDay()) % 7) + 1; // 2nd Sunday March
    const nov = new Date(Date.UTC(y, 10, 1)); const end = 1 + ((7 - nov.getUTCDay()) % 7);     // 1st Sunday Nov
    const s = Date.UTC(y, 2, start, 7), e = Date.UTC(y, 10, end, 6);
    return d.getTime() >= s && d.getTime() < e;
  }

  // ---------- indicators ----------
  function ema(v, n) { const k = 2 / (n + 1); let e = v[0]; return v.map(x => (e = x * k + e * (1 - k))); }
  function rsi(v, n = 14) {
    const out = new Array(v.length).fill(50); let ag = 0, al = 0;
    for (let i = 1; i < v.length; i++) {
      const d = v[i] - v[i - 1], g = Math.max(d, 0), l = Math.max(-d, 0);
      if (i <= n) { ag += g / n; al += l / n; } else { ag = (ag * (n - 1) + g) / n; al = (al * (n - 1) + l) / n; }
      out[i] = al ? 100 - 100 / (1 + ag / al) : 100;
    }
    return out;
  }
  function atr(b, n = 14) {
    const tr = b.map((z, i) => i ? Math.max(z.h - z.l, Math.abs(z.h - b[i - 1].c), Math.abs(z.l - b[i - 1].c)) : z.h - z.l);
    return ema(tr, n);
  }
  function swings(b, k = 2) {
    const hs = [], ls = [];
    for (let j = k; j < b.length - k; j++) {
      let H = true, L = true;
      for (let m = 1; m <= k; m++) {
        if (!(b[j].h > b[j - m].h && b[j].h >= b[j + m].h)) H = false;
        if (!(b[j].l < b[j - m].l && b[j].l <= b[j + m].l)) L = false;
      }
      if (H) hs.push([j, b[j].h]); if (L) ls.push([j, b[j].l]);
    }
    return { hs, ls };
  }
  const known = (pts, i, k = 2) => pts.filter(p => p[0] + k <= i);

  function structure(b, sw) {
    let trend = 0, hiIdx = -1, loIdx = -1, chochBar = -999, bos = null, choch = null, ih = 0, il = 0;
    const kh = [], kl = [], out = [];
    for (let j = 0; j < b.length; j++) {
      while (ih < sw.hs.length && sw.hs[ih][0] + 2 <= j) kh.push(sw.hs[ih++]);
      while (il < sw.ls.length && sw.ls[il][0] + 2 <= j) kl.push(sw.ls[il++]);
      const c = b[j].c;
      if (kh.length && c > kh[kh.length - 1][1] && kh[kh.length - 1][0] !== hiIdx) {
        hiIdx = kh[kh.length - 1][0]; if (trend === -1) { chochBar = j; choch = kh[kh.length - 1][1]; }
        trend = 1; bos = kh[kh.length - 1][1];
      }
      if (kl.length && c < kl[kl.length - 1][1] && kl[kl.length - 1][0] !== loIdx) {
        loIdx = kl[kl.length - 1][0]; if (trend === 1) { chochBar = j; choch = kl[kl.length - 1][1]; }
        trend = -1; bos = kl[kl.length - 1][1];
      }
      out.push({ trend, chochBar, bos, choch });
    }
    return out;
  }
  function fvgs(b, i, look = 40) {
    const out = [];
    for (let j = Math.max(2, i - look); j <= i; j++) {
      if (b[j].l > b[j - 2].h) out.push([b[j - 2].h, b[j].l, 1, j]);
      if (b[j].h < b[j - 2].l) out.push([b[j].h, b[j - 2].l, -1, j]);
    }
    return out.filter(([lo, hi, d, j]) => {
      for (let m = j + 1; m <= i; m++) { if (d === 1 ? b[m].l <= lo : b[m].h >= hi) return false; }
      return true;
    });
  }

  // ---------- strategies (vote arrays) ----------
  function votes(b) {
    const c = b.map(z => z.c), n = b.length;
    const e20 = ema(c, 20), e50 = ema(c, 50), e12 = ema(c, 12), e26 = ema(c, 26);
    const macd = e12.map((x, i) => x - e26[i]), sig = ema(macd, 9), r = rsi(c);
    const vwap = [];
    for (let i = 0; i < n; i++) {
      let pv = 0, vv = 0; for (let j = Math.max(0, i - 114); j <= i; j++) { pv += (b[j].h + b[j].l + b[j].c) / 3 * b[j].v; vv += b[j].v; }
      vwap.push(vv ? pv / vv : c[i]);
    }
    const sw = swings(b), st = structure(b, sw);
    // 4h aggregation
    const h4 = [], h4i = [];
    b.forEach(z => { const k = Math.floor(z.t / 14400); const g = h4[h4.length - 1];
      if (!g || g.k !== k) h4.push({ k, h: z.h, l: z.l, c: z.c }); else { g.h = Math.max(g.h, z.h); g.l = Math.min(g.l, z.l); g.c = z.c; }
      h4i.push(h4.length - 1); });
    const sw4 = swings(h4, 1);
    const mt = (S, i, k) => { const hs = known(S.hs, i, k), ls = known(S.ls, i, k); if (hs.length < 2 || ls.length < 2) return 0;
      const up = hs[hs.length - 1][1] > hs[hs.length - 2][1] && ls[ls.length - 1][1] > ls[ls.length - 2][1];
      const dn = hs[hs.length - 1][1] < hs[hs.length - 2][1] && ls[ls.length - 1][1] < ls[ls.length - 2][1]; return up ? 1 : dn ? -1 : 0; };
    const S = [
      ['EMA-Trend 20/50', i => c[i] > e20[i] && e20[i] > e50[i] ? 1 : c[i] < e20[i] && e20[i] < e50[i] ? -1 : 0],
      ['Marktstruktur H1', i => { if (i < 12) return 0; const w = (a, z) => b.slice(a, z);
        const h0 = Math.max(...w(i - 11, i - 7).map(x => x.h)), h1 = Math.max(...w(i - 3, i + 1).map(x => x.h));
        const l0 = Math.min(...w(i - 11, i - 7).map(x => x.l)), l1 = Math.min(...w(i - 3, i + 1).map(x => x.l));
        return h1 > h0 && l1 > l0 ? 1 : h1 < h0 && l1 < l0 ? -1 : 0; }],
      ['MACD', i => macd[i] > sig[i] && macd[i] > 0 ? 1 : macd[i] < sig[i] && macd[i] < 0 ? -1 : 0],
      ['RSI-Momentum', i => r[i] >= 55 && r[i] <= 75 ? 1 : r[i] >= 25 && r[i] <= 45 ? -1 : 0],
      ['RSI-Umkehr', i => r[i] < 28 ? 1 : r[i] > 72 ? -1 : 0],
      ['VWAP (5 Tage)', i => c[i] > vwap[i] ? 1 : c[i] < vwap[i] ? -1 : 0],
      ['Ausbruch 20 Kerzen', i => { if (i < 21) return 0; const w = b.slice(i - 20, i);
        return c[i] > Math.max(...w.map(x => x.h)) ? 1 : c[i] < Math.min(...w.map(x => x.l)) ? -1 : 0; }],
      ['BOS (Strukturbruch)', i => st[i].trend],
      ['CHoCH (Trendwechsel)', i => i - st[i].chochBar <= 8 ? st[i].trend : 0],
      ['Markttechnik H1', i => mt(sw, i, 2)],
      ['Markttechnik 4h', i => h4i[i] < 10 ? 0 : mt(sw4, h4i[i], 1)],
      ['Liquiditäts-Sweep', i => { const hs = known(sw.hs, i), ls = known(sw.ls, i);
        for (let j = Math.max(0, i - 2); j <= i; j++) { const pl = ls.filter(p => p[0] < j - 2), ph = hs.filter(p => p[0] < j - 2);
          if (pl.length && b[j].l < pl[pl.length - 1][1] && b[j].c > pl[pl.length - 1][1]) return 1;
          if (ph.length && b[j].h > ph[ph.length - 1][1] && b[j].c < ph[ph.length - 1][1]) return -1; } return 0; }],
      ['Premium/Discount', i => { const hs = known(sw.hs, i), ls = known(sw.ls, i), tr = st[i].trend;
        if (!hs.length || !ls.length || !tr) return 0; const hi = hs[hs.length - 1][1], lo = ls[ls.length - 1][1]; if (hi <= lo) return 0;
        const p = (c[i] - lo) / (hi - lo); return tr === 1 && p < .5 ? 1 : tr === -1 && p > .5 ? -1 : 0; }],
    ];
    const start = Math.max(60, n - WIN - LOOK - 5);
    const M = S.map(([name, f]) => { const v = new Array(n).fill(0); for (let i = start; i < n; i++) v[i] = f(i); return { name, v }; });
    return { M, st, sw, start };
  }

  function confluence(b) {
    const { M, st, sw, start } = votes(b), n = b.length, last = n - 1;
    let score = 0, wsum = 0;
    const res = M.map(({ name, v }) => {
      let hits = 0, sig = 0;
      for (let i = Math.max(start, last - WIN); i < last - LOOK; i++) if (v[i]) { sig++; if ((b[i + LOOK].c - b[i].c) * v[i] > 0) hits++; }
      const rate = sig ? hits / sig : 0;
      const w = rate >= MIN_RATE && sig >= MIN_SIG ? (rate - .5) * Math.min(1, sig / 80) : 0;
      score += v[last] * w; wsum += w;
      return { name, vote: v[last], hitRate: Math.round(rate * 100), signals: sig, weight: +w.toFixed(3) };
    });
    const cf = wsum ? score / wsum : 0;
    let dir = cf >= .35 ? 'long' : cf <= -.35 ? 'short' : 'offen';
    const s = st[last];
    if (dir !== 'offen' && s.trend && (s.trend > 0) !== (dir === 'long')) dir = 'offen';
    const agree = res.filter(r => r.weight > 0 && r.vote && (r.vote > 0) === (cf > 0)).length;
    const active = res.filter(r => r.weight > 0).length;
    const hs = known(sw.hs, last), ls = known(sw.ls, last);
    return { dir, confidence: Math.round(Math.abs(cf) * 100), agree, active, strategies: res,
      trend: s.trend, bos: s.bos, choch: s.choch,
      swingHigh: hs.length ? hs[hs.length - 1][1] : null, swingLow: ls.length ? ls[ls.length - 1][1] : null,
      highs: hs.map(p => p[1]), lows: ls.map(p => p[1]), fvg: fvgs(b, last) };
  }

  // ---------- trade ideas (TP fixed) ----------
  function ideas(b, cf, a, tp, newsBlock) {
    const last = b[b.length - 1], p = last.c, out = { limit: null, stops: [], zonesR: [], zonesS: [], flip: null };
    const res = [...new Set(cf.highs.filter(h => h > p).concat(cf.fvg.filter(g => g[2] === -1 && g[0] > p).map(g => g[0])))].sort((x, y) => x - y);
    const sup = [...new Set(cf.lows.filter(l => l < p).concat(cf.fvg.filter(g => g[2] === 1 && g[1] < p).map(g => g[1])))].sort((x, y) => y - x);
    const merge = arr => { const o = []; arr.forEach(v => { if (!o.length || Math.abs(o[o.length - 1][0] - v) > a * 0.25) o.push([v, v]); else { o[o.length - 1][0] = Math.min(o[o.length - 1][0], v); o[o.length - 1][1] = Math.max(o[o.length - 1][1], v); } }); return o; };
    out.zonesR = merge(res).slice(0, 3).map(z => [Math.min(...z), Math.max(...z) + 0.8]);
    out.zonesS = merge(sup).slice(0, 3).map(z => [Math.min(...z) - 0.8, Math.max(...z)]);
    if (cf.dir === 'long') out.flip = cf.swingLow; else if (cf.dir === 'short') out.flip = cf.swingHigh;
    if (out.flip != null && Math.abs(out.flip - p) > 1.5 * a) {
      const near = cf.dir === 'long' ? sup.find(x => p - x <= 1.5 * a) : res.find(x => x - p <= 1.5 * a);
      if (near != null) out.flip = near;
    }
    if (newsBlock) return out;
    const r1 = v => Math.round(v * 10) / 10;
    if (cf.dir === 'long') {
      const lvl = sup.find(x => p - x <= 1.5 * a && p - x >= 0.3);
      const nextR = res[0];
      if (lvl != null && (nextR == null || nextR - lvl >= 3)) out.limit = { side: 'buy', entry: r1(lvl), tp: r1(lvl + tp), sl: r1(lvl - 4) };
    } else if (cf.dir === 'short') {
      const lvl = res.find(x => x - p <= 1.5 * a && x - p >= 0.3);
      const nextS = sup[0];
      if (lvl != null && (nextS == null || lvl - nextS >= 3)) out.limit = { side: 'sell', entry: r1(lvl), tp: r1(lvl - tp), sl: r1(lvl + 4) };
    }
    const w = b.slice(-6), hi = Math.max(...w.map(z => z.h)), lo = Math.min(...w.map(z => z.l));
    if (hi - lo < 1.5 * a) {
      if (cf.dir !== 'short') out.stops.push({ side: 'buy', entry: r1(hi + 0.7), tp: r1(hi + 0.7 + tp), sl: r1(hi + 0.7 - 4) });
      if (cf.dir !== 'long') out.stops.push({ side: 'sell', entry: r1(lo - 0.7), tp: r1(lo - 0.7 - tp), sl: r1(lo - 0.7 + 4) });
    }
    return out;
  }

  // ---------- main ----------
  async function run(opts) {
    const off = +opts.offset || 0, tf = opts.tf || '1h', tp = opts.tp || 2;
    const raw = await candles('1h', 1000);
    const h1 = raw.filter(z => goldOpen(z.t));
    if (h1.length < 300) throw new Error('zu wenig Daten');
    const sh = z => ({ t: z.t, o: z.o + off, h: z.h + off, l: z.l + off, c: z.c + off, v: z.v });
    const b = h1.map(sh);
    const a = atr(b), A = a[a.length - 1];
    const cf = confluence(b);
    let view = b.slice(-60);
    if (tf !== '1h') { const lim = tf === '5m' ? 144 : 96; view = (await candles(tf, lim + 40)).filter(z => goldOpen(z.t)).map(sh).slice(-lim); }
    const live = view[view.length - 1].c;
    const id = ideas(b, cf, A, tp, !!opts.newsBlock);
    const lastBar = raw[raw.length - 1];
    return { price: live, open: goldOpen(Math.floor(Date.now() / 1000)), dataTime: lastBar.t, atrH1: A, cf, ideas: id, view, tf };
  }

  // ---------- chart ----------
  function draw(cv, R, col) {
    const dpr = window.devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight;
    cv.width = W * dpr; cv.height = H * dpr;
    const x = cv.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W, H);
    const v = R.view, id = R.ideas, cf = R.cf;
    const pad = { l: 6, r: 62, t: 10, b: 18 };
    const lv = [];
    if (id.limit) lv.push(id.limit.entry, id.limit.tp, id.limit.sl);
    id.stops.forEach(s => lv.push(s.entry, s.tp, s.sl));
    let lo = Math.min(...v.map(z => z.l), ...lv), hi = Math.max(...v.map(z => z.h), ...lv);
    const pr = (hi - lo) * 0.06 || 1; lo -= pr; hi += pr;
    const Y = p => pad.t + (hi - p) / (hi - lo) * (H - pad.t - pad.b);
    const n = v.length, cw = (W - pad.l - pad.r) / (n + 4), X = i => pad.l + (i + 0.5) * cw;
    x.font = '10px ui-monospace,Menlo,monospace'; x.textBaseline = 'middle';
    // grid
    x.strokeStyle = col.line; x.lineWidth = 1; x.fillStyle = col.muted;
    const step = niceStep((hi - lo) / 5);
    for (let p = Math.ceil(lo / step) * step; p < hi; p += step) { const y = Y(p); x.globalAlpha = .5; x.beginPath(); x.moveTo(pad.l, y); x.lineTo(W - pad.r, y); x.stroke(); x.globalAlpha = 1; x.fillText(fmt(p, step < 1 ? 1 : 0), W - pad.r + 4, y); }
    const band = (a, b2, c, al) => { x.globalAlpha = al; x.fillStyle = c; x.fillRect(pad.l, Y(b2), W - pad.l - pad.r, Math.max(2, Y(a) - Y(b2))); x.globalAlpha = 1; };
    id.zonesR.forEach(z => band(z[0], z[1], col.loss, .16));
    id.zonesS.forEach(z => band(z[0], z[1], col.win, .16));
    cf.fvg.slice(-3).forEach(g => { if (g[1] < lo || g[0] > hi) return; x.globalAlpha = .12; x.fillStyle = g[2] > 0 ? col.win : col.loss; x.fillRect(X(n - 20), Y(g[1]), X(n) - X(n - 20), Math.max(1, Y(g[0]) - Y(g[1]))); x.globalAlpha = 1; });
    const used = [];
    const hline = (p, c, dash, label, w = 1.2) => { if (p == null || p < lo || p > hi) return; x.setLineDash(dash || []); x.strokeStyle = c; x.lineWidth = w; x.beginPath(); x.moveTo(pad.l, Y(p)); x.lineTo(W - pad.r, Y(p)); x.stroke(); x.setLineDash([]);
      if (label) { let lx = pad.l + 4; used.forEach(u => { if (Math.abs(u.y - Y(p)) < 12 && u.x + u.w + 6 > lx) lx = u.x + u.w + 6; });
        x.fillStyle = c; x.textAlign = 'left'; x.fillText(label, lx, Y(p) - 7); used.push({ x: lx, y: Y(p), w: x.measureText(label).width }); } };
    hline(cf.bos, col.bos, [6, 3, 2, 3], 'BOS ' + fmt(cf.bos, 1));
    hline(cf.choch, col.choch, [6, 3, 2, 3], 'CHoCH ' + fmt(cf.choch, 1));
    if (id.flip != null) hline(id.flip, col.muted, [2, 3], 'Kipp ' + fmt(id.flip, 1));
    // candles
    v.forEach((z, i) => { const up = z.c >= z.o; x.strokeStyle = x.fillStyle = up ? col.win : col.loss; x.lineWidth = 1;
      x.beginPath(); x.moveTo(X(i), Y(z.h)); x.lineTo(X(i), Y(z.l)); x.stroke();
      const y1 = Y(Math.max(z.o, z.c)), y2 = Y(Math.min(z.o, z.c)); x.fillRect(X(i) - cw * .32, y1, cw * .64, Math.max(1, y2 - y1)); });
    // orders
    const xs = X(n - 2), xe = W - pad.r;
    const seg = (p, c, dash, lbl, w = 1.6) => { if (p < lo || p > hi) return; x.setLineDash(dash || []); x.strokeStyle = c; x.lineWidth = w; x.beginPath(); x.moveTo(xs, Y(p)); x.lineTo(xe, Y(p)); x.stroke(); x.setLineDash([]); x.fillStyle = c; x.textAlign = 'right'; x.fillText(lbl, xe - 2, Y(p) - 7); };
    if (id.limit) { const L = id.limit; seg(L.entry, col.gold, [], (L.side === 'buy' ? 'Limit Buy ' : 'Limit Sell ') + fmt(L.entry, 1)); seg(L.tp, col.gold, [2, 2], 'TP ' + fmt(L.tp, 1)); seg(L.sl, col.loss, [4, 3], 'SL ' + fmt(L.sl, 1)); }
    id.stops.forEach(s => { const c = s.side === 'buy' ? col.win : col.loss; seg(s.entry, c, [6, 3], (s.side === 'buy' ? 'Buy Stop ' : 'Sell Stop ') + fmt(s.entry, 1)); seg(s.tp, col.gold, [2, 2], 'TP ' + fmt(s.tp, 1), 1); seg(s.sl, col.loss, [2, 3], 'SL ' + fmt(s.sl, 1), 1); });
    // last price tag
    const lp = v[n - 1].c; x.fillStyle = col.fg; x.fillRect(W - pad.r + 1, Y(lp) - 8, pad.r - 2, 16); x.fillStyle = col.bg; x.textAlign = 'left'; x.fillText(fmt(lp, 1), W - pad.r + 4, Y(lp));
    x.setLineDash([2, 2]); x.strokeStyle = col.fg; x.globalAlpha = .6; x.beginPath(); x.moveTo(pad.l, Y(lp)); x.lineTo(W - pad.r, Y(lp)); x.stroke(); x.setLineDash([]); x.globalAlpha = 1;
    // time labels
    x.fillStyle = col.muted; x.textAlign = 'center';
    const ev = Math.max(1, Math.round(n / 5));
    const WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'], p2 = q => String(q).padStart(2, '0');
    for (let i = ev; i < n; i += ev) { const d = new Date(v[i].t * 1000); x.fillText(R.tf === '1h' ? WD[d.getDay()] + ' ' + p2(d.getHours()) + 'h' : p2(d.getHours()) + ':' + p2(d.getMinutes()), X(i), H - 8); }
    x.textAlign = 'left';
  }
  function niceStep(r) { const p = Math.pow(10, Math.floor(Math.log10(r))); const f = r / p; return (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * p; }
  function fmt(v, d) { return new Intl.NumberFormat('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d }).format(v); }

  window.GSEngine = { run, draw, goldOpen, candles };
})();

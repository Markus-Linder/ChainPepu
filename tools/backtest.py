#!/usr/bin/env python3
"""Backtest of the Gold Sprint approach.

Part A (1 year, H1): walk-forward confluence direction. Every hour the strategy weights are
re-estimated from the previous 30 days only (no look-ahead); the resulting direction is scored
by whether price is in that direction 3 hours later.

Part B (last ~60 days, 5-minute bars): full trade simulation of the plan:
  - direction from Part A (H1 confluence, confidence >= 35, BOS trend agrees)
  - trades only in sessions 09:00-11:00 and 14:30-17:00 Europe/Berlin
  - market entry at the next 5m open, TP / SL in $, spread cost, stop to break-even at +1 $
  - same-bar ambiguity resolved pessimistically (stop first)
  - 15 min pause after a loss, max 3 losses per day, stop when the daily plan target is reached
  - full margin at 1:20, lots grow with equity, plan of 6,000 -> 60,000 EUR in 15 days
"""
import json, math, sys, urllib.request, datetime as dt
from zoneinfo import ZoneInfo

sys.path.insert(0, __file__.rsplit("/", 1)[0])
import confluence as C  # noqa: E402

BERLIN = ZoneInfo("Europe/Berlin")
FX, LEV = 1.094, 20
TRADES = [15, 14, 13, 12, 12, 11, 10, 10, 9, 9, 9, 8, 8, 8, 8]


def fetch(range_, interval):
    url = f"https://query1.finance.yahoo.com/v8/finance/chart/GC%3DF?range={range_}&interval={interval}"
    r = json.load(urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"}), timeout=30))
    r = r["chart"]["result"][0]
    q = r["indicators"]["quote"][0]
    return [{"t": t, "o": o, "h": h, "l": l, "c": c, "v": v or 0}
            for t, o, h, l, c, v in zip(r["timestamp"], q["open"], q["high"], q["low"], q["close"], q["volume"])
            if None not in (o, h, l, c)]


def fast_structure(b, x):
    """Incremental BOS/CHoCH trend for every bar (same rules as confluence.structure_state)."""
    sh, sl = x["sh"], x["sl"]
    trend, hi_idx, lo_idx, choch_bar = 0, -1, -1, -999
    ih = il = 0
    kh, kl = [], []
    out = []
    for j, z in enumerate(b):
        while ih < len(sh) and sh[ih][0] + 2 <= j:
            kh.append(sh[ih]); ih += 1
        while il < len(sl) and sl[il][0] + 2 <= j:
            kl.append(sl[il]); il += 1
        c = z["c"]
        if kh and c > kh[-1][1] and kh[-1][0] != hi_idx:
            hi_idx = kh[-1][0]
            if trend == -1: choch_bar = j
            trend = 1
        if kl and c < kl[-1][1] and kl[-1][0] != lo_idx:
            lo_idx = kl[-1][0]
            if trend == 1: choch_bar = j
            trend = -1
        out.append((trend, choch_bar))
    return out


def votes_matrix(b):
    x = C.context(b)
    st = fast_structure(b, x)
    names, M = [], []
    for name, f in C.STRATS:
        if f is C.s_bos:
            v = [s[0] for s in st]
        elif f is C.s_choch:
            v = [s[0] if i - s[1] <= 8 else 0 for i, s in enumerate(st)]
        elif f is C.s_premium_discount:
            v = []
            for i in range(len(b)):
                hs, ls = C.known(x["sh"], i), C.known(x["sl"], i)
                tr = st[i][0]
                if not hs or not ls or tr == 0 or hs[-1][1] <= ls[-1][1]:
                    v.append(0); continue
                pos = (b[i]["c"] - ls[-1][1]) / (hs[-1][1] - ls[-1][1])
                v.append(1 if tr == 1 and pos < .5 else -1 if tr == -1 and pos > .5 else 0)
        else:
            v = [f(b, i, x) if i >= 50 else 0 for i in range(len(b))]
        names.append(name); M.append(v)
    return names, M, st


def walk_forward(b, names, M, st, window=500, look=3):
    n = len(b)
    hit = [[1 if (i + look < n and M[s][i] and (b[i + look]["c"] - b[i]["c"]) * M[s][i] > 0) else 0
            for i in range(n)] for s in range(len(names))]
    sig = [[1 if M[s][i] else 0 for i in range(n)] for s in range(len(names))]
    dirs = [0] * n
    conf = [0.0] * n
    for i in range(window + 60, n):
        lo, hi = i - window, i - look  # only outcomes already known at bar i
        score = wsum = 0.0
        for s in range(len(names)):
            votes = sum(sig[s][lo:hi])
            if votes < C.MIN_SIGNALS: continue
            rate = sum(hit[s][lo:hi]) / votes
            if rate < C.MIN_RATE: continue
            w = (rate - .5) * min(1.0, votes / 80)
            score += M[s][i] * w; wsum += w
        cf = score / wsum if wsum else 0.0
        d = 1 if cf >= .35 else -1 if cf <= -.35 else 0
        if d and st[i][0] and st[i][0] != d:
            d = 0  # BOS trend disagrees
        dirs[i], conf[i] = d, cf
    return dirs, conf


def part_a(b, dirs, look=3):
    res = {}
    for i, d in enumerate(dirs):
        if not d or i + look >= len(b): continue
        m = dt.datetime.fromtimestamp(b[i]["t"], BERLIN).strftime("%Y-%m")
        ok = (b[i + look]["c"] - b[i]["c"]) * d > 0
        r = res.setdefault(m, [0, 0]); r[0] += ok; r[1] += 1
    return res


def in_session(ts):
    t = dt.datetime.fromtimestamp(ts, BERLIN)
    if t.weekday() >= 5: return False
    m = t.hour * 60 + t.minute
    return 540 <= m < 660 or 870 <= m < 1020


def part_b(h1, dirs, m5, tp=2.5, sl=3.5, spread=0.3, be=1.0, use_be=True, start=6000.0, optimistic=False):
    hour_dir = {}
    for i, z in enumerate(h1):
        hour_dir[z["t"] // 3600 * 3600 + 3600] = dirs[i]  # usable from the next hour on
    goal_f = 10 ** (1 / 15)
    eq, day_no, day_key = start, 0, None
    day_start = start
    trades, wins, losses_day, pause_until, trades_day = [], 0, 0, 0, 0
    daily = []
    i, n = 0, len(m5)
    while i < n:
        z = m5[i]
        dk = dt.datetime.fromtimestamp(z["t"], BERLIN).date()
        if dk != day_key:
            if day_key is not None and trades_day:
                daily.append((str(day_key), round(day_start), round(eq), trades_day))
                day_no += 1
            day_key, day_start, losses_day, trades_day = dk, eq, 0, 0
        idx = min(day_no, 14)
        target = day_start * goal_f
        d = hour_dir.get(z["t"] // 3600 * 3600, 0)
        if (not in_session(z["t"]) or d == 0 or z["t"] < pause_until or losses_day >= 3
                or eq >= target or trades_day >= TRADES[idx] or eq <= 0):
            i += 1; continue
        lots = math.floor(eq * FX / (z["o"] * 100 / LEV) * 100) / 100
        if lots <= 0: break
        entry = z["o"] + (spread / 2) * d
        stop = entry - sl * d
        take = entry + tp * d
        moved_be = False
        res, j = None, i
        while j < n:
            y = m5[j]
            hi_fav = (y["h"] - entry) * d if d > 0 else (entry - y["l"])
            lo_adv = (entry - y["l"]) if d > 0 else (y["h"] - entry)
            stop_dist = (entry - stop) * d
            hit_sl, hit_tp = lo_adv >= stop_dist, hi_fav >= tp
            if hit_sl and hit_tp:
                res = (tp if optimistic else (stop - entry) * d) - spread / 2; break
            if hit_sl:
                res = (stop - entry) * d - spread / 2; break
            if hit_tp:
                res = tp - spread / 2; break
            if use_be and not moved_be and hi_fav >= be:
                stop, moved_be = entry, True
            if not in_session(y["t"]) and j > i:
                res = ((y["c"] - entry) * d) - spread / 2; break  # close at session end
            j += 1
        if res is None: break
        pnl = res * lots * 100 / FX
        eq += pnl
        trades.append(res); trades_day += 1
        if res > 0: wins += 1
        elif res < -0.05:
            losses_day += 1; pause_until = m5[j]["t"] + 15 * 60
        i = j + 1
    if trades_day:
        daily.append((str(day_key), round(day_start), round(eq), trades_day))
    return {"equity": round(eq), "trades": len(trades), "winRate": round(wins / len(trades) * 100, 1) if trades else 0,
            "avgWin$": round(sum(t for t in trades if t > 0) / max(1, wins), 2),
            "avgLoss$": round(sum(t for t in trades if t < -0.05) / max(1, sum(1 for t in trades if t < -0.05)), 2),
            "be": sum(1 for t in trades if -0.05 <= t <= 0.05 or (-0.2 < t < 0)), "days": daily}


def main():
    h1 = fetch("1y", "1h")
    names, M, st = votes_matrix(h1)
    dirs, conf = walk_forward(h1, names, M, st)
    a = part_a(h1, dirs)
    tot = [sum(v[0] for v in a.values()), sum(v[1] for v in a.values())]
    print("PART A – Richtung 3h später (walk-forward, 1 Jahr H1)")
    for m, (ok, cnt) in sorted(a.items()):
        print(f"  {m}: {ok/cnt*100:5.1f} %  ({cnt} Signale)")
    print(f"  GESAMT: {tot[0]/tot[1]*100:.1f} % von {tot[1]} Signal-Stunden; Stunden ohne Richtung: {sum(1 for d in dirs if d == 0)}")
    m5 = fetch("60d", "5m")
    print(f"\nPART B – Plan-Simulation 5m ({dt.datetime.fromtimestamp(m5[0]['t'], BERLIN):%d.%m.} – {dt.datetime.fromtimestamp(m5[-1]['t'], BERLIN):%d.%m.%Y})")
    for label, kw in (("TP 2,5 / SL 3,5 / Einstand bei +1", {}),
                      ("TP 2,5 / SL 3,5 ohne Einstand", {"use_be": False}),
                      ("TP 3 / SL 3 / Einstand bei +1", {"tp": 3.0, "sl": 3.0}),
                      ("TP 2 / SL 4 / Einstand bei +1", {"tp": 2.0, "sl": 4.0})):
        r = part_b(h1, dirs, m5, **kw)
        days = r["days"]
        reached = next((k + 1 for k, d in enumerate(days) if d[2] >= 60000), None)
        print(f"  {label}: Endkonto {r['equity']:,} € nach {len(days)} Handelstagen, {r['trades']} Trades, "
              f"Treffer {r['winRate']} %, Ø Gewinn {r['avgWin$']} $, Ø Verlust {r['avgLoss$']} $"
              + (f", 60k an Tag {reached}" if reached else ""))
        if label.startswith("TP 2,5 / SL 3,5 / E"):
            for dkey, s0, s1, tn in days:
                print(f"     {dkey}: {s0:>8,} → {s1:>8,} €  ({tn} Trades)")


def extra():
    import random
    h1 = fetch("1y", "1h")
    names, M, st = votes_matrix(h1)
    dirs, _ = walk_forward(h1, names, M, st)
    m5 = fetch("60d", "5m")
    r = part_b(h1, dirs, m5, optimistic=True)
    print(f"OPTIMISTISCH (TP zuerst bei Doppeltreffer): Endkonto {r['equity']:,} €, Treffer {r['winRate']} %, {r['trades']} Trades")
    res = []
    for seed in range(30):
        random.seed(seed)
        rd = [random.choice((-1, 1)) for _ in dirs]
        res.append(part_b(h1, rd, m5)["equity"])
    res.sort()
    print(f"ZUFALLSRICHTUNG (30 Läufe, pessimistisch): Median {res[15]:,} €, beste {res[-1]:,} €, schlechteste {res[0]:,} €")


if __name__ == "__main__" and len(sys.argv) > 1 and sys.argv[1] == "extra":
    extra()
elif __name__ == "__main__":
    main()

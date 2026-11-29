#!/usr/bin/env python3
"""Honest strategy research on 2 years of H1 gold futures (GC=F).

Rules are fixed up front (standard textbook parameters, no tuning). Every strategy is
reported per year and against a random-direction baseline that uses the same entries,
stops and targets. Costs: 0.5 $ round trip (spread + slippage). If stop and target are
both inside one H1 bar, the stop is assumed first (pessimistic).

Results are in $ per 1 oz-unit move, i.e. multiply by lots*100 for account currency.
"""
import json, random, statistics, urllib.request, datetime as dt
from zoneinfo import ZoneInfo

BERLIN = ZoneInfo("Europe/Berlin")
COST = 0.5


def fetch(range_="2y", interval="1h"):
    url = f"https://query1.finance.yahoo.com/v8/finance/chart/GC%3DF?range={range_}&interval={interval}"
    r = json.load(urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"}), timeout=30))
    r = r["chart"]["result"][0]
    q = r["indicators"]["quote"][0]
    out = []
    for t, o, h, l, c in zip(r["timestamp"], q["open"], q["high"], q["low"], q["close"]):
        if None in (o, h, l, c):
            continue
        d = dt.datetime.fromtimestamp(t, BERLIN)
        out.append({"t": t, "d": d, "o": o, "h": h, "l": l, "c": c})
    return out


def ema(v, n):
    k, e, o = 2 / (n + 1), v[0], []
    for x in v:
        e = x * k + e * (1 - k); o.append(e)
    return o


def atr(b, n=14):
    tr = [b[0]["h"] - b[0]["l"]] + [max(b[i]["h"] - b[i]["l"], abs(b[i]["h"] - b[i - 1]["c"]), abs(b[i]["l"] - b[i - 1]["c"]))
                                    for i in range(1, len(b))]
    return ema(tr, n)


def run_trade(b, i, d, entry, stop, target, exit_hour=22, max_bars=48, trail_atr=None, a=None):
    """Simulate from bar i (entry already filled at `entry`). Returns pnl in $ and exit index."""
    for j in range(i, min(len(b), i + max_bars)):
        z = b[j]
        if trail_atr and a and j > i:
            ns = z["c"] - trail_atr * a[j] * d if d > 0 else None
            if d > 0:
                stop = max(stop, b[j - 1]["c"] - trail_atr * a[j - 1])
            else:
                stop = min(stop, b[j - 1]["c"] + trail_atr * a[j - 1])
        hit_s = (z["l"] <= stop) if d > 0 else (z["h"] >= stop)
        hit_t = target is not None and ((z["h"] >= target) if d > 0 else (z["l"] <= target))
        if hit_s:
            return (stop - entry) * d - COST, j
        if hit_t:
            return (target - entry) * d - COST, j
        if exit_hour is not None and z["d"].hour >= exit_hour:
            return (z["c"] - entry) * d - COST, j
    j = min(len(b) - 1, i + max_bars - 1)
    return (b[j]["c"] - entry) * d - COST, j


def session_breakout(b, range_from, range_to, trade_until, exit_hour, rr=1.0, rand=None):
    """Opening-range breakout: range between range_from..range_to (Berlin hours, bars starting
    in that window), then first break of high/low until trade_until. Stop = other side of range
    capped at 1x range, target = rr x range."""
    trades = []
    days = {}
    for i, z in enumerate(b):
        days.setdefault(z["d"].date(), []).append(i)
    for day, idx in days.items():
        if b[idx[0]]["d"].weekday() >= 5:
            continue
        rng = [i for i in idx if range_from <= b[i]["d"].hour < range_to]
        after = [i for i in idx if range_to <= b[i]["d"].hour < trade_until]
        if len(rng) < 1 or not after:
            continue
        hi = max(b[i]["h"] for i in rng); lo = min(b[i]["l"] for i in rng)
        R = hi - lo
        if R < 2:
            continue
        for i in after:
            z = b[i]
            up, dn = z["h"] > hi, z["l"] < lo
            if not (up or dn):
                continue
            if up and dn:
                break  # whipsaw bar, skip day
            d = 1 if up else -1
            if rand is not None:
                d = rand.choice((-1, 1))
            entry = hi if up else lo
            if rand is not None:
                entry = z["o"]
            stop = entry - R * d
            target = entry + rr * R * d
            pnl, _ = run_trade(b, i, d, entry, stop, target, exit_hour=exit_hour)
            trades.append((day, pnl, R))
            break
    return trades


def trend_pullback(b, rand=None):
    """4h-ish trend (EMA50 vs EMA200 on H1) + pullback to EMA20, ATR stop 1.5, target 3 ATR."""
    c = [z["c"] for z in b]
    e20, e50, e200, a = ema(c, 20), ema(c, 50), ema(c, 200), atr(b)
    trades, i = [], 210
    while i < len(b) - 1:
        z = b[i]
        up = e50[i] > e200[i] and z["l"] <= e20[i] < z["c"]
        dn = e50[i] < e200[i] and z["h"] >= e20[i] > z["c"]
        if (up or dn) and 8 <= z["d"].hour < 20 and z["d"].weekday() < 5:
            d = 1 if up else -1
            if rand is not None:
                d = rand.choice((-1, 1))
            entry = b[i + 1]["o"]
            pnl, j = run_trade(b, i + 1, d, entry, entry - 1.5 * a[i] * d, entry + 3 * a[i] * d, exit_hour=None, max_bars=72)
            trades.append((z["d"].date(), pnl, a[i]))
            i = j + 1
        else:
            i += 1
    return trades


def donchian_trend(b, n=55, rand=None):
    """Classic channel breakout on H1 (55 bars), 2 ATR stop, trailing 3 ATR, no fixed target."""
    a = atr(b)
    trades, i = [], n + 20
    while i < len(b) - 1:
        hi = max(z["h"] for z in b[i - n:i]); lo = min(z["l"] for z in b[i - n:i])
        z = b[i]
        if z["c"] > hi or z["c"] < lo:
            d = 1 if z["c"] > hi else -1
            if rand is not None:
                d = rand.choice((-1, 1))
            entry = b[i + 1]["o"]
            pnl, j = run_trade(b, i + 1, d, entry, entry - 2 * a[i] * d, None, exit_hour=None, max_bars=240,
                               trail_atr=3, a=a)
            trades.append((z["d"].date(), pnl, a[i]))
            i = j + 1
        else:
            i += 1
    return trades


def stats(tr):
    if not tr:
        return None
    p = [t[1] for t in tr]
    wins = [x for x in p if x > 0]; loss = [x for x in p if x <= 0]
    eq = peak = dd = 0.0
    for x in p:
        eq += x; peak = max(peak, eq); dd = max(dd, peak - eq)
    pf = sum(wins) / -sum(loss) if loss and sum(loss) < 0 else float("inf")
    return {"n": len(p), "win": round(len(wins) / len(p) * 100), "sum": round(sum(p), 1),
            "avg": round(sum(p) / len(p), 2), "pf": round(pf, 2), "dd": round(dd, 1)}


def by_year(tr):
    ys = {}
    for t in tr:
        ys.setdefault(t[0].year, []).append(t)
    return {y: stats(v) for y, v in sorted(ys.items())}


def main():
    b = fetch()
    print(f"Daten: {b[0]['d']:%d.%m.%Y} – {b[-1]['d']:%d.%m.%Y}, {len(b)} H1-Kerzen, Kosten {COST} $ pro Trade\n")
    tests = {
        "London-Ausbruch (Range 7–9 Uhr, bis 12 Uhr, Ziel 1R)": lambda r=None: session_breakout(b, 7, 9, 12, 17, 1.0, r),
        "London-Ausbruch (Ziel 2R)": lambda r=None: session_breakout(b, 7, 9, 12, 17, 2.0, r),
        "New-York-Ausbruch (Range 14–16 Uhr, bis 18 Uhr, Ziel 1R)": lambda r=None: session_breakout(b, 14, 16, 18, 22, 1.0, r),
        "New-York-Ausbruch (Ziel 2R)": lambda r=None: session_breakout(b, 14, 16, 18, 22, 2.0, r),
        "Asien-Range-Ausbruch (Range 1–8 Uhr, bis 16 Uhr, Ziel 1R)": lambda r=None: session_breakout(b, 1, 8, 16, 22, 1.0, r),
        "Trend-Rücksetzer (EMA50>200, Rücksetzer an EMA20, SL 1,5 ATR, TP 3 ATR)": lambda r=None: trend_pullback(b, r),
        "Trendfolge Donchian 55 (SL 2 ATR, Trailing 3 ATR)": lambda r=None: donchian_trend(b, 55, r),
    }
    for name, f in tests.items():
        tr = f()
        s = stats(tr)
        yrs = by_year(tr)
        rnd = []
        for seed in range(40):
            st = stats(f(random.Random(seed)))
            if st: rnd.append(st["sum"])
        rnd.sort()
        better = sum(1 for x in rnd if x < s["sum"]) / len(rnd) * 100 if rnd and s else 0
        print(name)
        if not s:
            print("  keine Trades\n"); continue
        print(f"  gesamt: {s['n']} Trades, Treffer {s['win']} %, Summe {s['sum']:+} $, Ø {s['avg']:+} $/Trade, "
              f"Profitfaktor {s['pf']}, max. Rückgang {s['dd']} $")
        for y, v in yrs.items():
            print(f"    {y}: {v['n']:3d} Trades, Treffer {v['win']} %, Summe {v['sum']:+} $, PF {v['pf']}")
        print(f"  Zufallsrichtung (40 Läufe): Median {rnd[len(rnd)//2]:+} $  → Strategie besser als {better:.0f} % der Zufallsläufe\n")


if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""Multi-strategy confluence for XAUUSD (GC=F data, shifted to broker prices).

Each strategy votes long (+1), short (-1) or neutral (0) on the latest H1 bar.
Every strategy is also back-tested on the last ~30 days of H1 bars: a vote counts as
a hit if the close LOOKAHEAD hours later lies in the voted direction (random = 50 %). The hit rate becomes the strategy's weight, so
strategies that currently work on gold count more than ones that do not.

Volume: Yahoo gives total futures volume per bar, not real bid/ask (order-flow) volume.
Buyer/seller volume is estimated per bar with the close-location method:
  buy share = (close - low) / (high - low), sell share = 1 - buy share.

Usage:
  python3 tools/confluence.py --offset 16.5 --out confluence.json
"""
import argparse, json, math, urllib.request, datetime as dt

LOOKAHEAD = 3
VWAP_BARS = 115  # about 5 trading days of H1 bars


def fetch(range_, interval):
    url = f"https://query1.finance.yahoo.com/v8/finance/chart/GC%3DF?range={range_}&interval={interval}"
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    r = json.load(urllib.request.urlopen(req, timeout=20))["chart"]["result"][0]
    q = r["indicators"]["quote"][0]
    out = []
    for t, o, h, l, c, v in zip(r["timestamp"], q["open"], q["high"], q["low"], q["close"], q["volume"]):
        if None not in (o, h, l, c):
            out.append({"t": t, "o": o, "h": h, "l": l, "c": c, "v": v or 0})
    return out


def ema(vals, n):
    k, e, out = 2 / (n + 1), vals[0], []
    for v in vals:
        e = v * k + e * (1 - k)
        out.append(e)
    return out


def rsi(vals, n=14):
    out, ag, al = [50.0] * len(vals), 0.0, 0.0
    for i in range(1, len(vals)):
        d = vals[i] - vals[i - 1]
        g, l = max(d, 0), max(-d, 0)
        if i <= n:
            ag += g / n; al += l / n
        else:
            ag = (ag * (n - 1) + g) / n; al = (al * (n - 1) + l) / n
        out[i] = 100 - 100 / (1 + ag / al) if al else 100.0
    return out


def buy_share(b):
    rng = b["h"] - b["l"]
    return 0.5 if rng <= 0 else (b["c"] - b["l"]) / rng


# ---------------- strategies: f(bars, i, ctx) -> -1/0/+1 ----------------
def s_ema_trend(b, i, x):
    c, e20, e50 = b[i]["c"], x["e20"][i], x["e50"][i]
    return 1 if c > e20 > e50 else -1 if c < e20 < e50 else 0


def s_structure(b, i, x):
    if i < 12: return 0
    hs = [max(z["h"] for z in b[j - 4:j]) for j in (i - 7, i + 1)]
    ls = [min(z["l"] for z in b[j - 4:j]) for j in (i - 7, i + 1)]
    return 1 if hs[1] > hs[0] and ls[1] > ls[0] else -1 if hs[1] < hs[0] and ls[1] < ls[0] else 0


def s_macd(b, i, x):
    m, s = x["macd"][i], x["sig"][i]
    return 1 if m > s and m > 0 else -1 if m < s and m < 0 else 0


def s_rsi_momo(b, i, x):
    r = x["rsi"][i]
    return 1 if 55 <= r <= 75 else -1 if 25 <= r <= 45 else 0


def s_rsi_reversion(b, i, x):
    r = x["rsi"][i]
    return 1 if r < 28 else -1 if r > 72 else 0


def s_vwap(b, i, x):
    return 1 if b[i]["c"] > x["vwap"][i] else -1 if b[i]["c"] < x["vwap"][i] else 0


def s_breakout(b, i, x):
    if i < 21: return 0
    hi = max(z["h"] for z in b[i - 20:i]); lo = min(z["l"] for z in b[i - 20:i])
    return 1 if b[i]["c"] > hi else -1 if b[i]["c"] < lo else 0


def s_volume_delta(b, i, x):
    d = x["cvd"][i] - x["cvd"][max(0, i - 6)]
    tot = sum(z["v"] for z in b[max(0, i - 6):i + 1]) or 1
    r = d / tot
    return 1 if r > 0.08 else -1 if r < -0.08 else 0


STRATS = [
    ("EMA-Trend 20/50", s_ema_trend),
    ("Marktstruktur H1", s_structure),
    ("MACD", s_macd),
    ("RSI-Momentum", s_rsi_momo),
    ("RSI-Umkehr", s_rsi_reversion),
    ("VWAP (5 Tage)", s_vwap),
    ("Ausbruch 20 Kerzen", s_breakout),
    ("Volumen-Delta 6h", s_volume_delta),
]


def context(b):
    closes = [z["c"] for z in b]
    e12, e26 = ema(closes, 12), ema(closes, 26)
    macd = [a - c for a, c in zip(e12, e26)]
    cvd, acc, vwap = [], 0.0, []
    for i, z in enumerate(b):
        acc += z["v"] * (2 * buy_share(z) - 1)
        cvd.append(acc)
        w = b[max(0, i - VWAP_BARS + 1):i + 1]
        vv = sum(y["v"] for y in w)
        vwap.append(sum((y["h"] + y["l"] + y["c"]) / 3 * y["v"] for y in w) / vv if vv else z["c"])
    return {"e20": ema(closes, 20), "e50": ema(closes, 50), "macd": macd, "sig": ema(macd, 9),
            "rsi": rsi(closes), "cvd": cvd, "vwap": vwap}


def evaluate(b, i, d):
    """Hit if the close LOOKAHEAD hours later is in the voted direction (coin flip = 50 %)."""
    return 1 if (b[i + LOOKAHEAD]["c"] - b[i]["c"]) * d > 0 else 0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--offset", type=float, default=0.0)
    ap.add_argument("--out", required=True)
    a = ap.parse_args()

    bars = fetch("1mo", "1h")
    for z in bars:
        for k in ("o", "h", "l", "c"):
            z[k] -= a.offset
    x = context(bars)
    n = len(bars)
    last = n - 1

    results, score, wsum = [], 0.0, 0.0
    for name, f in STRATS:
        hits = votes = 0
        for i in range(50, n - LOOKAHEAD):
            d = f(bars, i, x)
            if d:
                votes += 1
                hits += evaluate(bars, i, d)
        rate = hits / votes if votes else 0.0
        vote = f(bars, last, x)
        # weight: only strategies above coin-flip count, scaled by edge and sample size
        edge = max(0.0, rate - 0.5)
        weight = edge * min(1.0, votes / 40)
        score += vote * weight
        wsum += weight
        results.append({"name": name, "vote": vote, "hitRate": round(rate * 100), "signals": votes,
                        "weight": round(weight, 3)})

    conf = score / wsum if wsum else 0.0
    direction = "long" if conf >= 0.35 else "short" if conf <= -0.35 else "offen"

    recent = bars[-6:]
    bv = sum(z["v"] * buy_share(z) for z in recent)
    sv = sum(z["v"] * (1 - buy_share(z)) for z in recent)
    tot = bv + sv or 1
    out = {
        "updatedAt": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "price": round(bars[-1]["c"], 2),
        "direction": direction,
        "confidence": round(abs(conf) * 100),
        "score": round(conf, 3),
        "agree": sum(1 for r in results if r["vote"] != 0 and (r["vote"] > 0) == (conf > 0) and r["weight"] > 0),
        "active": sum(1 for r in results if r["weight"] > 0),
        "volume": {"buyPct": round(bv / tot * 100), "sellPct": round(sv / tot * 100), "hours": 6,
                   "note": "Schätzung aus Futures-Volumen (Schlusskurs-Lage), kein echtes Orderbuch"},
        "strategies": results,
        "test": {"lookaheadHours": LOOKAHEAD, "bars": n},
    }
    json.dump(out, open(a.out, "w", encoding="utf8"), ensure_ascii=False, indent=2)
    print(json.dumps({k: out[k] for k in ("direction", "confidence", "agree", "active", "volume")}, ensure_ascii=False))
    for r in results:
        print(f'{r["name"]:22} Stimme {r["vote"]:+d}  Treffer {r["hitRate"]:3d}%  Signale {r["signals"]:3d}  Gewicht {r["weight"]}')


if __name__ == "__main__":
    main()

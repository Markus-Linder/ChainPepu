#!/usr/bin/env python3
"""Build docs/news.json: USD high-impact events (plus key Fed events) for the gold app.

Usage: python3 tools/news_feed.py --out docs/news.json
"""
import argparse, json, urllib.request, datetime as dt

FEEDS = ["https://nfs.faireconomy.media/ff_calendar_thisweek.json",
         "https://nfs.faireconomy.media/ff_calendar_nextweek.json"]
KEY_WORDS = ("FOMC", "Federal Funds", "Fed Chair", "Powell", "CPI", "PCE", "Non-Farm", "GDP", "Unemployment",
             "ISM", "JOLTS", "ADP", "Retail Sales", "PPI")


def load(url):
    if not url.startswith("http"):
        return json.load(open(url, encoding="utf8"))
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        return json.load(urllib.request.urlopen(req, timeout=20))
    except Exception:
        return []


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", required=True)
    ap.add_argument("--src", nargs="*", help="optional local feed files instead of the web feeds")
    a = ap.parse_args()
    seen, events = set(), []
    raw = [load(u) for u in (a.src or FEEDS)]
    if not any(raw):
        print("feed not reachable, keeping", a.out)
        return
    for feed in raw:
        for e in feed:
            if e.get("country") != "USD":
                continue
            title = e.get("title", "")
            high = e.get("impact") == "High"
            key = any(k.lower() in title.lower() for k in KEY_WORDS) and e.get("impact") in ("High", "Medium")
            if not (high or key):
                continue
            try:
                t = dt.datetime.fromisoformat(e["date"]).astimezone(dt.timezone.utc)
            except Exception:
                continue
            k = (title, t.isoformat())
            if k in seen:
                continue
            seen.add(k)
            fed = any(w in title for w in ("FOMC", "Federal Funds", "Fed Chair", "Powell"))
            events.append({"title": title, "time": t.strftime("%Y-%m-%dT%H:%M:%SZ"),
                           "impact": e.get("impact"), "forecast": e.get("forecast", ""),
                           "previous": e.get("previous", ""),
                           "before": 30 if high or fed else 15, "after": 30 if fed else 15})
    events.sort(key=lambda x: x["time"])
    out = {"updatedAt": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), "events": events}
    json.dump(out, open(a.out, "w", encoding="utf8"), ensure_ascii=False, indent=2)
    print(len(events), "events ->", a.out)


if __name__ == "__main__":
    main()

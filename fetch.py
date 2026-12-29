"""Download every chart in catalog.py from Our World in Data into data/raw (cached).

    python fetch.py             fetch what is missing
    python fetch.py --refresh   fetch everything again
"""
import json, re, sys, time, urllib.error, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from catalog import measures

RAW = Path(__file__).parent / "data" / "raw"

def fname(chart):
    return re.sub(r"[^A-Za-z0-9]+", "_", chart)[:120]

def get(url, timeout=40):
    for attempt in range(3):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (data script)"})
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code in (403, 404):
                raise RuntimeError("OWID may not redistribute this data (403)" if e.code == 403 else "chart not found (404)")
            err = e
        except Exception as e:
            err = e
        time.sleep(1 + attempt)
    raise RuntimeError(str(err))

def fetch(chart, refresh):
    csv, meta = RAW / (fname(chart) + ".csv"), RAW / (fname(chart) + ".json")
    if csv.exists() and meta.exists() and not refresh:
        return chart, None
    slug, _, q = chart.partition("?")
    q = (q + "&" if q else "") + "csvType=full&useColumnShortNames=true"
    base = "https://ourworldindata.org/grapher/" + slug
    try:
        body, m = get(f"{base}.csv?{q}"), get(f"{base}.metadata.json?{q}")
        json.loads(m)
        csv.write_bytes(body); meta.write_bytes(m)
        return chart, None
    except Exception as e:
        return chart, str(e)

def main():
    RAW.mkdir(parents=True, exist_ok=True)
    refresh = "--refresh" in sys.argv
    charts = list(dict.fromkeys(c for m in measures() for c in m["chart"].split(" / ")))
    with ThreadPoolExecutor(6) as pool:
        failed = {c: e for c, e in pool.map(lambda c: fetch(c, refresh), charts) if e}
    (RAW / "_failed.json").write_text(json.dumps(failed, indent=1))
    print(f"{len(charts) - len(failed)}/{len(charts)} charts available")
    for c, e in failed.items():
        print("  FAILED", c, "-", e)

if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""Daily check of the watched companies and prize platforms (assets/challenges.json → "watch").

Each page is fetched; links whose words point to a prize, challenge or competition in electrical,
electronic, energy or communications work are compared with what was seen before, and new ones are
added to "found" with the date first seen. Nothing is translated or invented: the app shows them as
"noticed automatically – check the details at the source". Runs from .github/workflows/challenges.yml.
"""
import datetime, html, json, re, sys, urllib.parse, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "assets" / "challenges.json"
UA = "Mozilla/5.0 (compatible; EEHubChallengeWatch/1.0; +https://mohammedkk.github.io/)"
PRIZE = re.compile(r"\b(prize|challenge|competition|contest|award|xprize|hackathon|call for (?:ideas|solutions|proposals))\b", re.I)
FIELD = re.compile(r"\b(electric\w*|electronic\w*|energy|power|grid|batter\w*|storage|solar|wind|transformer\w*|semiconductor\w*|"
                   r"wireless|communication\w*|5g|6g|sensor\w*|robot\w*|drone\w*|motor\w*|charging|ev\b|hvdc|microgrid\w*|"
                   r"quantum|photonic\w*|ai\b|artificial intelligence|desalination|water|carbon|hydrogen|minerals?)\b", re.I)
SKIP = re.compile(r"(winners?|announces? \d+ |finalists? (?:named|announced)|webinar|careers?|privacy|cookie|login|sign[- ]?in|subscribe)", re.I)
A = re.compile(r"<a\b[^>]*href=[\"']([^\"'#]+)[\"'][^>]*>(.*?)</a>", re.I | re.S)


def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "text/html,application/xhtml+xml"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read(2_500_000).decode(r.headers.get_content_charset() or "utf-8", "replace")


def clean(t):
    t = re.sub(r"<[^>]+>", " ", t)
    return re.sub(r"\s+", " ", html.unescape(t)).strip()


def main():
    d = json.loads(DATA.read_text(encoding="utf-8"))
    today = datetime.date.today().isoformat()
    seen = {f["url"] for f in d.get("found", [])} | {i["url"] for i in d.get("items", [])}
    found, ok, failed = list(d.get("found", [])), 0, []
    for w in d.get("watch", []):
        try:
            page = fetch(w["url"]); ok += 1
        except Exception as e:  # a site that refuses robots or is down is skipped today
            failed.append(f'{w["name"]}: {type(e).__name__}'); continue
        for href, inner in A.findall(page):
            title = clean(inner)
            if not (12 <= len(title) <= 160): continue
            url = urllib.parse.urljoin(w["url"], html.unescape(href.strip()))
            if not url.startswith("http") or url in seen: continue
            text = title + " " + url.replace("-", " ").replace("/", " ")
            if not PRIZE.search(text) or not FIELD.search(text) or SKIP.search(title): continue
            seen.add(url)
            found.append({"title": title, "url": url, "source": w["name"], "seen": today})
    found.sort(key=lambda f: f["seen"], reverse=True)
    d["found"] = found[:120]
    d["checked"] = {"date": today, "pages": ok, "failed": failed}
    DATA.write_text(json.dumps(d, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"checked {ok} pages, {len(found) - len(d.get('found', []))} total found entries kept: {len(d['found'])}; failed: {failed}")


if __name__ == "__main__":
    sys.exit(main())

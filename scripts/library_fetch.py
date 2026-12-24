"""Fetches the library's openly licensed books from their own publishers (run by .github/workflows/library-books.yml).

Only the works listed here, only from the hosts listed here. Every file is checked to be a real PDF, shrunk when it is
large, and its licence lines are printed in the log. Results go to library/books/ and library-fetch-report.json.
"""
import json, re, subprocess, sys, urllib.parse, urllib.request
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]; OUT = ROOT / "library" / "books"
M = "https://www2.mvcc.edu/users/faculty/jfiore/"; IB = "https://www.ibiblio.org/kuphaldt/"
HOSTS = {"www2.mvcc.edu", "www.jimfiore.org", "www.ibiblio.org", "openstax.org", "assets.openstax.org", "vtechworks.lib.vt.edu", "ocw.mit.edu",
         "jheffero.w3.uvm.edu", "pressbooks.library.torontomu.ca"}
# Not here: Steer (NC State) and Bergmann (Rowan), whose sites refuse automatic downloads.
BOOKS = {   # file name: address, or (page to look in, pattern of the PDF link), or ("openstax", slug)
    "fiore-dc-circuits": M + "books/DCElectricalCircuitAnalysis.pdf", "fiore-ac-circuits": M + "books/ACElectricalCircuitAnalysis.pdf",
    "fiore-dc-lab": M + "books/LaboratoryManualForDCElectricalCircuits.pdf", "fiore-ac-lab": M + "books/LaboratoryManualForACElectricalCircuits.pdf",
    "fiore-semiconductors": M + "books/SemiconductorDevices.pdf", "fiore-semiconductors-lab": M + "books/LaboratoryManualForSemiconductorDevices.pdf",
    "fiore-opamps": M + "books/OperationalAmplifiersAndLinearICs_3E.pdf", "fiore-embedded": M + "books/EmbeddedControllers.pdf",
    "fiore-embedded-lab": M + "books/LaboratoryManualForEmbeddedControllers.pdf", "fiore-programming-lab": M + "books/LaboratoryManualForComputerProgramming.pdf",
    "hunt-digital-lab": M + "Resources/DigitalElectronics1LaboratoryManual.pdf",
    "kuphaldt-dc": IB + "electricCircuits/DC/DC.pdf", "kuphaldt-ac": IB + "electricCircuits/AC/AC.pdf",
    "kuphaldt-semiconductors": IB + "electricCircuits/Semi/SEMI.pdf", "kuphaldt-digital": IB + "electricCircuits/Digital/DIGI.pdf",
    "kuphaldt-instrumentation": (IB + "socratic/sinst/", r'href="([^"]*liii[^"]*\.pdf)"'),
    "openstax-calculus-1": ("openstax", "calculus-volume-1"), "openstax-calculus-2": ("openstax", "calculus-volume-2"), "openstax-calculus-3": ("openstax", "calculus-volume-3"),
    "openstax-physics-2": ("openstax", "university-physics-volume-2"), "openstax-physics-3": ("openstax", "university-physics-volume-3"),
    "ellingson-em-1": "https://vtechworks.lib.vt.edu/server/api/core/bitstreams/d275ff31-6bf9-48a8-8145-14cd9197f853/content",
    "ellingson-em-2": "https://vtechworks.lib.vt.edu/server/api/core/bitstreams/0a2690e9-be2c-4b50-802d-c74d6e77560f/content",
    "kirtley-power-systems": "https://ocw.mit.edu/courses/6-061-introduction-to-electric-power-systems-spring-2011/6_061_s11_textbook.pdf",
    "hefferon-linear-algebra": "https://jheffero.w3.uvm.edu/linearalgebra/book.pdf",
    "zywno-control": "https://pressbooks.library.torontomu.ca/controlsystems/open/download?type=pdf",
}

def get(url, limit=400_000_000):
    if urllib.parse.urlparse(url).hostname not in HOSTS: raise ValueError("host not listed: " + url)
    r = urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "EE-Hub-library/1.0 (+https://mohammedkk.github.io/library.html)"}), timeout=180)
    if urllib.parse.urlparse(r.url).hostname not in HOSTS: raise ValueError("moved to a host not listed: " + r.url)
    b = r.read(limit + 1)
    if len(b) > limit: raise ValueError("too large")
    return b

def address(v):
    if isinstance(v, str): return v
    if v[0] == "openstax":
        i = json.loads(get("https://openstax.org/apps/cms/api/v2/pages/?type=books.Book&slug=" + v[1]))["items"][0]["id"]
        j = json.loads(get(f"https://openstax.org/apps/cms/api/v2/pages/{i}/"))
        print("   openstax licence:", j.get("license_name")); return j.get("low_resolution_pdf_url") or j["high_resolution_pdf_url"]
    m = re.search(v[1], get(v[0]).decode("utf-8", "replace"))
    if not m: raise ValueError("no PDF link on " + v[0] + ": " + " ".join(re.findall(r'href="([^"]*(?:pdf|book|git)[^"]*)"', get(v[0]).decode("utf-8", "replace"))[:12]))
    return urllib.parse.urljoin(v[0], m.group(1).replace("&amp;", "&"))


# ---- course material: many PDFs become one book with a cover (source, authors, licence, what was changed) and a contents list
import html, io, tempfile, time
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, str(Path(__file__).parent)); import library_courses as LC
HOSTS |= {"www.math.hkust.edu.hk", "www.ece.uvic.ca", "do1.dr-chuck.com", "www.py4e.com", "engineering.purdue.edu", "digitalcommons.trinity.edu"}
BOOKS.update(LC.WEB)
KIND = {"N": ("Lecture notes", ["lecture-notes", "recitations", "problem-solving-notes", "recitation-notes"]), "P": ("Problem sets", ["problem-sets", "assignments", "design-assignments", "problem-set-solutions"]),
        "E": ("Exams", ["exams", "supplemental-exam-materials", "exam-solutions"]), "T": ("Textbook", ["open-textbooks"])}
OCW = "https://ocw.mit.edu"

def strip(t): return " ".join(html.unescape(re.sub(r"<[^>]+>", " ", t)).split())

def bundle(f, title, by, src, lic, parts, note):
    """parts: [(name, bytes)]. Pages that say they are outside the Creative Commons licence are left out."""
    from pypdf import PdfReader, PdfWriter
    from reportlab.pdfgen import canvas
    from reportlab.lib.utils import simpleSplit
    w, used, cut = PdfWriter(), [], 0; b = io.BytesIO(); w.add_blank_page(595, 842)
    for name, data in parts:
        try:
            r = PdfReader(io.BytesIO(data)); keep = []
            if r.is_encrypted: r.decrypt("")
            for pg in r.pages:
                t = (pg.extract_text() or "")
                if re.search(r"excluded from (our|the) Creative\s+Commons|All rights reserved", " ".join(t.split()), re.I): cut += 1
                else: keep.append(pg)
            if not keep or len(keep) < 0.5 * len(r.pages): print("   left out:", name); continue
            at = len(w.pages)
            for pg in keep: w.add_page(pg)
            w.add_outline_item(title=name[:110], page_number=at); used.append(name)
        except Exception as e: print("   unreadable:", name, repr(e)[:90])
    if not used: raise ValueError("nothing usable")
    c = canvas.Canvas(b, pagesize=(595, 842)); y = 720
    for txt, size, gap in [(title, 22, 30), (by, 13, 26), ("Source: " + src, 10, 16), ("Licence: " + lic, 10, 16), (note + (f" {cut} page(s) with third-party material outside this licence were left out." if cut else ""), 10, 16), ("Collected for the Electrical Engineering Hub library, mohammedkk.github.io. The authors do not endorse this copy.", 10, 24)]:
        c.setFont("Helvetica-Bold" if size > 20 else "Helvetica", size)
        for ln in simpleSplit(txt, c._fontname, size, 460): c.drawString(66, y, ln); y -= size * 1.35
        y -= gap - size
    c.showPage(); c.save(); w.pages[0].merge_page(PdfReader(io.BytesIO(b.getvalue())).pages[0]); w.add_metadata({"/Title": title, "/Author": by}); w.compress_identical_objects()
    with open(f, "wb") as o: w.write(o)
    return used, cut

def ocw(slug, kind):
    base = f"{OCW}/courses/{slug}/"; h = get(base + "download/").decode("utf-8", "replace"); home = get(base).decode("utf-8", "replace")
    title = strip(re.search(r"<title>([^<|]+)", home).group(1)); who = list(dict.fromkeys(strip(x) for x in re.findall(r'class="course-info-instructor[^"]*"[^>]*>(.*?)</a>', home, re.S)))[:6]
    seg = {m.group(1): h[m.end():] for m in re.finditer(r'id="resource-list-container-([a-z-]+)"', h)}
    for k in seg: seg[k] = re.split(r'id="resource-list-container-', seg[k])[0]
    items = []
    for c in KIND[kind][1]:
        if c not in seg: continue
        pages = [seg[c]]   # the download page shows ten files of a kind; the kind's own page lists them all
        for n in range(1, 12):
            try: q = get(base + f"resources/{c}/" + (f"page/{n}/" if n > 1 else "")).decode("utf-8", "replace")
            except Exception: break
            pages.append(q[q.find("<main"):] if "<main" in q else q)
            if f"resources/{c}/page/{n + 1}/" not in q: break
        for href, txt in re.findall(r'<a[^>]+href="([^"]*/resources/[^"]+)"[^>]*>(.*?)</a>', " ".join(pages), re.S):
            if re.search(r"/resources/[a-z-]+/page/", href) or href.rstrip("/").endswith("/resources/" + c): continue
            if (t := strip(txt)) and href.rstrip("/") not in [x[0].rstrip("/") for x in items]: items.append((href, t, c))
    def one(it):
        try:
            time.sleep(0.3); p = get(urllib.parse.urljoin(base, it[0])).decode("utf-8", "replace")
            m = re.search(r'href="([^"]+\.pdf)"', p, re.I)
            if not m: return None
            d = get(urllib.parse.urljoin(OCW, m.group(1)));  return (it[1], d, it[2], urllib.parse.urljoin(OCW, m.group(1))) if d[:1024].find(b"%PDF-") >= 0 else None
        except Exception as e: print("   missing:", it[1], repr(e)[:80]); return None
    with ThreadPoolExecutor(4) as ex: got = [x for x in ex.map(one, items) if x]
    seen, parts = set(), []
    for g in got:
        if g[3] in seen: continue
        seen.add(g[3]); parts.append(g)
    sol = [g for g in parts if "solution" in g[2] or re.search(r"solution|answer|_sol|soln", g[0] + g[3], re.I)]
    num = lambda s: [int(x) if x.isdigit() else x for x in re.split(r"(\d+)", s.lower())]
    if kind in "PE": parts = sorted(parts, key=lambda g: ([x for x in num(re.sub(r".*/[0-9a-f]{32}_", "", g[3])) if isinstance(x, int)][-1:] or [999], g in sol, num(g[0])))
    return title, ", ".join(who), base, parts, len(sol)

JOBS = {f"{p}-{dict(N='notes', P='problems', E='exams', T='textbook')[k]}": (s, k) for p, s, ks in LC.MIT for k in ks}

def make(name, f):
    if name in JOBS:
        s, k = JOBS[name]; title, who, src, parts, nsol = ocw(s, k); what = KIND[k][0] + (" with solutions" if nsol and k in "PE" else "")
        used, cut = bundle(f, f"{title}: {what}", (who + " · " if who else "") + "Massachusetts Institute of Technology, MIT OpenCourseWare", src, "Creative Commons BY-NC-SA 4.0 (creativecommons.org/licenses/by-nc-sa/4.0)", [(a, b) for a, b, *_ in parts], "Changes: the course's separate PDF files were joined into this one.")
        return {"title": f"{title}: {what}", "by": who, "url": src, "parts": len(used), "solutions": nsol, "cut": cut}
    t, kind, names = LC.KUP[name]; parts = []
    for n in names.split():
        try: parts.append((n, get(f"{IB}socratic/{kind}/{n}.pdf")))
        except Exception as e: print("   missing:", n, repr(e)[:80])
    from pypdf import PdfReader
    def label(n, d):
        try:
            x = [" ".join(l.split()) for l in (PdfReader(io.BytesIO(d)).pages[0].extract_text() or "").splitlines() if len(l.strip()) > 3]
            i = next((i for i, l in enumerate(x) if l.startswith("©")), 0)   # a module's name stands just above its copyright line
            return x[i - 1] if i else next((l for l in x if not re.search(r"modular electronics|copyright|kuphaldt|creative", l, re.I)), n)
        except Exception: return n
    used, cut = bundle(f, t, "Tony R. Kuphaldt", f"{IB}socratic/{kind}/", "Creative Commons BY 4.0 (creativecommons.org/licenses/by/4.0)", [(label(n, d), d) for n, d in parts], "Changes: separate PDF files were joined into this one.")
    return {"title": t, "by": "Tony R. Kuphaldt", "url": f"{IB}socratic/{kind}/", "parts": len(used), "cut": cut}

for x in list(JOBS) + list(LC.KUP): BOOKS[x] = None

rep, want = {}, set(sys.argv[1:]) or set(BOOKS)
if sys.argv[1:] and sys.argv[1].startswith("part"):   # part1/4 ...: every fourth missing book, so that four runs share the work
    a, b = map(int, sys.argv[1][4:].split("/")); want = set([n for n in BOOKS if not (OUT / (n + ".pdf")).exists()][a - 1::b])
for name, v in BOOKS.items():
    f = OUT / (name + ".pdf")
    if name not in want or f.exists(): continue
    print("==", name, flush=True)
    try:
        extra = {}
        if v is None: extra = make(name, f); u = extra["url"]; size = f.stat().st_size; print("  ", extra, flush=True)
        else:
            u = address(v); print("  ", u); b = get(u)
            if b[:1024].find(b"%PDF-") < 0: raise ValueError("not a PDF: " + repr(b[:60]))
            f.write_bytes(b); size = len(b)
        if size > (4_000_000 if v is None else 25_000_000):
            t = f.with_suffix(".small.pdf")   # Ubuntu lets Ghostscript write only .pdf-like names
            subprocess.run(["gs", "-q", "-dNOPAUSE", "-dBATCH", "-dSAFER", "-sDEVICE=pdfwrite", "-dCompatibilityLevel=1.6", "-dPDFSETTINGS=/ebook", "-dColorImageResolution=110", "-dGrayImageResolution=110", f"-sOutputFile={t}", str(f)], check=True, timeout=1500)
            if t.stat().st_size < size: t.replace(f)
            else: t.unlink()
        if f.stat().st_size > 95_000_000: raise ValueError(f"still {f.stat().st_size} bytes after shrinking")
        info = subprocess.run(["pdfinfo", str(f)], capture_output=True, text=True).stdout
        pages = int(re.search(r"Pages:\s+(\d+)", info).group(1))
        head = subprocess.run(["pdftotext", "-l", "14", str(f), "-"], capture_output=True, text=True).stdout
        lic = [" ".join(l.split())[:220] for l in head.splitlines() if re.search(r"licen[sc]e|creative commons|copyright|redistribut", l, re.I)][:8]
        rep[name] = {**extra, "url": u, "bytes": f.stat().st_size, "original": size, "pages": pages, "licence": lic}
        print("  ", pages, "pages", f.stat().st_size, "bytes"); print("\n".join("   | " + x for x in lic), flush=True)
    except Exception as e:
        f.unlink(missing_ok=True); f.with_suffix(".small.pdf").unlink(missing_ok=True); rep[name] = {"error": repr(e)[:300]}; print("   FAILED", repr(e)[:300], flush=True)
(ROOT / "library-fetch-report.json").write_text(json.dumps(rep, ensure_ascii=False, indent=1), encoding="utf-8")
print("fetched", sum("pages" in r for r in rep.values()), "of", len(rep))

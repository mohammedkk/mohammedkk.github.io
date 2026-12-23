"""Fetches the library's openly licensed books from their own publishers (run by .github/workflows/library-books.yml).

Only the works listed here, only from the hosts listed here. Every file is checked to be a real PDF, shrunk when it is
large, and its licence lines are printed in the log. Results go to library/books/ and library-fetch-report.json.
"""
import json, re, subprocess, sys, urllib.parse, urllib.request
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]; OUT = ROOT / "library" / "books"
M = "https://www2.mvcc.edu/users/faculty/jfiore/"; IB = "https://www.ibiblio.org/kuphaldt/"
HOSTS = {"www2.mvcc.edu", "www.jimfiore.org", "www.ibiblio.org", "openstax.org", "assets.openstax.org", "vtechworks.lib.vt.edu", "ocw.mit.edu",
         "hefferon.net", "joshua.smcvt.edu", "repository.lib.ncsu.edu", "kucukdemiral.github.io", "pressbooks.library.torontomu.ca", "rdw.rowan.edu"}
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
    "hefferon-linear-algebra": ("https://hefferon.net/linearalgebra/", r'href="([^"]*book\.pdf)"'),
    "steer-microwave": "https://repository.lib.ncsu.edu/server/api/core/bitstreams/a20b497c-5449-44ad-a010-80b1becbe5ec/content",
    "feedback-control": "https://kucukdemiral.github.io/cs-notes/CS_Lecture_Notes.pdf",
    "zywno-control": "https://pressbooks.library.torontomu.ca/controlsystems/open/download?type=pdf",
    "bergmann-mips": ("https://rdw.rowan.edu/oer/9", r'href="([^"]*viewcontent\.cgi[^"]*)"'),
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
        j = json.loads(get("https://openstax.org/apps/cms/api/v2/pages/?type=books.Book&fields=title,license_name,high_resolution_pdf_url,low_resolution_pdf_url&slug=" + v[1]))["items"][0]
        print("   openstax licence:", j.get("license_name")); return j.get("low_resolution_pdf_url") or j["high_resolution_pdf_url"]
    m = re.search(v[1], get(v[0]).decode("utf-8", "replace"))
    if not m: raise ValueError("no PDF link on " + v[0])
    return urllib.parse.urljoin(v[0], m.group(1).replace("&amp;", "&"))

rep, want = {}, set(sys.argv[1:]) or set(BOOKS)
for name, v in BOOKS.items():
    f = OUT / (name + ".pdf")
    if name not in want or f.exists(): continue
    print("==", name, flush=True)
    try:
        u = address(v); print("  ", u); b = get(u)
        if b[:1024].find(b"%PDF-") < 0: raise ValueError("not a PDF: " + repr(b[:60]))
        f.write_bytes(b); size = len(b)
        if size > 25_000_000:
            t = f.with_suffix(".tmp")
            subprocess.run(["gs", "-q", "-dNOPAUSE", "-dBATCH", "-dSAFER", "-sDEVICE=pdfwrite", "-dCompatibilityLevel=1.6", "-dPDFSETTINGS=/ebook", "-dColorImageResolution=110", "-dGrayImageResolution=110", f"-sOutputFile={t}", str(f)], check=True, timeout=1500)
            if t.stat().st_size < size: t.replace(f)
            else: t.unlink()
        if f.stat().st_size > 60_000_000: raise ValueError(f"still {f.stat().st_size} bytes after shrinking")
        info = subprocess.run(["pdfinfo", str(f)], capture_output=True, text=True).stdout
        pages = int(re.search(r"Pages:\s+(\d+)", info).group(1))
        head = subprocess.run(["pdftotext", "-l", "14", str(f), "-"], capture_output=True, text=True).stdout
        lic = [" ".join(l.split())[:220] for l in head.splitlines() if re.search(r"licen[sc]e|creative commons|copyright|redistribut", l, re.I)][:8]
        rep[name] = {"url": u, "bytes": f.stat().st_size, "original": size, "pages": pages, "licence": lic}
        print("  ", pages, "pages", f.stat().st_size, "bytes"); print("\n".join("   | " + x for x in lic), flush=True)
    except Exception as e:
        f.unlink(missing_ok=True); f.with_suffix(".tmp").unlink(missing_ok=True); rep[name] = {"error": repr(e)[:300]}; print("   FAILED", repr(e)[:300], flush=True)
(ROOT / "library-fetch-report.json").write_text(json.dumps(rep, ensure_ascii=False, indent=1), encoding="utf-8")
print("fetched", sum("pages" in r for r in rep.values()), "of", len(rep))

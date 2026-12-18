#!/usr/bin/env python3
"""Build the per-lab pages (labs/<id>.html) and the simulator pages (sim/*.html).

The lab data lives in index.html (the `const teach=[...]` array), so the site has
one source of truth. After you edit a lab on the home page, run:

    python3 scripts/build_pages.py

It rewrites labs/, sim/, the Course list in index.html and sitemap.xml.
"""
import html, json, pathlib, re, datetime

ROOT = pathlib.Path(__file__).resolve().parent.parent
SITE = "https://mohammedkk.github.io"
TODAY = datetime.date.today().isoformat()
STAGE = {1: ("المرحلة الأولى", "First stage"), 2: ("المرحلة الثانية", "Second stage"),
         3: ("المرحلة الثالثة", "Third stage"), 4: ("المرحلة الرابعة", "Fourth stage"),
         5: ("مختبرات أخرى", "Other labs")}

# Simulators: id -> (ar title, en title, ar blurb, en blurb, labs that link to it)
SIMS = {
    "resistor": ("حاسبة الترميز اللوني للمقاومات", "Resistor colour code calculator",
                 "اختر ألوان الحلقات لتعرف قيمة المقاومة، أو اكتب القيمة لتعرف ألوانها.",
                 "Pick the band colours to get the value, or type a value to get its colours.",
                 ["fund", "elec2"]),
    "capacitor": ("محاكي شحن وتفريغ المتسعة", "Capacitor charging and discharging",
                  "غيّر R وC والجهد وشاهد منحنى الشحن والتفريغ والثابت الزمني τ.",
                  "Change R, C and the supply and watch the charge and discharge curves and τ.",
                  ["fund"]),
    "gates": ("محاكي البوابات المنطقية وجداول الحقيقة", "Logic gates and truth tables",
              "شغّل المداخل وشاهد الخرج وجدول الحقيقة لكل بوابة.",
              "Toggle the inputs and see the output and the truth table of each gate.",
              ["logic", "dig", "fpga"]),
}

esc = lambda s: html.escape(str(s), quote=True)
bi = lambda a, e: f'<span lang="ar">{esc(a)}</span><span lang="en">{esc(e)}</span>'


def load_teach():
    s = (ROOT / "index.html").read_text(encoding="utf-8")
    m = re.search(r"const teach=(\[.*?\]);\n", s, re.S)
    return json.loads(m.group(1))


HEAD_JS = """<script>(()=>{const r=document.documentElement;let l='ar',m='auto';try{l=localStorage.getItem('mhk-lang')||'ar';m=localStorage.getItem('mhk-mode')||'auto'}catch(e){}
r.dataset.lang=l;r.lang=l;r.dir=l==='ar'?'rtl':'ltr';
const h=+new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Baghdad',hour:'numeric',hour12:false}).format(new Date());
r.dataset.theme=(m==='dark'||(m==='auto'&&(h<6||h>=17)))?'dark':'light'})()</script>"""

TAIL_JS = """<script>(()=>{const r=document.documentElement,b=document.getElementById('lng');
const set=()=>{b.textContent=r.dataset.lang==='ar'?'English':'العربية'};set();
b.addEventListener('click',()=>{const l=r.dataset.lang==='ar'?'en':'ar';r.dataset.lang=l;r.lang=l;r.dir=l==='ar'?'rtl':'ltr';try{localStorage.setItem('mhk-lang',l)}catch(e){}set()});
const s=document.getElementById('shr');if(s)s.addEventListener('click',async()=>{const u=location.href.split('#')[0];try{if(navigator.share)await navigator.share({title:document.title,url:u});else{await navigator.clipboard.writeText(u);s.querySelector('[lang=ar]').textContent='تم نسخ الرابط ✓';s.querySelector('[lang=en]').textContent='Link copied ✓'}}catch(e){}});
if('serviceWorker' in navigator)addEventListener('load',()=>navigator.serviceWorker.register('/sw.js').catch(()=>{}))})()</script>"""


def page(path, title, desc, body, ld, crumbs):
    """crumbs: list of (ar, en, url or None)."""
    url = f"{SITE}/{path}"
    trail = " › ".join(f'<a href="{u}">{bi(a, e)}</a>' if u else bi(a, e) for a, e, u in crumbs)
    bc = {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": i + 1, "name": e, **({"item": SITE + u} if u else {})}
        for i, (a, e, u) in enumerate(crumbs)]}
    lds = "".join(f'<script type="application/ld+json">{json.dumps(x, ensure_ascii=False)}</script>\n' for x in [ld, bc] if x)
    return f"""<!DOCTYPE html>
<html lang="ar" dir="rtl" data-lang="ar">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{esc(title)}</title>
<meta name="description" content="{esc(desc)}">
<link rel="canonical" href="{url}">
<meta property="og:title" content="{esc(title)}">
<meta property="og:description" content="{esc(desc)}">
<meta property="og:url" content="{url}">
<meta property="og:type" content="website">
<meta property="og:image" content="{SITE}/og-image.png">
<meta property="og:locale" content="ar_IQ">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/icons/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">
<link rel="manifest" href="/manifest.webmanifest">
<meta name="theme-color" content="#0b4f6c">
{lds}<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;700&family=IBM+Plex+Sans:wght@400;500;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/assets/sub.css">
{HEAD_JS}
</head>
<body>
<header class="top"><div class="w"><a class="brand" href="/"><img src="/icons/icon-192.png" alt="" width="30" height="30">{bi('بوابة الهندسة الكهربائية', 'Electrical Engineering Hub')}</a>
<div class="acts"><button id="lng" type="button">English</button></div></div></header>
<main>
<nav class="crumb" aria-label="breadcrumb">{trail}</nav>
{body}
</main>
<footer>{bi('بوابة الهندسة الكهربائية · إعداد م. محمد حمزة خضر، قسم الهندسة الكهربائية، جامعة واسط', 'Electrical Engineering Hub · by Mohammed Hamzah Khudhur, Department of Electrical Engineering, University of Wasit')}</footer>
{TAIL_JS}
</body>
</html>
"""


def vlink(t, v):
    return "https://www.youtube.com/watch?v=" + v[0] + (("&list=" + t["pl"]) if t.get("pl") else "")


def course_ld(t):
    c = {"@context": "https://schema.org", "@type": "Course", "name": t["en"], "alternateName": t["ar"],
         "description": t["ae"], "url": f"{SITE}/labs/{t['id']}.html", "inLanguage": ["ar", "en"],
         "educationalLevel": STAGE[t["s"]][1] + ", B.Sc. Electrical Engineering",
         "provider": {"@type": "CollegeOrUniversity", "name": "University of Wasit", "sameAs": "https://uowasit.edu.iq"},
         "author": {"@type": "Person", "name": "Mohammed Hamzah Khudhur", "url": SITE + "/"},
         "isAccessibleForFree": True}
    if t.get("pl"):
        c["hasPart"] = {"@type": "CreativeWork", "name": "Video playlist", "url": "https://www.youtube.com/playlist?list=" + t["pl"]}
    return c


def lab_page(t, teach):
    vids = sum(len(e[4]) for e in t["x"])
    chips = [bi(*STAGE[t["s"]])]
    if t["n"]: chips.append(bi(f"{t['n']} تجربة", f"{t['n']} experiments"))
    if vids: chips.append(bi(f"{vids} فيديو", f"{vids} videos"))
    acts = (f'<a class="tbtn" href="{esc(t["pdf"])}" download>📄 {bi("تحميل الملزمة", "Download manual")}</a>' if t["pdf"]
            else f'<span class="tbtn off">📄 {bi("الملزمة: تُضاف قريباً", "Manual: coming soon")}</span>')
    if t["pl"]:
        acts += f'<a class="tbtn tpl" href="https://www.youtube.com/playlist?list={esc(t["pl"])}" target="_blank" rel="noopener">▶ {bi("قائمة التشغيل كاملة", "Full playlist")}</a>'
    acts += f'<button class="tbtn ghost" id="shr" type="button">{bi("مشاركة الصفحة", "Share this page")}</button>'
    if t["x"]:
        rows = "".join(
            f'<li><span class="el">{bi(e[0], e[1])}</span><span>{bi(e[2], e[3])}</span><span class="ev">'
            + "".join(f'<a href="{esc(vlink(t, v))}" target="_blank" rel="noopener">▶ {bi("الجزء " + str(v[1]), "Part " + str(v[1])) if v[1] else bi("شاهد", "Watch")}</a>' for v in e[4])
            + "</span></li>" for e in t["x"])
        exp = f'<h2>{bi("التجارب وفيديوهاتها", "Experiments and videos")}</h2><ol class="ex">{rows}</ol>'
    else:
        exp = f'<h2>{bi("التجارب", "Experiments")}</h2><p class="note">{bi("فيديوهات تجارب هذا المختبر تُضاف قريباً.", "Experiment videos for this lab are coming soon.")}</p>'
    sims = [k for k, v in SIMS.items() if t["id"] in v[4]]
    simh = ""
    if sims:
        simh = f'<h2>{bi("جرّب بنفسك", "Try it yourself")}</h2><div class="sims">' + "".join(
            f'<a href="/sim/{k}.html"><b>{bi(SIMS[k][0], SIMS[k][1])}</b>{bi(SIMS[k][2], SIMS[k][3])}</a>' for k in sims) + "</div>"
    same = [x for x in teach if x["s"] == t["s"] and x["id"] != t["id"]]
    rel = ""
    if same:
        rel = f'<h2>{bi("مختبرات أخرى في " + STAGE[t["s"]][0], "More labs in " + STAGE[t["s"]][1].lower())}</h2><div class="rel">' + "".join(
            f'<a href="/labs/{x["id"]}.html">{bi(x["ar"], x["en"])}</a>' for x in same) + "</div>"
    note = f'<p class="sub">{bi(t["na"], t["ne"])}</p>' if t["na"] else ""
    body = f"""<h1>{bi(t['ar'], t['en'])}</h1>{note}
<div class="meta">{''.join(f'<span class="chip">{c}</span>' for c in chips)}</div>
<div class="ab"><div><h3>{bi('نبذة عن المختبر', 'About the lab')}</h3><p>{bi(t['aa'], t['ae'])}</p></div><div><h3>{bi('أهمية المختبر', 'Why it matters')}</h3><p>{bi(t['ia'], t['ie'])}</p></div></div>
<div class="ta">{acts}</div>
{exp}
{simh}
{rel}
<p style="margin-top:30px"><a class="tbtn ghost" href="/#teaching">{bi('← كل المختبرات والملازم', '← All labs and manuals')}</a></p>"""
    title = f"{t['ar']} | {t['en']} – جامعة واسط"
    desc = f"{t['aa']} {t['ae']}"[:300]
    return page(f"labs/{t['id']}.html", title, desc, body, course_ld(t),
                [("الرئيسية", "Home", "/"), ("الملازم", "Lab manuals", "/#teaching"), (t["ar"], t["en"], None)])


def sim_page(k):
    a, e, ba, be, labs = SIMS[k]
    body = f"<h1>{bi(a, e)}</h1><p class='sub'>{bi(ba, be)}</p>\n" + (ROOT / "scripts" / "sims" / f"{k}.html").read_text(encoding="utf-8")
    ld = {"@context": "https://schema.org", "@type": "WebApplication", "name": e, "alternateName": a,
          "applicationCategory": "EducationalApplication", "operatingSystem": "Any", "isAccessibleForFree": True,
          "url": f"{SITE}/sim/{k}.html", "author": {"@type": "Person", "name": "Mohammed Hamzah Khudhur"},
          "offers": {"@type": "Offer", "price": "0", "priceCurrency": "USD"}}
    return page(f"sim/{k}.html", f"{a} | {e}", f"{ba} {be}", body, ld,
                [("الرئيسية", "Home", "/"), ("محاكيات", "Simulators", "/#teaching"), (a, e, None)])


def main():
    teach = load_teach()
    (ROOT / "labs").mkdir(exist_ok=True)
    (ROOT / "sim").mkdir(exist_ok=True)
    for t in teach:
        (ROOT / "labs" / f"{t['id']}.html").write_text(lab_page(t, teach), encoding="utf-8")
    for k in SIMS:
        (ROOT / "sim" / f"{k}.html").write_text(sim_page(k), encoding="utf-8")
    # Course list on the home page points at the lab pages.
    idx = (ROOT / "index.html").read_text(encoding="utf-8")
    items = [{"@type": "ListItem", "position": i + 1, "url": f"{SITE}/labs/{t['id']}.html"} for i, t in enumerate(teach)]
    ld = {"@context": "https://schema.org", "@type": "ItemList",
          "name": "Electrical engineering lab courses – University of Wasit", "itemListElement": items}
    idx, n = re.subn(r'<script type="application/ld\+json">\n\{"@context": "https://schema.org", "@type": "ItemList".*?</script>',
                     '<script type="application/ld+json">\n' + json.dumps(ld, ensure_ascii=False) + '\n</script>', idx, count=1, flags=re.S)
    assert n == 1, "Course list block not found in index.html"
    (ROOT / "index.html").write_text(idx, encoding="utf-8")
    urls = [("", "1.0", "weekly")] + [(f"labs/{t['id']}.html", "0.8", "monthly") for t in teach] + [(f"sim/{k}.html", "0.7", "monthly") for k in SIMS]
    sm = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + "".join(
        f"  <url><loc>{SITE}/{u}</loc><lastmod>{TODAY}</lastmod><changefreq>{f}</changefreq><priority>{p}</priority></url>\n" for u, p, f in urls) + "</urlset>\n"
    (ROOT / "sitemap.xml").write_text(sm, encoding="utf-8")
    print(f"{len(teach)} lab pages, {len(SIMS)} simulators, {len(urls)} sitemap URLs")


if __name__ == "__main__":
    main()

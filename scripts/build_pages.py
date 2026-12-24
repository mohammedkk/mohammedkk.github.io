#!/usr/bin/env python3
"""Build the per-lab pages (labs/<id>.html) and the simulator pages (sim/*.html).

The lab data lives in index.html (the `const teach=[...]` array), so the site has
one source of truth. After you edit a lab on the home page, run:

    python3 scripts/build_pages.py

It rewrites labs/, sim/, the Course list in index.html and sitemap.xml.
"""
import urllib.parse
import html, json, pathlib, re, datetime, hashlib, subprocess

ROOT = pathlib.Path(__file__).resolve().parent.parent
SITE = "https://mohammedkk.github.io"
TODAY = datetime.date.today().isoformat()
STAGE = {1: ("المرحلة الأولى", "First stage"), 2: ("المرحلة الثانية", "Second stage"),
         3: ("المرحلة الثالثة", "Third stage"), 4: ("المرحلة الرابعة", "Fourth stage"),
         5: ("مختبرات أخرى", "Other labs"), 6: ("الدورات", "Courses")}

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
    "circuit": ("محاكي دوائر التوالي والتوازي", "Series and parallel circuits",
                "اكتب قيم المقاومات والجهد وشاهد التيار والجهد والقدرة في كل مقاومة، مع التحقق من قانوني كيرشوف.",
                "Enter the resistors and supply and see the current, voltage and power in each one, with a Kirchhoff check.",
                ["fund"]),
    "rectifier": ("محاكي المقوّم ومتسعة التنعيم", "Rectifier and smoothing capacitor",
                  "قارن بين مقوّم نصف الموجة والقنطرة، وغيّر المتسعة والحمل وشاهد التموج والجهد المستمر.",
                  "Compare half-wave and bridge rectifiers, change C and the load, and watch the ripple and DC level.",
                  ["elec2"]),
    "opamp": ("محاكي مكبر العمليات", "Op-amp amplifier",
              "العاكس وغير العاكس وتابع الجهد: غيّر المقاومات وشاهد الكسب وموجة الخرج والتشبع.",
              "Inverting, non-inverting and follower: change the resistors and see the gain, output wave and clipping.",
              ["elec3"]),
    "kmap": ("خرائط كارنو التفاعلية", "Interactive Karnaugh maps",
             "املأ الخريطة بالآحاد وخلايا لا يهم، واحصل على أبسط صيغة مع تلوين المجموعات.",
             "Fill the map with 1s and don't-cares and get the simplest expression with coloured groups.",
             ["logic", "dig"]),
    "laws": ("حاسبات قوانين الكهرباء", "Electrical law calculators",
             "حاسبة تفاعلية لكل قانون من القوانين السبعة والعشرين: أوم وكيرشوف وثيفنن وفاراداي ولنز وفليمنج والمحوّل والرنين وغيرها.",
             "An interactive calculator for each of the 27 laws: Ohm, Kirchhoff, Thévenin, Faraday, Lenz, Fleming, transformers, resonance and more.",
             ["fund", "elec2", "mach2", "mach3", "phys"]),
    "engineer": ("حاسبات المهندس العملية", "Practical engineer calculators",
                 "مقطع الكابل والقاطع وهبوط الجهد، وقائمة الأحمال وأمبيرات المولدة الأهلية، وتصحيح معامل القدرة، والمحوّل وتيار القصر، ومنظومة البطاريات والطاقة الشمسية.",
                 "Cable size, breaker and voltage drop; load list and generator size; power factor correction; transformer and short circuit; battery and solar systems.",
                 ["mach3"]),
    "units": ("محوّل الوحدات الهندسية", "Engineering unit converter",
              "البادئات، والقدرة وطن التبريد وBTU والحصان، والطاقة والوحدة (kWh)، وAh وmAh، وAWG وmm²، والديسيبل، والتردد والسرعة التزامنية، والحرارة، والضغط، والمغناطيسية، والطول والمساحة والدونم، والبيانات، وkVA إلى أمبير.",
              "Prefixes; power (tons, BTU, hp); energy and kWh; Ah and mAh; AWG and mm²; decibels; frequency and synchronous speed; temperature; pressure; magnetism; length, area and dunam; data; kVA to amps.",
              ["fund", "comp"]),
}

FB_JS = """<script src="https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js"></script>
<script src="https://www.gstatic.com/firebasejs/10.12.2/firebase-auth-compat.js"></script>
<script src="https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore-compat.js"></script>
<script src="/assets/account.js?v={ACCV}"></script>"""

def ver(path):
    """Short content hash so browsers fetch a changed file instead of a cached copy."""
    return hashlib.sha1((ROOT / path).read_bytes()).hexdigest()[:8]


esc = lambda s: html.escape(str(s), quote=True)
bi = lambda a, e: f'<span lang="ar">{esc(a)}</span><span lang="en">{esc(e)}</span>'


CURR = json.loads((ROOT / "scripts" / "curriculum.json").read_text(encoding="utf-8"))
COURSES_OF = {}
for _y in CURR["years"]:
    for _s in _y["sems"]:
        for _c in _s["c"]:
            for _lab in _c[7]:
                COURSES_OF.setdefault(_lab, []).append((_c, _y["y"], _s["s"]))
GOALS = json.loads((ROOT / "scripts" / "course_goals.json").read_text(encoding="utf-8"))
QUIZ = {k: v for k, v in json.loads((ROOT / "scripts" / "quizzes.json").read_text(encoding="utf-8")).items() if not k.startswith("_")}

QUIZ_JS = """<script>(()=>{const box=document.getElementById('quiz');if(!box)return;let Q=JSON.parse(document.getElementById('quiz-data').textContent);const ALL=Q,pick=+box.dataset.pick||0;
const o=(x,i)=>Array.isArray(x)?x[i]:x;const sh=a=>{a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]}return a};
function render(){if(pick)Q=sh(ALL).slice(0,pick);box.innerHTML=Q.map((q,n)=>{const ord=sh(q[2].map((_,i)=>i));return `<fieldset class="qz" data-c="${q[3]}"><legend><b>${n+1}.</b> <span lang="ar">${q[0]}</span><span lang="en">${q[1]}</span></legend>`+ord.map(i=>`<label><input type="radio" name="q${n}" value="${i}"> <span lang="ar">${o(q[2][i],0)}</span><span lang="en">${o(q[2][i],1)}</span></label>`).join('')+`<p class="why" hidden><span lang="ar">${q[4]}</span><span lang="en">${q[5]}</span></p></fieldset>`}).join('')+
`<div class="ta"><button class="tbtn" type="button" id="qzgo"><span lang="ar">صحّح إجاباتي</span><span lang="en">Check my answers</span></button><button class="tbtn ghost" type="button" id="qzre" hidden><span lang="ar">أعد الاختبار</span><span lang="en">Try again</span></button></div><p id="qzres" class="out" style="margin-top:12px"></p>`;
document.getElementById('qzgo').onclick=check;document.getElementById('qzre').onclick=()=>{render();box.scrollIntoView({behavior:'smooth'})}}
function check(){const fs=[...box.querySelectorAll('.qz')];let ok=0,miss=0;fs.forEach(f=>{const c=f.dataset.c,s=f.querySelector('input:checked');f.classList.remove('good','bad');
 if(!s){miss++;return}const r=s.value===c;if(r)ok++;f.classList.add(r?'good':'bad');f.querySelectorAll('label').forEach(l=>{if(l.querySelector('input').value===c)l.classList.add('right')});f.querySelector('.why').hidden=false;f.querySelectorAll('input').forEach(i=>i.disabled=true)});
 if(miss){fs.forEach(f=>{f.classList.remove('good','bad');f.querySelectorAll('input').forEach(i=>i.disabled=false);f.querySelectorAll('.right').forEach(l=>l.classList.remove('right'));f.querySelector('.why').hidden=true});
  document.getElementById('qzres').innerHTML=`<span lang="ar">بقيت ${miss} أسئلة بلا إجابة.</span><span lang="en">${miss} questions are unanswered.</span>`;return}
 const pc=Math.round(100*ok/fs.length);document.getElementById('qzres').innerHTML=`<span lang="ar">نتيجتك ${ok} من ${fs.length} (${pc}%)</span><span lang="en">You scored ${ok} of ${fs.length} (${pc}%)</span>`;
 document.getElementById('qzgo').hidden=true;document.getElementById('qzre').hidden=false;document.dispatchEvent(new CustomEvent('quizdone',{detail:{ok,n:fs.length}}))}
render()})()</script>"""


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


def stamp_alerts():
    """account.js loads assets/alerts.js itself; keep the version it asks for current (before account.js's own version is read)."""
    p = ROOT / "assets" / "account.js"; t = p.read_text(encoding="utf-8")
    t2 = re.sub(r'/assets/alerts\.js\?v=\w+', "/assets/alerts.js?v=" + ver("assets/alerts.js"), t)
    t2 = re.sub(r'/assets/bell\.js\?v=\w+', "/assets/bell.js?v=" + ver("assets/bell.js"), t2)
    t2 = re.sub(r'/assets/link\.js\?v=\w+', "/assets/link.js?v=" + ver("assets/link.js"), t2)
    t2 = re.sub(r'/assets/helper\.js\?v=\w+', "/assets/helper.js?v=" + ver("assets/helper.js"), t2)
    if t2 != t: p.write_text(t2, encoding="utf-8")
    p = ROOT / "exam" / "exam-fb.js"; t = p.read_text(encoding="utf-8")   # loads assets/link.js too
    t2 = re.sub(r'/assets/link\.js\?v=\w+', "/assets/link.js?v=" + ver("assets/link.js"), t)
    t2 = re.sub(r'/assets/helper\.js\?v=\w+', "/assets/helper.js?v=" + ver("assets/helper.js"), t2)
    if t2 != t: p.write_text(t2, encoding="utf-8")


def exam_courses():
    """exam/courses.js: the study plan's courses by year, for the exam dashboard's lists (from scripts/curriculum.json)."""
    out = []
    for y in CURR["years"]:
        cs, seen = [], set()
        for s in y["sems"]:
            for c in s["c"]:
                if c[2] not in seen: seen.add(c[2]); cs.append([c[2], c[1]])
        out.append([str(y["y"]), cs])
    (ROOT / "exam" / "courses.js").write_text("// Generated by scripts/build_pages.py from scripts/curriculum.json: do not edit by hand.\nwindow.EXAM_COURSES = " + json.dumps(out, ensure_ascii=False) + ";\n", encoding="utf-8")


def lab_exps(teach):
    """exam/labexps.js: every lab's experiments, for the attendance register (from the labs' own data)."""
    out = []
    for t in teach:
        x = [list(_EX[d][k]) for _a, _e, devs in MACH[t["id"]] for d, ks in devs for k in (ks or [])] if t["id"] in MACH else [[e[2], e[3]] for e in t["x"]]
        if x: out.append([t["id"], t["ar"], t["en"], x])
    (ROOT / "exam" / "labexps.js").write_text("// Generated by scripts/build_pages.py: do not edit by hand.\nwindow.LAB_EXPS = " + json.dumps(out, ensure_ascii=False) + ";\n", encoding="utf-8")


def stamp_viewas():
    """The owner's preview (assets/viewas.js) runs right after the Firebase SDK on every page that loads it, before any script that asks who is signed in."""
    v = ver("assets/viewas.js"); tag = f'<script src="/assets/viewas.js?v={v}"></script><script src="/assets/db.js?v={ver("assets/db.js")}"></script>'
    sdk = '<script src="https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore-compat.js"></script>'
    for p in ROOT.rglob("*.html"):
        t = p.read_text(encoding="utf-8")
        if sdk not in t: continue
        t2 = re.sub(re.escape(sdk) + r'(?:<script src="/assets/viewas\.js\?v=\w+"></script>)?(?:<script src="/assets/db\.js\?v=\w+"></script>)?', lambda m: sdk + tag, t)
        if t2 != t: p.write_text(t2, encoding="utf-8")


def sync_sitenav():
    """One main menu everywhere: stamp assets/sitenav.js's version where it is loaded, and copy its links into index.html."""
    v = ver("assets/sitenav.js")
    for f in ["assets/app.js", "index.html", "exam/me.html", "exam/teacher.html", "hub/index.html"]:
        p = ROOT / f; t = p.read_text(encoding="utf-8"); t2 = re.sub(r"/assets/sitenav\.js\?v=\w+", "/assets/sitenav.js?v=" + v, t)
        if t2 != t: p.write_text(t2, encoding="utf-8")
    # the hub's own scripts and styles carry their version too, so a change reaches visitors at once
    for hp in [ROOT / "hub" / "index.html", *sorted((ROOT / "hub").glob("*/index.html")), ROOT / "sim" / "advanced.html"]:
        if not hp.exists(): continue
        t = hp.read_text(encoding="utf-8")
        t2 = re.sub(r'((?:src|href)="/hub/([\w-]+\.(?:js|css)))(?:\?v=\w+)?"', lambda m: m.group(1) + "?v=" + ver("hub/" + m.group(2)) + '"', t)
        t2 = re.sub(r"/assets/sitenav\.js\?v=\w+", "/assets/sitenav.js?v=" + v, t2)
        t2 = re.sub(r"/assets/account\.js\?v=\w+", "/assets/account.js?v=" + ver("assets/account.js"), t2)
        if t2 != t: hp.write_text(t2, encoding="utf-8")
    # exam pages: every /exam/*.js they load carries its version, so the installed app gets a change at once
    for f in ["exam/index.html", "exam/me.html", "exam/teacher.html", "exam/attendance.html", "exam/devices.html", "exam/safety.html", "exam/sim.html", "exam/booking.html", "exam/coordinator.html", "exam/dept.html", "exam/role-request.html", "exam/invigilator.html", "exam/section.html", "exam/manual.html"]:
        p = ROOT / f
        if not p.exists(): continue
        t = p.read_text(encoding="utf-8")
        t2 = re.sub(r'src="/exam/([\w-]+\.js)(?:\?v=\w+)?"', lambda m: 'src="/exam/' + m.group(1) + "?v=" + ver("exam/" + m.group(1)) + '"', t)
        t2 = re.sub(r'href="/exam/exam\.css(?:\?v=\w+)?"', 'href="/exam/exam.css?v=' + ver("exam/exam.css") + '"', t2)
        t2 = re.sub(r'href="/exam/crd\.css(?:\?v=\w+)?"', 'href="/exam/crd.css?v=' + ver("exam/crd.css") + '"', t2)
        t2 = re.sub(r"/assets/alerts\.js\?v=\w+", "/assets/alerts.js?v=" + ver("assets/alerts.js"), t2)
        t2 = re.sub(r"/assets/bell\.js\?v=\w+", "/assets/bell.js?v=" + ver("assets/bell.js"), t2)
        t2 = re.sub(r'"/assets/combo\.js(?:\?v=\w+)?"', '"/assets/combo.js?v=' + ver("assets/combo.js") + '"', t2)
        if f == "exam/sim.html": t2 = re.sub(r'src="/assets/([\w-]+\.js)(?:\?v=\w+)?"', lambda m: 'src="/assets/' + m.group(1) + "?v=" + ver("assets/" + m.group(1)) + '"', t2)
        if t2 != t: p.write_text(t2, encoding="utf-8")
    ix0 = ROOT / "index.html"; t = ix0.read_text(encoding="utf-8")
    t2 = re.sub(r"/assets/challenges\.js\?v=\w+", "/assets/challenges.js?v=" + ver("assets/challenges.js"), t)
    if t2 != t: ix0.write_text(t2, encoding="utf-8")
    js = "global.window={};require(process.argv[1]);process.stdout.write(window.SiteNav.html(true))"
    items = subprocess.run(["node", "-e", js, str(ROOT / "assets" / "sitenav.js")], capture_output=True, text=True, check=True).stdout
    ix = ROOT / "index.html"; t = ix.read_text(encoding="utf-8")
    t2 = re.sub(r"<!--sitenav-->.*?<!--/sitenav-->", lambda m: "<!--sitenav-->" + items + "<!--/sitenav-->", t, flags=re.S)
    if t2 != t: ix.write_text(t2, encoding="utf-8")


def page(path, title, desc, body, ld, crumbs, extra_head=""):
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
{lds}<script async src="https://www.googletagmanager.com/gtag/js?id=G-SZJRTMWGZW"></script>
<script>window.dataLayer=window.dataLayer||[];function gtag(){{dataLayer.push(arguments)}}gtag('js',new Date());gtag('config','G-SZJRTMWGZW');</script>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;700&family=IBM+Plex+Sans:wght@400;500;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/assets/sub.css?v={ver('assets/sub.css')}">
{extra_head}{HEAD_JS}
</head>
<body>
<header class="top"><div class="w"><a class="brand" href="/"><img src="/icons/icon-192.png" alt="" width="30" height="30">{bi('بوابة الهندسة الكهربائية', 'Electrical Engineering Hub')}</a>
<div class="acts"><button class="instb accb" type="button" hidden>📲 {bi("ثبّت التطبيق", "Install app")}</button><a class="srch" href="/quiz.html" aria-label="Test yourself" title="اختبر نفسك">📝</a><a class="srch" href="/search.html" aria-label="Search">🔍</a><span id="acc"></span><button id="lng" type="button">English</button></div></div></header>
<main>
<nav class="crumb" aria-label="breadcrumb">{trail}</nav>
{body}
</main>
<footer>{bi('بوابة الهندسة الكهربائية · إعداد م. محمد حمزة خضر، قسم الهندسة الكهربائية، جامعة واسط', 'Electrical Engineering Hub · by Mohammed Hamzah Khudhur, Department of Electrical Engineering, University of Wasit')}</footer>
<script src="/assets/app.js?v={ver('assets/app.js')}"></script>
{TAIL_JS}
{FB_JS.replace('{ACCV}', ver('assets/account.js'))}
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


# machines-lab experiments: each one opens its own simulation, a simulation tutorial and YouTube videos.
# Fill MACH_MEDIA["<trainer>:<exp>"] = {"tut": "<youtube id>", "yt": ["<youtube id>", ...]} as the videos are recorded.
MACH_MEDIA = {}
DIG_TUT = {}  # experiment index (0-based) -> YouTube id of its simulation tutorial
_EX = {
    "nv7006": {"run": ("تشغيل المحرك وعكس اتجاه دورانه", "Running and reversing the motor"), "nl": ("اختبار اللاحمل", "No-load test"), "br": ("اختبار الدوار المقفل", "Blocked-rotor test"),
               "slip": ("قياس الانزلاق", "Measuring slip"), "st": ("خواص السرعة والعزم", "Speed–torque characteristics")},
    "nv7012": {"pa": ("اختبار القطبية (جمعي)", "Polarity test (additive)"), "ps": ("اختبار القطبية (طرحي)", "Polarity test (subtractive)"),
               "pe": ("التشغيل المتوازي بنسبة جهد متساوية", "Parallel operation, equal voltage ratio"), "pu": ("التشغيل المتوازي بنسبة جهد غير متساوية", "Parallel operation, unequal voltage ratio")},
    "mg5212": {"st": ("خواص البدء والانزلاق للمحرك القفصي", "Starting characteristics & slip"), "rev": ("تغيير اتجاه دوران المحرك القفصي", "Changing the rotation direction"),
               "load": ("خواص الحمل والعزم للمحرك الحثي", "Load characteristics & torque"), "pf": ("قياس معامل القدرة", "Measuring the power factor"),
               "gload": ("خواص الحمل لمولّد DC بتهييج منفصل", "Load characteristics of the separately excited DC generator"), "sat": ("منحني التشبّع لمولّد DC", "Saturation characteristic of the DC generator"),
               "eff": ("الخسائر والكفاءة لمولّد DC", "Loss & efficiency of the DC generator")},
    "mg5214": {"cmp": ("خواص الحمل لمحرك DC مركّب", "Load characteristics of the DC compound motor"), "sh": ("خواص الحمل لمحرك DC توازي", "Load characteristics of the DC shunt motor"),
               "loss": ("الخسائر والكفاءة لمحرك DC مركّب", "Loss & efficiency of the DC compound motor"), "rev": ("تغيير اتجاه الدوران وتيار البدء", "Direction of rotation and starting current"),
               "spd": ("السرعة والعزم لمحرك DC", "Speed and torque of a DC motor"), "sat": ("منحني التشبّع للمولّد التزامني", "Saturation curve of the alternator"),
               "alt": ("خواص الحمل للمولّد التزامني", "Load characteristics of the alternator"), "aloss": ("الخسائر والكفاءة للمولّد التزامني", "Loss & efficiency of the alternator"),
               "yd": ("قدرة الخرج بتوصيل Y", "Output power with the Y connection")}}
_DEV = {"nv7006": "NV7006", "nv7012": "NV7012", "mg5212": "MG-5212", "mg5214": "MG-5214", "mg5211": "MG-5211"}
MACH = {
    "mach2": [("الكورس الأول: المولدات", "Course 1: generators", [("mg5211", None), ("mg5212", ["gload", "sat", "eff"])]),
              ("الكورس الثاني: المحركات", "Course 2: motors", [("mg5211", None), ("mg5214", ["cmp", "sh", "loss", "rev", "spd"])])],
    "mach3": [("الكورس الأول: المحرك الحثي ثلاثي الطور والمحوّلات", "Course 1: three-phase induction motor and transformers", [("nv7006", ["run", "nl", "br", "slip", "st"]), ("nv7012", ["pa", "ps", "pe", "pu"])]),
              ("الكورس الثاني: المحرك أحادي الطور والمولّد التزامني", "Course 2: single-phase motor and synchronous generator", [("mg5212", ["st", "rev", "load", "pf"]), ("mg5214", ["sat", "alt", "aloss", "yd"])])]}


def mach_rows(lab):
    out, i = "", 0
    for car, cen, devs in MACH[lab]:
        out += f'<h3 class="mc">{bi(car, cen)}</h3><ol class="ex">'
        for dev, exps in devs:
            if not exps:
                out += f'<li data-k="e{i}" id="e{i}"><span class="el">{_DEV[dev]}</span><span>{bi("تجارب هذا الجهاز تُضاف عند وصول دليله", "Added when this trainer\'s manual arrives")}</span><span class="ev"><span class="off">🧪 {bi("المحاكاة قريباً", "Simulation soon")}</span></span></li>'
                i += 1
                continue
            for x in exps:
                ar, en = _EX[dev][x]
                m = MACH_MEDIA.get(f"{dev}:{x}", {})
                tut = (f'<a href="https://www.youtube.com/watch?v={esc(m["tut"])}" target="_blank" rel="noopener">🎬 {bi("شرح المحاكاة", "Simulation tutorial")}</a>' if m.get("tut")
                       else f'<span class="off">🎬 {bi("شرح المحاكاة قريباً", "Tutorial soon")}</span>')
                yt = "".join(f'<a href="https://www.youtube.com/watch?v={esc(v)}" target="_blank" rel="noopener">▶ {bi("يوتيوب " + str(k + 1), "YouTube " + str(k + 1))}</a>' for k, v in enumerate(m.get("yt", []))) \
                    or f'<span class="off">▶ {bi("يوتيوب قريباً", "YouTube soon")}</span>'
                out += (f'<li data-k="e{i}" id="e{i}"><span class="el">{_DEV[dev]}</span><span>{bi(ar, en)}</span><span class="ev">'
                        f'<a href="/vlab/machines/?t={dev}&amp;e={x}">🧪 {bi("المحاكاة", "Simulation")}</a>{tut}{yt}</span></li>')
                i += 1
        out += "</ol>"
    return out, i


def lab_page(t, teach):
    vids = sum(len(e[4]) for e in t["x"])
    chips = [bi(*STAGE[t["s"]])]
    if t["n"]: chips.append(bi(f"{t['n']} تجربة", f"{t['n']} experiments"))
    if vids: chips.append(bi(f"{vids} فيديو", f"{vids} videos"))
    acts = (f'<a class="tbtn" href="{esc(t["pdf"])}" download>📄 {bi("تحميل الملزمة", "Download manual")}</a>' if t["pdf"]
            else f'<span class="tbtn off">📄 {bi("الملزمة: تُضاف قريباً", "Manual: coming soon")}</span>')
    if t["pl"]:
        acts += f'<a class="tbtn tpl" href="https://www.youtube.com/playlist?list={esc(t["pl"])}" target="_blank" rel="noopener">▶ {bi("قائمة التشغيل كاملة", "Full playlist")}</a>'
    if t["id"] == "comm":
        acts += f'<a class="tbtn" href="/vlab/comm/">📡 {bi("مختبر الاتصالات الافتراضي (تجريبي)", "Virtual communications lab (experimental)")}</a>'
    if t["id"] == "net":
        acts += f'<a class="tbtn" href="/vlab/net/">🖧 {bi("مختبر الشبكات الافتراضي (تجريبي)", "Virtual networks lab (experimental)")}</a>'
    if t["id"] in ("mach2", "mach3"):
        acts += f'<a class="tbtn" href="/vlab/machines/">⚙️ {bi("مختبر المكائن الافتراضي (تجريبي)", "Virtual machines lab (experimental)")}</a>'
    if t["id"] == "dig":
        acts += f'<a class="tbtn" href="/vlab/del003/">🔢 {bi("محاكي لوحة DEL 003", "DEL 003 trainer simulator")}</a>'
    if t["id"] == "fund":
        acts += f'<a class="tbtn" href="/vlab/fund/">📏 {bi("مختبر القياسات الافتراضي", "Virtual measurements lab")}</a>'
    VL = {"fund": "ohm", "elec2": "bbtr", "elec3": "bbtr", "phys": "diode", "logic": "and"}
    if t["id"] in VL:
        acts += f'<a class="tbtn" href="/vlab/?ex={VL[t["id"]]}">🔧 {bi("نفّذ في المختبر الافتراضي", "Try in the virtual lab")}</a>'
    if t["id"] == "wiring":
        acts += f'<a class="tbtn" href="/course/guide.html">🧪 {bi("الدليل التفاعلي للتوصيل", "Interactive wiring guide")}</a>'
    acts += f'<button class="tbtn ghost" id="shr" type="button">{bi("مشاركة الصفحة", "Share this page")}</button>'
    if t["id"] in MACH:
        mr, _n = mach_rows(t["id"])
        exp = f'<h2>{bi("التجارب: المحاكاة وشرحها وفيديوهاتها", "Experiments: simulation, tutorial and videos")}</h2>{mr}<style>.ex .off{{opacity:.55;font-size:.9em}} h3.mc{{margin:18px 0 6px}}</style>'
    elif t["x"]:
        rows = "".join(
            f'<li data-k="e{i}" id="e{i}"><span class="el">{bi(e[0], e[1])}{("<br><small>" + bi(e[6], e[7]) + "</small>") if len(e) > 7 else ""}</span><span>{bi(e[2], e[3])}</span><span class="ev">'
            + "".join(f'<a href="{esc(vlink(t, v))}" target="_blank" rel="noopener">▶ {bi("الجزء " + str(v[1]), "Part " + str(v[1])) if v[1] else bi("شاهد", "Watch")}</a>' for v in e[4])
            + (f'<a href="{esc(e[5])}">🧪 {bi("تفاعلي", "Interactive")}</a>' if len(e) > 5 and e[5] else "")
            + ((f'<a href="/vlab/del003/?e=e{i + 1:02d}">🧪 {bi("المحاكاة", "Simulation")}</a>' + (f'<a href="https://www.youtube.com/watch?v={esc(DIG_TUT[i])}" target="_blank" rel="noopener">🎬 {bi("شرح المحاكاة", "Simulation tutorial")}</a>' if DIG_TUT.get(i) else f'<span style="opacity:.55;font-size:.9em">🎬 {bi("شرح المحاكاة قريباً", "Tutorial soon")}</span>')) if t["id"] == "dig" and i < 27 else "")
            + (f'<a href="/vlab/fund/?e=e{i + 1:02d}">🧪 {bi("المحاكاة", "Simulation")}</a>' if t["id"] == "fund" and i < 15 else "")
            + "</span>" + (f'<small class="eg">{esc(GOALS[str(i + 1)]["goal"])}</small>' if t["id"] == "wiring" and GOALS.get(str(i + 1), {}).get("goal") else "") + "</li>" for i, e in enumerate(t["x"]))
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
    nx = mach_rows(t["id"])[1] if t["id"] in MACH else len(t["x"])
    me_top = f"""<section id="me-lab" data-lab="{t['id']}">
<div id="me-out" class="mebox">{bi('سجّل دخولك لتتابع تقدّمك في التجارب، وتكتب ملاحظاتك الخاصة، وتشارك في التعليقات.', 'Sign in to track your progress, keep private notes and join the comments.')} <a class="tbtn tologin" href="/login.html">{bi('دخول / اشتراك', 'Sign in / Join')}</a></div>
<div id="me-in" class="mebox" hidden>{f'<div class="pw"><div id="pbar"></div></div><b id="ptxt"></b> <span class="note">{bi("· علّم كل تجربة تنجزها بـ «أنجزت»", "· tick “Done” on each experiment you finish")}</span>' if nx else bi('تابع ملاحظاتك وتعليقاتك في أسفل الصفحة.', 'Your notes and comments are at the bottom of the page.')} <a href="/account.html" style="color:var(--cu)">{bi('صفحتي ←', 'My page →')}</a><p id="pmsg" class="note" style="margin:4px 0 0"></p></div>
</section>"""
    me_bottom = f"""<h2 id="mynotes">{bi('ملاحظاتي', 'My notes')} <span class="note" style="font-size:14px;font-weight:400">{bi('(خاصة بك، لا يراها أحد غيرك)', '(private, only you can see them)')}</span></h2>
<div id="notes-wrap"><textarea id="note" rows="6" maxlength="5000" placeholder="✍️"></textarea><p id="nst" class="note" style="margin:4px 0 0"></p></div>
<h2 id="comments">{bi('الأسئلة والتعليقات', 'Questions and comments')} (<span id="cmn">0</span>)</h2>
<p id="cmhint" class="note"></p><p id="cmfltw"><label>{bi('عرض أسئلة:', 'Show:')} <select id="cmflt"></select></label></p>
<div id="cmlist"><p class="note">…</p></div>
<p id="cmlogin" class="mebox">{bi('لكتابة سؤال أو تعليق ', 'To ask a question or comment, ')}<a class="tologin" href="/login.html" style="color:var(--cu);font-weight:700">{bi('سجّل دخولك', 'sign in')}</a>.</p>
<p id="cmunv" class="mebox" hidden>{bi('لتتمكن من التعليق أكّد بريدك الإلكتروني أولاً.', 'Confirm your email before commenting.')} <button id="cmverify" class="tbtn ghost" type="button">{bi('أرسل رسالة التأكيد', 'Send confirmation email')}</button></p>
<form id="cmf" hidden><p id="cmexpw" style="margin:12px 0 6px"><label>{bi('سؤالك عن:', 'Your question is about:')} <select id="cmexp"></select></label></p><textarea id="cmt" rows="3" maxlength="2000" required></textarea><button id="cmsend" class="tbtn" type="submit">{bi('نشر السؤال أو التعليق', 'Post')}</button></form>
<p id="cmmsg" class="note"></p>"""
    quiz = ""
    if t["id"] in QUIZ:
        qd = json.dumps(QUIZ[t["id"]], ensure_ascii=False).replace("</", "<\\/")
        quiz = f"""<h2 id="quiz-h">{bi('اختبر نفسك', 'Test yourself')} <span class="note" style="font-size:14px;font-weight:400">{(bi(f'(10 أسئلة عشوائية من {len(QUIZ[t["id"]])} · تُحفظ أفضل نتيجة لك إذا كنت مسجّلاً)', f'(10 random questions of {len(QUIZ[t["id"]])} · your best score is saved when signed in)') if len(QUIZ[t["id"]]) > 15 else bi(f'({len(QUIZ[t["id"]])} أسئلة · تُحفظ أفضل نتيجة لك إذا كنت مسجّلاً)', f'({len(QUIZ[t["id"]])} questions · your best score is saved when signed in)'))}</span></h2>
<div id="quiz"{' data-pick="10"' if len(QUIZ[t["id"]]) > 15 else ''}></div><p id="qzsave" class="note"></p><script type="application/json" id="quiz-data">{qd}</script>{QUIZ_JS}"""
    offi = ""
    if COURSES_OF.get(t["id"]):
        YR = {1: ("الأولى", "1st"), 2: ("الثانية", "2nd"), 3: ("الثالثة", "3rd"), 4: ("الرابعة", "4th")}
        rows = "".join(f'<li><a href="/curriculum.html#c-{c[0].replace(" ", "")}" dir="ltr"><b>{esc(c[0])}</b> {esc(c[1])}</a> · {bi(f"المرحلة {YR[y][0]}، الفصل {sm}", f"{YR[y][1]} year, semester {sm}")} · {c[6]} ECTS'
                       + (f' · {bi(str(len(CURR["labs"][c[0]])) + " تجارب رسمية", str(len(CURR["labs"][c[0]])) + " official experiments")}' if c[0] in CURR["labs"] else "") + "</li>"
                       for c, y, sm in COURSES_OF[t["id"]])
        offi = f'<div class="mebox" style="display:block"><b>🎓 {bi("المقرر في منهج القسم 2025–2026", "In the 2025–2026 department curriculum")}</b><ul style="margin:6px 0 0;padding-inline-start:20px">{rows}</ul></div>'
    note = f'<p class="sub">{bi(t["na"], t["ne"])}</p>' if t["na"] else ""
    body = f"""<h1>{bi(t['ar'], t['en'])}</h1>{note}
<div class="meta">{''.join(f'<span class="chip">{c}</span>' for c in chips)}</div>
<div class="ab"><div><h3>{bi('نبذة عن المختبر', 'About the lab')}</h3><p>{bi(t['aa'], t['ae'])}</p></div><div><h3>{bi('أهمية المختبر', 'Why it matters')}</h3><p>{bi(t['ia'], t['ie'])}</p></div></div>
<div class="ta">{acts}</div>
{offi}
{me_top}
{exp}
{simh}
{quiz}
{me_bottom}
{rel}
<p style="margin-top:30px"><a class="tbtn ghost" href="/#teaching">{bi('← كل المختبرات والملازم', '← All labs and manuals')}</a></p>"""
    title = f"{t['ar']} | {t['en']} – جامعة واسط"
    desc = f"{t['aa']} {t['ae']}"[:300]
    return page(f"labs/{t['id']}.html", title, desc, body, course_ld(t),
                [("الرئيسية", "Home", "/"), ("الملازم", "Lab manuals", "/#teaching"), (t["ar"], t["en"], None)])


def sim_page(k):
    a, e, ba, be, labs = SIMS[k]
    frag = (ROOT / "scripts" / "sims" / f"{k}.html").read_text(encoding="utf-8")
    if "/*LAWS*/" in frag:
        frag = frag.replace("/*LAWS*/[]", json.dumps(load_laws(), ensure_ascii=False).replace("</", "<\\/"))
    body = f"<h1>{bi(a, e)}</h1><p class='sub'>{bi(ba, be)}</p>\n" + frag
    ld = {"@context": "https://schema.org", "@type": "WebApplication", "name": e, "alternateName": a,
          "applicationCategory": "EducationalApplication", "operatingSystem": "Any", "isAccessibleForFree": True,
          "url": f"{SITE}/sim/{k}.html", "author": {"@type": "Person", "name": "Mohammed Hamzah Khudhur"},
          "offers": {"@type": "Offer", "price": "0", "priceCurrency": "USD"}}
    return page(f"sim/{k}.html", f"{a} | {e}", f"{ba} {be}", body, ld,
                [("الرئيسية", "Home", "/"), ("محاكيات", "Simulators", "/#teaching"), (a, e, None)])


def load_laws():
    """The laws array is JavaScript, not JSON, so let node read it."""
    js = "const s=require('fs').readFileSync(process.argv[1],'utf8');const m=s.match(/const laws=(\\[[\\s\\S]*?\\]);/);process.stdout.write(JSON.stringify(eval(m[1])))"
    return json.loads(subprocess.run(["node", "-e", js, str(ROOT / "index.html")], capture_output=True, text=True, check=True).stdout)


def search_index(teach):
    """One flat list of everything a student might look for: [type, ar, en, extra_ar, extra_en, url]."""
    out = []
    for t in teach:
        out.append(["lab", t["ar"], t["en"], t["aa"], t["ae"], f"/labs/{t['id']}.html"])
        for i, e in enumerate(t["x"]):
            out.append(["exp", e[2], e[3], t["ar"] + " · " + e[0], t["en"] + " · " + e[1], f"/labs/{t['id']}.html#e{i}"])
    for k, v in SIMS.items():
        out.append(["sim", v[0], v[1], v[2], v[3], f"/sim/{k}.html"])
    for a in load_articles():
        out.append(["art", a["title"], a.get("title_en", a["title"]), a["summary"] + " " + a["text"][:400], a["summary"], f"/articles/{a['slug']}.html"])
    for y in CURR["years"]:
        for sm in y["sems"]:
            for c in sm["c"]:
                out.append(["crs", c[2], c[1], f"{c[0]} · {c[6]} ECTS", f"{c[0]} · {c[6]} ECTS", f"/curriculum.html#c-{c[0].replace(' ', '')}"])
    out.append(["sim", "المختبر الافتراضي", "Virtual lab", "ابن الدوائر بالقطع والأجهزة وشغّلها: قانون أوم، التوالي والتوازي، LED، مقسم الجهد، مهام", "Build and run circuits: Ohm, series, parallel, LED, divider, missions", "/vlab/"])
    out.append(["sim", "مكتبة الملفات والجداول", "Files and reference tables", "جداول الكابلات والقواطع والترميز اللوني وAWG وقالب تقرير المختبر", "Cable and breaker tables, colour code, AWG, lab report template", "/library.html"])
    out.append(["sim", "اختبر نفسك", "Test yourself", "اختبارات قصيرة لكل المختبرات", "Self-test quizzes for every lab", "/quiz.html"])
    # the library: each course group (all its sources open from there) and each book (opens in the reader)
    try:
        L = json.loads((ROOT / "scripts" / "library_refs.json").read_text(encoding="utf-8"))
        O, S = L["open"], L["std"]
        for codes, ar, en, op, st, *_ in L["courses"]:
            names = " · ".join(O[k][0] for k in op if k in O)
            out.append(["ref", "مصادر " + ar, en + " — references", " ".join(codes) + " · " + names, " ".join(codes) + " · " + names + " · " + " · ".join(S[k][0] for k in st if k in S), "/library.html#c-" + codes[0].replace(" ", "")])
        seen = set()
        for k, v in O.items():
            if v[0] in seen: continue
            seen.add(v[0]); f = (len(v) > 4 and v[4] in HOSTED_BOOKS)
            grp = next((c for c in L["courses"] if k in c[3]), None)
            url = ("/library.html#book-h-" + v[4]) if f else ("/library.html#c-" + grp[0][0].replace(" ", "") if grp else "/library.html#refs")
            out.append(["book", v[0], v[0], v[1] + (" · " + grp[1] if grp else ""), v[1] + (" · " + grp[2] if grp else ""), url])
    except Exception as e:
        print("library search entries skipped:", e)
    for l in load_laws():
        out.append(["law", l[1], l[2], l[3] + " — " + l[4], l[3] + " — " + l[5], "/?lq=" + l[2].replace(" ", "+") + "#laws"])
    return out


def search_page():
    body = f"""<h1>{bi('البحث في البوابة', 'Search the hub')}</h1>
<p class="sub">{bi('ابحث في المختبرات والتجارب والقوانين والمحاكيات مرة واحدة، بالعربي أو بالإنكليزي.', 'Search labs, experiments, laws and simulators at once, in Arabic or English.')}</p>
<input id="q" type="search" autofocus autocomplete="off" maxlength="150" dir="auto" placeholder="مثال: ثيفنن، XOR، متسعة، Ohm…" aria-label="Search" style="width:100%;font:inherit;font-size:18px;color:var(--ink);background:var(--pet2);border:1.5px solid var(--cu);border-radius:12px;padding:12px 16px;margin:16px 0 8px">
<div id="qf" style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px"></div>
<p id="qn" class="note" role="status" aria-live="polite" style="margin:0 0 6px"><span lang="ar">جارٍ تحميل فهرس البحث…</span><span lang="en">Loading search index…</span></p>
<div id="qr"></div>
<script>
(()=>{{
const T={{lab:['مختبر','Lab','📘'],exp:['تجربة','Experiment','🔬'],law:['قانون','Law','⚡'],sim:['محاكي','Simulator','🧪'],art:['مقال','Article','📰'],crs:['مقرر','Course','🎓'],ref:['مصادر مقرر','Course sources','📚'],book:['كتاب','Book','📖']}};
let D=[],f='',status='loading';const $=i=>document.getElementById(i);
$('q').value=new URLSearchParams(location.search).get('q')||'';
const norm=s=>String(s).toLowerCase().normalize('NFKD').replace(/[\u064B-\u065F\u0670\u0640]/g,'').replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/ؤ/g,'و').replace(/ئ/g,'ي').replace(/[\u0300-\u036f]/g,'').replace(/[^\\p{{L}}\\p{{N}}+.=⊕·]+/gu,' ').trim();
const esc=s=>String(s).replace(/[&<>"]/g,c=>({{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}}[c]));
const strip=w=>w.length>3&&w.startsWith('ال')?w.slice(2):w;
function run(){{const raw=$('q').value.trim().slice(0,150);const ws=norm(raw).split(' ').filter(Boolean).map(strip);
 history.replaceState(null,'',raw?'?q='+encodeURIComponent(raw):location.pathname);
 if(status==='loading')return;
 if(status==='error')return;
 if(!ws.length){{$('qn').innerHTML='<span lang="ar">ابدأ البحث بكلمة مفتاحية أو جرّب أحد الأمثلة:</span><span lang="en">Enter a keyword or try an example:</span>';$('qr').innerHTML='<div style="display:flex;flex-wrap:wrap;gap:8px"><a class="tbtn ghost" href="?q=PID">PID</a><a class="tbtn ghost" href="?q=Ohm">Ohm</a><a class="tbtn ghost" href="?q=Arduino">Arduino</a><a class="tbtn ghost" href="?q=%D9%85%D8%AA%D8%B3%D8%B9%D8%A9"><span lang="ar">المتسعة</span><span lang="en">Capacitor</span></a></div>';return}}
 const res=[];for(const d of D){{if(f&&d[0]!==f)continue;const ti=d._t,all=d._a;if(!ws.every(w=>all.includes(w)))continue;
  let sc=ws.reduce((a,w)=>a+(ti.includes(w)?3:1)+(ti.startsWith(w)?2:0),0)+({{lab:2,sim:1.5,law:1,art:1,crs:1,ref:1.6,book:.8,exp:0}}[d[0]]);res.push([sc,d])}}
 res.sort((a,b)=>b[0]-a[0]);
 $('qn').innerHTML=`<span lang="ar">${{res.length}} نتيجة</span><span lang="en">${{res.length}} results</span>`;
 $('qr').innerHTML=res.slice(0,60).map(([s,d])=>`<a class="qi" href="${{esc(d[5])}}"><span class="qt">${{T[d[0]][2]}} <span lang="ar">${{T[d[0]][0]}}</span><span lang="en">${{T[d[0]][1]}}</span></span><b><span lang="ar">${{esc(d[1])}}</span><span lang="en">${{esc(d[2])}}</span></b><small><span lang="ar">${{esc(d[3]).slice(0,180)}}</span><span lang="en">${{esc(d[4]).slice(0,180)}}</span></small></a>`).join('')||`<p class="note"><span lang="ar">لا توجد نتائج. جرّب كلمة أقصر أو بالإنكليزية.</span><span lang="en">No results. Try a shorter word or Arabic.</span></p>`}}
$('qf').innerHTML=[['','الكل','All']].concat(Object.entries(T).map(([k,v])=>[k,v[0],v[1]])).map(([k,a,e])=>`<button type="button" class="tbtn${{k?' ghost':''}}" data-f="${{k}}" aria-pressed="${{k?'false':'true'}}" style="min-height:40px"><span lang="ar">${{a}}</span><span lang="en">${{e}}</span></button>`).join('');
$('qf').addEventListener('click',e=>{{const b=e.target.closest('[data-f]');if(!b)return;f=b.dataset.f;$('qf').querySelectorAll('button').forEach(x=>{{x.className='tbtn'+(x===b?'':' ghost');x.setAttribute('aria-pressed',String(x===b))}});run()}});
$('q').addEventListener('input',run);
fetch('/assets/search-index.json?v={ver('assets/search-index.json')}').then(r=>{{if(!r.ok)throw Error('Search index unavailable');return r.json()}}).then(j=>{{if(!Array.isArray(j))throw Error('Invalid search index');D=j.map(d=>Object.assign(d,{{_t:norm(d[1]+' '+d[2]),_a:norm(d.join(' '))}}));status='ready';run()}}).catch(()=>{{status='error';$('qn').innerHTML='<span lang="ar">تعذّر تحميل فهرس البحث. حاول مجدداً عند توفر الاتصال.</span><span lang="en">The search index could not load. Try again when connected.</span>';$('qr').innerHTML='<button type="button" class="tbtn" id="retry-search"><span lang="ar">إعادة المحاولة</span><span lang="en">Retry</span></button>';$('retry-search').addEventListener('click',()=>location.reload())}});
}})();
</script>"""
    body = '<script>location.replace("/hub/#search?q="+encodeURIComponent(new URLSearchParams(location.search).get("q")||""))</script>' + body
    return page("search.html", "البحث | Search – بوابة الهندسة الكهربائية", "Search labs, experiments, electrical laws and simulators.", body, None,
                [("الرئيسية", "Home", "/"), ("البحث", "Search", None)])


def quiz_hub(teach):
    pool = []
    for t in teach:
        for q in QUIZ.get(t["id"], []):
            pool.append(q[:4] + [q[4] + " (" + t["ar"] + ")", q[5] + " (" + t["en"] + ")"])
    groups = ""
    for st in sorted(STAGE):
        labs = [t for t in teach if t["s"] == st and t["id"] in QUIZ]
        if not labs: continue
        groups += f"<h2>{bi(*STAGE[st])}</h2><div class='sims'>" + "".join(
            f'<a href="/labs/{t["id"]}.html#quiz-h"><b>{bi(t["ar"], t["en"])}</b><span>{bi(str(len(QUIZ[t["id"]])) + " أسئلة", str(len(QUIZ[t["id"]])) + " questions")}</span> <span class="chip qzb" data-qz="{t["id"]}" hidden></span></a>'
            for t in labs) + "</div>"
    qd = json.dumps(pool, ensure_ascii=False).replace("</", "<\\/")
    body = f"""<h1>{bi('اختبر نفسك', 'Test yourself')}</h1>
<p class="sub">{bi(f'{len(pool)} سؤالاً في {len(QUIZ)} مختبراً، بالعربي والإنكليزي. اختر مختبراً، أو جرّب الاختبار الشامل. إذا كنت مسجّلاً تُحفظ أفضل نتيجة لك في كل مختبر.', f'{len(pool)} questions across {len(QUIZ)} labs, in Arabic and English. Pick a lab or try the mixed quiz. Signed-in students keep their best score for each lab.')}</p>
{groups}
<h2 id="quiz-h">{bi('الاختبار الشامل', 'Mixed quiz')} <span class="note" style="font-size:14px;font-weight:400">{bi('(10 أسئلة عشوائية من كل المختبرات، تتغير في كل مرة)', '(10 random questions from every lab, different each time)')}</span></h2>
<div id="quiz" data-pick="10"></div><script type="application/json" id="quiz-data">{qd}</script>{QUIZ_JS}"""
    return page("quiz.html", "اختبر نفسك | Test yourself – بوابة الهندسة الكهربائية",
                "Self-test quizzes for every electrical engineering lab at the University of Wasit, in Arabic and English.", body, None,
                [("الرئيسية", "Home", "/"), ("اختبر نفسك", "Test yourself", None)])


def login_page():
    body = f"""<div id="login-root" class="card" style="max-width:480px;margin:10px auto 0">
<h1 style="font-size:28px">{bi('تسجيل الدخول', 'Sign in')}</h1>
<div id="lform">
<details id="lguide" class="lguide" style="margin:6px 0 14px;border:2px solid var(--cu,#c2571a);border-radius:14px;padding:10px 12px">
<summary style="cursor:pointer;font-weight:700;list-style:none;display:flex;align-items:center;gap:8px">🎬 <span><span lang="ar">أول مرة؟ شاهد دليل التسجيل والتوثيق وإكمال الملف (دقيقتان)</span><span lang="en">First time? Watch the sign-up and verification guide (2 min)</span></span></summary>
<video src="/assets/video/register-guide.mp4?v=2" poster="/assets/video/register-guide.jpg?v=2" controls playsinline preload="none" style="display:block;width:100%;max-width:260px;margin:10px auto 4px;border-radius:12px;background:#0b4f6c;aspect-ratio:9/16"></video>
<p style="margin:4px 0 0;font-size:.9em;color:var(--mute)"><span lang="ar">يشرح: إنشاء الحساب، وأين تجد رسالة تأكيد البريد، وتوثيق الطالب بالباركود أو بالطلب، وتوثيق الأستاذ، وإكمال الملف الشخصي.</span><span lang="en">Covers: creating the account, finding the verification email, student verification by QR or request, teacher verification, and completing the profile.</span></p>
</details>
<script>(()=>{{try{{const d=document.getElementById("lguide");if(!localStorage.getItem("mhk-signed")&&!localStorage.getItem("mhk-lguide")){{d.open=true;localStorage.setItem("mhk-lguide","1")}}}}catch(e){{}}}})()</script>
<p class="sub">{bi('سجّل حساباً مجانياً بالبريد وكلمة السر، أو ادخل مباشرة بحساب Google أو Microsoft أو Facebook أو غيرها. بعد الدخول تستطيع متابعة تقدّمك في التجارب، وكتابة ملاحظاتك، والتعليق.', 'Create a free account with email and password, or continue with Google, Microsoft, Facebook and others. Then you can track your progress, keep notes and comment.')}</p>
<div style="display:flex;gap:8px;margin:14px 0"><button class="tbtn" type="button" id="lt-in">{bi('تسجيل الدخول', 'Sign in')}</button><button class="tbtn ghost" type="button" id="lt-up">{bi('حساب جديد', 'New account')}</button></div>
<form id="lf" class="lfm" novalidate>
<div id="lnmw" hidden><label for="lnm">{bi('الاسم الكامل', 'Full name')}</label><input id="lnm" autocomplete="name" maxlength="60"></div>
<label for="lem">{bi('البريد الإلكتروني', 'Email')} <small class="lup" hidden>{bi('(إلزامي)', '(required)')}</small></label><input id="lem" name="username" type="email" autocomplete="username" required dir="ltr">
<label for="lpw">{bi('كلمة السر (6 أحرف على الأقل)', 'Password (at least 6 characters)')}</label><input id="lpw" type="password" autocomplete="current-password" minlength="6" required dir="ltr">
<button class="tbtn" type="submit" id="lsub" style="width:100%;justify-content:center;margin-top:6px">{bi('دخول', 'Sign in')}</button>
<button class="lnk" type="button" id="lfg">{bi('نسيت كلمة السر؟', 'Forgot password?')}</button>
</form>
<p style="text-align:center;color:var(--mute);margin:10px 0">{bi('أو ادخل مباشرة بأحد الحسابات الموثوقة', 'or continue with a trusted account')}</p>
<div id="lsso" class="sso-g"><button class="tbtn ghost sso" type="button" data-p="google"><svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.3 0-9.7-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg><span>Google</span></button><button class="tbtn ghost sso" type="button" data-p="microsoft" hidden><svg width="18" height="18" viewBox="0 0 23 23" aria-hidden="true"><path fill="#f35325" d="M1 1h10v10H1z"/><path fill="#81bc06" d="M12 1h10v10H12z"/><path fill="#05a6f0" d="M1 12h10v10H1z"/><path fill="#ffba08" d="M12 12h10v10H12z"/></svg><span>Microsoft</span></button><button class="tbtn ghost sso" type="button" data-p="facebook" hidden><svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="12" fill="#1877F2"/><path fill="#fff" d="M15.1 15.5l.5-3.4h-3.2V9.9c0-.9.5-1.8 1.9-1.8h1.5V5.2s-1.3-.2-2.6-.2c-2.6 0-4.3 1.6-4.3 4.5v2.6H6v3.4h2.9V24h3.5v-8.5z"/></svg><span>Facebook</span></button><button class="tbtn ghost sso" type="button" data-p="apple" hidden><svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M16.4 12.7c0-2.6 2.1-3.8 2.2-3.9-1.2-1.8-3.1-2-3.7-2-1.6-.2-3.1.9-3.9.9-.8 0-2-.9-3.3-.9-1.7 0-3.3 1-4.2 2.5-1.8 3.1-.5 7.7 1.3 10.2.9 1.2 1.9 2.6 3.2 2.6 1.3-.1 1.8-.8 3.3-.8s2 .8 3.3.8c1.4 0 2.3-1.3 3.1-2.5 1-1.4 1.4-2.8 1.4-2.9 0 0-2.7-1-2.7-4zM13.9 5.1c.7-.9 1.2-2 1-3.2-1 0-2.3.7-3 1.6-.7.8-1.2 2-1.1 3.1 1.2.1 2.3-.6 3.1-1.5z"/></svg><span>Apple</span></button><button class="tbtn ghost sso" type="button" data-p="github" hidden><svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 .5A11.5 11.5 0 0 0 8.4 22.9c.6.1.8-.3.8-.6v-2c-3.2.7-3.9-1.5-3.9-1.5-.5-1.3-1.3-1.7-1.3-1.7-1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1 1.8 2.8 1.3 3.5 1 .1-.8.4-1.3.7-1.6-2.6-.3-5.3-1.3-5.3-5.7 0-1.3.5-2.3 1.2-3.1-.1-.3-.5-1.5.1-3.1 0 0 1-.3 3.2 1.2a11 11 0 0 1 5.8 0c2.2-1.5 3.2-1.2 3.2-1.2.6 1.6.2 2.8.1 3.1.8.8 1.2 1.9 1.2 3.1 0 4.4-2.7 5.4-5.3 5.7.4.4.8 1.1.8 2.2v3.2c0 .3.2.7.8.6A11.5 11.5 0 0 0 12 .5z"/></svg><span>GitHub</span></button><button class="tbtn ghost sso" type="button" data-p="x" hidden><svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M18.2 2.3h3.4l-7.4 8.4 8.7 11.5h-6.8l-5.3-7-6.1 7H1.3l7.9-9L.8 2.3h7l4.8 6.4zm-1.2 17.9h1.9L7.1 4.2H5.1z"/></svg><span>X (Twitter)</span></button></div><p class="sso-n">{bi('حساب YouTube هو نفسه حساب Google. وحساب الجامعة (Microsoft 365) يدخل من زر Microsoft.', 'A YouTube account is your Google account. A university Microsoft 365 account works with the Microsoft button.')}</p>
</div>
<div id="lphone" hidden></div>
<div id="lsigned" hidden><p>{bi('أنت مسجّل الدخول باسم:', 'You are signed in as:')} <b id="lwho" dir="ltr"></b></p><a class="tbtn" href="/account.html">{bi('صفحتي', 'My page')}</a> <button class="tbtn ghost" type="button" id="lout">{bi('تسجيل الخروج', 'Sign out')}</button></div>
<p id="lmsg" role="status" style="margin:12px 0 0;font-weight:700"></p>
</div>"""
    return page("login.html", "تسجيل الدخول | Sign in – بوابة الهندسة الكهربائية", "Sign in to track lab progress, keep notes and comment.", body, None,
                [("الرئيسية", "Home", "/"), ("تسجيل الدخول", "Sign in", None)], '<meta name="robots" content="noindex">\n')


def account_page(teach):
    labs = [{"id": t["id"], "ar": t["ar"], "en": t["en"], "n": len(t["x"])} for t in teach]
    body = f"""<div id="acct-root">
<div id="a-out"><h1>{bi('صفحتي', 'My page')}</h1><p>{bi('سجّل دخولك لترى تقدّمك وملاحظاتك.', 'Sign in to see your progress and notes.')}</p><a class="tbtn" href="/login.html?next=/account.html">{bi('دخول / اشتراك', 'Sign in / Join')}</a></div>
<div id="a-in" hidden>
<div class="card ahead own-only"><div class="aav" id="a-av"></div><div class="ahm"><div class="anm"><h1 id="a-name"></h1><span id="a-role"></span></div><p id="a-mail" dir="ltr"></p><div id="a-ver" style="display:inline"></div> <a class="tbtn" id="a-edit" href="/account.html#edit" style="margin:6px 0">✏️ {bi('تعديل الملف', 'Edit profile')}</a> <button class="chip lg-btn" type="button" id="a-lkb" hidden></button><div id="a-rolenote"></div></div>
<button class="tbtn ghost aout" type="button" id="a-signout">{bi('تسجيل الخروج', 'Sign out')}</button></div>
<div class="ex" id="me-wrap"><div id="me-qrjoin"></div><div id="me-auth"></div><div id="me-body"></div><div id="me-sub"></div></div>
<div class="card own-only" style="margin-top:14px"><h2 style="margin-top:0">{bi('تقدّمي في المختبرات', 'My lab progress')}</h2><p id="a-sum" style="font-weight:700;margin:0 0 6px"></p><div class="prb" style="height:12px;margin-bottom:14px"><i id="a-sumbar" style="width:0"></i></div><div id="a-prog" class="prl"></div><button class="tbtn ghost" type="button" id="a-more" hidden style="margin-top:10px"></button></div>
<div class="card own-only" id="mylib" style="margin-top:14px"><h2 style="margin-top:0">📚 {bi('مكتبتي', 'My library')}</h2><div class="ml-t" role="tablist"></div><div class="ml-c"></div>
<div class="ml-lab" hidden><h3 style="margin:14px 0 4px">🧪 {bi('ملاحظات المختبرات', 'Lab notes')}</h3><div id="a-notes"></div></div>
<div class="ta" style="margin-top:10px"><a class="tbtn ghost" href="/library.html#refs">📚 {bi('المكتبة الرئيسية', 'Main library')}</a><a class="tbtn ghost" href="/library.html#notebook">📝 {bi('دفتر الملاحظات', 'Notebook')}</a></div></div>
<script defer src="/assets/mylib.js?v={ver('assets/mylib.js')}"></script>
</div></div>
<script>window.LABS={json.dumps(labs, ensure_ascii=False)};</script>
<script defer src="/exam/exam-core.js?v={ver('exam/exam-core.js')}"></script>
<script defer src="/exam/lib/jsQR.min.js"></script>
<script defer src="/exam/exam-fb.js?v={ver('exam/exam-fb.js')}"></script>
<script defer src="/exam/owner-live.js?v={ver('exam/owner-live.js')}"></script>
<script defer src="/exam/labexps.js?v={ver('exam/labexps.js')}"></script>
<script defer src="/exam/role-perms.js?v={ver('exam/role-perms.js')}"></script>
<script defer src="/exam/me.js?v={ver('exam/me.js')}"></script>
<script defer src="/exam/profile-lists.js?v={ver('exam/profile-lists.js')}"></script>
<script defer src="/assets/combo.js?v={ver('assets/combo.js')}"></script>
<script defer src="/assets/scan.js?v={ver('assets/scan.js')}"></script>
<script defer src="/assets/chatmedia.js?v={ver('assets/chatmedia.js')}"></script>
<script defer src="/exam/scholar.js?v={ver('exam/scholar.js')}"></script>
<script defer src="/exam/profile.js?v={ver('exam/profile.js')}"></script>"""
    # one personal page: the old "My profile" (exam/me.html) now lives here, each section shown by the account's role
    head = f'''<meta name="robots" content="noindex">
<link rel="stylesheet" href="/exam/exam.css?v={ver('exam/exam.css')}">
<style>#ex-acct{{display:none}}.ahead.ahead-slim #a-av,.ahead.ahead-slim .anm{{display:none}}.ahead.ahead-slim{{padding:12px 18px}}#me-wrap.ex{{max-width:none;margin:0;padding:0}}#acct-root .card{{background:var(--bg);margin:14px 0 0}}#me-wrap>div:not(:empty),#me-prof:not(:empty),#me-chat:not(:empty),#me-team:not(:empty){{margin-top:14px}}</style>
'''
    return page("account.html", "صفحتي | My page – بوابة الهندسة الكهربائية", "Your page: profile, role, messages, classes, marks, lab progress and notes.", body, None,
                [("الرئيسية", "Home", "/"), ("صفحتي", "My page", None)], head)


def teachers_page():
    body = f"""<div class="ex" style="max-width:none;padding:0"><h1>{bi('الهيئة التدريسية', 'Teaching staff')}</h1>
<p class="lead">{bi('كل الأساتذة الموثّقين في البوابة: افتح ملف الأستاذ لترى بحوثه وكتبه، أو راسله مباشرة.', 'Every verified teacher on the portal: open a profile for publications and books, or send a message.')}</p>
<div id="tc-auth"></div><div id="tc-root"><div class="card">⏳</div></div></div>
<script defer src="/exam/exam-core.js?v={ver('exam/exam-core.js')}"></script>
<script defer src="/exam/exam-fb.js?v={ver('exam/exam-fb.js')}"></script>
<script defer src="/exam/scholar.js?v={ver('exam/scholar.js')}"></script>
<script defer src="/exam/teachers.js?v={ver('exam/teachers.js')}"></script>"""
    head = f'''<meta name="robots" content="noindex">
<link rel="stylesheet" href="/exam/exam.css?v={ver('exam/exam.css')}">
<style>#ex-acct{{display:none}}#tc-l{{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,330px),1fr));gap:14px;margin:14px 0}}#tc-l .card{{margin:0;display:flex;flex-direction:column;gap:8px}}.tc-h{{display:flex;gap:12px;align-items:center}}.tc-h img,.tc-av{{width:64px;height:64px;border-radius:50%;object-fit:cover;flex:none}}.tc-av{{display:inline-flex;align-items:center;justify-content:center;background:#0b4f6c;color:#fff;font-weight:700;font-size:26px}}.tc h2{{margin:0;font-size:1.1em;border:0;padding:0;overflow-wrap:anywhere}}.tc h2 a{{color:inherit}}.tc-m{{color:var(--mute);font-size:.92em;overflow-wrap:anywhere}}.tc-my{{font-weight:700;font-size:.93em}}.tc-b{{display:flex;flex-wrap:wrap;gap:8px;margin-top:auto}}.tc-b .btn{{font-size:.93em;min-height:42px;padding:8px 14px}}.tc-t{{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:12px}}.tc-t button{{font:inherit;font-weight:700;padding:8px 16px;border-radius:999px;border:1.5px solid var(--line);background:transparent;color:inherit;cursor:pointer}}.tc-t button[aria-pressed=true]{{background:#0b4f6c;border-color:#0b4f6c;color:#fff}}</style>
'''
    return page("teachers/", "الهيئة التدريسية | Teaching staff – بوابة الهندسة الكهربائية", "Verified teachers: profiles, publications, books and messages.", body, None,
                [("الرئيسية", "Home", "/"), ("الهيئة التدريسية", "Teaching staff", None)], head)


def credit_page():
    body = f"""<div class="ex" style="max-width:none;padding:0"><div id="cr-root"><div class="card">⏳</div></div></div>
<script defer src="/assets/credit.js?v={ver('assets/credit.js')}"></script>"""
    return page("credit/", "الدفع والرصيد | Payment and credit – بوابة الهندسة الكهربائية", "How to pay, top up and check the credit for the simulators.", body, None,
                [("الرئيسية", "Home", "/"), ("الدفع والرصيد", "Payment and credit", None)], f"""<link rel="stylesheet" href="/exam/exam.css?v={ver('exam/exam.css')}">
<style>#ex-acct{{display:none}}.cr-t{{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 14px}}.cr-t a{{flex:1 1 200px;text-align:center;padding:12px;border:1px solid var(--line);border-radius:12px;font-weight:700;text-decoration:none;color:var(--ink);background:var(--bg)}}.cr-t a[aria-current]{{background:var(--cu);border-color:var(--cu);color:#fff}}.cr-p{{display:flex;gap:10px;flex-wrap:wrap}}.cr-p button{{flex:1 1 130px;font:inherit;padding:12px;border:2px solid var(--line);border-radius:12px;background:var(--bg);color:var(--ink);cursor:pointer;line-height:1.6}}.cr-p button[aria-pressed=true]{{border-color:var(--cu)}}.cr-p b{{font-size:1.4em;display:block}}#cr-root .card{{margin:0 0 14px}}#cr-root h2{{margin-top:0}}.cr-n{{font-size:3em;font-weight:700;line-height:1.2}}.cr-bar{{height:14px;border-radius:8px;background:var(--line);overflow:hidden;margin:10px 0}}.cr-bar i{{display:block;height:100%;background:var(--cu)}}#cr-code{{letter-spacing:2px;text-transform:uppercase}}</style>
""")


def challenges_page():
    body = f"""<h1>🏆 <span lang="ar">التحديات والجوائز والمشاكل العالمية</span><span lang="en">Challenges, prizes and global problems</span></h1>
<p class="lead"><span lang="ar">مسابقات وجوائز تطرحها شركات ومؤسسات في الكهرباء والإلكترونيك والطاقة والاتصالات، ومسابقات طلابية، ومشاكل عالمية رُصدت لها جوائز مالية. القائمة تُحدَّث تلقائياً كل يوم من صفحات الشركات والمنصات.</span><span lang="en">Competitions and prizes from companies and institutions in electrical, electronic, energy and communications engineering, student competitions, and global problems with cash prizes. Updated automatically every day.</span></p>
<div id="chx-root"><p>…</p></div>
<script defer src="/assets/challenges.js?v={ver('assets/challenges.js')}"></script>"""
    return page("challenges/", "التحديات والجوائز | Challenges and prizes – بوابة الهندسة الكهربائية", "Open challenges, prizes and global problems in electrical and electronic engineering, checked daily.", body, None,
                [("الرئيسية", "Home", "/"), ("التحديات والجوائز", "Challenges and prizes", None)], "")

def writing_page():
    body = f"""<h1>✍️ <span lang="ar">دليل الكتابة العلمية</span><span lang="en">Scientific writing guide</span></h1>
<p class="lead"><span lang="ar">مسار متكامل للباحث: اختيار عنوان البحث، كتابة البحث، القوالب العالمية، توثيق المصادر، المستوعبات والتصنيفات، دور النشر، وكتابة تقرير التجربة. شروحات من البداية، أمثلة هندسية، وأدوات تدريبية.</span><span lang="en">A step-by-step research guide: research titles, paper writing, manuscript templates, citations, indexing databases and quartiles, academic publishers, and lab reports, with engineering examples and practice tools.</span></p>
<div id="wg-root"><p>…</p></div>
<script defer src="/assets/writing-academic.js?v={ver('assets/writing-academic.js')}"></script>
<script defer src="/assets/writing-guide.js?v={ver('assets/writing-guide.js')}"></script>"""
    return page("writing/", "دليل الكتابة العلمية | Scientific writing guide – بوابة الهندسة الكهربائية", "A scientific writing guide with engineering examples, global manuscript templates, citation styles, indexing databases, quartiles, academic publishers and lab reports.", body, None,
                [("الرئيسية", "Home", "/"), ("دليل الكتابة العلمية", "Writing guide", None)], "")

def timetable_page():
    body = f"""<div id="tt-root"><div class="card"><p>⏳</p></div></div>
<style>.tg-tabs{{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 12px}}.tg-tabs button{{flex:1 1 180px;min-height:48px;font:inherit;font-weight:700;cursor:pointer;color:var(--ink);background:var(--bg);border:1px solid var(--line);border-radius:12px}}.tg-tabs button[aria-selected=true]{{background:var(--cu);border-color:var(--cu);color:#fff}}.tg-row{{display:flex;gap:8px;flex-wrap:wrap}}.tg-step{{border:1px solid var(--line);border-radius:14px;padding:12px;margin:0 0 12px}}</style>
<script defer src="/assets/schedule.js?v={ver('assets/schedule.js')}"></script>
<script>addEventListener("DOMContentLoaded",()=>MHKSched.page(document.getElementById("tt-root")))</script>"""
    return page("timetable/", "جدول المحاضرات | Lecture timetable – بوابة الهندسة الكهربائية", "A lecture timetable opened from its QR code.", body, None,
                [("الرئيسية", "Home", "/"), ("جدول المحاضرات", "Lecture timetable", None)], '<meta name="robots" content="noindex">\n')

def team_page():
    body = f"""<div id="team-root"><div class="card"><p>…</p></div></div>
<script defer src="/exam/lib/qrcode.min.js"></script>
<script defer src="/assets/scan.js?v={ver('assets/scan.js')}"></script>
<script defer src="/assets/chatmedia.js?v={ver('assets/chatmedia.js')}"></script>
<script defer src="/hub/ai.js?v={ver('hub/ai.js')}"></script>
<script defer src="/assets/schedule.js?v={ver('assets/schedule.js')}"></script>
<script defer src="/assets/team.js?v={ver('assets/team.js')}"></script>"""
    return page("team/", "مجاميع العمل المشتركة | Work groups – بوابة الهندسة الكهربائية", "Work groups for students: chat and see who is online.", body, None,
                [("الرئيسية", "Home", "/"), ("مجاميع العمل المشتركة", "Work groups", None)], '<meta name="robots" content="noindex">\n')

def admin_page(teach):
    labs = [{"id": t["id"], "ar": t["ar"], "en": t["en"], "n": len(t["x"])} for t in teach]
    body = f"""<div id="admin-root">
<h1>{bi('لوحة الأستاذ', 'Teacher dashboard')}</h1>
<p id="ad-no" class="mebox">…</p>
<div id="ad-yes" hidden>
<p class="note">{bi('آخر تحديث:', 'Updated:')} <span id="ad-upd"></span> · {bi('ملاحظات الطلاب الخاصة لا تظهر هنا.', 'Students\' private notes are never shown here.')}</p>
<div id="ad-kpi" class="kpis"></div>
<h2>📥 <span lang="ar">الطلبات الجديدة</span><span lang="en">New requests</span></h2><div id="ad-req" class="mebox">…</div>
<h2>{bi('المختبرات', 'Labs')}</h2><div style="overflow-x:auto"><table id="ad-labs" class="tbl"></table></div>
<h2>{bi('الطلاب', 'Students')}</h2><div style="overflow-x:auto"><table id="ad-st" class="tbl"></table></div>
<h2>{bi('آخر التعليقات', 'Latest comments')}</h2><div id="ad-cm"></div>
</div></div>
<script>window.LABS={json.dumps(labs, ensure_ascii=False)};</script>"""
    return page("admin.html", "لوحة الأستاذ | Teacher dashboard", "Teacher dashboard.", body, None,
                [("الرئيسية", "Home", "/"), ("لوحة الأستاذ", "Teacher dashboard", None)], '<meta name="robots" content="noindex">\n')


FONT_CSS = "https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;700&family=IBM+Plex+Sans:wght@400;500;700&display=swap"
FB_SDK = [f"https://www.gstatic.com/firebasejs/10.12.2/firebase-{x}-compat.js" for x in ("app", "auth", "firestore")]


def app_page():
    body = f"""<div id="app-root">
<h1>{bi('تطبيق بوابة الهندسة الكهربائية', 'The Electrical Engineering Hub app')}</h1>
<p class="sub">{bi('ثبّت الموقع كتطبيق على جوالك أو حاسوبك. بعد التثبيت تفتح المختبرات والمحاكيات والحاسبات والاختبارات والبحث حتى دون إنترنت، وتُحفظ علامات «أنجزت» وملاحظاتك على الجهاز ثم تُرفع إلى حسابك عندما يعود الاتصال.', 'Install the site as an app on your phone or computer. Labs, simulators, calculators, quizzes and search then open without the internet, and your ticks and notes are kept on the device and synced when you reconnect.')}</p>
<div class="card" id="inst-hero" hidden style="margin-top:16px;text-align:center;border:2px solid var(--cu);padding:22px 16px">
<div style="font-size:52px;line-height:1">📲</div>
<h2 style="margin:8px 0 6px">{bi('ثبّت التطبيق على جوالك', 'Install the app on your phone')}</h2>
<p id="hero-msg" style="margin:0 0 14px;line-height:1.9"></p>
<button id="hero-btn" class="tbtn" type="button" style="font-size:20px;padding:16px 26px;min-height:60px;width:100%;max-width:420px">📲 {bi('ثبّت التطبيق الآن', 'Install the app now')}</button>
<a id="hero-chrome" class="tbtn" hidden style="font-size:18px;padding:14px 22px;width:100%;max-width:420px;display:inline-block;margin-top:10px">🌐 {bi('افتح في Chrome لإكمال التثبيت', 'Open in Chrome to finish installing')}</a>
<div id="hero-help" hidden style="text-align:start;margin-top:14px;line-height:2"></div>
</div>
<div class="card qrc" id="qr-card" style="margin-top:16px"><div class="qrs">
<figure><img src="/icons/qr-android.svg" alt="QR Android" width="170" height="170" loading="lazy"><figcaption>🤖 <span lang="ar">أندرويد</span><span lang="en">Android</span> <a href="/icons/qr-android.png" download="ee-hub-android-qr.png" title="PNG">⬇️</a></figcaption></figure>
<figure><img src="/icons/qr-ios.svg" alt="QR iPhone" width="170" height="170" loading="lazy"><figcaption> <span lang="ar">آيفون وآيباد</span><span lang="en">iPhone &amp; iPad</span> <a href="/icons/qr-ios.png" download="ee-hub-iphone-qr.png" title="PNG">⬇️</a></figcaption></figure>
</div>
<div><h2 style="margin-top:0">{bi('امسح رمز جهازك بالكاميرا', 'Scan the code for your device')}</h2>
<p style="margin:0">{bi('وجّه كاميرا الجوال نحو رمز جهازك واضغط الرابط الذي يظهر، فتفتح هذه الصفحة بخطوات التثبيت المناسبة لجهازك. اضغط ⬇️ تحت أي رمز لتحميله بدقة عالية للطباعة على الملازم أو للصقه في المختبر.', 'Point your phone camera at the code for your device and tap the link; this page opens with the right install steps. Tap ⬇️ under a code to download a high-resolution copy for printing.')}</p></div></div>
<div class="card" style="margin-top:16px"><h2 style="margin-top:0">{bi('١. التثبيت', '1. Install')}</h2>
<p id="inst-state" style="margin:0 0 10px"></p>
<button class="instb tbtn" type="button" hidden>📲 {bi('ثبّت التطبيق', 'Install the app')}</button>
<ol id="ios-steps" hidden style="margin:10px 0 0;padding-inline-start:20px;line-height:2">
<li>{bi('افتح الموقع في Safari.', 'Open the site in Safari.')}</li>
<li>{bi('اضغط زر المشاركة ⬆️ أسفل الشاشة (في iOS 26: اضغط «⋯» ثم «مشاركة»).', 'Tap the Share button ⬆️ (on iOS 26: tap “⋯”, then “Share”).')}</li>
<li>{bi('اختر «إضافة إلى الشاشة الرئيسية» (إن لم تجده: «عرض المزيد»).', 'Choose “Add to Home Screen” (if missing: “View More”).')}</li>
<li>{bi('اضغط «إضافة». ستظهر أيقونة البوابة مع تطبيقاتك.', 'Tap “Add”. The hub icon appears with your apps.')}</li></ol></div>
<div class="card" style="margin-top:16px" id="pc"><h2 style="margin-top:0">💻 {bi('على الحاسبة (Windows أو Mac)', 'On a computer (Windows or Mac)')}</h2>
<ol style="margin:0;padding-inline-start:20px;line-height:2">
<li>{bi('افتح الموقع في Chrome أو Edge وأنت متصل بالإنترنت، وسجّل دخولك، واترك الصفحة ثوانيَ حتى يكتمل الحفظ في الخطوة ٢ أدناه.', 'Open the site in Chrome or Edge while online, sign in, and leave the page open a few seconds until step 2 below shows everything saved.')}</li>
<li>{bi('ثبّته كتطبيق، حسب متصفحك:', 'Install it as an app, by browser:')}<ul style="margin:2px 0;line-height:1.9">
<li>Chrome: {bi('اضغط أيقونة التثبيت ⊕ في آخر شريط العنوان. إن لم تظهر: افتح القائمة ⋮ واختر «Cast, save and share» ثم «Install page as app».', 'click the install icon ⊕ at the end of the address bar. If it is not there: open menu ⋮, choose “Cast, save and share”, then “Install page as app”.')}</li>
<li>Edge: {bi('افتح القائمة … واختر «Apps» ثم «Install this site as an app».', 'open menu …, choose “Apps”, then “Install this site as an app”.')}</li>
<li>Safari (Mac): {bi('من قائمة File اختر «Add to Dock».', 'in the File menu choose “Add to Dock”.')}</li></ul></li>
<li>{bi('ستظهر أيقونة على سطح المكتب وفي قائمة Start، تفتح الموقع في نافذة خاصة به كأي برنامج.', 'An icon appears on the desktop and in the Start menu and opens the site in its own window like any program.')}</li>
<li>{bi('دون إنترنت: افتح الأيقونة، أو اكتب عنوان الموقع في المتصفح نفسه، وستعمل المحاكيات كلها.', 'Offline: open the icon, or type the site address in the same browser, and every simulator works.')}</li></ol>
<p class="note" style="margin:10px 0 0;line-height:1.9">⚠️ {bi('استخدم المتصفح نفسه دائماً (ما يحفظه Chrome لا يراه Edge). لا تستخدم التصفح المتخفي (Incognito) لأنه يمسح كل شيء عند الإغلاق، ولا تمسح بيانات التصفح؛ وإن مسحتها فافتح الموقع متصلاً مرة أخرى. Firefox يشغّل المحاكيات دون إنترنت لكنه لا يثبّت الموقع كتطبيق.', 'Always use the same browser (what Chrome saves, Edge cannot see). Don’t use Incognito, which wipes everything when closed, and don’t clear browsing data; if you do, open the site online once again. Firefox runs the simulators offline but cannot install the site as an app.')}</p></div>
<div class="card" style="margin-top:16px"><h2 style="margin-top:0">{bi('٢. الحفظ للعمل دون إنترنت', '2. Save for offline use')}</h2>
<p class="note" style="margin:0">{bi('يُحفظ كل شيء تلقائياً بعد أول فتح للموقع. للتأكد، أو إذا كان الحفظ ناقصاً، اضغط الزر وأنت متصل بالإنترنت (حوالي 4 ميغابايت).', 'Everything is saved automatically after the first visit. To make sure, or if something is missing, press the button while online (about 4 MB).')}</p>
<div id="off-state" style="margin-top:8px">…</div>
<button id="off-go" class="tbtn" type="button" hidden>⬇️ {bi('احفظ كل شيء الآن', 'Save everything now')}</button></div>
<div class="card" style="margin-top:16px"><h2 style="margin-top:0">{bi('ما الذي يعمل دون إنترنت؟', 'What works offline?')}</h2>
<ul style="margin:0;line-height:2">
<li>✅ {bi('صفحات المختبرات الـ17 وقوائم التجارب', 'All 17 lab pages and experiment lists')}</li>
<li>✅ {bi('المحاكيات، وحاسبات القوانين الـ27', 'Simulators and the 27 law calculators')}</li>
<li>✅ {bi('اختبر نفسك والبحث في الموقع', 'Self-tests and site search')}</li>
<li>✅ {bi('علامات «أنجزت» والملاحظات (تُرفع لاحقاً)', 'Ticks and notes (synced later)')}</li>
<li>❌ {bi('فيديوهات يوتيوب، والتعليقات الجديدة، وتسجيل الدخول لأول مرة', 'YouTube videos, posting new comments, and first-time sign-in')}</li></ul></div>
</div>"""
    return page("app.html", "التطبيق | The app – بوابة الهندسة الكهربائية", "Install the Electrical Engineering Hub as an app that works offline.", body, None,
                [("الرئيسية", "Home", "/"), ("التطبيق", "The app", None)])


def build_guide():
    g = (ROOT / "scripts" / "course" / "guide.src.html").read_text(encoding="utf-8")
    head = ('<link rel="icon" href="/icons/favicon.svg" type="image/svg+xml"><link rel="manifest" href="/manifest.webmanifest"><meta name="theme-color" content="#0b4f6c">'
            '<link rel="canonical" href="https://mohammedkk.github.io/course/guide.html">'
            '<meta name="description" content="دليل تفاعلي من 50 تجربة للتمديدات الكهربائية المنزلية: رسم توصيل لكل تجربة سلكاً بعد سلك، مع خطوات التنفيذ والقطع في السوق.">'
            '<script async src="https://www.googletagmanager.com/gtag/js?id=G-SZJRTMWGZW"></script>'
            "<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','G-SZJRTMWGZW');</script>")
    bar = ('<div style="background:#0b4f6c;color:#fff;padding:10px max(4vw,16px);display:flex;gap:10px;flex-wrap:wrap;align-items:center;justify-content:space-between;font:600 15px/1.4 \'IBM Plex Sans Arabic\',Tahoma,sans-serif">'
           '<a href="/" style="color:#fff;text-decoration:none;display:flex;gap:8px;align-items:center"><img src="/icons/icon-192.png" alt="" width="26" height="26" style="border-radius:6px">بوابة الهندسة الكهربائية</a>'
           '<span style="display:flex;gap:8px;flex-wrap:wrap"><a href="/labs/wiring.html" style="color:#fff;border:1.5px solid #ffffff88;border-radius:18px;padding:4px 12px;text-decoration:none">📘 صفحة الدورة: تقدّمك واختبارها</a>'
           '<a href="/app.html" style="color:#fff;border:1.5px solid #ffffff88;border-radius:18px;padding:4px 12px;text-decoration:none">📲 التطبيق</a></span></div>')
    g = g.replace("</head>", head + "\n</head>", 1)
    g = re.sub(r"<body>", "<body>\n" + bar.replace("\\", "\\\\"), g, count=1)
    g = g.replace("</body>", '<script src="/assets/app.js"></script>\n</body>', 1)
    (ROOT / "course").mkdir(exist_ok=True)
    (ROOT / "course" / "guide.html").write_text(g, encoding="utf-8")


def load_articles():
    import markdown
    arts = []
    for f in sorted((ROOT / "scripts" / "articles").glob("*.md")):
        raw = f.read_text(encoding="utf-8")
        _, fm, body = raw.split("---", 2)
        meta = {k.strip(): v.strip() for k, v in (l.split(":", 1) for l in fm.strip().splitlines())}
        meta["html"] = markdown.markdown(body.strip(), extensions=["tables"])
        meta["text"] = re.sub(r"<[^>]+>", " ", meta["html"])
        arts.append(meta)
    return sorted(arts, key=lambda a: a["date"], reverse=True)


def article_pages(teach):
    arts = load_articles()
    (ROOT / "articles").mkdir(exist_ok=True)
    L = {t["id"]: t for t in teach}
    for a in arts:
        lab = L.get(a.get("lab", ""))
        more = "".join(f'<a href="/articles/{b["slug"]}.html">{esc(b["title"])}</a>' for b in arts if b is not a)
        body = f"""<p class="note" style="margin:0">{esc(a['date'])} · {bi('م. محمد حمزة خضر', 'Mohammed Hamzah Khudhur')} · {" · ".join(esc(x.strip()) for x in a.get('tags', '').split(','))}</p>
<h1>{esc(a['title'])}</h1>
<p class="sub" lang="en" style="display:block!important;direction:ltr;text-align:start;font-size:14px">{esc(a.get('title_en', ''))}</p>
<article class="art" lang="ar" dir="rtl">{a['html']}</article>
{f'<p class="mebox">📘 {bi("مرتبط بـ", "Related:")} <a href="/labs/{lab["id"]}.html" style="color:var(--cu);font-weight:700">{bi(lab["ar"], lab["en"])}</a></p>' if lab else ''}
<div class="ta"><button class="tbtn ghost" id="shr" type="button">{bi('مشاركة المقال', 'Share this article')}</button><a class="tbtn ghost" href="/articles/">{bi('← كل المقالات', '← All articles')}</a></div>
{f'<h2>{bi("مقالات أخرى", "More articles")}</h2><div class="rel">{more}</div>' if more else ''}"""
        ld = {"@context": "https://schema.org", "@type": "Article", "headline": a["title"], "alternativeHeadline": a.get("title_en", ""),
              "datePublished": a["date"], "inLanguage": "ar", "description": a["summary"], "url": f"{SITE}/articles/{a['slug']}.html",
              "author": {"@type": "Person", "name": "Mohammed Hamzah Khudhur", "url": SITE + "/"}, "image": SITE + "/og-image.png"}
        (ROOT / "articles" / f"{a['slug']}.html").write_text(page(f"articles/{a['slug']}.html", a["title"] + " | بوابة الهندسة الكهربائية", a["summary"], body, ld,
            [("الرئيسية", "Home", "/"), ("مقالات", "Articles", "/articles/"), (a["title"], a.get("title_en", a["title"]), None)]), encoding="utf-8")
    cards = "".join(f'<a class="qi" href="/articles/{a["slug"]}.html"><span class="qt">{esc(a["date"])} · {esc(a.get("tags", ""))}</span><b>{esc(a["title"])}</b><small>{esc(a["summary"])}</small></a>' for a in arts)
    body = f"""<h1>{bi('مقالات تقنية', 'Technical articles')}</h1>
<p class="sub">{bi('مقالات عملية قصيرة بالعربي في التمديدات والحماية والقدرة، من خبرة المختبر والعمل الميداني.', 'Short practical articles in Arabic on wiring, protection and power, from lab and field experience.')}</p>
<div style="margin-top:16px">{cards}</div>"""
    (ROOT / "articles" / "index.html").write_text(page("articles/", "مقالات تقنية | Technical articles – بوابة الهندسة الكهربائية", "Practical Arabic articles on home wiring, protection and power.", body, None,
        [("الرئيسية", "Home", "/"), ("مقالات", "Articles", None)]), encoding="utf-8")
    return arts


HOSTED_BOOKS = json.loads((ROOT / "scripts" / "library_hosted.json").read_text(encoding="utf-8"))["books"] if (ROOT / "scripts" / "library_hosted.json").exists() else {}


def course_refs():
    """Library section: references for every course of the curriculum, with a search box."""
    L = json.loads((ROOT / "scripts" / "library_refs.json").read_text(encoding="utf-8"))
    O, S, V = L["open"], L["std"], L.get("videos", {})
    # a fifth item in an open book's entry is its file in library/books/: the PDF is kept on this site and read offline
    def hosted(k):
        if len(O[k]) < 5: return None
        n = O[k][4]; sz = HOSTED_BOOKS.get(n)   # books live encrypted in the "books" repository (mohammedkk.github.io/books/)
        return {"id": "h-" + n, "title": O[k][0], "pdf": "/books/" + n + ".bin", "aad": "library/" + n, "bytes": sz} if sz else None
    HOSTED = [h for h in map(hosted, O) if h]
    def ob(k):
        t, a, lic, u = O[k][:4]; h = hosted(k)
        dl = (f' <a class="lib-lic" href="{esc(u)}" target="_blank" rel="noopener">{bi("المصدر والترخيص", "Source and licence")}</a>') if h else ""
        return (f'<li class="lb-o"><button type="button" class="lib-read" data-title="{esc(t)}">📖 <b dir="ltr">{esc(t)}</b></button>'
                f' <span dir="ltr" style="opacity:.8">— {esc(a)}</span> <span class="tag" dir="ltr">{esc(lic)}</span>{dl}</li>')
    def sb(k):
        t, a, pub = S[k]; q = urllib.parse.quote_plus(f"{t} {a.split(',')[0]}")
        return (f'<li><b dir="ltr">{esc(t)}</b> <span dir="ltr" style="opacity:.8">— {esc(a)} · {esc(pub)}</span>'
                f' <span class="lib-status" dir="auto">{bi("نسخة PDF مرخّصة مطلوبة", "Licensed PDF required")}</span></li>')
    # a sixth item says what the book is: book, notes (lectures), qa (questions, mostly with solutions) or exam
    GR = [("book", "📘", "الكتب المنهجية", "Textbooks"), ("notes", "🧑‍🏫", "محاضرات أقسام الكهرباء", "University lecture notes"), ("qa", "❓", "أسئلة ومسائل وحلول وكراسات مختبر", "Questions, problems with solutions, lab manuals"),
          ("exam", "📝", "امتحانات سابقة", "Past examinations"), ("other", "🔗", "مراجع مفتوحة أخرى", "Other open references")]
    def groups(op):
        by = {}
        for k in op: by.setdefault((O[k][5] if len(O[k]) > 5 else "book") if hosted(k) else "other", []).append(k)
        return "".join(f"""<details class="lb-g" data-g="{g}"{" open" if g == "book" else ""}><summary>{ic} {bi(a, e)} <span class="lb-k">{len(by[g])}</span></summary><ul dir="ltr" style="text-align:left">{''.join(ob(k) for k in by[g])}</ul></details>""" for g, ic, a, e in GR if g in by)
    stage = {}
    for y, yr in enumerate(json.loads((ROOT / "scripts" / "curriculum.json").read_text(encoding="utf-8"))["years"], 1):
        for c in re.findall(r"(?:UoWEE|WUO|COE|WU|EE)\s?\d+", json.dumps(yr, ensure_ascii=False)): stage.setdefault(c.replace(" ", ""), y)
    cards = ""
    for codes, ar, en, op, st in L["courses"]:
        sy = " ".join(str(x) for x in sorted({stage[c.replace(" ", "")] for c in codes if c.replace(" ", "") in stage}))
        vid = "".join(f"""<details class="lb-v" open><summary>🎬 {bi(esc(v["ar"]), esc(v["en"]))}</summary>
<div style="position:relative;padding-top:56.25%;margin-top:8px;border-radius:12px;overflow:hidden"><iframe loading="lazy" style="position:absolute;inset:0;width:100%;height:100%;border:0" src="https://www.youtube-nocookie.com/embed/videoseries?list={esc(v["list"])}" title="{esc(v["en"])}" allow="encrypted-media; picture-in-picture" allowfullscreen></iframe></div>
<p style="margin:6px 0 0"><a href="https://www.youtube.com/playlist?list={esc(v["list"])}" target="_blank" rel="noopener">▶️ {bi("افتح القائمة في يوتيوب", "Open the playlist on YouTube")}</a></p></details>""" for c in codes for v in ([V[c]] if c in V else []))
        LX = L.get("lectures", {}).get(codes[0], [])
        if LX:
            vid += f"""<details class="lb-g" data-g="lec" open><summary>🎥 {bi('محاضرات مصوّرة من جامعات عالمية', 'Recorded lectures from universities')} <span class="lb-k">{len(LX)}</span></summary><ul dir="ltr" style="text-align:left">""" + "".join(
                f'<li><a href="{esc(u)}" target="_blank" rel="noopener">🎥 <b>{esc(t)}</b></a> <span style="opacity:.8">— {esc(a)}</span></li>' for t, a, u in LX) + "</ul></details>"
        cards += f"""<section class="lb-c" id="c-{esc(codes[0].replace(' ', ''))}" data-y="{sy}" data-k="{esc((ar + ' ' + en + ' ' + ' '.join(codes) + ' ' + ' '.join(O[k][0] + ' ' + O[k][1] for k in op) + ' ' + ' '.join(S[k][0] + ' ' + S[k][1] for k in st)).lower())}">
<h3 style="margin:0 0 4px">{bi(esc(ar), esc(en))}</h3><div style="font-size:.85em;opacity:.7" dir="ltr">{' · '.join(esc(c) for c in codes)}</div>
{vid}{groups(op)}
<details class="lb-g" data-g="std"><summary>📚 {bi('المراجع العالمية الأكثر اعتماداً في المقرر', 'Most widely adopted textbooks')} <span class="lb-k">{len(st)}</span></summary><ul dir="ltr" style="text-align:left">{''.join(sb(k) for k in st)}</ul></details></section>"""
    return f"""<h2 id="refs">{bi('مراجع المقررات الدراسية', 'Course references')}</h2>
<p class="sub">{bi('افتح المرجع داخل قارئ المكتبة، واكتب أو ظلّل أو سطّر ملاحظاتك الخاصة بعد تسجيل الدخول. النسخ غير المتاحة أو التي تحتاج ترخيصاً لا تُفتح خارج الموقع. المصادر المفتوحة تخضع لترخيصها الأصلي. الكتب المؤشَّرة بعبارة «PDF داخل الموقع» يمكن حفظها على جهازك لقراءتها والكتابة عليها بلا إنترنت، وتُرسل كتابتك إلى حسابك عند عودة الاتصال.', 'Open references in the library reader and sign in to write, highlight and underline privately. Unavailable or unlicensed copies do not redirect elsewhere. Open references retain their original licenses. Books marked “PDF on this site” can be saved on your device to read and annotate offline; your notes reach your account when the connection returns.')}</p>
<div class="ta"><button id="lib-notes" class="tbtn" type="button">📝 {bi("سجل ملاحظاتك", "My reading notebook")}</button></div>
<h3>{bi("مراجع محمية حسب الصلاحيات الحالية", "Protected references — existing permissions")}</h3><div id="lib-protected" class="ta"></div>
<link rel="stylesheet" href="/assets/library-reader.css?v={ver('assets/library-reader.css')}">
<script defer src="/exam/exam-core.js?v={ver('exam/exam-core.js')}"></script>
<script defer src="/exam/exam-fb.js?v={ver('exam/exam-fb.js')}"></script>
<script>window.LIB_HOSTED={json.dumps(HOSTED, ensure_ascii=False)};</script>
<script defer src="/assets/library-store.js?v={ver('assets/library-store.js')}"></script>
<script defer src="/assets/library-reader.js?v={ver('assets/library-reader.js')}"></script>
<script defer src="/assets/mylib.js?v={ver('assets/mylib.js')}"></script>
<input id="lb-q" type="search" placeholder="🔎 ابحث باسم المقرر أو الكتاب أو المؤلف أو الرمز · Search course, book, author or code" style="width:100%;padding:12px 14px;border-radius:12px;border:1px solid rgba(127,127,127,.4);background:transparent;color:inherit;font:inherit;margin:6px 0 10px">
<div class="lb-f" id="lb-fy" role="group" aria-label="المرحلة الدراسية">{"".join(f'<button type="button" class="tbtn ghost" data-v="{v}" aria-pressed="{"true" if not v else "false"}">{bi(a, e)}</button>' for v, a, e in [("", "كل المراحل", "All stages"), ("1", "المرحلة الأولى", "Stage 1"), ("2", "المرحلة الثانية", "Stage 2"), ("3", "المرحلة الثالثة", "Stage 3"), ("4", "المرحلة الرابعة", "Stage 4")])}</div>
<div class="lb-f" id="lb-fg" role="group" aria-label="نوع المرجع">{"".join(f'<button type="button" class="tbtn ghost" data-v="{v}" aria-pressed="{"true" if not v else "false"}">{bi(a, e)}</button>' for v, a, e in [("", "كل الأنواع", "All types"), ("book", "الكتب", "Textbooks"), ("notes", "المحاضرات", "Lecture notes"), ("qa", "الأسئلة والحلول", "Questions and solutions"), ("exam", "الامتحانات", "Exams")])}</div>
<p id="lb-n" class="note" style="margin:0 0 8px"></p>
<style>.lb-c{{border:1px solid rgba(127,127,127,.3);border-radius:14px;padding:14px;margin:12px 0}}.lb-c ul{{margin:0;padding-inline-start:20px}}.lb-c li{{margin:5px 0;line-height:1.6}}.lb-c .tag{{white-space:nowrap;font-size:.75em;padding:1px 7px;border-radius:8px;background:rgba(46,160,90,.18)}}.lb-v summary,.lb-g summary{{cursor:pointer;font-weight:700;margin-top:8px;padding:6px 0}}.lb-k{{font-size:.8em;padding:1px 8px;border-radius:9px;background:rgba(127,127,127,.22)}}.lb-f{{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 8px}}.lb-f button{{padding:6px 12px;font-size:.9em}}.lb-f button[aria-pressed=true]{{background:#1465a9;color:#fff;border-color:#1465a9}}@media print{{#lb-q,#lb-n,.lb-v{{display:none}}}}</style>
<div id="lb-list">{cards}</div>
<script>(()=>{{const q=document.getElementById('lb-q'),n=document.getElementById('lb-n'),C=[...document.querySelectorAll('.lb-c')];
const norm=s=>s.toLowerCase().replace(/[إأآ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي');
const F={{y:'',g:''}},n0=[...document.querySelectorAll('.lb-g')].map(d=>d.open);
const run=()=>{{const w=norm(q.value).split(/\\s+/).filter(Boolean),on=w.length||F.y||F.g;let k=0,m=0;C.forEach(c=>{{const head=norm([...c.querySelectorAll('h3,h3+div')].map(e=>e.textContent).join(' '));let any=false;
c.querySelectorAll('.lb-g').forEach(d=>{{const gok=!F.g||d.dataset.g===F.g;let v=0;d.querySelectorAll('li').forEach(li=>{{const t=head+' '+norm(li.textContent);const ok=gok&&w.every(x=>t.includes(x));li.hidden=!ok;v+=ok}});d.hidden=!v;if(on&&v&&(F.g||w.length))d.open=true;any=any||v>0;if(d.dataset.g!=='std')d.dataset.v=v}});
const ok=any&&(!F.y||(' '+c.dataset.y+' ').includes(' '+F.y+' '));c.hidden=!ok;k+=ok;if(ok)c.querySelectorAll('.lb-g:not([data-g=std])').forEach(d=>m+=+d.dataset.v)}});
if(!on)document.querySelectorAll('.lb-g').forEach((d,i)=>d.open=n0[i]);n.textContent=on?(document.documentElement.dataset.lang==='en'?k+' course group(s), '+m+' reference(s)':'مجموعات المقررات المطابقة: '+k+' · المراجع: '+m):''}};
for(const [id,f] of [['lb-fy','y'],['lb-fg','g']])document.getElementById(id).addEventListener('click',e=>{{const b=e.target.closest('button');if(!b)return;F[f]=b.dataset.v;b.parentNode.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));run()}});
q.addEventListener('input',run);if(location.hash.startsWith('#c-')){{const e=document.getElementById(location.hash.slice(1));if(e)e.scrollIntoView()}}}})();</script>"""


def library_page(teach):
    # book names by id, for «مكتبتي» on the profile (assets/mylib.js)
    _b = json.loads(re.search(r"const books=(\[.*?\]);", (ROOT / "assets" / "library-reader.js").read_text(encoding="utf-8"), re.S).group(1))
    (ROOT / "assets" / "library-titles.json").write_text(json.dumps({x["id"]: x["title"] for x in _b}, ensure_ascii=False), encoding="utf-8")
    SECT = [1.5, 2.5, 4, 6, 10, 16, 25, 35, 50, 70, 95]; IZ = [19.5, 27, 36, 46, 63, 85, 112, 138, 168, 213, 258]
    BRK = [16, 25, 32, 40, 63, 80, 100, 125, 160, 200, 250]
    USE = ["إنارة", "مآخذ", "مكيف · سخان", "مطبخ كهربائي", "تغذية لوحة فرعية", "تغذية بيت", "", "", "", "", ""]
    cab = "".join(f"<tr><td>{s_}</td><td>{iz}</td><td>{min([b for b in [6,10,16,20,25,32,40,50,63,80,100,125,160,200,250] if b <= iz][-1:] or ['—'])}</td><td>{u}</td></tr>" for s_, iz, b, u in zip(SECT, IZ, BRK, USE))
    COL = [("أسود", "#111", 0, "1"), ("بني", "#7a4a24", 1, "10"), ("أحمر", "#d22", 2, "100"), ("برتقالي", "#f07d12", 3, "1k"), ("أصفر", "#f2d11b", 4, "10k"), ("أخضر", "#1e9a3c", 5, "100k"), ("أزرق", "#1f5fd1", 6, "1M"), ("بنفسجي", "#7b3fb5", 7, "10M"), ("رمادي", "#8a8a8a", 8, ""), ("أبيض", "#f5f5f5", 9, ""), ("ذهبي", "#c9a227", "", "0.1 · ±5%"), ("فضي", "#c0c0c0", "", "0.01 · ±10%")]
    rc = "".join(f'<tr><td><i style="display:inline-block;width:18px;height:18px;border-radius:50%;background:{c};border:1px solid #0004;vertical-align:middle"></i> {n}</td><td>{d_}</td><td>{m}</td></tr>' for n, c, d_, m in COL)
    E12 = "1.0 1.2 1.5 1.8 2.2 2.7 3.3 3.9 4.7 5.6 6.8 8.2"; E24 = "1.0 1.1 1.2 1.3 1.5 1.6 1.8 2.0 2.2 2.4 2.7 3.0 3.3 3.6 3.9 4.3 4.7 5.1 5.6 6.2 6.8 7.5 8.2 9.1"
    awg = "".join(f"<tr><td>{n if n > 0 else str(1 - n) + '/0'}</td><td>{0.127 * 92 ** ((36 - n) / 39):.3f}</td><td>{(0.127 * 92 ** ((36 - n) / 39)) ** 2 * 3.14159 / 4:.3f}</td></tr>" for n in [-3, -2, -1, 0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30])
    man = "".join(f'<tr><td><a href="/labs/{t["id"]}.html">{bi(t["ar"], t["en"])}</a></td><td>{(f"<a class=tbtn href={esc(t[chr(112)+chr(100)+chr(102)])} download>📄 PDF</a>") if t["pdf"] else bi("تُضاف قريباً", "Coming soon")}</td></tr>' for t in teach)
    refs = course_refs()
    body = f"""<h1>{bi('مكتبة الملفات والجداول', 'Files and reference tables')}</h1>
<p class="sub">{bi('الملازم، وجداول مرجعية جاهزة للطباعة، وقالب تقرير المختبر، ورموز التطبيق. اضغط «اطبع» لتحصل على نسخة ورقية أو PDF.', 'Manuals, printable reference tables, the lab report template and the app QR codes. Press “Print” for paper or PDF.')}</p>
<div class="ta"><button class="tbtn" type="button" onclick="print()">🖨️ {bi('اطبع الجداول', 'Print the tables')}</button><a class="tbtn tpl" href="/assets/lab-report-template.docx" download="تقرير-مختبر.docx">📝 {bi('قالب تقرير المختبر (Word)', 'Lab report template (Word)')}</a></div>
<h2>{bi('الملازم', 'Lab manuals')}</h2><div style="overflow-x:auto"><table class="tbl">{man}</table></div>
{refs}
<h2>{bi('الكابلات والقواطع (نحاس PVC، داخل أنبوب، 30°C)', 'Cables and breakers (copper PVC, in conduit, 30 °C)')}</h2>
<div style="overflow-x:auto"><table class="tbl" style="direction:ltr;text-align:center"><tr><th>mm²</th><th>I_z (A)</th><th>{bi('أكبر قاطع', 'Max breaker')} (A)</th><th>{bi('استخدام شائع', 'Typical use')}</th></tr>{cab}</table></div>
<p class="note">{bi('قيم تقريبية من IEC 60364-5-52 لموصلين محمّلين. في حرارة الصيف العالية أو مع تجميع الكابلات تقل السعة.', 'Approximate IEC 60364-5-52 values for two loaded conductors; capacity drops in high heat or when cables are grouped.')}</p>
<h2>{bi('الترميز اللوني للمقاومات', 'Resistor colour code')}</h2><table class="tbl" style="max-width:520px;min-width:0"><tr><th>{bi('اللون', 'Colour')}</th><th>{bi('الرقم', 'Digit')}</th><th>{bi('المضاعف · السماحية', 'Multiplier · tolerance')}</th></tr>{rc}</table>
<h2>{bi('القيم القياسية للمقاومات والمتسعات', 'Standard component values')}</h2>
<p style="direction:ltr;text-align:start"><b>E12:</b> {E12}<br><b>E24:</b> {E24}</p><p class="note">{bi('كل قيمة تتكرر بمضاعفات العشرة: 4.7Ω و47Ω و470Ω و4.7kΩ…', 'Each value repeats by powers of ten: 4.7 Ω, 47 Ω, 470 Ω, 4.7 kΩ…')}</p>
<h2>AWG ↔ mm²</h2><div style="overflow-x:auto"><table class="tbl" style="direction:ltr;text-align:center;max-width:520px"><tr><th>AWG</th><th>{bi('القطر', 'Diameter')} (mm)</th><th>mm²</th></tr>{awg}</table></div>
<h2>{bi('ألوان الأسلاك (IEC)', 'Wire colours (IEC)')}</h2>
<table class="tbl" style="max-width:520px;min-width:0"><tr><td>{bi('الطور L (أحادي)', 'Phase L (single)')}</td><td>{bi('بني', 'Brown')}</td></tr><tr><td>{bi('الأطوار L1 · L2 · L3', 'Phases L1 · L2 · L3')}</td><td>{bi('بني · أسود · رمادي', 'Brown · black · grey')}</td></tr><tr><td>{bi('المحايد N', 'Neutral N')}</td><td>{bi('أزرق', 'Blue')}</td></tr><tr><td>{bi('الأرضي PE', 'Earth PE')}</td><td>{bi('أخضر/أصفر', 'Green/yellow')}</td></tr></table>
<h2>{bi('رموز تحميل التطبيق', 'App QR codes')}</h2>
<div class="ta"><a class="tbtn ghost" href="/icons/qr-android.png" download>🤖 Android QR (PNG)</a><a class="tbtn ghost" href="/icons/qr-ios.png" download> iPhone QR (PNG)</a></div>"""
    (ROOT / "library.html").write_text(page("library.html", "مكتبة الملفات والجداول | Files and tables – بوابة الهندسة الكهربائية",
        "Printable reference tables for electrical students: cables and breakers, resistor colour code, E12/E24 values, AWG, wire colours, plus the lab report template.", body, None,
        [("الرئيسية", "Home", "/"), ("المكتبة", "Library", None)]), encoding="utf-8")


def curriculum_page(teach):
    T = {t["id"]: t for t in teach}
    REFA = {c: "c-" + cs[0].replace(" ", "") for cs, *_ in json.loads((ROOT / "scripts" / "library_refs.json").read_text(encoding="utf-8"))["courses"] for c in cs}
    YR = {1: ("المرحلة الأولى", "First year"), 2: ("المرحلة الثانية", "Second year"), 3: ("المرحلة الثالثة", "Third year"), 4: ("المرحلة الرابعة", "Fourth year")}
    body = f"""<h1>{bi('منهج قسم الهندسة الكهربائية 2025–2026', 'Electrical Engineering curriculum 2025–2026')}</h1>
<p class="sub">{bi('مقررات بكالوريوس الهندسة الكهربائية في جامعة واسط حسب السنة والفصل، برموزها الرسمية وساعاتها الأسبوعية (نظري، مناقشة، مختبر) ووحداتها. المقررات التي لها مختبر في البوابة مرتبطة بصفحتها.', 'B.Sc. Electrical Engineering courses at the University of Wasit by year and semester, with official codes, weekly hours (theory, tutorial, lab) and credits. Courses with a lab on this hub link to it.')}</p>
<div class="ta">""" + "".join(f'<a class="tbtn ghost" style="min-height:34px" href="#y{y["y"]}">{bi(*YR[y["y"]])}</a>' for y in CURR["years"]) + f"""<a class="tbtn ghost" style="min-height:34px" href="#labs">{bi('تجارب المختبرات الرسمية', 'Official lab experiments')}</a><button class="tbtn" type="button" onclick="print()">🖨️ {bi('اطبع', 'Print')}</button></div>"""
    for y in CURR["years"]:
        body += f'<h2 id="y{y["y"]}">{bi(*YR[y["y"]])}</h2>'
        for sm in y["sems"]:
            tot = [sum(c[i] for c in sm["c"]) for i in (3, 4, 5, 6)]
            rows = "".join(
                f'<tr id="c-{c[0].replace(" ", "")}"><td dir="ltr" style="white-space:nowrap">{esc(c[0])}</td><td><span lang="ar">{esc(c[2])}</span><span lang="en">{esc(c[1])}</span><br><small class="note" dir="ltr">{esc(c[1])}</small>{(' <a href="/library.html#' + REFA[c[0]] + '" style="font-size:.85em">📚 ' + bi('المراجع', 'References') + '</a>') if c[0] in REFA else ''}</td><td>{c[3]}</td><td>{c[4]}</td><td>{c[5]}</td><td><b>{c[6]}</b></td><td>'
                + " ".join(f'<a class="chip" style="text-decoration:none" href="/labs/{l}.html">{bi("📘 " + T[l]["ar"].split(" –")[0][:24], "📘 Lab")}</a>' for l in c[7] if l in T) + "</td></tr>"
                for c in sm["c"])
            body += f"""<h3 style="margin:16px 0 8px">{bi(f"الفصل {sm['s']}", f"Semester {sm['s']}")}</h3><div style="overflow-x:auto"><table class="tbl">
<tr><th>{bi('الرمز', 'Code')}</th><th>{bi('المقرر', 'Course')}</th><th>{bi('نظري', 'Theo.')}</th><th>{bi('مناقشة', 'Tut.')}</th><th>{bi('مختبر', 'Lab')}</th><th>ECTS</th><th>{bi('في البوابة', 'On the hub')}</th></tr>{rows}
<tr style="font-weight:700"><td></td><td>{bi('المجموع', 'Total')}</td><td>{tot[0]}</td><td>{tot[1]}</td><td>{tot[2]}</td><td>{tot[3]}</td><td></td></tr></table></div>"""
        if y["y"] == 4:
            body += f'<p class="mebox">{bi("التدريب الصيفي: شهر واحد إلزامي في شركة خاصة أو دائرة حكومية، تشرف عليه لجنة التدريب الصيفي في القسم، وهو من متطلبات التخرج.", "Summer training: one compulsory month in a private company or government body, supervised by the department’s summer training committee; required for graduation.")}</p>'
    names = {c[0]: (c[1], c[2]) for y in CURR["years"] for sm in y["sems"] for c in sm["c"]}
    body += f'<h2 id="labs">{bi("تجارب المختبرات في المنهج الرسمي", "Lab experiments in the official curriculum")}</h2><div class="sims">'
    for code, exps in CURR["labs"].items():
        body += f'<div class="card"><b dir="ltr">{esc(code)}</b> · {bi(esc(names[code][1]), esc(names[code][0]))}<ol dir="ltr" style="text-align:start;margin:8px 0 0;padding-inline-start:22px;font-size:14.5px">' + "".join(f"<li>{esc(e)}</li>" for e in exps) + "</ol></div>"
    body += f'</div><p class="note" style="margin-top:20px">{bi("المصدر: ", "Source: ")}{esc(CURR["source"])}</p>'
    ld = {"@context": "https://schema.org", "@type": "EducationalOccupationalProgram", "name": "B.Sc. Electrical Engineering", "alternateName": "بكالوريوس الهندسة الكهربائية",
          "provider": {"@type": "CollegeOrUniversity", "name": "University of Wasit"}, "educationalCredentialAwarded": "B.Sc. Electrical Engineering",
          "numberOfCredits": 195, "url": f"{SITE}/curriculum.html", "timeToComplete": "P4Y"}
    (ROOT / "curriculum.html").write_text(page("curriculum.html", "منهج قسم الهندسة الكهربائية 2025–2026 | Electrical Engineering curriculum – جامعة واسط",
        "Electrical Engineering B.Sc. curriculum 2025–2026 at the University of Wasit: courses by year and semester, codes, hours, ECTS and official lab experiments.", body, ld,
        [("الرئيسية", "Home", "/"), ("منهج القسم", "Curriculum", None)]), encoding="utf-8")


# ---------------- advanced engineering labs (shared engine assets/xlab-core.js) ----------------
# (slug, js file or None when not built yet, icon, Arabic title, English title, Arabic summary, English summary, status)
XLABS = [
    ("plc", None, "🏭", "الأتمتة الصناعية: PLC وSCADA ومصنع افتراضي", "Industrial automation: PLC, SCADA and a virtual plant", "برمجة Ladder تتحكم بمصنع افتراضي مع شاشات تشغيل وإنذارات.", "Ladder programs driving a virtual plant with HMI screens and alarms.", "later"),
    ("motor", "xl-motor", "⚙️", "مختبر لوحات تشغيل المحركات", "Motor control panels lab", "كونتاكترات ومرحّل حمل زائد ومؤقتات وأزرار ومحركان: إمساك ذاتي، DOL، عكس الاتجاه، مفاتيح النهاية، تتابع، ستار-دلتا، ومضخة آلية.", "Contactors, overload relay, timers, buttons and two motors: self-holding, DOL, reversing, limit switches, sequencing, star-delta and an automatic pump.", "ready"),
    ("solar", "xl-solar", "☀️", "مختبر منظومات الطاقة الشمسية والخزن", "Solar PV and storage lab", "أربعة ألواح 550 W تُربط توالياً وتوازياً، ومجس منحنى I-V، وانفرتر هجين 5 kW، وبطارية ليثيوم، والوطنية بجدول قطعها، وأحمال بيت، وشمس حقيقية فوق الكوت.", "Four 550 W modules wired in series and parallel, an I-V tracer, a 5 kW hybrid inverter, a lithium battery, the grid with its supply hours, house loads and the real sun over Kut.", "ready"),
    ("gen", "xl-gen", "🔌", "مختبر المولدات والتحويل والتزامن", "Generators, changeover and synchronising lab", "الوطنية ومولدا ديزل 100 kVA بحاكم ومنظم جهد، وقضيب بأربعة قواطع، ووحدة ATS بمؤقتاتها، ولوحة تزامن بمنظار ومصابيح ومرحّل فحص التزامن، وحمل اختبار.", "The grid and two 100 kVA diesel sets with governor and AVR, a busbar with four breakers, an ATS with its timers, a synchronising panel with synchroscope, lamps and check-sync relay, and a load bank.", "ready"),
    ("scope", "xl-scope", "📈", "مختبر راسم الإشارة ومولد الإشارات", "Oscilloscope and signal generator lab", "راسم إشارة رقمي بقناتين (V/div، Time/div، القدح، الاقتران، المجسات ×10، XY، المؤشرات، القياسات الآلية)، ومولدا إشارات، ولوحة دوائر: مقسّم، RC منخفض وعالٍ، RLC، ومقوّم.", "A two-channel digital scope (V/div, time/div, trigger, coupling, ×10 probes, XY, cursors, automatic measurements), two signal generators and a circuit board: divider, RC low- and high-pass, RLC and a rectifier.", "ready"),
    ("power", "xl-power", "🗼", "مختبر منظومات القدرة والحماية", "Power systems and protection lab", "شبكة توزيع 11 kV بمحولة ذات مغيّر خطوة ومغذّيات وحلقة ومكثفات، وانسياب أحمال، وأعطال ثلاثية وغير متماثلة، ومرحّلات IDMT ولحظية ومسافة، ومنصة خط نقل 400 kV.", "An 11 kV network with an OLTC transformer, feeders, a ring and capacitors; load flow; symmetrical and unsymmetrical faults; IDMT, instantaneous and distance relays; and a 400 kV line test set.", "ready"),
    ("drive", "xl-drive", "🎛️", "مختبر القيادة الإلكترونية وإلكترونيات القدرة", "Drives and power electronics lab", "مقوّمات دايود وثايرستور أحادية وثلاثية، ومقطّع DC يغذي محرك DC، وعاكسات SPWM، ومغيّر سرعة V/f لمحرك حثي مع مقاومة كبح، وشاشة موجات وقياسات.", "Single- and three-phase diode and thyristor rectifiers, a DC chopper driving a DC motor, SPWM inverters and a V/f drive for an induction motor with a braking resistor, waveform screen and meters.", "ready"),
    ("xfmr", "xl-xfmr", "🔁", "مختبر فحص المحولات والمكائن", "Transformer and machine testing lab", "منضدة محولة 2 kVA تُوصل بالأسلاك (مقاومة الملفات، القطبية، النسبة، اللاحمل، القصر، الكفاءة، التنظيم)، ومحرك حثي بطريقة الواطميترين، ومولد تزامني، ومولد DC توازي.", "A 2 kVA transformer bench wired with cords (winding resistance, polarity, ratio, open- and short-circuit, efficiency, regulation), an induction motor by the two-wattmeter method, an alternator and a DC shunt generator.", "ready"),
    ("earth", "xl-earth", "⏚", "مختبر التأريض وفحص المنظومات", "Earthing and installation testing lab", "مقاومة قطب التأريض بهبوط الجهد ووينر، الاستمرارية، العزل وPI، القطبية، Zs وPFC، RCD، وجهدا اللمس والخطوة في TN وTT.", "Electrode resistance by fall of potential and Wenner, continuity, insulation and PI, polarity, Zs and PFC, RCD tests, and touch and step voltage in TN and TT.", "ready"),
    ("modbus", "xl-modbus", "🔗", "مختبر الشبكات الصناعية Modbus وRS-485", "Industrial networks lab: Modbus and RS-485", "عداد طاقة وحساس ومغير سرعة ووحدة دخل/خرج على ناقل RS-485: إطارات Modbus RTU حقيقية مع CRC، الدوال 01–16، الاستثناءات، البث، الأعداد العشرية، مقاومات النهاية والانحياز، وزمن الاستطلاع.", "An energy meter, sensor, VFD and I/O module on an RS-485 bus: real Modbus RTU frames with CRC, function codes 01–16, exceptions, broadcast, floats, termination and bias, and polling time.", "ready"),
    ("antenna", "xl-antenna", "📡", "مختبر الهوائيات", "Antennas lab", "ميدان قياس بقرص دوّار وجهاز VNA: ثنائي وأحادي القطب، ياغي، المصفوفات وتوجيه الحزمة، البوق، الرقعة، الحلقة، نمط الإشعاع، S11 وVSWR والمطابقة، الكسب، فريس، الاستقطاب، والمجال البعيد.", "An antenna range with a turntable and a VNA: dipole, monopole, Yagi, arrays and beam steering, horn, patch, loop, radiation patterns, S11, VSWR and matching, gain, Friis, polarisation and the far field.", "ready"),
    ("emag", "xl-emag", "🧲", "مختبر الكهرومغناطيسية والفيض المغناطيسي", "Electromagnetics and magnetic flux lab", "مجال السلك والملف والملف اللولبي وهلمهولتز، القوة بين التيارات، الغلفانومتر المماسي، فاراداي ولنز، الحث المتبادل والذاتي، الدائرة المغناطيسية والفجوة، حلقة B-H وفقد التخلف، والمغناطيس الكهربائي.", "Fields of a wire, loop, solenoid and Helmholtz pair, forces between currents, the tangent galvanometer, Faraday and Lenz, mutual and self inductance, magnetic circuits and gaps, the B-H loop and hysteresis loss, and the electromagnet.", "ready"),
]


def xlab_hub():
    st = {"ready": ("✅", "جاهز", "Ready"), "build": ("🛠️", "قيد البناء", "In progress"), "later": ("⏸️", "مؤجل", "Deferred")}
    cards = ""
    for i, (slug, js, ic, ar, en, da, de, s) in enumerate(XLABS):
        e, sa, se = st[s]
        inner = f"<b>{i + 1}. {ic} {bi(ar, en)}</b><br><small>{bi(da, de)}</small><br><small>{e} {bi(sa, se)}</small>"
        cards += (f'<a class="card" style="display:block;text-decoration:none" href="/vlab/{slug}/">{inner}</a>' if s == "ready" and js else f'<div class="card" style="opacity:.75">{inner}</div>')
    return (f"<h2>{bi('المختبرات الهندسية المتقدمة', 'Advanced engineering labs')}</h2>"
            f"<p class=\"sub\">{bi('مختبرات متكاملة لأجهزة يصعب توفيرها في القسم: لكل مختبر محاكاة وخمس عشرة تجربة، ثم ملزمة وفيديو شرح لكل تجربة.', 'Complete labs for equipment the department cannot easily provide: each has a simulator and fifteen experiments, followed by a manual and a video for every experiment.')}</p>"
            f'<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:10px;margin:0 0 18px">{cards}</div>')


def xlab_pages():
    for slug, js, ic, ar, en, da, de, s in XLABS:
        if not js:
            continue
        body = f"""<h1>{ic} {bi(ar, en)}</h1>
<p class="sub">{bi(da, de)}</p>
<p><a class="tbtn ghost" href="/vlab/">🔧 {bi('كل المحاكيات', 'All simulators')}</a></p>
""" + (ROOT / "scripts" / "xlab.html").read_text(encoding="utf-8").replace('/assets/xlab-core.js"', f'/assets/xlab-core.js?v={ver("assets/xlab-core.js")}"').replace('/assets/xlab-report.js"', f'/assets/xlab-report.js?v={ver("assets/xlab-report.js")}"').replace('/assets/schem.js"', f'/assets/schem.js?v={ver("assets/schem.js")}"').replace('/assets/__LAB__.js"', f'/assets/{js}.js?v={ver(f"assets/{js}.js")}"')
        (ROOT / "vlab" / slug).mkdir(parents=True, exist_ok=True)
        (ROOT / "vlab" / slug / "index.html").write_text(page(f"vlab/{slug}/", f"{ar} | {en} – بوابة الهندسة الكهربائية", de, body, None,
            [("الرئيسية", "Home", "/"), ("المختبر الافتراضي", "Virtual lab", "/vlab/"), (ar, en, None)]), encoding="utf-8")


def vlab_page():
    body = f"""<h1>{bi('المختبر الافتراضي', 'Virtual lab')}</h1>
<p class="sub">{bi('ابنِ الدائرة بقطع وأجهزة كما في المختبر، وصِلها بالأسلاك، ثم شغّلها: الجهود والتيارات تُحسب فعلاً، والـ LED يحترق إذا زاد تياره، والمصدر يحذّرك من القصر. نسخة تجريبية تبدأ بقطع مختبر الأسس.', 'Build circuits with lab parts and meters, wire them up and run them: voltages and currents are really calculated, an LED burns on overcurrent and the supply warns of a short. A first version, starting with the fundamentals lab parts.')}</p>
<p><a class="tbtn ghost" href="/vlab/machines/">⚙️ {bi('مختبر المكائن الافتراضي (تجريبي)', 'Virtual machines lab (experimental)')}</a> <a class="tbtn ghost" href="/vlab/comm/">📡 {bi('مختبر الاتصالات الافتراضي (تجريبي)', 'Virtual communications lab (experimental)')}</a> <a class="tbtn ghost" href="/vlab/del003/">🔢 {bi('محاكي لوحة DEL 003', 'DEL 003 trainer simulator')}</a> <a class="tbtn ghost" href="/vlab/net/">🖧 {bi('مختبر الشبكات الافتراضي (تجريبي)', 'Virtual networks lab (experimental)')}</a> <a class="tbtn ghost" href="/vlab/fund/">📏 {bi('مختبر القياسات الافتراضي', 'Virtual measurements lab')}</a></p>
""" + xlab_hub() + (ROOT / "scripts" / "vlab.html").read_text(encoding="utf-8").replace('/assets/vlab-engine.js"', f'/assets/vlab-engine.js?v={ver("assets/vlab-engine.js")}"').replace('/assets/vlab-logic.js"', f'/assets/vlab-logic.js?v={ver("assets/vlab-logic.js")}"').replace('/assets/vlab-engine.js"', f'/assets/vlab-engine.js?v={ver("assets/vlab-engine.js")}"')
    ld = {"@context": "https://schema.org", "@type": "WebApplication", "name": "Virtual electrical lab", "alternateName": "المختبر الافتراضي",
          "applicationCategory": "EducationalApplication", "operatingSystem": "Any", "isAccessibleForFree": True, "url": f"{SITE}/vlab/",
          "author": {"@type": "Person", "name": "Mohammed Hamzah Khudhur"}, "offers": {"@type": "Offer", "price": "0", "priceCurrency": "USD"}}
    (ROOT / "vlab").mkdir(exist_ok=True)
    (ROOT / "vlab" / "index.html").write_text(page("vlab/", "المختبر الافتراضي | Virtual lab – بوابة الهندسة الكهربائية",
        "Build and run electric circuits in the browser with realistic parts, meters, examples and missions.", body, ld,
        [("الرئيسية", "Home", "/"), ("المختبر الافتراضي", "Virtual lab", None)]), encoding="utf-8")


def machines_page():
    body = f"""<h1>{bi('مختبر المكائن الافتراضي', 'Virtual machines lab')}</h1>
<p class="sub">{bi('أجهزة مختبر المكائن في جامعة واسط كما هي: مقابس مرقّمة كالدليل، وأسلاك توصيل، وعدادات تناظرية، وقاطع MCB، ومحاكاة حقيقية للمحرك والمحولات. صِل حسب خطوات الدليل، شغّل، وسجّل القراءات.', 'The University of Wasit machines-lab trainers as they are: numbered jacks as in the manual, patch cords, analogue meters, an MCB and a real simulation of the motor and transformers. Wire by the manual, switch on and record your readings.')}</p>
<p><a class="tbtn ghost" href="/vlab/">🔧 {bi('المختبر الافتراضي للدوائر', 'Circuit virtual lab')}</a></p>
<div class="note" style="border:2px solid #d97706;background:#fff7e6;color:#5a3a00;border-radius:12px;padding:10px 14px;margin:10px 0">⚠️ <b>{bi('نسخة تجريبية قيد المراجعة', 'Experimental version under review')}</b> · {bi('قيم هذه المحاكاة تقريبية ولم يراجعها مختصو مختبر المكائن بعد، وقد تختلف عن قراءات الأجهزة الحقيقية. لا تعتمد عليها في التقارير أو الدرجات حتى تكتمل المراجعة.', 'The values in this simulation are approximate and have not yet been checked by machines-lab specialists. They may differ from the real trainers. Do not use them for reports or grading until the review is complete.')}</div>
""" + (ROOT / "scripts" / "mlab.html").read_text(encoding="utf-8").replace('/assets/xlab-report.js"', f'/assets/xlab-report.js?v={ver("assets/xlab-report.js")}"').replace('/assets/schem.js"', f'/assets/schem.js?v={ver("assets/schem.js")}"').replace('/assets/mlab.js"', f'/assets/mlab.js?v={ver("assets/mlab.js")}"')
    (ROOT / "vlab" / "machines").mkdir(parents=True, exist_ok=True)
    (ROOT / "vlab" / "machines" / "index.html").write_text(page("vlab/machines/", "مختبر المكائن الافتراضي | Virtual machines lab – بوابة الهندسة الكهربائية",
        "Panel simulators of the NV7006 induction motor and NV7012 parallel transformer trainers with patch cords, meters and manual experiments.", body, None,
        [("الرئيسية", "Home", "/"), ("المختبر الافتراضي", "Virtual lab", "/vlab/"), ("مختبر المكائن", "Machines lab", None)]), encoding="utf-8")


def comm_page():
    body = f"""<h1>{bi('مختبر الاتصالات الافتراضي', 'Virtual communications lab')}</h1>
<p class="sub">{bi('أجهزة Scientech في مختبر الاتصالات بجامعة واسط مع راسم إشارة UNI-T UTD2052CEX: ضع مجسّي CH1 وCH2 على نقاط الفحص، وصِل الأسلاك بين المقابس، واضبط المقابض والمفاتيح، وشاهد الإشارات كما تظهر على الجهاز. خطوات كل تجربة مأخوذة من الملزمة.', 'The Scientech trainers of the University of Wasit communications lab with a UNI-T UTD2052CEX oscilloscope: put the CH1 and CH2 probes on test points, run patch cords between sockets, set the knobs and switches, and see the signals as they appear on the bench. The steps of each experiment follow the lab manual.')}</p>
<p><a class="tbtn ghost" href="/labs/comm.html">📘 {bi('صفحة مختبر الاتصالات', 'Communications lab page')}</a> <a class="tbtn ghost" href="/vlab/">🔧 {bi('المختبر الافتراضي للدوائر', 'Circuit virtual lab')}</a></p>
<div class="note" style="border:2px solid #d97706;background:#fff7e6;color:#5a3a00;border-radius:12px;padding:10px 14px;margin:10px 0">⚠️ <b>{bi('نسخة تجريبية قيد المراجعة', 'Experimental version under review')}</b> · {bi('الإشارات تُحسب من نماذج رياضية للدوائر؛ الأشكال صحيحة لكن بعض القيم (المستويات، الترددات الداخلية لبعض الأجهزة) تقريبية وقد تختلف عن الجهاز الحقيقي. لا تعتمد عليها في التقارير أو الدرجات حتى تكتمل المراجعة.', 'Signals are computed from mathematical models of the circuits; the shapes are right, but some values (levels, internal frequencies of some trainers) are approximate and may differ from the real trainer. Do not use them for reports or grading until the review is complete.')}</div>
""" + (ROOT / "scripts" / "clab.html").read_text(encoding="utf-8").replace('/assets/xlab-report.js"', f'/assets/xlab-report.js?v={ver("assets/xlab-report.js")}"').replace('/assets/schem.js"', f'/assets/schem.js?v={ver("assets/schem.js")}"').replace('/assets/clab.js"', f'/assets/clab.js?v={ver("assets/clab.js")}"')
    (ROOT / "vlab" / "comm").mkdir(parents=True, exist_ok=True)
    (ROOT / "vlab" / "comm" / "index.html").write_text(page("vlab/comm/", "مختبر الاتصالات الافتراضي | Virtual communications lab – بوابة الهندسة الكهربائية",
        "Simulators of the Scientech ST2201/2202, ST2203, ST2110, ST2803, ST2808, ST2137 and ST2804 communication trainers with a virtual UTD2052CEX oscilloscope and the nine lab experiments.", body, None,
        [("الرئيسية", "Home", "/"), ("المختبر الافتراضي", "Virtual lab", "/vlab/"), ("مختبر الاتصالات", "Communications lab", None)]), encoding="utf-8")


def net_page():
    body = f"""<h1>{bi('مختبر الشبكات الافتراضي', 'Virtual networks lab')}</h1>
<p class="sub">{bi('محاكي شبكات على طريقة Packet Tracer يعمل في المتصفح: موجّهات Cisco 2911 ومبدّلات Catalyst 2960 وحواسيب وخوادم، واجهة أوامر IOS حقيقية الشكل (اختصارات، ? للمساعدة، Tab، show)، وسطح مكتب للحاسوب فيه إعداد IP وموجّه الأوامر والمتصفح. يدعم VLAN وtrunk وSTP وEtherChannel وأمن المنافذ وSSH والتوجيه الساكن وRIP وOSPF وDHCP وDNS وNAT/PAT وقوائم ACL وIPv6، مع وضع المحاكاة لمشاهدة الحزم. التجارب الثماني عشرة والمشروع النهائي مأخوذة من ملزمة مختبر شبكات الحاسوب.', 'A Packet Tracer-style network simulator in the browser: Cisco 2911 routers, Catalyst 2960 switches, PCs and servers, an IOS-like command line (abbreviations, ? help, Tab, show commands), and a PC desktop with IP configuration, command prompt and web browser. It covers VLANs, trunks, STP, EtherChannel, port security, SSH, static routing, RIP, OSPF, DHCP, DNS, NAT/PAT, ACLs and IPv6, with a simulation mode to watch packets. The eighteen experiments and the final project follow the Computer Networks lab manual.')}</p>
<p><a class="tbtn ghost" href="/labs/net.html">📘 {bi('صفحة مختبر الشبكات', 'Networks lab page')}</a> <a class="tbtn ghost" href="/vlab/">🔧 {bi('كل المحاكيات', 'All simulators')}</a></p>
<div class="note" style="border:2px solid #d97706;background:#fff7e6;color:#5a3a00;border-radius:12px;padding:10px 14px;margin:10px 0">⚠️ <b>{bi('نسخة تجريبية', 'Experimental version')}</b> · {bi('المحاكي يغطي أوامر التجارب ومخرجاتها الأساسية بصيغة IOS، لكنه ليس نسخة كاملة من Cisco IOS؛ بعض الأوامر النادرة غير مدعومة والتوقيتات مبسّطة.', 'The simulator covers the commands of the experiments and their main IOS-style output, but it is not a full Cisco IOS; some rare commands are missing and timings are simplified.')}</div>
""" + (ROOT / "scripts" / "nlab.html").read_text(encoding="utf-8").replace('/assets/xlab-report.js"', f'/assets/xlab-report.js?v={ver("assets/xlab-report.js")}"').replace('/assets/schem.js"', f'/assets/schem.js?v={ver("assets/schem.js")}"').replace('/assets/nlab.js"', f'/assets/nlab.js?v={ver("assets/nlab.js")}"')
    (ROOT / "vlab" / "net").mkdir(parents=True, exist_ok=True)
    (ROOT / "vlab" / "net" / "index.html").write_text(page("vlab/net/", "مختبر الشبكات الافتراضي | Virtual networks lab – بوابة الهندسة الكهربائية",
        "Packet Tracer-style simulator with Cisco IOS command line, VLANs, STP, EtherChannel, routing, DHCP, NAT, ACLs, IPv6 and the 18 networks lab experiments.", body, None,
        [("الرئيسية", "Home", "/"), ("المختبر الافتراضي", "Virtual lab", "/vlab/"), ("مختبر الشبكات", "Networks lab", None)]), encoding="utf-8")


def fund_page():
    body = f"""<h1>{bi('مختبر القياسات الافتراضي', 'Virtual measurements lab')}</h1>
<p class="sub">{bi('منضدة مختبر القياسات (الأسس الكهربائية) في جامعة واسط بأجهزتها نفسها مجمّعة في منصة واحدة: مجهزا القدرة UNI-T UTP3313TFL-II، والملتيميتران المنضديان UT801، ولوحة القطع بكل مقابسها. صِل الأسلاك، اضبط الجهد وحد التيار وتدريج الملتيميتر، وسجّل القراءات ليقارنها المحاكي بالقيمة النظرية. التجارب الخمس عشرة كما في ملزمة المختبر.', 'The Wasit measurements (electrical fundamentals) bench with its own instruments on one console: two UNI-T UTP3313TFL-II supplies, two UT801 bench meters and the component board with every jack live. Run the cords, set voltage, current limit and meter range, and record readings that the simulator checks against theory. The fifteen experiments follow the lab manual.')}</p>
<p><a class="tbtn ghost" href="/labs/fund.html">📘 {bi('صفحة مختبر الأسس', 'Fundamentals lab page')}</a> <a class="tbtn ghost" href="/vlab/">🔧 {bi('كل المحاكيات', 'All simulators')}</a></p>
""" + (ROOT / "scripts" / "flab.html").read_text(encoding="utf-8").replace('/assets/xlab-report.js"', f'/assets/xlab-report.js?v={ver("assets/xlab-report.js")}"').replace('/assets/schem.js"', f'/assets/schem.js?v={ver("assets/schem.js")}"').replace('/assets/flab.js"', f'/assets/flab.js?v={ver("assets/flab.js")}"').replace('/assets/prelab.js"', f'/assets/prelab.js?v={ver("assets/prelab.js")}"').replace('/assets/vlab-engine.js"', f'/assets/vlab-engine.js?v={ver("assets/vlab-engine.js")}"')
    (ROOT / "vlab" / "fund").mkdir(parents=True, exist_ok=True)
    (ROOT / "vlab" / "fund" / "index.html").write_text(page("vlab/fund/", "مختبر القياسات الافتراضي | Virtual measurements lab – بوابة الهندسة الكهربائية",
        "Simulator of the Wasit measurements / electrical fundamentals bench: two UTP3313TFL-II supplies, two UT801 meters and the component board, with the fifteen lab experiments.", body, None,
        [("الرئيسية", "Home", "/"), ("المختبر الافتراضي", "Virtual lab", "/vlab/"), ("القياسات", "Measurements", None)]), encoding="utf-8")


def del003_page():
    body = f"""<h1>{bi('محاكي لوحة التقنيات الرقمية DEL 003', 'DEL 003 digital trainer simulator')}</h1>
<p class="sub">{bi('لوحة DEL 003 كما في المختبر: كل شريحة في مقطعها وأطرافها على مقابس، مع المفاتيح المنطقية ومؤشرات LED والشاشتين السباعيتين ومولّد النبضات وأزرار النبضة والفاحص المنطقي. اختر التجربة، صِل حسب الخطوات أو بالتوصيل التلقائي، شغّل القدرة، وسجّل جدول الحقيقة ليقارنه المحاكي بالنظري.', 'The DEL 003 board as in the lab: every chip in its block with each pin on a jack, plus logic switches, LEDs, two 7-segment displays, the clock generator, pulse buttons and the logic tester. Pick an experiment, wire it by the steps or with auto-wire, switch the power on and record the truth table; the simulator checks it against theory.')}</p>
<p><a class="tbtn ghost" href="/labs/dig.html">📘 {bi('صفحة مختبر التقنيات الرقمية', 'Digital Techniques lab page')}</a> <a class="tbtn ghost" href="/vlab/">🔧 {bi('المختبر الافتراضي العام', 'General virtual lab')}</a></p>
""" + (ROOT / "scripts" / "dlab.html").read_text(encoding="utf-8").replace('/assets/xlab-report.js"', f'/assets/xlab-report.js?v={ver("assets/xlab-report.js")}"').replace('/assets/schem.js"', f'/assets/schem.js?v={ver("assets/schem.js")}"').replace('/assets/dlab.js"', f'/assets/dlab.js?v={ver("assets/dlab.js")}"').replace('/assets/prelab.js"', f'/assets/prelab.js?v={ver("assets/prelab.js")}"').replace('/assets/vlab-logic.js"', f'/assets/vlab-logic.js?v={ver("assets/vlab-logic.js")}"').replace('/assets/vlab-engine.js"', f'/assets/vlab-engine.js?v={ver("assets/vlab-engine.js")}"')
    (ROOT / "vlab" / "del003").mkdir(parents=True, exist_ok=True)
    (ROOT / "vlab" / "del003" / "index.html").write_text(page("vlab/del003/", "محاكي لوحة DEL 003 | DEL 003 trainer simulator – بوابة الهندسة الكهربائية",
        "Simulator of the DEL 003 digital trainer: chip blocks, switches, LEDs, 7-segment displays, clock and truth-table checking for the Digital Techniques experiments.", body, None,
        [("الرئيسية", "Home", "/"), ("المختبر الافتراضي", "Virtual lab", "/vlab/"), ("DEL 003", "DEL 003", None)]), encoding="utf-8")


def write_sw(teach):
    arts = load_articles()
    pages = ["/", "/credit/", "/team/", "/teachers/", "/timetable/", "/challenges/", "/writing/", "/exam/", "/exam/teacher.html", "/exam/me.html", "/exam/attendance.html", "/exam/devices.html", "/exam/safety.html", "/exam/booking.html", "/exam/coordinator.html", "/exam/dept.html", "/exam/role-request.html", "/exam/invigilator.html", "/vlab/", "/vlab/machines/", "/vlab/comm/", "/vlab/del003/", "/vlab/net/", "/vlab/fund/"] + [f"/vlab/{x[0]}/" for x in XLABS if x[1]] + ["/course/guide.html", "/articles/", "/library.html", "/curriculum.html"] + [f"/articles/{a['slug']}.html" for a in arts] + ["/app.html", "/quiz.html", "/search.html", "/login.html", "/account.html"] + [f"/labs/{t['id']}.html" for t in teach] + [f"/sim/{k}.html" for k in SIMS]
    assets = [f"/assets/credit.js?v={ver('assets/credit.js')}", f"/assets/sub.css?v={ver('assets/sub.css')}", f"/assets/account.js?v={ver('assets/account.js')}", f"/assets/bell.js?v={ver('assets/bell.js')}", f"/assets/link.js?v={ver('assets/link.js')}", f"/assets/db.js?v={ver('assets/db.js')}", f"/assets/helper.js?v={ver('assets/helper.js')}", f"/assets/alerts.js?v={ver('assets/alerts.js')}", f"/assets/app.js?v={ver('assets/app.js')}", "/assets/app.js", f"/assets/sitenav.js?v={ver('assets/sitenav.js')}", f"/assets/challenges.js?v={ver('assets/challenges.js')}", "/assets/challenges.json", f"/assets/writing-academic.js?v={ver('assets/writing-academic.js')}", f"/assets/writing-guide.js?v={ver('assets/writing-guide.js')}", f"/assets/vlab-engine.js?v={ver('assets/vlab-engine.js')}", f"/assets/vlab-logic.js?v={ver('assets/vlab-logic.js')}", f"/assets/mlab.js?v={ver('assets/mlab.js')}", f"/assets/clab.js?v={ver('assets/clab.js')}", f"/assets/dlab.js?v={ver('assets/dlab.js')}", f"/assets/flab.js?v={ver('assets/flab.js')}", f"/assets/nlab.js?v={ver('assets/nlab.js')}", f"/assets/xlab-core.js?v={ver('assets/xlab-core.js')}", f"/assets/xlab-report.js?v={ver('assets/xlab-report.js')}", f"/assets/schem.js?v={ver('assets/schem.js')}"] + [f"/assets/{x[1]}.js?v={ver('assets/' + x[1] + '.js')}" for x in XLABS if x[1]] + [
              f"/assets/search-index.json?v={ver('assets/search-index.json')}", "/manifest.webmanifest",
              "/icons/favicon.svg", "/icons/icon-192.png", "/icons/icon-512.png", "/icons/apple-touch-icon.png", "/icons/qr-android.svg", "/icons/qr-ios.svg", FONT_CSS] + FB_SDK
    # the library's PDF engine (the books themselves are saved one by one, by the reader's choice: assets/library-store.js)
    assets += ["/assets/pdfjs/pdf.min.mjs", "/assets/pdfjs/pdf.worker.min.mjs"] + sorted("/" + str(q.relative_to(ROOT)).replace("\\", "/") for q in (ROOT / "assets" / "pdfjs" / "standard_fonts").glob("*") if q.suffix in (".pfb", ".ttf"))
    # pictures the simulators and their cards draw, so the simulators look the same with no connection
    imgs = sorted("/" + str(q.relative_to(ROOT)).replace("\\", "/") for d in ("vlab/img", "images/sims", "exam/img") for q in (ROOT / d).rglob("*") if q.suffix.lower() in (".webp", ".png", ".jpg", ".svg"))
    imgs += [u for u in ("/icons/favicon-48.png",) if (ROOT / u.lstrip("/")).exists()]
    assets += imgs
    # exam system: scripts, QR libraries and the encrypted question packs (questions only, no answers)
    assets += ["/assets/tables.js", "/assets/combo.js", "/exam/role-request.js", "/exam/courses.js", "/assets/merit.js", "/assets/library-titles.json", "/assets/alerts.js", "/exam/exam.css", "/exam/exam-core.js", "/exam/simtasks.js", "/exam/sim.js", "/exam/exam-fb.js", "/exam/role-perms.js", "/exam/me.js", "/exam/profile-lists.js", "/exam/scholar.js", "/exam/teachers.js", "/exam/profile.js", "/exam/teacher-ui.js", "/exam/crd.css", "/exam/crd-core.js", "/exam/coordinator.js", "/exam/dept.js", "/exam/invigilator.js", "/exam/role-perms.js", "/exam/match-admin.js", "/exam/roles-admin.js", "/exam/owner-live.js", "/exam/student.js", "/exam/teacher.js", "/exam/lib/qrcode.min.js", "/exam/lib/jsQR.min.js"]
    assets += sorted("/" + str(q.relative_to(ROOT)).replace("\\", "/") for q in (ROOT / "exam" / "banks").glob("*.pack.json"))
    if (ROOT / "hub" / "index.html").exists():
        pages.append("/hub/")
        pages += ["/hub/" + q.name + "/" for q in sorted((ROOT / "hub").iterdir()) if q.is_dir() and (q / "index.html").exists()]
        if (ROOT / "sim" / "advanced.html").exists(): pages.append("/sim/advanced.html")
        assets += sorted("/hub/" + q.name for q in (ROOT / "hub").iterdir() if q.is_file() and q.name != "index.html")
        assets.append("/assets/search-index.json")
        # Cache the exact versioned JS/CSS URLs requested by the HTML, not only their plain paths.
        for hp in [ROOT / "hub" / "index.html", *sorted((ROOT / "hub").glob("*/index.html")), ROOT / "sim" / "advanced.html"]:
            if hp.exists():
                assets += re.findall(r'(?:src|href)="(/hub/[\w-]+\.(?:js|css)\?v=\w+)"', hp.read_text(encoding="utf-8"))
        assets = list(dict.fromkeys(assets))
    # every file a saved page asks for, exactly as it asks for it (with its ?v= stamp), so each page opens complete
    # with no connection: My page with its profile sections, the exam pages, work groups, ...
    for u in pages:
        hp = ROOT / (u.lstrip("/") + ("index.html" if u.endswith("/") else ""))
        if not hp.exists(): continue
        for a in re.findall(r'(?:src|href)="(/[^"#?]+\.(?:js|css|png|webp|jpg|svg|json)(?:\?v=\w+)?)"', hp.read_text(encoding="utf-8")):
            if (ROOT / a.split("?")[0].lstrip("/")).exists(): assets.append(a)
    assets = list(dict.fromkeys(assets))
    urls = pages + assets
    h = hashlib.sha1()
    for u in pages[1:]: h.update((ROOT / (u.lstrip("/") + ("index.html" if u.endswith("/") else ""))).read_bytes())
    h.update((ROOT / "index.html").read_bytes())
    for a in assets: h.update(a.encode())
    for u in imgs: h.update((ROOT / u.lstrip("/")).read_bytes())
    for u in assets:
        if u.startswith(("/exam/", "/hub/")): h.update((ROOT / u.split("?")[0].lstrip("/")).read_bytes())
    cache = "eehub-" + h.hexdigest()[:10]
    # a plain version number for people: it goes up by one each time the app's content changes (shown in «حول التطبيق»)
    vf = ROOT / "assets" / "version.json"
    try: vd = json.loads(vf.read_text(encoding="utf-8"))
    except Exception: vd = {"n": 0, "cache": ""}
    # devices update only to a higher number, so it never goes back (an unreadable file after a merge once restarted it at 1)
    for x in subprocess.run(["git", "log", "-15", "--format=%H", "--", "assets/version.json"], cwd=ROOT, capture_output=True, text=True).stdout.split():
        try: old = json.loads(subprocess.run(["git", "show", x + ":assets/version.json"], cwd=ROOT, capture_output=True, text=True).stdout)
        except Exception: continue
        if int(old.get("n", 0)) > int(vd.get("n", 0)): vd = {"n": int(old["n"]), "cache": ""}
    if vd.get("cache") != cache:
        import datetime
        vd = {"n": int(vd.get("n", 0)) + 1, "cache": cache, "date": datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=3))).strftime("%Y-%m-%d %H:%M")}
        vf.write_text(json.dumps(vd, ensure_ascii=False), encoding="utf-8")
    (ROOT / "assets" / "offline-list.json").write_text(json.dumps({"cache": cache, "urls": urls}, ensure_ascii=False), encoding="utf-8")
    sw = """// Generated by scripts/build_pages.py: do not edit by hand.
// Saves every page, simulator, quiz and the search index so the installed app works offline.
const CACHE=%s;
const VER=%s;
const PRE=%s;
// «حول التطبيق» asks the running copy which version it is
self.addEventListener('message',e=>{if(e.data==='ver'&&e.source)e.source.postMessage({ver:VER})});
self.addEventListener('notificationclick',e=>{e.notification.close();const u=(e.notification.data&&e.notification.data.url)||'/';e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(cs=>{const c=cs.find(x=>x.url.includes('/exam/'));return c?c.focus().then(w=>w&&w.navigate?w.navigate(u):0):self.clients.openWindow(u)}))});
// a slow phone connection must not hold an update back: the new version takes over after 20 s at most, the saving goes on behind it
self.addEventListener('install',e=>{const pre=caches.open(CACHE).then(c=>Promise.allSettled(PRE.map(u=>fetch(u,{mode:u.startsWith('http')?'cors':'same-origin',cache:'reload'}).then(r=>r.ok?c.put(u,r):0))));e.waitUntil(Promise.race([pre,new Promise(r=>setTimeout(r,20000))]).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('eehub-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
const put=(k,res)=>{if(res&&(res.ok||res.type==='opaque')){const cp=res.clone();caches.open(CACHE).then(c=>c.put(k,cp))}return res};
const timeout=(p,ms)=>Promise.race([p,new Promise((_,no)=>setTimeout(no,ms))]);
self.addEventListener('fetch',e=>{
  const r=e.request;if(r.method!=='GET')return;
  const u=new URL(r.url);
  if(u.pathname==='/assets/version.json')return;   // always the server's copy: it tells whether an update exists
  if(u.pathname.startsWith('/library/books/')||u.pathname.startsWith('/books/'))return;   // books: the library page keeps its own saved copies
  if(r.headers.has('range')||/\\.(mp4|webm|vtt)$/.test(u.pathname))return;   // videos stream from the network (range requests cannot be cached)
  if(r.mode==='navigate'&&u.origin===location.origin){
    const key=(u.pathname==='/index.html')?'/':u.pathname;
    // network first (4 s, always revalidated so a new version shows at once), then the saved copy, then the home page
    e.respondWith(timeout(fetch(r.url,{cache:'no-cache',credentials:'same-origin'}),4000).then(res=>put(key,res)).catch(()=>caches.match(key,{ignoreSearch:true}).then(h=>h||caches.match('/'))));
    return;
  }
  const cdn=['fonts.googleapis.com','fonts.gstatic.com','www.gstatic.com'].includes(u.hostname);
  if(u.origin===location.origin||cdn){
    // saved copy at once, refreshed in the background; with no connection and no exact copy, the same file saved under another ?v= stamp
    e.respondWith(caches.match(r).then(hit=>{const net=fetch(r).then(res=>put(r,res)).catch(()=>hit||(u.searchParams.has('v')?Response.error():caches.match(r,{ignoreSearch:true}).then(x=>x||Response.error())));return hit||net}));
  }
});
""" % (json.dumps(cache), json.dumps({"n": vd["n"], "date": vd.get("date", "")}), json.dumps(urls, ensure_ascii=False))
    (ROOT / "sw.js").write_text(sw, encoding="utf-8")
    return len(urls)


def main():
    p = ROOT / "assets" / "sitenav.js"; p.write_text(re.sub(r"/assets/viewas\.js\?v=\w+", "/assets/viewas.js?v=" + ver("assets/viewas.js"), p.read_text(encoding="utf-8")), encoding="utf-8"); p.write_text(re.sub(r"/assets/tables\.js\?v=\w+", "/assets/tables.js?v=" + ver("assets/tables.js"), p.read_text(encoding="utf-8")), encoding="utf-8")
    exam_courses()
    lab_exps(load_teach())
    stamp_alerts()
    sync_sitenav()
    teach = load_teach()
    (ROOT / "labs").mkdir(exist_ok=True)
    (ROOT / "sim").mkdir(exist_ok=True)
    for t in teach:
        (ROOT / "labs" / f"{t['id']}.html").write_text(lab_page(t, teach), encoding="utf-8")
    for k in SIMS:
        (ROOT / "sim" / f"{k}.html").write_text(sim_page(k), encoding="utf-8")
    (ROOT / "login.html").write_text(login_page(), encoding="utf-8")
    ix = ROOT / "index.html"; ix.write_text(re.sub(r"/assets/account\.js\?v=\w+", "/assets/account.js?v=" + ver("assets/account.js"), ix.read_text(encoding="utf-8")), encoding="utf-8")
    (ROOT / "assets" / "search-index.json").write_text(json.dumps(search_index(teach), ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    (ROOT / "search.html").write_text(search_page(), encoding="utf-8")
    (ROOT / "quiz.html").write_text(quiz_hub(teach), encoding="utf-8")
    (ROOT / "admin.html").write_text(admin_page(teach), encoding="utf-8")
    (ROOT / "app.html").write_text(app_page(), encoding="utf-8")
    (ROOT / "account.html").write_text(account_page(teach), encoding="utf-8")
    (ROOT / "challenges").mkdir(exist_ok=True); (ROOT / "challenges" / "index.html").write_text(challenges_page(), encoding="utf-8")
    (ROOT / "writing").mkdir(exist_ok=True); (ROOT / "writing" / "index.html").write_text(writing_page(), encoding="utf-8")
    (ROOT / "timetable").mkdir(exist_ok=True); (ROOT / "timetable" / "index.html").write_text(timetable_page(), encoding="utf-8")
    (ROOT / "credit").mkdir(exist_ok=True); (ROOT / "credit" / "index.html").write_text(credit_page(), encoding="utf-8")
    (ROOT / "teachers").mkdir(exist_ok=True); (ROOT / "teachers" / "index.html").write_text(teachers_page(), encoding="utf-8")
    (ROOT / "team").mkdir(exist_ok=True); (ROOT / "team" / "index.html").write_text(team_page(), encoding="utf-8")
    # Course list on the home page points at the lab pages.
    idx = (ROOT / "index.html").read_text(encoding="utf-8")
    items = [{"@type": "ListItem", "position": i + 1, "url": f"{SITE}/labs/{t['id']}.html"} for i, t in enumerate(teach)]
    ld = {"@context": "https://schema.org", "@type": "ItemList",
          "name": "Electrical engineering lab courses – University of Wasit", "itemListElement": items}
    idx, n = re.subn(r'<script type="application/ld\+json">\n\{"@context": "https://schema.org", "@type": "ItemList".*?</script>',
                     '<script type="application/ld+json">\n' + json.dumps(ld, ensure_ascii=False) + '\n</script>', idx, count=1, flags=re.S)
    assert n == 1, "Course list block not found in index.html"
    (ROOT / "index.html").write_text(idx, encoding="utf-8")
    urls = [("", "1.0", "weekly")] + [(f"labs/{t['id']}.html", "0.8", "monthly") for t in teach] + [(f"sim/{k}.html", "0.7", "monthly") for k in SIMS] + [("course/guide.html", "0.8", "monthly"), ("articles/", "0.8", "weekly"), ("library.html", "0.7", "monthly"), ("curriculum.html", "0.8", "yearly"), ("vlab/", "0.9", "monthly"), ("vlab/machines/", "0.8", "monthly"), ("vlab/comm/", "0.8", "monthly"), ("vlab/del003/", "0.8", "monthly"), ("vlab/net/", "0.8", "monthly"), ("vlab/fund/", "0.8", "monthly")] + [(f"vlab/{x[0]}/", "0.8", "monthly") for x in XLABS if x[1]] + [(f"articles/{a['slug']}.html", "0.7", "monthly") for a in load_articles()] + [("search.html", "0.5", "monthly"), ("quiz.html", "0.7", "monthly"), ("app.html", "0.6", "monthly")]
    if (ROOT / "hub" / "index.html").exists():
        urls += [("hub/", "0.9", "weekly")] + [("hub/" + q.name + "/", "0.8", "weekly") for q in sorted((ROOT / "hub").iterdir()) if q.is_dir() and (q / "index.html").exists()]
    if (ROOT / "sim" / "advanced.html").exists(): urls.append(("sim/advanced.html", "0.7", "monthly"))
    urls.append(("challenges/", "0.8", "daily")); urls.append(("writing/", "0.8", "monthly"))
    sm = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + "".join(
        f"  <url><loc>{SITE}/{u}</loc><lastmod>{TODAY}</lastmod><changefreq>{f}</changefreq><priority>{p}</priority></url>\n" for u, p, f in urls) + "</urlset>\n"
    (ROOT / "sitemap.xml").write_text(sm, encoding="utf-8")
    build_guide()
    arts = article_pages(teach)
    library_page(teach)
    curriculum_page(teach)
    vlab_page()
    machines_page()
    comm_page()
    del003_page()
    fund_page()
    xlab_pages()
    net_page()
    stamp_viewas()
    n_off = write_sw(teach)
    print(f"offline: {n_off} files")
    print(f"{len(teach)} lab pages, {len(SIMS)} simulators, {len(urls)} sitemap URLs")


if __name__ == "__main__":
    main()

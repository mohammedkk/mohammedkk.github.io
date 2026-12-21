"""Builds a PDF lab manual for each advanced virtual lab (vlab/<lab>/manual-<lang>.pdf).

Each manual is made from the simulator itself: for every experiment the page's own report model
(assets/xlab-report.js -> XLABR.model) gives the aim, theory, practical circuit, the wired bench,
connections, procedure, results-table headings, verification tasks and questions.
Run from the repo with a local server:  python3 -m http.server 8765 &  python3 scripts/lab_manuals.py [lab ...] [--lang ar|en|both]
"""
import asyncio, base64, html, json, pathlib, sys
from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BASE = "http://localhost:8765"
FONTS = pathlib.Path("/home/claude/vid/fonts")
LABS = ["motor", "solar", "gen", "scope", "power", "drive", "xfmr", "earth", "modbus", "antenna", "emag"]

INIT = """setInterval(()=>{document.querySelectorAll('.mhk-ov').forEach(e=>e.remove());document.documentElement.classList.remove('mhk-locked')},100);
try{localStorage.setItem('mhk-signed','1');localStorage.setItem('mhk-lang','%s')}catch(e){}"""

COLLECT = r"""async () => {
  const c = XLAB.cur, sleep = ms => new Promise(r => setTimeout(r, ms)), out = [];
  const pick = el => { if (!el) return ''; const sp = el.querySelector(`span[lang="${document.documentElement.dataset.lang}"]`); return (sp || el).textContent.trim(); };
  for (const e of c.lab.exps) {
    c.selectExp(e.id); await sleep(700);
    c.rows[e.id] = [];
    const M = await XLABR.model();
    out.push({id: e.id, idx: M.idx, et: M.et, aim: M.aim, note: M.note, circ: M.circ || null, wired: M.wired || null,
      conn: M.conn, steps: M.steps, thead: M.thead, tasks: M.tasks.map(t => t.t), q: M.q});
  }
  return {lab: pick(document.querySelector('h1')), sub: pick(document.querySelector('p.sub')), exps: out};
}"""

T = {
    "ar": dict(uni="جامعة واسط", col="كلية الهندسة", dep="قسم الهندسة الكهربائية", kind="ملزمة المختبر الافتراضي",
               by="إعداد: م. محمد حمزة خضر", year="العام الدراسي 2026–2027", toc="المحتويات", intro="كيف تستخدم المحاكي",
               exp="التجربة", aim="الهدف", th="الأساس النظري", circ="الدائرة العملية", wired="المنضدة موصولة حسب التجربة قبل التشغيل",
               cdiag="مخطط الدائرة المطلوب تنفيذها قبل التوصيل", conn="التوصيلات", steps="خطوات العمل", res="جدول النتائج",
               tasks="مهام التحقق", q="أسئلة المناقشة", page="صفحة", foot="بوابة الهندسة الكهربائية — mohammedkk.github.io",
               open="افتح التجربة في المحاكي", fig="شكل",
               how=["افتح المختبر من بوابة الهندسة الكهربائية (المختبر الافتراضي)، وسجّل دخولك بحسابك.",
                    "اختر التجربة من القائمة أعلى الصفحة؛ يظهر هدفها وملاحظتها تحت القائمة.",
                    "«نفّذ معي خطوة بخطوة»: كل ضغطة على «التالي» تنفّذ خطوة من التجربة وتضيء ما تغيّر، و«السابق» يتراجع.",
                    "لتنفّذها بنفسك: اضغط مقبساً ثم مقبساً آخر لتمد سلكاً، واسحب المقابض أو استخدم الأسهم لتغيير القيم. «توصيل تلقائي» يركّب الدائرة كلها.",
                    "«سجّل القراءة» يضيف صفاً إلى الجدول ويقارنه بالقيمة النظرية؛ العلامة الخضراء تعني أنك ضمن حد الخطأ المقبول.",
                    "«📸 لقطة» يحفظ صورة لمرحلة العمل، و«تقرير التجربة» يُخرج تقريراً كاملاً PDF أو Word، و«Excel» ينزّل جدول القراءات.",
                    "الأخطاء لها نتائج كما في المختبر الحقيقي (مصهر يحترق، قاطع يفصل، إنذار)؛ اقرأ رسالة الحالة تحت المنضدة وأصلح الخطأ."]),
    "en": dict(uni="University of Wasit", col="College of Engineering", dep="Department of Electrical Engineering", kind="Virtual Lab Manual",
               by="Prepared by: Mohammed Hamzah Khudhur", year="Academic year 2026–2027", toc="Contents", intro="How to use the simulator",
               exp="Experiment", aim="Aim", th="Theory", circ="The practical circuit", wired="The bench wired for the experiment, before switching on",
               cdiag="Diagram of the circuit to build before wiring", conn="Connections", steps="Procedure", res="Results table",
               tasks="Verification tasks", q="Discussion questions", page="Page", foot="Electrical Engineering Hub — mohammedkk.github.io",
               open="Open the experiment in the simulator", fig="Figure",
               how=["Open the lab from the Electrical Engineering Hub (Virtual lab) and sign in with your account.",
                    "Pick the experiment from the list at the top; its aim and note appear under the list.",
                    "Step by step: every press on Next does one step of the experiment and lights what changed; Back undoes it.",
                    "To do it yourself: tap a jack, then another, to run a cord; drag knobs or use the arrows to change values. Auto-wire builds the whole circuit.",
                    "Record reading adds a row to the table and compares it with theory; a green tick means you are within the accepted error.",
                    "📸 Snapshot saves a picture of a work stage, Experiment report exports a full PDF or Word report, and Excel downloads the readings.",
                    "Mistakes behave like the real lab (a blown fuse, a tripped breaker, an alarm); read the status line under the bench and fix the fault."]),
}

CSS = """
@font-face{font-family:Plex;font-weight:400;src:url('%(f)s/PlexArabic-400.ttf')}@font-face{font-family:Plex;font-weight:700;src:url('%(f)s/PlexArabic-700.ttf')}
@font-face{font-family:PlexL;font-weight:400;src:url('%(f)s/PlexLatin-400.ttf')}@font-face{font-family:PlexL;font-weight:700;src:url('%(f)s/PlexLatin-700.ttf')}
@page{size:A4;margin:18mm 16mm 20mm}
body{font-family:PlexL,Plex,Tahoma,sans-serif;color:#1b2a33;font-size:11.5pt;line-height:1.55;margin:0}
.cover{height:250mm;display:flex;flex-direction:column;justify-content:space-between;text-align:center;page-break-after:always}
.cover .top p{margin:2px 0;font-size:14pt;font-weight:700;color:#0f3a52}.cover h1{font-size:30pt;color:#0f3a52;margin:0 0 8px}
.cover .kind{display:inline-block;background:#0f3a52;color:#fff;padding:6px 22px;border-radius:30px;font-size:15pt;font-weight:700}
.cover .sub{font-size:12.5pt;color:#455;max-width:150mm;margin:14px auto}.cover .bot p{margin:3px 0;font-size:12.5pt}
.cover .band{height:10mm;background:linear-gradient(90deg,#0f3a52,#1f7a8c,#e0a526)}
h2.ch{font-size:19pt;color:#fff;background:#0f3a52;padding:8px 14px;border-radius:8px;margin:0 0 12px;page-break-before:always}
h3{font-size:13pt;color:#0f3a52;border-bottom:2px solid #c9d6de;padding-bottom:3px;margin:16px 0 6px;page-break-after:avoid}
ol,ul{margin:4px 0;padding-inline-start:22px}li{margin:2px 0}
table{border-collapse:collapse;width:100%%;font-size:10pt;margin:6px 0}th,td{border:1px solid #8e9ba4;padding:5px 4px;text-align:center}th{background:#e3edf3}td{height:18px}
figure{margin:8px auto;text-align:center;page-break-inside:avoid}figure img{max-width:100%%;max-height:105mm;border:1px solid #c3ccd3}figcaption{font-size:9.5pt;color:#444}
.toc li{display:flex;justify-content:space-between;border-bottom:1px dotted #9aa;padding:3px 0}
.lines div{border-bottom:1px solid #9aa7b0;height:24px}.aim{background:#f3f7f9;border-inline-start:4px solid #1f7a8c;padding:6px 10px;border-radius:4px}
.link{font-size:9.5pt;color:#1f7a8c}
"""

def esc(s): return html.escape(str(s or ""))

def build_html(data, lab, lang):
    t = T[lang]; rtl = lang == "ar"
    css = CSS % {"f": FONTS.as_uri()}
    b = [f'<!doctype html><html lang="{lang}" dir="{"rtl" if rtl else "ltr"}"><head><meta charset="utf-8"><style>{css}</style></head><body>']
    b.append(f'<div class="cover"><div class="top"><p>{t["uni"]}</p><p>{t["col"]}</p><p>{t["dep"]}</p></div>'
             f'<div><h1>{esc(data["lab"])}</h1><span class="kind">{t["kind"]}</span><p class="sub">{esc(data["sub"])}</p>'
             f'<p class="sub">{len(data["exps"])} {"تجربة" if rtl else "experiments"}</p></div>'
             f'<div class="bot"><p><b>{t["by"]}</b></p><p>{t["year"]}</p><p class="link">mohammedkk.github.io/vlab/{lab}/</p><div class="band"></div></div></div>')
    b.append(f'<h2 class="ch" style="page-break-before:auto">{t["toc"]}</h2><ol class="toc" style="list-style:none;padding:0">'
             f'<li><span>0. {t["intro"]}</span></li>'
             + "".join(f'<li><span>{e["idx"]}. {esc(e["et"])}</span></li>' for e in data["exps"]) + '</ol>')
    b.append(f'<h3>0. {t["intro"]}</h3><ol>' + "".join(f"<li>{esc(x)}</li>" for x in t["how"]) + "</ol>")
    for e in data["exps"]:
        b.append(f'<h2 class="ch">{t["exp"]} {e["idx"]}: {esc(e["et"])}</h2>')
        b.append(f'<h3>{t["aim"]}</h3><p class="aim">{esc(e["aim"])}</p><h3>{t["th"]}</h3><p>{esc(e["note"])}</p>')
        if e["circ"] or e["wired"]:
            b.append(f'<h3>{t["circ"]}</h3>')
            n = 0
            for k, cap in (("circ", t["cdiag"]), ("wired", t["wired"])):
                if e[k]:
                    n += 1
                    b.append(f'<figure><img src="{e[k]["src"]}"><figcaption>{t["fig"]} {e["idx"]}.{n}: {cap}</figcaption></figure>')
        if e["conn"]:
            b.append(f'<h3>{t["conn"]}</h3><ol style="columns:2;column-gap:10mm">' + "".join(f"<li>{esc(x)}</li>" for x in e["conn"]) + "</ol>")
        b.append(f'<h3>{t["steps"]}</h3><ol>' + "".join(f"<li>{esc(x)}</li>" for x in e["steps"]) + "</ol>")
        if len(e["thead"]) > 1:
            b.append(f'<h3>{t["res"]}</h3><table><tr>' + "".join(f"<th>{esc(h)}</th>" for h in e["thead"]) + "</tr>"
                     + "".join("<tr>" + f"<td>{i}</td>" + "<td></td>" * (len(e["thead"]) - 1) + "</tr>" for i in range(1, 9)) + "</table>")
        if e["tasks"]:
            b.append(f'<h3>{t["tasks"]}</h3><ul style="list-style:none;padding:0">' + "".join(f"<li>☐ {esc(x)}</li>" for x in e["tasks"]) + "</ul>")
        b.append(f'<h3>{t["q"]}</h3><ol>' + "".join(f"<li>{esc(x)}</li>" for x in e["q"]) + '</ol><div class="lines">' + "<div></div>" * 5 + "</div>")
        b.append(f'<p class="link">{t["open"]}: mohammedkk.github.io/vlab/{lab}/?e={e["id"]}</p>')
    b.append("</body></html>")
    return "".join(b)

async def one(p, lab, lang, outdir):
    b = await p.chromium.launch(executable_path="/usr/bin/google-chrome")
    ctx = await b.new_context(viewport={"width": 1440, "height": 900})
    await ctx.add_init_script(INIT % lang)
    async def rt(r):
        u = r.request.url
        if any(h in u for h in ["gstatic", "googleapis", "googletagmanager", "google.com"]): return await r.abort()
        await r.continue_()
    await ctx.route("**/*", rt)
    pg = await ctx.new_page()
    errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    await pg.goto(f"{BASE}/vlab/{lab}/"); await pg.wait_for_timeout(2500)
    data = await pg.evaluate(COLLECT)
    h = build_html(data, lab, lang)
    hp = outdir / f"{lab}-{lang}.html"; hp.write_text(h, encoding="utf-8")
    pp = await ctx.new_page(); await pp.goto(hp.as_uri()); await pp.wait_for_timeout(1200)
    t = T[lang]
    foot = (f'<div style="font-size:8px;width:100%;text-align:center;color:#666;font-family:Tahoma">{esc(data["lab"])} — {t["kind"]} · '
            f'{t["page"]} <span class="pageNumber"></span> / <span class="totalPages"></span></div>')
    pdf = ROOT / "vlab" / lab / f"manual-{lang}.pdf"
    await pp.pdf(path=str(pdf), format="A4", print_background=True, display_header_footer=True, header_template="<div></div>", footer_template=foot,
                 margin={"top": "16mm", "bottom": "18mm", "left": "15mm", "right": "15mm"})
    await b.close()
    print(lab, lang, len(data["exps"]), "exps", round(pdf.stat().st_size / 1e6, 2), "MB", errs[:3], flush=True)

async def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    lang = next((a.split("=")[1] for a in sys.argv[1:] if a.startswith("--lang=")), "both")
    labs = args or LABS
    outdir = pathlib.Path("/tmp/manuals"); outdir.mkdir(exist_ok=True)
    async with async_playwright() as p:
        for lab in labs:
            for lg in (["ar", "en"] if lang == "both" else [lang]):
                await one(p, lab, lg, outdir)

asyncio.run(main())

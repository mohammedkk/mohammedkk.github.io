/* One main menu for the whole portal: the home page, the hub (/hub/) and every inner page.
   Edit the menu ONLY here; scripts/build_pages.py copies the same links into index.html. */
(() => {
const MENU = [
  {ar: "الرئيسية", en: "Home", items: [
    ["/", "الصفحة الرئيسية", "Home page"],
    ["/#about", "عن المطور", "About the developer"],
    ["/team/#new", "➕ إنشاء مجموعة", "➕ Create a group"],
    ["/team/", "👥 مجاميع العمل المشتركة", "👥 Work groups"],
    ["/teachers/", "👨‍🏫 الهيئة التدريسية", "👨‍🏫 Teaching staff"],
    ["/account.html#scan", "📷 مسح باركود", "📷 Scan a QR"],
    ["#guide", "🎬 دليل التسجيل والتوثيق", "🎬 Sign-up and verification guide"],
    ["/app.html", "تطبيق البوابة", "The hub app"],
    ["/#contact", "تواصل", "Contact"]]},
  {ar: "المختبرات", en: "Labs", items: [
    ["/hub/#labs", "كل المختبرات", "All labs"],
    ["/vlab/", "جميع المختبرات الافتراضية", "All virtual labs"],
    ["/hub/#labs?type=sim", "المحاكيات", "Simulators"],
    ["/#labs", "مختبرات وتجهيزات الشركات", "Company labs and equipment"],
    ["/#teaching", "الملازم الأصلية", "Original lab manuals"],
    ["/curriculum.html", "المناهج", "Curricula"],
    ["/quiz.html", "الاختبارات", "Quizzes"],
    ["/exam/me.html", "امتحانات المختبر", "Lab exams"],
    ["/exam/attendance.html", "سجل حضور المختبر", "Lab attendance"],
    ["/exam/devices.html", "سجل أجهزة المختبر", "Lab equipment"],
    ["/exam/safety.html", "اختبار السلامة المختبرية", "Lab safety test"],
    ["/exam/booking.html", "حجز لوحات المختبر", "Lab board booking"],
    ["/hub/#calculators", "الحاسبات", "Calculators"]]},
  {ar: "المكونات والأجهزة", en: "Components & devices", href: "/hub/#components"},
  {ar: "البحث العلمي", en: "Research", items: [
    ["/hub/#research", "مركز البحث العلمي", "Research centre"],
    ["/#papers", "أحدث البحوث", "Latest research"],
    ["/#journals", "المجلات العلمية", "Scientific journals"],
    ["/#comms", "بحوث الاتصالات", "Communications research"],
    ["/#discoveries", "أحدث الاكتشافات", "Latest discoveries"],
    ["/challenges/", "🏆 التحديات والجوائز", "🏆 Challenges & prizes"],
    ["/challenges/#problems", "🌍 مشاكل عالمية تنتظر حلاً", "🌍 Global problems to solve"],
    ["/hub/#references", "المراجع العلمية", "Scientific references"],
    ["/library.html", "المكتبة", "Library"],
    ["/articles/", "المقالات", "Articles"],
    ["/#videos", "الفيديوهات", "Videos"]]},
  {ar: "المساعد الهندسي", en: "Engineering assistant", items: [
    ["/hub/#assistant", "اسأل المساعد الهندسي", "Ask the assistant"],
    ["/hub/#assistant?mode=support", "الدعم التقني", "Technical support"],
    ["/writing/#title", "🎯 كيف تختار عنوان بحثك", "🎯 Choosing a research title"],
    ["/writing/#paper", "📝 كيف تكتب بحثك", "📝 Writing a paper"],
    ["/writing/#report", "🧪 كيف تكتب تقرير التجربة", "🧪 Writing a lab report"]]},
  {ar: "المشاريع", en: "Projects", href: "/hub/#projects"},
  {ar: "التدريسي", en: "Instructor", href: "/hub/#classroom"},
  {ar: "الأخبار", en: "News", items: [
    ["/hub/#news", "أخبار الكهرباء والطاقة", "Electrical & power news"],
    ["/#depts", "أخبار الأقسام", "Department news"],
    ["/#deptdir", "دليل الأقسام", "Department guide"],
    ["/#mobility", "السيارات الكهربائية والمسيّرات", "EVs and drones"],
    ["/#grants", "المنح الدراسية", "Scholarships"]]},
  {ar: "قوانين الكهرباء", en: "Laws", href: "/#laws", laws: true},
  {ar: "ℹ️ حول التطبيق", en: "ℹ️ About", about: true, items: [
    ["/credit/#pay", "💳 آلية الدفع وشحن الرصيد", "💳 Payment and top-up"],
    ["/credit/#balance", "🔋 رصيدي المتبقي", "🔋 My remaining credit"],
    ["#about-app", "🔄 إصدار التطبيق وتحديثه", "🔄 App version and update"]]}
];
const bi = (a, e) => `<span lang="ar">${a}</span><span lang="en">${e}</span>`;
const here = () => location.pathname.replace(/index\.html$/, "") + location.hash;
const isCur = h => { if (h === "#about-app") return false; const u = new URL(h, location.origin), p = u.pathname.replace(/index\.html$/, ""), cur = location.pathname.replace(/index\.html$/, "");
  if (p !== cur) return false; if (!u.hash) return !location.hash || p !== "/"; if(u.hash==="#assistant" && /^#assistant\?/.test(location.hash) && new URLSearchParams(location.hash.split("?")[1]).get("mode")==="support")return false; return location.hash === u.hash || location.hash.startsWith(u.hash + "?"); };
// html for the items; home: true leaves out the Home and Laws menus (the home page keeps its own richer ones)
function html(home) {
  return MENU.filter(m => !(home && (m.ar === "الرئيسية" || m.laws || m.about))).map(m => m.items ? dd(m) : `<a href="${m.href}">${bi(m.ar, m.en)}</a>`).join("");
}
// the person's remaining units beside «my credit», as last read on this device (0 until the first top-up)
const creditTag = () => { try { if (localStorage.getItem("mhk-signed") !== "1") return ""; const c = JSON.parse(localStorage.getItem("mhk-cleft") || "null"), n = c ? c.n : 0; return ` <b data-cleft>${bi(`(${n} وحدة)`, `(${n} units)`)}</b>`; } catch (e) { return ""; } };
// one menu with its items; "#about-app" opens the version window (data-about)
const dd = m => `<div class="nsub"${m.about ? " data-aboutmenu" : ""}><button class="ddb" type="button" aria-expanded="false">${bi(m.ar, m.en)} <span aria-hidden="true">▾</span></button><div class="ddm" hidden>${m.items.map(([h, a, e]) => `<a href="${h}"${h === "#about-app" ? " data-about" : ""}>${bi(a, e)}</a>`).join("")}</div></div>`;
// $1 buys this many units; a unit is one minute of actual work in a simulator that needs credit (assets/account.js, /credit/)
const CREDIT = 60;
// where payments arrive (Qi Card), until the developer saves another one in the dashboard (config/pay.qi)
const PAY_QI = "71144578002";
// every simulator with its id, the calculators too
const simNames = () => SIMS.concat([["s-engineer", "/sim/engineer.html", "🧮 حاسبات المهندس العملية", "Engineer calculators"], ["s-laws", "/sim/laws.html", "📐 حاسبات قوانين الكهرباء", "Electrical law calculators"], ["s-resistor", "/sim/resistor.html", "🎨 حاسبة ألوان المقاومات", "Resistor colour codes"], ["s-units", "/sim/units.html", "🔁 محوّل الوحدات الهندسية", "Unit converter"]]);
const CSS = `@media (max-width:760px){input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=color]),select,textarea{font-size:16px!important}}.snav{background:var(--pet,#0b4f6c);border-top:1px solid rgba(255,255,255,.14);color:#fff;position:relative;z-index:30}
.snav .sw{max-width:1100px;margin:auto;display:flex;align-items:center;gap:2px;overflow-x:auto;scrollbar-width:thin;padding:2px max(2vw,10px)}
.snav a,.snav .ddb{flex:none;font:inherit;font-size:14.5px;font-weight:700;color:#fff;background:transparent;border:0;padding:9px 11px;border-radius:6px;text-decoration:none;cursor:pointer;white-space:nowrap;opacity:.95}
.snav a:hover,.snav .ddb:hover,.snav .ddb[aria-expanded=true],.snav .cur{background:rgba(255,255,255,.16);opacity:1}
.snav .nsub{flex:none}
.snav .ddm{position:fixed;z-index:60;display:flex;flex-direction:column;gap:2px;min-width:240px;padding:6px;background:var(--pet,#0b4f6c);border:1px solid rgba(255,255,255,.22);border-radius:10px;box-shadow:0 10px 28px rgba(0,0,0,.28)}
.snav .ddm[hidden]{display:none}.snav .ddm a{padding:10px 12px;font-size:15px}
@media print{.snav{display:none}}
html:not([data-lang=en]) .snav [lang=en],html[data-lang=en] .snav [lang=ar]{display:none}`;
// open/close for every dropdown (fixed-position, so a scrolling bar never clips it). Page-wide listeners are added once;
// the hub redraws its page on every route, so each redraw only wires its new buttons.
const all = () => [...document.querySelectorAll(".nsub")].map(w => ({w, b: w.querySelector(".ddb"), m: w.querySelector(".ddm")})).filter(x => x.b && x.m);
const close = x => { x.m.hidden = true; x.b.setAttribute("aria-expanded", "false"); }, closeAll = () => all().forEach(close);
const mark = () => { document.querySelectorAll("#navlinks a[href], .snav a[href]").forEach(a => { const c = isCur(a.getAttribute("href")); a.classList.toggle("cur", c); if (c) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
  all().forEach(x => x.b.classList.toggle("cur", !!x.m.querySelector("a.cur") || (!!x.b.dataset.cur && new RegExp(x.b.dataset.cur).test(location.hash)))); };
let once = false;
function wire(root) {
  const place = x => { const m = x.m, b = x.b; if (matchMedia("(max-width:700px)").matches && root.id === "navlinks") { m.style.cssText = ""; return; }
    const r = b.getBoundingClientRect(), w = m.offsetWidth; m.style.top = (r.bottom + 4) + "px";
    if (document.documentElement.dir === "rtl") { m.style.right = Math.max(8, Math.min(innerWidth - r.right, innerWidth - w - 8)) + "px"; m.style.left = "auto"; }
    else { m.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + "px"; m.style.right = "auto"; } };
  all().filter(x => root.contains(x.w) && !x.b.dataset.w).forEach(x => { x.b.dataset.w = 1;
    x.b.addEventListener("click", e => { e.stopPropagation(); const was = x.m.hidden; closeAll(); const ca = was && x.m.querySelector('a[href="/credit/#balance"]'); if (ca) { const o = ca.querySelector("[data-cleft]"); if (o) o.remove(); ca.insertAdjacentHTML("beforeend", creditTag()); } if (was) { x.m.hidden = false; place(x); x.b.setAttribute("aria-expanded", "true"); } });
    x.m.addEventListener("click", e => { if (e.target.closest("a")) close(x); });
  });
  root.addEventListener("scroll", closeAll, {passive: true});
  if (!once) { once = true;
    document.addEventListener("click", e => all().forEach(x => { if (!x.w.contains(e.target)) close(x); }));
    document.addEventListener("keydown", e => { if (e.key === "Escape") closeAll(); });
    addEventListener("resize", closeAll); addEventListener("scroll", closeAll, {passive: true}); addEventListener("hashchange", () => setTimeout(mark)); }
  mark();
}
// Permanent support shortcut; never overlay or provide a way out of an active exam/embedded activity.
function mountSupport(){
  const path=location.pathname, exam=/^\/exam\/(?:index\.html)?$/.test(path)||(/^\/exam\/teacher\.html$/.test(path)&&(!!location.hash||location.search.includes("embed=1")));
  const hereSupport=/^#assistant\?/.test(location.hash)&&new URLSearchParams(location.hash.split("?")[1]).get("mode")==="support";
  const blocked=window.top!==window.self||exam||hereSupport||!!document.querySelector('iframe[src*="/exam/teacher"]');
  let a=document.getElementById("site-support-shortcut");
  if(blocked){a?.remove();return}
  if(!document.getElementById("site-support-css")){const style=document.createElement("style");style.id="site-support-css";style.textContent=`
#site-support-shortcut{position:fixed;inset-inline-end:max(15px,env(safe-area-inset-left));bottom:max(18px,env(safe-area-inset-bottom));z-index:45;display:inline-flex;align-items:center;gap:8px;min-height:46px;padding:9px 15px;border-radius:28px;background:#0b4f6c;color:#fff!important;border:2px solid #aacbd6;box-shadow:0 5px 18px #001d3855;font:700 14px/1.4 'IBM Plex Sans Arabic','IBM Plex Sans',system-ui,sans-serif;text-decoration:none!important}
#site-support-shortcut:hover,#site-support-shortcut:focus-visible{background:#10405a;outline:3px solid #e48a52;outline-offset:2px}
#site-support-shortcut .support-icon{width:26px;height:26px;display:grid;place-items:center;background:#fff;color:#0b4f6c;border-radius:50%;font:700 18px/1 system-ui}
html:not([data-lang=en]) #site-support-shortcut [lang=en],html[data-lang=en] #site-support-shortcut [lang=ar]{display:none!important}
body:has(#offbar:not([hidden])) #site-support-shortcut,body:has(#mhk-update-bar:not([hidden])) #site-support-shortcut{bottom:88px}
@media(max-width:760px){#site-support-shortcut{bottom:max(12px,env(safe-area-inset-bottom));inset-inline-end:9px;padding:7px 11px;min-height:42px;font-size:13px}body:has(textarea:focus,input:focus,select:focus) #site-support-shortcut{visibility:hidden}}
@media print{#site-support-shortcut{display:none!important}}`;document.head.appendChild(style)}
  if(!a){a=document.createElement("a");a.id="site-support-shortcut";a.href="/hub/#assistant?mode=support";a.innerHTML='<span class="support-icon" aria-hidden="true">?</span>'+bi("الدعم التقني","Support");document.body.appendChild(a)}
}
// Home has its own static rich menu. Add only the support entry and the promotional card at runtime.
function mountHomeSupport(){
  const nav=document.getElementById("navlinks");
  if(!nav)return;
  const ask=nav.querySelector('a[href="/hub/#assistant"]');
  if(ask&&!nav.querySelector('a[href="/hub/#assistant?mode=support"]')){
    const a=document.createElement("a");a.href="/hub/#assistant?mode=support";a.innerHTML=bi("الدعم التقني","Technical support");ask.after(a);
  }
  const hero=document.querySelector(".hero .wrap > div:first-child .cta");
  if(hero&&!document.querySelector(".home-assist")){
    const style=document.createElement("style");style.id="home-support-style";style.textContent=`/* Engineering assistant promotion, in the hero's text column beside the news cards. */
.home-assist{margin-top:clamp(22px,4vw,48px);padding:20px;border:1px solid #ffffff45;border-inline-start:4px solid #e48a52;background:#ffffff10;border-radius:16px;color:#fff;max-width:560px}
.ha-head{display:flex;align-items:center;gap:13px}.ha-icon{width:48px;height:48px;flex:none;display:grid;place-items:center;border:1px solid #ffffff55;background:#ffffff1a;color:#ffbf97;font-size:30px;font-weight:700;border-radius:14px}.ha-label{color:#d3eaef;font-size:13px;font-weight:700}.home-assist h2{font-size:clamp(21px,2.6vw,27px);line-height:1.35;color:#fff;margin:3px 0 0}.home-assist p{color:#e1eff3;margin:12px 0;font-size:15px;line-height:1.7}.home-assist ul{padding-inline-start:21px;margin:8px 0 16px;color:#fff;font-size:14px;line-height:1.8}.home-assist li::marker{color:#ffba89}.ha-actions{display:flex;flex-wrap:wrap;gap:9px}.ha-actions a{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:9px 13px;font-weight:700;font-size:14px;text-decoration:none;border-radius:9px}.ha-primary{background:#e48a52;color:#10202a!important}.ha-secondary{border:1px solid #ffffff66;color:#fff!important}.ha-actions a:hover{outline:2px solid #fff;outline-offset:2px}.ha-actions a:focus-visible{outline:3px solid #fff;outline-offset:3px}@media(max-width:820px){.home-assist{margin:20px 0 24px;max-width:none}.ha-actions a{flex:1 1 125px}}
`;document.head.appendChild(style);
    hero.insertAdjacentHTML("afterend",`<aside class="home-assist" aria-label="Engineering assistant services">
      <div class="ha-head"><span class="ha-icon" aria-hidden="true">?</span><div><div class="ha-label"><span lang="ar">المساعد الهندسي · الدعم التقني</span><span lang="en">Engineering assistant · Technical support</span></div><h2><span lang="ar">كيف أستطيع مساعدتك؟</span><span lang="en">How can I help?</span></h2></div></div>
      <p><span lang="ar">أنا هنا لأرشدك داخل البوابة، سواء واجهت مشكلة تقنية أو احتجت مساعدة في مشروعك الهندسي.</span><span lang="en">Get guidance using the portal, resolving a technical issue, or planning an engineering project.</span></p>
      <ul><li><span lang="ar">حل مشكلات الحساب والتحديث وتشغيل المحاكيات</span><span lang="en">Account, update and simulator troubleshooting</span></li><li><span lang="ar">اختيار فكرة مشروع أو عنوان بحث مناسب</span><span lang="en">Choose a project idea or research title</span></li><li><span lang="ar">إرشادك إلى المختبرات والمراجع وكتابة التقارير</span><span lang="en">Find labs, references and report-writing guidance</span></li></ul>
      <div class="ha-actions"><a class="ha-primary" href="/hub/#assistant?mode=support"><span lang="ar">الدعم التقني ←</span><span lang="en">Get support →</span></a><a class="ha-secondary" href="/hub/#assistant"><span lang="ar">اسأل المساعد</span><span lang="en">Ask the assistant</span></a></div>
    </aside>`);
  }
}
// inner pages: a menu bar right under the page header; the hub: inside #sitenav
function mount() {
  mountSupport();
  if (!document.getElementById("snav-css")) { const s = document.createElement("style"); s.id = "snav-css"; s.textContent = CSS; document.head.appendChild(s); }
  let nav = document.getElementById("sitenav");
  if (!nav) { const top = document.querySelector("header.top"); if (!top || document.body.dataset.nonav !== undefined) return; nav = document.createElement("nav"); nav.id = "sitenav"; top.after(nav); }
  nav.className = "snav"; nav.setAttribute("aria-label", document.documentElement.lang === "en" ? "Main menu" : "القائمة الرئيسية");
  nav.innerHTML = `<div class="sw">${html(false)}</div>`; wire(nav.firstChild);
}
// ---------- «حول التطبيق»: the version this device runs and the latest one published ----------
const runningVer = () => new Promise(res => { const c = navigator.serviceWorker && navigator.serviceWorker.controller; if (!c) return res(null);
  const ch = new MessageChannel(), t = setTimeout(() => res(null), 2500);
  navigator.serviceWorker.addEventListener("message", function f(e) { if (e.data && e.data.ver) { clearTimeout(t); navigator.serviceWorker.removeEventListener("message", f); res(e.data.ver); } });
  c.postMessage("ver"); });
async function about() {
  const ov = document.createElement("div");
  ov.style.cssText = "position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:16px";
  ov.innerHTML = `<div style="background:var(--surface,#132730);color:var(--ink,#e6eef1);background:#fff;color:#10202a;max-width:420px;width:100%;border-radius:16px;padding:20px;box-shadow:0 12px 40px rgba(0,0,0,.35);text-align:center">
    <img src="/icons/icon-192.png" alt="" width="64" height="64" style="border-radius:14px" onerror="this.remove()">
    <h2 style="margin:8px 0 2px">${bi("بوابة الهندسة الكهربائية", "Electrical Engineering Hub")}</h2>
    <p style="margin:0 0 12px;opacity:.75">${bi("إعداد م. محمد حمزة خضر – جامعة واسط", "By Mohammed Hamzah Khudhur, University of Wasit")}</p>
    <div id="ab-v" style="border:1px solid #d5e0e5;border-radius:12px;padding:10px;line-height:1.9">…</div>
    <div style="display:flex;gap:8px;justify-content:center;margin-top:14px"><button type="button" id="ab-up" style="font:inherit;font-weight:700;border:0;border-radius:10px;padding:8px 16px;background:#b8571f;color:#fff;cursor:pointer">🔄 ${bi("تحديث الآن", "Update now")}</button>
    <button type="button" id="ab-x" style="font:inherit;font-weight:700;border:1px solid #0b4f6c;border-radius:10px;padding:8px 16px;background:transparent;color:#0b4f6c;cursor:pointer">${bi("إغلاق", "Close")}</button></div></div>`;
  document.body.appendChild(ov);
  ov.addEventListener("click", e => { if (e.target === ov || e.target.closest("#ab-x")) ov.remove(); });
  const [run, last] = await Promise.all([runningVer(), fetch("/assets/version.json", {cache: "no-store"}).then(r => r.ok?r.json():null).catch(() => null)]);
  const validVersion = v => v && Number.isSafeInteger(v.n) && v.n >= 0 && typeof v.date === "string" && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(v.date) ? v : null;
  const row = (a, e, v) => `<div>${bi(a, e)}: <b>${v ? bi("الإصدار ", "Version ") + v.n : "—"}</b>${v && v.date ? ` <small style="opacity:.7">(${v.date})</small>` : ""}</div>`;
  let st;
  if (!last) st = bi("لا اتصال بالإنترنت الآن؛ لا يمكن معرفة آخر إصدار.", "Offline: cannot check the latest version.");
  else if (!run) st = bi("التطبيق يعمل من الإنترنت مباشرة (غير مثبّت أو أول فتح).", "Running straight from the web (not installed yet or first open).");
  else if (run.n >= last.n) st = `✅ ${bi("التطبيق محدّث بآخر إصدار.", "Up to date.")}`;
  else { st = `🔄 ${bi("يوجد إصدار أحدث، اضغط «تحديث الآن».", "A newer version exists; press Update now.")}`; ov.querySelector("#ab-up").hidden = false; }
  ov.querySelector("#ab-v").innerHTML = row("الإصدار على جهازك", "On this device", validVersion(run)) + row("آخر إصدار منشور", "Latest published", validVersion(last)) + `<div style="margin-top:6px;font-weight:700">${st}</div>`;
  ov.querySelector("#ab-up").onclick = async () => {
    const button=ov.querySelector("#ab-up"); button.disabled=true;
    if (window.MHKAppUpdate && !window.MHKAppUpdate.manualAllowed()) { button.disabled=false; ov.querySelector("#ab-v").textContent=bi("احفظ عملك وأنهِ الامتحان أولاً، ثم اضغط التحديث يدوياً.", "Finish the exam or save your work before updating.").replace(/<[^>]+>/g,""); return; }
    try { const r = await navigator.serviceWorker.getRegistration(); if (r) await r.update(); } catch (_) {}
    location.reload();
  };
}
if (typeof document !== "undefined") document.addEventListener("click", e => { const a = e.target.closest && e.target.closest("a[data-about]"); if (!a) return; e.preventDefault(); closeAll(); about(); });

// ---------- presence: while the app is on screen it reports "online" every 2 minutes (users/{uid}.lastSeen) ----------
// The owner's subscriber list shows a green dot for anyone seen in the last 5 minutes, else when they were last seen.
// Pages without Firebase (the hub) load it only for someone who has signed in on this device before.
const SITECFG = {apiKey: "AIzaSyDAB8jvnaWjUvURoD-__YdEizhzx_jVDSU", authDomain: "ee-hub-59690.firebaseapp.com", projectId: "ee-hub-59690"};
// ---------- simulators: the developer may lock them; a teacher asks for one inside a work group ----------
// config/sims.locked (or all but config/sims.open), written only by the developer. A locked simulator opens for the
// developer and subscribers, and for members of a group whose groups/{g}.sims holds its id (added when the developer
// approves the teacher's request). The gate itself is in assets/account.js (simAccess), the one gate on simulator pages.
const SIMS = [
  ["fund", "/vlab/fund/", "📏 مختبر القياسات الافتراضي", "Measurements lab"], ["machines", "/vlab/machines/", "⚙️ مختبر المكائن الافتراضي", "Machines lab"],
  ["comm", "/vlab/comm/", "📡 مختبر الاتصالات الافتراضي", "Communications lab"], ["net", "/vlab/net/", "🖧 مختبر الشبكات الافتراضي", "Networks lab"],
  ["del003", "/vlab/del003/", "🔢 محاكي لوحة DEL 003", "DEL 003 board"], ["motor", "/vlab/motor/", "⚙️ لوحات تشغيل المحركات", "Motor control panels"],
  ["solar", "/vlab/solar/", "☀️ منظومات الطاقة الشمسية", "Solar systems"], ["gen", "/vlab/gen/", "🔌 المولدات والتزامن", "Generators and sync"],
  ["scope", "/vlab/scope/", "📈 راسم الإشارة ومولد الإشارات", "Oscilloscope"], ["power", "/vlab/power/", "🗼 منظومات القدرة والحماية", "Power and protection"],
  ["drive", "/vlab/drive/", "🎛️ القيادة الإلكترونية", "Drives and power electronics"], ["xfmr", "/vlab/xfmr/", "🔁 فحص المحولات والمكائن", "Transformer testing"],
  ["earth", "/vlab/earth/", "⏚ التأريض وفحص المنظومات", "Earthing"], ["modbus", "/vlab/modbus/", "🔗 Modbus وRS-485", "Modbus and RS-485"],
  ["antenna", "/vlab/antenna/", "📡 مختبر الهوائيات", "Antennas"], ["emag", "/vlab/emag/", "🧲 الكهرومغناطيسية", "Electromagnetics"],
  ["s-circuit", "/sim/circuit.html", "🔋 دوائر التوالي والتوازي", "Series and parallel circuits"], ["s-capacitor", "/sim/capacitor.html", "⚡ شحن وتفريغ المتسعة", "Capacitor charging"],
  ["s-rectifier", "/sim/rectifier.html", "〰️ المقوّم ومتسعة التنعيم", "Rectifier"], ["s-opamp", "/sim/opamp.html", "🔺 مكبر العمليات", "Op-amp"],
  ["s-gates", "/sim/gates.html", "🔣 البوابات المنطقية", "Logic gates"], ["s-kmap", "/sim/kmap.html", "🗺️ خرائط كارنو", "Karnaugh maps"],
  ["s-advanced", "/sim/advanced.html", "🧪 المحاكاة الهندسية المتقدمة", "Advanced simulation"]];
const simHere = () => { if (typeof location === "undefined") return null; const p = location.pathname.replace(/index\.html$/, ""); return SIMS.find(x => x[1] === p) || null; };
// a teacher may add a student straight away (by @username or email): the invite carries add:true and is taken up here, on any page
function autoJoin(a, d) {
  a.onAuthStateChanged(async u => { if (!u || !u.email) return;
    try { const em = String(u.email).toLowerCase(), FV = firebase.firestore.FieldValue;
      const q = await d.collection("invites").doc(em).collection("g").where("add", "==", true).get();
      for (const iv of q.docs) { const x = iv.data();
        try { await d.collection("groups").doc(iv.id).collection("members").doc(u.uid).set({name: String(u.displayName || em).slice(0, 60), email: em, code: x.code, lastSeen: FV.serverTimestamp(), at: FV.serverTimestamp()});
          await d.collection("users").doc(u.uid).set({groups: FV.arrayUnion(iv.id)}, {merge: true});
          try { const k = "mhk-groups:" + u.uid, l = JSON.parse(localStorage.getItem(k) || "[]"); if (!l.includes(iv.id)) localStorage.setItem(k, JSON.stringify(l.concat(iv.id))); } catch (e) {}
        } catch (e) {}
        await iv.ref.delete().catch(() => {}); }
    } catch (e) {} });
}
function presence() {
  try { if (sessionStorage.getItem("mhk-viewas")) return; } catch (e) {}   // the preview writes nothing
  if (/^\/exam\/(index\.html)?$/.test(location.pathname)) return;
  const LS = {get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch (e) {} }};
  const run = () => {
    try { firebase.app(); } catch (e) { firebase.initializeApp(SITECFG); }
    if (!firebase.firestore || !firebase.auth) return;
    const a = firebase.auth(), d = firebase.firestore(); let last = 0;
    autoJoin(a, d);
    const beat = force => { const u = a.currentUser; if (!u || document.visibilityState !== "visible") return;
      if (!force && Date.now() - last < 110e3) return; last = Date.now();
      // the time in the app goes up by 2 minutes per beat; one beat per 2 minutes per person, whatever the open tabs
      const FV = firebase.firestore.FieldValue, prev = +LS.get("mhk-beat") || 0, add = Date.now() - prev > 115e3;
      const x = {email: u.email || "", lastSeen: FV.serverTimestamp()}; if (add) { x.usageMin = FV.increment(2); x.beatAt = FV.serverTimestamp(); LS.set("mhk-beat", String(Date.now())); }
      d.collection("users").doc(u.uid).set(x, {merge: true}).catch(() => { if (add) d.collection("users").doc(u.uid).set({email: x.email, lastSeen: FV.serverTimestamp()}, {merge: true}).catch(() => {}); });
      // work groups this person belongs to show the same online dot to the other members
      let gs = []; try { gs = JSON.parse(LS.get("mhk-groups:" + u.uid) || "[]"); } catch (e) {}
      const ml = myLevel(), lvn = ml.role === "stu" ? ml.n : 0;   // the lab-assistant sign is for students
      gs.slice(0, 10).forEach(g => { const r = d.collection("groups").doc(g).collection("members").doc(u.uid);
        r.update({lastSeen: FV.serverTimestamp()}).catch(() => {}); if (lvn) r.update({lv: lvn}).catch(() => {}); }); };
    a.onAuthStateChanged(u => { LS.set("mhk-signed", u ? "1" : ""); if (u) beat(true); });
    setInterval(beat, 120e3);
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") beat(Date.now() - last > 60e3); });
  };
  const load = src => new Promise((ok, no) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
  setTimeout(() => {   // after the page's own Firebase set-up (offline storage must be switched on first)
    if (window.firebase && firebase.firestore) return run();
    if (window.firebase || !LS.get("mhk-signed")) return;
    const V = "https://www.gstatic.com/firebasejs/10.12.2/";
    load(V + "firebase-app-compat.js").then(() => Promise.all([load(V + "firebase-auth-compat.js"), load(V + "firebase-firestore-compat.js")])).then(run).catch(() => {});
  }, 3000);
}

// ---------- updates reach the installed app at once ----------
// The app is the site installed from the browser: it asks for a new version every time it opens or comes back to the
// screen, and when one takes over it reloads (right after opening) or offers a one-tap refresh (if you are mid-work).
function updates() {
  if (!("serviceWorker" in navigator)) return;
  const sw=navigator.serviceWorker, WAIT=30*60*1000, CHECK=60*1000;
  let available=null, deadline=0, dirty=false, checking=false, reloading=false;
  const storageKey="mhk-update-deadline";
  const activeExam=()=>{
    const path=location.pathname;
    if (/^\/exam\/(index\.html)?$/.test(path)) return true;
    if (/^\/exam\/teacher\.html$/.test(path) && (location.hash || /[?&]embed=1/.test(location.search))) return true;
    if (/^\/team\//.test(path) && document.querySelector('iframe[src*="/exam/teacher"]')) return true;
    return false;
  };
  const protectedWork=()=>activeExam() || dirty || !!document.querySelector("input:focus,textarea:focus,select:focus,[contenteditable=true]:focus");
  const manualAllowed=()=>!activeExam() && (!protectedWork() || confirm("تأكد من حفظ عملك قبل التحديث. هل تريد المتابعة؟ / Save your work before updating. Continue?"));
  window.MHKAppUpdate={protectedWork,manualAllowed};
  // Unsaved edits must not disappear because a background update arrived.
  document.addEventListener("input",e=>{if(e.target?.matches?.("input,textarea,select,[contenteditable=true]")) dirty=true;},true);
  document.addEventListener("change",e=>{if(e.target?.matches?.("input,textarea,select")) dirty=true;},true);
  const indicator=()=>{
    let marker=document.getElementById("mhk-update-indicator");
    if(marker || !available) return;
    const host=document.querySelector('[data-aboutmenu] .ddb')||document.querySelector('a[data-about]');
    if(!host) return;
    marker=document.createElement("span");marker.id="mhk-update-indicator";
    marker.setAttribute("role","status");marker.setAttribute("aria-label","Update available");
    marker.title="تحديث جديد · Update available";marker.textContent=" ⚠";marker.style.cssText="color:#c03221;background:#ffdf63;border-radius:6px;margin-inline-start:4px;padding:1px 4px;font-weight:bold";
    host.appendChild(marker);
  };
  const bar=()=>{
    indicator();
    let d=document.getElementById("mhk-update-bar");
    if(!d){
      d=document.createElement("div");d.id="mhk-update-bar";d.setAttribute("role","status");
      d.style.cssText="position:fixed;inset-inline:12px;bottom:12px;z-index:9998;display:flex;gap:10px;align-items:center;justify-content:space-between;max-width:620px;margin:auto;padding:10px 14px;border-radius:12px;background:#fff4c4;color:#742c18;border:1px solid #e0ac23;box-shadow:0 8px 24px rgba(0,0,0,.3);font-weight:700";
      const msg=document.createElement("span");msg.id="mhk-update-message";d.append(msg);
      const b=document.createElement("button");b.type="button";b.textContent=document.documentElement.dataset.lang==="en"?"Update now":"تحديث الآن";
      b.style.cssText="font:inherit;font-weight:700;border:0;border-radius:8px;padding:7px 14px;background:#9c381d;color:#fff;cursor:pointer";
      b.onclick=async()=>{if(!manualAllowed()){msg.textContent=document.documentElement.dataset.lang==="en"?"Save your work and reopen the page to update.":"احفظ عملك وأنهِ الامتحان ثم أعد فتح الصفحة للتحديث.";return;}await refresh(true);};
      d.append(b);document.body.append(d);
    }
    const mins=Math.max(0,Math.ceil((deadline-Date.now())/60000)),m=document.getElementById("mhk-update-message");
    m.textContent=document.documentElement.dataset.lang==="en" ? ("⚠ New version available. "+(protectedWork()?"Update postponed until work is safe.":"Automatic update in "+mins+" min.")) : ("⚠ تحديث جديد متوفر. "+(protectedWork()?"يؤجَّل التحديث حتى يصبح العمل آمناً.":"التحديث التلقائي خلال "+mins+" دقيقة."));
  };
  async function refresh(manual=false){
    if(reloading || (!manual && protectedWork()) || activeExam() || !navigator.onLine) return;
    reloading=true;
    try{const r=await sw.getRegistration();if(r) await r.update();}catch(_){}
    location.reload();
  }
  function pending(v){
    if(!v || !Number.isSafeInteger(v.n))return;
    if(available?.n!==v.n){
      available=v;
      try{const old=JSON.parse(localStorage.getItem(storageKey)||"null");deadline=old?.n===v.n&&Number.isFinite(old.deadline)?old.deadline:Date.now()+WAIT;localStorage.setItem(storageKey,JSON.stringify({n:v.n,deadline}));}
      catch(_){deadline=Date.now()+WAIT;}
    }
    if(document.body)bar();
    if(Date.now()>=deadline&&!protectedWork())refresh();
  }
  async function check(){
    if(checking || !navigator.onLine)return;
    checking=true;
    try{
      const [r,run,last]=await Promise.all([sw.getRegistration(), runningVer(), fetch("/assets/version.json",{cache:"no-store"}).then(x=>x.ok?x.json():null).catch(()=>null)]);
      if(!r){await sw.register("/sw.js");return;}
      if(run && last && Number.isSafeInteger(last.n) && last.n>run.n)pending(last);
      await r.update();
    }catch(_){}finally{checking=false;}
  }
  // A worker can activate while a tab still displays old code. Notify and reload only at the safe deadline.
  let had=!!sw.controller;
  sw.addEventListener("controllerchange",async()=>{if(!had){had=true;return;}const run=await runningVer();if(run)pending(run);});
  addEventListener("load",check);
  document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")check();});
  addEventListener("online",check);
  setInterval(()=>{if(available){bar();if(Date.now()>=deadline&&!protectedWork())refresh();}check();},CHECK);
}
// ---------- levels: students and teachers rise with a score in hours (window.MHKLab.score): time in the app + time in
// the labs + half an hour for each experiment marked done.
// 1 new · 2 active (5 h) · 3 advanced (15 h) · 4 expert (30 h) · 5 distinguished (50 h). From level 2 a student may open a work group.
const LEVEL_MIN = [0, 300, 900, 1800, 3000];   // students
const levelMins = role => (role === "tch" ? [0, 300, 900, 1800] : LEVEL_MIN);   // teachers have four levels: new, active (5 h), advanced (15 h), distinguished (30 h)
const PLUS_MIN = 60;   // one evaluation point (Plus) from a teacher = an hour on the total (assets/merit.js; the rules hold the same number)
const LEVELS = {
  stu: [["◽", "طالب جديد", "New student", "#64748b"], ["🌱", "طالب نشِط", "Active student", "#16a34a"], ["⚡", "طالب متقدّم", "Advanced student", "#2563eb"], ["🔷", "طالب خبير", "Expert student", "#7c3aed"], ["👑", "طالب مميّز", "Distinguished student", "#c58a00"]],
  tch: [["◽", "أستاذ جديد", "New teacher", "#64748b"], ["🌱", "أستاذ نشِط", "Active teacher", "#16a34a"], ["⚡", "أستاذ متقدّم", "Advanced teacher", "#2563eb"], ["👑", "أستاذ مميّز", "Distinguished teacher", "#c58a00"]]
};
// what each student level adds (each level keeps the ones below it); a teacher's are in exam/role-perms.js
const PERKS = [[],
  [["إنشاء مجموعة عمل وإضافة الزملاء إليها", "Create a work group and add classmates"]],
  [["3 مجاميع عمل بدل مجموعة واحدة", "3 work groups instead of 1"], ["المساعد الذكي: 80 سؤالاً يومياً بدل 40", "Smart assistant: 80 questions a day instead of 40"], ["أولوية حجز لوحات المختبر: تحجز قبل غيرك بيوم", "Lab board booking priority: you book a day before the others"]],
  [["شارة «مساعد مختبر» في مجموعتك", "A “lab assistant” badge in your group"], ["تقرير التجربة بصيغة رسمية PDF باسمك ومستواك", "An official PDF experiment report with your name and level"], ["المساعد الذكي: 120 سؤالاً يومياً", "Smart assistant: 120 questions a day"]],
  [["شهادة تميّز PDF باسمك", "A certificate of distinction (PDF) in your name"], ["اسمك في لوحة المتميّزين (بموافقتك)", "Your name on the distinguished board (if you agree)"], ["يستطيع أستاذك ترشيحك «طالباً مساعداً» في شعبته", "Your teacher may name you a student assistant in the section"], ["تجربة الميزات الجديدة قبل الجميع", "Try new features before everyone"]]];
const perksUpTo = n => PERKS.slice(0, n).flat();
// Levels 1 and 2 ask for nothing but a confirmed email. The wider permissions of level 3 and above open once the phone number
// is confirmed (assets/account.js phoneRec sets mhk-ph); until then the level itself is kept and shown, with level 2's permissions.
const PHONE_FROM = 3;
const phoneOk = () => { try { return localStorage.getItem("mhk-ph") === "1"; } catch (e) { return false; } };
const perkN = n => (n >= PHONE_FROM && !phoneOk() ? PHONE_FROM - 1 : n);
const phoneDue = () => { try { const x = JSON.parse(localStorage.getItem("mhk-lvl") || "null"); return !!x && x.n >= PHONE_FROM; } catch (e) { return false; } };
// the signed-in person's level as the bell last worked it out ({role, n}); 0 when unknown
const myLevel = () => { try { const x = JSON.parse(localStorage.getItem("mhk-lvl") || "null"); if (!x || !x.n) return {role: "", n: 0}; return {...x, raw: x.n, n: x.role === "stu" ? perkN(x.n) : Math.min(x.n, (LEVELS[x.role] || []).length || x.n)}; } catch (e) { return {role: "", n: 0}; } };
const aiCap = n => (n >= 4 ? 120 : n >= 3 ? 80 : 40);
const groupCap = n => (n >= 3 ? 3 : n >= 2 ? 1 : 0);
// a name in its level's colour with the level's sign (level 1 stays plain); level 5 shines gold
const nameHTML = (name, role, n, escd) => { const L = LEVELS[role]; if (L) n = Math.min(n, L.length); const x = L && n >= 2 && L[n - 1]; if (!x) return escd;
  return `<span class="lvl-name lvl-${n}" title="${x[1]}" style="color:${x[3]};font-weight:800${n >= L.length ? ";text-shadow:0 0 8px rgba(197,138,0,.45)" : ""}">${escd}</span> <span aria-hidden="true">${x[0]}</span>`; };
const levelOf = (min, role) => levelMins(role).reduce((l, m, i) => (min || 0) >= m ? i : l, 0);
const level = (role, min) => { const L = LEVELS[role]; if (!L) return null; const i = levelOf(min, role), x = L[i];
  return {n: i + 1, icon: x[0], ar: x[1], en: x[2], color: x[3], next: levelMins(role)[i + 1] || null, min: min || 0}; };
const usageText = min => { min = Math.round(min || 0); const h = Math.floor(min / 60), m = min % 60;
  return h ? bi(`${h} ساعة${m ? ` و${m} د` : ""}`, `${h} h${m ? ` ${m} min` : ""}`) : bi(`${m} دقيقة`, `${m} min`); };
const levelBadge = (role, min) => { const l = level(role, min); if (!l) return "";
  return `<span class="lvl" title="${l.ar}" style="display:inline-block;padding:1px 9px;border-radius:999px;font-size:.8em;font-weight:700;color:#fff;background:${l.color};white-space:nowrap">${l.icon} ${bi(l.ar, l.en)}</span>`; };
// ---------- one ✕ for every window that opens over a page ----------
// Any window (a <dialog>, or a full-page layer added to <body>) gets the same round ✕ at its top corner (left in Arabic,
// right in English). It stays in view while the window scrolls, and presses the window's own close control, so whatever that
// window does on closing still happens and the page underneath is as it was. A layer with no close control is left alone on
// purpose: sign-in locks, bans and exam warnings. A new window needs only a button marked data-x (or a <dialog>).
if (typeof document !== "undefined" && typeof MutationObserver !== "undefined") (() => {
  const CTRL = '[data-x=""],[data-x="x"],[data-later],#ab-x,#lr-close,#adx,.lg-x,.sc-x,button.close,[data-close],button[aria-label="Close"],button[aria-label="إغلاق"]', open = new Map();
  const css = () => { if (document.getElementById("mhk-cx-css")) return; const st = document.createElement("style"); st.id = "mhk-cx-css";
    st.textContent = `.mhk-cx{position:fixed!important;z-index:2147480000;width:42px!important;height:42px!important;min-height:0!important;min-width:0!important;padding:0!important;margin:0!important;border-radius:50%!important;border:2px solid #fff!important;background:#b3261e!important;color:#fff!important;font:700 20px/1 system-ui,sans-serif!important;display:flex!important;align-items:center!important;justify-content:center!important;cursor:pointer!important;box-shadow:0 3px 12px rgba(0,0,0,.4)!important}
.mhk-cx:hover{background:#8f1d17!important}.mhk-cx:focus-visible{outline:3px solid #ffb74d;outline-offset:2px}.mhk-cx-old{visibility:hidden!important}@media print{.mhk-cx{display:none!important}}`; document.head.appendChild(st); };
  const isIcon = c => /^[✕✖×]$/.test(c.textContent.trim());
  const layer = el => { if (el.tagName === "DIALOG") return el.open; if (el.nodeType !== 1 || /^(SCRIPT|STYLE|LINK)$/.test(el.tagName) || el.classList.contains("mhk-ov")) return false;
    const c = getComputedStyle(el); if (c.position !== "fixed" || c.display === "none" || c.pointerEvents === "none") return false; const r = el.getBoundingClientRect(); const D = document.documentElement;
    return r.width >= Math.min(innerWidth, D.clientWidth) - 24 && r.height >= Math.min(innerHeight, D.clientHeight) - 24; };   // a visible scrollbar makes the layer narrower than the window
  const own = el => [...el.querySelectorAll(CTRL)].filter(b => !b.classList.contains("mhk-cx") && (!b.closest("dialog") || b.closest("dialog") === el.closest("dialog")));
  function fit(el) {
    const w = open.get(el); if (!w) return; if (!el.isConnected || (el.tagName === "DIALOG" ? !el.open : getComputedStyle(el).display === "none")) { drop(el); return; }
    // the window's box: the dialog itself, a full opaque layer, or the panel inside a dimmed layer
    const bg = getComputedStyle(el).backgroundColor, solid = /^rgb\(/.test(bg), pn = el.tagName === "DIALOG" || solid ? el : [...el.children].find(x => !x.classList.contains("mhk-cx") && !/^(STYLE|SCRIPT)$/.test(x.tagName)) || el;
    const own1 = own(el), icon = own1.find(isIcon); own1.forEach(c => { if (isIcon(c) && !c.classList.contains("mhk-cx-old")) c.classList.add("mhk-cx-old"); });
    if (!icon && !w.pad && !solid) { w.pad = pn; pn.style.paddingTop = (parseFloat(getComputedStyle(pn).paddingTop) || 0) + 40 + "px"; }   // room, so it covers nothing
    if (w.b.parentNode !== el) el.appendChild(w.b);
    const r = pn.getBoundingClientRect(), rtl = document.documentElement.dir !== "ltr" && document.documentElement.dataset.lang !== "en", W = document.documentElement.clientWidth;
    w.b.style.top = Math.max(r.top, 0) + 8 + "px"; w.b.style.left = (rtl ? Math.max(r.left, 0) + 8 : Math.min(r.right, W) - 50) + "px"; w.b.style.right = "auto";
    const t = rtl ? "إغلاق" : "Close"; if (w.b.title !== t) { w.b.title = t; w.b.setAttribute("aria-label", rtl ? "إغلاق النافذة" : "Close window"); }
  }
  function drop(el) { const w = open.get(el); if (!w) return; open.delete(el); w.mo.disconnect(); if (w.ro) w.ro.disconnect(); w.b.remove(); el.querySelectorAll(".mhk-cx-old").forEach(x => x.classList.remove("mhk-cx-old")); if (w.pad) w.pad.style.paddingTop = ""; }
  const close = el => { const c = own(el)[0]; if (c) c.click(); else if (el.tagName === "DIALOG") el.close(); setTimeout(() => fit(el), 0); };
  function add(el) {
    if (open.has(el) || !layer(el) || (el.tagName !== "DIALOG" && !own(el).length)) return; css();
    const b = document.createElement("button"); b.type = "button"; b.className = "mhk-cx"; b.textContent = "✕"; b.onclick = e => { e.stopPropagation(); e.preventDefault(); close(el); };
    let q = 0; const later = () => { if (!q) q = requestAnimationFrame(() => { q = 0; fit(el); }); };
    const w = {b, mo: new MutationObserver(later)}; open.set(el, w); w.mo.observe(el, {childList: true, subtree: el.tagName !== "DIALOG", attributes: true, attributeFilter: ["open", "hidden", "class"]});
    if (window.ResizeObserver) { w.ro = new ResizeObserver(later); w.ro.observe(el); [...el.children].forEach(x => x !== b && w.ro.observe(x)); }
    el.addEventListener("scroll", later, {passive: true}); el.addEventListener("close", () => drop(el), {once: true}); fit(el); setTimeout(() => fit(el), 320);
  }
  const all = () => [...open.keys()].forEach(fit);
  window.MHKX = add;   // for a layer that is shown by a class instead of being added to the page
  const start = () => { new MutationObserver(L => { L.forEach(m => m.addedNodes.forEach(n => { if (n.nodeType === 1 && n.parentNode === document.body) add(n); })); all(); }).observe(document.body, {childList: true});
    new MutationObserver(L => L.forEach(m => { if (m.target.tagName === "DIALOG") m.target.open ? add(m.target) : drop(m.target); })).observe(document.documentElement, {subtree: true, attributes: true, attributeFilter: ["open"]});
    [...document.querySelectorAll("dialog[open]"), ...document.body.children].forEach(add); };
  addEventListener("resize", all);
  addEventListener("keydown", e => { if (e.key !== "Escape" || e.defaultPrevented) return; const L = [...open.keys()].filter(x => x.isConnected), el = L[L.length - 1]; if (el && el.tagName !== "DIALOG") setTimeout(() => { if (el.isConnected && open.has(el)) close(el); }, 0); });
  if (document.body) start(); else addEventListener("DOMContentLoaded", start);
})();
// ---------- letters from the portal's information system ----------
// welcome · promo (user → verified student / teacher) · levelup · level (what my level is and what the next one needs).
// The developer sends them from the dashboard (exam/teacher.js); the bell opens the same text by itself when a person's
// status or level goes up (assets/bell.js). p = {name, role: sub|stu|tch, app, lab, done}: minutes, minutes, experiments.
const arN = (n, one, two, few, many) => n === 1 ? one : n === 2 ? two : n >= 3 && n <= 10 ? `${n} ${few}` : `${n} ${many}`;
const hmText = (min, en) => { min = Math.max(0, Math.round(min || 0)); const h = Math.floor(min / 60), m = min % 60;
  if (en) return [h ? `${h} h` : "", m || !h ? `${m} min` : ""].filter(Boolean).join(" ");
  const M = arN(m, "دقيقة واحدة", "دقيقتان", "دقائق", "دقيقة"); return h ? arN(h, "ساعة واحدة", "ساعتان", "ساعات", "ساعة") + (m ? " و" + M : "") : m ? M : "أقل من دقيقة"; };
const LETTER_KINDS = ["welcome", "promo", "levelup", "level"];
const letterPts = p => Math.round((p.app || 0) + (p.lab || 0) + (p.read || 0) + (p.done || 0) * 30 + (p.plus || 0) * PLUS_MIN + (p.boost || 0) + (p.talk || 0));
function letterTitle(kind, p, en, tpl) {
  if (!en) return fillLetter(((tpl && tpl.t) ? tpl : LETTER_TPL[kind]).t, letterVars(p, {}));
  const lv = level(p.role, letterPts(p));
  if (kind === "welcome") return en ? "Welcome to the Electrical Engineering Hub" : "ترحيب بك في بوابة الهندسة الكهربائية";
  if (kind === "promo") return p.role === "tch" ? (en ? "Congratulations: verified teacher" : "تهنئة بتوثيق حسابك: أستاذ موثّق") : (en ? "Congratulations: verified student" : "تهنئة بتوثيق حسابك: طالب موثّق");
  if (kind === "levelup") return lv ? (en ? `Congratulations on level ${lv.n}: ${lv.en}` : `تهنئة بالمستوى ${lv.n}: ${lv.ar}`) : "";
  return en ? "Your level and how to rise" : "مستواك الحالي ومتطلبات المستوى التالي";
}
function levelLines(p, en) {
  const T = (a, e) => en ? e : a, pts = letterPts(p), lv = level(p.role, pts), L = []; if (!lv) return L;
  L.push(T(`مستواك الحالي: المستوى ${lv.n} من ${LEVELS[p.role].length} (${lv.icon} ${lv.ar}).`, `Your level now: ${lv.n} of ${LEVELS[p.role].length} (${lv.icon} ${lv.en}).`),
    T(`رصيدك: ${hmText(pts)}، ويتكوّن من:`, `Your total: ${hmText(pts, 1)}, made of:`),
    T(`• وقتك في التطبيق: ${p.app ? hmText(p.app) : "لا يوجد بعد"}`, `• time in the app: ${hmText(p.app, 1)}`),
    T(`• وقتك في المختبرات: ${p.lab ? hmText(p.lab) : "لا يوجد بعد"}`, `• time in the labs: ${hmText(p.lab, 1)}`),
    T(`• وقتك في المكتبة: ${p.read ? hmText(p.read) : "لا يوجد بعد"}`, `• time in the library: ${hmText(p.read, 1)}`),
    T(`• التجارب المنجزة: ${p.done || 0} (كل تجربة بنصف ساعة)`, `• experiments done: ${p.done || 0} (half an hour each)`),
    ...(p.plus ? [T(`• نقاط التقييم من الأساتذة: ${p.plus} (كل نقطة بساعة)`, `• evaluation points from teachers: ${p.plus} (an hour each)`)] : []), ...(p.talk ? [T(`• أسئلتك وإجاباتك لزملائك: ${hmText(p.talk)}`, `• your questions and answers to classmates: ${hmText(p.talk, 1)}`)] : []), ...(p.boost ? [T(`• ترقية بطلب من أستاذك: ${hmText(p.boost)}`, `• promotion asked by your teacher: ${hmText(p.boost, 1)}`)] : []));
  const perk = n => p.role === "stu" && PERKS[n - 1] ? PERKS[n - 1].map(x => "• " + x[en ? 1 : 0]) : [];
  if (lv.next) { const left = lv.next - pts, nx = LEVELS[p.role][lv.n], ex = Math.ceil(left / 30);
    L.push("", T(`المستوى التالي: المستوى ${lv.n + 1} (${nx[0]} ${nx[1]})، ويبدأ عند ${hmText(lv.next)}.`, `Next: level ${lv.n + 1} (${nx[0]} ${nx[2]}), from ${hmText(lv.next, 1)}.`),
      T(`المتبقي لك: ${hmText(left)}.`, `Left for you: ${hmText(left, 1)}.`), "",
      T("كيف تصل إليه:", "How to reach it:"),
      T("1. استعمل التطبيق: يُحتسب وقتك وأنت تتصفح الملازم والمحاكيات.", "1. Use the app: your time with the manuals and simulators counts."),
      T("2. اعمل في صفحات المختبرات: يُحتسب وقتها إضافةً إلى وقت التطبيق.", "2. Work on the lab pages: their time counts on top of the app time."),
      T("3. اقرأ في المكتبة: يُحتسب وقت قراءتك في كل كتاب ومصدر، ويظهر في «مكتبتي».", "3. Read in the library: your reading time in each book and source counts, and shows under “My library”."),
      T(`4. أشّر «أنجزت» على كل تجربة تُكملها فعلاً: كل تجربة تضيف نصف ساعة${ex <= 20 ? ` (أي أن ${arN(ex, "تجربة واحدة تكفي", "تجربتين تكفيان", "تجارب تكفي", "تجربة تكفي")} لبلوغ المستوى التالي)` : ""}.`,
        `4. Tick “Done” on each experiment you really finish: each adds half an hour${ex <= 20 ? ` (${ex} would be enough for the next level)` : ""}.`));
    if (lv.n + 1 === PHONE_FROM) L.push("", T("عند بلوغ المستوى 3 توثّق رقم هاتفك من «صفحتي» لتُفتح لك صلاحياته.", "At level 3 you confirm your phone number on “My page” to open its permissions."));
    const pk = perk(lv.n + 1); if (pk.length) L.push("", T("ما يضيفه لك المستوى التالي:", "What the next level adds:"), ...pk);
  } else L.push("", T("بلغت أعلى مستوى في التطبيق.", "You have reached the top level."));
  if (p.role === "tch") L.push("", T("صلاحيات التدريس كاملة من المستوى الأول. يضيف المستوى 2 طلب ترقية طالب، والمستوى 3 ترشيح الطالب المساعد، والمستوى 4 شهادة التميّز وتجربة الميزات الجديدة.", "Teaching permissions are complete from level 1. Level 2 adds asking for a student's promotion, level 3 naming a student assistant, level 4 the certificate and new features first."));
  return L;
}
// The Arabic texts are general, with {fields} filled in for each person; the developer edits them in the dashboard and may
// save his own (site config/letters: {kind: {t: title, b: body}}), used from then on by the dashboard and by the bell.
const SIGN = "مع التحية،\nنظام معلومات بوابة الهندسة الكهربائية";
const LETTER_TPL = {
  complete: {t: "بخصوص ملفك الشخصي", b: "السلام عليكم {الاسم}،\nالمطوّر يهديك تحياته، ويرحّب بك في بوابة الهندسة الكهربائية.\n\n{بيان الاستعمال}\n\n{حالة الملف}\n\n" + SIGN},
  welcome: {t: "ترحيب بك في بوابة الهندسة الكهربائية", b: "السلام عليكم {الاسم}،\nأهلاً بك في بوابة الهندسة الكهربائية. يسرّنا انضمامك إلينا.\n\nتجد في البوابة:\n• المختبرات والمحاكيات الافتراضية.\n• الملازم والمقررات والمكتبة.\n• صفحتك الشخصية التي تحفظ تقدّمك وملاحظاتك.\n\n{الخطوة التالية}\n\n{بيان المستوى}\n\n" + SIGN},
  promo: {t: "تهنئة بتوثيق حسابك: {الصفة}", b: "السلام عليكم {الاسم}،\nنهنئك ونؤكد لك أن حسابك أصبح حساب {الصفة} ومعتمد في البوابة، وظهرت عليه العلامة الزرقاء.\n\nبإمكانك الآن:\n{المتاح لك}\n\n{بيان المستوى}\n\n" + SIGN},
  levelup: {t: "تهنئة ب{المستوى}", b: "السلام عليكم {الاسم}،\nنهنئك على ارتقائك إلى {المستوى}. هذه ثمرة عملك في التطبيق والمختبرات.\n\n{مزايا المستوى}\n\n{بيان المستوى}\n\n" + SIGN},
  level: {t: "مستواك الحالي ومتطلبات المستوى التالي", b: "السلام عليكم {الاسم}،\nهذا بيان بمستواك في البوابة وما تحتاجه للانتقال إلى المستوى الأعلى.\n\n{بيان المستوى}\n\n" + SIGN}
};
const LETTER_FIELDS = {"الاسم": "اسم الشخص الأول", "الصفة": "مستخدم أو طالب موثّق أو أستاذ موثّق", "المستوى": "رقم مستواه واسمه", "بيان المستوى": "رصيده والمتبقي له وكيف يصل إلى المستوى التالي",
  "مزايا المستوى": "الجديد المتاح له في مستواه", "المتاح لك": "ما يستطيع فعله حسب صفته، مع رابط صفحته", "الخطوة التالية": "طلب التوثيق للمستخدم، أو تأكيد صفته لغيره"};
const ROLE_AR = {sub: "مستخدم", stu: "طالب موثّق", tch: "أستاذ موثّق"};
function letterVars(p, o = {}) {
  const lv = level(p.role, letterPts(p)), t = p.role === "tch", U = "https://mohammedkk.github.io", pk = p.role === "stu" && lv ? PERKS[lv.n - 1] || [] : [];
  return {"الاسم": String(p.name || "").trim().split(/\s+/)[0] || "", "الصفة": ROLE_AR[p.role] || "", "المستوى": lv ? `المستوى ${lv.n}: ${lv.ar}` : "",
    "بيان المستوى": o.lv && lv ? levelLines(p, false).join("\n") : "", "مزايا المستوى": pk.length ? "الجديد المتاح لك في هذا المستوى:\n" + pk.map(x => "• " + x[0]).join("\n") : "",
    "المتاح لك": p.role === "sub" ? "• استعمال المحاكيات المجانية وحفظ تقدّمك.\n• طلب التوثيق من «صفحتي»:\n" + U + "/account.html"
      : t ? "• إنشاء الشُّعب والمجاميع وإضافة الطلاب إليها.\n• إجراء الامتحانات الذكية وتدقيقها وإرسال الدرجات.\n• تسجيل حضور المختبر.\n• مراسلة الطلاب والأساتذة.\n\nلوحة الأستاذ:\n" + U + "/exam/teacher.html"
      : "• الانضمام إلى شُعب أساتذتك برمز الانضمام.\n• دخول الامتحانات واستلام درجاتك في كشف خاص بك.\n• متابعة سجل حضورك في المختبر.\n• مراسلة زملائك وأساتذتك.\n\nصفحتك:\n" + U + "/account.html",
    "الخطوة التالية": p.role === "sub" ? "صفتك الحالية: مستخدم. إذا كنت طالباً أو أستاذاً فأكمل ملفك واطلب التوثيق من «صفحتي»:\n" + U + "/account.html" : `صفتك الحالية: ${ROLE_AR[p.role] || ""}.`, ...(o.extra || {})};
}
const fieldsIn = t => [...String(t || "").matchAll(/\{([^{}\n]{1,40})\}/g)].map(m => m[1].trim());
const fillLetter = (t, v) => String(t || "").replace(/\{([^{}\n]{1,40})\}/g, (_, k) => v[k.trim()] ?? "").replace(/[ \t]+([،.؛:!؟])/g, "$1").replace(/[ \t]+$/gm, "").replace(/\n{3,}/g, "\n\n").trim();
function letter(kind, p, o = {}) {
  if (!o.en) return fillLetter(((o.tpl && o.tpl.b) ? o.tpl : LETTER_TPL[kind]).b, letterVars(p, {lv: kind === "level" || o.lv, extra: o.extra}));
  const en = !!o.en, T = (a, e) => en ? e : a, nm = String(p.name || "").trim().split(/\s+/)[0] || "", L = [], SITE = "https://mohammedkk.github.io";
  const lv = level(p.role, letterPts(p)), withLv = !!lv && (kind === "level" || o.lv);
  L.push(T(`السلام عليكم${nm ? " " + nm : ""}،`, `Hello${nm ? " " + nm : ""},`));
  if (kind === "welcome") { L.push(T("أهلاً بك في بوابة الهندسة الكهربائية. يسرّنا انضمامك إلينا.", "Welcome to the Electrical Engineering Hub. We are glad you joined."), "",
      T("تجد في البوابة:", "Here you will find:"), T("• المختبرات والمحاكيات الافتراضية.", "• the labs and virtual simulators,"), T("• الملازم والمقررات والمكتبة.", "• the manuals, courses and library,"), T("• صفحتك الشخصية التي تحفظ تقدّمك وملاحظاتك.", "• your own page, which keeps your progress and notes."));
    if (p.role === "sub") L.push("", T("صفتك الحالية: مستخدم. إذا كنت طالباً أو أستاذاً فأكمل ملفك واطلب التوثيق من «صفحتي»:", "Your status now: user. If you are a student or a teacher, complete your profile and ask for verification on “My page”:"), SITE + "/account.html");
    else L.push("", T(`صفتك الحالية: ${p.role === "tch" ? "أستاذ موثّق" : "طالب موثّق"}.`, `Your status now: verified ${p.role === "tch" ? "teacher" : "student"}.`)); }
  if (kind === "promo") { const t = p.role === "tch";
    L.push(T(`نهنئك ونؤكد لك أن حسابك أصبح حساب ${t ? "أستاذ موثّق" : "طالب موثّق"} ومعتمد في البوابة، وظهرت عليه العلامة الزرقاء.`, `Congratulations. We confirm that your account is now a verified ${t ? "teacher" : "student"} account, with the blue mark.`), "", T("بإمكانك الآن:", "You can now:"));
    L.push(...(t ? [T("• إنشاء الشُّعب والمجاميع وإضافة الطلاب إليها.", "• open classes and groups and add students,"), T("• إجراء الامتحانات الذكية وتدقيقها وإرسال الدرجات.", "• run smart exams, check them and send marks,"), T("• تسجيل حضور المختبر.", "• record lab attendance,"), T("• مراسلة الطلاب والأساتذة.", "• message students and teachers."), "", T("لوحة الأستاذ:", "Teacher dashboard:"), SITE + "/exam/teacher.html"]
      : [T("• الانضمام إلى شُعب أساتذتك برمز الانضمام.", "• join your teachers' classes with the join code,"), T("• دخول الامتحانات واستلام درجاتك في كشف خاص بك.", "• sit exams and get your marks in your own mark sheet,"), T("• متابعة سجل حضورك في المختبر.", "• follow your lab attendance,"), T("• مراسلة زملائك وأساتذتك.", "• message classmates and teachers."), "", T("صفحتك:", "Your page:"), SITE + "/account.html"])); }
  if (kind === "levelup" && lv) { L.push(T(`نهنئك على ارتقائك إلى المستوى ${lv.n}: ${lv.icon} ${lv.ar}. هذه ثمرة عملك في التطبيق والمختبرات.`, `Congratulations on reaching level ${lv.n}: ${lv.icon} ${lv.en}. Your work in the app and the labs earned it.`));
    const pk = p.role === "stu" ? PERKS[lv.n - 1] || [] : []; if (pk.length) L.push("", T("الجديد المتاح لك في هذا المستوى:", "New for you at this level:"), ...pk.map(x => "• " + x[en ? 1 : 0])); }
  if (withLv) L.push(...(kind === "level" ? [T("هذا بيان بمستواك في البوابة وما تحتاجه للانتقال إلى المستوى الأعلى.", "This is where you stand and what you need for the next level.")] : []), "", ...levelLines(p, en));
  L.push("", T("مع التحية،", "Regards,"), T("نظام معلومات بوابة الهندسة الكهربائية", "Information system of the Electrical Engineering Hub"));
  return L.join("\n");
}
// ---------- the one-minute sign-up and verification video ----------
// Opened from the menu (#guide), and once by itself for a new or not-yet-verified account (assets/bell.js).
function guide() {
  if (typeof document === "undefined" || document.getElementById("mhk-guide")) return;
  const d = document.createElement("div"); d.id = "mhk-guide";
  d.style.cssText = "position:fixed;inset:0;z-index:99997;background:rgba(4,16,22,.88);display:flex;align-items:center;justify-content:center;padding:12px";
  d.innerHTML = `<div style="width:min(420px,100%);max-height:100%;display:flex;flex-direction:column;gap:10px">
    <video src="/assets/video/register-guide.mp4?v=2" poster="/assets/video/register-guide.jpg?v=2" controls autoplay playsinline preload="auto" style="width:100%;max-height:calc(100vh - 90px);border-radius:16px;background:#0b4f6c;aspect-ratio:9/16"></video>
    <div style="display:flex;gap:8px;justify-content:center"><a href="/account.html" style="background:#c2571a;color:#fff;border-radius:10px;padding:10px 18px;font-weight:700;text-decoration:none">${bi("👤 صفحتي", "👤 My page")}</a>
    <button type="button" data-x style="font:inherit;background:transparent;color:#fff;border:1.5px solid #fff;border-radius:10px;padding:10px 18px;cursor:pointer">${bi("إغلاق", "Close")}</button></div></div>`;
  const close = () => { d.remove(); if (location.hash === "#guide") try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {} };
  d.onclick = e => { if (e.target === d || e.target.closest("[data-x]")) close(); };
  document.body.appendChild(d);
}
if (typeof document !== "undefined" && typeof location !== "undefined") {
  const g = () => { if (location.hash === "#guide") guide(); };
  addEventListener("hashchange", g); addEventListener("DOMContentLoaded", g); if (document.readyState !== "loading") setTimeout(g, 0);
  document.addEventListener("click", e => { const a = e.target.closest && e.target.closest('a[href="#guide"]'); if (a) { e.preventDefault(); closeAll && closeAll(); guide(); } });
}
// numbers and filters on every table of the dashboards and account pages (assets/tables.js); not on exam papers or simulators
if (typeof document !== "undefined" && /^\/(admin\.html|account\.html|team\/|teachers\/|exam\/(teacher|coordinator|section|attendance|dept|invigilator|devices|booking|me|roster)\.html)/.test(location.pathname)) { const s = document.createElement("script"); s.src = "/assets/tables.js?v=c08cf56f"; s.defer = true; document.head.append(s); }
window.SiteNav = {CREDIT, PAY_QI, simNames, PLUS_MIN, PHONE_FROM, perkN, phoneDue, phoneOk, LETTER_TPL, LETTER_FIELDS, fieldsIn, arN, hmText, letter, letterTitle, letterPts, LETTER_KINDS, MENU, html, wire, mount, closeAll, LEVELS, LEVEL_MIN, levelMins, topLevel: r => LEVELS[r] ? LEVELS[r].length : 0, level, levelBadge, usageText, SIMS, guide, PERKS, perksUpTo, myLevel, aiCap, groupCap, nameHTML, beta: () => { const m = myLevel(); return !!LEVELS[m.role] && m.n >= LEVELS[m.role].length; }};
// new features under trial carry data-beta: the top level (students 5, teachers 4) sees them first
if (typeof document !== "undefined") addEventListener("DOMContentLoaded", () => { const ml = myLevel(); if (!LEVELS[ml.role] || ml.n < LEVELS[ml.role].length) document.querySelectorAll("[data-beta]").forEach(e => { e.hidden = true; }); });
if (typeof document !== "undefined") {
  const go = () => { mountSupport(); mountHomeSupport(); const links = document.getElementById("navlinks");
    if (links) { if (!links.querySelector("[data-about]")) links.insertAdjacentHTML("beforeend", dd(MENU.find(m => m.about))); wire(links); } else mount(); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", go); else go();
  addEventListener("hashchange",mountSupport);
  updates(); presence();
  // the owner's preview goes on over pages that do not load it themselves (the hub)
  try { if (sessionStorage.getItem("mhk-viewas") && !window.MHKVIEWAS) { const s = document.createElement("script"); s.src = "/assets/viewas.js?v=1dac0f4a"; document.head.appendChild(s); } } catch (e) {}
}
})();

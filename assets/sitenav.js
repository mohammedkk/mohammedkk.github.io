/* One main menu for the whole portal: the home page, the hub (/hub/) and every inner page.
   Edit the menu ONLY here; scripts/build_pages.py copies the same links into index.html. */
(() => {
const MENU = [
  {ar: "الرئيسية", en: "Home", items: [
    ["/", "الصفحة الرئيسية", "Home page"],
    ["/#about", "عن المطور", "About the developer"],
    ["/team/#new", "➕ إنشاء مجموعة", "➕ Create a group"],
    ["/team/", "👥 مجاميع العمل المشتركة", "👥 Work groups"],
    ["/account.html#scan", "📷 مسح باركود", "📷 Scan a QR"],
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
  {ar: "ℹ️ حول التطبيق", en: "ℹ️ About", href: "#about-app", about: true}
];
const bi = (a, e) => `<span lang="ar">${a}</span><span lang="en">${e}</span>`;
const here = () => location.pathname.replace(/index\.html$/, "") + location.hash;
const isCur = h => { const u = new URL(h, location.origin), p = u.pathname.replace(/index\.html$/, ""), cur = location.pathname.replace(/index\.html$/, "");
  if (p !== cur) return false; if (!u.hash) return !location.hash || p !== "/"; return location.hash === u.hash || location.hash.startsWith(u.hash + "?"); };
// html for the items; home: true leaves out the Home and Laws menus (the home page keeps its own richer ones)
function html(home) {
  return MENU.filter(m => !(home && (m.ar === "الرئيسية" || m.laws || m.about))).map((m, i) => m.items
    ? `<div class="nsub"><button class="ddb" type="button" aria-expanded="false">${bi(m.ar, m.en)} <span aria-hidden="true">▾</span></button><div class="ddm" hidden>${m.items.map(([h, a, e]) => `<a href="${h}">${bi(a, e)}</a>`).join("")}</div></div>`
    : `<a href="${m.href}"${m.about ? " data-about" : ""}>${bi(m.ar, m.en)}</a>`).join("");
}
const CSS = `.snav{background:var(--pet,#0b4f6c);border-top:1px solid rgba(255,255,255,.14);color:#fff;position:relative;z-index:30}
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
    x.b.addEventListener("click", e => { e.stopPropagation(); const was = x.m.hidden; closeAll(); if (was) { x.m.hidden = false; place(x); x.b.setAttribute("aria-expanded", "true"); } });
    x.m.addEventListener("click", e => { if (e.target.closest("a")) close(x); });
  });
  root.addEventListener("scroll", closeAll, {passive: true});
  if (!once) { once = true;
    document.addEventListener("click", e => all().forEach(x => { if (!x.w.contains(e.target)) close(x); }));
    document.addEventListener("keydown", e => { if (e.key === "Escape") closeAll(); });
    addEventListener("resize", closeAll); addEventListener("scroll", closeAll, {passive: true}); addEventListener("hashchange", () => setTimeout(mark)); }
  mark();
}
// inner pages: a menu bar right under the page header; the hub: inside #sitenav
function mount() {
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
    <div style="display:flex;gap:8px;justify-content:center;margin-top:14px"><button type="button" id="ab-up" hidden style="font:inherit;font-weight:700;border:0;border-radius:10px;padding:8px 16px;background:#b8571f;color:#fff;cursor:pointer">🔄 ${bi("تحديث الآن", "Update now")}</button>
    <button type="button" id="ab-x" style="font:inherit;font-weight:700;border:1px solid #0b4f6c;border-radius:10px;padding:8px 16px;background:transparent;color:#0b4f6c;cursor:pointer">${bi("إغلاق", "Close")}</button></div></div>`;
  document.body.appendChild(ov);
  ov.addEventListener("click", e => { if (e.target === ov || e.target.closest("#ab-x")) ov.remove(); });
  const [run, last] = await Promise.all([runningVer(), fetch("/assets/version.json", {cache: "no-store"}).then(r => r.json()).catch(() => null)]);
  const row = (a, e, v) => `<div>${bi(a, e)}: <b>${v ? bi("الإصدار ", "Version ") + v.n : "—"}</b>${v && v.date ? ` <small style="opacity:.7">(${v.date})</small>` : ""}</div>`;
  let st;
  if (!last) st = bi("لا اتصال بالإنترنت الآن؛ لا يمكن معرفة آخر إصدار.", "Offline: cannot check the latest version.");
  else if (!run) st = bi("التطبيق يعمل من الإنترنت مباشرة (غير مثبّت أو أول فتح).", "Running straight from the web (not installed yet or first open).");
  else if (run.n >= last.n) st = `✅ ${bi("التطبيق محدّث بآخر إصدار.", "Up to date.")}`;
  else { st = `🔄 ${bi("يوجد إصدار أحدث، اضغط «تحديث الآن».", "A newer version exists; press Update now.")}`; ov.querySelector("#ab-up").hidden = false; }
  ov.querySelector("#ab-v").innerHTML = row("الإصدار على جهازك", "On this device", run) + row("آخر إصدار منشور", "Latest published", last) + `<div style="margin-top:6px;font-weight:700">${st}</div>`;
  ov.querySelector("#ab-up").onclick = async () => { try { const r = await navigator.serviceWorker.getRegistration(); if (r) await r.update(); } catch (e) {} setTimeout(() => location.reload(), 1500); };
}
if (typeof document !== "undefined") document.addEventListener("click", e => { const a = e.target.closest && e.target.closest("a[data-about]"); if (!a) return; e.preventDefault(); closeAll(); about(); });

// ---------- presence: while the app is on screen it reports "online" every 2 minutes (users/{uid}.lastSeen) ----------
// The owner's subscriber list shows a green dot for anyone seen in the last 5 minutes, else when they were last seen.
// Pages without Firebase (the hub) load it only for someone who has signed in on this device before.
const SITECFG = {apiKey: "AIzaSyDAB8jvnaWjUvURoD-__YdEizhzx_jVDSU", authDomain: "ee-hub-59690.firebaseapp.com", projectId: "ee-hub-59690"};
// ---------- simulators: the developer may lock them; a teacher asks for one inside a work group ----------
// config/sims {locked: [ids], all: bool} (site project, written only by the developer). A locked simulator opens for
// the developer, and for members of a group whose groups/{g}.sims holds its id (added when the developer approves the
// teacher's request). Until anything is locked every simulator stays open, and offline the last answer is used.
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
function simGate(fb) {
  const sim = simHere(); if (!sim) return;
  const id = sim[0], LS = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const show = why => { if (document.getElementById("mhk-lock")) return; const d = document.createElement("div"); d.id = "mhk-lock";
    d.style.cssText = "position:fixed;inset:0;z-index:99990;background:rgba(8,20,28,.92);color:#fff;display:flex;align-items:center;justify-content:center;padding:20px;text-align:center";
    d.innerHTML = `<div style="max-width:440px"><div style="font-size:52px">🔒</div><h2 style="margin:8px 0">${bi(sim[2], sim[3])}</h2>
      <p style="line-height:1.9">${why === "in" ? bi("سجّل الدخول أولاً. هذا المحاكي مقفل ويُفتح لأعضاء مجاميع العمل التي أضافه إليها أستاذها.", "Sign in first. This simulator is locked and opens for members of work groups their teacher added it to.")
        : bi("هذا المحاكي مقفل حالياً. يفتح لك حين يضيفه أستاذك إلى مجموعتكم بعد موافقة المطوّر.", "This simulator is locked. It opens once your teacher adds it to your group after the developer approves.")}</p>
      <p style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap"><a href="${why === "in" ? "/login.html?next=" + encodeURIComponent(location.pathname) : "/team/"}" style="background:#c2571a;color:#fff;padding:10px 18px;border-radius:10px;font-weight:700;text-decoration:none">${why === "in" ? bi("دخول", "Sign in") : bi("👥 مجموعاتي", "👥 My groups")}</a>
      <a href="/vlab/" style="color:#fff;padding:10px 18px;border:1.5px solid #fff;border-radius:10px;text-decoration:none">${bi("كل المختبرات", "All labs")}</a></p></div>`;
    document.body.appendChild(d); };
  const open = () => { const d = document.getElementById("mhk-lock"); if (d) d.remove(); };
  // offline or before the answer: the last one seen on this device
  if (LS("mhk-sim:" + id) === "no") show("grp");
  if (!fb) return;
  const a = firebase.auth(), d = firebase.firestore();
  a.onAuthStateChanged(async u => {
    try {
      const c = (await d.collection("config").doc("sims").get()).data() || {};
      const locked = c.all ? !(c.open || []).includes(id) : (c.locked || []).includes(id);
      if (!locked) { localStorage.setItem("mhk-sim:" + id, "ok"); return open(); }
      if (!u) return show("in");
      if (String(u.email || "").toLowerCase() === "mhmdhmazahkut@gmail.com") return open();
      const me = (await d.collection("users").doc(u.uid).get()).data() || {};
      const gs = await Promise.all((me.groups || []).slice(0, 20).map(g => d.collection("groups").doc(g).get().then(x => x.data() || {}).catch(() => ({}))));
      const ok = gs.some(g => (g.sims || []).includes(id));
      try { localStorage.setItem("mhk-sim:" + id, ok ? "ok" : "no"); } catch (e) {}
      ok ? open() : show("grp");
    } catch (e) {}
  });
}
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
  simGate(false);
  try { if (sessionStorage.getItem("mhk-viewas")) return; } catch (e) {}   // the preview writes nothing
  if (/^\/exam\/(index\.html)?$/.test(location.pathname)) return;
  const LS = {get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch (e) {} }};
  const run = () => {
    try { firebase.app(); } catch (e) { firebase.initializeApp(SITECFG); }
    if (!firebase.firestore || !firebase.auth) return;
    const a = firebase.auth(), d = firebase.firestore(); let last = 0;
    simGate(true); autoJoin(a, d);
    const beat = force => { const u = a.currentUser; if (!u || document.visibilityState !== "visible") return;
      if (!force && Date.now() - last < 110e3) return; last = Date.now();
      // the time in the app goes up by 2 minutes per beat; one beat per 2 minutes per person, whatever the open tabs
      const FV = firebase.firestore.FieldValue, prev = +LS.get("mhk-beat") || 0, add = Date.now() - prev > 115e3;
      const x = {email: u.email || "", lastSeen: FV.serverTimestamp()}; if (add) { x.usageMin = FV.increment(2); x.beatAt = FV.serverTimestamp(); LS.set("mhk-beat", String(Date.now())); }
      d.collection("users").doc(u.uid).set(x, {merge: true}).catch(() => { if (add) d.collection("users").doc(u.uid).set({email: x.email, lastSeen: FV.serverTimestamp()}, {merge: true}).catch(() => {}); });
      // work groups this person belongs to show the same online dot to the other members
      let gs = []; try { gs = JSON.parse(LS.get("mhk-groups:" + u.uid) || "[]"); } catch (e) {}
      gs.slice(0, 10).forEach(g => d.collection("groups").doc(g).collection("members").doc(u.uid).update({lastSeen: FV.serverTimestamp()}).catch(() => {})); };
    a.onAuthStateChanged(u => { LS.set("mhk-signed", u ? "1" : ""); if (u) beat(true); });
    setInterval(beat, 120e3);
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") beat(Date.now() - last > 60e3); });
  };
  const load = src => new Promise((ok, no) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
  setTimeout(() => {   // after the page's own Firebase set-up (offline storage must be switched on first)
    if (window.firebase && firebase.firestore) return run();
    if (window.firebase || (!LS.get("mhk-signed") && !simHere())) return;
    const V = "https://www.gstatic.com/firebasejs/10.12.2/";
    load(V + "firebase-app-compat.js").then(() => Promise.all([load(V + "firebase-auth-compat.js"), load(V + "firebase-firestore-compat.js")])).then(run).catch(() => {});
  }, 3000);
}

// ---------- updates reach the installed app at once ----------
// The app is the site installed from the browser: it asks for a new version every time it opens or comes back to the
// screen, and when one takes over it reloads (right after opening) or offers a one-tap refresh (if you are mid-work).
function updates() {
  if (!("serviceWorker" in navigator) || /^\/exam\/(index\.html)?$/.test(location.pathname)) return;   // never during an exam
  const sw = navigator.serviceWorker, t0 = Date.now(); let had = !!sw.controller, shown = false;
  const check = () => sw.getRegistration().then(r => r ? r.update() : sw.register("/sw.js")).catch(() => {});
  const bar = () => { if (shown) return; shown = true; const d = document.createElement("div");
    d.style.cssText = "position:fixed;inset-inline:12px;bottom:12px;z-index:9998;display:flex;gap:10px;align-items:center;justify-content:space-between;max-width:520px;margin:auto;padding:10px 14px;border-radius:12px;background:#0b4f6c;color:#fff;box-shadow:0 8px 24px rgba(0,0,0,.3);font-weight:700";
    d.innerHTML = `<span>🔄 ${bi("وصل تحديث جديد للتطبيق", "A new version of the app is ready")}</span><button type="button" style="font:inherit;font-weight:700;border:0;border-radius:8px;padding:7px 14px;background:#e48a52;color:#fff;cursor:pointer">${bi("تحديث الآن", "Update now")}</button>`;
    d.querySelector("button").onclick = () => location.reload(); document.body.appendChild(d); };
  sw.addEventListener("controllerchange", () => { if (!had) { had = true; return; }
    const busy = document.querySelector("input:focus,textarea:focus,select:focus,[contenteditable=true]:focus");
    if (Date.now() - t0 < 10000 && !busy) location.reload(); else bar(); });
  addEventListener("load", check);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") check(); });
}
// ---------- levels: students and teachers rise with their total time in the app (users/{uid}.usageMin) ----------
// 1 new (under 1 h) · 2 (1 h+) · 3 (10 h+) · 4 distinguished (40 h+). From level 2 a student may open a work group.
const LEVEL_MIN = [0, 60, 600, 2400];
const LEVELS = {
  stu: [["🌱", "طالب جديد", "New student", "#16a34a"], ["⚡", "طالب نشِط", "Active student", "#2563eb"], ["🚀", "طالب متقدّم", "Advanced student", "#7c3aed"], ["🏆", "طالب مميّز", "Distinguished student", "#c58a00"]],
  tch: [["🌱", "أستاذ جديد", "New teacher", "#16a34a"], ["⚡", "أستاذ نشِط", "Active teacher", "#2563eb"], ["🎓", "أستاذ خبير", "Expert teacher", "#7c3aed"], ["🏆", "أستاذ مميّز", "Distinguished teacher", "#c58a00"]]
};
const levelOf = min => LEVEL_MIN.reduce((l, m, i) => (min || 0) >= m ? i : l, 0);
const level = (role, min) => { const L = LEVELS[role]; if (!L) return null; const i = levelOf(min), x = L[i];
  return {n: i + 1, icon: x[0], ar: x[1], en: x[2], color: x[3], next: LEVEL_MIN[i + 1] || null, min: min || 0}; };
const usageText = min => { min = Math.round(min || 0); const h = Math.floor(min / 60), m = min % 60;
  return h ? bi(`${h} ساعة${m ? ` و${m} د` : ""}`, `${h} h${m ? ` ${m} min` : ""}`) : bi(`${m} دقيقة`, `${m} min`); };
const levelBadge = (role, min) => { const l = level(role, min); if (!l) return "";
  return `<span class="lvl" title="${l.ar}" style="display:inline-block;padding:1px 9px;border-radius:999px;font-size:.8em;font-weight:700;color:#fff;background:${l.color};white-space:nowrap">${l.icon} ${bi(l.ar, l.en)}</span>`; };
window.SiteNav = {MENU, html, wire, mount, closeAll, LEVELS, LEVEL_MIN, level, levelBadge, usageText, SIMS};
if (typeof document !== "undefined") {
  const go = () => { const links = document.getElementById("navlinks");
    if (links) { if (!links.querySelector("[data-about]")) links.insertAdjacentHTML("beforeend", `<a href="#about-app" data-about>${bi("ℹ️ حول التطبيق", "ℹ️ About")}</a>`); wire(links); } else mount(); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", go); else go();
  updates(); presence();
  // the owner's preview goes on over pages that do not load it themselves (the hub)
  try { if (sessionStorage.getItem("mhk-viewas") && !window.MHKVIEWAS) { const s = document.createElement("script"); s.src = "/assets/viewas.js?v=5dcb98a5"; document.head.appendChild(s); } } catch (e) {}
}
})();

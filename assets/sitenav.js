/* One main menu for the whole portal: the home page, the hub (/hub/) and every inner page.
   Edit the menu ONLY here; scripts/build_pages.py copies the same links into index.html. */
(() => {
const MENU = [
  {ar: "الرئيسية", en: "Home", items: [
    ["/", "الصفحة الرئيسية", "Home page"],
    ["/#about", "عن المُعِدّ", "About the editor"],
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
    ["/hub/#references", "المراجع العلمية", "Scientific references"],
    ["/library.html", "المكتبة", "Library"],
    ["/articles/", "المقالات", "Articles"],
    ["/#videos", "الفيديوهات", "Videos"]]},
  {ar: "المساعد الهندسي", en: "Engineering assistant", href: "/hub/#assistant"},
  {ar: "المشاريع", en: "Projects", href: "/hub/#projects"},
  {ar: "التدريسي", en: "Instructor", href: "/hub/#classroom"},
  {ar: "الأخبار", en: "News", items: [
    ["/hub/#news", "أخبار الكهرباء والطاقة", "Electrical & power news"],
    ["/#depts", "أخبار الأقسام", "Department news"],
    ["/#deptdir", "دليل الأقسام", "Department guide"],
    ["/#mobility", "السيارات الكهربائية والمسيّرات", "EVs and drones"],
    ["/#grants", "المنح الدراسية", "Scholarships"]]},
  {ar: "قوانين الكهرباء", en: "Laws", href: "/#laws", laws: true}
];
const bi = (a, e) => `<span lang="ar">${a}</span><span lang="en">${e}</span>`;
const here = () => location.pathname.replace(/index\.html$/, "") + location.hash;
const isCur = h => { const u = new URL(h, location.origin), p = u.pathname.replace(/index\.html$/, ""), cur = location.pathname.replace(/index\.html$/, "");
  if (p !== cur) return false; if (!u.hash) return !location.hash || p !== "/"; return location.hash === u.hash || location.hash.startsWith(u.hash + "?"); };
// html for the items; home: true leaves out the Home and Laws menus (the home page keeps its own richer ones)
function html(home) {
  return MENU.filter(m => !(home && (m.ar === "الرئيسية" || m.laws))).map((m, i) => m.items
    ? `<div class="nsub"><button class="ddb" type="button" aria-expanded="false">${bi(m.ar, m.en)} <span aria-hidden="true">▾</span></button><div class="ddm" hidden>${m.items.map(([h, a, e]) => `<a href="${h}">${bi(a, e)}</a>`).join("")}</div></div>`
    : `<a href="${m.href}">${bi(m.ar, m.en)}</a>`).join("");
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
window.SiteNav = {MENU, html, wire, mount, closeAll};
if (typeof document !== "undefined") {
  const go = () => { const links = document.getElementById("navlinks"); if (links) wire(links); else mount(); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", go); else go();
}
})();

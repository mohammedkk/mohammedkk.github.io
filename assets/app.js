/* App shell helpers for every page: service worker, install button, offline banner,
   and the "offline readiness" panel on /app.html. */
(() => {
const bi = (a, e) => `<span lang="ar">${a}</span><span lang="en">${e}</span>`;
const isStandalone = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

if ("serviceWorker" in navigator) addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));

/* offline banner */
const bar = document.createElement("div");
bar.id = "offbar"; bar.hidden = true; bar.setAttribute("role", "status");
bar.style.cssText = "position:fixed;inset-inline:0;bottom:0;z-index:60;background:#10202a;color:#fff;text-align:center;font:600 14px/1.5 'IBM Plex Sans Arabic','IBM Plex Sans',system-ui,sans-serif;padding:8px 14px";
bar.innerHTML = bi("📴 أنت دون إنترنت: المختبرات والمحاكيات والحاسبات والاختبارات تعمل، وتقدّمك يُحفظ ويُرفع عند عودة الاتصال. الفيديوهات تحتاج إنترنت.",
  "📴 You are offline: labs, simulators, calculators and quizzes still work, and your progress syncs when you reconnect. Videos need the internet.");
const net = () => { bar.hidden = navigator.onLine; };
addEventListener("online", net); addEventListener("offline", net);
document.addEventListener("DOMContentLoaded", () => { document.body.appendChild(bar); net(); });

/* install prompt (Android, Windows, macOS Chrome/Edge) */
let deferred = null;
const btns = () => document.querySelectorAll(".instb");
addEventListener("beforeinstallprompt", e => { e.preventDefault(); deferred = e; btns().forEach(b => b.hidden = false); });
addEventListener("appinstalled", () => { deferred = null; btns().forEach(b => b.hidden = true); const s = document.getElementById("inst-state"); if (s) s.innerHTML = bi("✓ تم تثبيت التطبيق.", "✓ The app is installed."); });
document.addEventListener("click", async e => {
  const b = e.target.closest(".instb"); if (!b) return;
  if (deferred) { deferred.prompt(); await deferred.userChoice.catch(() => {}); deferred = null; btns().forEach(x => x.hidden = true); }
  else location.href = "/app.html";
});

/* /app.html: install steps and offline readiness */
async function appPage() {
  const root = document.getElementById("app-root"); if (!root) return;
  const st = document.getElementById("inst-state");
  const want = new URLSearchParams(location.search).get("p");
  if (!isStandalone() && want === "ios" && !isIOS) st.innerHTML = bi("هذا رمز أجهزة آبل. افتح الرابط في Safari على iPhone أو iPad.", "This is the Apple code. Open the link in Safari on an iPhone or iPad.");
  if (!isStandalone() && want === "android" && isIOS) st.innerHTML = bi("هذا رمز أجهزة أندرويد. على iPhone اتبع الخطوات أدناه.", "This is the Android code. On iPhone, follow the steps below.");
  if (want === "ios" || isIOS) document.getElementById("ios-steps").hidden = false;
  if (st.innerHTML) {} else if (isStandalone()) st.innerHTML = bi("✓ أنت تستخدم التطبيق المثبَّت الآن.", "✓ You are using the installed app.");
  else if (isIOS) { document.getElementById("ios-steps").hidden = false; st.innerHTML = bi("على iPhone وiPad يُثبَّت التطبيق من زر المشاركة في Safari، كما في الخطوات أدناه.", "On iPhone and iPad, install from Safari's Share button as shown below."); }
  else st.innerHTML = bi("اضغط زر «ثبّت التطبيق». إذا لم يظهر، افتح قائمة المتصفح ⋮ واختر «تثبيت التطبيق» أو «الإضافة إلى الشاشة الرئيسية».", "Press “Install the app”. If it does not appear, open the browser menu ⋮ and choose “Install app” or “Add to Home screen”.");
  const list = await fetch("/assets/offline-list.json", {cache: "no-store"}).then(r => r.json()).catch(() => null);
  const out = document.getElementById("off-state"), go = document.getElementById("off-go");
  if (!list || !("caches" in window)) { out.innerHTML = bi("هذا المتصفح لا يدعم العمل دون إنترنت.", "This browser cannot work offline."); return; }
  const check = async () => { const c = await caches.open(list.cache); let n = 0; for (const u of list.urls) if (await c.match(u, {ignoreSearch: false})) n++; return n; };
  const show = n => { const t = list.urls.length, pc = Math.round(100 * n / t);
    out.innerHTML = `<div class="pw" style="margin:8px 0"><div id="offbarp" style="height:100%;width:${pc}%;background:var(--cu);transition:width .3s"></div></div>` +
      (n >= t ? bi(`✓ كل شيء محفوظ على جهازك (${t} ملفاً). يعمل الموقع دون إنترنت.`, `✓ Everything is saved on this device (${t} files). The site works offline.`)
              : bi(`محفوظ ${n} من ${t} ملفاً.`, `${n} of ${t} files saved.`));
    go.hidden = n >= t; };
  show(await check());
  go.onclick = async () => { go.disabled = true; const c = await caches.open(list.cache); let n = 0;
    for (const u of list.urls) { if (!(await c.match(u))) { try { const r = await fetch(u, {mode: u.startsWith("http") ? "cors" : "same-origin"}); if (r.ok) await c.put(u, r); } catch (x) {} } n++; show(Math.min(n, list.urls.length)); }
    show(await check()); go.disabled = false; };
}
document.addEventListener("DOMContentLoaded", appPage);
})();

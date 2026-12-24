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
addEventListener("beforeinstallprompt", e => { e.preventDefault(); deferred = e; btns().forEach(b => b.hidden = false); document.dispatchEvent(new Event("mhk-installable")); });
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
  phoneHero(want, st);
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

/* Phones (most arrive by scanning the QR code): the page opens straight on one big install button,
   the QR codes and their image downloads are hidden (a phone cannot scan its own screen), and when the
   browser cannot show the install prompt (scanner/in-app browser, Samsung Internet, already installed)
   the student gets an "open in Chrome" button or the exact menu steps for that browser. */
function phoneHero(want, st) {
  const ua = navigator.userAgent, isAndroid = /android/i.test(ua);
  if (!isAndroid && !isIOS) return;
  const $ = id => document.getElementById(id), hero = $("inst-hero"); if (!hero) return;
  const qr = $("qr-card"), pc = $("pc"); if (qr) qr.hidden = true; if (pc) pc.hidden = true;
  hero.hidden = false; const msg = $("hero-msg"), btn = $("hero-btn"), chr = $("hero-chrome"), help = $("hero-help");
  if (isStandalone()) { msg.innerHTML = bi("✓ التطبيق مثبَّت وتستخدمه الآن.", "✓ The app is installed and you are using it."); btn.hidden = true; return; }
  if (isIOS) {
    btn.hidden = true; help.hidden = false;
    // Only Safari (and, on iOS 16.4+, Chrome and Edge) can add a site to the Home Screen. A page opened by a QR scanner,
    // Instagram, Facebook, Snapchat or the Google app opens in that app's own browser, which has no such option.
    const inApp = !/Safari\//.test(ua) || /FBAN|FBAV|Instagram|Line\/|Snapchat|GSA\/|musical_ly|TikTok/i.test(ua);
    const chromeIOS = /CriOS|EdgiOS/.test(ua), url = location.origin + "/app.html?p=ios";
    const li = r => "<ol style='margin:0;padding-inline-start:22px;text-align:start;line-height:1.9'>" + r.map(([a, e]) => `<li>${bi(a, e)}</li>`).join("") + "</ol>";
    const safariSteps = li([["اضغط زر المشاركة ⬆️ أسفل الشاشة. في iOS 26: اضغط «⋯» أسفل الشاشة ثم «مشاركة».", "Tap the Share button ⬆️ at the bottom. On iOS 26: tap “⋯” at the bottom, then “Share”."],
      ["مرّر القائمة واختر «إضافة إلى الشاشة الرئيسية». إن لم تجده اضغط «عرض المزيد» أو «تعديل الإجراءات».", "Scroll and choose “Add to Home Screen”. If it is not there, tap “View More” or “Edit Actions”."],
      ["اترك «فتح كتطبيق ويب» مفعّلاً إن ظهر، ثم اضغط «إضافة».", "Leave “Open as Web App” on if shown, then tap “Add”."],
      ["تظهر أيقونة «الهندسة الكهربائية» بين تطبيقاتك. افتح التطبيق منها دائماً.", "The “Electrical Engineering” icon appears with your apps. Always open the app from it."]]);
    if (inApp) {
      msg.innerHTML = bi("هذه الصفحة مفتوحة داخل تطبيق آخر (الماسح أو إنستغرام أو غيرها)، ولا يمكن التثبيت منه. افتحها في Safari أولاً:", "This page is open inside another app (the scanner, Instagram or similar), which cannot install apps. Open it in Safari first:");
      chr.hidden = false; chr.href = "x-safari-" + url; chr.innerHTML = "🧭 " + bi("افتح في Safari", "Open in Safari");
      help.innerHTML = `<button type="button" id="ios-copy" class="tbtn" style="background:transparent;color:var(--cu);margin:6px 0 10px">📋 ${bi("نسخ الرابط", "Copy the link")}</button>`
        + `<p style="margin:0 0 6px">${bi("إن لم يفتح الزر Safari: انسخ الرابط، وافتح Safari، والصقه في شريط العنوان. أو اضغط «⋯» أو أيقونة البوصلة 🧭 في هذا التطبيق واختر «فتح في Safari». ثم:", "If the button does not open Safari: copy the link, open Safari and paste it in the address bar. Or tap “⋯” or the compass 🧭 in this app and choose “Open in Safari”. Then:")}</p>` + safariSteps;
      const cp = document.getElementById("ios-copy");
      cp.onclick = async () => { try { await navigator.clipboard.writeText(url); cp.innerHTML = "✓ " + bi("نُسخ الرابط. الصقه في Safari.", "Copied. Paste it in Safari."); } catch (e) { prompt(bi("انسخ هذا الرابط", "Copy this link").replace(/<[^>]+>/g, ""), url); } };
    } else if (chromeIOS) {
      msg.innerHTML = bi("في Chrome أو Edge على iPhone (iOS 16.4 فما بعد):", "In Chrome or Edge on iPhone (iOS 16.4 or later):");
      help.innerHTML = li([["اضغط زر المشاركة ⬆️ في شريط العنوان أعلى الشاشة.", "Tap the Share button ⬆️ in the address bar."], ["اختر «إضافة إلى الشاشة الرئيسية»، ثم «إضافة».", "Choose “Add to Home Screen”, then “Add”."]])
        + `<p style="margin:10px 0 0">${bi("إن لم يظهر الخيار فافتح الصفحة في Safari:", "If the option is missing, open the page in Safari:")} <a class="tbtn" href="x-safari-${url}" style="margin-top:6px">🧭 ${bi("افتح في Safari", "Open in Safari")}</a></p>`;
    } else {
      msg.innerHTML = bi("على iPhone وiPad يُثبَّت التطبيق من Safari:", "On iPhone and iPad the app is installed from Safari:");
      help.innerHTML = safariSteps + `<p style="margin:10px 0 0;opacity:.8">${bi("إذا كان Safari في وضع «التصفح الخاص» فأغلقه وافتح الصفحة في تبويب عادي.", "If Safari is in Private Browsing, switch to a normal tab first.")}</p>`;
    }
    return;
  }
  const chrome = /Chrome\/\d/.test(ua) && !/SamsungBrowser|EdgA|OPR\/|Firefox|; wv\)|FBAN|FBAV|Instagram|GSA\//.test(ua);
  const samsung = /SamsungBrowser/.test(ua);
  const target = location.origin + "/app.html?p=android";
  chr.href = "intent://" + location.host + "/app.html?p=android#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=" + encodeURIComponent(target) + ";end";
  const ready = () => { msg.innerHTML = bi("جاهز. اضغط الزر ثم «تثبيت».", "Ready. Press the button, then “Install”."); };
  const steps = () => {
    help.hidden = false;
    if (!chrome && !samsung) {
      chr.hidden = false;
      help.innerHTML = bi("فُتحت الصفحة داخل تطبيق الماسح أو متصفح لا يدعم التثبيت المباشر. اضغط «افتح في Chrome»، ثم اضغط زر التثبيت هناك.", "The page opened inside the scanner app or a browser that cannot install directly. Press “Open in Chrome”, then press the install button there.");
    } else if (samsung) {
      help.innerHTML = bi("في متصفح سامسونج: اضغط القائمة ☰ أسفل الشاشة، ثم «إضافة الصفحة إلى»، ثم «الشاشة الرئيسية». أو اضغط «افتح في Chrome».", "In Samsung Internet: tap the ☰ menu, then “Add page to”, then “Home screen”. Or press “Open in Chrome”.");
      chr.hidden = false;
    } else {
      help.innerHTML = bi("إن لم تظهر نافذة التثبيت: اضغط القائمة ⋮ أعلى Chrome واختر «تثبيت التطبيق» أو «الإضافة إلى الشاشة الرئيسية». إذا كان التطبيق مثبّتاً مسبقاً فستجده بين تطبيقاتك باسم «الهندسة الكهربائية».", "If no install window appears: tap the ⋮ menu at the top of Chrome and choose “Install app” or “Add to Home screen”. If the app is already installed, you will find it among your apps as “الهندسة الكهربائية”.");
    }
  };
  msg.innerHTML = bi("اضغط الزر وسيُثبَّت التطبيق مباشرة على جوالك، دون متجر ودون تنزيل أي صورة.", "Press the button and the app installs straight onto your phone, with no store and no image download.");
  if (deferred) ready(); document.addEventListener("mhk-installable", ready);
  if (!chrome) steps();
  btn.onclick = async () => {
    let t = 0; if (!deferred) { btn.disabled = true; msg.innerHTML = bi("لحظة، يجهّز المتصفح التثبيت…", "One moment, the browser is preparing the install…"); while (!deferred && t < 30) { await new Promise(r => setTimeout(r, 100)); t++; } btn.disabled = false; }
    if (deferred) { deferred.prompt(); const c = await deferred.userChoice.catch(() => null); deferred = null;
      msg.innerHTML = c && c.outcome === "accepted" ? bi("✓ يُثبَّت التطبيق الآن. ستجد أيقونته بين تطبيقاتك.", "✓ Installing now. You will find its icon among your apps.") : bi("لم يكتمل التثبيت. اضغط الزر مرة أخرى.", "Install not finished. Press the button again."); }
    else { msg.innerHTML = bi("لم يعرض المتصفح نافذة التثبيت.", "The browser did not show the install window."); steps(); }
  };
}
document.addEventListener("DOMContentLoaded", appPage);
})();

/* Shared back/forward navigation on the existing laboratory and simulator pages. */
if (/^\/(?:labs|sim|vlab)\//.test(location.pathname)) {
  const css=document.createElement("link");css.rel="stylesheet";css.href="/hub/history-nav.css";document.head.append(css);
  const catalog=document.createElement("script");catalog.src="/hub/lab-catalog.js";
  catalog.onload=catalog.onerror=()=>{const script=document.createElement("script");script.src="/hub/history-nav.js";document.head.append(script)};
  document.head.append(catalog);
}

/* The portal's one main menu (assets/sitenav.js), on every page that has the app shell. */
if (!window.SiteNav && !document.querySelector('script[src^="/assets/sitenav.js"]')) {
  const s = document.createElement("script"); s.src = "/assets/sitenav.js?v=cc782b04"; document.head.append(s);
}

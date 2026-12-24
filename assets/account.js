/* Student accounts for the lab pages: sign-in state in the top bar, login page,
   account page, per-experiment progress, private notes and public comments.
   Data lives in Cloud Firestore (project ee-hub-59690); see firestore.rules. */
(() => {
// owner alerts (assets/alerts.js): loaded on every page that has accounts; the build stamps its version
(() => { if (window.MHKA || document.querySelector('script[src^="/assets/alerts.js"]')) return; const s = document.createElement("script"); s.src = "/assets/alerts.js?v=a114a750"; s.async = true; document.head.appendChild(s); })();
// header photo, @username and the notifications bell (assets/bell.js); the build stamps its version
(() => { if (window.MHKBell || document.querySelector('script[src^="/assets/bell.js"]')) return; const s = document.createElement("script"); s.src = "/assets/bell.js?v=23b0e503"; s.async = true; document.head.appendChild(s); })();
// the engineering assistant that steps in after repeated tries (assets/helper.js); HELP reports an obstacle met on this page
(() => { if (window.MHKHelp || document.querySelector('script[src^="/assets/helper.js"]')) return; const s = document.createElement("script"); s.src = "/assets/helper.js?v=9fc2dc11"; s.async = true; document.head.appendChild(s); })();
const HELP = c => { (window.MHKHQ = window.MHKHQ || []).push([c]); };
// one sign-in for the portal and the exam system (assets/link.js); LINK resolves to it, or to null when it cannot load
const LINK = new Promise(res => { if (window.MHKLink) return res(window.MHKLink); const s = document.createElement("script"); s.src = "/assets/link.js?v=5d444c13"; s.async = true; s.onload = () => res(window.MHKLink || null); s.onerror = () => res(null); setTimeout(() => res(window.MHKLink || null), 5000); document.head.appendChild(s); });
const MHKA = (...a) => { const go = () => window.MHKA && window.MHKA.send(...a); if (window.MHKA) go(); else setTimeout(go, 1500); };
const CFG = {apiKey:"AIzaSyDAB8jvnaWjUvURoD-__YdEizhzx_jVDSU",authDomain:"ee-hub-59690.firebaseapp.com",projectId:"ee-hub-59690",storageBucket:"ee-hub-59690.firebasestorage.app",messagingSenderId:"363977167979",appId:"1:363977167979:web:00cfb423c93b0efcdd8d2e"};
const ADMINS = window.MHKV ? [] : ["mhmdhmazahkut@gmail.com"];
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const bi = (a, e) => `<span lang="ar">${a}</span><span lang="en">${e}</span>`;
const ar = () => document.documentElement.dataset.lang !== "en";
const isAdmin = u => !!u && ADMINS.includes((u.email || "").toLowerCase());
const canWrite = u => !!u && (u.emailVerified || (u.providerData || []).some(p => p.providerId === "google.com"));
const nameOf = u => u.displayName || (u.email || "").split("@")[0];


/* ---------- sign-in gate ----------
   Simulators (/vlab/…, /sim/…) open only for signed-in users.
   Other pages stay readable, but a visitor who is not signed in gets a reminder that pauses the page:
   first after NAG_FIRST seconds, then again NAG_EVERY seconds after each dismissal; the "later" button unlocks after NAG_HOLD seconds. */
const NAG_FIRST = 10, NAG_EVERY = 10, NAG_HOLD = 3;
const PATH = location.pathname;
// a simulator opened by the smart exam inside its own page (exam mode) is gated by the exam sign-in, not this one
const EXAM_FRAME = (() => { try { return window.parent !== window && /^\/vlab\/(fund|del003)\/$/.test(PATH) && /[?&]exam=1/.test(location.search) && /[?&]task=/.test(location.search)
  && window.parent.location.origin === location.origin && /^\/exam\//.test(window.parent.location.pathname); } catch (e) { return false; } })();
const SIM = /^\/(vlab|sim)\//.test(PATH) && !EXAM_FRAME;
// Scientific writing is a public learning guide. Only suppress the unsolicited reminder;
// simulator access and all account/role checks remain independent of this flag.
const NO_NAG = /^\/(login|account|admin|app)\.html$|^\/exam\//.test(PATH) || /^\/writing(?:\/index\.html|\/)?$/.test(PATH);
const loginHref0 = () => "/login.html?next=" + encodeURIComponent(location.pathname + location.search + location.hash);
function gateCss() {
  if (document.getElementById("mhk-gate-css")) return;
  const st = document.createElement("style"); st.id = "mhk-gate-css";
  st.textContent = `.mhk-ov{position:fixed;inset:0;z-index:99999;display:flex;align-items:center;justify-content:center;padding:18px;background:rgba(6,19,28,.62);backdrop-filter:blur(5px);-webkit-backdrop-filter:blur(5px);animation:mhkf .25s ease}
@keyframes mhkf{from{opacity:0}to{opacity:1}}
.mhk-card{max-width:440px;width:100%;background:#fff;color:#14202b;border-radius:18px;padding:26px 24px 20px;box-shadow:0 20px 60px rgba(0,0,0,.35);text-align:center;font:inherit;line-height:1.7}
.mhk-card h2{margin:4px 0 8px;font-size:22px}.mhk-card p{margin:0 0 16px;color:#41515e;font-size:15.5px}
.mhk-ic{font-size:44px;line-height:1}
.mhk-bt{display:flex;flex-wrap:wrap;gap:10px;justify-content:center}
.mhk-bt a,.mhk-bt button{font:inherit;font-weight:700;font-size:15px;border-radius:12px;padding:10px 18px;cursor:pointer;text-decoration:none;border:2px solid #c2571a}
.mhk-go{background:#c2571a;color:#fff!important}.mhk-lt{background:#fff;color:#c2571a}
.mhk-lt[disabled]{opacity:.5;cursor:not-allowed}
.mhk-perks{list-style:none;padding:0;margin:0 0 16px;font-size:14px;color:#2b3b47;text-align:start;display:inline-block}
html.mhk-locked body>*:not(.mhk-ov){filter:blur(6px);pointer-events:none;user-select:none}
html.mhk-locked{overflow:hidden}`;
  document.head.appendChild(st);
}
let ovEl = null;
function overlay(html) {
  gateCss(); if (!ovEl) { ovEl = document.createElement("div"); ovEl.className = "mhk-ov"; ovEl.setAttribute("role", "dialog"); ovEl.setAttribute("aria-modal", "true"); document.body.appendChild(ovEl); }
  ovEl.innerHTML = `<div class="mhk-card">${html}</div>`; return ovEl;
}
function closeOverlay() { if (ovEl) { ovEl.remove(); ovEl = null; } document.documentElement.classList.remove("mhk-locked"); }
const PERKS = `<ul class="mhk-perks"><li>✅ ${bi("المحاكيات والمختبر الافتراضي", "Simulators and the virtual lab")}</li><li>✅ ${bi("حفظ تقدّمك في التجارب ونتائج الاختبارات", "Saved progress and quiz scores")}</li><li>✅ ${bi("ملاحظاتك الخاصة والتعليقات والأسئلة", "Private notes, comments and questions")}</li></ul>`;
function lockSim(state) {
  document.documentElement.classList.add("mhk-locked");
  if (state === "wait") { overlay(`<div class="mhk-ic">⏳</div><p>${bi("جارٍ التحقق من تسجيل الدخول…", "Checking your sign-in…")}</p>`); return; }
  overlay(`<div class="mhk-ic">🔒</div><h2>${bi("المحاكاة للمسجّلين فقط", "Simulators are for signed-in users")}</h2>
    <p>${state === "nofb" ? bi("تعذّر التحقق من تسجيل الدخول. تأكد من الاتصال بالإنترنت ثم أعد تحميل الصفحة.", "Couldn't check your sign-in. Check your connection and reload the page.") : bi("سجّل دخولك مجاناً بحساب Google أو ببريدك الإلكتروني لتفتح المحاكاة. تصفّح باقي الموقع متاح دون تسجيل.", "Sign in free with Google or your email to open the simulator. The rest of the site stays open without an account.")}</p>
    ${PERKS}<div class="mhk-bt"><a class="mhk-go" href="${loginHref0()}">${bi("دخول / اشتراك", "Sign in / Join")}</a><a class="mhk-lt" href="/">${bi("الصفحة الرئيسية", "Home page")}</a></div>`);
}
let nagT = null, nagOn = false;
function nagStop() { clearTimeout(nagT); nagT = null; if (nagOn) { closeOverlay(); nagOn = false; } }
function nagSchedule(sec) { clearTimeout(nagT); nagT = setTimeout(nagShow, sec * 1000); }
function nagShow() {
  if (document.hidden) { nagSchedule(2); return; }
  nagOn = true; document.documentElement.classList.add("mhk-locked");
  const o = overlay(`<div class="mhk-ic">👋</div><h2>${bi("سجّل دخولك يا بطل", "Please sign in")}</h2>
    <p>${bi("أنت تتصفح دون تسجيل دخول. سجّل مجاناً لتحصل على:", "You're browsing without an account. Sign in free to get:")}</p>${PERKS}
    <div class="mhk-bt"><a class="mhk-go" href="${loginHref0()}">${bi("دخول / اشتراك", "Sign in / Join")}</a><button type="button" class="mhk-lt" disabled>${bi("لاحقاً", "Later")} (<b>${NAG_HOLD}</b>)</button></div>`);
  const b = o.querySelector(".mhk-lt"); let n = NAG_HOLD;
  const iv = setInterval(() => { n--; if (n > 0) { b.querySelector("b").textContent = n; } else { clearInterval(iv); b.disabled = false; b.innerHTML = bi("لاحقاً", "Later"); } }, 1000);
  b.onclick = () => { clearInterval(iv); closeOverlay(); nagOn = false; nagSchedule(NAG_EVERY); };
}
const SEEN = "mhk-signed";
const seen = () => { try { return localStorage.getItem(SEEN) === "1"; } catch (e) { return false; } };
/* ---------- simulator subscriptions ----------
   A simulator that is not open to this account (paid, locked by the developer, free hours used up, not approved yet) opens with
   credit: $1 buys SiteNav.CREDIT units (credits/{email}: bought, used), and a unit is one minute of actual work, so the credit
   has no end date. What is free for the account never uses credit. Payment and balance: /credit/. An older monthly
   subscription (subs/{email}.until) stays valid until it ends. */
const SIM_KEY = (() => { const m = PATH.match(/^\/(vlab)\/([^/]+)\//) || PATH.match(/^\/(sim)\/([^/.]+)/); return m ? m[1] + "/" + m[2] : ""; })();
const perUsd = () => (window.SiteNav && window.SiteNav.CREDIT) || 60;
const lsGet = k => { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch (e) { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
// config/sims = {paid: [keys], trial: {key: hours}}; a key is "vlab/fund", "sim/units" or a panel inside a page, "vlab/machines:nv7012"
async function simConfig() {
  let c = lsGet("mhk-simcfg") || {paid: lsGet("mhk-paid") || [], trial: {}};
  if (db && navigator.onLine) { try { const d = await db.collection("config").doc("sims").get(); c = d.exists ? {paid: d.data().paid || [], trial: d.data().trial || {}, locked: d.data().locked || [], all: !!d.data().all, open: d.data().open || []} : {paid: [], trial: {}}; lsSet("mhk-simcfg", c); } catch (e) {} }
  return c;
}
// seconds already used on a free-trial simulator: the larger of this device's count and the account's saved count
const useId = key => key.replace(/[^a-z0-9]+/gi, "-").slice(0, 20);
async function usedSec(u, key) {
  const loc = lsGet("mhk-use:" + u.uid + ":" + key) || 0; let rem = 0;
  if (db && navigator.onLine) { try { const d = await db.collection("users").doc(u.uid).collection("usage").doc(useId(key)).get({source:"server"}); rem = d.exists ? d.data().sec || 0 : 0; } catch (e) { throw e; } }
  return Math.max(loc, rem);
}
let useTimer = null;
function trackUse(u, key, used, limit) {
  if (useTimer) return;
  let sec = used, lastSave = Date.now();
  const save = () => { lsSet("mhk-use:" + u.uid + ":" + key, sec); if (db) db.collection("users").doc(u.uid).collection("usage").doc(useId(key)).set({sec, key, at: firebase.firestore.FieldValue.serverTimestamp()}).catch(() => {}); lastSave = Date.now(); };
  useTimer = setInterval(() => {
    if (document.hidden) return;                       // only time spent looking at the simulator counts
    sec += 15; lsSet("mhk-use:" + u.uid + ":" + key, sec);
    if (Date.now() - lastSave > 120000) save();
    if (sec >= limit) { save(); clearInterval(useTimer); useTimer = null; enter(u, key, {trialOver: true}); }
  }, 15000);
  addEventListener("pagehide", save);
}
// who may open a simulator:
//   the owner: all of them; an approved teacher: all of them; anyone with a paid subscription: all of them;
//   an approved student: the free ones, the free hours of a trial one, and the paid ones only with a subscription;
//   a registered visitor (no approval yet, or a request still pending): none, until approved or subscribed
// the simulator id used by work groups (assets/sitenav.js): "vlab/fund" -> "fund", "sim/circuit" -> "s-circuit"
const simId = key => key.startsWith("vlab/") ? key.slice(5).split(":")[0] : key.startsWith("sim/") ? "s-" + key.slice(4) : key;
async function groupHasSim(u, key) { return (await groupSims(u)).includes(simId(key)); }
async function groupSims(u) {
  try { const d = firebase.firestore(), me = (await d.collection("users").doc(u.uid).get({source:"server"})).data() || {};
    const gs = await Promise.all((me.groups || []).slice(0, 20).map(g => d.collection("groups").doc(g).collection("members").doc(u.uid).get({source:"server"}).then(m => m.exists ? d.collection("groups").doc(g).get({source:"server"}).then(x => x.data() || {}) : {}).catch(() => ({}))));
    return gs.flatMap(g => g.sims || []);
  } catch (e) { return []; }
}
// is this sign-in's email confirmed? Asks the server again when the device still says no (the link is often tapped in another
// browser), and renews the sign-in token when it was issued before the confirmation: the database rules read the token
async function emailOk(u) {
  const ok = () => u.emailVerified || (u.providerData || []).some(p => p.providerId === "google.com");
  if (!ok()) await u.reload().catch(() => {});
  if (!ok()) return false;
  try { const c = (await u.getIdTokenResult()).claims; if (!c.email_verified && !(c.firebase && c.firebase.sign_in_provider === "google.com")) await u.getIdToken(true); } catch (e) {}
  return true;
}
async function simAccess(u, key = SIM_KEY) {
  const a = await freeAccess(u, key);
  if (a.ok || a.need === "offline" || a.need === "ban" || !canWrite(u) || !u.email) return a;
  // not open to this account by itself: it opens with credit, once the developer has approved this simulator for the person
  // (config/pay.open = true lifts the approval: any credit opens any simulator)
  const c = await credit(u), id = simId(key), q = c.req || {}, has = (q.sims || []).includes(id);
  if (c.left > 0 && (c.open || c.sims.includes(id))) return {ok: true, credit: c};
  return {...a, left: c.left, spent: c.bought > 0 && !c.left, wait: q.status === "new" && has, no: q.status === "no" && has ? q.note || " " : "", known: !c.open && c.sims.includes(id)};
}
async function freeAccess(u, key) {
  if (!key) return {ok: true};
  if (!navigator.onLine || !db) return {ok: false, need: "offline"};
  const em = (u.email || "").toLowerCase();
  if (!em) return {ok: false, need: "sub"};
  const ver = await emailOk(u);
  const blocked = await db.collection("blocked").doc(em).get({source:"server"});
  if (blocked.exists) return {ok:false, need:"ban"};
  if (ver && OWNERS.includes(em)) return {ok: true};
  const sd = ver ? await db.collection("subs").doc(em).get({source:"server"}) : null;
  const until = sd && sd.exists && sd.data().until ? sd.data().until.toMillis() : 0;
  if (until > Date.now()) return {ok: true};
  let r = "sub";
  const eapp = examApp(), eu = eapp && await new Promise(resolve => { const stop = eapp.auth().onAuthStateChanged(u => { stop(); resolve(u); }, () => resolve(null)); });
  let known = false;
  // signing up sends two confirmation emails, one from each project; a person who tapped only the exam one has still proved
  // the address is theirs, so a role read with that sign-in counts even while this project says "not confirmed"
  if (eu && (eu.email || "").toLowerCase() === em && await emailOk(eu)) try {
    const ed = eapp.firestore();
    const [b,t,a] = await Promise.all(["blocked","teachers","approved"].map(c=>ed.collection(c).doc(em).get({source:"server"})));
    if (b.exists) return {ok:false, need:"ban"};
    r = t.exists ? "tch" : a.exists ? "stu" : "sub"; known = r !== "sub";
  } catch (e) {}   // an exam account whose email is not yet confirmed cannot read: the site copy of the role below decides
  // the site keeps a copy of every role the developer or a teacher gave (roles/{email}, staff/{email}), so a verified student
  // or teacher is recognised on any device, with or without an exam sign-in
  if (!known && ver) r = await siteRole(em).catch(() => r) || r;
  // no confirmed email in either project: say exactly that, and never offer verification or a subscription instead
  if (!ver && r !== "stu") return {ok: false, need: "mail"};
  // a teacher has no simulator by default: each one opens through a request from inside a work group, approved by the developer
  if (r === "tch") return (await groupHasSim(u, key)) ? {ok: true} : {ok: false, until, need: "tgrp"};
  if (r !== "stu") return {ok: false, until, need: r, linked: roleLinked};
  const raw = await db.collection("config").doc("sims").get({source:"server"});
  const rc = raw.data() || {}, cfg = {paid:rc.paid || [],trial:rc.trial || {},locked:rc.locked || [],all:!!rc.all,open:rc.open || []};
  // locked by the developer (config/sims.locked, or all but config/sims.open): a student opens it only through a work group it was approved for
  const sid = simId(key), lockd = cfg.all ? !(cfg.open || []).includes(sid) : (cfg.locked || []).includes(sid);
  if (lockd) return !ver ? {ok: false, need: "mail"} : (await groupHasSim(u, key)) ? {ok: true} : {ok: false, until, need: "tgrp", stu: true};
  const paid = (cfg.paid || []).includes(key), hours = (cfg.trial || {})[key];
  if (!paid && !hours) return {ok: true};
  if (hours) { const used = await usedSec(u, key), limit = hours * 3600;
    if (used < limit) return {ok: true, trial: {used, limit}};
    return {ok: false, until, trialOver: true, hours}; }
  return {ok: false, until};
}
// the email is not confirmed yet: send the link again, then check and open without signing out
function lockMail(u) {
  overlay(`<div class="mhk-ic">✉️</div><h2>${bi("بقي تأكيد بريدك الإلكتروني", "Confirm your email first")}</h2>
    <p>${bi(`المحاكيات المتاحة للطلبة الموثّقين مجانية، ولا تحتاج إلى اشتراك ولا إلى طلب توثيق جديد. يلزم فقط تأكيد أن هذا البريد لك:`, "The simulators for verified students are free: no subscription and no new verification request. Only confirm that this email is yours:")}<br><b dir="ltr">${esc(u.email || "")}</b></p>
    <p style="font-size:14px">${bi("١. اضغط «أرسل رسالة التأكيد».<br>٢. افتح بريدك، وانظر في «غير المرغوب» (Spam) أيضاً، واضغط الرابط في أحدث رسالة.<br>٣. ارجع إلى هنا واضغط «أكّدتُ بريدي».", "1. Press “Send confirmation email”.<br>2. Open your inbox (check Spam too) and tap the link in the newest message.<br>3. Come back and press “I confirmed it”.")}</p>
    <div class="mhk-bt"><button type="button" class="mhk-go" id="mhk-msend">${bi("أرسل رسالة التأكيد", "Send confirmation email")}</button><button type="button" class="mhk-go" id="mhk-mok">${bi("أكّدتُ بريدي", "I confirmed it")}</button><a class="mhk-lt" href="/">${bi("الرئيسية", "Home")}</a></div>
    <p id="mhk-mmsg" role="status" style="font-size:14px;margin:8px 0 0"></p>`);
  const say = (h, ok) => { const m = document.getElementById("mhk-mmsg"); if (m) { m.style.color = ok ? "#1f7a5a" : "#b3261e"; m.innerHTML = h; } };
  const s = document.getElementById("mhk-msend"), k = document.getElementById("mhk-mok");
  s.onclick = async () => { s.disabled = true;
    try { await u.sendEmailVerification({url: location.origin + "/account.html"}); say(bi("✅ أُرسلت. افتح أحدث رسالة في بريدك.", "✅ Sent. Open the newest message in your inbox."), true); setTimeout(() => { s.disabled = false; }, 60000); }
    catch (e) { s.disabled = false; say((e && e.code) === "auth/too-many-requests" ? bi("أُرسلت رسائل كثيرة قبل قليل. افتح أحدث رسالة في بريدك، أو انتظر بضع دقائق.", "Several emails were just sent. Open the newest one, or wait a few minutes.") : bi("تعذّر الإرسال. تأكد من الاتصال بالإنترنت.", "Could not send. Check your connection.")); } };
  k.onclick = async () => { k.disabled = true; say(bi("جارٍ التحقق…", "Checking…"), true);
    const eu = examApp() && examApp().auth().currentUser;
    if (await emailOk(u) || (eu && (eu.email || "").toLowerCase() === (u.email || "").toLowerCase() && await emailOk(eu))) { location.reload(); return; }
    k.disabled = false; say(bi("لم يصلنا التأكيد بعد. اضغط الرابط في أحدث رسالة ثم أعد المحاولة.", "Not confirmed yet. Tap the link in the newest message, then try again.")); };
}
// where the credit is topped up; from = the simulator to come back to
const payHref = () => "/credit/?from=" + encodeURIComponent(PATH + location.search) + "&sim=" + encodeURIComponent(simId(SIM_KEY)) + "#pay";
function lockPaid(u, o = {}) {
  document.documentElement.classList.add("mhk-locked");
  if (!["ban", "offline"].includes(o.need) && !o.wait && !(o.left > 0)) HELP("sim-" + (o.need || ""));
  if (o.need === "offline") HELP("sim-offline");
  if (o.need === "mail") return lockMail(u);
  const need = o.need === "offline" ? bi("يلزم اتصال بالإنترنت للتحقق من صلاحية فتح المحاكي.", "An internet connection is required to verify simulator access.")
    : o.need === "ban" ? bi("هذا الحساب محظور من المطور.", "This account is banned by the developer.")
    : o.need === "tgrp" && o.stu ? bi("يفتح لك هذا المحاكي مجاناً حين يضيفه أستاذك إلى مجموعتكم في «مجاميع العمل»، أو تطلب استخدامه برصيدك.", "This simulator opens free once your teacher adds it to your work group, or on request with your credit.")
    : o.need === "tgrp" ? bi("تُفتح المحاكيات للأستاذ بطلب من داخل مجموعة عمل باسم المختبر، وبعد موافقة المطوّر تنفتح لك ولطلبة المجموعة. ويمكنك طلب استخدامها برصيدك.", "Simulators open for teachers on request from inside a work group; once the developer approves, they open for you and the group. You can also request one with credit.")
    : o.need === "pst" || o.need === "ptc" ? bi("طلب توثيقك قيد المراجعة. تُفتح المحاكيات المجانية بعد اعتماد حسابك.", "Your request is under review. The free simulators open once your account is approved.")
    : o.need ? bi("لتفتح المحاكيات المجانية اطلب من «صفحتي» توثيق حسابك <b>طالباً</b> أو <b>أستاذاً</b>.", "To open the free simulators, ask to be verified as a <b>student</b> or <b>teacher</b> from “My page”.")
    : o.trialOver ? bi(`انتهت ساعاتك المجانية${o.hours ? ` (${o.hours})` : ""} في هذه المحاكاة.`, "Your free hours in this simulator are used up.")
    : bi("المحاكيات المجانية تبقى مفتوحة لك دون رصيد.", "The free simulators stay open to you without credit.");
  const stop = o.need === "offline" || o.need === "ban", n = perUsd();
  if (o.wait && !stop) {                                 // the request is with the developer: this page opens by itself on the answer
    overlay(`<div class="mhk-ic">⏳</div><h2>${bi("انتظر موافقة المطور", "Waiting for the developer's approval")}</h2>
      <p>${bi("وصل طلبك. يتأكد المطور من وصول المبلغ، ثم يوافق على استخدامك لهذه المحاكاة، فتنفتح هنا تلقائياً ويصلك إشعار.", "Your request was received. The developer checks the payment and approves this simulator; it then opens here by itself and you are notified.")}</p>
      <div class="mhk-bt"><a class="mhk-go" href="/credit/#balance">${bi("تفاصيل طلبي", "My request")}</a><a class="mhk-lt" href="/vlab/">${bi("كل المختبرات", "All labs")}</a></div>`);
    const off = db.collection("creditReqs").doc(u.email.toLowerCase()).onSnapshot(s => { if (s.metadata.fromCache) return; if (!s.exists || s.data().status !== "new") { off(); lsSet(K(u, "st"), null); location.reload(); } }, () => {});
    return;
  }
  const ask = o.left > 0;                                // has credit, but this simulator is not approved yet
  overlay(`<div class="mhk-ic">${stop ? "🔐" : "🔋"}</div><h2>${stop ? bi("تعذّر فتح المحاكاة", "The simulator cannot be opened") : ask ? bi(`رصيدك ${o.left} وحدة، وهذه المحاكاة تحتاج موافقة`, `You have ${o.left} units; this simulator needs approval`) : o.spent ? bi("انتهى رصيدك", "Your credit is used up") : bi("هذه المحاكاة غير مجانية", "This simulator is not free")}</h2>
    ${o.no ? `<p style="color:#b3261e">${bi("لم يوافق المطور على طلبك السابق.", "Your last request was declined.")} ${esc(o.no)}</p>` : ""}${stop ? "" : ask ? `<p>${bi("أرسل طلب استخدام هذه المحاكاة برصيدك الحالي دون دفع جديد.", "Send a request to use this simulator with your current credit, without paying again.")}</p>` : `<p>${bi(`اشحن حسابك لتكمل: <b>1$ = ${n} وحدة</b>، تكفي نحو ساعة من العمل المستمر، ولا تنتهي بتاريخ.`, `Top up to continue: <b>$1 = ${n} units</b>, enough for about an hour of continuous work, with no end date.`)}</p>`}
    <p style="font-size:14px">${need}</p>
    <div class="mhk-bt">${stop ? "" : `<a class="mhk-go" id="mhk-pay" href="${esc(payHref())}">${ask ? bi("📨 اطلب استخدام المحاكاة", "📨 Request this simulator") : bi("💳 اشحن رصيدك", "💳 Top up")}</a>`}
    ${o.need === "tgrp" ? `<a class="mhk-lt" href="/team/">${bi("👥 مجاميع العمل", "👥 Work groups")}</a>` : o.need && !stop ? `<a class="mhk-lt" href="/account.html">${bi("👤 صفحتي: طلب التوثيق", "👤 My page: ask for approval")}</a>` : ""}
    ${o.panel ? `<button type="button" class="mhk-lt" id="mhk-back">${bi("رجوع إلى الجزء المجاني", "Back to the free part")}</button>` : `<a class="mhk-lt" href="/vlab/">${bi("كل المختبرات", "All labs")}</a>`}</div>`);
  const b = document.getElementById("mhk-back"); if (b) b.onclick = closeOverlay;
}

/* ---------- credit: units bought and used (credits/{email}) ----------
   Used units wait on the device and are saved every 5 units and when the page is left, so a session costs few writes. */
const K = (u, k) => "mhk-c" + k + ":" + u.uid, pending = u => lsGet(K(u, "pend")) || 0;
async function credit(u) {
  const em = u.email.toLowerCase(), g = (c, i) => db.collection(c).doc(i).get({source: "server"}).then(s => s.data() || {});
  const [d, req, pay] = await Promise.all([g("credits", em), g("creditReqs", em), g("config", "pay").catch(() => ({}))]);
  const bought = d.bought || 0, used = Math.min(bought, (d.used || 0) + pending(u));
  const at = x => x && x.toMillis ? x.toMillis() : 0;
  lsSet("mhk-cleft", {u: u.uid, n: bought - used});     // shown in the «About» menu
  lsSet("mhk-creq:" + em, req.status === "new" ? 1 : 0);   // the bell listens for the answer only while a request waits
  const st = lsGet(K(u, "st")); if (st) lsSet(K(u, "st"), {...st, left: bought - used, bought, sims: d.sims || [], open: pay.open === true, wait: req.status === "new" ? req.sims : []});
  return {bought, used, left: bought - used, sims: d.sims || [], open: pay.open === true, req: req.status ? {...req, at: at(req.at), done: at(req.done)} : null, topAt: d.topAt ? d.topAt.toMillis() : 0};
}
let flushing = null;
function flushCredit(u) {
  if (flushing) return flushing; const n = pending(u); if (!n || !db || !navigator.onLine) return Promise.resolve();
  const ref = db.collection("credits").doc(u.email.toLowerCase());
  return flushing = db.runTransaction(async tx => { const s = await tx.get(ref); if (!s.exists) return; const d = s.data(), used = Math.min(d.bought || 0, (d.used || 0) + n);
    if (used > (d.used || 0)) tx.update(ref, {used, at: firebase.firestore.FieldValue.serverTimestamp()}); })
    .then(() => lsSet(K(u, "pend"), Math.max(0, pending(u) - n))).catch(() => {}).finally(() => { flushing = null; });
}
const M = {on: false, panel: false, timer: null, left: 0, act: 0, u: null, el: null};
["pointerdown", "pointermove", "keydown", "wheel", "touchstart"].forEach(e => addEventListener(e, () => { M.act = Date.now(); }, {passive: true, capture: true}));
const TICK = 15, IDLE = 120e3;                           // no touch, key or mouse for 2 minutes: the counting pauses
function meterPaint(paused) {
  if (!M.el) { M.el = document.createElement("a"); M.el.id = "mhk-meter"; M.el.href = "/credit/#balance"; M.el.target = "_blank";
    M.el.style.cssText = "position:fixed;bottom:10px;left:50%;transform:translateX(-50%);z-index:9991;padding:6px 14px;border-radius:20px;font:700 14px system-ui,sans-serif;color:#fff;text-decoration:none;white-space:nowrap;box-shadow:0 3px 12px rgba(0,0,0,.35)"; }
  const host = document.fullscreenElement || document.webkitFullscreenElement || document.body; if (M.el.parentNode !== host) host.appendChild(M.el);
  M.el.style.background = M.left <= 5 ? "#b3261e" : paused ? "#5b6b75" : "#0b4f6c";
  M.el.innerHTML = (paused ? "⏸️ " : "🔋 ") + bi(`الرصيد المتبقي: ${M.left} وحدة${paused ? " · العدّ متوقف" : ""}`, `${M.left} units left${paused ? " · paused" : ""}`);
}
function startMeter(u, c, panel) {
  if (M.on) return; Object.assign(M, {on: true, panel: !!panel, left: c.left, u, act: Date.now()});
  meterPaint();
  M.timer = setInterval(() => {
    const paused = document.hidden || Date.now() - M.act > IDLE; if (paused) return meterPaint(true);
    let sec = (lsGet(K(u, "sec")) || 0) + TICK;
    if (sec >= 60) { sec -= 60; lsSet(K(u, "pend"), pending(u) + 1); M.left--; lsSet("mhk-cleft", {u: u.uid, n: M.left}); const st = lsGet(K(u, "st")); if (st) lsSet(K(u, "st"), {...st, left: M.left}); if (pending(u) >= 5) flushCredit(u); }
    lsSet(K(u, "sec"), sec); meterPaint();
    if (M.left <= 0) { stopMeter(); lockPaid(u, {spent: true}); }
  }, TICK * 1000);
}
function stopMeter() { clearInterval(M.timer); M.on = false; if (M.el) M.el.remove(); if (M.u) flushCredit(M.u); }
document.addEventListener("fullscreenchange", () => { if (M.on) meterPaint(); });
document.addEventListener("visibilitychange", () => { if (document.hidden && M.on) flushCredit(M.u); });
// before the first unit is used in this visit, the person agrees to it
const askCredit = (c, panel) => new Promise(res => {
  try { if (sessionStorage.getItem("mhk-credit-ok")) return res(true); } catch (e) {}
  document.documentElement.classList.add("mhk-locked");
  const o = overlay(`<div class="mhk-ic">🔋</div><h2>${bi(`رصيدك: ${c.left} وحدة`, `Your credit: ${c.left} units`)}</h2>
    <p>${bi("هذه المحاكاة تعمل بالرصيد: وحدة واحدة لكل دقيقة عمل. يتوقف العدّ إذا تركت الصفحة أو توقفت عن العمل دقيقتين.", "This simulator runs on credit: one unit per minute of work. Counting pauses when you leave the page or stop working for two minutes.")}</p>
    <div class="mhk-bt"><button type="button" class="mhk-go" id="mhk-cgo">${bi("ابدأ العمل", "Start")}</button>${panel ? `<button type="button" class="mhk-lt" id="mhk-cno">${bi("رجوع", "Back")}</button>` : `<a class="mhk-lt" href="/vlab/">${bi("رجوع", "Back")}</a>`}</div>`);
  o.querySelector("#mhk-cgo").onclick = () => { try { sessionStorage.setItem("mhk-credit-ok", "1"); } catch (e) {} res(true); };
  const no = o.querySelector("#mhk-cno"); if (no) no.onclick = () => res(false);
});
// the free hours ended while working: go on with credit if there is any
async function enter(u, key, o) {
  const a = await simAccess(u, key).catch(() => ({ok: false}));
  if (a.ok && a.credit) { await askCredit(a.credit); closeOverlay(); startMeter(u, a.credit); } else lockPaid(u, {...o, spent: a.spent});
}
window.MHKCredit = {read: async u => { await flushCredit(u); lsSet(K(u, "st"), null); return credit(u); }, sims: simConfig,
  // a request to the developer: usd paid (0 = use the credit already there), the simulators wanted, and how to find the transfer
  send: async (u, o) => { const em = u.email.toLowerCase();
    await db.collection("creditReqs").doc(em).set({uid: u.uid, email: em, name: nameOf(u).slice(0, 80), usd: o.usd, sims: o.sims.slice(0, 30), ref: String(o.ref || "").trim().slice(0, 200), status: "new", at: firebase.firestore.FieldValue.serverTimestamp()});
    lsSet("mhk-creq:" + em, 1); lsSet(K(u, "st"), null); },
  cancel: async u => { const em = u.email.toLowerCase(); await db.collection("creditReqs").doc(em).delete(); lsSet("mhk-creq:" + em, 0); lsSet(K(u, "st"), null); }};
/* ---------- the credit button beside the simulators: on every simulator page and on the list of labs (/vlab/) ----------
   What it needs is read at most once in 10 minutes and kept on the device. */
async function creditBar(u) {
  if (!SIM || !u || !u.email || !db || !document.querySelector("main") || window.MHKV) return;
  const own = OWNERS.includes(u.email.toLowerCase()), list = PATH === "/vlab/" || PATH === "/vlab/index.html"; let s = lsGet(K(u, "st"));
  if (!own && (!s || Date.now() - s.at > 6e5 || (list && !s.gs))) {
    if (!canWrite(u) || !navigator.onLine) return;
    try { const [c, cfg, gs] = await Promise.all([credit(u), simConfig(), list ? groupSims(u) : null]); s = {at: Date.now(), left: c.left, bought: c.bought, sims: c.sims, open: c.open, wait: c.req && c.req.status === "new" ? c.req.sims : [], cfg, gs}; lsSet(K(u, "st"), s); } catch (e) { return; } }
  const old = document.getElementById("mhk-cbar"); if (old) old.remove();
  const bar = document.createElement("div"); bar.id = "mhk-cbar"; bar.style.cssText = "display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:8px 0 12px";
  const btn = (h, t, bg) => `<a href="${h}" style="display:inline-block;padding:8px 16px;border-radius:20px;font-weight:700;text-decoration:none;color:#fff;background:${bg}">${t}</a>`;
  bar.innerHTML = own ? btn("/exam/teacher.html?admin#tab=credit", bi("🛡️ حساب المطور: كل المحاكيات مفتوحة · طلبات الرصيد", "🛡️ Developer: everything is open · credit requests"), "#7a2fb8")
    : s.left > 0 ? btn("/credit/#balance", bi(`🔋 رصيدك: ${s.left} وحدة`, `🔋 You have ${s.left} units`), "#1f7a5a")
    : s.wait.length ? btn("/credit/#balance", bi("⏳ طلبك بانتظار موافقة المطور", "⏳ Your request awaits approval"), "#8a6d1f")
    : btn("/credit/#pay", bi("🪫 رصيدك: 0 وحدة · اشحن رصيدك", "🪫 Your credit: 0 units · top up"), "#5f6b73");
  const h = document.querySelector("main h1"); if (h) h.after(bar); else document.querySelector("main").prepend(bar);
  if (own || !list) return;
  for (let i = 0; i < 40 && !(window.SiteNav && window.SiteNav.SIMS); i++) await new Promise(r => setTimeout(r, 250));   // the menu file loads on its own
  const role = localStorage.getItem("mhk-role:" + u.email.toLowerCase()) || "", stu = /^"?stu"?$/.test(role), tch = /^"?tch"?$/.test(role), c = s.cfg || {};
  ((window.SiteNav && window.SiteNav.SIMS) || []).forEach(([id, href]) => document.querySelectorAll(`main a[href="${href}"]`).forEach(a => {
    if (a.querySelector(".mhk-cst")) return;
    const key = id.startsWith("s-") ? "sim/" + id.slice(2) : "vlab/" + id, lock = c.all ? !(c.open || []).includes(id) : (c.locked || []).includes(id);
    const t = s.gs.includes(id) || (stu && !lock && !(c.paid || []).includes(key)) ? bi("✅ مفتوح لك", "✅ Open") : s.left > 0 && (s.open || s.sims.includes(id)) ? bi("🔋 مفتوح برصيدك", "🔋 Open with credit")
      : s.wait.includes(id) ? bi("⏳ بانتظار الموافقة", "⏳ Awaiting approval") : !stu && !tch && !lock ? bi("🔒 مجاني للطالب الموثّق فقط", "🔒 Free for verified students only") : s.left > 0 ? bi("🔒 غير مجاني · اطلب الموافقة", "🔒 Not free · ask for approval") : bi("🔒 غير مجاني", "🔒 Not free");
    a.insertAdjacentHTML("beforeend", ` <small class="mhk-cst" style="font-weight:700;white-space:nowrap">· ${t}</small>`);
  }));
}
// activation codes: the developer gives one after a payment arrives; it adds its units to the credit, once (an older code adds months)
window.mhkRedeem = async code => {
  const u = auth.currentUser; if (!u || !u.email) throw new Error("signin");
  code = String(code || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (code.length < 10) throw new Error("bad");
  const em = u.email.toLowerCase(), now = firebase.firestore.FieldValue.serverTimestamp(), vref = db.collection("vouchers").doc(code), sref = db.collection("subs").doc(em), cref = db.collection("credits").doc(em);
  const out = {};
  await db.runTransaction(async tx => {
    const v = await tx.get(vref); if (!v.exists) throw new Error("bad"); if (v.data().usedBy) throw new Error("used");
    const units = v.data().units;
    if (units) { const s = await tx.get(cref), d = s.exists ? s.data() : {}; out.units = units;
      tx.set(cref, {bought: (d.bought || 0) + units, used: d.used || 0, code, by: "code", topAt: now, at: now}, {merge: true}); }
    else { const s = await tx.get(sref), cur = s.exists && s.data().until ? s.data().until.toMillis() : 0;
      out.until = Math.max(cur, Date.now()) + (v.data().months || 1) * 30 * 864e5;
      tx.set(sref, {until: firebase.firestore.Timestamp.fromMillis(out.until), code, by: "code", at: now}); }
    tx.update(vref, {usedBy: em, usedAt: now});
  });
  if (out.units) out.left = (await credit(u)).left;
  return out;
};
const redeemErr = e => ({signin: bi("سجّل الدخول أولاً.", "Sign in first."), bad: bi("الكود غير صحيح.", "Wrong code."), used: bi("هذا الكود مستعمل من قبل.", "This code was already used.")}[e && e.message] || bi("تعذّر التفعيل: ", "Could not activate: ") + esc((e && (e.code || e.message)) || ""));
window.mhkRedeemErr = redeemErr;

// a page with free and paid panels asks before opening a paid one: await window.mhkSimGate("vlab/machines:nv7012")
window.mhkSimGate = async key => {
  const u = await new Promise(res => { const off = auth.onAuthStateChanged(x => { off(); res(x); }); });
  if (!u) return true;                                   // the page's own sign-in gate handles visitors
  const a = await simAccess(u, key).catch(() => ({ok: false, need: "offline"}));
  if (!a.ok) lockPaid(u, {...a, panel: !a.need});
  else if (a.credit && !M.on) { if (!(await askCredit(a.credit, true))) { closeOverlay(); return false; } closeOverlay(); startMeter(u, a.credit, true); }
  return a.ok;
};
// back on the free panel of the same page: the credit stops counting
window.mhkPanelFree = () => { if (M.on && M.panel) stopMeter(); };
/* ---------- capture guard on simulators: a moving name/email watermark, and a black screen whenever a
   screenshot or recording may be starting (page hidden or out of focus, Win/Cmd key held, Print Screen,
   printing). A web page cannot block the phone's own screenshot, so the watermark names whoever shared it. */
let guardOn = false;
function simGuard(u) {
  if (guardOn || !u) return; guardOn = true;
  const css = document.createElement("style");
  css.textContent = `.mhk-wm{position:fixed;inset:0;pointer-events:none;z-index:2147483000;overflow:hidden}
.mhk-wm span{position:absolute;white-space:nowrap;font:700 15px system-ui,sans-serif;color:rgba(128,128,128,.28);transform:rotate(-24deg);user-select:none}
.mhk-shield{position:fixed;inset:0;background:#000;z-index:2147483600;display:none;align-items:center;justify-content:center;color:#888;font:600 16px system-ui,sans-serif;text-align:center;padding:20px}
html.mhk-cap .mhk-shield{display:flex}
@media print{body{visibility:hidden!important}body::after{content:"🔒";visibility:visible}}
canvas,img,svg{-webkit-user-drag:none;-webkit-touch-callout:none}`;
  document.head.appendChild(css);
  const em = u.email || "", who = `${nameOf(u)} · ${em}`;
  const wm = document.createElement("div"); wm.className = "mhk-wm"; wm.setAttribute("aria-hidden", "true");
  const sh = document.createElement("div"); sh.className = "mhk-shield";
  sh.innerHTML = bi("🔒 المحاكاة محمية من التصوير والتسجيل. ارجع إلى الصفحة لتكمل.", "🔒 The simulator is protected from screenshots and recording. Return to the page to continue.");
  const draw = () => { const t = new Date().toLocaleString("en-GB", {timeZone: "Asia/Baghdad", hour12: false}).slice(0, 17), w = innerWidth, h = innerHeight; let html = "";
    for (let y = 40; y < h + 120; y += 150) for (let x = -80; x < w + 120; x += 330) html += `<span style="left:${x + ((y / 150) % 2) * 160 + Math.random() * 30}px;top:${y}px">${esc(who)} · ${t}</span>`;
    wm.innerHTML = html; };
  const place = () => { const host = document.fullscreenElement || document.webkitFullscreenElement || document.body; host.appendChild(wm); host.appendChild(sh); };
  draw(); place(); setInterval(draw, 20000); addEventListener("resize", draw);
  document.addEventListener("fullscreenchange", place); document.addEventListener("webkitfullscreenchange", place);
  const H = document.documentElement, on = () => H.classList.add("mhk-cap");
  let offT = null; const off = (ms = 300) => { clearTimeout(offT); offT = setTimeout(() => { if (!document.hidden && document.hasFocus()) H.classList.remove("mhk-cap"); }, ms); };
  document.addEventListener("visibilitychange", () => document.hidden ? on() : off());
  addEventListener("blur", on); addEventListener("focus", () => off()); addEventListener("pagehide", on);
  addEventListener("beforeprint", on); addEventListener("afterprint", () => off(800));
  // Windows key (Win+Shift+S, Win+G, Win+Alt+R), Mac Cmd+Shift (3/4/5), Print Screen
  addEventListener("keydown", e => { if (e.key === "Meta" || e.key === "OS" || e.metaKey || e.key === "PrintScreen" || (e.ctrlKey && e.key === "p")) { on(); if (e.ctrlKey && e.key === "p") e.preventDefault(); } }, true);
  addEventListener("keyup", e => { if (e.key === "PrintScreen") { on(); try { navigator.clipboard.writeText("🔒"); } catch (x) {} off(1500); } else if (e.key === "Meta" || e.key === "OS") off(1200); }, true);
  document.addEventListener("contextmenu", e => { if (e.target.closest("canvas,svg,img,#ml,#dl,#fl,#xl,#vl,#nl,#clab,main")) e.preventDefault(); }, true);
  document.addEventListener("dragstart", e => { if (e.target.closest("canvas,svg,img")) e.preventDefault(); }, true);
  if (document.hidden || !document.hasFocus()) on();
}

/* ---------- site mark on the other pages (labs, explanations, articles): a faint repeated
   "Electrical Engineering Hub · site · channel" behind the content, so every screenshot carries it; it grows
   darker when a desktop capture key is pressed (Win/Cmd, Print Screen) and is always printed */
function siteMark() {
  if (SIM || /^\/(login|account|admin)\.html$|^\/exam\//.test(PATH) || document.querySelector(".mhk-sm")) return;
  const css = document.createElement("style");
  css.textContent = `.mhk-sm{position:fixed;inset:0;pointer-events:none;z-index:2147482000;overflow:hidden;opacity:.14;transition:opacity .15s}
.mhk-sm span{position:absolute;white-space:nowrap;font:700 14px system-ui,sans-serif;color:#7f8c95;transform:rotate(-24deg);user-select:none}
html.mhk-snap .mhk-sm{opacity:.45}@media print{.mhk-sm{opacity:.3!important}}`;
  document.head.appendChild(css);
  const el = document.createElement("div"); el.className = "mhk-sm"; el.setAttribute("aria-hidden", "true");
  const txt = "بوابة الهندسة الكهربائية · mohammedkk.github.io · YouTube @electricallab4472";
  const draw = () => { let h = ""; for (let y = 60; y < innerHeight + 160; y += 190) for (let x = -120; x < innerWidth + 200; x += 520) h += `<span style="left:${x + ((y / 190) % 2) * 250}px;top:${y}px">${txt}</span>`; el.innerHTML = h; };
  draw(); document.body.appendChild(el); addEventListener("resize", draw);
  const H = document.documentElement; let t = null;
  const pop = ms => { H.classList.add("mhk-snap"); clearTimeout(t); t = setTimeout(() => H.classList.remove("mhk-snap"), ms); };
  addEventListener("keydown", e => { if (e.key === "Meta" || e.key === "OS" || e.metaKey || e.key === "PrintScreen") pop(4000); }, true);
  addEventListener("keyup", e => { if (e.key === "PrintScreen") pop(1500); }, true);
  addEventListener("blur", () => pop(2500));
}
if (document.body) siteMark(); else document.addEventListener("DOMContentLoaded", siteMark);

function gate(u) {
  const cl = lsGet("mhk-cleft"); if (cl && (!u || cl.u !== u.uid)) try { localStorage.removeItem("mhk-cleft"); } catch (e) {}
  try { if (u) localStorage.setItem(SEEN, "1"); else if (navigator.onLine) localStorage.removeItem(SEEN); } catch (e) {}
  if (SIM) { if (!u) { lockSim("out"); return; }
    creditBar(u).catch(() => {});
    simAccess(u).then(async a => { if (!a.ok) return lockPaid(u, a); if (a.credit) { await askCredit(a.credit); startMeter(u, a.credit); } closeOverlay(); if (SIM_KEY) HELP("ok:sim"); if (!OWNERS.includes((u.email || "").toLowerCase()) || /[?&]guard=1/.test(location.search)) simGuard(u); if (a.trial) trackUse(u, SIM_KEY, a.trial.used, a.trial.limit); }).catch(() => lockSim("nofb")); return; }
  if (NO_NAG) return;
  if (u) nagStop(); else if (!nagT && !nagOn) nagSchedule(NAG_FIRST);
}

/* ---------- full-screen button on every simulator (same idea as the networks lab ⛶ button) ---------- */
function simFull() {
  if (!SIM || document.getElementById("nlFull") || document.getElementById("clab")) return;   // networks and comms labs have their own
  const root = document.querySelector("#ml, #dl, #fl, #xl, #vl") || document.querySelector("main"); if (!root || root.querySelector(".mhk-fsb")) return;
  gateCss();
  const st = document.createElement("style");
  st.textContent = `.mhk-fsb{position:sticky;top:6px;z-index:50;float:inline-end;margin:0 0 6px 8px;font:inherit;font-size:14px;font-weight:700;min-height:36px;padding:0 14px;border-radius:10px;border:1px solid #1f4a60;background:#0f2633;color:#cfeaf5;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.25)}
.mhk-fsb:hover{background:#174055}
.mhk-fs{background:var(--bg,#fff);overflow:auto;padding:10px 12px;width:100vw;max-width:none!important;margin:0!important;box-sizing:border-box}
.mhk-fsx{position:fixed!important;inset:0;z-index:9990;height:100vh;height:100dvh}
.mhk-fs #mpanel,.mhk-fs #dpanel,.mhk-fs .mstage>svg{max-height:calc(100vh - 150px);max-height:calc(100dvh - 150px);width:100%;}
html.mhk-fsx-on{overflow:hidden}`;
  document.head.appendChild(st);
  const b = document.createElement("button"); b.type = "button"; b.className = "mhk-fsb"; root.insertBefore(b, root.firstChild);
  const isFs = () => document.fullscreenElement === root || document.webkitFullscreenElement === root || root.classList.contains("mhk-fsx");
  const paint = () => { const on = isFs(); root.classList.toggle("mhk-fs", on); b.innerHTML = on ? "✕ " + bi("خروج من ملء الشاشة", "Exit full screen") : "⛶ " + bi("ملء الشاشة", "Full screen"); };
  b.onclick = () => {
    if (isFs()) { if (root.classList.contains("mhk-fsx")) { root.classList.remove("mhk-fsx"); document.documentElement.classList.remove("mhk-fsx-on"); } else (document.exitFullscreen || document.webkitExitFullscreen).call(document); paint(); return; }
    const req = root.requestFullscreen || root.webkitRequestFullscreen;
    if (req) Promise.resolve(req.call(root)).then(() => { try { screen.orientation && screen.orientation.lock && screen.orientation.lock("landscape").catch(() => {}); } catch (e) {} }).catch(() => { root.classList.add("mhk-fsx"); document.documentElement.classList.add("mhk-fsx-on"); paint(); });
    else { root.classList.add("mhk-fsx"); document.documentElement.classList.add("mhk-fsx-on"); }   // iPhone: no Fullscreen API on page elements
    paint();
  };
  document.addEventListener("fullscreenchange", paint); document.addEventListener("webkitfullscreenchange", paint);
  document.addEventListener("keydown", e => { if (e.key === "Escape" && root.classList.contains("mhk-fsx")) b.click(); });
  paint();
}
if (SIM) { if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", simFull); else simFull(); }
// offline with no answer from the sign-in library: a device that was signed in before keeps its simulators
if (SIM) setTimeout(() => { if (!window.__mhkGateDone) lockSim("nofb"); }, navigator.onLine ? 12000 : 1500);
if (SIM) { if (document.body) lockSim("wait"); else document.addEventListener("DOMContentLoaded", () => { if (!window.__mhkGateDone) lockSim("wait"); }); }

if (!window.firebase) { if (SIM) { const f = () => { lockSim("nofb"); }; if (document.body) f(); else document.addEventListener("DOMContentLoaded", f); } return; }
try { firebase.app(); } catch (e) { firebase.initializeApp(CFG); }
  // App Check monitoring: enable the registered site app without enforcing Firestore/Auth yet.
  // Keep ordinary login working if the network or reCAPTCHA is unavailable.
  (() => {
    if (window.MHKAppCheckLoading) return; window.MHKAppCheckLoading = true;
    const init = () => { try { firebase.appCheck().activate(new firebase.appCheck.ReCaptchaEnterpriseProvider("6Lfey04uAAAAACU0aT-YsXnNDorLRRINlH2iUuBY"), true); } catch (_) {} };
    if (firebase.appCheck) return init();
    const match = [...document.scripts].map(s => s.src.match(/^https:\/\/www\.gstatic\.com\/firebasejs\/([\d.]+)\/firebase-app-compat\.js$/)).find(Boolean);
    if (!match) return;
    const script = document.createElement("script"); script.src = "https://www.gstatic.com/firebasejs/" + match[1] + "/firebase-app-check-compat.js"; script.onload = init; script.async = true; document.head.appendChild(script);
  })();
const auth = firebase.auth(); auth.useDeviceLanguage();
const db = firebase.firestore ? firebase.firestore() : null;
// The database keeps its copy on personal devices only (assets/db.js); on shared lab computers it uses memory only.
const trustedDevice = () => { try { return localStorage.getItem("mhk-trusted-device") === "1"; } catch (_) { return false; } };
const authPersistence = () => trustedDevice() ? firebase.auth.Auth.Persistence.LOCAL : firebase.auth.Auth.Persistence.SESSION;
async function logoutAll() {
  try { const ea = examApp(); if (ea) await ea.auth().signOut(); } catch (_) {}
  await auth.signOut();
  // Never delete unsent exam drafts or offline exam records; they require explicit backup/export.
  try {
    Object.keys(localStorage).filter(k => /^mhk-(prof|marks|cls-html|appr|me|gwait|role|sub|pname|groups|ph|lvl|parts)(:|$)/.test(k)
      || k.startsWith("exam-me") || k.startsWith("exam-adm:")).forEach(k => localStorage.removeItem(k));
    localStorage.removeItem("mhk-signed");
    Object.keys(sessionStorage).filter(k => /^mhk-(prof|marks|cls-html|appr|me|gwait|role|sub|pname|groups|ph|lvl|parts)(:|$)/.test(k)
      || k.startsWith("exam-me") || k.startsWith("exam-adm:")).forEach(k => sessionStorage.removeItem(k));
  } catch (_) {}
}
window.MHKSecurity = {trustedDevice, authPersistence, logoutAll};
const TS = () => firebase.firestore.FieldValue.serverTimestamp();

const ERR = {
  "auth/invalid-email": ["البريد الإلكتروني غير صحيح.", "That email address is not valid."],
  "auth/missing-password": ["اكتب كلمة السر.", "Type your password."],
  "auth/weak-password": ["كلمة السر قصيرة: 6 أحرف على الأقل.", "Password must be at least 6 characters."],
  "auth/email-already-in-use": ["هذا البريد مسجّل مسبقاً. استخدم «تسجيل الدخول».", "This email already has an account. Use Sign in."],
  "auth/invalid-credential": ["البريد أو كلمة السر غير صحيحة.", "Wrong email or password."],
  "auth/wrong-password": ["كلمة السر غير صحيحة.", "Wrong password."],
  "auth/user-not-found": ["لا يوجد حساب بهذا البريد.", "No account with this email."],
  "auth/too-many-requests": ["محاولات كثيرة. انتظر قليلاً ثم حاول.", "Too many attempts. Wait a little and try again."],
  "auth/popup-closed-by-user": ["أُغلقت نافذة الدخول قبل الإكمال.", "The sign-in window was closed."],
  "auth/unauthorized-domain": ["هذا العنوان غير مسموح له بتسجيل الدخول.", "This address isn't allowed to sign in."],
  "auth/user-disabled": ["هذا الحساب موقوف.", "This account is disabled."],
  "auth/network-request-failed": ["تحقق من اتصال الإنترنت.", "Check your internet connection."],
  "permission-denied": ["لا تملك صلاحية لهذا الإجراء. تأكد من تأكيد بريدك.", "You don't have permission. Make sure your email is verified."],
  "unavailable": ["الخدمة غير متاحة الآن. حاول بعد قليل.", "The service is unavailable right now. Try again shortly."],
};
const errMsg = x => { if (x && x.code) HELP("err:" + x.code); const m = ERR[x && x.code]; return m ? bi(m[0], m[1]) : bi("حدث خطأ: ", "Error: ") + esc(x && (x.code || x.message)); };
const nextUrl = () => { const n = new URLSearchParams(location.search).get("next"); return n && n.startsWith("/") && !n.startsWith("//") ? n : "/account.html"; };
const loginHref = () => "/login.html?next=" + encodeURIComponent(location.pathname + location.hash);

/* ---------- top bar ---------- */
const acc = $("acc");
// the account's current role (owner, teacher, student, pending, banned or subscriber), read from the exam project
const OWNERS = window.MHKV ? [] : ["mhmdhmazahkut@gmail.com"];
const ROLES = {own: ["المطور", "Developer", "#7a2fb8"], crd: ["مقرر القسم", "Coordinator", "#9a5b00"], head: ["رئيس القسم", "Head of department", "#7a3b12"], tch: ["أستاذ موثّق", "Verified teacher", "#1f57c8"], stu: ["طالب موثّق", "Verified student", "#1f7a5a"], pst: ["طالب · قيد الموافقة", "Student · pending", "#8a6d1f"],
  ptc: ["تدريسي · قيد الموافقة", "Staff · pending", "#8a6d1f"], ban: ["محظور", "Banned", "#b3261e"], sub: ["مستخدم", "User", "#5f6b73"]};
const VCHECK = '<svg viewBox="0 0 24 24" width="1.05em" height="1.05em" aria-label="verified" style="vertical-align:-.16em;margin-inline-end:3px"><path fill="#1d9bf0" d="M22.25 12c0-1.43-.88-2.67-2.19-3.34.46-1.39.2-2.9-.81-3.91s-2.52-1.27-3.91-.81c-.66-1.31-1.91-2.19-3.34-2.19s-2.67.88-3.33 2.19c-1.4-.46-2.91-.2-3.92.81s-1.26 2.52-.8 3.91C2.63 9.33 1.75 10.57 1.75 12s.88 2.67 2.19 3.34c-.46 1.39-.2 2.9.81 3.91s2.52 1.26 3.91.81c.66 1.31 1.91 2.19 3.34 2.19s2.68-.88 3.34-2.19c1.39.46 2.9.2 3.91-.81s1.27-2.52.81-3.91c1.31-.67 2.19-1.91 2.19-3.34z"/><path fill="#fff" d="M10.54 16.2 6.8 12.46l1.41-1.41 2.26 2.26 4.83-5.3 1.48 1.35z"/></svg>';
const crdMine = () => { try { const u = firebase.auth().currentUser; return !!u && +localStorage.getItem("mhk-crd:" + (u.email || "").toLowerCase()) > 0; } catch (e) { return false; } };   // the coordinator's level, kept by assets/bell.js
const headMine = () => { try { return JSON.parse(localStorage.getItem("mhk-post:" + (firebase.auth().currentUser.email || "").toLowerCase()) || "{}").k === "head"; } catch (e) { return false; } };
const roleBadge = r => { if (r === "tch" && crdMine()) r = "crd"; else if (r === "tch" && headMine()) r = "head"; if (!r || r === "sub" || !ROLES[r]) return ""; const x = ROLES[r]; return (/^(own|head|crd|tch|stu)$/.test(r) ? VCHECK : "") + `<span class="rbadge" style="display:inline-block;margin-inline-start:6px;padding:1px 8px;border-radius:999px;font-size:.78em;font-weight:700;color:#fff;background:${x[2]}">${bi(x[0], x[1])}</span>`; };
const roleKey = u => "mhk-role:" + (u.email || "").toLowerCase();
// the exam project (exam-test2026) keeps roles, requests and marks; its sign-in uses the same email
function examApp() { try { return firebase.app("exam"); } catch (e) { try { return firebase.initializeApp({apiKey: "AIzaSyC3b99ygVIeJUlly9amj1MCodZhj5eA4iA", authDomain: "exam-test2026.firebaseapp.com", projectId: "exam-test2026", storageBucket: "exam-test2026.firebasestorage.app", messagingSenderId: "150655928165", appId: "1:150655928165:web:cfb84e17d973b42aac038c"}, "exam"); } catch (x) { return null; } } }
// one password for both: after an email sign-in or sign-up here, the exam account with the same email and password
// is signed in too (made on the first time, with its own confirmation email), so "My profile" never asks again
async function linkExam(em, pw) {
  const ea = examApp(); if (!ea || !pw) return;
  const a = ea.auth();
  await a.setPersistence(authPersistence());
  try { await a.signInWithEmailAndPassword(em, pw); return; }
  catch (e) { if (!/invalid-credential|user-not-found|invalid-login/.test((e && e.code) || "")) return; }
  // one confirmation email only, the portal's: the exam account is confirmed from it (assets/link.js). The exam project writes to
  // the person itself only while that service is not set up
  const L = await LINK, one = !!L && await L.on();
  try { const c = await a.createUserWithEmailAndPassword(em, pw); if (!one) await c.user.sendEmailVerification({url: location.origin + "/account.html"}).catch(() => {}); } catch (e) {}
}
// Google: the same Google access token signs in the exam account too, so the person has one sign-in and a profile page from the start
async function linkExamGoogle(c) {
  try { const t = c && c.credential && c.credential.accessToken, ea = examApp(); if (!t || !ea || c.credential.providerId !== "google.com") return;
    await ea.auth().setPersistence(authPersistence()); const r = await ea.auth().signInWithCredential(firebase.auth.GoogleAuthProvider.credential(null, t));
    if ((r.user.email || "").toLowerCase() !== (c.user.email || "").toLowerCase()) await ea.auth().signOut(); } catch (e) {}
}
const linkExamGoogleSoon = c => Promise.race([linkExamGoogle(c), new Promise(r => setTimeout(r, 6000))]);
const linkExamSoon = (em, pw) => Promise.race([linkExam(em, pw).catch(() => {}), new Promise(r => setTimeout(r, 6000))]);
const sha256hex = async t => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t))), b => b.toString(16).padStart(2, "0")).join("");
async function publicRole(ea, em) { const d = await ea.firestore().collection("roleOf").doc(await sha256hex(em)).get(); return d.exists ? d.data().r || "" : ""; }
window.MHKRole = {sha: sha256hex, publicRole};
let roleLinked = false;
async function siteRole(em) {
  if (!db || !em) return "";
  const [st, ro] = await Promise.all([db.collection("staff").doc(em).get({source: "server"}), db.collection("roles").doc(em).get({source: "server"})]);
  return st.exists ? "tch" : ro.exists && /^(stu|tch)$/.test(ro.data().r) ? ro.data().r : "";
}
async function roleOf(u) {
  const em = (u.email || "").toLowerCase();
  if (OWNERS.includes(em)) return "own";
  const ea = examApp(); if (!ea) return "sub";
  const eu = await new Promise(res => { const off = ea.auth().onAuthStateChanged(x => { off(); res(x); }, () => res(null)); });
  roleLinked = !!eu && (eu.email || "").toLowerCase() === em;
  if (!roleLinked || !navigator.onLine) {
    // no exam sign-in on this device yet: the public role card (exam project roleOf/{sha256(email)}, role only) says
    // whether this person is a verified student or teacher; offline, the last role seen on this device
    if (navigator.onLine) try { const r = await siteRole(em); if (r) { try { localStorage.setItem("mhk-role:" + em, r); } catch (e) {} return r; } } catch (e) {}
    if (navigator.onLine) try { const r = await publicRole(ea, em); if (r) { try { localStorage.setItem("mhk-role:" + em, r); } catch (e) {} return r; } } catch (e) {}
    try { const c = localStorage.getItem("mhk-role:" + em); if (c && c !== "own") return c; } catch (e) {} return "sub"; }   // no exam sign-in here yet: the last role seen on this device
  // a read that fails (no internet, or lab Wi-Fi with no internet) throws: the caller keeps the role saved on this device
  const d = ea.firestore(), g = c => d.collection(c).doc(em).get().then(x => x.exists ? x.data() : null);
  let bl, tc, ap, sr, tr;
  try { [bl, tc, ap, sr, tr] = await Promise.all([g("blocked"), g("teachers"), g("approved"), g("studentRequests"), g("teacherRequests")]); }
  catch (e) { if (!navigator.onLine) throw e; const r = await siteRole(em).catch(() => ""); return r || "sub"; }   // exam account not confirmed yet: the site copy
  if (bl) MHKA("banned", location.pathname);
  if (!tc && !ap) { const r = await siteRole(em).catch(() => ""); if (r) return r; }
  return bl ? "ban" : tc ? "tch" : ap ? "stu" : (tr && tr.status === "pending") ? "ptc" : (sr && sr.status === "pending") ? "pst" : "sub";
}
// the badge beside the name follows the role on record, also when this device showed none until now
const showRole = r => { const b = acc && acc.querySelector('a[href$="#role"]'); if (b) b.innerHTML = roleBadge(r); };
addEventListener("mhk-role", e => showRole(e.detail));
const drawBar = u => {
  if (!acc) return;
  let cached = "sub"; try { if (u) cached = localStorage.getItem(roleKey(u)) || (OWNERS.includes((u.email || "").toLowerCase()) ? "own" : "sub"); } catch (e) {}
  acc.innerHTML = u
    ? `<a href="/account.html" class="accb" title="${esc(nameOf(u))}">👤 <bdi>${esc(shortName(u))}</bdi></a><a href="/account.html#role" title="صفتك الحالية · Your current role">${roleBadge(cached)}</a>`
    : `<a href="${loginHref()}" class="accb">${bi("دخول / اشتراك", "Sign in / Join")}</a>`;
  if (u) roleOf(u).then(r => { try { localStorage.setItem(roleKey(u), r); } catch (e) {} showRole(r); }).catch(() => {});
};

/* ---------- optional phone check ----------
   Email stays the required way in; confirming a phone number is optional, at sign-up or later from "My page".
   SMS: Firebase sends a code and links the number to the account (Phone provider must be on in Firebase Authentication).
   WhatsApp: the person sends a 6-digit code from that number to the owner's WhatsApp; the owner confirms it in admin.html.
   Saved in phones/{uid} (see firestore.rules). */
const OWNER_WA = "9647809908166";
// the WhatsApp text: code and email for the owner to check, and a link that opens this very request in his dashboard
const waMsg = (code, em, uid) => `توثيق حسابي في بوابة الهندسة الكهربائية\nالرمز: ${code}\nالبريد: ${em || ""}`;
const normPhone = s => { let d = String(s || "").replace(/[^\d+]/g, "");
  if (d.startsWith("00")) d = "+" + d.slice(2);
  if (/^0?7\d{9}$/.test(d)) d = "+964" + d.replace(/^0/, "");   // Iraqi mobile written locally: 07XX XXX XXXX
  else if (/^964\d{8,12}$/.test(d)) d = "+" + d;
  return /^\+\d{8,15}$/.test(d) ? d : ""; };
const isCall = c => /^9/.test(String(c || ""));   // a code that starts with 9: the person asked for a phone call instead of WhatsApp
const smsOff = x => /billing-not-enabled|operation-not-allowed|quota/.test((x && x.code) || "");
const PH_ERR = {"auth/billing-not-enabled": ["خدمة رسائل SMS غير مفعّلة في الموقع حالياً، والخلل ليس من رقمك. وثّق رقمك عبر واتساب أو بمكالمة هاتفية.", "SMS isn't switched on for this site yet; nothing is wrong with your number. Use WhatsApp or a phone call."],
  "auth/invalid-phone-number": ["الرقم غير صحيح. اكتبه مثل 07801234567 أو بالصيغة الدولية ‎+9647801234567.", "That number isn't valid. Write it like 07801234567 or +9647801234567."],
  "auth/operation-not-allowed": ["رسائل SMS متاحة للأرقام العراقية فقط. لرقم من بلد آخر استخدم واتساب أو مكالمة هاتفية.", "SMS works for Iraqi numbers only. For a number from another country, use WhatsApp or a phone call."],
  "auth/too-many-requests": ["محاولات كثيرة. انتظر قليلاً أو استخدم واتساب.", "Too many tries. Wait a while or use WhatsApp."],
  "auth/quota-exceeded": ["وصلنا حدّ رسائل SMS لهذا اليوم. استخدم واتساب أو مكالمة هاتفية.", "Today's SMS limit is reached. Use WhatsApp."],
  "auth/credential-already-in-use": ["هذا الرقم موثَّق لحساب آخر.", "This number is already confirmed on another account."],
  "auth/account-exists-with-different-credential": ["هذا الرقم موثَّق لحساب آخر.", "This number is already confirmed on another account."],
  "auth/invalid-verification-code": ["الرمز غير صحيح. تأكد منه وأعد المحاولة.", "Wrong code. Check it and try again."],
  "auth/code-expired": ["انتهت صلاحية الرمز. اطلب رمزاً جديداً.", "The code expired. Ask for a new one."],
  "auth/requires-recent-login": ["لأمانك، سجّل الخروج ثم ادخل مرة أخرى وأعد المحاولة.", "For your safety, sign out, sign in again and retry."]};
const phErr = x => { const m = PH_ERR[x && x.code]; return m ? bi(m[0], m[1]) : errMsg(x); };
const callNote = (p, code) => `<p class="msg ok" style="margin:10px 0 6px">📞 ${bi(`سيتصل بك المطور على الرقم <bdi dir="ltr">${esc(p)}</bdi> ويسألك عن هذا الرمز: <b><bdi dir="ltr" style="font-size:1.3em">${esc(code)}</bdi></b>. احتفظ به ولا تعطه لغيره. يبقى الرمز ظاهراً في «صفحتي».`, `The developer will call <bdi>${esc(p)}</bdi> and ask for this code: <b><bdi style="font-size:1.3em">${esc(code)}</bdi></b>. Keep it to yourself; it stays on “My page”.`)}</p>`;
// panel: host element, user, {phone: prefilled number, skip: label of the skip button or null, done: called after success or skip}
function phonePanel(host, u, o = {}) {
  host.hidden = false;
  host.innerHTML = `<div class="phv">
<h2 style="margin:0 0 4px;font-size:21px">📱 ${bi("توثيق الحساب برقم الهاتف", "Confirm your account with a phone number")}</h2>
<p class="sub" style="margin:0 0 10px">${bi("يبقى الدخول بالبريد الإلكتروني. لتوثيق رقمك اختر رسالة SMS أو واتساب أو مكالمة هاتفية.", "An optional step that makes your account more trusted. Email stays required and is how you sign in. Choose SMS, WhatsApp or a phone call.")}</p>
<form class="lfm" novalidate onsubmit="return false">
<label for="ph-n">${bi("رقم الهاتف", "Phone number")}</label><input id="ph-n" type="tel" autocomplete="tel" inputmode="tel" maxlength="20" dir="ltr" placeholder="07XX XXX XXXX">
<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:4px"><button class="tbtn" type="button" id="ph-sms" style="justify-content:center">📩 ${bi("رمز برسالة SMS", "Code by SMS")}</button><button class="tbtn" type="button" id="ph-wa" style="justify-content:center;background:#1f8a4c;border-color:#1f8a4c">🟢 ${bi("عبر واتساب", "Via WhatsApp")}</button><button class="tbtn ghost" type="button" id="ph-call" style="justify-content:center;grid-column:1/-1">📞 ${bi("ليس لدي واتساب: توثيق بمكالمة هاتفية", "No WhatsApp: confirm by a phone call")}</button></div>
<div id="ph-cw" hidden><label for="ph-c">${bi("اكتب الرمز المكوّن من 6 أرقام الذي وصلك", "Type the 6-digit code you received")}</label><input id="ph-c" inputmode="numeric" autocomplete="one-time-code" maxlength="6" dir="ltr"><button class="tbtn" type="button" id="ph-ok" style="justify-content:center">${bi("تأكيد الرمز", "Confirm code")}</button></div>
</form>
<div id="ph-wbox" hidden></div>
<div id="ph-rc"></div>
<p id="ph-msg" role="status" style="margin:10px 0 0;font-weight:700"></p>
${o.skip ? `<button class="lnk" type="button" id="ph-skip">${o.skip}</button>` : ""}</div>`;
  const q = id => host.querySelector("#" + id), say = (h, ok) => { const m = q("ph-msg"); m.innerHTML = h || ""; m.style.color = ok ? "var(--pet)" : "var(--cu)"; };
  if (o.phone) q("ph-n").value = o.phone;
  let rv = null, conf = null;
  const resetRv = () => { try { rv && rv.clear(); } catch (e) {} rv = null; q("ph-rc").innerHTML = ""; };
  const num = () => { const p = normPhone(q("ph-n").value); if (!p) say(phErr({code: "auth/invalid-phone-number"})); return p; };
  const done = (h) => { say(h, true); host.querySelectorAll("button:not(#ph-skip)").forEach(b => b.disabled = true);
    const s = q("ph-skip"); if (s) s.innerHTML = bi("متابعة ←", "Continue →"); if (o.ok) o.ok(); };
  q("ph-sms").onclick = async () => {
    const p = num(); if (!p) return; const b = q("ph-sms"); b.disabled = true; say(bi("جارٍ إرسال الرمز…", "Sending the code…"), true);
    try {
      if (u.phoneNumber === p) { done(bi("رقمك موثَّق مسبقاً ✓", "Your number is already confirmed ✓")); return; }
      if (!rv) { const el = document.createElement("div"); q("ph-rc").appendChild(el); rv = new firebase.auth.RecaptchaVerifier(el, {size: "invisible"}); }
      conf = await (u.phoneNumber ? new firebase.auth.PhoneAuthProvider().verifyPhoneNumber(p, rv).then(id => ({id})) : u.linkWithPhoneNumber(p, rv));
      q("ph-cw").hidden = false; q("ph-c").focus();
      say(bi(`أرسلنا رمزاً إلى <bdi dir="ltr">${esc(p)}</bdi>. اكتبه في الأسفل.`, `We sent a code to <bdi>${esc(p)}</bdi>. Type it below.`), true);
    } catch (x) { resetRv(); say(phErr(x) + (smsOff(x) || (x && x.code) === "auth/too-many-requests" ? "" : "<br>" + bi("أو جرّب واتساب أو المكالمة الهاتفية.", "Or try WhatsApp or a phone call."))); if ((x && x.code) === "auth/billing-not-enabled") { b.hidden = true; q("ph-wa").style.gridColumn = "1/-1"; } }
    b.disabled = false;
  };
  q("ph-ok").onclick = async () => {
    const c = q("ph-c").value.replace(/\D/g, ""); if (c.length !== 6 || !conf) { say(phErr({code: "auth/invalid-verification-code"})); return; }
    const p = num(); if (!p) return; const b = q("ph-ok"); b.disabled = true;
    try {
      if (conf.id) await u.updatePhoneNumber(firebase.auth.PhoneAuthProvider.credential(conf.id, c));   // changing a number already on the account
      else await conf.confirm(c);
      await u.reload(); await auth.currentUser.getIdToken(true);
      if (db) await db.collection("phones").doc(u.uid).set({phone: p, via: "sms", status: "ok", name: nameOf(u).slice(0, 60), email: (u.email || "").slice(0, 100), at: TS()}).catch(() => {});
      done(bi("تم توثيق رقمك ✓", "Your number is confirmed ✓"));
    } catch (x) { say(phErr(x)); b.disabled = false; }
  };
  const ask = async call => {
    const p = num(); if (!p) return; if (!db) { say(errMsg({code: "unavailable"})); return; }
    const code = String((call ? 900000 : 100000) + (crypto.getRandomValues(new Uint32Array(1))[0] % (call ? 100000 : 800000)));
    const b = q(call ? "ph-call" : "ph-wa"); b.disabled = true;
    try {
      const was = await phoneRec(u);   // the same number accepted before: never put back to "waiting"
      if (was && was.status === "ok" && was.phone === p) { done(bi("رقمك موثَّق مسبقاً ✓", "Your number is already confirmed ✓")); return; }
      await db.collection("phones").doc(u.uid).set({phone: p, via: "wa", status: "pending", code, name: nameOf(u).slice(0, 60), email: (u.email || "").slice(0, 100), at: TS()});
      const w = q("ph-wbox"); w.hidden = false;
      if (call) { w.innerHTML = callNote(p, code); say(bi("✅ وصل طلبك. لا داعي لإعادته.", "✅ Request received. No need to repeat it."), true); MHKA("phone", "Phone-call verification request"); b.disabled = false; if (o.ok) o.ok("wa"); return; }
      const msg = waMsg(code, u.email, u.uid);
      w.innerHTML = `<p style="margin:10px 0 6px">${bi(`الخطوة الأخيرة: اضغط الزر، فتنفتح محادثة واتساب <b>مع رقمك نفسه</b> <bdi dir="ltr">${esc(p)}</bdi> (رسالة إلى نفسك)، وأرسل الرمز فيها. إرسال رسالة لنفسك لا يثبت ملكية الرقم. يظل الطلب بانتظار تحقق فعلي من المطور أو التوثيق عبر SMS.`, `Last step: tap the button; a WhatsApp chat <b>with your own number</b> <bdi>${esc(p)}</bdi> opens (a message to yourself). Send the code there. Sending a message to yourself does not prove ownership. Manual verification or SMS is required.`)}</p>
<a class="tbtn" style="background:#1f8a4c;border-color:#1f8a4c;justify-content:center;width:100%" target="_blank" rel="noopener" href="https://wa.me/${String(p).replace(/\D/g, "")}?text=${encodeURIComponent(msg)}">🟢 ${bi("افتح واتساب (رسالة إلى نفسك) وأرسل الرمز", "Open WhatsApp (message to yourself) and send the code")} <bdi dir="ltr">${code}</bdi></a>`;
      say(bi("✅ حُفظ طلبك. أرسل رسالة الواتساب، ثم ينتظر طلبك موافقة المطور (يدوياً، عادة خلال ساعات). لا داعي لإعادة المحاولة؛ ستظهر علامة ✓ في «صفحتي» حين يُقبل.", "✅ Saved. Send the WhatsApp message; your request then waits for the developer to accept it (by hand, usually within hours). No need to retry; a ✓ shows on “My page” once accepted."), true);
      MHKA("phone", "WhatsApp verification request"); if (o.ok) o.ok("wa");
    } catch (x) { say(errMsg(x)); }
    b.disabled = false;
  };
  q("ph-wa").onclick = () => ask(false); q("ph-call").onclick = () => ask(true);
  const s = q("ph-skip"); if (s) s.onclick = () => o.done && o.done();
}

/* ---------- saved sign-in and fingerprint ----------
   After a sign-in the person is asked once whether to keep the details on this device. "Yes": the browser's own password
   manager is offered the email and password (this site never stores a password), the account stays signed in here, and the
   email and way of signing in are remembered for next time. "No, a shared device": nothing is kept past this visit.
   A device left unused for IDLE_DAYS asks for a confirmation: the fingerprint / face / device lock (WebAuthn, checked by the
   device itself), or signing in again. The fingerprint opens an account that is still signed in on this device; after
   "Sign out" the email or Google is needed, because the server cannot accept a fingerprint by itself. */
const IDLE_DAYS = 7, LSG = k => { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch (e) { return null; } }, LSS = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))), unb64 = t => Uint8Array.from(atob(t), c => c.charCodeAt(0)), rnd = n => crypto.getRandomValues(new Uint8Array(n));
const BIO = {
  can: async () => { try { return !!window.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); } catch (e) { return false; } },
  of: u => { const x = LSG("mhk-bio"); return x && u && x.u === u.uid ? x : null; },
  add: async u => { const c = await navigator.credentials.create({publicKey: {challenge: rnd(32), rp: {name: "Electrical Engineering Hub", id: location.hostname}, user: {id: new TextEncoder().encode(u.uid), name: u.email || u.uid, displayName: nameOf(u)},
      pubKeyCredParams: [{type: "public-key", alg: -7}, {type: "public-key", alg: -257}], authenticatorSelection: {authenticatorAttachment: "platform", userVerification: "required", residentKey: "discouraged"}, timeout: 60000, attestation: "none"}});
    LSS("mhk-bio", {u: u.uid, id: b64(c.rawId)}); },
  ask: async u => { const x = BIO.of(u); if (!x) return false;
    const ch = rnd(32), r = await navigator.credentials.get({publicKey: {challenge: ch, rpId: location.hostname, allowCredentials: [{type: "public-key", id: unb64(x.id), transports: ["internal"]}], userVerification: "required", timeout: 60000}});
    const cd = JSON.parse(new TextDecoder().decode(r.response.clientDataJSON)), want = b64(ch).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    return b64(r.rawId) === x.id && cd.challenge === want && cd.origin === location.origin && (new Uint8Array(r.response.authenticatorData)[32] & 4) === 4; }
};
const bioErr = x => x && x.name === "NotAllowedError" ? bi("أُلغي التأكيد أو انتهى وقته. حاول مرة أخرى.", "It was cancelled or timed out. Try again.") : x && x.name === "InvalidStateError" ? bi("البصمة مفعّلة مسبقاً على هذا الجهاز.", "The fingerprint is already on for this device.") : bi("تعذّر استعمال البصمة على هذا الجهاز.", "The fingerprint could not be used on this device.");
function askBox(id, html) { gateCss(); const o = document.createElement("div"); o.className = "mhk-ov"; o.id = id; o.setAttribute("role", "dialog"); o.setAttribute("aria-modal", "true"); o.innerHTML = `<div class="mhk-card">${html}</div>`; document.body.appendChild(o); const b = o.querySelector("button"); if (b) b.focus(); return o; }
async function keepHere(u, pw) {   // "yes, keep my details on this device"
  try { localStorage.setItem("mhk-trusted-device", "1"); } catch (e) {}
  LSS("mhk-last", {e: u.email || "", n: nameOf(u), p: pw ? "password" : ((u.providerData[0] || {}).providerId || "password")}); LSS("mhk-seen", {u: u.uid, t: Date.now()});
  const LOCAL = firebase.auth.Auth.Persistence.LOCAL; await auth.setPersistence(LOCAL).catch(() => {}); try { const ea = examApp(); if (ea) await ea.auth().setPersistence(LOCAL); } catch (e) {}
  if (pw && window.PasswordCredential) try { await navigator.credentials.store(new PasswordCredential({id: u.email, password: pw, name: nameOf(u)})); } catch (e) {}
}
const forgetHere = async () => { ["mhk-trusted-device", "mhk-last", "mhk-seen", "mhk-bio"].forEach(k => { try { localStorage.removeItem(k); } catch (e) {} });
  const S = firebase.auth.Auth.Persistence.SESSION; await auth.setPersistence(S).catch(() => {}); try { const ea = examApp(); if (ea) await ea.auth().setPersistence(S); } catch (e) {} };
function offerBio(u) { return new Promise(async done => { if (BIO.of(u) || !(await BIO.can())) return done();
  const o = askBox("mhk-askb", `<div class="mhk-ic">👆</div><h2>${bi("تفعيل البصمة على هذا الجهاز؟", "Turn on the fingerprint on this device?")}</h2><p>${bi(`إذا تركت التطبيق ${IDLE_DAYS} أيام أو أكثر، تؤكد هويتك بالبصمة أو الوجه أو قفل الجهاز بدل كتابة البريد وكلمة السر. لا تخرج بصمتك من جهازك.`, `If you leave the app for ${IDLE_DAYS} days or more, you confirm with your fingerprint, face or device lock instead of typing. Your fingerprint never leaves your device.`)}</p><p data-m role="status"></p><div class="mhk-bt"><button class="mhk-go" type="button" data-y>${bi("تفعيل البصمة", "Turn on")}</button><button class="mhk-lt" type="button" data-n>${bi("لاحقاً", "Later")}</button></div>`);
  const end = () => { o.remove(); done(); }; o.querySelector("[data-n]").onclick = end;
  o.querySelector("[data-y]").onclick = async () => { try { await BIO.add(u); end(); } catch (x) { o.querySelector("[data-m]").innerHTML = bioErr(x); } }; }); }
// asked after a sign-in; resolves when the person has answered
function askKeep(u, pw) { return new Promise(done => { const last = LSG("mhk-last");
  if (trustedDevice() && last && last.e === u.email) { keepHere(u, pw).then(() => offerOnce(u)).then(done); return; }
  const o = askBox("mhk-keep", `<div class="mhk-ic">💾</div><h2>${bi("هل تريد حفظ بيانات الدخول؟", "Keep your sign-in details?")}</h2><p>${bi("على جهازك الشخصي: يبقى حسابك مفتوحاً، ويُملأ البريد وكلمة السر تلقائياً عند الدخول مرة أخرى.", "On your own device: you stay signed in, and your email and password are filled in next time.")}</p><p style="font-size:14px">🔒 ${bi("على حاسبة المختبر أو جهاز شخص آخر اختر «لا».", "On a lab computer or someone else's device choose “No”.")}</p><div class="mhk-bt"><button class="mhk-go" type="button" data-y>${bi("نعم، احفظ البيانات", "Yes, keep them")}</button><button class="mhk-lt" type="button" data-n>${bi("لا، جهاز مشترك", "No, shared device")}</button></div>`);
  o.querySelector("[data-y]").onclick = async () => { o.remove(); await keepHere(u, pw); await offerBio(u); LSS("mhk-bio-asked", u.uid); done(); };
  o.querySelector("[data-n]").onclick = async () => { o.remove(); await forgetHere(); done(); }; }); }
const offerOnce = async u => { if (LSG("mhk-bio-asked") === u.uid) return; await offerBio(u); LSS("mhk-bio-asked", u.uid); };
// a trusted device not used for a week or more: confirm who is using it
let idleOn = false;
function idleLock(u) {
  if (!u || !trustedDevice() || idleOn || window.MHKV) return; const s = LSG("mhk-seen"), now = Date.now();
  if (!s || s.u !== u.uid || now - s.t < IDLE_DAYS * 864e5) { LSS("mhk-seen", {u: u.uid, t: now}); return; }
  idleOn = true; document.documentElement.classList.add("mhk-locked"); const bio = !!BIO.of(u);
  const o = askBox("mhk-idle", `<div class="mhk-ic">${bio ? "👆" : "🔐"}</div><h2>${bi("مرحباً بعودتك", "Welcome back")}</h2><p><b>${esc(nameOf(u))}</b><br><bdi dir="ltr">${esc(u.email || "")}</bdi></p><p>${bi("مضى أسبوع أو أكثر على آخر استعمال. أكّد هويتك لتعود إلى بياناتك وملاحظاتك ومكتبتك.", "It has been a week or more. Confirm it is you to return to your data, notes and library.")}</p><p data-m role="status"></p><div class="mhk-bt">${bio ? `<button class="mhk-go" type="button" data-y>👆 ${bi("تأكيد بالبصمة", "Use fingerprint")}</button>` : ""}<button class="${bio ? "mhk-lt" : "mhk-go"}" type="button" data-n>✉️ ${bi("تأكيد بتسجيل الدخول", "Sign in again")}</button></div>`);
  const y = o.querySelector("[data-y]"); if (y) y.onclick = async () => { try { if (!(await BIO.ask(u))) throw {}; LSS("mhk-seen", {u: u.uid, t: Date.now()}); idleOn = false; o.remove(); if (!document.querySelector(".mhk-ov")) document.documentElement.classList.remove("mhk-locked"); } catch (x) { o.querySelector("[data-m]").innerHTML = bioErr(x); } };
  o.querySelector("[data-n]").onclick = async () => { LSS("mhk-seen", null); await logoutAll(); location.href = loginHref(); };
}
auth.onAuthStateChanged(u => { if (u && !$("login-root")) idleLock(u); });
addEventListener("visibilitychange", () => { const u = auth.currentUser; if (u && document.visibilityState === "visible" && !$("login-root")) idleLock(u); });
// "Quick sign-in" on My page: what this device keeps, and the fingerprint switch
async function quickCard(u) {
  let c = $("a-quick"); const r = $("a-phone") || document.querySelector(".ahead"); if (!r) return;
  if (!c) { c = document.createElement("div"); c.className = "card own-only"; c.id = "a-quick"; c.style.marginTop = "14px"; (document.querySelector("#mylib") || r).after(c); }
  const t = trustedDevice(), bio = !!BIO.of(u), can = await BIO.can();
  c.innerHTML = `<h2 style="margin-top:0">🔑 ${bi("الدخول السريع على هذا الجهاز", "Quick sign-in on this device")}</h2>
    <p style="margin:0 0 8px">${t ? "✅ " + bi("بيانات الدخول محفوظة، ويبقى حسابك مفتوحاً على هذا الجهاز.", "Your details are kept; you stay signed in here.") : "⚪ " + bi("بيانات الدخول غير محفوظة: ينتهي الدخول عند إغلاق المتصفح.", "Not kept: you are signed out when the browser closes.")}
    <button class="tbtn ghost" type="button" data-k style="margin-inline-start:8px">${t ? bi("إلغاء الحفظ", "Stop keeping") : bi("حفظ البيانات", "Keep them")}</button></p>
    ${t ? `<p style="margin:0">${bio ? "✅ " + bi("البصمة مفعّلة.", "The fingerprint is on.") : can ? "⚪ " + bi("البصمة غير مفعّلة.", "The fingerprint is off.") : bi("هذا الجهاز أو المتصفح لا يدعم البصمة.", "This device or browser has no fingerprint support.")}
    ${bio || can ? `<button class="tbtn ghost" type="button" data-b style="margin-inline-start:8px">${bio ? bi("إيقاف البصمة", "Turn off") : bi("تفعيل البصمة", "Turn on")}</button>` : ""}</p>` : ""}<p data-m role="status" style="margin:8px 0 0"></p>`;
  c.querySelector("[data-k]").onclick = async () => { if (t) await forgetHere(); else await keepHere(u, ""); quickCard(u); };
  const b = c.querySelector("[data-b]"); if (b) b.onclick = async () => { try { if (bio) LSS("mhk-bio", null); else await BIO.add(u); quickCard(u); } catch (x) { c.querySelector("[data-m]").innerHTML = bioErr(x); } };
}

/* ---------- login page ---------- */
function loginPage() {
  const r = $("login-root"); if (!r) return;
  let mode = new URLSearchParams(location.search).get("mode") === "up" ? "up" : "in";
  // kept only for the person who chose it here; anyone else starts with a sign-in that ends with the browser
  const selectPersistence = async em => { const last = LSG("mhk-last"), P = firebase.auth.Auth.Persistence; await auth.setPersistence(trustedDevice() && last && last.e && (!em || last.e.toLowerCase() === em.toLowerCase()) ? P.LOCAL : P.SESSION); };
  const say = (h, ok) => { const m = $("lmsg"); m.innerHTML = h || ""; m.style.color = ok ? "var(--pet)" : "var(--cu)"; };
  const setMode = m => { mode = m; $("lt-in").className = "tbtn" + (m === "in" ? "" : " ghost"); $("lt-up").className = "tbtn" + (m === "up" ? "" : " ghost");
    $("lnmw").hidden = m !== "up"; if ($("lphw")) $("lphw").hidden = m !== "up"; document.querySelectorAll(".lup").forEach(x => x.hidden = m !== "up"); $("lfg").hidden = m !== "in"; $("lpw").autocomplete = m === "up" ? "new-password" : "current-password";
    $("lsub").innerHTML = m === "up" ? bi("إنشاء الحساب", "Create account") : bi("دخول", "Sign in");
    if ($("lh1")) $("lh1").innerHTML = m === "up" ? bi("إنشاء حساب جديد", "Create a new account") : bi("تسجيل الدخول", "Sign in"); say(""); };
  $("lt-in").onclick = () => setMode("in"); $("lt-up").onclick = () => setMode("up"); setMode(mode);
  // after any sign-in: the question about keeping the details, then on to the page the person came from
  let busy = false;
  const enter = async (u, pw, wait) => { busy = true; HELP("ok:login"); $("lsigned").hidden = true; await askKeep(u, pw); setTimeout(() => location.href = nextUrl(), wait || 0); };
  $("lf").addEventListener("submit", async e => {
    e.preventDefault(); const em = $("lem").value.trim(), pw = $("lpw").value; say(bi("جارٍ التنفيذ…", "Working…"), true);
    try {
      await selectPersistence(em); busy = true;
      if (mode === "up") {
        const c = await auth.createUserWithEmailAndPassword(em, pw); const nm = $("lnm").value.trim();
        if (nm) await c.user.updateProfile({displayName: nm});
        await c.user.sendEmailVerification({url: location.origin + "/account.html"});
        await linkExamSoon(em, pw);
        say("✅ " + bi("تم إنشاء حسابك. بقيت خطوة واحدة إلزامية: افتح رسالة التأكيد التي وصلت إلى بريدك (وانظر في البريد غير المرغوب أيضاً) واضغط الرابط.", "Your account is ready. One required step is left: open the confirmation email we sent (check spam too) and tap the link."), true);
        await enter(c.user, pw, 5000);
      } else { const c = await auth.signInWithEmailAndPassword(em, pw); await linkExamSoon(em, pw); const had = !!pending; await linkPending(c.user); await enter(c.user, pw, had ? 2200 : 0); }
    } catch (x) { busy = false; say(errMsg(x) + (mode === "in" && x && /invalid-credential|user-not-found/.test(x.code || "") ?
        "<br>" + bi("إذا كانت هذه أول مرة لك، اضغط «حساب جديد» في الأعلى.", "First time here? Choose “New account” above.") : "")); }
  });
  $("lfg").onclick = async () => { const em = $("lem").value.trim();
    if (!em) { say(bi("اكتب بريدك أولاً ثم اضغط «نسيت كلمة السر».", "Type your email first.")); return; }
    try { await auth.sendPasswordResetEmail(em); say(bi("أرسلنا رابط إعادة تعيين كلمة السر إلى بريدك.", "We sent a password reset link."), true); } catch (x) { say(errMsg(x)); } };
  /* trusted sign-in providers: a button shows only when that provider is switched on in Firebase Authentication */
  const SSO = {google: ["google.com", () => new firebase.auth.GoogleAuthProvider()],
    microsoft: ["microsoft.com", () => { const p = new firebase.auth.OAuthProvider("microsoft.com"); p.setCustomParameters({prompt: "select_account"}); p.addScope("email"); return p; }],
    facebook: ["facebook.com", () => { const p = new firebase.auth.FacebookAuthProvider(); p.addScope("email"); return p; }],
    apple: ["apple.com", () => { const p = new firebase.auth.OAuthProvider("apple.com"); p.addScope("email"); p.addScope("name"); return p; }],
    github: ["github.com", () => { const p = new firebase.auth.GithubAuthProvider(); p.addScope("user:email"); return p; }],
    x: ["twitter.com", () => new firebase.auth.TwitterAuthProvider()]};
  // providers switched on in the Firebase console (add the id here after switching one on; the config check below also finds them)
  const SSO_ON = ["google.com"];
  const NAME = {google: "Google", microsoft: "Microsoft", facebook: "Facebook", apple: "Apple", github: "GitHub", x: "X"};
  const btns = [...document.querySelectorAll("#lsso .sso")];
  const show = on => btns.forEach(b => { b.hidden = !on.has(SSO[b.dataset.p][0]); });
  show(new Set(SSO_ON));
  if (/[?&]sso=all\b/.test(location.search)) show(new Set(Object.values(SSO).map(v => v[0])));
  else fetch("https://www.googleapis.com/identitytoolkit/v3/relyingparty/getProjectConfig?key=" + CFG.apiKey)
    .then(r => r.ok ? r.json() : null).then(j => { if (j && Array.isArray(j.idpConfig)) show(new Set(j.idpConfig.filter(x => x.enabled).map(x => x.provider).concat(SSO_ON))); }).catch(() => {});
  // the same email already has an account made another way: keep this provider's credential and link it after the person signs in the old way
  let pending = null;
  const linkPending = async u => { if (!pending || !u) return; const pc = pending; pending = null;
    try { await u.linkWithCredential(pc.cred); say(bi("تم ربط حساب " + pc.n + " بحسابك. من الآن تستطيع الدخول بأيٍّ منهما.", "Your " + pc.n + " account is now linked; you can sign in with either."), true); } catch (x) { if (x && x.code !== "auth/provider-already-linked") say(errMsg(x)); } };
  const go = async k => {
    const p = SSO[k][1](); say(bi("جارٍ فتح نافذة " + NAME[k] + "…", "Opening " + NAME[k] + "…"), true);
    try { await selectPersistence(); const last = LSG("mhk-last"); if (k === "google" && last && last.p === "google.com" && last.e) p.setCustomParameters({login_hint: last.e}); busy = true; const c = await auth.signInWithPopup(p); await linkExamGoogleSoon(c); const had = !!pending; await linkPending(c.user);
      if (c.additionalUserInfo && c.additionalUserInfo.isNewUser) { say(bi("أهلاً بك! تم إنشاء حسابك.", "Welcome! Your account is ready."), true); }
      await enter(c.user, "", had ? 2200 : 0); }
    catch (x) { busy = false;
      const code = x && x.code;
      if (code === "auth/popup-blocked") { try { await auth.signInWithRedirect(p); } catch (y) { say(errMsg(y)); } }
      else if (code === "auth/account-exists-with-different-credential") {
        const cred = x.credential || null;
        if (cred) pending = {cred, n: NAME[k]};
        const em = (x.customData && x.customData.email) || x.email || "";
        say(bi(`البريد <bdi dir="ltr">${esc(em)}</bdi> مسجّل عندنا بطريقة دخول ثانية. ادخل بالطريقة التي استخدمتها أول مرة (Google أو البريد وكلمة السر أو غيرها)` + (cred ? `، وسنربط حساب ${NAME[k]} به تلقائياً.` : "."),
          `<bdi>${esc(em)}</bdi> already has an account made another way. Sign in the way you used first (Google, email and password, or another)` + (cred ? `, and we'll link ${NAME[k]} to it.` : ".")));
      }
      else if (code === "auth/operation-not-allowed") say(bi("الدخول بحساب " + NAME[k] + " غير مفعّل بعد. استخدم طريقة أخرى.", NAME[k] + " sign-in isn't switched on yet. Use another way."));
      else if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") say(bi("أُغلقت نافذة " + NAME[k] + " قبل الإكمال.", "The " + NAME[k] + " window was closed."));
      else say(errMsg(x));
    }
  };
  btns.forEach(b => b.onclick = () => go(b.dataset.p));
  auth.getRedirectResult().then(async c => { if (!c || !c.user) return; await linkExamGoogleSoon(c); await linkPending(c.user); await enter(c.user, ""); }).catch(x => { if (x && x.code) say(errMsg(x)); });
  auth.onAuthStateChanged(u => { $("lsigned").hidden = !u || busy; $("lform").hidden = !!u; if (u) $("lwho").textContent = nameOf(u) + " · " + (u.email || ""); });
  $("lout").onclick = () => logoutAll();
  // somebody who kept their details here: greet them, fill in the email, and let the browser fill in the saved password
  const last = LSG("mhk-last"); if (last && last.e && mode === "in") { $("lem").value = last.e; const g = document.createElement("div"); g.id = "l-back"; g.className = "msg ok"; g.style.cssText = "margin:0 0 12px;padding:12px;border-radius:12px";
    const pw = last.p === "password", canFill = pw && !!window.PasswordCredential, N = Object.keys(SSO).find(k => SSO[k][0] === last.p);
    g.innerHTML = `👋 ${bi(`مرحباً بعودتك، <b>${esc(last.n)}</b>`, `Welcome back, <b>${esc(last.n)}</b>`)}${canFill || N ? `<br><button class="tbtn" type="button" id="l-quick" style="margin-top:8px">${pw ? "🔑 " + bi("الدخول بالبيانات المحفوظة", "Sign in with saved details") : bi("المتابعة بحساب " + NAME[N], "Continue with " + NAME[N])}</button>` : ""} <button class="lnk" type="button" id="l-other">${bi("حساب آخر", "Another account")}</button>`;
    $("lform").prepend(g); $("l-other").onclick = () => { LSS("mhk-last", null); g.remove(); $("lem").value = ""; $("lem").focus(); };
    if ($("l-quick")) $("l-quick").onclick = async () => { if (N) return go(N);
      try { const c = await navigator.credentials.get({password: true, mediation: "optional"}); if (c && c.password) { $("lem").value = c.id; $("lpw").value = c.password; $("lf").requestSubmit(); return; } } catch (e) {}
      $("lpw").focus(); say(bi("اختر كلمة السر المحفوظة من لوحة المفاتيح أو اكتبها.", "Pick the saved password from your keyboard, or type it."), true); }; }
}

/* ---------- lab page: progress, notes, comments ---------- */
function labPage() {
  const box = $("me-lab"); if (!box) return;
  const lab = box.dataset.lab, items = [...document.querySelectorAll(".ex li[data-k]")];
  let user = null, done = {}, saveT = null, unsub = null;
  const progRef = () => db.collection("users").doc(user.uid).collection("progress").doc(lab);
  const noteRef = () => db.collection("users").doc(user.uid).collection("notes").doc(lab);

  items.forEach(li => { const c = document.createElement("label"); c.className = "dn";
    c.innerHTML = `<input type="checkbox"> ${bi("أنجزت", "Done")}`; li.appendChild(c);
    c.querySelector("input").addEventListener("change", async e => {
      if (!user) { e.target.checked = false; location.href = loginHref(); return; }
      done[li.dataset.k] = e.target.checked; if (!e.target.checked) delete done[li.dataset.k]; bar();
      try { await progRef().set({done, total: items.length, updated: TS()}, {mergeFields: ["done", "total", "updated"]}); partsDrop(user.uid); } catch (x) { $("pmsg").innerHTML = errMsg(x); } }); });
  const bar = () => { const n = Object.keys(done).length, t = items.length; if (!t) return;
    $("pbar").style.width = (100 * n / t) + "%"; $("ptxt").innerHTML = bi(`أنجزت ${n} من ${t} تجربة`, `${n} of ${t} experiments done`);
    items.forEach(li => { const i = li.querySelector(".dn input"); i.checked = !!done[li.dataset.k]; li.classList.toggle("isdone", i.checked); }); };

  const note = $("note");
  note.addEventListener("input", () => { if (!user) return; $("nst").innerHTML = bi("جارٍ الحفظ…", "Saving…"); clearTimeout(saveT);
    saveT = setTimeout(async () => { try { await noteRef().set({text: note.value.slice(0, 5000), lab, title: document.querySelector("h1 [lang=ar]").textContent, updated: TS()});
      $("nst").innerHTML = bi("حُفظت ✓", "Saved ✓"); } catch (x) { $("nst").innerHTML = errMsg(x); } }, 800); });

  // questions about the lab or one of its experiments, and classmates' answers (rules: comments, talk, pings)
  const list = $("cmlist"), form = $("cmf"), expT = Object.fromEntries(items.map((li, i) => [li.dataset.k, [i + 1, li]]));
  const expOf = k => { const x = expT[k]; if (!x) return ""; const t = l => { const e = [...x[1].querySelectorAll(`:scope > span:not(.ev) [lang=${l}]`)].map(y => y.textContent.trim()).filter(Boolean); return ((/\d/.test(e[0] || "") ? "" : x[0] + ". ") + e.slice(0, 2).join(": ")).slice(0, 80); }; return [t("ar"), t("en")]; };
  const tch = () => user && localStorage.getItem("mhk-role:" + (user.email || "").toLowerCase()) === "tch", fmtT = t => t ? new Intl.DateTimeFormat(ar() ? "ar-IQ" : "en-GB", {dateStyle: "medium", timeStyle: "short"}).format(t.toDate()) : "…";
  let all = [], show = "", openR = "", drafts = {};
  $("cmhint").innerHTML = bi("اسأل عن أي تجربة، وأجب عن أسئلة زملائك أو وضّحها لهم. كل سؤال أو إجابة تضيف 5 دقائق إلى رصيد مستواك، والإجابة التي يعدّها صاحب السؤال أو الأستاذ مفيدة تضيف نصف ساعة.", "Ask about any experiment, and answer or explain to your classmates. Each question or answer adds 5 minutes to your level; an answer the asker or a teacher finds helpful adds half an hour.");
  const opt = () => items.map(li => { const e = expOf(li.dataset.k); return `<option value="${esc(li.dataset.k)}">${esc(ar() ? e[0] : e[1])}</option>`; }).join("");
  const sel = $("cmexp"), flt = $("cmflt");
  const fillSel = () => { const a = sel.value, b = flt.value; sel.innerHTML = `<option value="">${ar() ? "سؤال عام عن المختبر" : "About the lab in general"}</option>` + opt(); flt.innerHTML = `<option value="">${ar() ? "كل الأسئلة" : "All questions"}</option>` + opt(); sel.value = a; flt.value = b; $("cmt").placeholder = ar() ? "اكتب سؤالك أو تعليقك…" : "Write your question or comment…"; };
  fillSel(); new MutationObserver(() => { fillSel(); render(); }).observe(document.documentElement, {attributes: true, attributeFilter: ["data-lang"]});
  $("cmexpw").hidden = $("cmfltw").hidden = !items.length;
  flt.onchange = () => { show = flt.value; render(); };
  items.forEach(li => { const b = document.createElement("button"); b.type = "button"; b.className = "cmask"; b.innerHTML = `💬 ${bi("الأسئلة", "Questions")} <span></span>`; li.appendChild(b);
    b.onclick = () => { show = flt.value = sel.value = li.dataset.k; render(); $("comments").scrollIntoView({behavior: "smooth"}); }; });
  function one(c, q) {
    const mine = user && (c.uid === user.uid || isAdmin(user)), mark = q && user && canWrite(user) && !c.ok && c.uid !== user.uid && (q.uid === user.uid || tch() || isAdmin(user)), e = !q && c.exp && expOf(c.exp);
    return `<div class="cmh"><span class="cav">${esc((c.name || "?")[0].toUpperCase())}</span><b>${esc(c.name)}</b>${c.admin ? `<span class="chip" style="font-size:12px">${bi("المطور", "Author")}</span>` : c.tch ? `<span class="chip" style="font-size:12px">${bi("أستاذ موثّق", "Verified teacher")}</span>` : ""}<time>${fmtT(c.created)}</time>${mine ? `<button type="button" class="cmdel" data-id="${c.id}">${bi("حذف", "Delete")}</button>` : ""}</div>
      ${e ? `<small class="cme">🧪 ${bi(esc(e[0]), esc(e[1]))}</small>` : ""}<p>${esc(c.text).replace(/\n/g, "<br>")}</p>${c.ok ? `<small class="cmok">✅ ${bi("إجابة مفيدة", "Helpful answer")}</small>` : mark ? `<button type="button" class="cmact" data-ok="${c.id}">👍 ${bi("إجابة مفيدة", "Helpful")}</button>` : ""}`;
  }
  function render() {
    const f = document.activeElement, keep = f && f.matches && f.matches("[data-rt]") ? [f.selectionStart, f.selectionEnd] : null, at = c => c.created?.toMillis?.() ?? 9e15;
    const ids = new Set(all.map(c => c.id)), qs = all.filter(c => !c.parent || !ids.has(c.parent)).sort((a, b) => at(b) - at(a)), rep = id => all.filter(c => c.parent === id).sort((a, b) => (b.ok ? 1 : 0) - (a.ok ? 1 : 0) || at(a) - at(b));
    items.forEach(li => { const n = qs.filter(c => c.exp === li.dataset.k).length; li.querySelector(".cmask span").textContent = n ? `(${n})` : ""; });
    const L = show ? qs.filter(c => c.exp === show) : qs;
    if (!L.length) { list.innerHTML = `<p class="note">${show ? bi("لا توجد أسئلة عن هذه التجربة بعد. كن أول من يسأل.", "No questions about this experiment yet. Be the first to ask.") : bi("لا توجد تعليقات بعد. كن أول من يسأل أو يعلّق.", "No comments yet. Be the first to ask or comment.")}</p>`; return; }
    list.innerHTML = L.map(c => { const rs = rep(c.id); return `<article class="cm" id="c-${c.id}">${one(c)}
      ${rs.length ? `<div class="cmrs">${rs.map(r => `<div class="cmr${r.ok ? " good" : ""}" id="c-${r.id}">${one(r, c)}</div>`).join("")}</div>` : ""}
      ${c.parent ? "" : canWrite(user) ? (openR === c.id ? `<div class="cmrf"><textarea data-rt rows="3" maxlength="2000" aria-label="${ar() ? "إجابتك" : "Your answer"}" placeholder="${ar() ? "اكتب إجابتك أو توضيحك لزميلك…" : "Write your answer or explanation…"}"></textarea><button type="button" class="tbtn" data-rs="${c.id}">${bi("نشر الإجابة", "Post answer")}</button> <button type="button" class="tbtn ghost" data-rx>${bi("إلغاء", "Cancel")}</button><p class="note" data-rm role="status"></p></div>` : `<button type="button" class="cmact" data-ro="${c.id}">↩️ ${bi("أجب أو وضّح", "Answer")}${rs.length ? ` (${rs.length})` : ""}</button>`)
        : rs.length ? "" : `<small class="note">${bi("بانتظار إجابة", "Waiting for an answer")}</small>`}</article>`; }).join("");
    const t = list.querySelector("[data-rt]"); if (t) { t.value = drafts[openR] || ""; t.oninput = () => drafts[openR] = t.value; if (keep) { t.focus(); t.setSelectionRange(...keep); } }
  }
  const listen = () => { if (unsub) unsub(); let first = true;
    unsub = db.collection("comments").where("lab", "==", lab).limit(400).onSnapshot(s => { all = s.docs.map(d => ({id: d.id, ...d.data()})); render(); $("cmn").textContent = all.length;
      if (first && all.length && /^#c-[\w-]+$/.test(location.hash)) { first = false; const e = document.getElementById(location.hash.slice(1)); if (e) { e.scrollIntoView({block: "center"}); e.classList.add("hit"); } } }, x => { list.innerHTML = `<p class="note">${errMsg(x)}</p>`; }); };
  const T0 = {n: 0, d: 0, c: 0, h: 0, hd: 0, hc: 0, last: "", okid: ""}, day = () => Math.floor(Date.now() / 864e5), denied = x => x && x.code === "permission-denied";
  const talk = async id => ({...T0, ...((await db.collection("talk").doc(id).get()).data() || {})});
  // write a question or an answer; the first answer to a question, and any question, counts toward the level up to 6 a day
  async function post(text, q) {
    if (navigator.onLine === false) throw {code: "unavailable"};
    const C = db.collection("comments"), base = {lab, uid: user.uid, name: nameOf(user).slice(0, 60), text: text.slice(0, 2000), admin: isAdmin(user), created: TS()}, c = {...base};
    if (tch() && !c.admin) c.tch = true; if (q) { c.parent = q.id; c.to = q.uid; } else if (sel.value) c.exp = sel.value;
    const once = q && q.uid !== user.uid && !all.some(x => x.id === q.id + "_" + user.uid) ? q.id + "_" + user.uid : null, ref = once ? C.doc(once) : C.doc();
    const put = async count => { const b = db.batch(); b.set(ref, c); if (count) b.set(db.collection("talk").doc(user.uid), count); if (q && q.uid !== user.uid) b.set(db.collection("pings").doc(q.uid), {k: "r", id: ref.id, lab, name: base.name, at: TS()}); await b.commit(); };
    let count = null; if (text.length >= 15 && (!q || once)) { try { const t = await talk(user.uid), d = day(), n = t.d === d ? t.c + 1 : 1; if (n <= 6) count = {...t, n: t.n + 1, d, c: n, last: ref.id}; } catch (x) {} }
    try { await put(count); partsDrop(user.uid); } catch (x) { if (!denied(x)) throw x;
      if (count) try { await put(null); return; } catch (y) { if (!denied(y)) throw y; }
      if (q) throw x; await C.add(base); }   // the rules before this feature take a plain comment only
  }
  async function helpful(id) {
    const c = all.find(x => x.id === id); if (!c) return; const mark = async count => { const b = db.batch(); b.update(db.collection("comments").doc(id), {ok: user.uid}); if (count) b.set(db.collection("talk").doc(c.uid), count); b.set(db.collection("pings").doc(c.uid), {k: "ok", id, lab, name: nameOf(user).slice(0, 60), at: TS()}); await b.commit(); };
    let count = null; try { const t = await talk(c.uid), d = day(), n = t.hd === d ? t.hc + 1 : 1; if (n <= 3) count = {...t, h: t.h + 1, hd: d, hc: n, okid: id}; } catch (x) {}
    try { await mark(count); } catch (x) { if (!count || !denied(x)) throw x; await mark(null); }
  }
  list.addEventListener("click", async e => { const b = e.target.closest("button"); if (!b) return; const D = b.dataset;
    if (D.ro) { openR = D.ro; render(); list.querySelector("[data-rt]").focus(); }
    else if ("rx" in D) { delete drafts[openR]; openR = ""; render(); }
    else if (D.rs) { const t = (drafts[D.rs] || "").trim(); if (!t || !user) return; b.disabled = true;
      try { const q = all.find(x => x.id === D.rs), o = openR; openR = ""; try { await post(t, q); delete drafts[D.rs]; render(); } catch (x) { openR = o; render(); throw x; } } catch (x) { const m = list.querySelector("[data-rm]"); if (m) m.innerHTML = errMsg(x); } }
    else if (D.ok) { b.disabled = true; try { await helpful(D.ok); } catch (x) { b.disabled = false; alert(x.code || x.message); } }
    else if (b.classList.contains("cmdel")) { if (!confirm(ar() ? "حذف هذا التعليق؟" : "Delete this comment?")) return;
      try { await db.collection("comments").doc(D.id).delete(); } catch (x) { alert(x.code || x.message); } } });
  form.addEventListener("submit", async e => { e.preventDefault(); const t = $("cmt").value.trim(); if (!t || !user) return;
    $("cmsend").disabled = true;
    try { await post(t); $("cmt").value = ""; $("cmmsg").innerHTML = ""; if (show && show !== sel.value) { show = flt.value = ""; render(); } } catch (x) { $("cmmsg").innerHTML = errMsg(x); }
    $("cmsend").disabled = false; });
  $("cmverify").onclick = async () => { try { await user.sendEmailVerification({url: location.href}); $("cmmsg").innerHTML = bi("أرسلنا رسالة التأكيد. بعد الضغط على الرابط حدّث هذه الصفحة.", "Confirmation email sent. After tapping the link, reload this page."); } catch (x) { $("cmmsg").innerHTML = errMsg(x); } };

  if (db) listen();
  auth.onAuthStateChanged(async u => {
    user = u; $("me-out").hidden = !!u; $("me-in").hidden = !u; done = {}; note.value = "";
    form.hidden = !canWrite(u); $("cmlogin").hidden = !!u; $("cmunv").hidden = !u || canWrite(u);
    document.querySelectorAll(".dn").forEach(d => d.hidden = !u);
    if (db) listen();
    if (!u || !db) { bar(); return; }
    try { const [p, n] = await Promise.all([progRef().get(), noteRef().get()]);
      done = (p.exists && p.data().done) || {}; note.value = (n.exists && n.data().text) || ""; } catch (x) { $("pmsg").innerHTML = errMsg(x); }
    bar(); });
  document.querySelectorAll("a.tologin").forEach(a => a.href = loginHref());
  let best = null;
  document.addEventListener("quizdone", async e => {
    const {ok, n} = e.detail, m = $("qzsave"); if (!m) return;
    if (!user) { m.innerHTML = bi("سجّل دخولك لتُحفظ نتيجتك. ", "Sign in to save your score. ") + `<a href="${loginHref()}" style="color:var(--cu)">${bi("دخول", "Sign in")}</a>`; return; }
    try { const p = await progRef().get(); best = (p.exists && p.data().quiz && p.data().quiz.best) || 0;
      const q = {best: Math.max(best, ok), last: ok, n, at: TS()};
      await progRef().set({quiz: q}, {mergeFields: ["quiz"]});
      m.innerHTML = ok > best ? bi(`أحسنت! أفضل نتيجة جديدة لك: ${ok} من ${n} ✓ حُفظت`, `New best: ${ok} of ${n} ✓ saved`) : bi(`حُفظت. أفضل نتيجة لك: ${best} من ${n}`, `Saved. Your best: ${best} of ${n}`);
    } catch (x) { m.innerHTML = errMsg(x); } });
}

// the header chip has little room on a phone: first word or two of the name, never cut from the wrong side
function shortName(u) { const w = nameOf(u).trim().split(/\s+/); let t = w[0] || ""; if (w[1] && (t + " " + w[1]).length <= 14) t += " " + w[1]; return t.length > 14 ? t.slice(0, 13) + "…" : t.replace(/[:،,]$/, ""); }

/* ---------- account page ---------- */
function accountPage() {
  const r = $("acct-root"); if (!r) return;
  const LABS = window.LABS || [];
  auth.onAuthStateChanged(async u => {
    $("a-out").hidden = !!u; $("a-in").hidden = !u;
    if (!u) { const l = $("a-out").querySelector("a.tbtn"); if (l) l.href = loginHref0(); return; }   // back to the same page after signing in (someone's QR: ?id=)
    $("a-name").textContent = nameOf(u); $("a-mail").textContent = u.email || "";
    const av = $("a-av"); if (av) { av.textContent = ""; if (u.photoURL) { const im = new Image(); im.alt = ""; im.referrerPolicy = "no-referrer"; im.src = u.photoURL; av.appendChild(im); } else av.textContent = (nameOf(u)[0] || "?").toUpperCase(); }
    roleCard(u);
    if (!canWrite(u) && navigator.onLine) await emailOk(u);
    $("a-ver").innerHTML = canWrite(u) ? `<span class="chip">${bi("البريد مؤكَّد ✓", "Email verified ✓")}</span>`
      : `<span class="chip" style="color:var(--mute);border-color:var(--line)">${bi("البريد غير مؤكَّد", "Email not verified")}</span> <button class="tbtn ghost" type="button" id="a-send">${bi("أرسل رسالة التأكيد", "Send confirmation email")}</button>`;
    const s = $("a-send"); if (s) s.onclick = async () => { try { await u.sendEmailVerification({url: location.href}); s.outerHTML = `<span class="note">${bi("أُرسلت. افتح أحدث رسالة في بريدك (وانظر في غير المرغوب)، واضغط الرابط، ثم أعد تحميل هذه الصفحة.", "Sent. Open the newest message (check Spam), tap the link, then reload this page.")}</span>`; } catch (x) { s.insertAdjacentHTML("afterend", errMsg(x)); } };
    phoneCard(u); linkedCard(u); quickCard(u);
    if (!accountPage.lv) { accountPage.lv = 1; addEventListener("mhk-level", () => auth.currentUser && phoneCard(auth.currentUser)); }
    if (!db) return;
    try {
      const [ps, ns] = await Promise.all([db.collection("users").doc(u.uid).collection("progress").get(), db.collection("users").doc(u.uid).collection("notes").get()]);
      const P = {}, QZ = {}; ps.forEach(d => { P[d.id] = Object.keys(d.data().done || {}).length; if (d.data().quiz) QZ[d.id] = d.data().quiz; });
      const withX = LABS.filter(l => l.n > 0);
      const tot = withX.reduce((a, l) => a + l.n, 0), got = withX.reduce((a, l) => a + Math.min(P[l.id] || 0, l.n), 0);
      $("a-sum").innerHTML = bi(`أنجزت ${got} من ${tot} تجربة في كل المختبرات`, `${got} of ${tot} experiments done across all labs`);
      const sb = $("a-sumbar"); if (sb) sb.style.width = (tot ? Math.round(100 * got / tot) : 0) + "%";
      // labs you have started come first; the rest fold away behind one button
      withX.sort((a, b) => (Math.min(P[b.id] || 0, b.n) / b.n) - (Math.min(P[a.id] || 0, a.n) / a.n));
      const started = withX.filter(l => P[l.id] || QZ[l.id]).length, SHOW = Math.max(started, 4);
      const more = $("a-more"); if (more && withX.length > SHOW) { more.hidden = false; more.innerHTML = bi(`عرض كل المختبرات (${withX.length})`, `Show all labs (${withX.length})`);
        more.onclick = () => { $("a-prog").querySelectorAll(".pr[hidden]").forEach(x => x.hidden = false); more.hidden = true; }; }
      $("a-prog").innerHTML = withX.map((l, i) => { const n = Math.min(P[l.id] || 0, l.n), pc = Math.round(100 * n / l.n);
        const qz = QZ[l.id] ? ` <span class="chip" style="font-size:12px">${bi("الاختبار", "Quiz")} ${QZ[l.id].best}/${QZ[l.id].n}</span>` : "";
        return `<a class="pr" href="/labs/${l.id}.html"${i >= SHOW ? " hidden" : ""}><span>${bi(esc(l.ar), esc(l.en))}${qz}</span><span class="prb"><i style="width:${pc}%"></i></span><b>${n}/${l.n}</b></a>`; }).join("");
      const notes = []; ns.forEach(d => { if (["library","libraryInk","libraryBookmark","libraryShelf"].includes(d.data().kind) || /^(bk|bi|bm|bs)-[a-f0-9]{16}$/.test(d.id)) return; const t = (d.data().text || "").trim(); if (t) notes.push([d.id, t]); });
      $("a-notes").innerHTML = notes.length ? notes.map(([id, t]) => { const l = LABS.find(x => x.id === id) || {ar: id, en: id};
        return `<div class="card" style="margin-bottom:10px"><a href="/labs/${id}.html#mynotes" style="font-weight:700;color:var(--cu);text-decoration:none">${bi(esc(l.ar), esc(l.en))}</a><p style="margin:6px 0 0;white-space:pre-wrap">${esc(t.slice(0, 600))}${t.length > 600 ? "…" : ""}</p></div>`; }).join("")
        : `<p class="note">${bi("لم تكتب ملاحظات بعد. افتح أي مختبر واكتب ملاحظاتك في قسم «ملاحظاتي».", "No notes yet. Open any lab and write in “My notes”.")}</p>`;
    } catch (x) { $("a-sum").innerHTML = errMsg(x); }
  });
  $("a-signout").onclick = async () => { await logoutAll(); location.href = "/"; };
}


/* ---------- account page: optional phone number (SMS or WhatsApp) ---------- */
/* linked sign-in accounts: join Google, Facebook, Microsoft… to one account, so any of them signs you in
   and their name and photo can be used on the profile ("Edit profile" › "From your linked accounts") */
const LINKP = {"google.com": ["Google", "#ea4335", () => new firebase.auth.GoogleAuthProvider()],
  "facebook.com": ["Facebook", "#1877f2", () => { const p = new firebase.auth.FacebookAuthProvider(); p.addScope("email"); return p; }],
  "microsoft.com": ["Microsoft", "#2f2f2f", () => { const p = new firebase.auth.OAuthProvider("microsoft.com"); p.setCustomParameters({prompt: "select_account"}); p.addScope("email"); return p; }],
  "github.com": ["GitHub", "#24292f", () => { const p = new firebase.auth.GithubAuthProvider(); p.addScope("user:email"); return p; }],
  "apple.com": ["Apple", "#000", () => { const p = new firebase.auth.OAuthProvider("apple.com"); p.addScope("email"); p.addScope("name"); return p; }],
  "twitter.com": ["X", "#000", () => new firebase.auth.TwitterAuthProvider()]};
let LINK_ON = null;
const linkOn = () => LINK_ON || (LINK_ON = fetch("https://www.googleapis.com/identitytoolkit/v3/relyingparty/getProjectConfig?key=" + CFG.apiKey)
  .then(r => r.ok ? r.json() : null).then(j => new Set(["google.com"].concat(j && Array.isArray(j.idpConfig) ? j.idpConfig.filter(x => x.enabled).map(x => x.provider) : [])))
  .catch(() => new Set(["google.com"])));
async function linkedCard(u) {
  // a button in the top card opens the list in a window, so it takes no room on the page
  const btn = $("a-lkb"); if (!btn) return;
  let dlg = $("a-lkdlg");
  if (!dlg) { dlg = document.createElement("dialog"); dlg.id = "a-lkdlg"; dlg.style.cssText = "width:min(560px,94vw);max-height:86vh;overflow:auto;box-sizing:border-box;padding:18px;border:1px solid var(--line,rgba(127,127,127,.35));border-radius:16px;background:var(--bg,#fff);color:inherit";
    dlg.innerHTML = `<button type="button" aria-label="Close" style="float:inline-end;font:inherit;font-size:20px;line-height:1;background:transparent;border:0;color:inherit;cursor:pointer;padding:6px">✕</button><div id="a-links"></div>`;
    dlg.firstChild.onclick = () => dlg.close(); dlg.onclick = e => { if (e.target === dlg) dlg.close(); }; document.body.appendChild(dlg); }
  const c = $("a-links"); btn.onclick = () => dlg.showModal();
  const on = await linkOn();
  const draw = (msg, ok) => {
    const have = new Map((u.providerData || []).map(d => [d.providerId, d]));
    const ids = Object.keys(LINKP).filter(id => on.has(id) || have.has(id));
    btn.hidden = false; btn.innerHTML = `🔗 ${bi(`حساباتي<span class="lkw"> المرتبطة</span>`, `<span class="lkw">Linked </span>accounts`)} (${ids.filter(id => have.has(id)).length})`;
    const rows = ids.map(id => { const [n, col] = LINKP[id], d = have.get(id);
      return `<div style="display:flex;align-items:center;gap:10px;padding:9px 0;border-bottom:1px solid var(--line,rgba(127,127,127,.2))">
        <span style="width:10px;height:10px;border-radius:50%;background:${col};flex:none"></span><b style="min-width:86px">${n}</b>
        <span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:.92em;opacity:.8" dir="auto">${d ? "✅ " + esc(d.email || d.displayName || "") : bi("غير مربوط", "Not linked")}</span>
        ${d ? (u.providerData.length > 1 ? `<button class="tbtn ghost" type="button" data-un="${id}" style="font-size:.85em">${bi("فك الربط", "Unlink")}</button>` : "")
            : `<button class="tbtn" type="button" data-ln="${id}" style="font-size:.85em">${bi("ربط", "Link")}</button>`}</div>`; }).join("");
    c.innerHTML = `<h2 style="margin-top:0">${bi("حساباتي المرتبطة", "Linked accounts")}</h2>
      <p class="note" style="margin:0 0 6px">${bi("اربط حساباتك الأخرى بحسابك هنا، فتدخل بأيٍّ منها وتبقى بياناتك واحدة. بعد الربط تستطيع أخذ الاسم والصورة منها في «تعديل الملف».", "Link your other accounts to this one: any of them signs you in and your data stays in one place. Once linked, you can take the name and photo from them in “Edit profile”.")}</p>
      ${rows}${on.size < 2 ? `<p class="note" style="margin:8px 0 0">${bi("الربط بفيسبوك ومايكروسوفت يظهر هنا حين يُفعَّل في البوابة.", "Facebook and Microsoft appear here once they are switched on for the portal.")}</p>` : ""}
      ${msg ? `<p class="${ok ? "note" : "msg err"}" style="margin:10px 0 0">${msg}</p>` : ""}`;
    c.querySelectorAll("[data-ln]").forEach(b => b.onclick = async () => { const id = b.dataset.ln, n = LINKP[id][0]; b.disabled = true;
      try { await u.linkWithPopup(LINKP[id][2]()); await u.reload().catch(() => {}); u = auth.currentUser || u;
        draw(bi(`✅ تم ربط ${n}. من الآن تدخل بأيٍّ من حساباتك، وتستطيع أخذ الاسم والصورة من ${n} في «تعديل الملف».`, `✅ ${n} linked. You can sign in with any of your accounts, and take the name and photo from ${n} in “Edit profile”.`), true); }
      catch (x) { const k = x && x.code;
        draw(k === "auth/credential-already-in-use" || k === "auth/email-already-in-use" ? bi(`حساب ${n} هذا مربوط بحساب آخر في البوابة. ادخل بذلك الحساب وفكّ الربط منه أولاً.`, `This ${n} account belongs to another portal account. Sign in with that one and unlink it first.`)
          : k === "auth/operation-not-allowed" ? bi(`الربط بـ ${n} غير مفعّل بعد.`, `${n} isn't switched on yet.`)
          : k === "auth/popup-closed-by-user" || k === "auth/cancelled-popup-request" ? bi("أُغلقت النافذة قبل الإكمال.", "The window was closed.")
          : k === "auth/requires-recent-login" ? bi("لأمان حسابك: سجّل الخروج ثم ادخل من جديد، وأعد المحاولة.", "For safety, sign out, sign in again and retry.") : errMsg(x)); } });
    c.querySelectorAll("[data-un]").forEach(b => b.onclick = async () => { const id = b.dataset.un, n = LINKP[id][0];
      if (!confirm(ar() ? `فك ربط ${n}؟ لن تستطيع الدخول به بعد الآن.` : `Unlink ${n}? You will no longer be able to sign in with it.`)) return;
      try { await u.unlink(id); u = auth.currentUser || u; draw(bi(`تم فك ربط ${n}.`, `${n} unlinked.`), true); } catch (x) { draw(errMsg(x)); } });
  };
  draw();
}

// this person's phone check: the record of the account, or (an account made again) an accepted one kept under the same
// confirmed email. The rules let "ok" be written only for an SMS-confirmed number or by the developer, so "ok" is enough.
// A failed read throws: callers must never take that for "not verified".
async function phoneRec(u) { const x = await phoneRead(u); try { if (x && x.status === "ok") localStorage.setItem("mhk-ph", "1"); else localStorage.removeItem("mhk-ph"); } catch (e) {} return x; }
async function phoneRead(u) {
  if (u.phoneNumber) return {status: "ok", via: "sms", phone: u.phoneNumber};
  const col = db.collection("phones"), d = await col.doc(u.uid).get(), x = d.exists ? d.data() : null;
  if (x && x.status === "ok") return x;
  if (canWrite(u) && u.email) try { const q = await col.where("email", "==", u.email).limit(5).get(), o = q.docs.map(y => y.data()).find(y => y.status === "ok"); if (o) return o; } catch (e) {}
  return x;
}
window.MHKPhoneRec = phoneRec;
// Asked for from level 3 on (SiteNav.phoneDue). Before that the card is not shown, unless a number was already sent or accepted.
function phoneCard(u) {
  const due = !!(window.SiteNav && SiteNav.phoneDue && SiteNav.phoneDue());
  if (!due) { if (!db) return; const c0 = $("a-phone"); if (c0) c0.remove();
    phoneRec(u).then(x => { if (x && (x.status === "ok" || x.status === "pending")) phoneCardShow(u); }).catch(() => {}); return; }
  phoneCardShow(u);
}
function phoneCardShow(u) {
  let c = $("a-phone");
  if (!c) { const r = document.querySelector(".ahead"); if (!r) return; c = document.createElement("div"); c.className = "card"; c.id = "a-phone"; c.style.marginTop = "14px"; r.after(c); }
  const H = `<h2 style="margin-top:0">📱 ${bi("توثيق الحساب برقم الهاتف", "Phone number")} </h2><p class="note" style="margin:0 0 8px">${bi("بلغت مستوى صلاحياته أوسع. وثّق رقمك مرة واحدة لتُفتح لك صلاحيات المستوى الثالث وما بعده.", "Your level has wider permissions. Confirm your number once to open those of level 3 and above.")}</p>`;
  const chip = h => { const v = $("a-ver"); if (v) { const o = v.querySelector(".phchip"); if (o) o.remove(); v.insertAdjacentHTML("beforeend", ` <span class="chip phchip">${h}</span>`); } };
  const open = (pre, note) => { phonePanel(c, u, {phone: pre || "", ok: v => { if (!v) setTimeout(() => phoneCard(u), 1500); }}); if (note) c.insertAdjacentHTML("afterbegin", note); };
  // confirmed: no card, the "Phone verified" chip beside the email says it; the number is changed from "Edit profile"
  const ok = (p, via) => { c.remove(); chip(`<span title="${esc(p)} (${via === "wa" ? "WhatsApp" : "SMS"})">${bi("الهاتف موثَّق ✓", "Phone verified ✓")}</span>`); };
  if (u.phoneNumber) { ok(u.phoneNumber, "sms"); return; }
  if (!db) { open(""); return; }
  c.innerHTML = H + `<p class="note">…</p>`;
  phoneRec(u).then(x => {
    if (x && x.status === "ok") ok(x.phone, x.via);
    else if (x && x.status === "pending" && x.via === "wa") {
      const msg = waMsg(x.code, u.email, u.uid);
      c.innerHTML = H + (isCall(x.code) ? callNote(x.phone, x.code) + `<button class="lnk" type="button" id="a-phch">${bi("رقم آخر أو طريقة أخرى", "Another number or way")}</button>` : `<p class="msg ok" style="margin:0 0 8px">⏳ ${bi(`طلبك لتوثيق الرقم <bdi dir="ltr">${esc(x.phone)}</bdi> وصل، وهو <b>بانتظار موافقة المطور</b>، فلا داعي لإعادته. إن لم ترسل الرمز بعد فأرسله إلى نفسك على واتساب بالزر أدناه.`, `Your WhatsApp check for <bdi>${esc(x.phone)}</bdi> is under review. If you haven't sent the code yet, send it to yourself on WhatsApp with the button below.`)}</p>
<a class="tbtn" style="background:#1f8a4c;border-color:#1f8a4c" target="_blank" rel="noopener" href="https://wa.me/${String(x.phone).replace(/\D/g, "")}?text=${encodeURIComponent(msg)}">🟢 ${bi("أرسل الرمز إلى نفسك على واتساب", "Send the code to yourself on WhatsApp")} <bdi dir="ltr">${esc(x.code)}</bdi></a> <button class="lnk" type="button" id="a-phch">${bi("رقم آخر أو رسالة SMS", "Another number or SMS")}</button>`);
      chip(bi("الهاتف قيد التوثيق ⏳", "Phone check pending ⏳")); $("a-phch").onclick = () => open(x.phone); }
    else open(x ? x.phone : "", x && x.status === "no" ? `<p class="msg err" style="margin:0 0 8px">${bi("لم يُقبل طلب التوثيق السابق. تأكد أن الرسالة تُرسَل من الرقم نفسه ثم أعد المحاولة.", "Your last check wasn't accepted. Make sure the message comes from the same number, then try again.")}</p>` : "");
  }).catch(() => { c.innerHTML = H + `<p class="note" style="margin:0 0 8px">📴 ${bi("تعذّرت قراءة حالة التوثيق الآن. إن كان رقمك موثَّقاً من قبل فتوثيقه محفوظ، ولا داعي لإعادته.", "Your phone status could not be read just now. An earlier confirmation is kept; no need to repeat it.")}</p><button class="tbtn ghost" type="button" id="a-phre">${bi("إعادة المحاولة", "Try again")}</button>`; $("a-phre").onclick = () => phoneCard(u); });
}

// the phone line inside "Edit profile": shows the number and lets it be changed; a new number is confirmed again (SMS or WhatsApp)
window.MHKPhone = {async row(el) {
  const u = auth.currentUser; if (!u || !el) return;
  let cur = u.phoneNumber || "", st = cur ? "ok" : "";
  if (!cur && db) try { const x = await phoneRec(u); if (x) { cur = x.phone || ""; st = x.status || ""; } } catch (e) {}
  if (!cur && !(window.SiteNav && SiteNav.phoneDue && SiteNav.phoneDue())) { el.innerHTML = ""; return; }
  const state = st === "ok" ? `<span style="color:#1f8a4c">✓ ${bi("موثَّق", "verified")}</span>` : st === "pending" ? `⏳ ${bi("قيد التوثيق", "being checked")}` : st === "no" ? bi("لم يُقبل", "not accepted") : "";
  el.innerHTML = `<div class="row" style="margin-top:14px;align-items:center;flex-wrap:wrap;gap:8px"><b style="flex:1">📱 ${bi("رقم الهاتف", "Phone number")} <small style="font-weight:500;opacity:.75">${bi("(اختياري)", "(optional)")}</small>: ${cur ? `<bdi dir="ltr">${esc(cur)}</bdi> ${state}` : bi("لا يوجد", "none")}</b>
    <button class="btn ghost" type="button" id="pf-phb" style="flex:none">${cur ? bi("تغيير الرقم", "Change number") : bi("إضافة رقم وتوثيقه", "Add and confirm a number")}</button></div>
    <p class="note" style="margin:4px 0 0">${bi("الرقم الجديد يُوثَّق من جديد برسالة SMS أو واتساب أو مكالمة هاتفية، وتبقى علامة «الهاتف موثَّق» حين يُقبل.", "A new number is confirmed again by SMS, WhatsApp or a phone call; the “Phone verified” mark shows once accepted.")}</p><div id="pf-php"></div>`;
  el.querySelector("#pf-phb").onclick = () => { const h = el.querySelector("#pf-php"); h.style.marginTop = "10px";
    phonePanel(h, u, {phone: "", ok: v => setTimeout(() => { phoneCard(u); if (!v) window.MHKPhone.row(el); }, 1200)}); };
}};

/* ---------- account page: the account's status and the way to become a student or a teacher ---------- */
function roleCard(u) {
  const tag = $("a-role"), box = $("a-rolenote"); if (!tag || !box) return;   // the badge sits beside the name; a line appears only when it matters
  const draw = r => {
    tag.innerHTML = roleBadge(r) || `<span class="chip" style="margin:0">${bi("مستخدم", "User")}</span>`;
    if (r === "pst" || r === "ptc") box.innerHTML = `<p class="msg ok" style="margin:6px 0 0">⏳ ${bi("طلبك قيد المراجعة. ستتغير صفتك حين يوافق المطور.", "Your request is under review. Your status changes once the developer approves it.")}</p>`;
    else if (r === "ban") box.innerHTML = `<p class="msg err" style="margin:6px 0 0">${bi("هذا الحساب موقوف من قِبل المطور.", "This account has been suspended by the developer.")}</p>`;
    else box.innerHTML = "";
  };
  let cached = "sub"; try { cached = localStorage.getItem(roleKey(u)) || (OWNERS.includes((u.email || "").toLowerCase()) ? "own" : "sub"); } catch (e) {}
  draw(cached);
  roleOf(u).then(r => { try { localStorage.setItem(roleKey(u), r); } catch (e) {} draw(r); }).catch(() => {});
}

/* ---------- quiz hub: best score per lab ---------- */
function hubPage() {
  const tags = [...document.querySelectorAll(".qzb[data-qz]")]; if (!tags.length || !db) return;
  auth.onAuthStateChanged(async u => {
    tags.forEach(t => t.hidden = true); if (!u) return;
    try { const ps = await db.collection("users").doc(u.uid).collection("progress").get();
      ps.forEach(d => { const q = d.data().quiz, t = document.querySelector(`.qzb[data-qz="${d.id}"]`);
        if (q && t) { t.innerHTML = bi(`أفضل نتيجة ${q.best}/${q.n}`, `Best ${q.best}/${q.n}`); t.hidden = false; } }); } catch (x) {}
  });
}

/* ---------- the home page's own account button gets the role badge beside it ---------- */
auth.onAuthStateChanged(u => {
  const host = $("acct"); if (!host) return;
  let s = $("acctr");
  if (!u) { if (s) s.remove(); return; }
  if (!s) { s = document.createElement("a"); s.id = "acctr"; s.href = "/account.html"; s.style.cssText = "align-self:center;text-decoration:none"; host.after(s); }
  let cached = "sub"; try { cached = localStorage.getItem(roleKey(u)) || (OWNERS.includes((u.email || "").toLowerCase()) ? "own" : "sub"); } catch (e) {}
  s.innerHTML = roleBadge(cached);
  roleOf(u).then(r => { try { localStorage.setItem(roleKey(u), r); } catch (e) {} s.innerHTML = roleBadge(r); }).catch(() => {});
});

/* ---------- banned accounts are signed out ---------- */
let stopBlocked = null;
auth.onAuthStateChanged(u => {
  if (stopBlocked) { stopBlocked(); stopBlocked = null; }
  if (!u || !db || !u.email) return;
  stopBlocked = db.collection("blocked").doc(u.email.toLowerCase()).onSnapshot(async b => {
    if (!b.exists || auth.currentUser?.uid !== u.uid) return;
    await logoutAll().catch(()=>{}); location.replace("/login.html");
  }, () => {});
});

/* ---------- profile: name and last visit, at most once per browser session ---------- */
auth.onAuthStateChanged(u => {
  if (!u || !db) return; let k = "mhk-seen-" + u.uid;
  try { if (sessionStorage.getItem(k)) return; sessionStorage.setItem(k, "1"); } catch (e) {}
  let pn = ""; try { pn = localStorage.getItem("mhk-pname:" + (u.email || "").toLowerCase()) || ""; } catch (e) {}
  // the profile's name (set in "Edit profile") wins over the Google name; with none known yet, the stored name is left as it is
  const x = {email: u.email || "", lastSeen: TS()}; if (pn) x.name = pn.slice(0, 60);
  db.collection("users").doc(u.uid).get().then(d => { if (!pn && !(d.exists && d.data().name)) x.name = nameOf(u).slice(0, 60); return db.collection("users").doc(u.uid).set(x, {merge: true}); }).catch(() => {});   // merge keeps usageMin
});

/* ---------- owner dashboard ---------- */
// the owner's pending "become a student / become a teacher" requests (kept in the exam project)
async function reqBox(u) {
  const box = $("ad-req"); if (!box) return;
  const go = `<a class="tbtn" href="/exam/teacher.html#requests">${bi("افتح الطلبات واقبلها أو ارفضها", "Open the requests to accept or reject")}</a>`;
  let ea; try { ea = firebase.app("exam"); } catch (e) { try { ea = firebase.initializeApp({apiKey: "AIzaSyC3b99ygVIeJUlly9amj1MCodZhj5eA4iA", authDomain: "exam-test2026.firebaseapp.com", projectId: "exam-test2026", storageBucket: "exam-test2026.firebasestorage.app", messagingSenderId: "150655928165", appId: "1:150655928165:web:cfb84e17d973b42aac038c"}, "exam"); } catch (x) { box.innerHTML = go; return; } }
  const eu = await new Promise(res => { const off = ea.auth().onAuthStateChanged(x => { off(); res(x); }, () => res(null)); });
  if (!eu || (eu.email || "").toLowerCase() !== (u.email || "").toLowerCase()) { box.innerHTML = `<p style="margin:0 0 6px">${bi("لعرض عدد الطلبات هنا افتح لوحة الامتحانات الذكية وسجّل الدخول فيها مرة واحدة بنفس الحساب.", "To see the count here, open the exam dashboard and sign in there once with the same account.")}</p>` + go; return; }
  try {
    const d = ea.firestore(), [sr, tr] = await Promise.all([d.collection("studentRequests").where("status", "==", "pending").get(), d.collection("teacherRequests").where("status", "==", "pending").get()]);
    const nm = q => q.docs.slice(0, 6).map(x => esc(x.data().name || x.id)).join("، ") + (q.size > 6 ? " …" : "");
    box.innerHTML = `<div class="kpis" style="margin:0 0 8px"><div class="kpi"><b>${sr.size}</b><span>${bi("طلب تحويل إلى طالب موثّق", "to become a student")}</span></div><div class="kpi"><b>${tr.size}</b><span>${bi("طلب تحويل إلى أستاذ موثّق", "to become a teacher")}</span></div></div>`
      + (sr.size ? `<p style="margin:2px 0">🎓 ${nm(sr)}</p>` : "") + (tr.size ? `<p style="margin:2px 0">👨‍🏫 ${nm(tr)}</p>` : "")
      + (sr.size + tr.size ? "" : `<p style="margin:2px 0;opacity:.7">${bi("لا توجد طلبات جديدة.", "No new requests.")}</p>`) + go;
  } catch (e) { box.innerHTML = errMsg(e) + " " + go; }
}
// WhatsApp number checks waiting for the owner: accept once the message has come from that same number with the same code
async function phoneBox() {
  let box = $("ad-ph");
  if (!box) { const a = $("ad-req"); if (!a) return; a.insertAdjacentHTML("afterend", `<h2>📱 ${bi("طلبات توثيق رقم الهاتف", "Phone number checks")}</h2><div id="ad-ph" class="mebox">…</div>`); box = $("ad-ph"); }
  const fmt = t => t && t.toDate ? new Intl.DateTimeFormat(ar() ? "ar-IQ" : "en-GB", {dateStyle: "medium", timeStyle: "short"}).format(t.toDate()) : "—";
  const draw = async () => { try {
    const s = await db.collection("phones").where("status", "==", "pending").get();
    const want = new URLSearchParams(location.search).get("ph") || "";
    let top = "";
    if (want) { const d = await db.collection("phones").doc(want).get().catch(() => null), x = d && d.exists ? d.data() : null;
      top = !x ? "" : x.status !== "pending" ? `<p class="msg ok" style="margin:0 0 10px">${bi("هذا الطلب حُسم مسبقاً:", "This request was already decided:")} <bdi dir="ltr">${esc(x.phone)}</bdi> → ${x.status === "ok" ? "✓" : "✗"}</p>`
        : `<div class="card" style="border:2px solid #1f8a4c;margin:0 0 12px"><p style="margin:0 0 6px"><b>${esc(x.name)}</b> · <span dir="ltr">${esc(x.email)}</span></p>
          <p style="margin:0 0 6px">${bi("الرقم المطلوب توثيقه:", "Number to confirm:")} <b dir="ltr">${esc(x.phone)}</b> · ${bi("الرمز:", "Code:")} <b dir="ltr">${esc(x.code)}</b></p>
          <p class="note" style="margin:0 0 8px">${bi("قارن الرقم أعلاه برقم المرسل في محادثة الواتساب، والرمز بالرمز في الرسالة. إذا تطابقا اضغط «قبول».", "Compare the number above with the WhatsApp sender's number, and the code with the code in the message. If both match, accept.")}</p>
          <button class="tbtn" type="button" data-ph="ok" data-id="${esc(want)}">✓ ${bi("قبول", "Accept")}</button> <button class="tbtn ghost" type="button" data-ph="no" data-id="${esc(want)}">✗ ${bi("رفض", "Reject")}</button></div>`; }
    box.innerHTML = top + (s.empty ? `<p style="margin:0;opacity:.7">${bi("لا توجد طلبات توثيق.", "No number checks waiting.")}</p>`
      : `<p class="note" style="margin:0 0 8px">${bi("اقبل الطلب فقط إذا وصلتك رسالة واتساب من الرقم نفسه وفيها الرمز نفسه. الطلب المعلَّم 📞 يحتاج مكالمة: اتصل بالرقم واسأله عن الرمز، واقبله إذا طابق.", "Accept only if a WhatsApp message came from that same number with the same code. A 📞 request needs a call: ring the number, ask for the code, accept if it matches.")}</p><div style="overflow-x:auto"><table class="tbl"><tr><th>${bi("الاسم", "Name")}</th><th>${bi("البريد", "Email")}</th><th>${bi("الرقم", "Number")}</th><th>${bi("الرمز", "Code")}</th><th>${bi("الوقت", "Time")}</th><th></th></tr>`
        + s.docs.map(d => { const x = d.data(); return `<tr${d.id === want ? ' style="outline:2px solid #1f8a4c"' : ""}><td>${esc(x.name)}</td><td dir="ltr">${esc(x.email)}</td><td dir="ltr"><a href="https://wa.me/${esc(String(x.phone).replace(/\D/g, ""))}" target="_blank" rel="noopener">${esc(x.phone)}</a></td><td dir="ltr"><b>${esc(x.code)}</b>${isCall(x.code) ? " 📞" : ""}</td><td>${fmt(x.at)}</td><td style="white-space:nowrap"><button class="tbtn" type="button" data-ph="ok" data-id="${d.id}">✓ ${bi("قبول", "Accept")}</button> <button class="tbtn ghost" type="button" data-ph="no" data-id="${d.id}">✗ ${bi("رفض", "Reject")}</button></td></tr>`; }).join("") + `</table></div>`);
    if (want) box.scrollIntoView({behavior: "smooth", block: "start"});
  } catch (x) { box.innerHTML = errMsg(x) + `<br><small>${bi("إن ظهر خطأ صلاحية فانشر قواعد firestore.rules الجديدة في Firebase.", "A permission error means the new firestore.rules still need publishing in Firebase.")}</small>`; } };
  box.onclick = async e => { const b = e.target.closest("[data-ph]"); if (!b) return; b.disabled = true;
    try { await db.collection("phones").doc(b.dataset.id).update({status: b.dataset.ph, okAt: TS()}); draw(); } catch (x) { alert(x.code || x.message); b.disabled = false; } };
  draw();
}
function adminPage() {
  const r = $("admin-root"); if (!r) return;
  const LABS = window.LABS || [], L = Object.fromEntries(LABS.map(l => [l.id, l]));
  const pct = (a, b) => b ? Math.round(100 * a / b) : 0;
  const fmtD = t => t && t.toDate ? new Intl.DateTimeFormat(ar() ? "ar-IQ" : "en-GB", {dateStyle: "medium", timeStyle: "short"}).format(t.toDate()) : "—";
  auth.onAuthStateChanged(async u => {
    $("ad-no").hidden = isAdmin(u); $("ad-yes").hidden = !isAdmin(u);
    if (!u) { $("ad-no").innerHTML = bi("سجّل دخولك بحساب المطور.", "Sign in with the developer account.") + ` <a class="tbtn" href="${loginHref()}">${bi("دخول", "Sign in")}</a>`; return; }
    if (!isAdmin(u)) {
      // say plainly who the visitor is and that this panel is not theirs; the attempt is logged for the developer
      const R = {stu: ["طالب موثّق", "a verified student"], tch: ["أستاذ موثّق", "a verified teacher"], pst: ["طالب (طلب التوثيق قيد المراجعة)", "a student (verification pending)"], ptc: ["أستاذ (طلب التوثيق قيد المراجعة)", "a teacher (verification pending)"], sub: ["مستخدم غير موثّق", "an unverified user"], ban: ["حساب محظور", "a blocked account"]};
      const r = u ? await roleOf(u).catch(() => "sub") : "", w = R[r] || R.sub;
      $("ad-no").innerHTML = u ? `🚫 ${bi(`هذه اللوحة غير مخصّصة لك. أنت حالياً بصفة «${w[0]}»، ولا تملك الصلاحيات اللازمة للوصول إلى لوحة المطوّر؛ فهي لمطوّر الموقع وحده. سُجّلت هذه المحاولة.`, `This panel is not for you. You are currently ${w[1]} and do not have the permissions needed to reach the developer panel; it is for the site developer alone. This attempt has been logged.`)}<br><a class="btn" href="/account.html" style="margin-top:10px">${bi("صفحتي", "My page")}</a>`
        : bi("هذه اللوحة لمطوّر الموقع وحده. سجّل الدخول إن كنت المطوّر.", "This panel is for the site developer alone. Sign in if you are the developer.");
      if (u) MHKA("intrude", "/admin.html"); return; }
    reqBox(u); phoneBox();
    const PH = {}; try { (await db.collection("phones").get()).forEach(d => PH[d.id] = d.data()); } catch (e) {}
    const phCell = id => { const x = PH[id]; return !x ? "—" : x.status === "ok" ? `✓ <bdi dir="ltr">${esc(x.phone)}</bdi>` : x.status === "pending" ? `⏳ <bdi dir="ltr">${esc(x.phone)}</bdi>` : "—"; };
    try {
      const [us, ps, cs] = await Promise.all([db.collection("users").get(), db.collectionGroup("progress").get(),
        db.collection("comments").orderBy("created", "desc").limit(40).get()]);
      const S = {};  // uid -> student
      us.forEach(d => { S[d.id] = Object.assign({done: 0, quizzes: 0, labs: 0}, d.data()); });
      const per = {}; // lab -> stats
      ps.forEach(d => { const uid = d.ref.parent.parent.id, lab = d.id, x = d.data();
        const st = S[uid] || (S[uid] = {name: "—", email: "", done: 0, quizzes: 0, labs: 0});
        if (isAdmin({email: st.email})) return;
        const n = Object.keys(x.done || {}).length, p = per[lab] || (per[lab] = {students: 0, done: 0, qn: 0, qsum: 0});
        p.students++; p.done += n; st.done += n; st.labs++;
        if (x.quiz) { p.qn++; p.qsum += x.quiz.best / x.quiz.n; st.quizzes++; } });
      // the name each person keeps on their profile (exam project) is the one shown here
      try { const ea = examApp(); if (ea) { const pq = await ea.firestore().collection("profiles").get(), PN = {};
        pq.forEach(d => { const x = d.data(); if (x.email && x.name) PN[String(x.email).toLowerCase()] = x.name; });
        Object.values(S).forEach(s => { const n = PN[String(s.email || "").toLowerCase()]; if (n) s.name = n; }); } } catch (e) {}
      const students = Object.entries(S).filter(([id, s]) => !isAdmin({email: s.email}));
      const week = Date.now() - 7 * 864e5;
      const active = students.filter(([, s]) => s.lastSeen && s.lastSeen.toMillis() > week).length;
      const tDone = students.reduce((a, [, s]) => a + s.done, 0), tQ = students.reduce((a, [, s]) => a + s.quizzes, 0);
      $("ad-kpi").innerHTML = [[students.length, "طالب مسجّل", "registered students"], [active, "نشط آخر 7 أيام", "active in the last 7 days"],
        [tDone, "تجربة أُنجزت", "experiments ticked"], [tQ, "اختبار أُدّي", "quizzes taken"], [cs.size, "تعليق حديث", "recent comments"]]
        .map(([v, a, e]) => `<div class="kpi"><b>${v}</b>${bi(a, e)}</div>`).join("");
      $("ad-labs").innerHTML = `<tr><th>${bi("المختبر", "Lab")}</th><th>${bi("طلاب بدأوا", "Students started")}</th><th>${bi("متوسط الإنجاز", "Avg. completion")}</th><th>${bi("أدّوا الاختبار", "Took the quiz")}</th><th>${bi("متوسط أفضل نتيجة", "Avg. best score")}</th></tr>` +
        LABS.map(l => { const p = per[l.id] || {students: 0, done: 0, qn: 0, qsum: 0};
          return `<tr><td><a href="/labs/${l.id}.html">${bi(esc(l.ar), esc(l.en))}</a></td><td>${p.students}</td><td>${l.n ? pct(p.done, p.students * l.n) + "%" : "—"}</td><td>${p.qn}</td><td>${p.qn ? Math.round(100 * p.qsum / p.qn) + "%" : "—"}</td></tr>`; }).join("");
      students.sort((a, b) => (b[1].lastSeen?.toMillis?.() || 0) - (a[1].lastSeen?.toMillis?.() || 0));
      $("ad-st").innerHTML = `<tr><th>${bi("الطالب", "Student")}</th><th>${bi("البريد", "Email")}</th><th>${bi("الهاتف", "Phone")}</th><th>${bi("آخر دخول", "Last visit")}</th><th>${bi("مختبرات", "Labs")}</th><th>${bi("تجارب", "Experiments")}</th><th>${bi("اختبارات", "Quizzes")}</th></tr>` +
        (students.map(([id, s]) => `<tr><td>${esc(s.name)}</td><td dir="ltr">${esc(s.email)}</td><td>${phCell(id)}</td><td>${fmtD(s.lastSeen)}</td><td>${s.labs}</td><td>${s.done}</td><td>${s.quizzes}</td></tr>`).join("") || `<tr><td colspan="7" class="note">${bi("لا يوجد طلاب بعد.", "No students yet.")}</td></tr>`);
      $("ad-cm").innerHTML = cs.docs.map(d => { const c = d.data(), l = L[c.lab] || {ar: c.lab, en: c.lab};
        return `<article class="cm"><div class="cmh"><b>${esc(c.name)}</b><a href="/labs/${esc(c.lab)}.html#comments" style="color:var(--cu)">${bi(esc(l.ar), esc(l.en))}</a><time>${fmtD(c.created)}</time>${c.admin ? `<span class="chip" style="font-size:12px">${bi("ردّك", "You")}</span>` : ""}</div><p>${esc(c.text).replace(/\n/g, "<br>")}</p></article>`; }).join("")
        || `<p class="note">${bi("لا توجد تعليقات بعد.", "No comments yet.")}</p>`;
      $("ad-upd").textContent = fmtD({toDate: () => new Date()});
    } catch (x) { $("ad-kpi").innerHTML = errMsg(x); }
  });
}

auth.onAuthStateChanged(drawBar); drawBar(null);
auth.onAuthStateChanged(u => { window.__mhkGateDone = 1; const go = () => gate(u); if (document.body) go(); else document.addEventListener("DOMContentLoaded", go); });
loginPage(); labPage(); accountPage(); hubPage(); adminPage();
/* ---------- time in the labs: per lab and per experiment ----------
   Every 15 s that a signed-in person has a lab page or a simulator open, visible and in focus, the time goes to the
   experiment they are on: on a lab page the experiment last opened (watch / simulation / manual) in the past 10 min,
   else the one in the middle of the screen; on a simulator page the simulator itself. A lab's total is the sum of its
   experiments. Kept in labtime/{email}/labs/{lab} = {title, total, exps: {key: {t, s}}, at}; read by the person, by
   teachers and by the developer. */
const LAB_KEY = (() => { let m = PATH.match(/^\/labs\/([a-z0-9-]+)\.html$/); if (m) return {lab: m[1], kind: "lab"};
  m = PATH.match(/^\/vlab\/([a-z0-9-]+)\//); if (m) return {lab: "vlab-" + m[1], kind: "sim"};
  m = PATH.match(/^\/sim\/([a-z0-9-]+)\.html$/); if (m) return {lab: "sim-" + m[1], kind: "sim"}; return null; })();
function labTimer(u) {
  if (!LAB_KEY || !db || !u || !u.email || labTimer.on) return; labTimer.on = true;
  const em = u.email.toLowerCase(), ref = db.collection("labtime").doc(em).collection("labs").doc(LAB_KEY.lab);
  const title = () => { const h = document.querySelector("h1"), a = h && h.querySelector('[lang="ar"]');
    return ((a || h || {}).textContent || document.title || LAB_KEY.lab).replace(/\s+/g, " ").trim().slice(0, 80); };
  let picked = null, pickedAt = 0, acc = {}, last = Date.now();
  document.addEventListener("click", e => { const li = e.target.closest && e.target.closest('li[id^="e"]'); if (li && /^e\d+$/.test(li.id)) { picked = li; pickedAt = Date.now(); } }, true);
  const expNow = () => {
    if (LAB_KEY.kind === "sim") return {k: "sim", t: "المحاكي الافتراضي"};
    let li = picked && Date.now() - pickedAt < 600000 ? picked : null;
    if (!li) { const mid = innerHeight / 2; let best = 1e9;
      document.querySelectorAll('li[id^="e"]').forEach(x => { if (!/^e\d+$/.test(x.id)) return; const r = x.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) return;
        const d = Math.abs((r.top + r.bottom) / 2 - mid); if (d < best) { best = d; li = x; } }); }
    if (!li) return {k: "page", t: document.documentElement.dataset.lang === "en" ? "Lab page" : "صفحة المختبر"};
    const n = +li.id.slice(1) + 1, ar = (li.querySelector('[lang="ar"]:nth-of-type(2)') || {}).textContent || "";
    const names = [...li.querySelectorAll('[lang="ar"]')].map(x => x.textContent.trim()).filter(t => t && !/^التجربة/.test(t) && !/شاهد|المحاكاة|أنجزت|الملزمة/.test(t));
    return {k: "e" + n, t: `التجربة ${n}${names[0] ? " · " + names[0] : ""}`.slice(0, 80)};
  };
  // the rules take one write per 50 s and at most 75 s of time in it: anything above waits for the next one
  let sentAt = 0;
  const flush = () => { if (!Object.keys(acc).length || Date.now() - sentAt < 52000) return; sentAt = Date.now();
    const sent = {}; let left = 70; for (const k in acc) { const s = Math.min(left, acc[k].s); if (s <= 0) continue; sent[k] = {t: acc[k].t, s}; left -= s; acc[k].s -= s; if (acc[k].s <= 0) delete acc[k]; }
    const keys = Object.keys(sent), FV = firebase.firestore.FieldValue, up = {title: title(), kind: LAB_KEY.kind, at: FV.serverTimestamp()}; let tot = 0;
    keys.forEach(k => { up["exps." + k + ".s"] = FV.increment(sent[k].s); up["exps." + k + ".t"] = sent[k].t; tot += sent[k].s; }); up.total = FV.increment(tot);
    ref.update(up).catch(() => ref.set({title: title(), kind: LAB_KEY.kind, total: tot, exps: Object.fromEntries(keys.map(k => [k, {t: sent[k].t, s: sent[k].s}])), at: FV.serverTimestamp()}, {merge: true}).catch(() => {
      Object.keys(sent).forEach(k => { acc[k] = acc[k] || {t: sent[k].t, s: 0}; acc[k].s += sent[k].s; }); })); };
  setInterval(() => { const now = Date.now(), dt = Math.min(30, Math.round((now - last) / 1000)); last = now;
    if (document.hidden || !document.hasFocus()) return;
    const x = expNow(); acc[x.k] = acc[x.k] || {t: x.t, s: 0}; acc[x.k].s += dt; acc[x.k].t = x.t; }, 15000);
  setInterval(flush, 60000); addEventListener("pagehide", flush); document.addEventListener("visibilitychange", () => { if (document.hidden) flush(); });
}
if (LAB_KEY && firebase.auth) firebase.auth().onAuthStateChanged(u => { if (u) labTimer(u); });

// the level score: app time + time in the labs + 30 min for each experiment marked done + an hour for each evaluation point (Plus) + a promotion's minutes (hours: 5 / 15 / 30 / 50)
// The time in the app moves every 2 minutes, and each move used to read all the lab, experiment and library records again. A person's own
// records are now kept for 15 minutes (in this browser) and read again at once when an experiment is marked or a question is written.
// now = what a listener already holds: {app: minutes in the app, mt: the merits record}.
const PARTS_MIN = 15, PARTS = {}, partsKey = uid => "mhk-parts:" + uid;
const partsDrop = uid => { delete PARTS[uid]; try { localStorage.removeItem(partsKey(uid)); } catch (e) {} };
function labParts(uid, em, own) {
  if (own) { if (PARTS[uid]) { if (Date.now() - PARTS[uid].t < PARTS_MIN * 6e4) return PARTS[uid].p; delete PARTS[uid]; }
    try { const k = JSON.parse(localStorage.getItem(partsKey(uid)) || "null"); if (k && k.em === em && Date.now() - k.t < PARTS_MIN * 6e4 && k.t <= Date.now()) return Promise.resolve(k.v); } catch (e) {} }
  const d = firebase.firestore(), t = Date.now(); let whole = true; const miss = () => { whole = false; return null; }, rows = q => q ? q.docs.map(x => x.data() || {}) : [];
  const p = Promise.all([d.collection("labtime").doc(em).collection("labs").get().catch(miss), d.collection("users").doc(uid).collection("progress").get().catch(miss),
    d.collection("labtime").doc(em).collection("read").get().catch(miss),
    d.collection("merits").doc(em).get().then(x => x.data() || {}).catch(miss),   // evaluation points and promotion (assets/merit.js)
    d.collection("talk").doc(uid).get().then(x => x.data() || {}).catch(miss)])   // questions, answers to classmates, answers found helpful (lab pages)
    .then(([lt, pg, rd, mt, tk]) => { const sum = q => rows(q).reduce((a, x) => a + (x.total || 0), 0);
      const v = {lab: sum(lt), read: sum(rd), done: rows(pg).reduce((a, x) => a + Object.values(x.done || {}).filter(Boolean).length, 0),
        plus: (mt || {}).plus || 0, boost: (mt || {}).boost || 0, n: (tk || {}).n || 0, h: (tk || {}).h || 0};
      if (own && PARTS[uid] && PARTS[uid].p === p) { if (whole) try { localStorage.setItem(partsKey(uid), JSON.stringify({t, em, v})); } catch (e) {} else delete PARTS[uid]; }
      return v; });
  if (own) PARTS[uid] = {t, p}; return p;
}
async function labScore(uid, email, now) {
  const d = firebase.firestore(), em = (email || "").toLowerCase(), self = firebase.auth().currentUser, own = !!self && self.uid === uid && (self.email || "").toLowerCase() === em; now = now || {};
  const [app, k] = await Promise.all([now.app !== undefined ? now.app : d.collection("users").doc(uid).get().then(x => (x.data() || {}).usageMin || 0).catch(() => 0), labParts(uid, em, own)]);
  if (own && now.mt && (k.plus !== (now.mt.plus || 0) || k.boost !== (now.mt.boost || 0))) { k.plus = now.mt.plus || 0; k.boost = now.mt.boost || 0;   // a new evaluation point stays in the kept copy
    try { const o = JSON.parse(localStorage.getItem(partsKey(uid)) || "null"); if (o) { o.v = k; localStorage.setItem(partsKey(uid), JSON.stringify(o)); } } catch (e) {} }
  const lab = k.lab / 60, done = k.done;
  // reading time in the library (labtime/{email}/read), in minutes, kept within the time in the app like the lab time
  const read = Math.min(Math.round(k.read / 60), app + 10);
  const labM = Math.min(Math.round(lab), app + 10), r = {app, lab: labM, read, done};
  const mt = now.mt || k, plus = mt.plus || 0, boost = mt.boost || 0, talk = k.n * 5 + k.h * 30;
  r.points = app + labM + read + done * 30 + plus * 60 + boost + talk;   // the rule checks this sum exactly
  if (plus) r.plus = plus; if (boost) r.boost = boost; if (talk) r.talk = talk;
  // the level score card for lists (developer, teachers): labtime/{email} = {uid, app, lab, done, points}
  const me = firebase.auth().currentUser;
  // written only when the score changed, and at most once in 10 minutes (the free plan counts every write)
  if (me && me.uid === uid) { const k = "mhk-score:" + uid, sig = [r.app, r.lab, r.read, r.done, plus, boost, talk].join("|"); let was = {}; try { was = JSON.parse(localStorage.getItem(k) || "{}"); } catch (e) {}
    if (was.s !== sig && Date.now() - (was.t || 0) > 600000) { const keep = v => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }; keep({s: sig, t: Date.now()});
      d.collection("labtime").doc(em).set(Object.assign({uid}, r, {at: firebase.firestore.FieldValue.serverTimestamp()})).catch(() => keep({s: "", t: Date.now()})); } }
  return r;
}
const hms = s => { s = Math.round(s || 0); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(x).padStart(2, "0")}` : `${m}:${String(x).padStart(2, "0")}`; };
// a table of one person's time per lab and per experiment (for the person, their teacher and the developer)
async function labTimeHTML(email) {
  const q = await firebase.firestore().collection("labtime").doc((email || "").toLowerCase()).collection("labs").get();
  if (q.empty) return `<p style="opacity:.7;margin:6px 0">${bi("لا يوجد وقت مسجّل في المختبرات بعد.", "No lab time recorded yet.")}</p>`;
  const labs = q.docs.map(x => x.data()).sort((a, b) => (b.total || 0) - (a.total || 0)), all = labs.reduce((a, l) => a + (l.total || 0), 0);
  const esc2 = t => String(t ?? "").replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
  return `<p style="margin:6px 0"><b>${bi("الوقت الكلي في المختبرات:", "Total lab time:")}</b> <span dir="ltr">${hms(all)}</span></p>` + labs.map(l => {
    const ex = Object.entries(l.exps || {}).sort((a, b) => { const n = k => k[0] === "e" ? +k.slice(1) : 999; return n(a[0]) - n(b[0]); });
    return `<details style="margin:4px 0"><summary style="cursor:pointer"><b>${esc2(l.title)}</b> · <span dir="ltr">${hms(l.total)}</span></summary>
      <table style="border-collapse:collapse;margin:6px 0 8px;font-size:.92em">${ex.map(([k, v]) => `<tr><td style="padding:3px 10px;border-bottom:1px solid rgba(127,127,127,.2)">${esc2(v.t || k)}</td><td dir="ltr" style="padding:3px 10px;border-bottom:1px solid rgba(127,127,127,.2)">${hms(v.s)}</td></tr>`).join("")}</table></details>`; }).join("");
}
window.MHKLab = {score: labScore, fresh: partsDrop, html: labTimeHTML, hms};
// my own lab time on "My page"
if (PATH === "/account.html" && firebase.auth) firebase.auth().onAuthStateChanged(async u => { if (!u || document.getElementById("my-labtime")) return;
  const host = document.querySelector("main") || document.body, box = document.createElement("section"); box.id = "my-labtime"; box.className = "card"; box.style.marginTop = "14px";
  box.innerHTML = `<h2 style="margin-top:0">⏱️ ${bi("وقتي في المختبرات", "My time in the labs")}</h2><div>…</div>`; host.appendChild(box);
  try { box.querySelector("div").innerHTML = await labTimeHTML(u.email); } catch (e) { box.querySelector("div").textContent = e.code || String(e); }
  levelCard(u, host).catch(e => console.warn("level", e)); });

/* ---------- My page: the student's level, what it opens, and what the next ones add; level 5 prints a certificate
   and may join the distinguished board (stars/{uid}, which the rules allow only with 50 hours on the score card) ---------- */
async function levelCard(u, host) {
  const SN = window.SiteNav; if (!SN || !SN.PERKS) return;
  const role = await roleOf(u).catch(() => "sub");
  if (role === "tch") { const sc = await labScore(u.uid, (u.email || "").toLowerCase()).catch(() => null), pts = sc ? sc.points : 0; if (SN.level("tch", pts).n < SN.topLevel("tch")) return;   // the distinguished teacher's certificate
    const b = document.createElement("section"); b.className = "card"; b.style.marginTop = "14px"; b.innerHTML = `<h2 style="margin-top:0">🎖️ ${bi("مستواك", "Your level")}</h2><p>${SN.levelBadge("tch", pts)}</p><button class="btn" type="button">🏆 ${bi("شهادة التميّز (PDF)", "Certificate of distinction (PDF)")}</button>`; b.querySelector("button").onclick = () => certificate(u.displayName || u.email, pts, true); host.appendChild(b); return; }
  if (role !== "stu") return;
  const em = (u.email || "").toLowerCase(), sc = await labScore(u.uid, em).catch(() => null), min = sc ? sc.points : 0, lv = SN.level("stu", min), L = SN.LEVELS.stu;
  try { localStorage.setItem("mhk-lvl", JSON.stringify({role: "stu", n: lv.n})); } catch (e) {}
  dispatchEvent(new CustomEvent("mhk-level"));
  const box = document.createElement("section"); box.id = "my-level"; box.className = "card"; box.style.marginTop = "14px";
  const next = L[lv.n], left = lv.next ? lv.next - min : 0, from = SN.LEVEL_MIN[lv.n - 1], pct = lv.next ? Math.round((min - from) / (lv.next - from) * 100) : 100;
  const row = (x, i) => `<li style="margin:3px 0">${i < lv.n ? "✅" : "🔒"} ${bi(x[0], x[1])}${i < lv.n ? "" : ` <small style="opacity:.7">(${bi("المستوى", "level")} ${i + 1})</small>`}</li>`;
  box.innerHTML = `<h2 style="margin-top:0">🎖️ ${bi("مستواك وصلاحياتك", "Your level and what it opens")}</h2>
    <p style="margin:0 0 8px">${SN.levelBadge("stu", min)} <b>${SN.nameHTML(u.displayName || em, "stu", lv.n, esc(u.displayName || em))}</b></p>
    <div style="height:14px;border-radius:99px;background:rgba(127,127,127,.22);overflow:hidden"><div style="height:100%;width:${pct}%;background:${L[lv.n - 1][3]}"></div></div>
    <p style="margin:6px 0 10px">${next ? `⬆️ ${bi(`باقي لك <b>${SN.usageText(Math.max(1, left))}</b> لتصل المستوى ${lv.n + 1} «${next[1]}» ${next[0]}`, `<b>${SN.usageText(Math.max(1, left))}</b> to level ${lv.n + 1}, ${next[2]} ${next[0]}`)}` : `👑 ${bi("وصلت أعلى مستوى. أنت من الطلبة المميّزين!", "You reached the top level.")}`}</p>
    <ul style="margin:0;padding-inline-start:20px">${SN.PERKS.map((ps, i) => ps.map(x => row(x, i)).join("")).join("")}</ul>
    <div id="lv-plus" style="margin-top:12px"></div><div id="lv-top" style="margin-top:12px"></div><div id="lv-board" style="margin-top:12px"></div>`;
  host.appendChild(box);
  if (sc && sc.plus) db.collection("plus").where("em", "==", em).get().then(q => { const P = q.docs.map(d => d.data()).sort((a, b) => (b.at ? b.at.toMillis() : 0) - (a.at ? a.at.toMillis() : 0));
    if (P.length) box.querySelector("#lv-plus").innerHTML = `<details><summary style="cursor:pointer"><b>⭐ ${bi(`نقاط التقييم من أساتذتك (${P.length})`, `Evaluation points from your teachers (${P.length})`)}</b></summary>${P.slice(0, 30).map(p => `<p style="margin:6px 0">⭐ ${esc(p.reason)}<br><small style="opacity:.75">${esc(p.byName)}${p.at ? " · " + new Date(p.at.toMillis()).toLocaleDateString(document.documentElement.dataset.lang === "en" ? "en-GB" : "ar-IQ") : ""}</small></p>`).join("")}</details>`; }).catch(() => {});
  const top = box.querySelector("#lv-top"), board = box.querySelector("#lv-board"), ref = db.collection("stars").doc(u.uid);
  if (lv.n >= 5) {
    const on = await ref.get().then(d => d.exists).catch(() => false);
    top.innerHTML = `<button class="btn" type="button" id="lv-cert">🏆 ${bi("شهادة التميّز (PDF)", "Certificate of distinction (PDF)")}</button>
      <button class="btn ghost" type="button" id="lv-star">${on ? bi("إخفاء اسمي من لوحة المتميّزين", "Take my name off the board") : bi("أظهر اسمي في لوحة المتميّزين", "Show my name on the board")}</button>`;
    top.querySelector("#lv-cert").onclick = () => certificate(u.displayName || em, min);
    top.querySelector("#lv-star").onclick = async () => { try { if (on) await ref.delete(); else await ref.set({name: String(u.displayName || em.split("@")[0]).slice(0, 80), at: firebase.firestore.FieldValue.serverTimestamp()}); box.remove(); levelCard(u, host); } catch (e) { top.insertAdjacentHTML("beforeend", `<p class="msg err">${esc(e.code || String(e))}</p>`); } };
  }
  try { const q = await db.collection("stars").orderBy("at", "desc").limit(30).get();
    if (!q.empty) board.innerHTML = `<b>👑 ${bi("لوحة المتميّزين", "Distinguished board")}</b><div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px">${q.docs.map(d => `<span style="border:1.5px solid #c58a00;border-radius:999px;padding:2px 10px">${SN.nameHTML(d.data().name || "", "stu", 5, esc(d.data().name || ""))}</span>`).join("")}</div>`; } catch (e) {}
}
function certificate(name, min, tch) {
  const w = window.open("", "_blank"); if (!w) return;
  const d = new Date().toLocaleDateString("ar-IQ", {year: "numeric", month: "long", day: "numeric"}), id = "EE5-" + Date.now().toString(36).toUpperCase();
  w.document.write(`<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>شهادة تميّز</title><style>@page{size:A4 landscape;margin:12mm}body{font-family:Tahoma,Arial;margin:0;color:#1f2937}
  .c{border:10px double #c58a00;border-radius:18px;padding:40px 50px;text-align:center;min-height:150mm;display:flex;flex-direction:column;justify-content:center;gap:14px}
  h1{color:#c58a00;font-size:40px;margin:0}.n{font-size:34px;font-weight:800;color:#0b4f6c}.s{display:flex;justify-content:space-between;margin-top:40px;font-size:15px}.bar{text-align:center;margin:10px}@media print{.bar{display:none}}</style></head><body>
  <div class="bar"><button onclick="print()">🖨️ طباعة / حفظ PDF</button></div>
  <div class="c"><div style="font-size:18px">جامعة واسط · كلية الهندسة · قسم الهندسة الكهربائية · بوابة الهندسة الكهربائية</div><h1>👑 شهادة تميّز</h1>
  <div style="font-size:20px">تُمنح هذه الشهادة إلى ${tch ? "الأستاذ" : "الطالب"}</div><div class="n">${esc(name)}</div>
  <div style="font-size:19px;line-height:1.9">لبلوغه ${tch ? "المستوى الرابع «أستاذ مميّز»" : "المستوى الخامس «طالب مميّز»"} في بوابة الهندسة الكهربائية، برصيد ${Math.floor(min / 60)} ساعة من العمل في التطبيق والمختبرات الافتراضية والتجارب المنجزة${tch ? "" : " وتقييمات الأساتذة"}.</div>
  <div class="s"><div>التاريخ: ${d}<br>رمز الشهادة: <span dir="ltr">${id}</span></div><div>محمد حمزة خضر<br>مطوّر البوابة</div></div></div></body></html>`);
  w.document.close();
}
})();


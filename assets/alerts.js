/* Owner alerts (window.MHKA).
   Any visitor's page reports an event worth the owner's attention: a new student or teacher request, a capture or print
   attempt, developer tools, a refused write (someone trying what their account may not do), a banned account at work,
   an exam student leaving the exam window, or a non-owner opening an owner page.
   Each report goes three ways:
     1. the private "alerts" list in Firestore (project ee-hub; only the owner reads it), shown live in the owner dashboard;
     2. a phone push through ntfy (app "ntfy", subscribe to the topic below) — short text, no email addresses;
     3. an email through FormSubmit to the address the owner saves in the dashboard (config/alerts.mail);
        the first email asks the owner to press "Activate" once.
   The owner's own actions never raise alerts (owners are recognised by a hash of their email, so no address sits here).
   Repeats of one kind from one page are held back for a while. */
(function () {
  "use strict";
  if (window.MHKA) return;
  const OWNER_H = ["0914ccba8b14847d89959aca", "ff7fc5cb33b97221bd9e26d6"];   // sha-256 of the owner emails, first 24 hex
  const TOPIC = "mhk-ee-rxpol8rl9m5r8fnww6";
  const DASH = "https://mohammedkk.github.io/exam/teacher.html?admin#tab=alerts";
  // kind: [Arabic title, English title, ntfy priority 1..5, ntfy tag, minutes between repeats from one page, email?]
  const KINDS = {
    req:      ["📥 طلب انضمام طالب جديد", "New student request", 4, "inbox_tray", 0, 1],
    treq:     ["👨‍🏫 طلب أستاذ جديد", "New teacher request", 4, "inbox_tray", 0, 1],
    capture:  ["📸 محاولة تصوير أو طباعة", "Capture or print attempt", 4, "camera", 3, 1],
    devtools: ["🛠️ فتح أدوات المطوّر", "Developer tools opened", 3, "wrench", 10, 1],
    deny:     ["⛔ محاولة إجراء غير مسموح", "Refused action", 5, "no_entry", 5, 1],
    intrude:  ["🚨 محاولة دخول صفحة المالك", "Owner page opened by someone else", 5, "rotating_light", 5, 1],
    banned:   ["🚫 حساب محظور يحاول الدخول", "Banned account active", 4, "no_entry_sign", 60, 1],
    exam:     ["⚠️ خروج من نافذة الامتحان", "Left the exam window", 3, "warning", 2, 0],
    test:     ["🔔 تنبيه تجريبي", "Test alert", 3, "bell", 0, 1]
  };
  const hex = async s => { const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(s || "").toLowerCase()));
    return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("").slice(0, 24); };
  const isOwner = async em => { try { return !!em && OWNER_H.includes(await hex(em)); } catch (e) { return false; } };
  const fb = () => window.firebase && window.firebase.apps && window.firebase.apps.length ? window.firebase : null;
  const who = () => {
    try { const f = fb(); if (!f) return null; let u = f.app().auth().currentUser;
      if (!u) try { u = f.app("exam").auth().currentUser; } catch (e) {}
      return u ? {uid: u.uid, email: (u.email || "").toLowerCase(), name: u.displayName || ""} : null; } catch (e) { return null; }
  };
  const held = kind => {   // one report of a kind per page during its quiet time
    const k = KINDS[kind], key = "mhka:" + kind + ":" + location.pathname, now = Date.now();
    try { const t = +sessionStorage.getItem(key) || 0; if (now - t < Math.max(1500, (k[4] || 0) * 60000)) return true; sessionStorage.setItem(key, now); } catch (e) {}
    return false;
  };
  const clip = (s, n) => String(s == null ? "" : s).replace(/\s+/g, " ").trim().slice(0, n);
  let mailP = null;   // the owner's alert address, read once per page from config/alerts
  const mailTo = () => mailP || (mailP = (async () => { try { const f = fb(); if (!f || !f.firestore) return "";
    const d = await f.app().firestore().collection("config").doc("alerts").get(); return d.exists ? String(d.data().mail || "") : ""; } catch (e) { return ""; } })());

  async function send(kind, detail, opt) {
    opt = opt || {};
    const k = KINDS[kind]; if (!k) return;
    const u = who();
    if (u && kind !== "test" && await isOwner(u.email)) return;
    if (!u && !/^(req|treq|test)$/.test(kind)) return;   // anonymous visitors on public pages do not page the owner
    if (!opt.force && held(kind)) return;
    const name = clip(opt.name || (u && u.name) || (u ? u.email.split("@")[0] : "زائر / visitor"), 60);
    const page = clip(location.pathname + location.search, 120), d = clip(detail, 300);
    const when = new Date().toLocaleString("en-GB", {timeZone: "Asia/Baghdad", hour12: false});
    // 1. the private list (only for a signed-in visitor; the rules accept only these fields)
    try { const f = fb();
      if (u && f && f.firestore) f.app().firestore().collection("alerts").add({
        kind, detail: d, page, name, email: clip(u.email, 120), uid: u.uid, ua: clip(navigator.userAgent, 160), seen: false,
        at: f.firestore.FieldValue.serverTimestamp()}).catch(() => {});
    } catch (e) {}
    // 2. phone push: a plain POST (no custom headers, so no CORS preflight), options in the query
    try { const q = new URLSearchParams({title: k[0], priority: String(k[2]), tags: k[3], click: DASH});
      fetch(`https://ntfy.sh/${TOPIC}?${q}`, {method: "POST", body: `${name} · ${d || page}`.slice(0, 200), keepalive: true}).catch(() => {});
    } catch (e) {}
    // 3. email
    if (k[5]) try { const to = await mailTo();
      if (to) fetch("https://formsubmit.co/ajax/" + encodeURIComponent(to), {method: "POST", headers: {"Content-Type": "application/json", Accept: "application/json"}, keepalive: true,
        body: JSON.stringify({_subject: `${k[0]} | ${k[1]} — بوابة الهندسة الكهربائية`, _template: "table", _captcha: "false",
          "النوع / Kind": `${k[0]} (${k[1]})`, "الشخص / Who": name + (u ? ` <${u.email}>` : ""), "التفاصيل / Detail": d || "—",
          "الصفحة / Page": location.origin + page, "الوقت (بغداد) / Time": when, "لوحة التنبيهات / Dashboard": DASH})}).catch(() => {});
    } catch (e) {}
  }

  window.MHKA = {send, KINDS, TOPIC, isOwner};

  /* ---- watchers on every page that loads this file ---- */
  addEventListener("keydown", e => {
    const k = (e.key || "").toLowerCase();
    if (k === "printscreen" || (e.metaKey && e.shiftKey && /^[345s]$/.test(k)) || ((e.ctrlKey || e.metaKey) && k === "p"))
      send("capture", k === "printscreen" ? "Print Screen" : (k === "p" ? "Ctrl/Cmd + P" : "Win/Cmd + Shift + " + k.toUpperCase()));
    else if (k === "f12" || ((e.ctrlKey || e.metaKey) && e.shiftKey && /^[ijc]$/.test(k)) || (e.metaKey && e.altKey && /^[ij]$/.test(k)))
      send("devtools", (e.ctrlKey ? "Ctrl+" : e.metaKey ? "Cmd+" : "") + (e.shiftKey ? "Shift+" : "") + (e.key || ""));
  }, true);
  addEventListener("keyup", e => { if ((e.key || "").toLowerCase() === "printscreen") send("capture", "Print Screen"); }, true);
  addEventListener("beforeprint", () => send("capture", "print dialog"));
  // a Firestore write the rules refused: someone tried something their account may not do
  addEventListener("unhandledrejection", e => { const r = e.reason, c = r && (r.code || "");
    if (/permission-denied/.test(c)) send("deny", clip(r.message || c, 200)); });
})();

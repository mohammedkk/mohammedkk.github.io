/* In-app security reports: authenticated, atomic per-user/per-kind quota. Never relay personal data from browsers to external webhooks. */
(function () {
  "use strict";
  if (window.MHKA) return;
  const OWNER_H = ["0914ccba8b14847d89959aca", "ff7fc5cb33b97221bd9e26d6"];   // sha-256 of the owner emails, first 24 hex
  const DASH = "https://mohammedkk.github.io/exam/teacher.html?admin#tab=alerts";
  // kind: [Arabic title, English title, priority 1..5, tag, minutes between repeats from one page,
  //        outside the site (email and WhatsApp): 0 never, 1 always, 2 only when repeated (DENY_N times in DENY_MIN minutes)]
  const KINDS = {
    req:      ["📥 طلب انضمام طالب جديد", "New student request", 4, "inbox_tray", 0, 0],
    treq:     ["👨‍🏫 طلب أستاذ جديد", "New teacher request", 4, "inbox_tray", 0, 0],
    capture:  ["📸 محاولة تصوير أو طباعة", "Capture or print attempt", 4, "camera", 3, 0],
    devtools: ["🛠️ فتح أدوات المطوّر", "Developer tools opened", 3, "wrench", 10, 0],
    deny:     ["⛔ محاولة إجراء غير مسموح", "Refused action", 5, "no_entry", 5, 2],
    intrude:  ["🚨 محاولة دخول صفحة المطور", "Developer page opened by someone else", 5, "rotating_light", 5, 1],
    banned:   ["🚫 حساب محظور يحاول الدخول", "Banned account active", 4, "no_entry_sign", 60, 1],
    phone:    ["📱 طلب توثيق رقم عبر واتساب", "WhatsApp number check", 3, "iphone", 0, 0],
    auto:     ["✅ توثيق آلي", "Verified automatically", 2, "white_check_mark", 0, 0],
    exam:     ["⚠️ خروج من نافذة الامتحان", "Left the exam window", 3, "warning", 2, 0],
    help:     ["🤖 مستخدم يواجه مشكلة ولم يصل إلى حل", "A user is stuck", 4, "robot", 1, 0],
    helpask:  ["💬 مستخدم يطلب مساعدة", "A user asks for help", 4, "speech_balloon", 0, 0],
    helpok:   ["✅ حُلّت مشكلة مستخدم", "A user's problem was solved", 2, "white_check_mark", 0, 0],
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
  // one refused write may be a slip or a fault of ours; many in a row are someone trying
  const DENY_N = 5, DENY_MIN = 10;
  const burst = () => { const key = "mhka:burst", now = Date.now();
    try { const a = JSON.parse(sessionStorage.getItem(key) || "[]").filter(t => now - t < DENY_MIN * 60000); a.push(now);
      const hit = a.length >= DENY_N; sessionStorage.setItem(key, JSON.stringify(hit ? [] : a)); return hit; } catch (e) { return false; } };
  const clip = (s, n) => String(s == null ? "" : s).replace(/\s+/g, " ").trim().slice(0, n);

  async function send(kind, detail, opt) {
    opt = opt || {};
    const k = KINDS[kind]; if (!k) return;
    const u = who();
    if (u && kind !== "test" && await isOwner(u.email)) return;
    if (!u && !/^(req|treq|test)$/.test(kind)) return;   // anonymous visitors on public pages do not page the owner
    const out = k[5] === 1 || (k[5] === 2 && burst());   // leaves the site only for a danger
    if (!opt.force && held(kind) && !(out && k[5] === 2)) return;
    const name = clip(opt.name || (u && u.name) || (u ? u.email.split("@")[0] : "زائر / visitor"), 60);
    const page = clip(location.pathname + location.search, 120), d = clip(detail, 300);
    // Firestore rules enforce one event per account and kind per minute, even when browser storage is cleared.
    // Require the site-project identity (never write an exam-project UID to the site).
    try { const f = fb(), su = f && f.app().auth().currentUser;
      if (!su || !u || su.uid !== u.uid || !f.firestore) return;
      const db = f.app().firestore(), ref = db.collection("alerts").doc(), batch = db.batch();
      const at = f.firestore.FieldValue.serverTimestamp();
      batch.set(ref, {kind, detail: d, page: clip(location.pathname, 120), name, email: clip(u.email, 120), uid: u.uid,
        ua: clip(navigator.userAgent, 160), seen: false, at});
      batch.set(db.collection("alertQuota").doc(u.uid).collection("kinds").doc(kind), {at, alertId: ref.id});
      await batch.commit(); return true;
    } catch (e) { /* Reports are best-effort; rules may reject repeated events. */ }
  }

  window.MHKA = {send, KINDS, isOwner};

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

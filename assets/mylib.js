/* «مكتبتي» (my library): every person's own shelf, kept in their account and shown on their page.
   - library.html: each book has ☆ favourite / to read / read; opening a book in the reader puts it under "reading now",
     and its last page puts it under "read".
   - account.html (#mylib): favourites, reading now, read, to read, and the notes written in the reader and on the lab pages.
   One record per book: users/{uid}/notes/bs-<hash> {kind:"libraryShelf", book, title, fav, st: ""|"todo"|"now"|"read", page, pages}.
   Notes themselves stay where they are (kind "library"); the person alone can read any of it. */
(() => {
"use strict";
if (window.MHKShelf || !window.firebase) return;
const root = document.documentElement, L = (a, e) => root.dataset.lang === "en" ? e : a, bi = (a, e) => `<span lang="ar">${a}</span><span lang="en">${e}</span>`;
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
const ST = {todo: ["🔖", "سأقرؤها", "To read"], now: ["📖", "أقرؤها الآن", "Reading now"], read: ["✅", "قرأتها", "Read"]};
let uid = null, ref = null, off = null, offN = null, shelf = new Map(), notes = [], ready = false, err = "", subs = new Set();
const tell = () => subs.forEach(f => { try { f(); } catch (e) {} });
const idOf = async book => "bs-" + [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(book)))].slice(0, 8).map(b => b.toString(16).padStart(2, "0")).join("");
const okUser = u => !!u && !window.MHKV && !!u.email && (u.emailVerified || u.providerData.some(p => p.providerId === "google.com"));
const auth = () => { try { return firebase.auth(); } catch (e) { return null; } };
function start() {
  const a = auth(); if (!a) { setTimeout(start, 400); return; }
  a.onAuthStateChanged(u => { if (off) off(); if (offN) offN(); off = offN = null; shelf = new Map(); notes = []; ready = false; err = "";
    uid = okUser(u) ? u.uid : null; ref = uid ? firebase.firestore().collection("users").doc(uid).collection("notes") : null; tell(); if (!ref) return;
    const bad = e => { err = e.code || String(e); ready = true; tell(); };
    off = ref.where("kind", "==", "libraryShelf").onSnapshot(q => { shelf = new Map(q.docs.map(d => [d.data().book, d.data()])); ready = true; tell(); }, bad);
    if (document.getElementById("mylib")) offN = ref.where("kind", "==", "library").onSnapshot(q => { notes = q.docs.map(d => d.data()); tell(); }, bad); });
}
// one change to a book's record; a record with nothing left on it is removed
async function put(book, title, ch) {
  if (!ref) { location.href = "/login.html?next=" + encodeURIComponent(location.pathname + location.search + location.hash); return; }
  const o = shelf.get(book) || {}, x = {kind: "libraryShelf", book: String(book).slice(0, 200), title: String(title || o.title || "").slice(0, 200), fav: !!o.fav, st: o.st || "", page: o.page || 0, pages: o.pages || 0, ...ch};
  x.text = x.title || "book"; shelf.set(book, x); tell(); const r = ref.doc(await idOf(book));
  try { if (!x.fav && !x.st) { shelf.delete(book); tell(); await r.delete(); } else await r.set({...x, updated: firebase.firestore.FieldValue.serverTimestamp()}); }
  catch (e) { err = e.code || String(e); tell(); }
}
window.MHKShelf = {get: b => shelf.get(b) || null, put, on: f => { subs.add(f); f(); }, signedIn: () => !!ref};

/* ---- the reader tells which page is open (assets/library-reader.js) ---- */
let rt = 0;
addEventListener("mhk-reading", e => { const {book, title, page, pages} = e.detail; clearTimeout(rt); if (!book || book === "general") return;
  rt = setTimeout(() => { if (!ref || !ready) return; const o = shelf.get(book) || {}, end = pages > 1 && page >= pages;
    const st = end ? "read" : o.st === "read" ? "read" : "now"; if (o.st === st && o.page === page) return;
    put(book, title, {st, page, pages}); }, 4000); });   // four seconds on a page, so leafing through does not write each page

/* ---- time spent reading each source: labtime/{email}/read/<bs-hash> = {book, title, start, total (seconds), at} ----
   Counted every 15 s while the reader is open on a book, the page is visible and in focus, and a page was turned or opened in
   the last 10 minutes. Like the lab time, the rules take one write per 50 s with at most 75 s in it, so it is sent once a minute.
   The minutes count toward the level (assets/account.js labScore). */
let CUR = null, rSent = 0, READ = null; const RACC = {};
addEventListener("mhk-reading", e => { const {book, title} = e.detail || {}; if (book && book !== "general") CUR = {book, title: String(title || "").slice(0, 120), t: Date.now()}; });
setInterval(() => { const d = document.getElementById("lib-dialog"); if (!CUR || !uid || !d || !d.open || document.hidden || !document.hasFocus() || Date.now() - CUR.t > 600000) return;
  const x = RACC[CUR.book] = RACC[CUR.book] || {title: CUR.title, s: 0}; x.s += 15; x.title = CUR.title || x.title; }, 15000);
async function rflush() {
  const u = auth() && auth().currentUser; if (!uid || !u || !u.email || Date.now() - rSent < 52000) return;
  const k = Object.keys(RACC).find(b => RACC[b].s > 0); if (!k) return; rSent = Date.now();
  const x = RACC[k], s = Math.min(70, x.s), FV = firebase.firestore.FieldValue; x.s -= s;
  const r = firebase.firestore().collection("labtime").doc(u.email.toLowerCase()).collection("read").doc(await idOf(k));
  try { await r.update({book: k.slice(0, 60), title: x.title || k, total: FV.increment(s), at: FV.serverTimestamp()}); }
  catch (e) { try { await r.set({book: k.slice(0, 60), title: x.title || k, total: s, start: FV.serverTimestamp(), at: FV.serverTimestamp()}); } catch (e2) { x.s += s; } }
}
setInterval(rflush, 60000); addEventListener("pagehide", rflush); document.addEventListener("visibilitychange", () => { if (document.hidden) rflush(); });
const loadRead = async () => { const u = auth() && auth().currentUser; if (!u || !u.email) return new Map();
  try { const q = await firebase.firestore().collection("labtime").doc(u.email.toLowerCase()).collection("read").get(); return new Map(q.docs.map(d => [d.data().book, d.data()])); } catch (e) { return new Map(); } };
const mins = s => { const S = window.SiteNav, m = Math.round((s || 0) / 60); return S && S.usageText ? S.usageText(m) : m + " min"; };
const dOf = t => { try { return (t.toDate ? t.toDate() : new Date(t)).toLocaleDateString(L("ar-IQ", "en-GB"), {day: "numeric", month: "long", year: "numeric"}); } catch (e) { return ""; } };

/* ---- the library page: the buttons beside every book ---- */
function chips(host, book, title) {
  host.className = "ms"; host.dir = "auto";
  host.innerHTML = `<button type="button" data-m="fav"></button><button type="button" data-m="todo"></button><button type="button" data-m="read"></button>`;
  host.onclick = e => { const b = e.target.closest("[data-m]"); if (!b) return; const o = shelf.get(book) || {}, m = b.dataset.m; put(book, title, m === "fav" ? {fav: !o.fav} : {st: o.st === m ? "" : m}); };
  return () => { const o = shelf.get(book) || {}, B = host.children;
    const set = (b, on, t) => { b.setAttribute("aria-pressed", !!on); const h = t; if (b.dataset.h !== h) { b.dataset.h = h; b.innerHTML = h; } };
    set(B[0], o.fav, o.fav ? "★ " + bi("في المفضلة", "Favourite") : "☆ " + bi("أضف إلى المفضلة", "Add to favourites"));
    set(B[1], o.st === "todo", "🔖 " + bi("سأقرؤه", "To read")); set(B[2], o.st === "read", "✅ " + bi("قرأته", "Read")); };
}
function css() { if (document.getElementById("ms-css")) return; const s = document.createElement("style"); s.id = "ms-css";
  s.textContent = `.ms{display:flex;flex-wrap:wrap;gap:6px;margin:4px 0 10px}.ms button,.ml-t button{font:inherit;font-size:14px;min-height:34px;padding:3px 12px;border-radius:999px;border:1px solid rgba(127,127,127,.45);background:transparent;color:inherit;cursor:pointer}
.ms button[aria-pressed=true],.ml-t button[aria-selected=true]{background:#0b4f6c;border-color:#0b4f6c;color:#fff;font-weight:700}
.ml-t{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 12px}.ml-t button{min-height:40px;font-size:15px}
.ml-b{border:1px solid rgba(127,127,127,.3);border-radius:12px;padding:10px 12px;margin:0 0 8px;display:flex;flex-wrap:wrap;gap:8px;align-items:center}.ml-b>div{flex:1 1 220px;min-width:0}.ml-b .tl{font-weight:700;unicode-bidi:plaintext}.ml-b small{opacity:.8}
.ml-b .pg{height:6px;border-radius:9px;background:rgba(127,127,127,.25);overflow:hidden;margin-top:5px}.ml-b .pg i{display:block;height:100%;background:#16a34a}
.ml-b select{font:inherit;font-size:15px;min-height:38px;border-radius:9px;border:1px solid rgba(127,127,127,.45);background:var(--bg,#fff);color:inherit;padding:2px 8px}.ml-n{white-space:pre-wrap;unicode-bidi:plaintext;margin:4px 0 0}`; document.head.appendChild(s); }
function libraryPage() {
  const P = []; css();
  document.querySelectorAll("button.lib-read[data-title]").forEach(b => { const h = document.createElement("span"), st = b.nextElementSibling; (st && st.classList.contains("lib-status") ? st : b).after(h);
    P.push(chips(h, b.dataset.book || "t:" + b.dataset.title, b.dataset.title)); });
  window.MHKShelf.on(() => P.forEach(f => f()));
}

/* ---- the profile: «مكتبتي» ---- */
function profileCard(box) {
  css(); let tab = "fav", T = null; const labNotes = document.getElementById("a-notes");
  fetch("/assets/library-titles.json").then(r => r.json()).then(j => { T = j; draw(); }).catch(() => {});
  const TABS = [["fav", "⭐", "المفضلة", "Favourites"], ["now", ...ST.now], ["read", ...ST.read], ["todo", ...ST.todo], ["notes", "📝", "ملاحظاتي", "My notes"]];
  const of = k => [...shelf.values()].filter(x => k === "fav" ? x.fav : x.st === k).sort((a, b) => (b.updated && b.updated.seconds || 9e12) - (a.updated && a.updated.seconds || 9e12));
  const url = (b, p) => /^(b\d{3}|h-[a-z0-9-]+)$/.test(b) ? "/library.html#book-" + b + (p ? "@" + p : "") : /^m-/.test(b) ? "/library.html#refs" : "";
  const title = b => (shelf.get(b) || {}).title || (T && T[b]) || (b === "general" ? L("دفتر عام (بلا مرجع)", "General notebook") : L("مرجع", "Reference"));
  const empty = {fav: ["لا توجد مفضلات بعد. افتح المكتبة واضغط «أضف إلى المفضلة» بجانب أي كتاب.", "No favourites yet. In the library, press “Add to favourites” beside a book."], now: ["أي كتاب تفتحه للقراءة يظهر هنا تلقائياً مع آخر صفحة وصلت إليها.", "Any book you open to read appears here with your last page."],
    read: ["الكتاب الذي تصل إلى آخر صفحة فيه، أو تؤشر «قرأته»، ينتقل إلى هنا.", "A book moves here when you reach its last page or mark it as read."], todo: ["اضغط «سأقرؤه» بجانب أي كتاب في المكتبة ليُحفظ هنا.", "Press “To read” beside a book in the library to keep it here."],
    notes: ["الملاحظات التي تكتبها أثناء القراءة تظهر هنا مرتبة حسب الكتاب.", "Notes you write while reading appear here, by book."]};
  function draw() {
    if (READ === null && uid) { READ = new Map(); loadRead().then(m => { READ = m; draw(); }); }
    const n = k => k === "notes" ? notes.length : of(k).length, L1 = tab === "notes" ? [] : of(tab); let h = "";
    if (!ref) h = `<p class="note">${bi("أكّد بريدك الإلكتروني أولاً لتُحفظ مكتبتك في حسابك.", "Confirm your email first, so your library is kept in your account.")}</p>`;
    else if (!ready) h = `<p class="note">…</p>`;
    else if (tab === "notes") { const by = new Map(); notes.forEach(x => (by.get(x.book) || by.set(x.book, []).get(x.book)).push(x));
      h = [...by].map(([b, ns]) => `<div class="ml-b" style="display:block"><div class="tl">📖 ${esc(title(b))}</div>${ns.sort((a, c) => a.page - c.page).map(x => `<p class="ml-n">${esc(x.text)}</p><small>${b === "general" ? "" : url(b) ? `<a href="${url(b, x.page)}">${bi("الصفحة", "Page")} ${esc(x.page)} ←</a>` : bi("الصفحة", "Page") + " " + esc(x.page)}</small>`).join("")}</div>`).join(""); }
    else h = L1.map(x => { const u = url(x.book, x.page), pc = x.pages > 1 && x.page ? Math.round(x.page / x.pages * 100) : 0;
      const rd = READ && READ.get(x.book);
      return `<div class="ml-b"><div><div class="tl">${esc(x.title)}</div>${rd && rd.total ? `<small style="display:block">🕒 ${bi("بدأت قراءته في", "Started on")} ${esc(dOf(rd.start))} · ${bi("وقت القراءة حتى الآن:", "Reading time so far:")} <b>${mins(rd.total)}</b></small>` : ""}${pc ? `<small>${bi(`وصلت إلى الصفحة ${x.page} من ${x.pages}`, `Page ${x.page} of ${x.pages}`)}</small><div class="pg"><i style="width:${pc}%"></i></div>` : ""}</div>
        <button type="button" class="tbtn ghost" data-fav="${esc(x.book)}" aria-pressed="${!!x.fav}" title="${L("المفضلة", "Favourite")}" aria-label="${L("المفضلة", "Favourite")}">${x.fav ? "★" : "☆"}</button>
        <select data-st="${esc(x.book)}" aria-label="${L("حالة القراءة", "Reading status")}"><option value=""${x.st ? "" : " selected"}>${L("بلا حالة", "No status")}</option>${Object.keys(ST).map(k => `<option value="${k}"${x.st === k ? " selected" : ""}>${L(ST[k][1], ST[k][2])}</option>`).join("")}</select>
        ${u ? `<a class="tbtn" href="${u}">📖 ${bi(x.page > 1 ? "متابعة القراءة" : "فتح", x.page > 1 ? "Continue" : "Open")}</a>` : ""}</div>`; }).join("");
    if (ref && ready && !h) h = `<p class="note">${bi(...empty[tab])}</p>`;
    if (err) h = `<p class="msg err">${bi("تعذّر تحديث المكتبة:", "The library could not be updated:")} ${esc(err)}</p>` + h;
    box.querySelector(".ml-t").innerHTML = TABS.map(([k, i, a, e]) => `<button type="button" role="tab" data-tab="${k}" aria-selected="${k === tab}">${i} ${bi(a, e)} (${n(k)})</button>`).join("");
    const tot = READ ? [...READ.values()].reduce((a, r) => a + (r.total || 0), 0) : 0;
    if (tot) h = `<p class="ml-tot" style="margin:0 0 10px;padding:8px 12px;border-radius:10px;background:rgba(22,163,74,.12)">📚 ${bi("وقتك الكلي في المكتبة:", "Your total time in the library:")} <b>${mins(tot)}</b> ${bi(`في ${READ.size} مصدر`, `across ${READ.size} sources`)} · ${bi("يُحتسب ضمن رصيد مستواك.", "It counts toward your level.")}</p>` + h;
    box.querySelector(".ml-c").innerHTML = h; const w = labNotes && labNotes.closest(".ml-lab"); if (w) w.hidden = tab !== "notes";
  }
  box.onclick = e => { const t = e.target.closest("[data-tab]"), f = e.target.closest("[data-fav]"); if (t) { tab = t.dataset.tab; draw(); } if (f) { const o = shelf.get(f.dataset.fav) || {}; put(f.dataset.fav, o.title, {fav: !o.fav}); } };
  box.onchange = e => { const s = e.target.closest("[data-st]"); if (s) put(s.dataset.st, "", {st: s.value}); };
  window.MHKShelf.on(draw);
}
const go = () => { start(); const p = document.getElementById("mylib"); if (p) profileCard(p); if (document.querySelector("button.lib-read[data-title]")) libraryPage(); };
document.readyState === "complete" ? go() : addEventListener("load", go);
})();

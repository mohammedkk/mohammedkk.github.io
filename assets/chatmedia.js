/* Pictures, voice notes and files in chats (private chats and work-group chats).
   The projects are on the free plan (no Cloud Storage), so an attachment is kept in Firestore itself: the message carries
   att {k: img|aud|file, fid, name, type, size, dur, w, h, n} and the bytes sit in n parts of at most 900 000 base64
   characters, in the chat's own "files" collection, as {u, i, n, d, at} under the id fid_i. Pictures are shrunk on the
   device (longest side 1600 px), a voice note may last up to 3 minutes, and other files up to 4 MB.
   MHKMedia.tools({el, files, uid, send})   adds 📎 and 🎤 to a send box; send(att, text) posts the message
   MHKMedia.view(att, files)                the message's attachment, drawn when it scrolls into view */
(() => {
  "use strict";
  if (window.MHKMedia) return;
  const bi = (a, e) => `<span lang="ar">${a}</span><span lang="en">${e}</span>`;
  const ar = () => document.documentElement.dataset.lang !== "en";
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
  const PART = 900000, MAXFILE = 4 * 1024 * 1024, MAXSEC = 180;
  const rid = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), v => "abcdefghjkmnpqrstuvwxyz23456789"[v % 31]).join("");
  const kb = n => n >= 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB";
  const mmss = s => Math.floor(s / 60) + ":" + String(Math.round(s % 60)).padStart(2, "0");
  const css = () => { if (document.getElementById("mm-css")) return; const s = document.createElement("style"); s.id = "mm-css";
    s.textContent = `.mm-t{display:flex;gap:4px;align-items:center}.mm-b{font:inherit;font-size:18px;width:40px;height:40px;flex:none;border-radius:50%;border:1.5px solid rgba(127,127,127,.45);background:transparent;color:inherit;cursor:pointer;display:inline-flex;align-items:center;justify-content:center}
.mm-b.rec{background:#d32f2f;border-color:#d32f2f;color:#fff;animation:mmp 1s infinite}@keyframes mmp{50%{opacity:.6}}.mm-st{font-size:.85em;opacity:.85;white-space:nowrap}
.mm-img{display:block;max-width:min(260px,100%);max-height:320px;border-radius:10px;cursor:zoom-in;background:rgba(127,127,127,.15);min-width:120px;min-height:90px}
.mm-aud{width:min(260px,100%);height:40px;display:block}.mm-f{display:flex;gap:8px;align-items:center;padding:8px 10px;border-radius:10px;background:rgba(127,127,127,.14);text-decoration:none;color:inherit;font:inherit;border:0;cursor:pointer;width:100%;text-align:start}
.mm-f b{display:block;word-break:break-all}.mm-ph{display:inline-flex;align-items:center;justify-content:center;min-width:160px;min-height:60px;border-radius:10px;background:rgba(127,127,127,.15);font-size:.85em;opacity:.8;padding:6px 10px}
.mm-big{position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.88);display:flex;align-items:center;justify-content:center;padding:12px}.mm-big img{max-width:100%;max-height:100%;border-radius:8px}`;
    document.head.appendChild(s); };

  // ---------- making an attachment ----------
  const asData = blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(blob); });
  async function shrink(file) {
    const url = URL.createObjectURL(file), im = new Image();
    try { im.src = url; await im.decode(); } finally { URL.revokeObjectURL(url); }
    let side = 1600, q = 0.82, out = "", w = 0, h = 0;
    for (let t = 0; t < 6; t++) {
      const k = Math.min(1, side / Math.max(im.naturalWidth, im.naturalHeight)); w = Math.round(im.naturalWidth * k); h = Math.round(im.naturalHeight * k);
      const c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, w, h); g.drawImage(im, 0, 0, w, h);
      out = c.toDataURL("image/webp", q); if (!out.startsWith("data:image/webp")) out = c.toDataURL("image/jpeg", q);
      if (out.length <= PART) break; side = Math.round(side * 0.8); q = Math.max(0.55, q - 0.08);
    }
    return {data: out, w, h, type: out.slice(5, out.indexOf(";"))};
  }
  async function save(files, uid, data) {
    const fid = rid(), parts = []; for (let i = 0; i < data.length; i += PART) parts.push(data.slice(i, i + PART));
    if (parts.length > 6) throw new Error("big");
    const FV = firebase.firestore.FieldValue;
    for (let i = 0; i < parts.length; i++) await files.doc(fid + "_" + i).set({u: uid, i, n: parts.length, d: parts[i], at: FV.serverTimestamp()});
    return {fid, n: parts.length};
  }
  function tools(o) {
    css(); const box = document.createElement("span"); box.className = "mm-t";
    box.innerHTML = `<label class="mm-b" title="${ar() ? "صورة أو ملف" : "Picture or file"}">📎<input type="file" hidden></label>
      <button type="button" class="mm-b" data-rec title="${ar() ? "تسجيل مقطع صوتي" : "Record a voice note"}">🎤</button><span class="mm-st" role="status"></span>`;
    const st = box.querySelector(".mm-st"), say = h => { st.innerHTML = h; }, busy = on => { box.querySelectorAll(".mm-b").forEach(b => { if (!b.classList.contains("rec")) b.style.opacity = on ? ".5" : ""; }); box.dataset.busy = on ? "1" : ""; };
    const post = async (att, data) => {
      busy(true); say("⏳ " + bi("يُرفع…", "Sending…"));
      try { const s = await save(o.files, o.uid, data); await o.send(Object.assign(att, s)); say(""); }
      catch (e) { say(`<span style="color:#d32f2f">${e && e.message === "big" ? bi("الملف أكبر من 4 MB.", "File over 4 MB.") : esc(e && e.code || e && e.message || e)}</span>`); }
      busy(false); };
    box.querySelector("input").onchange = async e => { const f = e.target.files[0]; e.target.value = ""; if (!f || box.dataset.busy) return;
      if (/^image\/(png|jpe?g|webp|gif|bmp|heic|heif)$/i.test(f.type)) {
        try { const p = await shrink(f); return post({k: "img", name: f.name.slice(0, 120), type: p.type, size: Math.round(p.data.length * 0.75), w: p.w, h: p.h}, p.data); }
        catch (x) { /* a picture the browser cannot draw goes as a file */ } }
      if (f.size > MAXFILE) return say(`<span style="color:#d32f2f">${bi("الملف أكبر من 4 MB.", "File over 4 MB.")}</span>`);
      post({k: "file", name: f.name.slice(0, 120), type: (f.type || "application/octet-stream").slice(0, 80), size: f.size}, await asData(f)); };
    // voice note: tap to start, tap again to send (or it stops at 3 minutes)
    let rec = null, chunks = [], t0 = 0, tick = null;
    const recBtn = box.querySelector("[data-rec]");
    recBtn.onclick = async () => {
      if (rec) { rec.stop(); return; }
      if (box.dataset.busy) return;
      if (!window.MediaRecorder || !navigator.mediaDevices) return say(bi("هذا المتصفح لا يسجّل الصوت.", "This browser cannot record."));
      let stream; try { stream = await navigator.mediaDevices.getUserMedia({audio: {echoCancellation: true, noiseSuppression: true}}); }
      catch (e) { return say(`<span style="color:#d32f2f">${bi("اسمح باستعمال الميكروفون من إعدادات المتصفح.", "Allow the microphone in the browser settings.")}</span>`); }
      const type = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus", "audio/webm"].find(t => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) || "";
      rec = new MediaRecorder(stream, Object.assign({audioBitsPerSecond: 24000}, type ? {mimeType: type} : {})); chunks = [];
      rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
      rec.onstop = async () => { clearInterval(tick); stream.getTracks().forEach(t => t.stop()); recBtn.classList.remove("rec"); recBtn.textContent = "🎤";
        const dur = (Date.now() - t0) / 1000, r = rec; rec = null; if (dur < 0.8) return say("");
        const blob = new Blob(chunks, {type: r.mimeType || type || "audio/webm"});
        post({k: "aud", type: (blob.type || "audio/webm").split(";")[0], size: blob.size, dur: Math.round(dur)}, await asData(blob)); };
      rec.start(1000); t0 = Date.now(); recBtn.classList.add("rec"); recBtn.textContent = "⏹";
      tick = setInterval(() => { const s = (Date.now() - t0) / 1000; say(`🔴 ${mmss(s)} · ${bi("اضغط ⏹ للإرسال", "tap ⏹ to send")}`); if (s >= MAXSEC && rec) rec.stop(); }, 250);
    };
    return box;
  }

  // ---------- showing an attachment ----------
  const cache = new Map();
  async function load(files, fid, n) {
    if (cache.has(fid)) return cache.get(fid);
    const p = Promise.all(Array.from({length: n}, (_, i) => files.doc(fid + "_" + i).get().then(d => { if (!d.exists) throw new Error("gone"); return d.data().d; }))).then(a => a.join(""));
    cache.set(fid, p); p.catch(() => cache.delete(fid)); return p;
  }
  const toBlobUrl = async data => URL.createObjectURL(await (await fetch(data)).blob());
  function view(att) {
    css(); if (!att || !att.fid) return "";
    const a = esc(JSON.stringify({k: att.k, fid: att.fid, n: att.n || 1, name: att.name || "", type: att.type || "", size: att.size || 0, dur: att.dur || 0, w: att.w || 0, h: att.h || 0}));
    const ph = att.k === "img" ? `<span class="mm-ph" style="${att.w ? `aspect-ratio:${att.w}/${att.h};width:min(260px,100%)` : ""}">🖼️</span>`
      : att.k === "aud" ? `<span class="mm-ph">🎤 ${bi("مقطع صوتي", "Voice note")} · ${mmss(att.dur || 0)}</span>`
      : `<button type="button" class="mm-f"><span style="font-size:24px">📄</span><span><b>${esc(att.name || "file")}</b><small>${kb(att.size || 0)} · ${bi("اضغط للتنزيل", "tap to download")}</small></span></button>`;
    return `<div class="mm-a" data-att="${a}" style="margin:4px 0">${ph}</div>`;
  }
  // draws every attachment under root, each one once it is near the screen
  function hydrate(root, files) {
    const els = [...root.querySelectorAll(".mm-a:not([data-done])")]; if (!els.length) return;
    const go = async el => { if (el.dataset.done) return; el.dataset.done = "1"; let a; try { a = JSON.parse(el.dataset.att); } catch (e) { return; }
      if (a.k === "file") { el.querySelector("button").onclick = async () => { const s = el.querySelector("small"); s.textContent = "⏳";
          try { const d = await load(files, a.fid, a.n), url = await toBlobUrl(d), x = document.createElement("a"); x.href = url; x.download = a.name || "file"; document.body.appendChild(x); x.click(); x.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000); s.textContent = kb(a.size); }
          catch (e) { s.textContent = ar() ? "تعذّر التنزيل" : "Could not download"; } }; return; }
      try { const d = await load(files, a.fid, a.n);
        if (a.k === "img") { el.innerHTML = `<img class="mm-img" alt="${esc(a.name || "")}" src="${d}">`; el.querySelector("img").onclick = () => { const o = document.createElement("div"); o.className = "mm-big"; o.innerHTML = `<img src="${d}" alt=""><button type="button" data-x aria-label="Close" style="position:absolute;top:8px;inset-inline-end:8px">✕</button>`; o.onclick = () => o.remove(); document.body.appendChild(o); }; }
        else if (a.k === "aud") { el.innerHTML = `<audio class="mm-aud" controls preload="metadata" src="${await toBlobUrl(d)}"></audio>`; }
      } catch (e) { el.innerHTML = `<span class="mm-ph">${bi("لم يعد المرفق متاحاً", "Attachment no longer available")}</span>`; } };
    if (!("IntersectionObserver" in window)) return els.forEach(go);
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { io.unobserve(e.target); go(e.target); } }), {rootMargin: "300px"});
    els.forEach(el => io.observe(el));
  }
  // a short line for chat lists and notifications
  const label = att => !att ? "" : att.k === "img" ? (ar() ? "📷 صورة" : "📷 Photo") : att.k === "aud" ? (ar() ? "🎤 مقطع صوتي" : "🎤 Voice note") : "📄 " + (att.name || (ar() ? "ملف" : "File"));
  // ---------- reactions: each member puts one emoji on a message (tap again to take it off) ----------
  // stored on the message as r.<uid> = emoji; the rules accept only these emoji and only the member's own key
  const RX = ["👍", "❤️", "😂", "😮", "😢", "🙏", "✅", "👏"];
  const rxCss = () => { if (document.getElementById("mm-rx-css")) return; const s = document.createElement("style"); s.id = "mm-rx-css";
    s.textContent = `.mm-rx{display:flex;gap:4px;flex-wrap:wrap;align-items:center;margin-top:4px}.mm-rx button{font:inherit;font-size:13px;line-height:1.2;border:1px solid rgba(127,127,127,.4);background:rgba(255,255,255,.12);color:inherit;border-radius:999px;padding:1px 7px;cursor:pointer}
.mm-rx button.on{border-color:#38bdf8;background:rgba(56,189,248,.25)}.mm-rx .add{opacity:.55;padding:1px 6px}.mm-rx .add:hover{opacity:1}
.mm-pop{display:flex;gap:2px;flex-wrap:wrap;background:var(--card,#1e293b);border:1px solid rgba(127,127,127,.45);border-radius:14px;padding:4px;margin-top:4px;box-shadow:0 6px 18px rgba(0,0,0,.25)}
.mm-pop button{font-size:20px;line-height:1;border:0;background:transparent;cursor:pointer;padding:5px;border-radius:8px}.mm-pop button:hover{background:rgba(127,127,127,.2)}
.mm-emo{font:inherit;font-size:20px;border:0;background:transparent;cursor:pointer;padding:0 6px;color:inherit}`;
    document.head.appendChild(s); };
  function rxHTML(r, me) {
    r = r || {}; const c = {}; Object.keys(r).forEach(u => { const e = r[u]; if (RX.includes(e)) c[e] = (c[e] || 0) + 1; });
    return `<span class="mm-rx">${Object.keys(c).map(e => `<button type="button" data-rxe="${e}" class="${r[me] === e ? "on" : ""}" title="${ar() ? "تفاعل" : "Reaction"}">${e}${c[e] > 1 ? " " + c[e] : ""}</button>`).join("")}<button type="button" class="add" data-rxadd title="${ar() ? "أضف تفاعلاً" : "Add a reaction"}">☺+</button></span>`;
  }
  // root: the message list; each message element carries data-mid; refOf(mid) gives its document; me: my uid
  function rxWire(root, refOf, me) {
    rxCss(); const FV = firebase.firestore.FieldValue;
    const put = (mid, e, cur) => refOf(mid).update({["r." + me]: cur === e ? FV.delete() : e}).catch(er => alert(er.code || er));
    root.querySelectorAll("[data-mid]").forEach(b => { const mid = b.dataset.mid, cur = b.dataset.myrx || "";
      b.querySelectorAll("[data-rxe]").forEach(x => x.onclick = ev => { ev.stopPropagation(); put(mid, x.dataset.rxe, cur); });
      const add = b.querySelector("[data-rxadd]"); if (add) add.onclick = ev => { ev.stopPropagation(); let p = b.querySelector(".mm-pop"); if (p) { p.remove(); return; }
        p = document.createElement("div"); p.className = "mm-pop"; p.innerHTML = RX.map(e => `<button type="button" data-e="${e}">${e}</button>`).join("");
        p.querySelectorAll("[data-e]").forEach(x => x.onclick = e2 => { e2.stopPropagation(); p.remove(); put(mid, x.dataset.e, cur); }); add.parentElement.after(p); }; });
  }
  // a 😊 button beside the text box: a row of emoji to put in the message (one emoji alone is a quick reply)
  const EMO = ["👍", "❤️", "😂", "😊", "😮", "😢", "🙏", "✅", "👏", "🔥", "🌹", "💯", "🤝", "👌", "🎉", "⚡"];
  function emoji(input) {
    rxCss(); const b = document.createElement("button"); b.type = "button"; b.className = "mm-emo"; b.textContent = "😊"; b.title = ar() ? "رموز تعبيرية" : "Emoji";
    b.onclick = () => { let p = document.getElementById("mm-emo-pop"); if (p) { p.remove(); return; }
      p = document.createElement("div"); p.id = "mm-emo-pop"; p.className = "mm-pop"; p.style.cssText = "position:absolute;bottom:100%;inset-inline-start:0;z-index:5;width:min(300px,80vw)";
      p.innerHTML = EMO.map(e => `<button type="button">${e}</button>`).join("");
      p.querySelectorAll("button").forEach(x => x.onclick = () => { const s = input.selectionStart == null ? input.value.length : input.selectionStart;
        input.value = input.value.slice(0, s) + x.textContent + input.value.slice(input.selectionEnd == null ? s : input.selectionEnd); input.focus(); input.selectionStart = input.selectionEnd = s + x.textContent.length; p.remove(); });
      const host = b.parentElement; if (getComputedStyle(host).position === "static") host.style.position = "relative"; host.appendChild(p); };
    return b;
  }
  window.MHKMedia = {tools, view, hydrate, label, rxHTML, rxWire, emoji};
})();

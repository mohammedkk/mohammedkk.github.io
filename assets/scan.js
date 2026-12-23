/* One QR scanner for the whole portal, and every person's own QR.
   A person's code holds /account.html?id=<uid>: it stays the same when they change their @username, whatever their role.
   MHKScan.open({title, hint, many, onHit})  camera window; also reads a QR from a picture on the device
   MHKScan.parse(text)   → {k:"person",uid|handle} | {k:"group",g,c} | {k:"join",code} | {k:"class",code} | null
   MHKScan.person(db, hit) → the profile, from the exam project (exam-test2026)
   MHKScan.myGroups() / invite(group, profile)  work groups live in the site project (ee-hub-59690) */
(() => {
  "use strict";
  if (window.MHKScan) return;
  const bi = (a, e) => `<span lang="ar">${a}</span><span lang="en">${e}</span>`;
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
  const low = s => String(s || "").trim().toLowerCase();
  const HOSTS = ["mohammedkk.github.io", location.host];
  const lib = (src, has) => has() ? Promise.resolve() : new Promise((ok, no) => { const x = document.createElement("script"); x.src = src; x.onload = ok; x.onerror = no; document.head.appendChild(x); });
  const loadScan = () => lib("/exam/lib/jsQR.min.js", () => window.jsQR), loadQR = () => lib("/exam/lib/qrcode.min.js", () => window.qrcode);

  const personLink = uid => location.origin + "/account.html?id=" + encodeURIComponent(uid);
  // white margin of four modules around the code, so it also reads on a dark page
  const svg = async text => { await loadQR(); const q = qrcode(0, "M"); q.addData(text, "Byte"); q.make(); return q.createSvgTag({cellSize: 4, margin: 16, scalable: true}); };

  // the QR as a PNG on the device: 600 px code, name and a second line under it
  async function png(text, title, sub, file) {
    await loadQR(); const q = qrcode(0, "M"); q.addData(text, "Byte"); q.make(); const n = q.getModuleCount(), m = 4, S = 600, k = S / (n + 2 * m);
    const H = S + (title ? 70 : 0) + (sub ? 44 : 0) + 20, c = document.createElement("canvas"); c.width = S; c.height = H; const g = c.getContext("2d");
    g.fillStyle = "#fff"; g.fillRect(0, 0, S, H); g.fillStyle = "#000";
    for (let r = 0; r < n; r++) for (let x = 0; x < n; x++) if (q.isDark(r, x)) g.fillRect(Math.floor((x + m) * k), Math.floor((r + m) * k), Math.ceil(k), Math.ceil(k));
    g.fillStyle = "#14202b"; g.textAlign = "center"; let y = S + 40;
    if (title) { g.font = "700 34px 'IBM Plex Sans Arabic',Tahoma,sans-serif"; g.fillText(String(title), S / 2, y, S - 40); y += 48; }
    if (sub) { g.font = "26px 'IBM Plex Sans Arabic',Tahoma,sans-serif"; g.fillText(String(sub), S / 2, y, S - 40); }
    const a = document.createElement("a"); a.href = c.toDataURL("image/png"); a.download = (String(file || "qr").replace(/[^\w\u0600-\u06FF-]+/g, "-").slice(0, 60) || "qr") + ".png";
    document.body.appendChild(a); a.click(); setTimeout(() => a.remove(), 300);
  }
  function parse(t) {
    let u; try { u = new URL(String(t || "").trim()); } catch (e) { return null; }
    if (!HOSTS.includes(u.host)) return null;
    const q = k => u.searchParams.get(k) || "", p = u.pathname;
    if (/^\/team\//.test(p) && /^[a-z0-9]{8,40}$/i.test(q("g")) && q("c")) return {k: "group", g: q("g"), c: q("c")};
    if (p === "/exam/attendance.html" && /[#&]s=/.test(u.hash)) return {k: "att", url: p + u.hash};   // the lab attendance code
    if (p === "/exam/devices.html" && /[#&]d=/.test(u.hash)) return {k: "att", url: p + u.hash};   // the label on a lab device
    if (/^\/timetable\//.test(p) && /^[A-Za-z0-9]{8,40}$/.test(q("t"))) return {k: "att", url: "/timetable/?t=" + q("t")};   // a lecture timetable
    if (/^\/(account|exam\/me)\.html$/.test(p)) {
      if (/^[A-Za-z0-9]{10,128}$/.test(q("id"))) return {k: "person", uid: q("id")};
      if (/^[a-z0-9_.]{3,20}$/.test(low(q("u")))) return {k: "person", handle: low(q("u"))};
      if (/^[A-Za-z0-9]{4,8}$/.test(q("class"))) return {k: "class", code: q("class")};   // a class section's join QR
      if (q("join")) return {k: "join", code: q("join")};
    }
    return null;
  }
  async function person(db, hit) {
    let uid = hit.uid;
    if (!uid) { const h = await db.collection("handles").doc(hit.handle).get(); if (!h.exists) return null; uid = h.data().uid; }
    const d = await db.collection("profiles").doc(uid).get(); return d.exists ? Object.assign({}, d.data(), {uid}) : null;
  }

  // ---------- work groups ----------
  const site = () => ({u: firebase.auth().currentUser, db: firebase.firestore()});
  async function myGroups() {
    const {u, db} = site(); if (!u) return [];
    const ids = ((await db.collection("users").doc(u.uid).get()).data() || {}).groups || [];
    return (await Promise.all(ids.slice(0, 20).map(id => db.collection("groups").doc(id).get().then(d => d.exists ? Object.assign({id}, d.data()) : null).catch(() => null)))).filter(Boolean);
  }
  // the group's maker adds the person at once (taken up when they next open any page); another member sends an invitation.
  // answers "in" (already a member), "add" or "inv"
  async function invite(g, p, byName, askOnly) {
    const {u, db} = site(), em = low(p.email), add = g.by === u.uid && !askOnly;
    const q = await db.collection("groups").doc(g.id).collection("members").where("email", "in", [...new Set([em, p.email])]).limit(1).get();
    if (!q.empty) return "in";
    await db.collection("invites").doc(em).collection("g").doc(g.id).set(Object.assign({name: g.name, code: g.code, byName: String(byName || u.displayName || u.email || "").slice(0, 60), at: firebase.firestore.FieldValue.serverTimestamp()}, add ? {add: true} : {}));
    waiting(g.id, w => w.filter(x => x.email !== em).concat({email: em, name: p.name || em, add}));
    return add ? "add" : "inv";
  }
  // people added or invited from this device who have not opened the app since (only the invitee can read the invitation itself)
  function waiting(gid, f) { const k = "mhk-gwait:" + gid; let w = []; try { w = JSON.parse(localStorage.getItem(k) || "[]"); } catch (e) {}
    if (f) { w = f(w).slice(-200); try { localStorage.setItem(k, JSON.stringify(w)); } catch (e) {} } return w; }
  const SAID = {in: ["عضو في المجموعة مسبقاً", "Already in the group"], add: ["أُضيف، وتظهر له المجموعة أول ما يفتح التطبيق", "Added; the group shows when they next open the app"], inv: ["أُرسلت له دعوة للانضمام", "Invitation sent"]};
  const errText = e => e && e.code === "permission-denied" ? bi("لا تملك صلاحية لهذا الإجراء.", "You are not allowed to do this.") : e && e.code === "unavailable" ? bi("لا يوجد اتصال بالإنترنت.", "No internet connection.") : esc(e && (e.code || e.message) || e);

  // ---------- the window ----------
  const css = () => { if (document.getElementById("mhk-sc-css")) return; const s = document.createElement("style"); s.id = "mhk-sc-css";
    s.textContent = `.sc-d{width:min(440px,94vw);max-height:92vh;padding:0;border:0;border-radius:18px;background:#fff;color:#14202b;box-shadow:0 20px 60px rgba(0,0,0,.4)}html[data-theme=dark] .sc-d{background:#16232d;color:#e8eef2}.sc-d::backdrop{background:rgba(0,0,0,.6)}
.sc-t{display:flex;align-items:center;gap:8px;padding:14px 16px 6px}.sc-t b{flex:1;font-size:1.1em}.sc-x{font:inherit;font-size:20px;line-height:1;width:44px;height:44px;border:0;background:transparent;color:inherit;cursor:pointer}
.sc-b{padding:0 16px 16px}.sc-b p{margin:0 0 10px;line-height:1.7}.sc-v{position:relative;border-radius:14px;overflow:hidden;background:#000;aspect-ratio:1}.sc-v video{width:100%;height:100%;object-fit:cover;display:block}
.sc-v i{position:absolute;inset:16%;border:3px solid #fff;border-radius:18px;box-shadow:0 0 0 999px rgba(0,0,0,.28);pointer-events:none}.sc-v.hit i{border-color:#22c55e}
.sc-a{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}.sc-a button,.sc-a a,.sc-a label,.sc-g button{font:inherit;font-size:.95em;font-weight:700;min-height:44px;padding:0 16px;border-radius:22px;border:1.5px solid #c2571a;background:transparent;color:#c2571a;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;justify-content:center;gap:6px}
html[data-theme=dark] .sc-a :is(button,a,label),html[data-theme=dark] .sc-g button{color:#f0a071;border-color:#f0a071}.sc-d .sc-a .go{background:#c2571a;border-color:#c2571a;color:#fff}.sc-a button:disabled{opacity:.55}.sc-g button:disabled{cursor:default}
.sc-m{margin-top:10px}.sc-r{display:flex;gap:10px;align-items:center;padding:8px 0;border-bottom:1px solid rgba(127,127,127,.22)}.sc-r .t{flex:1;min-width:0}.sc-r small{display:block;opacity:.8}.sc-ok{color:#15803d}.sc-no{color:#b3261e}html[data-theme=dark] .sc-ok{color:#4ade80}html[data-theme=dark] .sc-no{color:#ff9d94}
.sc-av{width:46px;height:46px;border-radius:50%;object-fit:cover;flex:none;display:inline-flex;align-items:center;justify-content:center;background:#0b4f6c;color:#fff;font-weight:700}.sc-g{display:flex;flex-direction:column;gap:8px;margin-top:10px}.sc-g button{justify-content:space-between;width:100%;text-align:start}`;
    document.head.appendChild(s); };
  const okPhoto = p => typeof p === "string" && /^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+$/.test(p) ? p : "";
  const ROLE = {own: ["المطور", "Developer"], tch: ["أستاذ موثّق", "Verified teacher"], stu: ["طالب موثّق", "Verified student"], sub: ["مستخدم", "User"]};
  const row = (p, note) => `<div class="sc-r">${okPhoto(p.photo) ? `<img class="sc-av" src="${p.photo}" alt="">` : `<span class="sc-av">${esc((p.name || "?").trim()[0])}</span>`}<div class="t"><b>${esc(p.name || "")}</b><small>${p.handle ? `<bdi dir="ltr">@${esc(p.handle)}</bdi> · ` : ""}${bi(...(ROLE[p.role] || ROLE.sub))}</small>${note || ""}</div></div>`;

  function shell(title) {
    css(); const d = document.createElement("dialog"); d.className = "sc-d";
    d.innerHTML = `<div class="sc-t"><b>${title}</b><button class="sc-x" type="button" aria-label="${document.documentElement.dataset.lang === "en" ? "Close" : "إغلاق"}">✕</button></div><div class="sc-b"></div>`;
    document.body.appendChild(d); d.showModal(); d.querySelector(".sc-x").onclick = () => d.close();
    d.addEventListener("click", e => { if (e.target === d) d.close(); }); d.addEventListener("close", () => d.remove());
    return {d, b: d.querySelector(".sc-b")};
  }
  /* onHit(hit, ui) runs for each code. ui.say(html, ok) writes a line under the camera; ui.log(html) adds to the list;
     ui.show(html) ends the scan and shows html in its place; ui.close() closes. With many:true the camera goes on after each code. */
  function open(o) {
    const {d, b} = shell(o.title); let st = null, on = true, busy = false, last = "", lastT = 0;
    b.innerHTML = `<p>${o.hint || ""}</p><div class="sc-v"><video muted playsinline></video><i></i></div><div class="sc-m" role="status"></div>
      <div class="sc-a"><label>🖼️ ${bi("باركود من صورة", "QR from a picture")}<input type="file" accept="image/*" hidden></label>${o.many ? `<button type="button" class="go sc-done">${bi("تم", "Done")}</button>` : ""}</div><div class="sc-l"></div>`;
    const v = b.querySelector("video"), m = b.querySelector(".sc-m"), box = b.querySelector(".sc-v");
    const stop = () => { on = false; if (st) st.getTracks().forEach(t => t.stop()); st = null; };
    d.addEventListener("close", stop);
    const ui = {say: (h, ok) => { m.innerHTML = `<span class="${ok ? "sc-ok" : "sc-no"}">${h}</span>`; }, log: h => b.querySelector(".sc-l").insertAdjacentHTML("afterbegin", h),
      show: h => { stop(); b.innerHTML = h; return b; }, close: () => d.close(), again: () => { d.close(); open(o); }, el: b};
    const got = async text => {
      if (busy) return; if (text === last && Date.now() - lastT < 3000) { lastT = Date.now(); return; }   // the same code still in front of the camera
      busy = true; last = text;
      const hit = parse(text);
      if (!hit) ui.say(bi("هذا الباركود ليس من تطبيق البوابة.", "This QR is not from the hub app."));
      else if (hit.k === "att") { d.close(); location.href = hit.url; return; }
      else { box.classList.add("hit"); try { navigator.vibrate && navigator.vibrate(80); } catch (e) {} m.innerHTML = "⏳"; try { await o.onHit(hit, ui); if (m.textContent === "⏳") m.innerHTML = ""; } catch (e) { ui.say(errText(e)); } box.classList.remove("hit"); }
      lastT = Date.now(); busy = false; };
    const c = document.createElement("canvas"), g = c.getContext("2d", {willReadFrequently: true});
    const read = (src, w, h, max, inv) => { const k = Math.min(1, max / Math.max(w, h)); c.width = Math.round(w * k); c.height = Math.round(h * k); g.drawImage(src, 0, 0, c.width, c.height);
      const r = jsQR(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height, {inversionAttempts: inv}); return r && r.data; };
    b.querySelector("input").onchange = async e => { const f = e.target.files[0]; e.target.value = ""; if (!f) return;
      const im = new Image(), url = URL.createObjectURL(f);
      try { await loadScan(); im.src = url; await im.decode(); let t = ""; for (const s of [900, 1600, 500]) if ((t = read(im, im.naturalWidth, im.naturalHeight, s, "attemptBoth"))) break;
        if (t) { last = ""; await got(t); } else ui.say(bi("لم أجد باركوداً في الصورة. جرّب صورة أوضح.", "No QR found in the picture. Try a clearer one.")); }
      catch (x) { ui.say(bi("تعذّرت قراءة الصورة.", "Could not read the picture.")); } finally { URL.revokeObjectURL(url); } };
    if (b.querySelector(".sc-done")) b.querySelector(".sc-done").onclick = () => d.close();
    (async () => {
      try { await loadScan(); const s = await navigator.mediaDevices.getUserMedia({video: {facingMode: "environment"}, audio: false});
        if (!on) return s.getTracks().forEach(t => t.stop()); st = s; v.srcObject = s; await v.play(); }
      catch (e) { if (on) { box.hidden = true; box.style.display = "none"; ui.say(bi("تعذّر فتح الكاميرا. اسمح للتطبيق باستعمالها من إعدادات المتصفح، أو اختر صورة الباركود من جهازك.", "Could not open the camera. Allow it in the browser settings, or pick a picture of the QR.")); } return; }
      let t0 = 0; const tick = t => { if (!on) return; if (!busy && t - t0 > 120 && v.videoWidth) { t0 = t; const x = read(v, v.videoWidth, v.videoHeight, 720, "dontInvert"); if (x) got(x); } requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
    })();
    return ui;
  }

  // choose one of my groups for this person
  async function pickGroup(el, p, byName) {
    el.innerHTML = "⏳"; let gs; try { gs = await myGroups(); } catch (e) { el.innerHTML = `<p class="sc-no">${errText(e)}</p>`; return; }
    if (!gs.length) { el.innerHTML = `<p>${bi("ليست لديك مجموعة بعد.", "You have no group yet.")}</p><div class="sc-a"><a class="go" href="/team/#new">➕ ${bi("إنشاء مجموعة", "Create a group")}</a></div>`; return; }
    const me = firebase.auth().currentUser.uid;
    el.innerHTML = `<b>${bi("اختر المجموعة:", "Choose the group:")}</b><div class="sc-g">${gs.map((g, i) => `<button type="button" data-i="${i}"><span>👥 ${esc(g.name)}</span><small>${g.by === me ? bi("إضافة", "Add") : bi("دعوة", "Invite")}</small></button>`).join("")}</div>`;
    el.querySelectorAll("[data-i]").forEach(x => x.onclick = async () => { x.disabled = true; const s = x.querySelector("small");
      try { s.innerHTML = "✅ " + bi(...SAID[await invite(gs[+x.dataset.i], p, byName)]); } catch (e) { s.innerHTML = errText(e); x.disabled = false; } });
  }
  const groupDialog = (p, byName) => { const {b} = shell(`➕ ${bi("إضافة إلى مجموعة", "Add to a group")}`); b.innerHTML = row(p) + `<div class="sc-m"></div>`; pickGroup(b.querySelector(".sc-m"), p, byName); };

  window.MHKScan = {png, open, parse, person, invite, waiting, svg, personLink, row, pickGroup, groupDialog, SAID, errText, bi};
})();

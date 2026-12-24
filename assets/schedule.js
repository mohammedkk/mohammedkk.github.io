/* The lecture timetable of a work group (assets/team.js, tab "جدول المحاضرات"): 15 lectures in each of the two semesters.
   Site project: groups/{gid}/sched/{c1|c2} {rows: [{t title, d YYYY-MM-DD, s HH:MM, e HH:MM, hid hall id, room its name}], by, at}
     (read by the members, written by the group's teacher or the developer);
   halls/{id} {name, place, lat, lng, acc, r, by, byName, at}: one list of halls for all teachers, so a hall's position is
     captured once. r is the distance in metres that will count as "in the hall" when attendance by position is added;
     today the position is only shown and tested, and nothing about a student's position is ever saved;
   schedPub/{gid} {name, teacher, c1, c2, by, at}: the copy behind the timetable's QR (/timetable/?t=<gid>), made when the teacher
     asks for the QR and kept in step at every save. Whoever has the QR can read it: titles, dates, times and hall names only.
   The teacher can also photograph a printed timetable: HubAI.timetable (hub/ai.js) reads it, the teacher checks it, then saves. */
(() => {
  const N = 15, SEM = {c1: ["الفصل الأول (الكورس الأول)", "Semester 1"], c2: ["الفصل الثاني (الكورس الثاني)", "Semester 2"]}, RAD = [5, 10, 15, 20, 30, 50];
  const bi = (a, e) => `<span lang="ar">${a}</span><span lang="en">${e}</span>`;
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
  const ar = () => document.documentElement.dataset.lang !== "en", tx = (a, e) => ar() ? a : e;
  const css = document.createElement("style");
  css.textContent = `.sd-l{list-style:none;margin:0;padding:0}.sd-l li{display:grid;grid-template-columns:44px 1fr auto;gap:4px 12px;align-items:center;padding:12px 6px;border-bottom:1px solid var(--line)}.sd-l li.past{opacity:.6}.sd-l li.next{border:2px solid var(--cu);border-radius:14px;background:var(--pet2);opacity:1}
.sd-n{display:flex;align-items:center;justify-content:center;width:38px;height:38px;border-radius:50%;border:1.5px solid var(--cu);color:var(--cu);font-weight:700}.sd-l .t{font-weight:700;overflow-wrap:anywhere}.sd-l .w{text-align:end;font-size:.94em}.sd-l small{opacity:.8}.sd-miss{color:var(--cu)}
.sd-next{border:2px solid var(--cu);border-radius:14px;padding:14px;margin:0 0 14px;background:var(--pet2)}.sd-next b{font-size:1.12em}
.sd-e{border:1px solid var(--line);border-radius:14px;padding:12px;margin:10px 0;display:grid;grid-template-columns:44px repeat(12,1fr);gap:8px;align-items:end}.sd-e .sd-n{align-self:center;grid-row:span 2}.sd-e label,.sd-f label{display:block;font-size:.86em;font-weight:700}.sd-e .a{grid-column:2/-1}.sd-e .b{grid-column:span 3}
.sd-e input,.sd-e select,.sd-f input,.sd-f select{font:inherit;font-weight:400;font-size:16px;color:var(--ink);background:var(--bg);border:1px solid var(--line);border-radius:10px;padding:8px 10px;min-height:44px;width:100%;box-sizing:border-box}
.sd-f{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;align-items:end}.sd-save{position:sticky;bottom:8px;z-index:5;display:flex;gap:8px;flex-wrap:wrap;align-items:center;background:var(--bg);border:1.5px solid var(--cu);border-radius:14px;padding:10px;margin-top:12px}.sd-save .tbtn{min-height:44px}
.sd-need{border-color:#d32f2f!important;background:rgba(211,47,47,.07)!important}.sd-left{margin:10px 0;padding:10px 12px;border:1.5px solid #d32f2f;border-radius:12px}.sd-slot{display:flex;gap:10px;align-items:flex-start;border:1px solid var(--line);border-radius:12px;padding:10px;margin:8px 0;cursor:pointer}.sd-slot input{margin-top:6px;flex:none;width:20px;height:20px}.sd-qr{max-width:260px;background:#fff;border-radius:14px;padding:8px;margin:10px auto}.sd-qr svg{display:block;width:100%;height:auto}.sd-pic{max-width:100%;border:1px solid var(--line);border-radius:10px;display:block;margin:10px auto}
@media print{header.top,footer,.crumb,.sd-noprint,body>*:not(main){display:none!important}.sd-l li{padding:6px;opacity:1!important;break-inside:avoid}}
.sd-h{display:flex;gap:8px;flex-wrap:wrap;align-items:center;padding:10px 0;border-bottom:1px solid var(--line)}.sd-h>div:first-child{flex:1 1 220px;overflow-wrap:anywhere}
@media(max-width:640px){.sd-l li{grid-template-columns:44px 1fr}.sd-l .w{grid-column:2;text-align:start}.sd-e{grid-template-columns:repeat(2,1fr)}.sd-e .sd-n{grid-row:auto;grid-column:1/-1}.sd-e .a{grid-column:1/-1}.sd-e .b{grid-column:span 1}.sd-e .b.h,.sd-e .b.d{grid-column:1/-1}}`;
  document.head.appendChild(css);

  const at = (r, k) => r.d ? new Date(`${r.d}T${r[k] || (k === "e" ? r.s || "23:59" : "00:00")}:00+03:00`).getTime() : 0;   // Iraq time
  const dayT = d => new Date(d + "T12:00:00Z").toLocaleDateString(ar() ? "ar-IQ" : "en-GB", {weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC"});
  const addDays = (d, n) => new Date(Date.parse(d + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10);
  const fill = rows => Array.from({length: N}, (_, i) => ({t: "", d: "", s: "", e: "", hid: "", room: "", ...(rows || [])[i]}));
  const has = r => !!(r.t || r.d || r.room);
  const dist = (a, b) => { const R = Math.PI / 180, x = Math.sin((b.lat - a.lat) * R / 2) ** 2 + Math.cos(a.lat * R) * Math.cos(b.lat * R) * Math.sin((b.lng - a.lng) * R / 2) ** 2; return 12742000 * Math.asin(Math.sqrt(x)); };
  const located = h => h && typeof h.lat === "number" && typeof h.lng === "number";
  // the best reading within `secs`: the first ones a phone gives are the least exact
  const locate = (secs, tick) => new Promise((ok, no) => {
    if (!navigator.geolocation) return no({code: 2}); let best = null, id;
    const end = e => { clearTimeout(t); navigator.geolocation.clearWatch(id); best ? ok(best) : no(e || {code: 3}); }, t = setTimeout(end, secs * 1000);
    id = navigator.geolocation.watchPosition(p => { const c = p.coords; if (!best || c.accuracy < best.acc) { best = {lat: +c.latitude.toFixed(6), lng: +c.longitude.toFixed(6), acc: Math.round(c.accuracy)}; if (tick) tick(best); } if (best.acc <= 4) end(); }, e => { if (e.code === 1) { best = null; end(e); } }, {enableHighAccuracy: true, maximumAge: 0, timeout: secs * 1000}); });
  const gpsErr = e => e && e.code === 1 ? bi("لم يُسمح للموقع بقراءة موقعك الجغرافي. فعّل الإذن من إعدادات المتصفح ثم أعد المحاولة.", "Location is not allowed for this site. Allow it in the browser settings, then try again.") : bi("تعذّر تحديد الموقع. فعّل خدمة الموقع (GPS) في الهاتف واقترب من نافذة، ثم أعد المحاولة.", "Could not find the position. Turn on location (GPS), move near a window and try again.");
  const why = e => e && e.offline ? bi("لا يوجد اتصال بالإنترنت، فلم يُحفظ شيء. أعد المحاولة عند عودة الاتصال.", "No internet connection, nothing was saved. Try again when you are back online.") : e && e.code === "permission-denied" ? bi("رفضت قاعدة البيانات العملية: التعديل لأستاذ المجموعة الموثّق فقط، أو لم تُنشر قواعد الجدول بعد.", "The database refused this: only the group's verified teacher may edit, or the timetable rules are not published yet.") : esc((e && (e.code || e.message)) || e);
  const msg = (h, ok) => `<p class="msg ${ok ? "ok" : "err"}" style="margin:8px 0">${h}</p>`;
  const online = () => navigator.onLine === false ? Promise.reject({offline: true}) : Promise.resolve();

  // ---------- downloading: a picture, the phone's calendar, or paper/PDF. o: {name, teacher, sem, rows: [{t, d, s, e, room, place}]} ----------
  const save = (href, file) => { const a = document.createElement("a"); a.href = href; a.download = file; document.body.appendChild(a); a.click(); setTimeout(() => a.remove(), 500); };
  const wrap = (g, t, w) => { const out = []; let l = ""; String(t || "").split(/\s+/).forEach(x => { const n = l ? l + " " + x : x; if (g.measureText(n).width > w && l) { out.push(l); l = x; } else l = n; }); if (l) out.push(l); return out.slice(0, 3); };
  async function picture(o) {
    try { await document.fonts.load("700 30px 'IBM Plex Sans Arabic'", "جدول"); } catch (e) {}
    const W = 1240, P = 40, rtl = ar(), F = "'IBM Plex Sans Arabic',Tahoma,sans-serif", rows = o.rows.map((r, i) => ({...r, n: i + 1})).filter(has), c = document.createElement("canvas"), g = c.getContext("2d");
    const col = [70, 470, 290, 330], font = (z, b) => { g.font = `${b ? 700 : 400} ${z}px ${F}`; };
    font(26, 1); const L = rows.map(r => { font(26, 1); const t = wrap(g, r.t || "—", col[1] - 24); font(24); return {r, t, h: wrap(g, [r.room, r.place && "(" + r.place + ")"].filter(Boolean).join(" ") || "—", col[3] - 24)}; }), hs = L.map(x => Math.max(2, x.t.length, x.h.length) * 36 + 22), T = 210;
    c.width = W; c.height = T + 60 + hs.reduce((a, b) => a + b, 0) + 70; g.direction = rtl ? "rtl" : "ltr"; g.textAlign = "start"; g.textBaseline = "middle";
    const X = i => { const off = P + col.slice(0, i).reduce((a, b) => a + b, 0); return rtl ? W - off : off; }, pad = rtl ? -12 : 12;
    g.fillStyle = "#fff"; g.fillRect(0, 0, W, c.height); g.fillStyle = "#0b4f6c"; g.fillRect(0, 0, W, T - 20); g.fillStyle = "#fff"; font(42, 1); g.fillText(o.name || "", X(0), 58, W - 2 * P); font(30); g.fillText(tx("جدول المحاضرات", "Lecture timetable") + " · " + tx(...SEM[o.sem]), X(0), 112, W - 2 * P); if (o.teacher) g.fillText(o.teacher, X(0), 156, W - 2 * P);
    let y = T; g.fillStyle = "#e7eff4"; g.fillRect(P, y, W - 2 * P, 60); g.fillStyle = "#14202b"; font(25, 1); [["ت", "#"], ["عنوان المحاضرة", "Title"], ["الموعد", "When"], ["القاعة", "Hall"]].forEach((h, i) => g.fillText(tx(...h), X(i) + pad, y + 30)); y += 60;
    L.forEach((x, k) => { const H = hs[k], mid = (n, i) => y + H / 2 + (i - (n - 1) / 2) * 36; if (k % 2) { g.fillStyle = "#f6f9fb"; g.fillRect(P, y, W - 2 * P, H); } g.fillStyle = "#c2571a"; font(28, 1); g.fillText(String(x.r.n), X(0) + pad, y + H / 2); g.fillStyle = "#14202b"; font(26, 1); x.t.forEach((t, i) => g.fillText(t, X(1) + pad, mid(x.t.length, i)));
      font(23); const w = [x.r.d ? dayT(x.r.d) : "—", x.r.s ? "\u2066" + x.r.s + (x.r.e ? " – " + x.r.e : "") + "\u2069" : ""].filter(Boolean); w.forEach((t, i) => g.fillText(t, X(2) + pad, mid(w.length, i), col[2] - 20)); x.h.forEach((t, i) => g.fillText(t, X(3) + pad, mid(x.h.length, i))); y += H; g.fillStyle = "#cfd9e0"; g.fillRect(P, y, W - 2 * P, 1); });
    g.fillStyle = "#5f6b73"; font(22); g.fillText(tx("بوابة الهندسة الكهربائية", "Electrical Engineering Hub") + " · mohammedkk.github.io", X(0), y + 36); return c.toDataURL("image/png");
  }
  function ics(o) {
    const E = s => String(s || "").replace(/\\/g, "\\\\").replace(/\r?\n/g, " ").replace(/([,;])/g, "\\$1"), Z = ms => new Date(ms).toISOString().replace(/[-:]|\.\d+/g, ""), B = new TextEncoder();
    const fold = l => { let out = "", n = 0; for (const ch of l) { const b = B.encode(ch).length; if (n + b > 73) { out += "\r\n "; n = 1; } out += ch; n += b; } return out; };
    const ev = o.rows.map((r, i) => !r.d ? "" : ["BEGIN:VEVENT", `UID:${o.sem}-${i + 1}-${encodeURIComponent(o.id || o.name || "t").slice(0, 60)}@mohammedkk.github.io`, "DTSTAMP:" + Z(Date.now()), ...(r.s ? ["DTSTART:" + Z(at(r, "s")), "DTEND:" + Z(r.e ? at(r, "e") : at(r, "s") + 36e5)] : ["DTSTART;VALUE=DATE:" + r.d.replace(/-/g, "")]), "SUMMARY:" + E(`${o.name || ""} · ${i + 1}. ${r.t || tx("محاضرة", "Lecture")}`), "LOCATION:" + E([r.room, r.place].filter(Boolean).join(" - ")), ...(r.s ? ["BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:" + E(r.t || tx("محاضرة", "Lecture")), "TRIGGER:-PT30M", "END:VALARM"] : []), "END:VEVENT"].map(fold).join("\r\n")).filter(Boolean);
    return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//EE Hub//Timetable//AR", ...ev, "END:VCALENDAR", ""].join("\r\n");
  }
  function downloads(x, o) {
    const file = "timetable-" + o.sem;
    x.innerHTML = `<div class="tg-step sd-noprint"><div class="tg-row"><button class="tbtn" type="button" data-p>🖼️ ${bi("تنزيل الجدول صورة", "Download as a picture")}</button>${o.rows.some(r => r.d) ? `<button class="tbtn ghost" type="button" data-c>📅 ${bi("إضافة إلى تقويم الهاتف", "Add to the phone's calendar")}</button>` : ""}<button class="tbtn ghost" type="button" data-pr>🖨️ ${bi("طباعة أو حفظ PDF", "Print or save as PDF")}</button></div><div class="sd-dm" role="status"></div></div>`;
    const m = x.querySelector(".sd-dm");
    x.querySelector("[data-p]").onclick = async () => { const u = await picture(o); save(u, file + ".png"); m.innerHTML = `<p class="note">${bi("إذا لم تبدأ عملية التنزيل، اضغط مطولاً على الصورة واختر «حفظ الصورة».", "If the download does not start, press and hold the picture and choose “Save image”.")}</p><img class="sd-pic" alt="${tx("جدول المحاضرات", "Lecture timetable")}" src="${u}">`; };
    const c = x.querySelector("[data-c]"); if (c) c.onclick = () => { const u = URL.createObjectURL(new Blob([ics(o)], {type: "text/calendar;charset=utf-8"})); save(u, file + ".ics"); setTimeout(() => URL.revokeObjectURL(u), 60000); m.innerHTML = `<p class="note">${bi("افتح الملف الذي نزل لتُضاف المحاضرات إلى تقويمك مع تذكير قبل كل محاضرة بنصف ساعة. إذا عدّل الأستاذ الجدول فنزّل الملف من جديد.", "Open the downloaded file to add the lectures to your calendar, with a reminder half an hour before each. If the teacher changes the timetable, download it again.")}</p>`; };
    x.querySelector("[data-pr]").onclick = () => print();
  }
  // ---------- /timetable/?t=<gid>: what the QR opens, with no account needed. The last copy stays on the device for use offline ----------
  async function page(el) {
    const id = new URLSearchParams(location.search).get("t") || "", K = "mhk-tt:" + id; let D = null, off = false, sem = "";
    if (!/^[A-Za-z0-9]{8,40}$/.test(id)) { el.innerHTML = `<div class="card"><h1>🗓️ ${bi("جدول المحاضرات", "Lecture timetable")}</h1>${msg(bi("الرابط غير مكتمل. صوّر باركود الجدول من جديد.", "The link is incomplete. Scan the timetable's QR again."))}</div>`; return; }
    try { const d = await Promise.race([firebase.firestore().collection("schedPub").doc(id).get(), new Promise((a, b) => setTimeout(() => b({code: "unavailable"}), 12000))]);
      if (!d.exists && d.metadata && d.metadata.fromCache) throw {code: "unavailable"};
      if (d.exists) { const x = d.data(); D = {name: x.name, teacher: x.teacher, c1: x.c1, c2: x.c2, at: x.at && x.at.toMillis ? x.at.toMillis() : 0}; try { localStorage.setItem(K, JSON.stringify(D)); } catch (e) {} } else { try { localStorage.removeItem(K); } catch (e) {} } }
    catch (e) { try { D = JSON.parse(localStorage.getItem(K) || "null"); } catch (x) {} off = true; }
    if (!D) { el.innerHTML = `<div class="card"><h1>🗓️ ${bi("جدول المحاضرات", "Lecture timetable")}</h1>${msg(off ? bi("تعذّر تحميل الجدول. تحقق من الاتصال بالإنترنت ثم حدّث الصفحة.", "Could not load the timetable. Check your connection and reload.") : bi("هذا الباركود غير مفعّل. اطلب من أستاذك باركود الجدول الحالي.", "This QR is not active. Ask your teacher for the current one."))}</div>`; return; }
    const nextOf = k => fill(D[k]).map((r, i) => ({r, i, k})).filter(x => x.r.d && at(x.r, "e") >= Date.now()).sort((a, b) => at(a.r, "s") - at(b.r, "s"))[0];
    const nx = [nextOf("c1"), nextOf("c2")].filter(Boolean).sort((a, b) => at(a.r, "s") - at(b.r, "s"))[0]; sem = nx ? nx.k : (D.c1 || []).some(has) || !(D.c2 || []).some(has) ? "c1" : "c2";
    (function draw() { const rows = fill(D[sem]), any = rows.some(has);
      el.innerHTML = `<div class="card"><h1 style="margin-top:0">🗓️ ${esc(D.name)}</h1><p style="margin:0 0 10px">${bi("جدول المحاضرات", "Lecture timetable")}${D.teacher ? " · " + esc(D.teacher) : ""}${D.at ? `<br><small>${bi("آخر تعديل:", "Last change:")} ${new Date(D.at).toLocaleString(ar() ? "ar-IQ" : "en-GB", {timeZone: "Asia/Baghdad", dateStyle: "medium", timeStyle: "short"})}</small>` : ""}</p>${off ? `<p class="note">📴 ${bi("بدون اتصال: هذه آخر نسخة محفوظة على جهازك.", "Offline: the last copy kept on your device.")}</p>` : ""}
        <div class="tg-tabs sd-noprint">${Object.keys(SEM).map(k => `<button type="button" data-s="${k}" aria-selected="${k === sem}">${bi(...SEM[k])}</button>`).join("")}</div><div class="sd-x"></div>
        ${any ? `<ol class="sd-l">${rows.map((r, i) => !has(r) ? "" : `<li class="${nx && nx.k === sem && nx.i === i ? "next" : r.d && at(r, "e") < Date.now() ? "past" : ""}"><span class="sd-n">${i + 1}</span><div>${nx && nx.k === sem && nx.i === i ? `<small>🔔 ${bi("المحاضرة القادمة", "Next lecture")}</small><br>` : ""}<span class="t">${esc(r.t) || bi("بلا عنوان", "Untitled")}</span><br><small>${r.room ? "🏛️ " + esc(r.room) + (r.place ? ` (${esc(r.place)})` : "") : bi("لم تُحدَّد القاعة", "No hall yet")}</small></div><div class="w">${r.d ? esc(dayT(r.d)) : "—"}${r.s ? `<br><bdi dir="ltr">${esc(r.s)}${r.e ? " – " + esc(r.e) : ""}</bdi>` : ""}</div></li>`).join("")}</ol>` : `<p class="note">${bi("لم ينشر الأستاذ جدول هذا الفصل بعد.", "This semester's timetable is not published yet.")}</p>`}</div>`;
      el.querySelectorAll("[data-s]").forEach(b => b.onclick = () => { sem = b.dataset.s; draw(); });
      if (any) downloads(el.querySelector(".sd-x"), {id, name: D.name, teacher: D.teacher, sem, rows}); })();
  }

  // o: {db, FV, gid, uid, name, title, teacher, dev, edit}; returns {off, dirty}
  window.MHKSched = {page, ics, mount(el, o) {
    const G = o.db.collection("groups").doc(o.gid).collection("sched"), HL = o.db.collection("halls"), PB = o.db.collection("schedPub").doc(o.gid), un = [];
    let sem = "", data = {}, got = {}, halls = [], editing = false, draft = null, dirty = false, bad = null, dead = false, pub = null, need = false;
    const $ = s => el.querySelector(s), nrm = s => String(s || "").trim().replace(/\s+/g, " ").toLowerCase(), hall = r => halls.find(h => h.id === r.hid) || (!r.hid && r.room ? halls.find(h => nrm(h.name) === nrm(r.room)) : undefined), hname = r => (hall(r) || {}).name || r.room || "";
    const setDirty = v => { dirty = v; const s = $(".sd-st"); if (s) s.innerHTML = v ? `● ${bi("تعديلات غير محفوظة", "Unsaved changes")}` : ""; };
    const leave = e => { if (dirty) { e.preventDefault(); e.returnValue = ""; } }; addEventListener("beforeunload", leave);
    const next = () => { let b = null; for (const k in SEM) fill((data[k] || {}).rows).forEach((r, i) => { if (r.d && at(r, "e") >= Date.now() && (!b || at(r, "s") < at(b.r, "s"))) b = {r, i, k}; }); return b; };
    const time = r => r.s ? `<bdi dir="ltr">${esc(r.s)}${r.e ? " – " + esc(r.e) : ""}</bdi>` : "";
    const place = r => { const h = hall(r), n = hname(r); return n ? `🏛️ ${esc(n)}${h && h.place ? ` <small>(${esc(h.place)})</small>` : ""}${located(h) ? ` <a href="https://www.google.com/maps?q=${h.lat},${h.lng}" target="_blank" rel="noopener">📍 ${bi("الخريطة", "Map")}</a>` : ""}` : ""; };

    function draw() {
      if (dead) return;
      if (bad) { el.innerHTML = msg(why(bad)); return; }
      if (!got.c1 || !got.c2) { el.innerHTML = `<p>⏳ ${bi("جارٍ التحميل…", "Loading…")}</p>`; return; }
      const nx = next(); if (!sem) sem = nx ? nx.k : "c1";
      el.innerHTML = `<div class="tg-tabs" style="margin-top:0">${Object.keys(SEM).map(k => `<button type="button" data-s="${k}" aria-selected="${k === sem}">${bi(...SEM[k])}</button>`).join("")}</div><div class="sd-m" role="status"></div><div class="sd-b"></div>`;
      el.querySelectorAll("[data-s]").forEach(b => b.onclick = () => { if (b.dataset.s === sem) return; if (dirty && !confirm(tx("لديك تعديلات غير محفوظة. هل تريد تركها؟", "You have unsaved changes. Leave them?"))) return; setDirty(false); draft = null; sem = b.dataset.s; draw(); });
      editing ? drawEdit() : drawView(nx);
    }

    function drawView(nx) {
      const rows = fill((data[sem] || {}).rows), any = rows.some(has), b = $(".sd-b");
      b.innerHTML = (nx ? `<div class="sd-next">🔔 ${bi("المحاضرة القادمة", "Next lecture")}<br><b>${nx.i + 1}. ${esc(nx.r.t) || bi("بلا عنوان", "Untitled")}</b><br>🗓️ ${esc(dayT(nx.r.d))} ${nx.r.s ? "· 🕘 " + time(nx.r) : ""}<br>${place(nx.r) || `<span class="sd-miss">${bi("لم تُحدَّد القاعة بعد", "Hall not set yet")}</span>`}
          ${located(hall(nx.r)) ? `<div style="margin-top:8px"><button class="tbtn ghost" type="button" data-far="${esc(nx.r.hid)}">📏 ${bi("كم أبعد عن القاعة؟", "How far am I from the hall?")}</button> <span class="sd-far" role="status"></span></div>` : ""}</div>` : "")
        + (o.edit ? `<div class="tg-row" style="margin-bottom:10px"><button class="tbtn" type="button" data-ed>✏️ ${bi(any ? "تعديل الجدول" : "إعداد الجدول", any ? "Edit the timetable" : "Set up the timetable")}</button><button class="tbtn ghost" type="button" data-hl>🏛️ ${bi("القاعات ومواقعها", "Halls and positions")}</button></div><div class="sd-hl" hidden></div>` : "")
        + `<div class="tg-row" style="margin-bottom:10px">${o.edit || pub ? `<button class="tbtn ghost" type="button" data-qr>📷 ${bi("باركود الجدول", "Timetable QR")}</button>` : ""}${any ? `<button class="tbtn ghost" type="button" data-dl>⬇️ ${bi("تنزيل الجدول", "Download")}</button>` : ""}</div><div class="sd-x"></div>`
        + (any ? `<ol class="sd-l">${rows.map((r, i) => !has(r) && !o.edit ? "" : `<li class="${nx && nx.k === sem && nx.i === i ? "next" : r.d && at(r, "e") < Date.now() ? "past" : ""}"><span class="sd-n">${i + 1}</span><div><span class="t">${esc(r.t) || `<span class="sd-miss">${bi("بلا عنوان", "Untitled")}</span>`}</span><br><small>${place(r) || `<span class="sd-miss">${bi("لم تُحدَّد القاعة", "No hall yet")}</span>`}</small></div><div class="w">${r.d ? esc(dayT(r.d)) : "—"}${r.s ? "<br>" + time(r) : ""}</div></li>`).join("")}</ol>`
          : `<p class="note">${o.edit ? bi(`لا يوجد جدول لهذا الفصل بعد. اضغط «إعداد الجدول» لكتابة عناوين المحاضرات الـ${N} ومواعيدها وقاعاتها.`, `No timetable for this semester yet. Set it up to enter the ${N} lectures, their dates and halls.`) : bi("لم ينشر الأستاذ جدول هذا الفصل بعد.", "The teacher has not published this semester's timetable yet.")}</p>`);
      const xb = $(".sd-x"), tog = (b, k, fn) => { if (b) b.onclick = () => { if (xb.dataset.k === k) { xb.dataset.k = ""; xb.innerHTML = ""; return; } xb.dataset.k = k; fn(xb); }; };
      tog($("[data-qr]"), "qr", drawQR); tog($("[data-dl]"), "dl", x => downloads(x, {name: o.title, teacher: o.teacher, sem, rows: flat(rows)}));
      const f = $("[data-far]"); if (f) f.onclick = () => far(f.dataset.far, $(".sd-far"), f);
      if (o.edit) { $("[data-ed]").onclick = () => { editing = true; draft = null; draw(); };
        $("[data-hl]").onclick = () => { const h = $(".sd-hl"); h.hidden = !h.hidden; if (!h.hidden) drawHalls(h); }; }
    }
    const flat = rows => fill(rows).map(r => ({t: r.t, d: r.d, s: r.s, e: r.e, room: hname(r), place: (hall(r) || {}).place || ""}));
    const pubDoc = d => ({name: String(o.title || "").slice(0, 80), teacher: String(o.teacher || "").slice(0, 80), c1: flat((d.c1 || {}).rows), c2: flat((d.c2 || {}).rows), by: o.uid, at: o.FV.serverTimestamp()});
    async function drawQR(x) {
      if (!pub) { x.innerHTML = `<div class="tg-step"><b>📷 ${bi("باركود لجدول المحاضرات", "A QR for the timetable")}</b><p class="note">${bi("كل من يصوّر الباركود يشاهد الجدول وينزّله من غير حساب ولا انضمام إلى المجموعة. يظهر له اسم المجموعة واسم الأستاذ والعناوين والمواعيد والقاعات فقط. الباركود ثابت، فتستطيع طباعته وتعليقه، وكل تعديل تحفظه يظهر فيه.", "Whoever scans it can see and download the timetable with no account and without joining the group. It shows only the group's name, the teacher's name, titles, dates and halls. The QR never changes, so you can print it; every change you save appears in it.")}</p><button class="tbtn" type="button" data-mk>${bi("إنشاء الباركود", "Create the QR")}</button><div class="sd-qm"></div></div>`;
        x.querySelector("[data-mk]").onclick = async e => { const b = e.currentTarget; b.disabled = true; try { await online(); await PB.set(pubDoc(data)); pub = true; drawQR(x); } catch (er) { b.disabled = false; x.querySelector(".sd-qm").innerHTML = msg(why(er)); } }; return; }
      const link = location.origin + "/timetable/?t=" + encodeURIComponent(o.gid);
      x.innerHTML = `<div class="tg-step" style="text-align:center"><b>📷 ${bi("صوّر الباركود لتنزيل جدول المحاضرات", "Scan to download the lecture timetable")}</b><div class="sd-qr">…</div><div class="tg-row" style="justify-content:center"><button class="tbtn" type="button" data-png>⬇️ ${bi("تنزيل الباركود", "Download the QR")}</button><button class="tbtn ghost" type="button" data-cp>🔗 ${bi("نسخ الرابط", "Copy the link")}</button><a class="tbtn ghost" href="${esc(link)}" target="_blank" rel="noopener">👁️ ${bi("معاينة", "Preview")}</a>${o.edit ? `<button class="tbtn ghost" type="button" data-off>⛔ ${bi("إيقاف الباركود", "Turn off")}</button>` : ""}</div><div class="sd-qm" role="status"></div></div>`;
      const m = x.querySelector(".sd-qm");
      try { x.querySelector(".sd-qr").innerHTML = await MHKScan.svg(link); } catch (e) { m.innerHTML = msg(esc(e.message || e)); }
      x.querySelector("[data-png]").onclick = () => MHKScan.png(link, o.title, tx("جدول المحاضرات", "Lecture timetable"), "timetable-qr");
      x.querySelector("[data-cp]").onclick = async () => { try { await navigator.clipboard.writeText(link); m.innerHTML = msg(bi("نُسخ الرابط.", "Copied."), true); } catch (e) { m.innerHTML = `<bdi dir="ltr">${esc(link)}</bdi>`; } };
      const of = x.querySelector("[data-off]"); if (of) of.onclick = async () => { if (!confirm(tx("إيقاف الباركود؟ لن يفتح الجدول لمن يصوّره حتى تنشئه من جديد.", "Turn the QR off? It will not open the timetable until you create it again."))) return; try { await online(); await PB.delete(); pub = false; drawQR(x); } catch (e) { m.innerHTML = msg(why(e)); } };
    }
    async function far(id, out, btn) {
      const h = halls.find(x => x.id === id); if (!h) return; btn.disabled = true; out.innerHTML = `⏳ ${bi("جارٍ تحديد موقعك…", "Finding your position…")}`;
      try { const p = await locate(12), m = Math.round(dist(p, h)), sum = p.acc + (h.acc || 0);
        out.innerHTML = `<b>${bi(`${m} متراً تقريباً`, `about ${m} m`)}</b> <small>(${bi(`هامش الخطأ ±${sum} متراً`, `±${sum} m`)})</small> ${m <= h.r ? "✅ " + bi("ضمن نطاق القاعة", "within the hall's range") : m - sum <= h.r ? "🟡 " + bi("قد تكون داخل النطاق، والقراءة غير دقيقة كفاية", "possibly within range; the reading is not exact enough") : "🔴 " + bi("خارج نطاق القاعة", "outside the hall's range")}<br><small>${bi("هذا فحص فقط: لا يُحفظ موقعك ولا يُسجَّل حضور.", "This is only a check: your position is not saved and no attendance is recorded.")}</small>`; }
      catch (e) { out.innerHTML = gpsErr(e); } btn.disabled = false;
    }

    // ---------- the teacher's form ----------
    const opts = r => `<option value="">— ${tx("اختر القاعة", "Choose a hall")} —</option>` + (r.room && !hall(r) ? `<option value="${esc(r.hid || "~")}" selected>${esc(r.room)}</option>` : "") + halls.map(h => `<option value="${esc(h.id)}"${h === hall(r) ? " selected" : ""}>${esc(h.name)}${h.place ? " · " + esc(h.place) : ""}${located(h) ? " 📍" : ""}</option>`).join("");
    function drawEdit() {
      if (!draft) draft = fill((data[sem] || {}).rows); const b = $(".sd-b");
      b.innerHTML = `<div class="tg-step"><h3>🏛️ ${bi("القاعات ومواقعها", "Halls and positions")}</h3><div class="sd-hl"></div></div>
        <details class="tg-step" data-ph><summary><b>📸 ${bi("املأ الجدول من صورة (لوحة الإعلانات أو ورقة)", "Fill in from a photo (noticeboard or paper)")}</b></summary><div class="sd-ph" style="margin-top:10px"></div></details>
        <div class="tg-step" data-dep hidden></div>
        <details class="tg-step"><summary><b>⚡ ${bi("تعبئة سريعة: محاضرة كل أسبوع في اليوم نفسه", "Quick fill: one lecture a week on the same day")}</b></summary><div class="sd-f" style="margin-top:10px"><label>${bi("تاريخ المحاضرة الأولى", "First lecture's date")}<input type="date" data-q="d"></label><label>${bi("من الساعة", "From")}<input type="time" data-q="s"></label><label>${bi("إلى الساعة", "To")}<input type="time" data-q="e"></label><label>${bi("القاعة", "Hall")}<select data-q="hid" data-h>${opts({})}</select></label><button class="tbtn" type="button" data-qgo>${bi("تعبئة", "Fill")}</button></div><p class="note" style="margin:8px 0 0">${bi(`تُطبَّق الحقول التي تملؤها فقط على المحاضرات الـ${N}، ولا تتغير العناوين. تستطيع تعديل أي محاضرة بعدها.`, `Only the fields you fill in are applied to all ${N} lectures; titles do not change. You can edit any lecture afterwards.`)}</p></details>
        <div class="sd-left" role="status" hidden></div>
        ${draft.map((r, i) => `<div class="sd-e" data-i="${i}"><span class="sd-n">${i + 1}</span><label class="a">${bi("عنوان المحاضرة", "Lecture title")}<input data-k="t" maxlength="160" value="${esc(r.t)}"></label><label class="b d">${bi("التاريخ", "Date")}<input type="date" data-k="d" value="${esc(r.d)}"></label><label class="b">${bi("من", "From")}<input type="time" data-k="s" value="${esc(r.s)}"></label><label class="b">${bi("إلى", "To")}<input type="time" data-k="e" value="${esc(r.e)}"></label><label class="b h">${bi("القاعة", "Hall")}<select data-k="hid" data-h>${opts(r)}</select></label></div>`).join("")}
        <div class="sd-save"><button class="tbtn" type="button" data-ok>💾 ${bi("حفظ الجدول ونشره للمجموعة", "Save and publish to the group")}</button><button class="tbtn ghost" type="button" data-no>${bi("إغلاق", "Close")}</button><span class="sd-st" role="status"></span></div>`;
      drawDept($("[data-dep]")); drawHalls($(".sd-hl")); setDirty(dirty); drawPhoto($(".sd-ph")); mark();
      const put = (i, k, v) => { if (k === "hid" && v === "~") return; draft[i][k] = v; if (k === "hid") draft[i].room = (halls.find(h => h.id === v) || {}).name || ""; };
      b.querySelectorAll(".sd-e [data-k]").forEach(x => x.oninput = () => { put(+x.closest(".sd-e").dataset.i, x.dataset.k, x.value); setDirty(true); mark(); });
      $("[data-qgo]").onclick = () => { const v = {}; b.querySelectorAll("[data-q]").forEach(x => { if (x.value) v[x.dataset.q] = x.value; }); if (!Object.keys(v).length) return;
        draft.forEach((r, i) => Object.keys(v).forEach(k => put(i, k, k === "d" ? addDays(v.d, 7 * i) : v[k]))); dirty = true; draw(); };
      $("[data-no]").onclick = () => { if (dirty && !confirm(tx("لديك تعديلات غير محفوظة. هل تريد تركها؟", "You have unsaved changes. Leave them?"))) return; setDirty(false); editing = need = false; draft = null; draw(); };
      $("[data-ok]").onclick = async e => { const btn = e.currentTarget, rows = draft.map(r => { const h = hall(r); return {...r, t: r.t.trim().slice(0, 160), hid: h ? h.id : r.hid, room: h ? h.name : r.room}; }), say = h => { $(".sd-m").innerHTML = h; $(".sd-m").scrollIntoView({block: "center"}); };
        const w = rows.findIndex(r => r.s && r.e && r.e <= r.s); if (w >= 0) return say(msg(bi(`وقت انتهاء المحاضرة ${w + 1} يجب أن يكون بعد وقت بدايتها.`, `Lecture ${w + 1} must end after it starts.`)));
        btn.disabled = true;
        try { await online(); const w1 = {rows, by: o.uid, at: o.FV.serverTimestamp()};
          if (pub) { const b = o.db.batch(); b.set(G.doc(sem), w1); b.set(PB, pubDoc({...data, [sem]: {rows}})); await b.commit(); } else await G.doc(sem).set(w1); } catch (er) { btn.disabled = false; return say(msg(why(er))); }
        data[sem] = {rows}; setDirty(false); editing = need = false; draft = null; draw();
        const L = f => rows.map((r, i) => f(r) ? i + 1 : 0).filter(Boolean).join("، "), a = L(r => !r.t), h = L(r => !r.room), d = L(r => !r.d);
        say(msg(`✅ ${bi("حُفظ الجدول ويظهر الآن لأعضاء المجموعة.", "Saved. The group's members can see it now.")}`, true) + (a || h || d ? `<p class="note">⚠️ ${[a && bi(`محاضرات بلا عنوان: ${a}`, `No title: ${a}`), h && bi(`بلا قاعة: ${h}`, `No hall: ${h}`), d && bi(`بلا تاريخ: ${d}`, `No date: ${d}`)].filter(Boolean).join("<br>")}</p>` : "")); };
    }

    // the lectures the department's coordinator put in this teacher's name (exam project, depts/{did}/tt): one press fills the dates,
    // the time and the hall of all the lectures; titles stay as they are
    let DEP = null;
    async function deptCells() {
      const EX = {apiKey: "AIzaSyC3b99ygVIeJUlly9amj1MCodZhj5eA4iA", authDomain: "exam-test2026.firebaseapp.com", projectId: "exam-test2026"}; let ea; try { ea = firebase.app("exam"); } catch (e) { ea = firebase.initializeApp(EX, "exam"); }
      const u = await new Promise(r => { const off = ea.auth().onAuthStateChanged(x => { off(); r(x); }, () => r(null)); }); if (!u) return [];
      if (!window.CRD) await new Promise((ok, no) => { const s = document.createElement("script"); s.src = "/exam/crd-core.js"; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
      const x = ea.firestore(), {did} = await CRD.mine(x, u); if (!did) return []; const D = x.collection("depts").doc(did), [d, q] = await Promise.all([D.get(), D.collection("tt").where("pub", "==", true).get()]), slots = (d.data() || {}).slots || CRD.dept0.slots, em = String(u.email || "").toLowerCase();
      return q.docs.flatMap(t => { const T = t.data(); return T.cells.filter(c => c.te === em).map(c => ({...c, g: CRD.rname(T, !ar()), tm: CRD.times((slots[T.shift] || [])[c.s] || "")})); });
    }
    async function drawDept(box) {
      if (!box) return; try { DEP = DEP || await deptCells(); } catch (e) { return; } if (!DEP.length || !box.isConnected) return; box.hidden = false;
      const wd = c => (c.d + 6) % 7, near = c => { const n = new Date(Date.now() + 3 * 36e5); n.setUTCDate(n.getUTCDate() + (wd(c) - n.getUTCDay() + 7) % 7); return n.toISOString().slice(0, 10); };
      box.innerHTML = `<b>🗓️ ${bi("من جدول مقرر القسم", "From the coordinator's timetable")}</b><div class="sd-f" style="margin-top:8px"><label>${bi("محاضرتك", "Your lecture")}<select data-dc>${DEP.map((c, i) => `<option value="${i}">${esc(`${c.c} · ${c.g} · ${tx(CRD.DAYS[c.d], CRD.DAYS_EN[c.d])} ${c.tm ? c.tm.join("–") : ""}${c.h ? " · " + c.h : ""}`)}</option>`).join("")}</select></label><label>${bi("تاريخ المحاضرة الأولى", "First lecture's date")}<input type="date" data-dd></label><button class="tbtn" type="button" data-dg>${bi("تعبئة المواعيد والقاعة", "Fill dates and hall")}</button></div>`;
      const s = box.querySelector("[data-dc]"), dd = box.querySelector("[data-dd]"), set = () => dd.value = near(DEP[+s.value]); set(); s.onchange = set;
      box.querySelector("[data-dg]").onclick = () => { const c = DEP[+s.value], h = halls.find(q => nrm(q.name) === nrm(c.h)); if (!dd.value) return; if (new Date(dd.value + "T12:00:00Z").getUTCDay() !== wd(c) && !confirm(tx("هذا التاريخ ليس في يوم المحاضرة حسب جدول القسم. المتابعة؟", "That date is not on the lecture's day. Continue?"))) return;
        draft.forEach((r, i) => { r.d = addDays(dd.value, 7 * i); if (c.tm) [r.s, r.e] = c.tm; if (c.h) { r.hid = h ? h.id : ""; r.room = h ? h.name : c.h; } }); dirty = true; draw(); };
    }
    // what is still empty after a photo filled the form, marked in red until the teacher completes it
    function mark() {
      const box = $(".sd-left"); if (!box || !draft) return; const miss = {t: [], d: [], s: [], e: [], hid: []};
      el.querySelectorAll(".sd-e").forEach(row => { const i = +row.dataset.i, r = draft[i]; for (const k in miss) { const no = k === "hid" ? !r.room && !r.hid : !r[k]; if (no) miss[k].push(i + 1); const inp = row.querySelector(`[data-k="${k}"]`); if (inp) inp.classList.toggle("sd-need", need && no); } });
      const L = [["t", "العنوان", "Title"], ["d", "التاريخ", "Date"], ["s", "وقت البداية", "Start"], ["e", "وقت النهاية", "End"], ["hid", "القاعة", "Hall"]].filter(x => miss[x[0]].length);
      box.hidden = !need; if (!need) return;
      const nw = [...new Set(draft.filter(r => r.room && !hall(r)).map(r => r.room))];
      box.innerHTML = (L.length ? `🔴 <b>${bi("بقي عليك إكمال:", "Still to complete:")}</b><br>${L.map(([k, a, e]) => `${bi(a, e)}: ${miss[k].length === N ? bi("كل المحاضرات", "all lectures") : bi("المحاضرات ", "lectures ") + miss[k].join("، ")}`).join("<br>")}` : `✅ <b>${bi("الجدول مكتمل. راجعه ثم احفظه.", "Complete. Check it, then save.")}</b>`)
        + (nw.length ? `<div style="margin-top:8px">🏛️ ${bi("قاعات غير مضافة إلى القائمة:", "Halls not in the list yet:")} ${nw.map(n => `<button class="tbtn ghost" type="button" data-nh="${esc(n)}">➕ ${esc(n)}</button>`).join(" ")}</div><div class="sd-nm"></div>` : "");
      box.querySelectorAll("[data-nh]").forEach(b => b.onclick = async () => { b.disabled = true; try { await online(); await HL.add({name: b.dataset.nh.slice(0, 60), place: "", r: 10, by: o.uid, byName: String(o.name || "").slice(0, 60), at: o.FV.serverTimestamp()}); } catch (e) { b.disabled = false; box.querySelector(".sd-nm").innerHTML = msg(why(e)); } });
    }
    // ---------- a photo of a printed timetable ----------
    const DAYS = [["الأحد", "Sunday"], ["الاثنين", "Monday"], ["الثلاثاء", "Tuesday"], ["الأربعاء", "Wednesday"], ["الخميس", "Thursday"], ["الجمعة", "Friday"], ["السبت", "Saturday"]];
    const today = () => new Date(Date.now() + 108e5).toISOString().slice(0, 10);
    const apply = f => { if (draft.some(has) && !confirm(tx("سيُستبدل ما كُتب في المواعيد والقاعات بما قُرئ من الصورة. هل تتابع؟", "Dates and halls already typed will be replaced by what was read. Continue?"))) return; draft.forEach(f); need = dirty = true; draw(); const b = $(".sd-left"); if (b) b.scrollIntoView({block: "center"}); };
    const setRoom = (r, name) => { if (!name) return; r.room = name; r.hid = ""; const h = hall(r); if (h) { r.hid = h.id; r.room = h.name; } };
    function drawPhoto(x) {
      if (!x) return;
      x.innerHTML = `<p class="note" style="margin-top:0">${bi("صوّر الجدول بوضوح ومن الأمام. تُقرأ الأيام والأوقات والقاعات والعناوين وتوضع في النموذج، ثم تراجعها أنت وتكمل الناقص قبل الحفظ.", "Take a clear, straight photo. Days, times, halls and titles are read into the form; you check them and complete the rest before saving.")}</p>
        <p class="note">🔒 ${bi("تُرسل الصورة إلى خدمة Google Gemini لقراءتها، وقد تستعمل Google بيانات الخدمة المجانية لتحسين خدماتها. لا تُحفظ الصورة في الموقع. لا تصوّر أسماء طلبة أو أرقام هواتف.", "The photo is sent to Google Gemini to be read; Google may use free-service data to improve its services. The site does not keep the photo. Do not include student names or phone numbers.")}</p>
        <div class="tg-row"><label class="tbtn" style="cursor:pointer">📸 ${bi("أوافق، التقط صورة", "I agree, take a photo")}<input type="file" accept="image/*" capture="environment" hidden data-f></label><label class="tbtn ghost" style="cursor:pointer">🖼️ ${bi("أوافق، اختر صورة", "I agree, choose a picture")}<input type="file" accept="image/*" hidden data-f></label></div><div class="sd-po" role="status"></div>`;
      const out = x.querySelector(".sd-po");
      x.querySelectorAll("[data-f]").forEach(i => i.onchange = async () => { const f = i.files[0]; i.value = ""; if (!f) return; out.innerHTML = `<p>⏳ ${bi("جارٍ قراءة الصورة، قد تستغرق نصف دقيقة…", "Reading the photo, this can take half a minute…")}</p>`;
        try { await online(); if (!window.HubAI || !HubAI.timetable) throw new Error("fail"); found(out, await HubAI.timetable(f, o.uid)); }
        catch (e) { out.innerHTML = msg(e && e.offline ? why(e) : ({limit: bi("وصلت حد القراءات اليومي (10 صور). أعد المحاولة غداً أو املأ الجدول يدوياً.", "Daily limit reached (10 photos). Try tomorrow or fill in by hand."), busy: bi("خدمة القراءة مشغولة الآن. أعد المحاولة بعد دقائق.", "The reading service is busy. Try again in a few minutes."), image: bi("تعذّر فتح الصورة. جرّب صورة بصيغة JPG أو PNG.", "Could not open the picture. Try a JPG or PNG.")}[e && e.message] || bi("تعذّرت قراءة الصورة. أعد المحاولة بصورة أوضح، أو استعمل التعبئة السريعة.", "Could not read the photo. Try a clearer one, or use quick fill."))); } });
    }
    function found(out, R) {
      const L = R.lectures.filter(l => l.title || l.date), W = R.slots;
      if (!L.length && !W.length) { out.innerHTML = msg(bi("لم أجد جدول محاضرات في الصورة. جرّب صورة أوضح.", "No timetable found in the photo. Try a clearer one.")); return; }
      out.innerHTML = (L.length ? `<div class="tg-step"><b>${bi(`قُرئت ${L.length} محاضرة بعناوينها`, `${L.length} lectures read`)}</b><ol style="margin:8px 0">${L.slice(0, N).map(l => `<li>${esc(l.title) || "—"} <small>${esc([l.date, l.start && l.start + (l.end ? "–" + l.end : ""), l.hall].filter(Boolean).join(" · "))}</small></li>`).join("")}</ol><button class="tbtn" type="button" data-ap="l">✅ ${bi("ضعها في النموذج", "Put them in the form")}</button></div>` : "")
        + (W.length ? `<div class="tg-step"><b>${bi("هذا جدول أسبوعي. اختر محاضرتك:", "This is a weekly timetable. Choose your lecture:")}</b>${W.length > 6 ? `<input class="tg-in" type="search" data-flt placeholder="${tx("ابحث باسم المقرر أو الأستاذ", "Search by course or teacher")}" style="margin-top:8px">` : ""}<div>${W.map((w, i) => `<label class="sd-slot"><input type="radio" name="sd-w" value="${i}"${W.length === 1 ? " checked" : ""}><span><b>${esc(w.course) || bi("بلا اسم", "Unnamed")}</b><br><small>${bi(...DAYS[w.day])} · <bdi dir="ltr">${esc(w.start || "?")} – ${esc(w.end || "?")}</bdi>${w.hall ? " · 🏛️ " + esc(w.hall) : ""}${w.teacher ? " · " + esc(w.teacher) : ""}${w.group ? " · " + esc(w.group) : ""}</small></span></label>`).join("")}</div><label style="font-weight:700">${bi("تاريخ أول محاضرة", "First lecture's date")}<input class="tg-in" type="date" data-d0></label><p class="note">${bi(`تُوزَّع المحاضرات الـ${N} أسبوعياً ابتداءً من هذا التاريخ.`, `The ${N} lectures run weekly from this date.`)}</p><button class="tbtn" type="button" data-ap="w">✅ ${bi("املأ النموذج", "Fill in the form")}</button><div class="sd-wm"></div></div>` : "");
      const d0 = out.querySelector("[data-d0]"), pick = () => { const c = out.querySelector("[name=sd-w]:checked"); return c ? W[+c.value] : null; };
      const first = () => { const w = pick(); if (!w || !d0) return; let d = today(); while (new Date(d + "T12:00:00Z").getUTCDay() !== w.day) d = addDays(d, 1); d0.value = d; };
      out.querySelectorAll("[name=sd-w]").forEach(r => r.onchange = first); first();
      const fl = out.querySelector("[data-flt]"); if (fl) fl.oninput = () => out.querySelectorAll(".sd-slot").forEach(l => l.hidden = l.style.display = nrm(l.textContent).includes(nrm(fl.value)) ? "" : "none");
      const al = out.querySelector('[data-ap="l"]'), aw = out.querySelector('[data-ap="w"]');
      if (al) al.onclick = () => { const by = {}; L.forEach((l, i) => { const n = l.n >= 1 && l.n <= N && !by[l.n] ? l.n : i + 1; if (n <= N) by[n] = l; });
        apply((r, i) => { const l = by[i + 1]; if (!l) return; if (l.title) r.t = l.title; if (l.date) r.d = l.date; if (l.start) r.s = l.start; if (l.end) r.e = l.end; setRoom(r, l.hall); }); };
      if (aw) aw.onclick = () => { const w = pick(), m = out.querySelector(".sd-wm"); if (!w) { m.innerHTML = msg(bi("اختر محاضرتك من القائمة أولاً.", "Choose your lecture first.")); return; } if (!d0.value) { d0.focus(); return; }
        if (new Date(d0.value + "T12:00:00Z").getUTCDay() !== w.day && !confirm(tx(`التاريخ الذي اخترته ليس يوم ${DAYS[w.day][0]}. هل تتابع؟`, `That date is not a ${DAYS[w.day][1]}. Continue?`))) return;
        const start = d0.value; apply((r, i) => { r.d = addDays(start, 7 * i); if (w.start) r.s = w.start; if (w.end) r.e = w.end; setRoom(r, w.hall); }); };
    }

    // ---------- halls ----------
    function drawHalls(box) {
      if (!box) return; const mineH = h => o.dev || h.by === o.uid;
      box.innerHTML = `<p class="note">${bi("تُضاف القاعة مرة واحدة ويستعملها كل الأساتذة. لتثبيت إحداثياتها قف في وسط القاعة واضغط «التقاط الإحداثيات» من هاتفك.", "A hall is added once and shared by all teachers. To set its position, stand in the middle of the hall and press “Capture position” on your phone.")}</p>
        <div class="sd-f"><label>${bi("رقم القاعة أو اسمها", "Hall number or name")}<input data-hn maxlength="60" placeholder="${tx("مثال: قاعة 5", "e.g. Hall 5")}"></label><label>${bi("البناية أو الطابق (اختياري)", "Building or floor (optional)")}<input data-hp maxlength="80"></label><button class="tbtn" type="button" data-hadd>➕ ${bi("إضافة قاعة", "Add hall")}</button></div><div data-hm role="status"></div>
        ${halls.map(h => `<div class="sd-h" data-id="${esc(h.id)}"><div><b>${esc(h.name)}</b>${h.place ? ` <small>· ${esc(h.place)}</small>` : ""}<br><small>${located(h) ? `📍 <bdi dir="ltr">${h.lat.toFixed(6)}, ${h.lng.toFixed(6)}</bdi> · ${bi(`دقة الالتقاط ±${h.acc} م`, `captured ±${h.acc} m`)}${h.acc > h.r ? ` <span class="sd-miss">⚠️ ${bi("أوسع من نطاق الحضور، أعد الالتقاط قرب نافذة", "wider than the range; capture again near a window")}</span>` : ""}` : `○ ${bi("لم تُلتقط الإحداثيات بعد", "No position yet")}`}${mineH(h) ? "" : ` · ${bi("أضافها", "by")} ${esc(h.byName || "")}`}</small></div>
          ${mineH(h) ? `<label style="font-size:.86em">${bi("نطاق الحضور", "Range")} <select data-r class="tg-in" style="width:auto;display:inline-block">${RAD.map(v => `<option value="${v}"${v === h.r ? " selected" : ""}>${v} ${tx("م", "m")}</option>`).join("")}</select></label><button class="tbtn ghost" type="button" data-cap>📍 ${bi(located(h) ? "إعادة الالتقاط" : "التقاط الإحداثيات", located(h) ? "Capture again" : "Capture position")}</button>` : ""}${located(h) ? `<button class="tbtn ghost" type="button" data-t1>📏 ${bi("فحص", "Test")}</button>` : ""}${mineH(h) ? `<button class="tbtn ghost" type="button" data-del aria-label="${tx("حذف القاعة", "Delete the hall")}">🗑️</button>` : ""}<div class="sd-hs" role="status" style="flex:1 1 100%"></div></div>`).join("")}`;
      const m = box.querySelector("[data-hm]"), nm = box.querySelector("[data-hn]"), norm = s => String(s || "").trim().replace(/\s+/g, " ").toLowerCase();
      box.querySelector("[data-hadd]").onclick = async e => { const name = nm.value.trim().slice(0, 60), pl = box.querySelector("[data-hp]").value.trim().slice(0, 80); if (!name) return nm.focus();
        if (halls.some(h => norm(h.name) === norm(name) && norm(h.place) === norm(pl))) { m.innerHTML = msg(bi("هذه القاعة مضافة مسبقاً.", "This hall is already in the list.")); return; }
        const btn = e.currentTarget; btn.disabled = true; try { await online(); await HL.add({name, place: pl, r: 10, by: o.uid, byName: String(o.name || "").slice(0, 60), at: o.FV.serverTimestamp()}); } catch (er) { btn.disabled = false; m.innerHTML = msg(why(er)); } };
      box.querySelectorAll(".sd-h").forEach(row => { const h = halls.find(x => x.id === row.dataset.id), st = row.querySelector(".sd-hs"), q = s => row.querySelector(s), up = async v => { try { await online(); await HL.doc(h.id).update({...v, at: o.FV.serverTimestamp()}); } catch (e) { st.innerHTML = msg(why(e)); } };
        if (q("[data-r]")) q("[data-r]").onchange = e => up({r: +e.target.value});
        if (q("[data-t1]")) q("[data-t1]").onclick = e => far(h.id, st, e.currentTarget);
        if (q("[data-cap]")) q("[data-cap]").onclick = async e => { const b = e.currentTarget; b.disabled = true; st.innerHTML = `⏳ ${bi("ابقَ وسط القاعة 20 ثانية…", "Stay in the middle of the hall for 20 seconds…")} <span></span>`;
          try { const p = await locate(20, x => { const s = st.querySelector(":scope > span:last-child"); if (s) s.textContent = `±${x.acc} ${tx("م", "m")}`; });
            // a computer guesses from the network, often kilometres off: such a reading is never saved
            if (p.acc > 100) st.innerHTML = msg(bi(`الدقة ضعيفة (±${p.acc} م) فلم تُحفظ. استعمل الهاتف بدل الحاسوب مع تفعيل GPS.`, `Too inexact (±${p.acc} m), not saved. Use a phone with GPS on, not a computer.`)); else await up(p); }
          catch (er) { st.innerHTML = msg(gpsErr(er)); } b.disabled = false; };
        if (q("[data-del]")) q("[data-del]").onclick = async () => { if (!confirm(tx(`حذف «${h.name}» من قائمة القاعات لكل الأساتذة؟ يبقى اسمها في الجداول المحفوظة وتُحذف إحداثياتها.`, `Delete “${h.name}” from the list for all teachers? Saved timetables keep its name; its position is removed.`))) return; try { await online(); await HL.doc(h.id).delete(); } catch (e) { st.innerHTML = msg(why(e)); } }; });
    }

    const fail = e => { bad = e; draw(); };
    for (const k in SEM) un.push(G.doc(k).onSnapshot(d => { data[k] = d.exists ? d.data() : {}; got[k] = true; if (!editing || !$(".sd-save")) draw(); }, fail));
    // the hall list changes under an open form: refresh the lists only, never what is being typed
    un.push(HL.onSnapshot(q => { halls = q.docs.map(d => ({id: d.id, ...d.data()})).sort((a, b) => String(a.name).localeCompare(String(b.name), "ar", {numeric: true}));
      const box = $(".sd-hl"); if (!got.c1 || !got.c2) return;
      if (box && !box.hidden) { drawHalls(box); el.querySelectorAll("select[data-h]").forEach(s => { const c = s.closest(".sd-e"); const v = s.value; s.innerHTML = opts(c ? draft[+c.dataset.i] : {hid: v}); s.value = v; if (!s.value && c) s.selectedIndex = Math.max(0, [...s.options].findIndex(q => q.defaultSelected)); }); mark(); } else draw(); }, () => {}));
    un.push(PB.onSnapshot(d => { const was = pub; pub = d.exists; if (was !== pub && got.c1 && got.c2 && !editing && !(($(".sd-x") || {}).dataset || {}).k) draw(); }, () => {}));
    draw();
    return {off() { dead = true; un.forEach(f => f()); removeEventListener("beforeunload", leave); }, dirty: () => dirty};
  }};
})();

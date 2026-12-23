/* The lecture timetable of a work group (assets/team.js, tab "جدول المحاضرات"): 15 lectures in each of the two semesters.
   Site project: groups/{gid}/sched/{c1|c2} {rows: [{t title, d YYYY-MM-DD, s HH:MM, e HH:MM, hid hall id, room its name}], by, at}
     (read by the members, written by the group's teacher or the developer);
   halls/{id} {name, place, lat, lng, acc, r, by, byName, at}: one list of halls for all teachers, so a hall's position is
     captured once. r is the distance in metres that will count as "in the hall" when attendance by position is added;
     today the position is only shown and tested, and nothing about a student's position is ever saved. */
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

  // o: {db, FV, gid, uid, name, dev, edit}; returns {off, dirty}
  window.MHKSched = {mount(el, o) {
    const G = o.db.collection("groups").doc(o.gid).collection("sched"), HL = o.db.collection("halls"), un = [];
    let sem = "", data = {}, got = {}, halls = [], editing = false, draft = null, dirty = false, bad = null, dead = false;
    const $ = s => el.querySelector(s), hall = r => halls.find(h => h.id === r.hid), hname = r => (hall(r) || {}).name || r.room || "";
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
        + (any ? `<ol class="sd-l">${rows.map((r, i) => !has(r) && !o.edit ? "" : `<li class="${nx && nx.k === sem && nx.i === i ? "next" : r.d && at(r, "e") < Date.now() ? "past" : ""}"><span class="sd-n">${i + 1}</span><div><span class="t">${esc(r.t) || `<span class="sd-miss">${bi("بلا عنوان", "Untitled")}</span>`}</span><br><small>${place(r) || `<span class="sd-miss">${bi("لم تُحدَّد القاعة", "No hall yet")}</span>`}</small></div><div class="w">${r.d ? esc(dayT(r.d)) : "—"}${r.s ? "<br>" + time(r) : ""}</div></li>`).join("")}</ol>`
          : `<p class="note">${o.edit ? bi(`لا يوجد جدول لهذا الفصل بعد. اضغط «إعداد الجدول» لكتابة عناوين المحاضرات الـ${N} ومواعيدها وقاعاتها.`, `No timetable for this semester yet. Set it up to enter the ${N} lectures, their dates and halls.`) : bi("لم ينشر الأستاذ جدول هذا الفصل بعد.", "The teacher has not published this semester's timetable yet.")}</p>`);
      const f = $("[data-far]"); if (f) f.onclick = () => far(f.dataset.far, $(".sd-far"), f);
      if (o.edit) { $("[data-ed]").onclick = () => { editing = true; draft = null; draw(); };
        $("[data-hl]").onclick = () => { const h = $(".sd-hl"); h.hidden = !h.hidden; if (!h.hidden) drawHalls(h); }; }
    }
    async function far(id, out, btn) {
      const h = halls.find(x => x.id === id); if (!h) return; btn.disabled = true; out.innerHTML = `⏳ ${bi("جارٍ تحديد موقعك…", "Finding your position…")}`;
      try { const p = await locate(12), m = Math.round(dist(p, h)), sum = p.acc + (h.acc || 0);
        out.innerHTML = `<b>${bi(`${m} متراً تقريباً`, `about ${m} m`)}</b> <small>(${bi(`هامش الخطأ ±${sum} متراً`, `±${sum} m`)})</small> ${m <= h.r ? "✅ " + bi("ضمن نطاق القاعة", "within the hall's range") : m - sum <= h.r ? "🟡 " + bi("قد تكون داخل النطاق، والقراءة غير دقيقة كفاية", "possibly within range; the reading is not exact enough") : "🔴 " + bi("خارج نطاق القاعة", "outside the hall's range")}<br><small>${bi("هذا فحص فقط: لا يُحفظ موقعك ولا يُسجَّل حضور.", "This is only a check: your position is not saved and no attendance is recorded.")}</small>`; }
      catch (e) { out.innerHTML = gpsErr(e); } btn.disabled = false;
    }

    // ---------- the teacher's form ----------
    const opts = r => `<option value="">— ${tx("اختر القاعة", "Choose a hall")} —</option>` + (r.hid && !hall(r) ? `<option value="${esc(r.hid)}" selected>${esc(r.room)}</option>` : "") + halls.map(h => `<option value="${esc(h.id)}"${h.id === r.hid ? " selected" : ""}>${esc(h.name)}${h.place ? " · " + esc(h.place) : ""}${located(h) ? " 📍" : ""}</option>`).join("");
    function drawEdit() {
      if (!draft) draft = fill((data[sem] || {}).rows); const b = $(".sd-b");
      b.innerHTML = `<div class="tg-step"><h3>🏛️ ${bi("القاعات ومواقعها", "Halls and positions")}</h3><div class="sd-hl"></div></div>
        <details class="tg-step"><summary><b>⚡ ${bi("تعبئة سريعة: محاضرة كل أسبوع في اليوم نفسه", "Quick fill: one lecture a week on the same day")}</b></summary><div class="sd-f" style="margin-top:10px"><label>${bi("تاريخ المحاضرة الأولى", "First lecture's date")}<input type="date" data-q="d"></label><label>${bi("من الساعة", "From")}<input type="time" data-q="s"></label><label>${bi("إلى الساعة", "To")}<input type="time" data-q="e"></label><label>${bi("القاعة", "Hall")}<select data-q="hid" data-h>${opts({})}</select></label><button class="tbtn" type="button" data-qgo>${bi("تعبئة", "Fill")}</button></div><p class="note" style="margin:8px 0 0">${bi(`تُطبَّق الحقول التي تملؤها فقط على المحاضرات الـ${N}، ولا تتغير العناوين. تستطيع تعديل أي محاضرة بعدها.`, `Only the fields you fill in are applied to all ${N} lectures; titles do not change. You can edit any lecture afterwards.`)}</p></details>
        ${draft.map((r, i) => `<div class="sd-e" data-i="${i}"><span class="sd-n">${i + 1}</span><label class="a">${bi("عنوان المحاضرة", "Lecture title")}<input data-k="t" maxlength="160" value="${esc(r.t)}"></label><label class="b d">${bi("التاريخ", "Date")}<input type="date" data-k="d" value="${esc(r.d)}"></label><label class="b">${bi("من", "From")}<input type="time" data-k="s" value="${esc(r.s)}"></label><label class="b">${bi("إلى", "To")}<input type="time" data-k="e" value="${esc(r.e)}"></label><label class="b h">${bi("القاعة", "Hall")}<select data-k="hid" data-h>${opts(r)}</select></label></div>`).join("")}
        <div class="sd-save"><button class="tbtn" type="button" data-ok>💾 ${bi("حفظ الجدول ونشره للمجموعة", "Save and publish to the group")}</button><button class="tbtn ghost" type="button" data-no>${bi("إغلاق", "Close")}</button><span class="sd-st" role="status"></span></div>`;
      drawHalls($(".sd-hl")); setDirty(dirty);
      const put = (i, k, v) => { draft[i][k] = v; if (k === "hid") draft[i].room = (halls.find(h => h.id === v) || {}).name || ""; };
      b.querySelectorAll(".sd-e [data-k]").forEach(x => x.oninput = () => { put(+x.closest(".sd-e").dataset.i, x.dataset.k, x.value); setDirty(true); });
      $("[data-qgo]").onclick = () => { const v = {}; b.querySelectorAll("[data-q]").forEach(x => { if (x.value) v[x.dataset.q] = x.value; }); if (!Object.keys(v).length) return;
        draft.forEach((r, i) => Object.keys(v).forEach(k => put(i, k, k === "d" ? addDays(v.d, 7 * i) : v[k]))); dirty = true; draw(); };
      $("[data-no]").onclick = () => { if (dirty && !confirm(tx("لديك تعديلات غير محفوظة. هل تريد تركها؟", "You have unsaved changes. Leave them?"))) return; setDirty(false); editing = false; draft = null; draw(); };
      $("[data-ok]").onclick = async e => { const btn = e.currentTarget, rows = draft.map(r => ({...r, t: r.t.trim().slice(0, 160)})), say = h => { $(".sd-m").innerHTML = h; $(".sd-m").scrollIntoView({block: "center"}); };
        const w = rows.findIndex(r => r.s && r.e && r.e <= r.s); if (w >= 0) return say(msg(bi(`وقت انتهاء المحاضرة ${w + 1} يجب أن يكون بعد وقت بدايتها.`, `Lecture ${w + 1} must end after it starts.`)));
        btn.disabled = true;
        try { await online(); await G.doc(sem).set({rows, by: o.uid, at: o.FV.serverTimestamp()}); } catch (er) { btn.disabled = false; return say(msg(why(er))); }
        data[sem] = {rows}; setDirty(false); editing = false; draft = null; draw();
        const L = f => rows.map((r, i) => f(r) ? i + 1 : 0).filter(Boolean).join("، "), a = L(r => !r.t), h = L(r => !r.room), d = L(r => !r.d);
        say(msg(`✅ ${bi("حُفظ الجدول ويظهر الآن لأعضاء المجموعة.", "Saved. The group's members can see it now.")}`, true) + (a || h || d ? `<p class="note">⚠️ ${[a && bi(`محاضرات بلا عنوان: ${a}`, `No title: ${a}`), h && bi(`بلا قاعة: ${h}`, `No hall: ${h}`), d && bi(`بلا تاريخ: ${d}`, `No date: ${d}`)].filter(Boolean).join("<br>")}</p>` : "")); };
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
      if (box && !box.hidden) { drawHalls(box); el.querySelectorAll("select[data-h]").forEach(s => { const c = s.closest(".sd-e"); const v = s.value; s.innerHTML = opts(c ? draft[+c.dataset.i] : {hid: v}); s.value = v; }); } else draw(); }, () => {}));
    draw();
    return {off() { dead = true; un.forEach(f => f()); removeEventListener("beforeunload", leave); }, dirty: () => dirty};
  }};
})();

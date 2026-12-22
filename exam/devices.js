/* Lab equipment. devices/{id} {name, unit, lab, how, safe, video, link, st: ok|fix|out, ownerEmail}: its QR (#d=<id>) opens the
   guide; faults/{device}_{uid}: one report per person and device {kind, text, st: new|fix|done, reply}, read by the
   teacher who registered the device, by the developer and by the person who sent it. */
(() => {
const X = window.EXAM, $ = id => document.getElementById(id), bi = X.bi, esc = X.esc, root = $("dv-root");
const ar = () => document.documentElement.dataset.lang !== "en", tx = (a, e) => ar() ? a : e, low = s => String(s || "").trim().toLowerCase();
const card = h => `<div class="card">${h}</div>`, H = () => new URLSearchParams(location.hash.slice(1)), ms = t => t && t.toMillis ? t.toMillis() : 0;
const when = t => ms(t) ? new Date(ms(t)).toLocaleDateString(ar() ? "ar-IQ" : "en-GB", {day: "numeric", month: "short", hour: "2-digit", minute: "2-digit"}) : "";
addEventListener("hashchange", () => location.reload());
if (typeof EXA === "undefined") { root.innerHTML = `<p class="msg err">${bi("تعذّر الاتصال بالخادم. تأكد من الإنترنت ثم أعد فتح الصفحة.", "Could not reach the server. Check the internet, then open the page again.")}</p>`; return; }
const db = EXA.firestore(), FV = firebase.firestore.FieldValue;
const why = e => e && e.code === "permission-denied" ? bi("رفضت قاعدة البيانات العملية. إن كنت أستاذاً فقواعد سجل الأجهزة لم تُنشر بعد.", "The database refused this. If you are a teacher, the equipment rules are not published yet.") : e && e.code === "unavailable" ? bi("لا يوجد اتصال بالإنترنت.", "No internet connection.") : esc((e && (e.code || e.message)) || e);
const DS = {ok: ["صالح للعمل", "Working", "🟢"], fix: ["قيد الصيانة", "Under maintenance", "🟠"], out: ["خارج الخدمة", "Out of service", "🔴"]};
const FS = {new: ["بلاغ جديد", "New", "🆕"], fix: ["قيد المعالجة", "In progress", "🛠️"], done: ["عولج العطل", "Resolved", "✅"]};
const KINDS = {dead: ["الجهاز لا يعمل", "Does not power on"], read: ["قراءة غير صحيحة أو غير ثابتة", "Wrong or unstable reading"], wire: ["سلك أو طرف توصيل تالف", "Damaged lead or terminal"], disp: ["خلل في الشاشة أو الأزرار", "Display or button fault"], hot: ["حرارة أو رائحة احتراق أو شرارة", "Heat, burning smell or sparks"], other: ["عطل آخر", "Another fault"]};
const LK = (k, o) => bi(o[k][0], o[k][1]), okUrl = u => { try { return new URL(u).protocol === "https:"; } catch (e) { return false; } };
// ready guides for common equipment; the teacher edits them before saving
const T0 = [
  ["", "بلا نموذج", "No template", "", "", ""],
  ["dmm", "ملتيميتر رقمي", "Digital multimeter", "1. اختر الكمية المطلوبة: جهد أو تيار أو مقاومة.\n2. صل السلك الأسود بالطرف COM، والأحمر بطرف الكمية المطلوبة.\n3. ابدأ بأعلى مدى ثم انزل حتى تحصل على أدق قراءة.\n4. الجهد يُقاس على التوازي، والتيار على التوالي.\n5. المقاومة تُقاس والدائرة مفصولة عن المصدر.", "لا تقس الجهد والسلك الأحمر موصول بطرف التيار، فذلك قصر في الدائرة. لا تدر مفتاح المدى أثناء القياس.", "/vlab/"],
  ["psu", "مجهز قدرة مستمرة DC", "DC power supply", "1. شغّل المجهز وهو غير موصول بالدائرة.\n2. اضبط الجهد المطلوب من مفتاح VOLTAGE.\n3. اضبط حد التيار من مفتاح CURRENT حسب ما تتحمله الدائرة.\n4. أطفئ الخرج، ثم صل الموجب والسالب.\n5. شغّل الخرج وراقب المؤشر: C.C تعني أن التيار وصل إلى الحد المضبوط.", "لا توصل طرفي الخرج ببعضهما. أطفئ الخرج قبل أي تغيير في التوصيل.", "/vlab/"],
  ["scope", "راسم الإشارة (أوسيلوسكوب)", "Oscilloscope", "1. صل المجس بالقناة CH1، وطرفه الأرضي بأرضي الدائرة.\n2. طابق نسبة المجس (×1 أو ×10) مع إعداد القناة.\n3. اضبط VOLTS/DIV حتى تظهر الإشارة كاملة بارتفاع واضح.\n4. اضبط TIME/DIV حتى تظهر دورتان أو ثلاث.\n5. اضبط مستوى القدح TRIGGER حتى تثبت الصورة.", "الطرف الأرضي للمجس موصول بأرضي الشبكة عادة، فلا توصله بنقطة ذات جهد. لا تقس جهد الشبكة مباشرة.", "/vlab/scope/"],
  ["fgen", "مولّد الإشارات", "Function generator", "1. اختر شكل الموجة: جيبية أو مربعة أو مثلثة.\n2. اضبط التردد ثم السعة.\n3. تحقق من الإشارة على راسم الإشارة قبل وصلها بالدائرة.\n4. صل الخرج OUT بالدائرة، والأرضي بالأرضي.", "لا توصل خرج المولّد بخرج مصدر آخر، ولا تعمل قصراً على طرفيه.", "/vlab/scope/"],
  ["del", "لوحة تدريب رقمية DEL 003", "DEL 003 digital trainer", "1. أبقِ اللوحة مطفأة أثناء التوصيل.\n2. حدّد الدائرة المتكاملة وأطرافها من الرسم المطبوع.\n3. صل طرف VCC لكل شريحة بـ +5 V وطرف GND بالأرضي، وإلا فلن تعمل.\n4. صل المداخل بالمفاتيح المنطقية، والمخارج بمؤشرات LED.\n5. شغّل اللوحة وسجّل جدول الحقيقة.", "أطفئ اللوحة قبل نقل أي سلك. لا توصل مخرجين منطقيين ببعضهما.", "/vlab/del003/"],
  ["megger", "جهاز فحص العزل (ميجر)", "Insulation tester", "1. افصل الجهاز المراد فحصه عن المصدر وتأكد من انعدام الجهد.\n2. افصل الأجزاء الإلكترونية الحساسة.\n3. صل الطرف LINE بالموصل، والطرف EARTH بالهيكل.\n4. اختر جهد الفحص المناسب، ثم اضغط TEST وانتظر ثبات القراءة.\n5. فرّغ الشحنة بعد الفحص.", "الجهاز يولّد جهداً عالياً. لا تلمس الأطراف أثناء الفحص ولا قبل التفريغ. يُستعمل بإشراف الأستاذ.", "/vlab/earth/"],
  ["mach", "منصة تدريب مكائن كهربائية", "Electrical machines trainer", "1. اقرأ لوحة بيانات الماكنة: الجهد والتيار والسرعة.\n2. نفّذ التوصيل والمنصة مطفأة، ثم اعرضه على الأستاذ.\n3. ابدأ بأقل جهد وبلا حمل.\n4. زد الجهد أو الحمل تدريجياً وسجّل القراءات.\n5. أعد كل شيء إلى الصفر قبل الإطفاء.", "ابتعد عن الأجزاء الدوّارة، واربط الشعر والملابس الفضفاضة. لا تشغّل المنصة قبل موافقة الأستاذ.", "/vlab/machines/"]
];

EXA.auth().onAuthStateChanged(async u => {
  const id = H().get("d") || "", su = await X.siteUser, me = u && (!su || low(su.email) === low(u.email)) ? u : null, em = me ? low(me.email) : "";
  $("dv-auth").innerHTML = ""; root.innerHTML = "";
  const ver = me && (me.emailVerified || (me.providerData || []).some(p => p.providerId === "google.com"));
  if (/^[\w-]{4,40}$/.test(id)) return device(id, me, em, ver);
  if (!me) return X.authBox($("dv-auth"), bi("سجّل الدخول بحسابك في التطبيق لعرض سجل الأجهزة أو متابعة بلاغاتك.", "Sign in with your app account to see the equipment or follow your reports."));
  if (!ver) { root.innerHTML = card(`<p class="msg err" style="margin:0">${X.gateMsg({why: "verify"})}</p>`); return; }
  const own = X.isAdmin(me), staff = own || await db.collection("teachers").doc(em).get().then(d => d.exists).catch(() => false);
  staff ? manage(me, em, own) : visitor(me);
});

// ---------- one device, from its QR (open to everyone; a report needs an account) ----------
async function device(id, u, em, ver) {
  root.innerHTML = card(`<p style="margin:0">${bi("جارٍ التحميل…", "Loading…")}</p>`); let d;
  try { d = await db.collection("devices").doc(id).get(); } catch (e) { root.innerHTML = card(`<p class="msg err" style="margin:0">${why(e)}</p>`); return; }
  if (!d.exists) { root.innerHTML = card(`<p class="msg err" style="margin:0">${bi("هذا الجهاز غير مسجّل أو حُذف من السجل.", "This device is not registered, or it was removed.")}</p>`); return; }
  const v = d.data(), st = DS[v.st] || DS.ok;
  root.innerHTML = card(`<h2 style="margin-top:0">${esc(v.name)}${v.unit ? " · " + bi("رقم", "No.") + " " + esc(v.unit) : ""}</h2><p>${esc(v.lab || "")}</p>${v.st && v.st !== "ok" ? `<p class="msg err"><b>${st[2]} ${bi(st[0], st[1])}</b> · ${bi("لا تستعمل هذا الجهاز، واطلب بديلاً من الأستاذ.", "Do not use this device; ask the teacher for another.")}</p>` : `<p>${st[2]} ${bi(st[0], st[1])}</p>`}
      ${v.safe ? `<div class="dv-safe"><b>⚠️ ${bi("تعليمات السلامة", "Safety")}</b><div class="dv-how" style="margin:4px 0 0">${esc(v.safe)}</div></div>` : ""}${v.how ? `<b>📖 ${bi("طريقة الاستعمال", "How to use it")}</b><div class="dv-how">${esc(v.how)}</div>` : ""}
      <div class="row">${okUrl(v.video) ? `<a class="btn blue" href="${esc(v.video)}" target="_blank" rel="noopener">▶️ ${bi("فيديو الشرح", "Video")}</a>` : ""}${/^\/[\w/.-]*$/.test(v.link || "") ? `<a class="btn ghost" href="${esc(v.link)}">🧪 ${bi("التدريب على المحاكي", "Practise in the simulator")}</a>` : ""}</div>`)
    + card(`<h2 style="margin-top:0">🚨 ${bi("الإبلاغ عن عطل", "Report a fault")}</h2><div id="dv-rep"></div>`);
  const box = $("dv-rep");
  if (!u) return X.authBox(box, bi("سجّل الدخول لإرسال البلاغ، حتى يعرف الأستاذ من يراجعه.", "Sign in to send a report, so the teacher knows whom to ask."));
  if (!ver) { box.innerHTML = `<p class="msg err" style="margin:0">${X.gateMsg({why: "verify"})}</p>`; return; }
  const ref = db.collection("faults").doc(id + "_" + u.uid); let f = await ref.get().then(x => x.exists ? x.data() : null).catch(() => null);
  const form = () => { box.innerHTML = `${f ? `<div class="msg ${f.st === "done" ? "ok" : ""}" style="margin-bottom:12px">${FS[f.st][2]} <b>${LK(f.st, FS)}</b> · ${LK(f.kind in KINDS ? f.kind : "other", KINDS)} · ${when(f.at)}${f.reply ? `<br>💬 ${esc(f.reply)}` : ""}</div>` : ""}
      ${f && f.st !== "done" ? `<p style="margin:0">${bi("وصل بلاغك إلى المسؤول عن الجهاز. تستطيع إرسال بلاغ جديد عنه بعد معالجة هذا البلاغ.", "Your report has reached the person in charge. You can report this device again once it is resolved.")}</p>` : `<label>${bi("نوع العطل", "Type of fault")}<select id="rp-k"><option value="">${tx("— اختر —", "— Choose —")}</option>${Object.keys(KINDS).map(k => `<option value="${k}">${esc(tx(...KINDS[k]))}</option>`).join("")}</select></label>
      <p class="msg err" id="rp-hot" hidden><b>${bi("أطفئ الجهاز فوراً وابتعد عنه، وأخبر الأستاذ الآن قبل إرسال البلاغ.", "Switch it off now, step away and tell the teacher before sending the report.")}</b></p>
      <label style="margin-top:12px">${bi("وصف العطل (اختياري)", "Description (optional)")}<textarea id="rp-t" maxlength="500"></textarea></label><button class="btn red" id="rp-go" type="button" style="margin-top:12px">🚨 ${bi("إرسال البلاغ", "Send the report")}</button><p class="msg err" id="rp-e" hidden></p>`}`;
    if (!$("rp-go")) return; $("rp-k").onchange = () => { $("rp-e").hidden = true; $("rp-hot").hidden = $("rp-k").value !== "hot"; };
    $("rp-go").onclick = async () => { const er = h => { $("rp-e").hidden = false; $("rp-e").innerHTML = h; }, k = $("rp-k").value, t = $("rp-t").value.trim(); if (!k) return er(bi("اختر نوع العطل.", "Choose the type of fault.")); if (k === "other" && !t) return er(bi("اكتب وصفاً للعطل.", "Describe the fault."));
      $("rp-go").disabled = true; const nm = await db.collection("profiles").doc(u.uid).get().then(p => (p.exists && p.data().name) || "").catch(() => "");
      try { await ref.set({dev: id, devName: `${v.name}${v.unit ? " · رقم " + v.unit : ""}`.slice(0, 120), lab: v.lab || "", ownerEmail: v.ownerEmail, uid: u.uid, email: em, name: String(nm || u.displayName || em).slice(0, 80), kind: k, text: t, st: "new", at: FV.serverTimestamp()}); f = (await ref.get()).data(); form(); }
      catch (e) { $("rp-go").disabled = false; er(why(e)); } }; };
  form();
}

// ---------- a student or any registered user ----------
function visitor(u) {
  root.innerHTML = card(`<h2 style="margin-top:0">📷 ${bi("مسح باركود جهاز", "Scan a device")}</h2><p class="lead">${bi("امسح الباركود الملصق على الجهاز لعرض طريقة استعماله أو الإبلاغ عن عطل فيه.", "Scan the code on the device to see how to use it or to report a fault.")}</p><button class="btn big blue" id="dv-scan" type="button">📷 ${bi("مسح الباركود", "Scan the code")}</button><div id="dv-cam" hidden><div class="scanbox"><video muted></video></div><button class="btn ghost" type="button">⏹️ ${bi("إيقاف الكاميرا", "Stop the camera")}</button></div><p class="msg err" id="dv-e" hidden></p>`)
    + card(`<h2 style="margin-top:0">🚨 ${bi("بلاغاتي", "My reports")}</h2><div id="dv-my">${bi("جارٍ التحميل…", "Loading…")}</div>`);
  let stop = () => {}; const box = $("dv-cam"), er = h => { $("dv-e").hidden = false; $("dv-e").innerHTML = h; };
  $("dv-scan").onclick = async () => { box.hidden = false; $("dv-e").hidden = true; try { stop = await X.scanner(box.querySelector("video"), t => { let v; try { v = new URL(t); } catch (e) {} if (v && v.origin === location.origin && v.pathname === location.pathname && v.hash.includes("d=")) { stop(); location.hash = v.hash; } else er(bi("هذا ليس باركود جهاز مسجّل.", "That is not a registered device's code.")); }); }
    catch (e) { box.hidden = true; er(bi("تعذّر فتح الكاميرا. اسمح للموقع باستعمالها.", "Could not open the camera. Allow the site to use it.")); } };
  box.querySelector("button").onclick = () => { stop(); box.hidden = true; };
  db.collection("faults").where("uid", "==", u.uid).onSnapshot(q => { const L = q.docs.map(d => d.data()).sort((a, b) => ms(b.at) - ms(a.at));
    $("dv-my").innerHTML = L.length ? L.map(f => `<div style="padding:10px 0;border-bottom:1px solid rgba(127,127,127,.25)"><b>${esc(f.devName)}</b> · ${LK(f.kind, KINDS)}<br>${FS[f.st][2]} ${LK(f.st, FS)} · <small>${when(f.at)}</small>${f.reply ? `<br>💬 ${esc(f.reply)}` : ""}</div>`).join("") : `<p style="margin:0;opacity:.8">${bi("لم ترسل أي بلاغ.", "You have not sent any reports.")}</p>`; }, e => $("dv-my").innerHTML = `<p class="msg err">${why(e)}</p>`);
}

// ---------- teacher and developer ----------
function manage(u, em, own) {
  let D = [], F = [], pick = new Set(), edit = null;
  root.innerHTML = card(`<h2 style="margin-top:0">🚨 ${bi("بلاغات الأعطال", "Fault reports")} <span id="fl-n"></span></h2><div id="fl"></div>`) + card(`<div class="row" style="justify-content:space-between"><h2 style="margin:0;border:0">🔧 ${bi("الأجهزة المسجّلة", "Registered devices")}</h2><button class="btn" id="dv-new" type="button">➕ ${bi("تسجيل جهاز", "Register a device")}</button></div><p class="msg err" id="dv-err" hidden></p><div id="dv-form" hidden></div><div id="dv-list" style="margin-top:14px"></div>`);
  const fail = e => { $("dv-err").hidden = false; $("dv-err").innerHTML = why(e); }, Q = c => own ? db.collection(c) : db.collection(c).where("ownerEmail", "==", em);
  Q("devices").onSnapshot(q => { D = q.docs.map(d => ({id: d.id, ...d.data()})).sort((a, b) => (a.lab || "").localeCompare(b.lab || "", "ar") || a.name.localeCompare(b.name, "ar") || a.unit - b.unit); list(); }, fail);
  Q("faults").onSnapshot(q => { F = q.docs.map(d => ({id: d.id, ...d.data()})).sort((a, b) => ms(b.at) - ms(a.at)); reports(); list(); }, fail);

  function reports() {
    const O = F.filter(f => f.st !== "done"), C = F.filter(f => f.st === "done"), n = F.filter(f => f.st === "new").length; $("fl-n").innerHTML = n ? `<span class="tag bad">${n}</span>` : "";
    // a reply being typed is kept when the list refreshes
    const typed = {}; $("fl").querySelectorAll("[data-r]").forEach(i => typed[i.dataset.r] = i.value);
    const row = f => { const dv = D.find(d => d.id === f.dev); return `<div style="padding:12px 0;border-bottom:1px solid rgba(127,127,127,.25)"><b>${f.kind === "hot" ? "🔥 " : ""}${esc(f.devName)}</b> · ${esc(f.lab || "")}<br>${LK(f.kind in KINDS ? f.kind : "other", KINDS)}${f.text ? `: ${esc(f.text)}` : ""}<br><small>${FS[f.st][2]} ${LK(f.st, FS)} · ${esc(f.name)} · ${when(f.at)}</small>${f.st === "done" ? (f.reply ? `<br>💬 ${esc(f.reply)}` : "") : `
      <div class="row" style="margin-top:8px"><label>${bi("رد إلى المُبلّغ (اختياري)", "Reply (optional)")}<input type="text" data-r="${esc(f.id)}" maxlength="300" value="${esc(typed[f.id] ?? f.reply ?? "")}"></label>${f.st === "new" ? `<button class="btn blue" type="button" data-f="${esc(f.id)}|fix">🛠️ ${bi("بدء المعالجة", "Start")}</button>` : ""}<button class="btn green" type="button" data-f="${esc(f.id)}|done">✅ ${bi("عولج العطل", "Resolved")}</button></div>${dv ? `<small>${bi("حالة الجهاز الآن:", "Device status:")} ${DS[dv.st || "ok"][2]} ${LK(dv.st || "ok", DS)}</small>` : ""}`}</div>`; };
    $("fl").innerHTML = (O.length ? O.map(row).join("") : `<p style="margin:0;opacity:.8">${bi("لا توجد بلاغات مفتوحة.", "No open reports.")}</p>`) + (C.length ? `<details style="margin-top:10px"><summary>${bi(`البلاغات المعالَجة (${C.length})`, `Resolved (${C.length})`)}</summary>${C.slice(0, 50).map(row).join("")}</details>` : "");
    $("fl").querySelectorAll("[data-f]").forEach(b => b.onclick = async () => { const [id, st] = b.dataset.f.split("|"), f = F.find(x => x.id === id), rp = $("fl").querySelector(`[data-r="${CSS.escape(id)}"]`); b.disabled = true;
      try { await db.collection("faults").doc(id).update({st, reply: rp ? rp.value.trim() : f.reply || "", upd: FV.serverTimestamp()});
        // the device follows the report: under maintenance while handled, working again when its last open report is resolved
        const dv = D.find(d => d.id === f.dev), left = F.some(x => x.dev === f.dev && x.id !== id && x.st === "fix"); if (dv && dv.st !== "out" && !(st === "done" && left)) await db.collection("devices").doc(dv.id).update({st: st === "fix" ? "fix" : "ok"}); } catch (e) { b.disabled = false; fail(e); } });
  }
  function list() {
    const el = $("dv-list"); pick = new Set([...pick].filter(i => D.some(d => d.id === i)));
    el.innerHTML = D.length ? `<div class="row" style="margin-bottom:12px"><button class="btn ghost" id="dl-all" type="button">☑️ ${bi("تحديد الكل", "Select all")}</button><button class="btn blue" id="dl-pr" type="button"${pick.size ? "" : " disabled"}>🖨️ ${bi("طباعة ملصقات المحدد", "Print the selected labels")} (${pick.size})</button></div><div class="dv-g">${D.map(d => { const n = F.filter(f => f.dev === d.id && f.st !== "done").length; return `<div class="dv"><label style="flex-direction:row;align-items:center;gap:8px"><input type="checkbox" data-p="${esc(d.id)}"${pick.has(d.id) ? " checked" : ""} style="width:20px;height:20px"> <b>${esc(d.name)}${d.unit ? " · " + bi("رقم", "No.") + " " + esc(d.unit) : ""}</b></label><small>${esc(d.lab || "")}</small>${n ? `<br><small>🚨 ${bi(`بلاغات مفتوحة: ${n}`, `Open reports: ${n}`)}</small>` : ""}
      <label style="margin-top:8px">${bi("حالة الجهاز", "Status")}<select data-s="${esc(d.id)}">${Object.keys(DS).map(k => `<option value="${k}"${k === (d.st || "ok") ? " selected" : ""}>${DS[k][2]} ${esc(tx(DS[k][0], DS[k][1]))}</option>`).join("")}</select></label><div class="row"><a class="btn ghost" href="#d=${esc(d.id)}">${bi("عرض", "Open")}</a><button class="btn ghost" type="button" data-e="${esc(d.id)}">✏️ ${bi("تعديل", "Edit")}</button><button class="btn ghost" type="button" data-x="${esc(d.id)}" aria-label="${tx("حذف", "Delete")}">🗑️</button></div></div>`; }).join("")}</div>` : `<p style="margin:0;opacity:.8">${bi("لا توجد أجهزة مسجّلة بعد. اضغط «تسجيل جهاز»، ثم اطبع ملصقه وألصقه عليه.", "No devices yet. Register one, then print its label and stick it on.")}</p>`;
    if (!D.length) return;
    el.querySelectorAll("[data-p]").forEach(c => c.onchange = () => { c.checked ? pick.add(c.dataset.p) : pick.delete(c.dataset.p); list(); });
    $("dl-all").onclick = () => { pick = pick.size === D.length ? new Set() : new Set(D.map(d => d.id)); list(); };
    $("dl-pr").onclick = () => { $("labels").innerHTML = D.filter(d => pick.has(d.id)).map(d => `<div class="lb"><b>${esc(d.name)}${d.unit ? " · " + bi("رقم", "No.") + " " + esc(d.unit) : ""}</b>${X.qr(`${X.BASE}/exam/devices.html#d=${d.id}`, 4)}${esc(d.lab || "")}<br>${bi("امسح لطريقة الاستعمال أو للإبلاغ عن عطل", "Scan for the guide or to report a fault")}</div>`).join(""); print(); };
    el.querySelectorAll("[data-s]").forEach(s => s.onchange = () => db.collection("devices").doc(s.dataset.s).update({st: s.value}).catch(fail));
    el.querySelectorAll("[data-e]").forEach(b => b.onclick = () => form(D.find(d => d.id === b.dataset.e)));
    el.querySelectorAll("[data-x]").forEach(b => b.onclick = () => { if (confirm(tx("حذف هذا الجهاز من السجل نهائياً؟ سيتوقف الباركود الملصق عليه عن العمل.", "Remove this device for good? The label on it will stop working."))) db.collection("devices").doc(b.dataset.x).delete().catch(fail); });
  }
  function form(d) {
    edit = d || null; const f = $("dv-form"), v = d || {}; f.hidden = false;
    f.innerHTML = `<h3>${d ? bi("تعديل بيانات الجهاز", "Edit the device") : bi("تسجيل جهاز جديد", "Register a device")}</h3><div class="row">${d ? "" : `<label>${bi("نموذج شرح جاهز", "Ready guide")}<select id="df-t">${T0.map(t => `<option value="${t[0]}">${esc(tx(t[1], t[2]))}</option>`).join("")}</select></label>`}<label>${bi("اسم الجهاز وطرازه", "Name and model")}<input type="text" id="df-n" maxlength="90" value="${esc(v.name || "")}"></label><label>${bi("المختبر", "Lab")}<input type="text" id="df-l" maxlength="90" value="${esc(v.lab || (D[D.length - 1] || {}).lab || "")}"></label>
      <label>${d ? bi("رقم الوحدة", "Unit number") : bi("عدد الوحدات المتماثلة", "How many identical units")}<input type="number" id="df-c" min="1" max="${d ? 999 : 30}" value="${d ? esc(v.unit || 1) : 1}"></label></div>
      <label style="margin-top:12px">${bi("طريقة الاستعمال", "How to use it")}<textarea id="df-h" maxlength="2500">${esc(v.how || "")}</textarea></label><label style="margin-top:12px">${bi("تعليمات السلامة", "Safety")}<textarea id="df-s" maxlength="1000" style="min-height:80px">${esc(v.safe || "")}</textarea></label>
      <div class="row" style="margin-top:12px"><label>${bi("رابط فيديو الشرح (اختياري)", "Video link (optional)")}<input type="url" id="df-v" maxlength="300" dir="ltr" placeholder="https://" value="${esc(v.video || "")}"></label><label>${bi("صفحة المحاكي في البوابة (اختياري)", "Simulator page (optional)")}<input type="text" id="df-k" maxlength="120" dir="ltr" placeholder="/vlab/" value="${esc(v.link || "")}"></label></div>
      <div class="row" style="margin-top:14px"><button class="btn green" id="df-go" type="button">${d ? bi("حفظ التعديل", "Save") : bi("تسجيل", "Register")}</button><button class="btn ghost" id="df-no" type="button">${bi("إلغاء", "Cancel")}</button></div><p class="msg err" id="df-e" hidden></p>`;
    f.scrollIntoView({behavior: "smooth", block: "start"}); $("df-no").onclick = () => f.hidden = true; let last = T0[0];
    // a template fills only what is empty or still the previous template's own text
    if ($("df-t")) $("df-t").onchange = () => { const t = T0.find(x => x[0] === $("df-t").value); [["df-n", tx(1, 2)], ["df-h", 3], ["df-s", 4], ["df-k", 5]].forEach(([i, k]) => { if (!$(i).value.trim() || $(i).value === last[k]) $(i).value = t[0] || k > 2 ? t[k] : ""; }); last = t; };
    $("df-go").onclick = async () => { const er = h => { $("df-e").hidden = false; $("df-e").innerHTML = h; }, val = i => $(i).value.trim(), c = Math.round(+val("df-c"));
      if (!val("df-n") || !val("df-l")) return er(bi("اكتب اسم الجهاز والمختبر.", "Type the device name and the lab.")); if (!(c >= 1 && c <= (d ? 999 : 30))) return er(bi(d ? "رقم الوحدة غير صحيح." : "عدد الوحدات من 1 إلى 30.", d ? "Wrong unit number." : "Units: 1 to 30."));
      if (val("df-v") && !okUrl(val("df-v"))) return er(bi("رابط الفيديو يجب أن يبدأ بـ https://", "The video link must start with https://")); if (val("df-k") && !/^\/[\w/.-]*$/.test(val("df-k"))) return er(bi("صفحة المحاكي تبدأ بـ / مثل /vlab/", "The simulator page starts with / like /vlab/"));
      const o = {name: val("df-n"), lab: val("df-l"), how: val("df-h"), safe: val("df-s"), video: val("df-v"), link: val("df-k")}; $("df-go").disabled = true;
      try { if (d) await db.collection("devices").doc(d.id).update({...o, unit: c}); else { const n0 = Math.max(0, ...D.filter(x => x.name === o.name && x.lab === o.lab).map(x => +x.unit || 0)); pick = new Set(); for (let i = 1; i <= c; i++) { const r = db.collection("devices").doc(); await r.set({...o, unit: n0 + i, st: "ok", ownerEmail: em, at: FV.serverTimestamp()}); pick.add(r.id); } } f.hidden = true; list(); }
      catch (e) { $("df-go").disabled = false; er(why(e)); } }; }
  $("dv-new").onclick = () => form(); $("lng").addEventListener("click", () => setTimeout(() => { reports(); list(); }));
}
})();

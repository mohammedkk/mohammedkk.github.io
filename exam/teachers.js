// «الهيئة التدريسية»: every verified teacher, for every signed-in user: open the page, message, see books and publications.
//   teacherDir/{email} : who is a verified teacher (written by the developer) – the list itself
//   profiles/{uid}     : photo, @username, corrected name – asked for by email, eight at a time (the rules' limit)
//   teacherPages/{uid} : research accounts and figures (exam/scholar.js)
(() => {
  const X = window.EXAM, $ = id => document.getElementById(id), root = $("tc-root"); if (!root || typeof EXA === "undefined") return;
  const bi = X.bi, esc = X.esc, db = EXA.firestore(), low = s => (s || "").trim().toLowerCase(), en = () => document.documentElement.dataset.lang === "en";
  const card = h => `<div class="card">${h}</div>`, STEP = 16;
  const norm = s => low(s).replace(/[\u064B-\u0652\u0640]/g, "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي");
  let ALL = [], MINE = {}, tab = "all", shown = STEP, seq = 0, ME = null;
  const okPhoto = p => /^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+$/.test(p || "") ? p : "";
  const profs = {};   // email -> profile, or null once looked for
  async function loadProfiles(list) {
    const need = list.map(t => t.em).filter(e => !(e in profs)), jobs = [];
    for (let i = 0; i < need.length; i += 8) { const part = need.slice(i, i + 8);
      jobs.push(db.collection("profiles").where("email", "in", part).limit(8).get().then(q => { part.forEach(e => { if (!(e in profs)) profs[e] = null; });
        q.forEach(d => { const x = d.data(), e = low(x.email); if (!profs[e] || x.role === "tch") profs[e] = Object.assign({}, x, {uid: d.id}); }); })); }
    await Promise.all(jobs);
  }
  const uniq = k => [...new Set(ALL.map(t => t[k]).filter(Boolean))].sort((a, b) => a.localeCompare(b, "ar"));
  function filtered() { const q = norm($("tc-q").value), u = $("tc-u").value, s = $("tc-s").value;
    return ALL.filter(t => (tab === "all" || MINE[t.em]) && (!u || t.inst === u) && (!s || t.spec === s)
      && (!q || norm([t.name, t.inst, t.college, t.dept, t.spec, t.examSubj, (t.pg && t.pg.kw || []).join(" "), (MINE[t.em] || []).join(" ")].join(" ")).includes(q))); }
  function row(t) { const p = profs[t.em], n = (p && p.name) || t.name || "", ph = okPhoto(p && p.photo), st = t.pg && t.pg.st, url = p ? "/account.html?id=" + encodeURIComponent(p.uid) : "", me = ME && low(ME.email) === t.em;
    const plats = t.pg && window.MHKScholar ? Object.keys(MHKScholar.PLAT).filter(k => (t.pg.links || {})[k]) : [];
    return `<article class="card tc"><div class="tc-h">${ph ? `<img src="${ph}" alt="" width="64" height="64">` : `<span class="tc-av">${esc(n.slice(0, 1) || "?")}</span>`}<div style="min-width:0;flex:1"><h2>${url ? `<a href="${url}">${esc(n)}</a>` : esc(n)}</h2>
      <div class="tc-m">${esc([(p && p.title) || t.title, (p && p.spec) || t.spec].filter(Boolean).join(" · "))}</div><div class="tc-m">${esc([(p && p.univ) || t.inst, (p && p.college) || t.college, (p && p.dept) || t.dept].filter(Boolean).join(" · "))}</div></div></div>
      ${MINE[t.em] ? `<div class="tc-my">📘 ${bi("يدرّسك:", "Teaches you:")} ${esc(MINE[t.em].join("، "))}</div>` : ""}
      ${st || plats.length ? `<div class="tc-m">${[plats.map(k => MHKScholar.PLAT[k][0]).join(" · "), st ? bi(`الاستشهادات: ${+st.c || 0}`, `${+st.c || 0} citations`) : ""].filter(Boolean).join(" — ")}</div>` : ""}
      <div class="tc-b">${url ? `<a class="btn blue" href="${url}">👤 ${bi("الملف والبحوث والكتب", "Profile, research, books")}</a>${me ? "" : `<a class="btn ghost" href="/account.html?chat=${encodeURIComponent(p.handle || "")}">💬 ${bi("مراسلة", "Message")}</a>`}` : t.em in profs ? `<span class="tc-m">${bi("لم يفتح ملفه في البوابة بعد.", "Has not opened a profile on the portal yet.")}</span>` : ""}</div></article>`; }
  async function draw() { const my = ++seq, f = filtered(), part = f.slice(0, shown), put = () => { $("tc-l").innerHTML = part.map(row).join("") || card(`<p style="margin:0">${tab === "mine" ? bi("لا يوجد أساتذة لشعبك بعد. يظهرون هنا حين تُقبل في شعبة دراسية.", "No teachers yet: they appear once you are accepted into a class section.") : bi("لا يوجد أستاذ بهذه الشروط.", "No teacher matches.")}</p>`);
      $("tc-n").innerHTML = bi(`عدد الأساتذة: ${f.length}`, `${f.length} teachers`); $("tc-more").hidden = f.length <= shown; };
    put(); try { await loadProfiles(part); } catch (e) { $("tc-e").hidden = false; $("tc-e").innerHTML = bi("تعذّر تحميل بعض الملفات. تحقق من الاتصال ثم أعد فتح الصفحة.", "Some profiles could not be loaded. Check your connection and reopen the page."); }
    if (my === seq) put(); }
  async function mine(u) { const q = await db.collectionGroup("members").where("uid", "==", u.uid).get().catch(() => null); if (!q) return;
    await Promise.all(q.docs.filter(d => d.data().status === "approved").map(async d => { const c = await d.ref.parent.parent.get().catch(() => null), x = c && c.exists ? c.data() : null; if (!x || !x.ownerEmail) return;
      const e = low(x.ownerEmail), n = x.subjectName || x.name || ""; (MINE[e] = MINE[e] || []); if (n && !MINE[e].includes(n)) MINE[e].push(n); })); }
  async function start(u) {
    root.innerHTML = card("⏳"); let dir, pages;
    try { [dir, pages] = await Promise.all([db.collection("teacherDir").get(), db.collection("teacherPages").get().catch(() => null), mine(u)]); }
    catch (e) { root.innerHTML = card(`<p class="msg err" style="margin:0">${bi("تعذّر تحميل قائمة الأساتذة. تحقق من الاتصال.", "Could not load the teachers. Check your connection.")} <small dir="ltr">${esc(e.code || "")}</small></p>`); return; }
    const P = {}; if (pages) pages.forEach(d => { P[low(d.data().email)] = d.data(); });
    ALL = dir.docs.map(d => ({em: low(d.id), ...d.data(), pg: P[low(d.id)]})).sort((a, b) => !!MINE[b.em] - !!MINE[a.em] || String(a.name || "").localeCompare(String(b.name || ""), "ar"));
    const opt = (k, a, e) => `<option value="">${en() ? e : a}</option>` + uniq(k).map(x => `<option>${esc(x)}</option>`).join(""), n = Object.keys(MINE).length;
    root.innerHTML = `<div class="card"><div class="row"><label style="flex:2 1 240px">${bi("بحث بالاسم أو المادة أو التخصص", "Search by name, subject or specialisation")}<input type="text" id="tc-q" maxlength="80"></label>
      <label>${bi("الجامعة", "University")}<select id="tc-u">${opt("inst", "كل الجامعات", "All universities")}</select></label><label>${bi("التخصص", "Specialisation")}<select id="tc-s">${opt("spec", "كل التخصصات", "All specialisations")}</select></label></div>
      <div class="tc-t" role="group"><button type="button" data-t="all" aria-pressed="true">${bi("كل الأساتذة", "All teachers")}</button><button type="button" data-t="mine" aria-pressed="false">${bi(`أساتذتي (${n})`, `My teachers (${n})`)}</button><span id="tc-n" class="tc-m"></span></div></div>
      <p class="msg err" id="tc-e" hidden></p><div id="tc-l"></div><button class="btn ghost" type="button" id="tc-more" hidden>${bi("عرض المزيد", "Show more")}</button>`;
    let tm; const again = () => { shown = STEP; draw(); };
    $("tc-q").oninput = () => { clearTimeout(tm); tm = setTimeout(again, 250); }; $("tc-u").onchange = $("tc-s").onchange = again; $("tc-more").onclick = () => { shown += STEP; draw(); };
    root.querySelectorAll("[data-t]").forEach(b => b.onclick = () => { tab = b.dataset.t; root.querySelectorAll("[data-t]").forEach(x => x.setAttribute("aria-pressed", x === b)); again(); });
    draw();
  }
  EXA.auth().onAuthStateChanged(async u => { ME = u; ALL = []; MINE = {}; tab = "all"; shown = STEP; $("tc-auth").innerHTML = "";
    if (!u) { root.innerHTML = ""; X.authBox($("tc-auth"), bi("سجّل الدخول لترى الأساتذة وتراسلهم.", "Sign in to see the teachers and message them.")); return; }
    if (!(u.emailVerified || (u.providerData || []).some(p => p.providerId === "google.com"))) { root.innerHTML = card(`<p class="msg err" style="margin:0">${X.gateMsg({why: "verify"})}</p>`); return; }
    start(u); });
})();

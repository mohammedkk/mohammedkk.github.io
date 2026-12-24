// A teacher's academic page: research-platform accounts, publications and books, kept up to date by themselves.
//   teacherPages/{uid}            : {email, name, links, st, kw, sync, at}   – small: the teachers directory reads all of them
//   teacherPages/{uid}/data/works : {name, about, emp, edu, kw, pubs, man, books, hide, at}
// Source of the automatic data: ORCID (the researcher's own record) and OpenAlex (publications and citations), both open
// to any page. Google Scholar, ResearchGate, Scopus and Web of Science give no open access to their data, so they are links;
// their lists come in through a BibTeX file. منصة الباحث (one site per Iraqi university) allows no reading from another site and no
// automatic copying, so the teacher brings their own page in: pasted, or as a saved file. Birth date, phone and email are never taken. Whoever opens a page older than a day gets it refreshed from the source.
(() => {
  const X = window.EXAM, bi = X.bi, esc = X.esc, DAY = 864e5;
  const en = () => document.documentElement.dataset.lang === "en";
  const S = {};
  const orcidOk = s => { const d = s.replace(/-/g, ""); let t = 0; for (let i = 0; i < 15; i++) t = (t + +d[i]) * 2; const r = (12 - t % 11) % 11; return (r === 10 ? "X" : String(r)) === d[15]; };
  // key: [name, colour, placeholder, what the pasted text gives (an id, or ""), the page of that id]
  S.PLAT = {
    baheth: ["منصة الباحث", "#1d4ed8", "https://staff.uowasit.edu.iq/ar/Researcher/profile/…", t => { const m = /^(?:https?:\/\/)?((?:[a-z0-9-]+\.){1,4}edu\.iq|(?:[a-z0-9-]+\.)?auiqplatform\.com)\/(?:(?:ar|en)\/)?(?:researcher\/(?:profile|cv|analytics|journals)\/)?([\w.-]{1,60})\/?(?:[?#].*)?$/i.exec(t); return m && !/^(ar|en|researcher|home)$/i.test(m[2]) ? m[1].toLowerCase() + "/" + m[2] : ""; }, v => "https://" + v.replace("/", "/ar/Researcher/profile/")],
    orcid: ["ORCID", "#5b8c0a", "0000-0002-1825-0097", t => { const m = /(\d{4})-?(\d{4})-?(\d{4})-?(\d{3}[\dX])(?!\d)/i.exec(t); const v = m ? m.slice(1).join("-").toUpperCase() : ""; return v && orcidOk(v) ? v : ""; }, v => "https://orcid.org/" + v],
    scholar: ["Google Scholar", "#3367d6", "https://scholar.google.com/citations?user=…", t => (/[?&]user=([\w-]{12})(?![\w-])/.exec(t) || /^([\w-]{12})$/.exec(t) || [])[1] || "", v => "https://scholar.google.com/citations?user=" + v],
    researchgate: ["ResearchGate", "#00796b", "https://www.researchgate.net/profile/…", t => (/researchgate\.net\/profile\/([\w.-]{2,80})/i.exec(t) || /^([\w.-]{2,80})$/.exec(t) || [])[1] || "", v => "https://www.researchgate.net/profile/" + v],
    scopus: ["Scopus", "#c2570c", "https://www.scopus.com/authid/detail.uri?authorId=…", t => (/authorI[dD]=(\d{8,13})/.exec(t) || /^(\d{8,13})$/.exec(t) || [])[1] || "", v => "https://www.scopus.com/authid/detail.uri?authorId=" + v],
    wos: ["Web of Science (Clarivate)", "#5e33bf", "AAA-1234-2020", t => (/([A-Z]{1,3}-\d{4}-\d{4})/i.exec(t) || /author\/record\/(\d{3,12})/.exec(t) || /^(\d{3,12})$/.exec(t) || [])[1]?.toUpperCase() || "", v => "https://www.webofscience.com/wos/author/record/" + v],
    openalex: ["OpenAlex", "#444", "https://openalex.org/A…", t => (/\b(A\d{6,12})\b/i.exec(t) || [])[1]?.toUpperCase() || "", v => "https://openalex.org/" + v]
  };
  S.parse = (k, t) => S.PLAT[k][3](String(t || "").trim());
  const clean = l => { const o = {}; Object.keys(S.PLAT).forEach(k => { if (l && typeof l[k] === "string") o[k] = l[k] ? S.parse(k, l[k]) : ""; }); return o; };   // "" = taken off by the teacher: not filled in again

  // ---------- reading the sources ----------
  const get = async u => { const c = new AbortController(), t = setTimeout(() => c.abort(), 20000);
    try { const r = await fetch(u, {headers: {Accept: "application/json"}, signal: c.signal}); if (!r.ok) { const e = new Error("http-" + r.status); e.status = r.status; throw e; } return await r.json(); } finally { clearTimeout(t); } };
  const strip = s => String(s || "").replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();
  const doiOf = s => (/(10\.\d{4,9}\/[^\s"<>]+)/.exec(String(s || "")) || [])[1]?.toLowerCase() || "";
  const web = s => /^https?:\/\/[^\s"<>]+$/i.test(s || "") ? String(s).slice(0, 400) : "";
  const kind = t => { t = String(t || "").toLowerCase().replace(/_/g, "-");
    return /chapter/.test(t) ? "chap" : /^(book|edited-book|manual|monograph|textbook|inbook|lecture-speech|teaching-material)$/.test(t) ? "book" : /conference|proceedings/.test(t) ? "conf" : /data-?set/.test(t) ? "data"
      : /journal|^article|review$|preprint/.test(t) ? "art" : /dissertation|thesis/.test(t) ? "thes" : /report|working-paper/.test(t) ? "rep" : "oth"; };
  const KIND = {art: ["بحث منشور", "Article"], conf: ["بحث مؤتمر", "Conference paper"], book: ["كتاب", "Book"], chap: ["فصل في كتاب", "Book chapter"], data: ["بيانات", "Dataset"], thes: ["رسالة أو أطروحة", "Thesis"], rep: ["تقرير", "Report"], oth: ["عمل آخر", "Other work"]};
  const mk = o => { const r = {t: strip(o.t).slice(0, 300), k: o.k || "oth", s: o.s}; if (o.y) r.y = +o.y; if (o.j) r.j = strip(o.j).slice(0, 160); if (o.d) r.d = o.d.slice(0, 200); else if (web(o.u)) r.u = web(o.u); if (o.c) r.c = +o.c; return r; };
  const norm = t => strip(t).toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}]+/gu, "");
  S.key = p => p.d || norm(p.t).slice(0, 80);
  // the same work from two sources appears once: the first one's wording, the highest citation count
  S.merge = (...lists) => { const out = [], by = new Map();
    lists.flat().forEach(p => { if (!p || !p.t) return; const n = "t:" + norm(p.t), o = by.get(n) || (p.d && by.get("d:" + p.d));
      if (!o) { const q = {...p}; out.push(q); by.set(n, q); if (p.d) by.set("d:" + p.d, q); return; }
      if ((p.c || 0) > (o.c || 0)) o.c = p.c; if (!o.d && p.d) { o.d = p.d; delete o.u; by.set("d:" + p.d, o); } if (!o.j && p.j) o.j = p.j; if (!o.y && p.y) o.y = p.y; });
    return out.sort((a, b) => (b.y || 0) - (a.y || 0) || (b.c || 0) - (a.c || 0)); };
  const val = x => x && x.value != null ? x.value : "";
  S.fromOrcid = j => { const p = j.person || {}, a = j["activities-summary"] || {}, nm = p.name || {}, L = {};
    const put = t => ["scholar", "researchgate", "scopus", "wos", "openalex"].forEach(k => { const host = {scholar: /scholar\.google/i, researchgate: /researchgate\.net\/profile/i, scopus: /scopus\.com/i, wos: /webofscience|researcherid|publons/i, openalex: /openalex\.org/i}[k]; if (!L[k] && host.test(t)) { const v = S.parse(k, t); if (v) L[k] = v; } });
    (((p["researcher-urls"] || {})["researcher-url"]) || []).forEach(u => put(val(u.url)));
    (((p["external-identifiers"] || {})["external-identifier"]) || []).forEach(x => { const t = x["external-id-type"] || "", v = x["external-id-value"] || ""; put(val(x["external-id-url"]));
      if (/scopus/i.test(t) && !L.scopus) L.scopus = S.parse("scopus", v); if (/researcher ?id/i.test(t) && !L.wos) L.wos = S.parse("wos", v); });
    const sums = (sec, k) => (((a[sec] || {})["affiliation-group"]) || []).flatMap(g => (g.summaries || []).map(s => s[k])).filter(Boolean);
    const line = s => [s["role-title"], s["department-name"], (s.organization || {}).name].filter(Boolean).map(strip).join(" · ").slice(0, 200);
    const pubs = (((a.works || {}).group) || []).map(g => { const w = (g["work-summary"] || [])[0]; if (!w || !w.title) return null;
      const ids = ((w["external-ids"] || {})["external-id"]) || [], d = ids.find(x => x["external-id-type"] === "doi" && x["external-id-relationship"] === "self") || ids.find(x => x["external-id-type"] === "doi");
      return mk({t: val(w.title.title), k: kind(w.type), y: val((w["publication-date"] || {}).year), j: val(w["journal-title"]), d: d ? doiOf(d["external-id-value"]) : "", u: val(w.url), s: "ORCID"}); }).filter(p => p && p.t);
    return {name: strip(val(nm["credit-name"]) || [val(nm["given-names"]), val(nm["family-name"])].filter(Boolean).join(" ")).slice(0, 120), about: String((p.biography || {}).content || "").trim().slice(0, 2000),
      kw: (((p.keywords || {}).keyword) || []).map(k => strip(k.content).slice(0, 60)).filter(Boolean).slice(0, 15),
      emp: sums("employments", "employment-summary").filter(s => !s["end-date"]).map(line).filter(Boolean).slice(0, 5), edu: sums("educations", "education-summary").map(line).filter(Boolean).slice(0, 6), links: L, pubs}; };
  S.fromOpenAlex = (a, w) => ({name: strip(a.display_name), st: {w: a.works_count || 0, c: a.cited_by_count || 0, h: (a.summary_stats || {}).h_index || 0, i: (a.summary_stats || {}).i10_index || 0},
    pubs: ((w || {}).results || []).filter(x => x.title).map(x => mk({t: x.title, k: ((x.primary_location || {}).source || {}).type === "conference" ? "conf" : kind(x.type), y: x.publication_year, j: ((x.primary_location || {}).source || {}).display_name, d: doiOf(x.doi), c: x.cited_by_count, s: "OpenAlex"}))});
  // everything the accounts give; a source that fails is named in `bad`, and what it gave before is kept by the caller
  S.fetch = async links => { const r = {name: "", about: "", kw: [], emp: [], edu: [], links: {}, pubs: [], st: null, bad: [], ok: []}, jobs = []; let O = null, A = null;
    if (links.orcid) jobs.push(get("https://pub.orcid.org/v3.0/" + links.orcid + "/record").then(j => { O = S.fromOrcid(j); r.ok.push("ORCID"); }).catch(e => { r.bad.push(["ORCID", e.status || 0]); }));
    const who = links.openalex || (links.orcid ? "orcid:" + links.orcid : "");
    if (who) jobs.push((async () => { try { const a = await get("https://api.openalex.org/authors/" + who), id = String(a.id || "").split("/").pop();
        const w = await get("https://api.openalex.org/works?filter=author.id:" + id + "&per-page=100&sort=cited_by_count:desc&select=id,doi,title,publication_year,type,cited_by_count,primary_location");
        A = S.fromOpenAlex(a, w); r.links.openalex = id; r.ok.push("OpenAlex"); }
      catch (e) { if (!(e.status === 404 && !links.openalex)) r.bad.push(["OpenAlex", e.status || 0]); } })());   // not listed there yet: nothing wrong
    await Promise.all(jobs);
    if (O) Object.assign(r, {name: O.name, about: O.about, kw: O.kw, emp: O.emp, edu: O.edu, links: {...r.links, ...O.links}});
    if (A) { r.st = A.st; r.name = r.name || A.name; }
    r.pubs = S.merge(O ? O.pubs : [], A ? A.pubs : []).slice(0, 150); return r; };
  // a BibTeX file, as Google Scholar, Scopus, Web of Science and ResearchGate export it
  S.bib = txt => { const out = [], re = /@(\w+)\s*[{(]/g; let m; txt = String(txt || "").slice(0, 2e6);
    const val = i => { while (/\s/.test(txt[i])) i++; let s = "";
      if (txt[i] === "{") { let d = 1; i++; for (; i < txt.length && d; i++) { if (txt[i] === "\\") { s += txt[i] + (txt[i + 1] || ""); i++; continue; } if (txt[i] === "{") d++; else if (txt[i] === "}") d--; if (d) s += txt[i]; } }
      else if (txt[i] === '"') { let d = 0; i++; for (; i < txt.length && !(txt[i] === '"' && !d); i++) { if (txt[i] === "{") d++; if (txt[i] === "}") d--; s += txt[i]; } i++; }
      else for (; i < txt.length && !/[,}\n]/.test(txt[i]); i++) s += txt[i];
      return [s, i]; };
    const tex = s => strip(s.replace(/\\[`'"^~=.uvHcdbtkr]\s*\{?(\\?[a-zA-Z])\}?/g, (_, c) => c.replace("\\", "")).replace(/\\([&%$#_])/g, "$1").replace(/[{}]/g, "").replace(/--+/g, "–"));
    while ((m = re.exec(txt)) && out.length < 150) { const ty = m[1].toLowerCase(); if (/^(comment|string|preamble)$/.test(ty)) continue;
      let i = txt.indexOf(",", re.lastIndex); if (i < 0) break; i++; const f = {};
      for (;;) { const n = /^[\s,]*([\w-]+)\s*=/.exec(txt.slice(i, i + 200)); if (!n) break; const [s, e] = val(i + n[0].length); f[n[1].toLowerCase()] = tex(s); i = e; }
      re.lastIndex = i; if (!f.title) continue;
      const doc = String(f.document_type || f.type || "").toLowerCase();
      out.push(mk({t: f.title, k: /inproceedings|conference|proceedings/.test(ty) || /conference|proceedings/.test(doc) ? "conf" : /incollection|inbook/.test(ty) ? "chap" : ty === "book" ? "book" : /thesis/.test(ty) ? "thes" : ty === "techreport" ? "rep" : ty === "article" ? "art" : "oth",
        y: (/\d{4}/.exec(f.year || f.date || "") || [])[0], j: f.journal || f.booktitle || f.publisher, d: doiOf(f.doi || f.url), u: f.url, s: "BibTeX"})); }
    return out; };

  // the teacher's own page on منصة الباحث, as pasted or saved: labels and values, the tables, and the accounts it links to
  S.fromBaheth = html => { const d = new DOMParser().parseFromString(String(html || "").slice(0, 6e6), "text/html"), r = {links: {}, courses: [], edu: [], ints: [], awards: []}, tx = e => strip(e ? e.textContent : "");
    d.querySelectorAll("a[href]").forEach(a => { const h = a.getAttribute("href") || ""; ["scopus", "scholar", "orcid", "researchgate", "wos"].forEach(k => { const host = {scopus: /scopus\.com\/authid/i, scholar: /scholar\.google/i, orcid: /orcid\.org\/\d/i, researchgate: /researchgate\.net\/profile/i, wos: /webofscience\.com\/wos\/author|researcherid\.com/i}[k]; if (!r.links[k] && host.test(h)) { const v = S.parse(k, h); if (v) r.links[k] = v; } });
      if (!r.links.baheth && /researcher\/(cv|analytics|journals|profile)\//i.test(h)) { const m = /researcher\/(?:cv|analytics|journals|profile)\/([\w.-]{1,60})/i.exec(h), o = /^https?:\/\/([^/]+)/i.exec(h); if (o) { const v = S.parse("baheth", o[1] + "/" + m[1]); if (v) r.links.baheth = v; } else r.user = r.user || m[1]; } });
    if (!r.links.baheth) { const m = /saved from url=\(\d+\)(https?:\/\/[^\s>]+)/i.exec(String(html).slice(0, 2000)); if (m) { const v = S.parse("baheth", m[1]); if (v) r.links.baheth = v; } }
    const F = [[/^(الاسم باللغة العربية|Arabic Name|Name \(?in Arabic\)?)/i, "name"], [/^(اللقب العلمي|Academic (Title|Rank)|Scientific Title)/i, "title"], [/^(الشهادة|Degree|Certificate)/i, "degree"], [/^(الاختصاص العام|General Speciali[sz]ation)/i, "gen"], [/^(الاختصاص الدقيق|(Exact |Specific |Minor )?Speciali[sz]ation)/i, "spec"]];
    d.querySelectorAll("dt").forEach(t => { const f = F.find(x => x[0].test(tx(t))), v = t.nextElementSibling; if (f && v && v.tagName === "DD" && !r[f[1]]) r[f[1]] = tx(v).slice(0, 100); });
    const seen = new Set(), add = (k, v, n) => { v = strip(v).slice(0, 160); if (v && r[k].length < n && !seen.has(k + v)) { seen.add(k + v); r[k].push(v); } };
    d.querySelectorAll("table").forEach(t => { const rows = [...t.querySelectorAll("tr")].map(x => [...x.children].map(tx)).filter(x => x.length); if (rows.length < 2) return; const h = rows[0].join("|");
      rows.slice(1).forEach(c => { if (/اسم المادة|Course|Subject/i.test(h)) add("courses", [c[0], /بكلوريوس|بكالوريوس|ماجستير|دكتوراه|bachelor|master|ph/i.test(c[2] || "") ? c[2] : ""].filter(Boolean).join(" · "), 40);
        else if (/اسم الجامعة|University/i.test(h) && /الشهادة|Degree|Certificate/i.test(h)) add("edu", [c[0], c[1], c[2]].filter(Boolean).join(" · "), 6);
        else if (/^#\|/.test(h) && /الوصف|Description/i.test(h)) add("awards", c[1], 20); }); });
    d.querySelectorAll("h3").forEach(h => { if (!/الاهتمامات البحثية|Research Interests/i.test(tx(h))) return; let b = h, sp = []; for (let i = 0; i < 3 && !sp.length && b.parentElement; i++) { b = b.parentElement; sp = b.querySelectorAll("h3").length > 1 ? [] : [...b.querySelectorAll("span")].filter(s => !h.contains(s) && tx(s)); } sp.forEach(s => { if (!s.children.length) tx(s).split(/[،,;|]/).forEach(x => x.length < 60 && add("ints", x, 15)); }); });
    return r.name || r.title || r.courses.length || Object.keys(r.links).length ? r : null; };

  // ---------- keeping ----------
  const db = () => EXA.firestore(), ref = uid => db().collection("teacherPages").doc(uid), wref = uid => ref(uid).collection("data").doc("works");
  const ms = t => !t ? 0 : t.toMillis ? t.toMillis() : +new Date(t) || 0;
  S.load = async uid => { const [c, w] = await Promise.all([ref(uid).get(), wref(uid).get()]); return {card: c.exists ? c.data() : {links: {}}, works: w.exists ? w.data() : {}, exists: c.exists}; };
  // what the sources gave, over what was there: a source that failed keeps its earlier entries
  S.apply = (d, r) => { const w = {...d.works}, c = {...d.card, links: clean(d.card.links)}, failed = r.bad.map(b => b[0]);
    if (r.ok.includes("ORCID")) Object.assign(w, {name: r.name, about: r.about, kw: r.kw, emp: r.emp, edu: r.edu});
    Object.keys(r.links).forEach(k => { if (c.links[k] === undefined && r.links[k]) c.links[k] = r.links[k]; });
    if (r.ok.length) { w.pubs = S.merge(r.pubs, (w.pubs || []).filter(p => failed.includes(p.s))).slice(0, 150); w.at = c.sync = new Date(); }
    if (r.st) c.st = r.st; c.kw = (w.kw || []).slice(0, 8);
    return {card: c, works: w, exists: d.exists}; };
  S.save = async (uid, email, name, d) => { const FV = firebase.firestore.FieldValue, b = db().batch(), c = d.card, w = d.works;
    const card = {email, name: String(name || "").slice(0, 80), links: clean(c.links), kw: (c.kw || []).slice(0, 8), at: FV.serverTimestamp()}; if (c.st) card.st = c.st; if (c.sync) card.sync = c.sync;
    const o = {name: w.name || "", about: w.about || "", kw: w.kw || [], emp: w.emp || [], edu: w.edu || [], pubs: (w.pubs || []).slice(0, 150), man: (w.man || []).slice(0, 150), books: (w.books || []).slice(0, 40), hide: (w.hide || []).slice(0, 200), at: w.at || new Date(0)}; if (w.rp) o.rp = w.rp;
    b.set(ref(uid), card); b.set(wref(uid), o); await b.commit(); };
  const auto = l => !!(l && (l.orcid || l.openalex));
  // the visitor's own copy of a refreshed page, so the sources are asked once a day at most from each device
  const VK = uid => "mhk-sch:" + uid;
  const kept = uid => { try { const o = JSON.parse(localStorage.getItem(VK(uid)) || "null"); return o && Date.now() - o.t < DAY ? o.r : null; } catch (e) { return null; } };

  // ---------- showing ----------
  const css = document.createElement("style");
  css.textContent = `.sch{margin-top:14px}.sch h3{margin:18px 0 6px;font-size:1.08em}.sch-pl{display:flex;flex-wrap:wrap;gap:8px}.sch-pl a{display:inline-flex;align-items:center;gap:7px;padding:7px 13px;border-radius:999px;border:1.5px solid var(--line,#c5d0d8);color:inherit;text-decoration:none;font-weight:600;font-size:.92em}.sch-pl a:hover{border-color:currentColor}.sch-pl i{width:10px;height:10px;border-radius:50%;flex:none}
.sch-st{display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:8px;margin-top:12px}.sch-st div{border:1px solid var(--line,#d5dde3);border-radius:12px;padding:8px 10px;text-align:center}.sch-st b{display:block;font-size:1.35em}.sch-st span{font-size:.85em;color:var(--mute)}
.sch-w{padding:10px 0;border-bottom:1px solid var(--line,#d5dde3)}.sch-w .tt{display:block;font-weight:600;overflow-wrap:anywhere;unicode-bidi:plaintext;text-align:start}.sch-w a.tt{color:var(--cu,#b8571f)}.sch-w small{color:var(--mute);display:block;margin-top:2px;overflow-wrap:anywhere}.sch-kw{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}.sch-kw span{border:1px solid var(--line,#d5dde3);border-radius:999px;padding:2px 10px;font-size:.88em}
.sch-f{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:10px;margin-top:10px}.sch input,.sch textarea{font:inherit;font-size:16px;padding:9px 11px;border-radius:10px;border:1px solid var(--line,#c5d0d8);background:transparent;color:inherit;width:100%;box-sizing:border-box}.sch label{display:flex;flex-direction:column;gap:5px;font-weight:600;font-size:.93em}.sch-x{font:inherit;font-size:.85em;background:transparent;border:1px solid var(--line,#c5d0d8);border-radius:999px;color:inherit;cursor:pointer;padding:3px 10px;margin-top:5px;min-height:30px}.sch .n{color:var(--mute);font-size:.9em;margin:4px 0}.sch-ed{border-top:1px solid var(--line,#d5dde3);margin-top:14px;padding-top:4px}`;
  document.head.appendChild(css);
  const row = (p, act = "") => { const u = p.d ? "https://doi.org/" + encodeURI(p.d) : web(p.u), t = esc(p.t);
    return `<div class="sch-w">${u ? `<a class="tt" href="${esc(u)}" target="_blank" rel="noopener nofollow">${t}</a>` : `<span class="tt">${t}</span>`}<small>${[bi(...(KIND[p.k] || KIND.oth)), p.y ? `<bdi>${+p.y}</bdi>` : "", p.j ? `<bdi>${esc(p.j)}</bdi>` : "", p.c ? bi(`الاستشهادات: ${+p.c}`, `${+p.c} citations`) : "", p.n ? esc(p.n) : ""].filter(Boolean).join(" · ")}</small>${act}</div>`; };
  const day = t => new Intl.DateTimeFormat(en() ? "en-GB" : "ar-IQ", {dateStyle: "medium", timeZone: "Asia/Baghdad"}).format(new Date(ms(t)));
  function draw(el, d, p, mine, o = {}) {
    const c = d.card, w = d.works, B = w.rp || {}, L = clean(c.links), hide = new Set(w.hide || []), all = S.merge(w.pubs || [], w.man || []), vis = all.filter(x => !hide.has(S.key(x)));
    const isB = x => x.k === "book" || x.k === "chap", books = (w.books || []).map(x => ({...x, k: "book"})).concat(vis.filter(isB)), pubs = vis.filter(x => !isB(x)), st = c.st, chips = Object.keys(S.PLAT).filter(k => L[k]);
    const cites = Math.max(st ? st.c : 0, vis.reduce((a, x) => a + (x.c || 0), 0));
    if (!mine && !chips.length && !vis.length && !books.length) { el.innerHTML = `<div class="card sch"><h2 style="margin-top:0">🎓 ${bi("الملف الأكاديمي", "Academic profile")}</h2><p class="n">${bi("لم يضف الأستاذ حساباته البحثية بعد.", "This teacher has not added research accounts yet.")}</p></div>`; return; }
    const list = (id, a, e) => `<div id="${id}">${a.slice(0, 8).map(x => row(x)).join("") || `<p class="n">${e}</p>`}</div>${a.length > 8 ? `<button class="sch-x" type="button" data-all="${id}">${bi(`عرض الكل (${a.length})`, `Show all (${a.length})`)}</button>` : ""}`;
    el.innerHTML = `<div class="card sch"><div class="row" style="align-items:center"><h2 style="margin:0;flex:1">🎓 ${bi("الملف الأكاديمي", "Academic profile")}</h2>${mine ? `<button class="btn ghost" type="button" data-e>${chips.length ? "✏️ " + bi("الحسابات والكتب", "Accounts and books") : "➕ " + bi("إضافة حساباتي البحثية", "Add my research accounts")}</button>${auto(L) ? `<button class="btn ghost" type="button" data-r>🔄 ${bi("تحديث الآن", "Update now")}</button>` : ""}` : ""}</div>
      ${mine && !chips.length ? `<p class="n">${bi("أضف حساباتك في المنصات المسجَّل فيها فقط (منصة الباحث، ORCID، Google Scholar، ResearchGate وغيرها)، فتظهر هنا للطلاب. ومع ORCID تتحدث بحوثك واستشهاداتك تلقائياً كل يوم.", "Add the accounts you have on any of the research platforms and students will see them here. With ORCID, your publications and citations update every day.")}</p>` : ""}
      <div class="sch-pl" style="margin-top:10px">${chips.map(k => `<a href="${esc(S.PLAT[k][4](L[k]))}" target="_blank" rel="noopener nofollow"><i style="background:${S.PLAT[k][1]}"></i>${S.PLAT[k][0]}</a>`).join("")}</div>
      ${vis.length || books.length ? `<div class="sch-st"><div><b>${pubs.length}</b><span>${bi("بحث وعمل منشور", "Publications")}</span></div><div><b>${books.length}</b><span>${bi("كتاب وفصل", "Books, chapters")}</span></div><div><b>${cites}</b><span>${bi("استشهاد", "Citations")}</span></div>${st ? `<div><b>${+st.h || 0}</b><span>${bi("مؤشر h", "h-index")}</span></div>` : ""}</div>` : ""}
      ${w.about ? `<h3>${bi("نبذة", "Biography")}</h3><p style="white-space:pre-wrap;margin:0;unicode-bidi:plaintext;text-align:start">${esc(w.about)}</p>` : ""}
      ${(w.kw || []).concat(B.ints || []).length ? `<div class="sch-kw">${[...new Set((w.kw || []).concat(B.ints || []))].map(k => `<span>${esc(k)}</span>`).join("")}</div>` : ""}
      ${B.title || B.degree || B.spec ? `<h3>${bi("المعلومات العلمية", "Academic details")}</h3><div>${[[bi("اللقب العلمي", "Title"), B.title], [bi("الشهادة", "Degree"), B.degree], [bi("الاختصاص العام", "General field"), B.gen], [bi("الاختصاص الدقيق", "Specialisation"), B.spec]].filter(x => x[1]).map(x => `<div>${x[0]}: <b><bdi>${esc(x[1])}</bdi></b></div>`).join("")}</div>` : ""}
      ${(B.courses || []).length ? `<h3>📘 ${bi("المقررات التي يدرّسها", "Courses taught")}</h3>${B.courses.map(x => `<div><bdi>${esc(x)}</bdi></div>`).join("")}` : ""}
      ${(w.emp || []).length ? `<h3>${bi("العمل الحالي", "Current position")}</h3>${w.emp.map(x => `<div><bdi>${esc(x)}</bdi></div>`).join("")}` : ""}
      ${(w.edu || []).concat(B.edu || []).length ? `<h3>${bi("المؤهلات", "Education")}</h3>${((B.edu || []).length ? B.edu : w.edu).map(x => `<div><bdi>${esc(x)}</bdi></div>`).join("")}` : ""}
      ${(B.awards || []).length ? `<h3>🏅 ${bi("الجوائز والتكريمات", "Awards")}</h3>${B.awards.map(x => `<div><bdi>${esc(x)}</bdi></div>`).join("")}` : ""}
      ${chips.length || vis.length || books.length ? `<h3>📚 ${bi("الكتب", "Books")}</h3>${list("sch-b", books, bi("لا توجد كتب مضافة.", "No books added."))}<h3>📄 ${bi("البحوث المنشورة", "Publications")}</h3>${list("sch-p", pubs, bi("لا توجد بحوث ظاهرة.", "No publications shown."))}` : ""}
      ${c.sync ? `<p class="n" style="margin-top:12px">🔄 ${bi("آخر تحديث من ORCID وOpenAlex:", "Last updated from ORCID and OpenAlex:")} ${day(c.sync)}</p>` : ""}
      <p class="msg" data-m role="status"${o.msg ? "" : " hidden"}>${o.msg || ""}</p><div data-ed></div></div>`;
    el.querySelectorAll("[data-all]").forEach(b => b.onclick = () => { const a = b.dataset.all === "sch-b" ? books : pubs; el.querySelector("#" + b.dataset.all).innerHTML = a.map(x => row(x)).join(""); b.remove(); });
    if (!mine) return;
    el.querySelector("[data-e]").onclick = () => edit(el, d, p);
    const r = el.querySelector("[data-r]"); if (r) r.onclick = async () => { r.disabled = true; r.textContent = "⏳"; await refresh(el, d, p, true); };
    if (o.open) edit(el, d, p);
  }
  const badText = bad => bad.length ? bi("تعذّرت القراءة من: ", "Could not read: ") + bad.map(b => b[0] + (b[1] === 404 ? " " + bi("(الرقم غير موجود)", "(no such record)") : b[1] === 429 ? " " + bi("(بلغ حد الطلبات اليومي، يُعاد لاحقاً)", "(daily limit reached, retried later)") : "")).join("، ") : "";
  const ruleMsg = e => e && e.code === "permission-denied" ? bi("لم يُحفظ: صلاحية الملف الأكاديمي تحتاج نشر قواعد البوابة من حساب المطور.", "Not saved: the academic profile needs the portal's rules to be published by the developer.") : bi("لم يُحفظ: ", "Not saved: ") + esc((e && (e.code || e.message)) || e);
  async function refresh(el, d, p, say) {
    const r = await S.fetch(clean(d.card.links)), n = S.apply(d, r); let msg = badText(r.bad);
    if (r.ok.length) try { await S.save(p.uid, p.email, p.name, n); if (say && !msg) msg = "✅ " + bi("تم التحديث.", "Updated."); } catch (e) { msg = ruleMsg(e); }
    if (!el.isConnected || el.querySelector(".sch-ed")) return;   // the edit form is open: leave it alone
    draw(el, r.ok.length ? n : d, p, true, {msg: say ? msg : ""});
  }

  // the empty academic fields of the main profile are filled from منصة الباحث; what the teacher wrote stays
  async function fill(p, rp) { const u = {}; if (!p.title && rp.title) u.title = rp.title; if (!p.spec && (rp.spec || rp.gen)) u.spec = rp.spec || rp.gen; if (!Object.keys(u).length) return;
    try { await db().collection("profiles").doc(p.uid).update(u); Object.assign(p, u); } catch (e) { console.warn("profile", e.code || e); } }

  // ---------- the teacher's form ----------
  function edit(el, d, p) {
    const h = el.querySelector("[data-ed]"); if (h.innerHTML) { h.innerHTML = ""; return; }
    const L = clean(d.card.links), w = d.works, had = L.orcid; let books = (w.books || []).map(x => ({...x})), man = (w.man || []).slice(); const hide = new Set(w.hide || []);
    h.innerHTML = `<div class="sch-ed"><h3>🔗 ${bi("حساباتي في المنصات البحثية", "My research accounts")}</h3><p class="n">${bi("كل المنصات اختيارية: املأ ما أنت مسجَّل فيه فقط واترك الباقي فارغاً. الصق رابط صفحتك أو رقمها. يكفي ORCID للتحديث التلقائي، وتُملأ بقية الحسابات منه إن كانت مضافة فيه.", "Every platform is optional: fill in the ones you use and leave the rest empty. Paste the link or the number. ORCID is enough for automatic updates; the other accounts are filled from it when listed there.")}</p>
      <div class="sch-f">${Object.entries(S.PLAT).map(([k, x]) => `<label><span><i style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${x[1]}"></i> ${x[0]}${k === "orcid" || k === "openalex" ? ` · ${bi("تحديث تلقائي", "automatic")}` : k === "baheth" ? ` · ${bi("رابط وجلب المعلومات", "link and details")}` : ` · ${bi("رابط", "link")}`}</span><input type="text" dir="ltr" data-l="${k}" maxlength="300" placeholder="${x[2]}" value="${esc(L[k] || "")}"></label>`).join("")}</div>
      <p class="n">${bi("Google Scholar وResearchGate وScopus وWeb of Science لا تتيح قراءة بياناتها مجاناً لموقع آخر. لإضافة قائمتك منها: صدّرها بصيغة BibTeX ثم اختر الملف هنا.", "Google Scholar, ResearchGate, Scopus and Web of Science do not open their data to other sites for free. To add your list from them, export it as BibTeX and choose the file here.")}</p>
      <h3>🇮🇶 ${bi("جلب معلوماتي من منصة الباحث", "Bring my details from منصة الباحث (Iraqi researcher platform)")}</h3>
      <p class="n">${bi("افتح صفحتك في منصة الباحث التابعة لجامعتك، حدّد الصفحة كلها (Ctrl+A) وانسخها (Ctrl+C)، ثم الصقها هنا. تُملأ منها حساباتك ولقبك واختصاصك ومقرراتك واهتماماتك. لا نأخذ تاريخ الميلاد ولا رقم الهاتف ولا البريد.", "Open your page on your university's researcher platform, select all (Ctrl+A), copy (Ctrl+C) and paste here. It fills in your accounts, title, field, courses and interests. Birth date, phone and email are not taken.")}</p>
      <div data-bp contenteditable="true" role="textbox" aria-label="منصة الباحث" style="min-height:52px;max-height:90px;overflow:auto;border:2px dashed var(--line,#c5d0d8);border-radius:12px;padding:12px" data-ph="1">${bi("الصق صفحتك هنا", "Paste your page here")}</div>
      <label class="btn ghost" style="flex-direction:row;display:inline-flex;cursor:pointer;margin-top:8px">📄 ${bi("أو اختر الصفحة محفوظة (HTML)", "Or choose the saved page (HTML)")}<input type="file" accept=".html,.htm,text/html" data-bf hidden></label><p class="msg" data-br role="status" hidden></p>
      <h3>📥 ${bi("قائمة البحوث من منصة أخرى", "Publication list from another platform")}</h3>
      <label class="btn ghost" style="flex-direction:row;display:inline-flex;cursor:pointer">📥 ${bi("استيراد ملف BibTeX", "Import a BibTeX file")}<input type="file" accept=".bib,.txt,application/x-bibtex" data-bib hidden></label> <span data-bn class="n"></span>
      <h3>📚 ${bi("كتبي وملازمي", "My books and manuals")}</h3><p class="n">${bi("الرابط اختياري. أضفه فقط لما يحق لك إتاحته للطلاب.", "The link is optional. Add one only for material you may share with students.")}</p>
      <div data-bk></div><div class="sch-f"><label>${bi("العنوان", "Title")}<input type="text" data-bt maxlength="300"></label><label>${bi("ملاحظة (الناشر، المادة، السنة)", "Note (publisher, course, year)")}<input type="text" data-bo maxlength="160"></label><label>${bi("الرابط (https)", "Link (https)")}<input type="text" dir="ltr" data-bu maxlength="400"></label></div><button class="btn ghost" type="button" data-ba style="margin-top:8px">➕ ${bi("إضافة الكتاب", "Add the book")}</button>
      <details style="margin-top:14px"><summary style="cursor:pointer;font-weight:700">👁️ ${bi("إخفاء أعمال من صفحتي", "Hide works from my page")}</summary><p class="n">${bi("إن ظهر عمل ليس لك فأخفِه من هنا.", "If a work is not yours, hide it here.")}</p><div data-hd></div></details>
      <div class="row" style="margin-top:14px"><button class="btn" type="button" data-sv>${bi("حفظ وتحديث", "Save and update")}</button><button class="btn ghost" type="button" data-cx>${bi("إلغاء", "Cancel")}</button></div><p class="msg" data-em role="status" hidden></p></div>`;
    const q = s => h.querySelector(s), say = (t, ok) => { const m = q("[data-em]"); m.hidden = !t; m.className = "msg " + (ok ? "ok" : "err"); m.innerHTML = t; };
    const drawB = () => { q("[data-bk]").innerHTML = books.map((b, i) => row({...b, k: "book"}, `<button class="sch-x" type="button" data-bd="${i}">🗑️ ${bi("إزالة", "Remove")}</button>`)).join(""); q("[data-bk]").querySelectorAll("[data-bd]").forEach(x => x.onclick = () => { books.splice(+x.dataset.bd, 1); drawB(); }); };
    const drawH = () => { const a = S.merge(w.pubs || [], man); q("[data-hd]").innerHTML = a.map((x, i) => `<div style="opacity:${hide.has(S.key(x)) ? .5 : 1}">${row(x, `<button class="sch-x" type="button" data-hx="${i}">${hide.has(S.key(x)) ? bi("إظهار", "Show") : bi("إخفاء", "Hide")}</button>`)}</div>`).join("") || `<p class="n">${bi("لا توجد أعمال بعد.", "No works yet.")}</p>`;
      q("[data-hd]").querySelectorAll("[data-hx]").forEach(b => b.onclick = () => { const k = S.key(a[+b.dataset.hx]); hide.has(k) ? hide.delete(k) : hide.add(k); drawH(); }); };
    drawB(); drawH();
    const addBook = () => { const t = q("[data-bt]").value.trim(), n = q("[data-bo]").value.trim(), u = q("[data-bu]").value.trim(); if (!t) { if (n || u) { say(bi("اكتب عنوان الكتاب.", "Type the book's title.")); return false; } return true; }
      if (u && !/^https:\/\/[^\s"<>]+$/i.test(u)) { say(bi("الرابط يجب أن يبدأ بـ https://", "The link must start with https://")); return false; }
      if (books.length >= 40) { say(bi("الحد 40 كتاباً.", "The limit is 40 books.")); return false; }
      const b = {t: t.slice(0, 300)}; if (n) b.n = n.slice(0, 160); if (u) b.u = u; books.push(b); ["[data-bt]", "[data-bo]", "[data-bu]"].forEach(s => q(s).value = ""); say(""); drawB(); return true; };
    q("[data-ba]").onclick = addBook;
    q("[data-bib]").onchange = async e => { const f = e.target.files[0]; if (!f) return; const got = S.bib(await f.text().catch(() => "")), n0 = man.length; e.target.value = "";
      if (!got.length) return say(bi("لم أجد أعمالاً في الملف. تأكد أنه بصيغة BibTeX (.bib).", "No works found in the file. Check that it is BibTeX (.bib)."));
      man = S.merge(man, got).slice(0, 150); q("[data-bn]").innerHTML = bi(`الأعمال المقروءة: ${got.length}، الجديد منها: ${man.length - n0}. اضغط «حفظ وتحديث».`, `${got.length} works read, ${man.length - n0} new. Press “Save and update”.`); drawH(); };
    let rp = w.rp || null;
    const baheth = t => { const g = S.fromBaheth(t), m = q("[data-br]"); m.hidden = false;
      if (!g) { m.className = "msg err"; m.innerHTML = bi("لم أجد معلومات في هذه الصفحة. انسخ صفحة ملفك الشخصي كلها من منصة الباحث.", "No details found. Copy your whole profile page from the platform."); return; }
      if (g.name && !confirm(en() ? `This page belongs to “${g.name}”. Is it yours?` : `هذه الصفحة باسم «${g.name}». هل هي صفحتك؟`)) { m.className = "msg err"; m.innerHTML = bi("لم يُؤخذ شيء من الصفحة.", "Nothing was taken from the page."); return; }
      if (!g.links.baheth && g.user) { const h0 = S.parse("baheth", q("[data-l=baheth]").value.trim()); if (!h0 && /واسط|wasit/i.test(t)) g.links.baheth = "staff.uowasit.edu.iq/" + g.user; }
      Object.keys(g.links).forEach(k => { const i = q(`[data-l=${k}]`); if (i && !i.value.trim()) i.value = S.PLAT[k][4](g.links[k]); });
      rp = {title: g.title || "", degree: g.degree || "", gen: g.gen || "", spec: g.spec || "", courses: g.courses, edu: g.edu, ints: g.ints, awards: g.awards, at: new Date()};
      m.className = "msg ok"; m.innerHTML = "✅ " + bi("قُرئت الصفحة: ", "Page read: ") + [Object.keys(g.links).filter(k => k !== "baheth").map(k => S.PLAT[k][0]).join("، "), g.title && esc(g.title), g.spec && esc(g.spec), g.courses.length && bi(`المقررات: ${g.courses.length}`, `${g.courses.length} courses`)].filter(Boolean).join(" · ") + ". " + bi("راجع الحقول ثم اضغط «حفظ وتحديث».", "Check the fields, then press “Save and update”."); };
    const bp = q("[data-bp]"); bp.onfocus = () => { if (bp.dataset.ph) { bp.textContent = ""; delete bp.dataset.ph; } };
    bp.onpaste = e => { e.preventDefault(); const c = e.clipboardData, t = c.getData("text/html") || c.getData("text/plain"); bp.textContent = "📋"; baheth(t); };
    q("[data-bf]").onchange = async e => { const f = e.target.files[0]; if (!f) return; const t = await f.text().catch(() => ""); e.target.value = ""; baheth(t); };
    q("[data-cx]").onclick = () => { h.innerHTML = ""; };
    q("[data-sv]").onclick = async () => { if (!addBook()) return; const nl = {}, b = q("[data-sv]");
      for (const i of h.querySelectorAll("[data-l]")) { const k = i.dataset.l, t = i.value.trim(), v = t ? S.parse(k, t) : ""; if (t && !v) { i.focus(); return say(bi(`رابط أو رقم ${S.PLAT[k][0]} غير صحيح.`, `The ${S.PLAT[k][0]} link or number is not valid.`)); } if (v) nl[k] = v; else if (L[k] !== undefined) nl[k] = ""; }
      if (nl.orcid && nl.orcid !== had && L.openalex && nl.openalex === L.openalex) delete nl.openalex;   // another ORCID: its own OpenAlex record is looked up again
      b.disabled = true; say("⏳ " + bi("جارٍ قراءة حساباتك…", "Reading your accounts…"), true);
      try { const r = auto(nl) ? await S.fetch(nl) : {bad: [], ok: [], links: {}, pubs: []};
        const gone = r.bad.find(x => x[1] === 404); if (gone) { b.disabled = false; return say(bi(`لا يوجد سجل بهذا الرقم في ${gone[0]}.`, `${gone[0]} has no record with this number.`)); }
        // a new ORCID: show whose record it is before anything is published under this teacher's name
        if (nl.orcid && nl.orcid !== had && r.ok.includes("ORCID") && !confirm(en() ? `This ORCID record belongs to “${r.name || "?"}” with ${r.pubs.length} works. Is it yours?` : `سجل ORCID هذا باسم «${r.name || "؟"}» وعدد الأعمال فيه ${r.pubs.length}. هل هو سجلك؟`)) { b.disabled = false; return say(bi("لم يُحفظ شيء. صحّح رقم ORCID.", "Nothing saved. Correct the ORCID iD.")); }
        const swapped = nl.orcid !== had || (nl.openalex || "") !== (L.openalex || ""), base = {card: {...d.card, links: nl}, works: {...w, books, man, hide: [...hide], ...(rp ? {rp} : {})}, exists: d.exists};
        if (swapped) { base.works.pubs = []; delete base.card.st; if (nl.orcid !== had) Object.assign(base.works, {name: "", about: "", kw: [], emp: [], edu: []}); if (!auto(nl)) { delete base.card.sync; } }
        const n = S.apply(base, r); await S.save(p.uid, p.email, p.name, n); if (rp !== (w.rp || null)) await fill(p, rp); draw(el, n, p, true, {msg: badText(r.bad) || "✅ " + bi("حُفظ ملفك الأكاديمي.", "Your academic profile is saved.")}); }
      catch (e) { b.disabled = false; say(ruleMsg(e)); } };
  }

  // the academic card under a teacher's profile: the saved copy at once, then refreshed when it is a day old
  S.show = async (el, p, mine) => { if (!el || !p.uid || p.role !== "tch") return; let d;
    try { d = await S.load(p.uid); } catch (e) { d = {card: {links: {}}, works: {}, exists: false}; if (!mine) { el.innerHTML = ""; return; } }
    if (!el.isConnected) return; draw(el, d, p, mine, {open: mine && location.hash === "#academic"});
    const L = clean(d.card.links); if (!auto(L) || Date.now() - ms(d.card.sync) < DAY || navigator.onLine === false) return;
    if (mine) return refresh(el, d, p, false);
    let r = kept(p.uid); if (!r) { r = await S.fetch(L).catch(() => null); if (!r || !r.ok.length) return; try { localStorage.setItem(VK(p.uid), JSON.stringify({t: Date.now(), r})); } catch (e) {} }
    if (el.isConnected) draw(el, S.apply(d, r), p, false); };
  window.MHKScholar = S;
})();

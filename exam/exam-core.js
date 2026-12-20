/* Exam system core, shared by the student page (/exam/) and the teacher page (/exam/teacher.html).
   - Question packs in /exam/banks/*.pack.json hold the questions WITHOUT answers, encrypted (AES-GCM).
     The key reaches students only inside an exam (online: after the teacher presses Start; offline: in the join QR).
   - The answer key never leaves the teacher's device and the teacher-only Firestore collection.
   - Each student's paper is generated from a seed, so the teacher can rebuild the same paper to grade it. */
(() => {
const X = {};
const enc = new TextEncoder(), dec = new TextDecoder();

// ---------- base64url ----------
X.b64u = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
X.unb64u = s => { s = s.replace(/-/g, "+").replace(/_/g, "/"); while (s.length % 4) s += "="; return Uint8Array.from(atob(s), c => c.charCodeAt(0)); };
X.packObj = o => X.b64u(enc.encode(JSON.stringify(o)));
X.unpackObj = s => JSON.parse(dec.decode(X.unb64u(s)));

// ---------- seeded random ----------
X.hash = str => { let h1 = 0xdeadbeef, h2 = 0x41c6ce57; for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909); h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0) * 4096 + (h1 >>> 20); };
X.rng = seed => { let a = X.hash(String(seed)) >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
X.shuffle = (arr, r) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

/* Build one student's paper: n questions, the same mix of difficulty for everyone
   (about 30% easy, 50% medium, 20% hard when the bank has them), spread over the experiments,
   in random order, with the options of each question shuffled.
   filter: optional list of experiment numbers to draw from. */
X.makePaper = (questions, n, seed, filter) => {
  const r = X.rng(seed);
  let pool = questions.filter(q => !filter || !filter.length || filter.includes(q.x));
  n = Math.min(n, pool.length);
  const by = {1: [], 2: [], 3: []};
  X.shuffle(pool, r).forEach(q => (by[q.d] || by[2]).push(q));
  const want = {1: Math.round(n * .3), 3: Math.round(n * .2)}; want[2] = n - want[1] - want[3];
  const pick = [];
  for (const d of [1, 2, 3]) {
    // spread over experiments: take one per experiment in turn
    const groups = {}; by[d].forEach(q => (groups[q.x] = groups[q.x] || []).push(q));
    const keys = X.shuffle(Object.keys(groups), r); let k = 0, got = 0;
    while (got < want[d] && keys.some(x => groups[x].length)) { const g = groups[keys[k++ % keys.length]]; if (g.length) { pick.push(g.shift()); got++; } }
    want[d] = got;
  }
  // top up from whatever is left if a level was short
  const used = new Set(pick.map(q => q.id));
  for (const q of X.shuffle(pool, r)) { if (pick.length >= n) break; if (!used.has(q.id)) { pick.push(q); used.add(q.id); } }
  return X.shuffle(pick, r).map(q => ({...q, ord: q.o ? X.shuffle(q.o.map((_, i) => i), r) : null}));
};

// ---------- grading (teacher side: needs the key) ----------
// ans: {questionId: value}; value is the ORIGINAL option index for mcq, true/false for tf, a number for num.
X.gradeOne = (q, v) => {
  if (v === undefined || v === null || v === "") return 0;
  if (q.ty === "num") { const x = parseFloat(String(v).replace(",", ".")); if (!isFinite(x)) return 0;
    const tol = q.tol != null ? q.tol : 2; const a = +q.a; return Math.abs(x - a) <= Math.abs(a) * tol / 100 + 1e-9 ? 1 : 0; }
  if (q.ty === "tf") return (v === true || v === "true") === (q.a === true || q.a === "true") ? 1 : 0;
  return +v === +q.a ? 1 : 0;
};
X.grade = (keyMap, ids, ans) => { let ok = 0; const per = ids.map(id => { const q = keyMap[id]; const s = q ? X.gradeOne(q, ans[id]) : 0; ok += s; return s; }); return {ok, n: ids.length, per}; };

// ---------- AES-GCM ----------
X.importKey = async k => crypto.subtle.importKey("raw", X.unb64u(k), "AES-GCM", false, ["decrypt", "encrypt"]);
X.decryptPack = async (pack, k) => { const key = await X.importKey(k); const pt = await crypto.subtle.decrypt({name: "AES-GCM", iv: X.unb64u(pack.iv)}, key, X.unb64u(pack.ct)); return JSON.parse(dec.decode(pt)); };
X.loadPack = async id => { const r = await fetch(`/exam/banks/${encodeURIComponent(id)}.pack.json`); if (!r.ok) throw new Error("pack " + r.status); return r.json(); };

// ---------- UI helpers ----------
X.esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
// Arabic text with Latin symbols, numbers and units: each such run becomes a left-to-right island,
// so "20 mA", "R1 = 1 kΩ" and "Vs·Rx/(R3 + Rx)" keep their order inside a right-to-left sentence.
X.rtlHTML = t => {
  t = String(t ?? "");
  if (!/[\u0600-\u06FF]/.test(t)) return X.esc(t);
  let out = "", last = 0; const re = /[^\u0600-\u06FF\u060C\u061B\u061F]+/g; let m;
  while ((m = re.exec(t))) {
    const seg = m[0]; if (!/[A-Za-z0-9ΩµΔτ]/.test(seg)) continue;
    const lead = seg.match(/^[\s.,:;!?]*/)[0], trail = seg.match(/[\s.,:;!?]*$/)[0], core = seg.slice(lead.length, seg.length - trail.length);
    if (!core) continue;
    out += X.esc(t.slice(last, m.index)) + X.esc(lead) + `<bdi dir="ltr">${X.esc(core)}</bdi>` + X.esc(trail); last = m.index + seg.length;
  }
  return out + X.esc(t.slice(last));
};
X.bi = (a, e) => `<span lang="ar">${a}</span><span lang="en">${e ?? a}</span>`;
X.TYPES = {quiz: ["كويز", "Quiz"], monthly: ["امتحان شهري", "Monthly exam"], final: ["امتحان نهائي", "Final exam"], practice: ["تجريبي", "Practice"]};
X.typeName = t => X.TYPES[t] || [t, t];
X.qr = (text, cell) => { const q = qrcode(0, "M"); q.addData(text, "Byte"); q.make(); return q.createSvgTag({cellSize: cell || 6, margin: 2, scalable: true}); };
X.fmtTime = s => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
X.csv = (rows, name) => { const t = "\ufeff" + rows.map(r => r.map(c => { c = String(c ?? ""); return /[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c; }).join(",")).join("\r\n");
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([t], {type: "text/csv;charset=utf-8"})); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); };

// camera QR scanner: calls onText(text) for each code found; returns a stop() function
X.scanner = async (video, onText) => {
  const st = await navigator.mediaDevices.getUserMedia({video: {facingMode: "environment"}, audio: false});
  video.srcObject = st; video.setAttribute("playsinline", ""); await video.play();
  const c = document.createElement("canvas"), g = c.getContext("2d", {willReadFrequently: true}); let on = true, last = "", lastT = 0;
  const tick = () => { if (!on) return; if (video.readyState >= 2) { const w = Math.min(640, video.videoWidth), h = Math.round(video.videoHeight * w / video.videoWidth); c.width = w; c.height = h; g.drawImage(video, 0, 0, w, h);
    const d = g.getImageData(0, 0, w, h); const code = jsQR(d.data, w, h, {inversionAttempts: "dontInvert"});
    if (code && code.data && (code.data !== last || Date.now() - lastT > 4000)) { last = code.data; lastT = Date.now(); onText(code.data); } }
    requestAnimationFrame(tick); };
  tick();
  return () => { on = false; st.getTracks().forEach(t => t.stop()); video.srcObject = null; };
};

// ---------- fixed practical question (measurements labs) ----------
// p = {v: volts, r: kΩ, photo: bool, tol: %}. Two marked items: the measured resistance and the measured current.
X.RES = [1.2, 1.8, 2, 2.2, 3.3, 4.7, 5.6, 6.8, 8.2, 10];
X.fmtR = r => r >= 1 ? (+r.toFixed(3)) + " kΩ" : Math.round(r * 1000) + " Ω";
X.pracItems = p => p ? [
  {id: "prac-R", ty: "pracR", d: 1, x: 0},
  {id: "prac-I", ty: "pracI", d: 1, x: 0}] : [];
X.pracKey = p => p ? {"prac-R": {id: "prac-R", ty: "num", a: p.r, tol: p.tol || 5}, "prac-I": {id: "prac-I", ty: "num", a: p.v / p.r, tol: p.tol || 5}} : {};
// circuit drawing: source, resistor and ammeter in one loop
X.circuitSVG = (v, r) => `<svg viewBox="0 0 340 200" direction="ltr" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Circuit: ${v} V source, ${X.fmtR(r)} resistor and ammeter in series" style="width:100%;max-width:420px;display:block;margin:6px auto">
<g fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
<path d="M60 40H130M210 40H280V80M280 140V170H60V122M60 98V40"/>
<path d="M130 40l8-14 16 28 16-28 16 28 16-28 8 14"/>
<line x1="42" y1="98" x2="78" y2="98"/><line x1="50" y1="110" x2="70" y2="110" stroke-width="6"/>
<circle cx="280" cy="110" r="28"/></g>
<g font-family="IBM Plex Sans,Arial,sans-serif" font-weight="700" fill="currentColor" text-anchor="middle">
<text x="280" y="119" font-size="26">A</text><text x="170" y="82" font-size="18">R = ${X.fmtR(r)}</text>
<text x="22" y="105" font-size="18" text-anchor="middle" direction="ltr">${v}</text><text x="22" y="125" font-size="16" text-anchor="middle">V</text>
<text x="88" y="94" font-size="16">+</text><text x="88" y="122" font-size="18">−</text></g></svg>`;
X.photoToData = (file, maxW = 900, q = .62) => new Promise((ok, bad) => {
  const img = new Image(), u = URL.createObjectURL(file);
  img.onload = () => { const w = Math.min(maxW, img.naturalWidth), h = Math.round(img.naturalHeight * w / img.naturalWidth), c = document.createElement("canvas"); c.width = w; c.height = h; c.getContext("2d").drawImage(img, 0, 0, w, h); URL.revokeObjectURL(u); ok(c.toDataURL("image/jpeg", q)); };
  img.onerror = bad; img.src = u; });

X.ADMINS = ["mhmdhmazahkut@gmail.com", "mohammad.hamzah@uowasit.edu.iq"];
X.isAdmin = u => !!u && X.ADMINS.includes((u.email || "").toLowerCase());
X.BASE = location.origin;
window.EXAM = X;
})();

/* Shared engine for the advanced engineering labs (motor control, solar, generators, scope, power systems,
   drives, transformer tests, earthing, industrial networks) — University of Wasit EE portal.
   A lab file calls XLAB.run(def) with its drawing, physics and fifteen experiments; this file supplies the page:
   experiment picker, step-by-step guide, patch cords, knobs and buttons, live status, task checklist,
   readings table with theory check, sounds, saving and language switching.
   Designed by Mohammed Hamzah Khudhur. */
(function () {
'use strict';
const $ = id => document.getElementById(id);
const L = () => (document.documentElement.dataset.lang === 'en' ? 1 : 0);
const tx = p => (Array.isArray(p) ? p[L()] : (p == null ? '' : String(p)));
const bi = (a, e) => `<span lang="ar">${a}</span><span lang="en">${e}</span>`;
const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const store = {get: (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }};
const clone = o => JSON.parse(JSON.stringify(o));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const fmt = (v, d) => (typeof v === 'number' ? (isFinite(v) ? v.toFixed(d == null ? 2 : d) : '—') : (v == null ? '—' : tx(v)));

/* ---------------- sound (synthesised, no files) ---------------- */
const SND = (function () {
  let ac = null, on = store.get('mhk-x-snd', true), hums = {};
  const ctx = () => { if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } } if (ac.state === 'suspended') ac.resume(); return ac; };
  function tone(f, d, type, v, f2, delay) {
    const a = ctx(); if (!a || !on) return; const t = a.currentTime + (delay || 0);
    const o = a.createOscillator(), g = a.createGain(); o.type = type || 'sine'; o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
    g.gain.setValueAtTime(v || 0.1, t); g.gain.exponentialRampToValueAtTime(0.0008, t + d); o.connect(g).connect(a.destination); o.start(t); o.stop(t + d + 0.03);
  }
  function noise(d, v, f, q) {
    const a = ctx(); if (!a || !on) return; const n = Math.max(1, Math.floor(a.sampleRate * d)), b = a.createBuffer(1, n, a.sampleRate), x = b.getChannelData(0);
    for (let i = 0; i < n; i++) x[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3);
    const s = a.createBufferSource(), fl = a.createBiquadFilter(), g = a.createGain(); s.buffer = b; fl.type = 'bandpass'; fl.frequency.value = f || 1500; fl.Q.value = q || 0.8;
    g.gain.value = v || 0.2; s.connect(fl).connect(g).connect(a.destination); s.start();
  }
  const P = {
    click: () => tone(2200, 0.025, 'square', 0.05),
    knob: () => tone(3000, 0.012, 'square', 0.025),
    btn: () => { noise(0.02, 0.25, 3000); tone(1400, 0.03, 'square', 0.04); },
    tog: () => { noise(0.035, 0.4, 1800); tone(700, 0.04, 'square', 0.05); },
    plug: () => { noise(0.05, 0.35, 600); tone(260, 0.06, 'sine', 0.12); },
    unplug: () => tone(520, 0.08, 'sine', 0.08, 220),
    ok: () => { tone(880, 0.08, 'sine', 0.1); tone(1320, 0.12, 'sine', 0.1, null, 0.08); },
    done: () => [660, 880, 1100, 1320].forEach((f, i) => tone(f, 0.14, 'sine', 0.09, null, i * 0.09)),
    warn: () => { tone(440, 0.18, 'square', 0.06); tone(330, 0.25, 'square', 0.06, null, 0.18); },
    pop: () => { noise(0.3, 0.9, 300, 0.5); tone(110, 0.25, 'sawtooth', 0.18, 35); },
    relay: () => { noise(0.04, 0.5, 1200, 1.5); tone(120, 0.05, 'square', 0.1); },
    relayoff: () => { noise(0.03, 0.35, 900, 1.5); tone(90, 0.04, 'square', 0.07); },
    breaker: () => { noise(0.06, 0.8, 800, 0.7); tone(180, 0.07, 'square', 0.12); },
    rec: () => tone(1500, 0.07, 'sine', 0.1),
    on: () => tone(420, 0.16, 'sine', 0.1, 840),
    off: () => tone(840, 0.16, 'sine', 0.1, 320),
    beep: () => tone(2000, 0.12, 'square', 0.05)
  };
  /* continuous sounds keyed by name: level 0..1, freq in Hz, waveform */
  function hum(name, lv, f, type) {
    const a = ctx(); if (!a) return; let h = hums[name];
    if (!h) { if (!lv) return; const o = a.createOscillator(), o2 = a.createOscillator(), g = a.createGain(), fl = a.createBiquadFilter();
      o.type = type || 'sawtooth'; o2.type = 'sine'; fl.type = 'lowpass'; fl.frequency.value = 900; g.gain.value = 0;
      o.connect(fl); o2.connect(fl); fl.connect(g).connect(a.destination); o.start(); o2.start(); h = hums[name] = {o, o2, g}; }
    const t = a.currentTime; h.o.frequency.setTargetAtTime(Math.max(20, f || 100), t, 0.08); h.o2.frequency.setTargetAtTime(Math.max(20, (f || 100) * 2), t, 0.08);
    h.g.gain.setTargetAtTime(on ? clamp(lv, 0, 1) * 0.05 : 0, t, 0.1);
  }
  return {play: n => { if (on && P[n]) { try { P[n](); } catch (e) {} } }, hum, tone, noise,
    get on() { return on; }, set on(v) { on = !!v; store.set('mhk-x-snd', on); if (!on) Object.keys(hums).forEach(k => hum(k, 0)); }};
})();

/* ---------------- SVG widgets; every control carries data-c="kind:key[:value]" ---------------- */
const J = {};   // jack registry: id -> {x, y, c}
const AR = /[\u0600-\u06ff]/;
const T = (x, y, s, o) => {
  o = o || {}; const t = tx(s), rtl = !o.ltr && AR.test(t); let a = o.a || 'middle';
  if (rtl && a !== 'middle') a = a === 'start' ? 'end' : 'start';   // keep x as the same edge under right-to-left layout
  const body = esc(rtl ? t.replace(/[A-Za-z0-9|Δφ][A-Za-z0-9 .,:×\/°%²³+\-−~≈=·₁₂|Δφ<>]*[A-Za-z0-9°%²³₁₂|φ]|[A-Za-z0-9]/g, m => '\u2066' + m + '\u2069') : t);
  return `<text x="${x}" y="${y}" font-size="${o.fs || 14}" fill="${o.c || '#1b2b36'}" text-anchor="${a}" font-weight="${o.w || 600}"${o.ff ? ` font-family="${o.ff}"` : ''}${rtl ? ' direction="rtl"' : ''}>${body}</text>`;
};
const UI = {
  T,
  panel(x, y, w, h, title, o) {
    o = o || {};
    return `<g><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${o.r || 12}" fill="${o.fill || '#dfe4e8'}" stroke="${o.st || '#8a99a6'}" stroke-width="2"/>`
      + (title ? `<rect x="${x}" y="${y}" width="${w}" height="30" rx="${o.r || 12}" fill="${o.tf || '#28485c'}"/><rect x="${x}" y="${y + 18}" width="${w}" height="12" fill="${o.tf || '#28485c'}"/>`
        + T(x + w / 2, y + 21, title, {fs: o.tfs || 15, c: '#fff', w: 700}) : '') + '</g>';
  },
  jack(id, x, y, c, label, o) {
    o = o || {}; J[id] = {x, y, c: c || '#c0392b'}; const r = o.r || 11, col = c || '#c0392b';
    return `<g class="xj" data-j="${id}" style="cursor:pointer"><circle cx="${x}" cy="${y}" r="${r + 6}" fill="transparent"/><circle cx="${x}" cy="${y}" r="${r}" fill="${col}" stroke="#222" stroke-width="2"/><circle cx="${x}" cy="${y}" r="${r * 0.45}" fill="#111"/></g>`
      + (label ? T(x + (o.lx || 0), y + (o.ly == null ? r + 16 : o.ly), label, {fs: o.fs || 12, c: o.lc || '#1b2b36'}) : '');
  },
  knob(x, y, r, key, val, min, max, label, o) {
    o = o || {}; const a = -135 + 270 * clamp((val - min) / ((max - min) || 1), 0, 1), rad = (a - 90) * Math.PI / 180;
    let ticks = ''; for (let i = 0; i <= 10; i++) { const ar = (-135 + 27 * i - 90) * Math.PI / 180; ticks += `<line x1="${x + Math.cos(ar) * (r + 4)}" y1="${y + Math.sin(ar) * (r + 4)}" x2="${x + Math.cos(ar) * (r + 9)}" y2="${y + Math.sin(ar) * (r + 9)}" stroke="#333" stroke-width="1.5"/>`; }
    return `<g data-c="knob:${key}" style="cursor:ns-resize">${ticks}<circle cx="${x}" cy="${y}" r="${r}" fill="${o.fill || '#2b2f33'}" stroke="#111" stroke-width="2"/><circle cx="${x}" cy="${y}" r="${r * 0.72}" fill="${o.fill2 || '#3d4349'}"/>`
      + `<line x1="${x}" y1="${y}" x2="${x + Math.cos(rad) * r * 0.85}" y2="${y + Math.sin(rad) * r * 0.85}" stroke="${o.pc || '#fff'}" stroke-width="4" stroke-linecap="round"/></g>`
      + (label ? T(x, y + r + 26, label, {fs: o.fs || 12}) : '')
      + (o.arrows === false ? '' : UI.arrows(x + r + 22, y, key));
  },
  arrows(x, y, key) {
    return `<g data-c="inc:${key}" style="cursor:pointer"><rect x="${x - 11}" y="${y - 24}" width="22" height="20" rx="4" fill="#33414c"/><path d="M${x - 6} ${y - 9}l6-8 6 8z" fill="#fff"/></g>`
      + `<g data-c="dec:${key}" style="cursor:pointer"><rect x="${x - 11}" y="${y + 4}" width="22" height="20" rx="4" fill="#33414c"/><path d="M${x - 6} ${y + 9}l6 8 6-8z" fill="#fff"/></g>`;
  },
  push(x, y, r, key, col, label, down, o) {
    o = o || {}; const d = down ? 3 : 0;
    return `<g data-c="${o.cmd || 'push:' + key}" style="cursor:pointer"><circle cx="${x}" cy="${y}" r="${r + 8}" fill="#2a2f34" stroke="#111" stroke-width="2"/><circle cx="${x}" cy="${y + d}" r="${r}" fill="${col}" stroke="rgba(0,0,0,.45)" stroke-width="3"/>`
      + `<circle cx="${x - r * 0.3}" cy="${y - r * 0.3 + d}" r="${r * 0.25}" fill="rgba(255,255,255,.35)"/>${o.sym ? T(x, y + 6 + d, o.sym, {fs: r * 0.8, c: '#fff', w: 800}) : ''}</g>`
      + (label ? T(x, y + r + 26, label, {fs: o.fs || 13, w: 700}) : '');
  },
  btn(x, y, w, h, cmd, label, o) {
    o = o || {};
    return `<g data-c="${cmd}" style="cursor:pointer"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${o.r || 7}" fill="${o.on ? (o.onf || '#1f7a4d') : (o.fill || '#33414c')}" stroke="${o.st || '#111'}" stroke-width="1.5"/>`
      + T(x + w / 2, y + h / 2 + (o.fs || 13) * 0.36, label, {fs: o.fs || 13, c: o.c || '#fff', w: 700}) + '</g>';
  },
  lever(x, y, key, on, label, o) {   // rotary/toggle switch, 0/1
    o = o || {}; const a = on ? 40 : -40, rad = (a - 90) * Math.PI / 180;
    return `<g data-c="tog:${key}" style="cursor:pointer"><rect x="${x - 34}" y="${y - 34}" width="68" height="68" rx="10" fill="#2a2f34" stroke="#111"/>`
      + T(x - 22, y - 18, o.l0 || '0', {fs: 11, c: '#ddd'}) + T(x + 22, y - 18, o.l1 || '1', {fs: 11, c: '#ddd'})
      + `<circle cx="${x}" cy="${y + 4}" r="20" fill="#555b61"/><line x1="${x}" y1="${y + 4}" x2="${x + Math.cos(rad) * 24}" y2="${y + 4 + Math.sin(rad) * 24}" stroke="${o.col || '#e7b416'}" stroke-width="9" stroke-linecap="round"/></g>`
      + (label ? T(x, y + 56, label, {fs: o.fs || 12, w: 700, c: o.lc}) : '');
  },
  breaker(x, y, w, h, key, on, label, o) {   // MCB/MCCB with handle
    o = o || {};
    return `<g data-c="tog:${key}" style="cursor:pointer"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="#f4f5f2" stroke="#7d868c" stroke-width="2"/>`
      + `<rect x="${x + w / 2 - 16}" y="${y + h * 0.28}" width="32" height="${h * 0.44}" rx="5" fill="#2c3238"/>`
      + `<rect x="${x + w / 2 - 13}" y="${on ? y + h * 0.3 : y + h * 0.5}" width="26" height="${h * 0.2}" rx="4" fill="${on ? '#1f9d55' : '#c0392b'}"/>`
      + T(x + w / 2, y + 18, label, {fs: 13, w: 800}) + T(x + w / 2, y + h - 10, on ? 'ON' : (o.trip ? 'TRIP' : 'OFF'), {fs: 12, c: on ? '#1f7a4d' : '#a2261b', w: 800}) + '</g>';
  },
  lamp(x, y, r, col, on, label, o) {
    o = o || {};
    return `<g>${on ? `<circle cx="${x}" cy="${y}" r="${r + 14}" fill="${col}" opacity=".28"/>` : ''}<circle cx="${x}" cy="${y}" r="${r + 6}" fill="#2a2f34"/><circle cx="${x}" cy="${y}" r="${r}" fill="${on ? col : '#4b4f53'}" stroke="rgba(0,0,0,.4)" stroke-width="2"/>`
      + (on ? `<circle cx="${x - r * 0.3}" cy="${y - r * 0.3}" r="${r * 0.3}" fill="rgba(255,255,255,.6)"/>` : '') + '</g>'
      + (label ? T(x, y + r + (o.ly || 24), label, {fs: o.fs || 12, w: 700}) : '');
  },
  seg(x, y, w, h, txt, col, o) {   // digital display
    o = o || {}; const fs = o.fs || h * 0.62;
    return `<g><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="${o.bg || '#0b0f0c'}" stroke="#000" stroke-width="2"/>`
      + `<text x="${x + w - 10}" y="${y + h / 2 + fs * 0.36}" font-size="${fs}" fill="${col || '#ff4630'}" text-anchor="end" font-family="ui-monospace,Consolas,monospace" font-weight="700">${esc(txt)}</text>`
      + (o.unit ? `<text x="${x + w + 6}" y="${y + h / 2 + 6}" font-size="15" fill="${o.uc || '#1b2b36'}" font-weight="700">${esc(o.unit)}</text>` : '')
      + (o.label ? T(x + w / 2, y - 7, o.label, {fs: 12, w: 700, c: o.lc}) : '') + '</g>';
  },
  gauge(x, y, r, v, min, max, unit, label, o) {   // analogue meter, 100° arc
    o = o || {}; const f = clamp((v - min) / ((max - min) || 1), -0.03, 1.03), a = (-50 + 100 * f - 90) * Math.PI / 180;
    let ticks = ''; const n = o.n || 10;
    for (let i = 0; i <= n; i++) { const ar = (-50 + 100 * i / n - 90) * Math.PI / 180, big = i % (o.major || 2) === 0;
      ticks += `<line x1="${x + Math.cos(ar) * r * 0.78}" y1="${y + Math.sin(ar) * r * 0.78}" x2="${x + Math.cos(ar) * r * (big ? 0.92 : 0.86)}" y2="${y + Math.sin(ar) * r * (big ? 0.92 : 0.86)}" stroke="#222" stroke-width="${big ? 2 : 1}"/>`;
      if (big) ticks += `<text x="${x + Math.cos(ar) * r * 0.66}" y="${y + Math.sin(ar) * r * 0.66 + 4}" font-size="${r * 0.13}" text-anchor="middle" fill="#222">${+(min + (max - min) * i / n).toFixed(1)}</text>`; }
    return `<g><rect x="${x - r}" y="${y - r * 1.02}" width="${2 * r}" height="${r * 1.32}" rx="8" fill="#f7f3e8" stroke="#333" stroke-width="2"/>${ticks}`
      + `<line x1="${x}" y1="${y + r * 0.12}" x2="${x + Math.cos(a) * r * 0.9}" y2="${y + Math.sin(a) * r * 0.9}" stroke="#c0392b" stroke-width="2.5"/><circle cx="${x}" cy="${y + r * 0.12}" r="5" fill="#222"/>`
      + T(x, y + r * 0.02, unit, {fs: r * 0.16, w: 800}) + '</g>' + (label ? T(x, y + r * 0.5, label, {fs: o.fs || 12, w: 700}) : '');
  },
  bar(x, y, w, h, f, col, o) {
    o = o || {};
    return `<g><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="${o.bg || '#1c2a33'}" stroke="#000"/><rect x="${x}" y="${o.vert ? y + h * (1 - clamp(f, 0, 1)) : y}" width="${o.vert ? w : w * clamp(f, 0, 1)}" height="${o.vert ? h * clamp(f, 0, 1) : h}" rx="4" fill="${col}"/></g>`;
  }
};

/* ---------------- graph helper: nets from pairs ---------------- */
function nets(pairs) {
  const p = {}; const f = a => { if (p[a] == null) p[a] = a; while (p[a] !== a) { p[a] = p[p[a]]; a = p[a]; } return a; };
  pairs.forEach(([a, b]) => { const x = f(a), y = f(b); if (x !== y) p[x] = y; });
  return {find: f, same: (a, b) => f(a) === f(b)};
}

/* ---------------- guide-step helpers for lab files ---------------- */
const G = {
  w: (a, b, jl) => ({t: [`وصّل ${jl ? jl(a)[0] : a} ← ${jl ? jl(b)[0] : b}`, `Connect ${jl ? jl(a)[1] : a} → ${jl ? jl(b)[1] : b}`], a: S => { if (!S.cords.some(c => (c[0] === a && c[1] === b) || (c[0] === b && c[1] === a))) S.cords.push([a, b]); }, hl: [a, b], snd: 'plug'}),
  set: (t, obj, hl) => ({t, a: S => Object.assign(S, clone(obj)), hl, snd: 'tog'}),
  press: (t, key, ms) => ({t, a: (S, X) => X.pulse(key, ms || 350), hl: ['c:' + key], snd: 'btn'}),
  do: (t, f, hl, snd) => ({t, a: f, hl, snd: snd || 'tog'}),
  wait: (t, cond, hl) => ({t, wait: cond, hl}),
  rec: (t, hl) => ({t, rec: 1, hl, snd: 'rec'}),
  reset: () => ({t: ['ابدأ من لوحة فارغة: أطفئ كل شيء وارفع الأسلاك', 'Start from a clean bench: everything off and no cords'], a: (S, X) => X.reset(), snd: 'unplug'})
};

/* ---------------- the page ---------------- */
function run(lab) {
  const KEY = 'mhk-x-' + lab.id;
  const fresh = () => Object.assign({cords: []}, clone(lab.init()));
  let S = fresh(), R = {}, E = lab.exps[0], rows = {}, pend = null, sel = -1, gi = 0, gsnap = [], HL = [], hlUntil = 0, done = {}, lastDraw = 0, dirty = true, saveT = 0, allOk = false;
  const pulses = []; let speed = 1;
  const svg = $('xpanel');
  svg.setAttribute('viewBox', `0 0 ${lab.vb[0]} ${lab.vb[1]}`);
  const saved = store.get(KEY, null);
  const qe = new URLSearchParams(location.search).get('e');
  if (saved) { if (saved.S) S = Object.assign(fresh(), saved.S); rows = saved.rows || {}; done = saved.done || {}; }
  E = lab.exps.find(e => e.id === qe) || lab.exps.find(e => saved && e.id === saved.e) || lab.exps[0];
  if (qe && saved && saved.e !== qe) { S = fresh(); }

  const X = {   // handle given to lab code
    get S() { return S; }, get R() { return R; }, get E() { return E; }, SND, UI, J, nets, tx, L,
    pulse(key, ms) { S[key] = true; pulses.push({key, t: performance.now() + (ms || 350)}); },
    reset() { const keep = {}; (lab.keep || []).forEach(k => { keep[k] = S[k]; }); S = Object.assign(fresh(), keep); if (lab.onReset) lab.onReset(S, X); if (E.setup) E.setup(S, X); },
    connected(a, b) { return allNet().same(a, b); },
    changed: () => changed(),
    rows: () => rows[E.id] || [],
    say: (t) => { $('xnote2').textContent = tx(t); }
  };
  function allNet() { return nets(S.cords.concat(lab.fixed ? lab.fixed(S, R) : [])); }
  function save() { clearTimeout(saveT); saveT = setTimeout(() => store.set(KEY, {S, rows, done, e: E.id}), 300); }

  /* -------- static + dynamic layers -------- */
  function renderStatic() {
    Object.keys(J).forEach(k => delete J[k]);
    svg.innerHTML = `<defs><filter id="xglow"><feGaussianBlur stdDeviation="4"/></filter></defs><g id="xst">${lab.stat(S, X)}</g><g id="xdy"></g><g id="xcd"></g><g id="xhl"></g>`;
  }
  const PAL = ['#e74c3c', '#2d7be0', '#1b1b1b', '#f39c12', '#16a085', '#8e44ad', '#d35400', '#2c3e50'];
  function cordPath(a, b) {
    const p = J[a], q = J[b]; if (!p || !q) return '';
    const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy), sag = Math.min(140, 30 + d * 0.22);
    return `M${p.x} ${p.y} C${p.x + dx * 0.25} ${p.y + dy * 0.25 + sag} ${q.x - dx * 0.25} ${q.y - dy * 0.25 + sag} ${q.x} ${q.y}`;
  }
  function draw() {
    $('xdy') && ($('xdy').innerHTML = lab.dyn(S, R, X));
    let c = '';
    S.cords.forEach((w, i) => {
      const d = cordPath(w[0], w[1]); if (!d) return; const col = (lab.cordColor && lab.cordColor(w, i)) || PAL[i % PAL.length];
      c += `<path d="${d}" fill="none" stroke="rgba(0,0,0,.35)" stroke-width="9" stroke-linecap="round"/><path class="xcord${i === sel ? ' sel' : ''}" data-i="${i}" d="${d}" fill="none" stroke="${col}" stroke-width="6" stroke-linecap="round" style="cursor:pointer"/>`
        + `<circle cx="${J[w[0]].x}" cy="${J[w[0]].y}" r="7" fill="${col}"/><circle cx="${J[w[1]].x}" cy="${J[w[1]].y}" r="7" fill="${col}"/>`;
    });
    if (pend && J[pend]) c += `<circle cx="${J[pend].x}" cy="${J[pend].y}" r="20" fill="none" stroke="#38d6ff" stroke-width="4"><animate attributeName="r" values="16;24;16" dur="1s" repeatCount="indefinite"/></circle>`;
    $('xcd').innerHTML = c;
    let h = '';
    if (performance.now() < hlUntil) HL.forEach(k => {
      if (k.startsWith('c:')) { const el = svg.querySelector(`[data-c$=":${k.slice(2)}"]`) || svg.querySelector(`[data-c^="${k.slice(2)}"]`); if (el) { try { const b = el.getBBox(); h += `<rect x="${b.x - 8}" y="${b.y - 8}" width="${b.width + 16}" height="${b.height + 16}" rx="10" fill="none" stroke="#ffd21f" stroke-width="5"/>`; } catch (e) {} } }
      else if (J[k]) h += `<circle cx="${J[k].x}" cy="${J[k].y}" r="22" fill="none" stroke="#ffd21f" stroke-width="5"/>`;
    });
    $('xhl').innerHTML = h;
  }
  function chips() {
    const cs = lab.chips ? lab.chips(S, R, X) : [];
    $('xstat').innerHTML = cs.map(c => `<span class="chip${c.bad ? ' bad' : c.ok ? ' okc' : ''}">${esc(tx(c.t))}</span>`).join('');
  }
  /* -------- checklist: cords of the experiment, then behaviour goals -------- */
  function jl(id) { return lab.jl ? lab.jl(id) : [id, id]; }
  function checklist() {
    const N = allNet(), items = [];
    (E.w || []).forEach(([a, b]) => items.push({t: [`${jl(a)[0]} ↔ ${jl(b)[0]}`, `${jl(a)[1]} ↔ ${jl(b)[1]}`], ok: N.same(a, b), w: 1}));
    const dk = done[E.id] || (done[E.id] = {});
    (E.chk || []).forEach((c, i) => { let ok = false; try { ok = !!c.ok(S, R, X); } catch (e) {} if (ok && c.sticky !== false) dk[i] = 1; items.push({t: c.t, ok: ok || !!dk[i]}); });
    $('xchk').innerHTML = items.map(it => `<li class="${it.ok ? 'ok' : ''}">${it.ok ? '✅' : '⬜'} ${esc(tx(it.t))}</li>`).join('');
    const n = items.filter(i => i.ok).length; $('xprog').textContent = items.length ? `${n}/${items.length}` : '';
    const all = items.length > 0 && n === items.length; if (all && !allOk) SND.play('done'); allOk = all;
  }
  /* -------- readings table -------- */
  function cellTh(c, v, th) {
    if (th == null) return ['', ''];
    if (typeof th === 'number' && typeof v === 'number') {
      const tol = c.tol != null ? c.tol : (E.tol != null ? E.tol : 0.05), ta = c.ta || 0, err = Math.abs(v - th) <= tol * Math.abs(th) + ta;
      const pct = th ? Math.abs(v - th) / Math.abs(th) * 100 : 0; return [fmt(th, c.d), err ? '✅' : `❌ ${pct.toFixed(0)}%`];
    }
    return [tx(th), tx(th) === tx(v) ? '✅' : '❌'];
  }
  function table() {
    const cols = E.cols || [], rs = rows[E.id] || [];
    if (!cols.length) { $('xtab').innerHTML = `<tr><td>${esc(tx(['لا توجد قراءات رقمية في هذه التجربة؛ تابع مهام التحقق.', 'No numeric readings in this experiment; follow the task list.']))}</td></tr>`; return; }
    let h = '<tr><th>#</th>';
    cols.forEach(c => { h += `<th>${esc(tx(c.h))}${c.u ? ' (' + esc(c.u) + ')' : ''}</th>`; if (c.th) h += `<th>${esc(tx(['النظري', 'Theory']))}</th><th></th>`; });
    h += '</tr>';
    rs.forEach((r, i) => { h += `<tr><td>${i + 1}</td>`; cols.forEach((c, k) => { h += `<td>${esc(fmt(r[k][0], c.d))}</td>`; if (c.th) { const [t, m] = cellTh(c, r[k][0], r[k][1]); h += `<td>${esc(t)}</td><td>${m}</td>`; } }); h += '</tr>'; });
    $('xtab').innerHTML = h;
  }
  function record() {
    const cols = E.cols || []; if (!cols.length) return;
    const r = cols.map(c => { let v = null, th = null; try { v = c.v(S, R, X); } catch (e) {} try { th = c.th ? c.th(S, R, X) : null; } catch (e) {} return [v, th]; });
    (rows[E.id] = rows[E.id] || []).push(r); SND.play('rec'); table(); save();
    if (window.XLABR) try { window.XLABR.onRecord(rows[E.id].length); } catch (e) {}
  }
  /* -------- experiment info + guide -------- */
  function steps() { return typeof E.g === 'function' ? E.g(G, jl) : (E.g || [G.reset()].concat((E.w || []).map(([a, b]) => G.w(a, b, jl)))); }
  function info() {
    $('xaim').innerHTML = E.aim ? `<b>🎯 ${esc(tx(['الهدف', 'Aim']))}:</b> ${esc(tx(E.aim))}` : '';
    $('xnote').innerHTML = esc(tx(E.note || ''));
    $('xnote2').textContent = '';
  }
  function guide() {
    const st = steps(), n = st.length;
    $('xstepn').textContent = `${Math.min(gi + 1, n)} / ${n}`;
    $('xstep').textContent = gi >= n ? tx(['انتهت التجربة ✅ — راجع الجدول ومهام التحقق', 'Experiment finished ✅ — review the table and tasks']) : tx(st[gi].t);
    $('xgprog').style.width = (100 * gi / n) + '%';
    $('xprev').disabled = gi === 0; $('xnext').disabled = gi >= n;
  }
  function gNext() {
    const st = steps(); if (gi >= st.length) return; const s = st[gi];
    if (s.wait && !s.wait(S, R, X)) { $('xnote2').textContent = tx(['⏳ انتظر حتى يتحقق الشرط ثم اضغط التالي', '⏳ Wait for the condition, then press Next']); SND.play('warn'); HL = s.hl || []; hlUntil = performance.now() + 2500; return; }
    gsnap.push({S: clone(S), rows: clone(rows)});
    if (s.a) s.a(S, X); if (s.rec) record(); if (s.snd) SND.play(s.snd);
    HL = s.hl || []; hlUntil = performance.now() + 2600; gi++; $('xnote2').textContent = ''; changed(); guide();
  }
  function gPrev() { if (!gi) return; const z = gsnap.pop(); S = z.S; rows = z.rows; gi--; HL = []; changed(); table(); guide(); }

  function selectExp(id, keep) {
    E = lab.exps.find(e => e.id === id) || lab.exps[0]; gi = 0; gsnap = []; allOk = false;
    if (!keep) X.reset();
    history.replaceState(null, '', location.pathname + '?e=' + E.id);
    if (window.XLABR) try { window.XLABR.onExp(); } catch (e) {}
    info(); guide(); table(); changed();
  }
  function auto() {
    X.reset(); S.cords = (E.w || []).map(w => w.slice()); if (E.set) Object.assign(S, clone(E.set)); SND.play('plug'); changed();
  }
  async function preview(cb) {
    const keepS = clone(S), rc = R ? Object.assign({}, R) : null;   // shallow: R may hold Sets and Maps that a JSON clone would break
    try { X.reset(); S.cords = (E.w || []).map(w => w.slice()); if (E.set) Object.assign(S, clone(E.set)); if (lab.solve) R = lab.solve(S, R, 0, X) || R; draw(); return await cb(); }
    finally { S = keepS; if (R && rc) { Object.keys(R).forEach(k => delete R[k]); Object.assign(R, rc); } changed(); draw(); }
  }
  function changed() { if (lab.solve) R = lab.solve(S, R, 0, X) || R; dirty = true; chips(); checklist(); save(); }

  /* -------- pointer handling -------- */
  let drag = null;
  const gv = k => k.split('.').reduce((o, q) => (o == null ? o : o[q]), S);
  const sv = (k, v) => { const ps = k.split('.'), last = ps.pop(); const o = ps.reduce((a, q) => (a[q] == null ? (a[q] = {}) : a[q]), S); o[last] = v; };
  function lim(k) { return (lab.lims && lab.lims[k]) || {min: 0, max: 100, step: 1}; }
  function setVal(k, v) { const l = lim(k); v = clamp(Math.round(v / l.step) * l.step, l.min, l.max); v = +v.toFixed(6); if (v !== gv(k)) { sv(k, v); SND.play('knob'); if (lab.onSet) lab.onSet(S, k, X); changed(); } }
  function control(cmd, down) {
    const [kind, key, val] = cmd.split(':');
    if (kind === 'push') { if (down) { sv(key, true); SND.play('btn'); } else sv(key, false); changed(); return; }
    if (!down) return;
    if (kind === 'tog') { sv(key, !gv(key)); SND.play(lab.togSnd ? lab.togSnd(key, gv(key)) : 'tog'); if (lab.onSet) lab.onSet(S, key, X); changed(); }
    else if (kind === 'set') { sv(key, isNaN(+val) ? val : +val); SND.play('tog'); if (lab.onSet) lab.onSet(S, key, X); changed(); }
    else if (kind === 'cyc') { const vs = val.split(','), i = vs.indexOf(String(gv(key))), nv = vs[(i + 1) % vs.length]; sv(key, isNaN(+nv) ? nv : +nv); SND.play('tog'); if (lab.onSet) lab.onSet(S, key, X); changed(); }
    else if (kind === 'inc' || kind === 'dec') setVal(key, (gv(key) || 0) + (kind === 'inc' ? 1 : -1) * lim(key).step);
    else if (kind === 'act' && lab.act) { lab.act(key, S, X, val); changed(); }
  }
  svg.addEventListener('pointerdown', ev => {
    const t = ev.target, jk = t.closest('[data-j]'), cc = t.closest('[data-c]'), cd = t.closest('.xcord');
    if (jk) {
      const id = jk.dataset.j; ev.preventDefault();
      if (!pend) { pend = id; sel = -1; SND.play('click'); }
      else if (pend === id) pend = null;
      else {
        const a = pend, b = id; pend = null;
        if (!S.cords.some(c => (c[0] === a && c[1] === b) || (c[0] === b && c[1] === a))) {
          S.cords.push([a, b]); SND.play('plug');
          if ((E.w || []).some(([p, q]) => (p === a && q === b) || (p === b && q === a))) setTimeout(() => SND.play('ok'), 120);
          if (lab.onWire) { const m = lab.onWire(S, a, b, X); if (m) { $('xnote2').textContent = tx(m); SND.play('warn'); } }
        }
        changed();
      }
      $('xdel').hidden = sel < 0; dirty = true; return;
    }
    if (cd) { sel = +cd.dataset.i; $('xdel').hidden = false; dirty = true; SND.play('click'); return; }
    if (cc) {
      ev.preventDefault(); const cmd = cc.dataset.c;
      if (cmd.startsWith('knob:')) { const k = cmd.slice(5); drag = {k, y: ev.clientY, v: gv(k) || 0, sc: (lim(k).max - lim(k).min) / 220}; try { svg.setPointerCapture(ev.pointerId); } catch (e) {} return; }
      control(cmd, true); if (cmd.startsWith('push:')) { drag = {push: cmd}; try { svg.setPointerCapture(ev.pointerId); } catch (e) {} }
      return;
    }
    if (pend) { pend = null; dirty = true; }
  });
  svg.addEventListener('pointermove', ev => { if (drag && drag.k) { const r = svg.getBoundingClientRect(), k = lab.vb[1] / r.height; setVal(drag.k, drag.v + (drag.y - ev.clientY) * k * drag.sc); } });
  const up = () => { if (drag && drag.push) control(drag.push, false); drag = null; };
  svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', up);
  svg.addEventListener('wheel', ev => { const cc = ev.target.closest('[data-c^="knob:"]'); if (!cc) return; ev.preventDefault(); const k = cc.dataset.c.slice(5); setVal(k, (gv(k) || 0) + (ev.deltaY < 0 ? 1 : -1) * lim(k).step); }, {passive: false});
  svg.addEventListener('dblclick', ev => { const cd = ev.target.closest('.xcord'); if (cd) { S.cords.splice(+cd.dataset.i, 1); sel = -1; $('xdel').hidden = true; SND.play('unplug'); changed(); } });

  /* -------- buttons -------- */
  $('xexp').innerHTML = lab.exps.map((e, i) => `<option value="${e.id}">${i + 1}. ${esc(tx(e.t))}</option>`).join('');
  $('xexp').value = E.id;
  if ((!saved || saved.e !== E.id) && E.setup) { try { E.setup(S, X); } catch (e) {} }
  $('xexp').onchange = () => selectExp($('xexp').value);
  $('xauto').onclick = auto;
  $('xclear').onclick = () => { S.cords = []; sel = -1; pend = null; $('xdel').hidden = true; SND.play('unplug'); changed(); };
  $('xreset').onclick = () => { X.reset(); gi = 0; gsnap = []; guide(); SND.play('off'); changed(); };
  $('xdel').onclick = () => { if (sel >= 0) { S.cords.splice(sel, 1); sel = -1; $('xdel').hidden = true; SND.play('unplug'); changed(); } };
  const sndBtn = () => { $('xsnd').textContent = SND.on ? '🔊' : '🔇'; };
  $('xsnd').onclick = () => { SND.on = !SND.on; sndBtn(); }; sndBtn();
  let zoom = 1; const applyZoom = () => { svg.style.width = (100 * zoom) + '%'; };
  $('xzin').onclick = () => { zoom = Math.min(2.4, zoom + 0.2); applyZoom(); };
  $('xzout').onclick = () => { zoom = Math.max(1, zoom - 0.2); applyZoom(); };
  $('xrec').onclick = record;
  $('xrst').onclick = () => { rows[E.id] = []; table(); save(); if (window.XLABR) window.XLABR.onClear(); };
  if ($('xshot')) $('xshot').onclick = () => { if (window.XLABR) { window.XLABR.snap(); SND.play('rec'); } };
  if ($('xrep')) $('xrep').onclick = () => { if (window.XLABR) window.XLABR.dialog(); };
  $('xcsv').onclick = () => {
    if (window.XLABR) { window.XLABR.excel(); return; }
    const cols = E.cols || []; if (!cols.length) return;
    const head = ['#'].concat(...cols.map(c => c.th ? [tx(c.h) + (c.u ? ` (${c.u})` : ''), tx(['النظري', 'Theory'])] : [tx(c.h) + (c.u ? ` (${c.u})` : '')]));
    const lines = [head.join(',')].concat((rows[E.id] || []).map((r, i) => [i + 1].concat(...cols.map((c, k) => c.th ? [fmt(r[k][0], c.d), fmt(r[k][1], c.d)] : [fmt(r[k][0], c.d)])).join(',')));
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + lines.join('\n')], {type: 'text/csv'})); a.download = `${lab.id}-${E.id}.csv`; a.click();
  };
  $('xprev').onclick = gPrev; $('xnext').onclick = gNext;

  /* -------- time loop -------- */
  let last = performance.now(), lastChk = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    for (let i = pulses.length - 1; i >= 0; i--) if (now >= pulses[i].t) { S[pulses[i].key] = false; pulses.splice(i, 1); dirty = true; }
    if (lab.tick) { const sub = (lab.sub || 1) * speed; for (let k = 0; k < sub; k++) R = lab.tick(S, R, dt / (lab.sub || 1), X) || R; dirty = true; }
    if (dirty && now - lastDraw > 45) { draw(); lastDraw = now; dirty = false; }
    if (now - lastChk > 250) { chips(); checklist(); lastChk = now; if (lab.tick) save(); }
    if (now > hlUntil && HL.length) { HL = []; dirty = true; }
    requestAnimationFrame(frame);
  }
  function renderAll() { renderStatic(); $('xexp').innerHTML = lab.exps.map((e, i) => `<option value="${e.id}">${i + 1}. ${esc(tx(e.t))}</option>`).join(''); $('xexp').value = E.id; info(); guide(); table(); changed(); draw(); }
  new MutationObserver(renderAll).observe(document.documentElement, {attributes: true, attributeFilter: ['data-lang']});
  renderAll(); requestAnimationFrame(frame);
  window.XLAB.cur = {preview, get speed() { return speed; }, set speed(v) { speed = Math.max(1, v | 0); },get S() { return S; }, set S(v) { S = v; changed(); }, get R() { return R; }, get E() { return E; }, selectExp, auto, gNext, gPrev, record, get rows() { return rows; }, get gi() { return gi; }, steps, X, lab, J, checklist: () => { checklist(); return [...document.querySelectorAll('#xchk li')].map(l => l.className === 'ok'); }};
}

window.XLAB = {run, UI, SND, G, nets, tx, bi, esc, clamp, fmt, store, J};
})();

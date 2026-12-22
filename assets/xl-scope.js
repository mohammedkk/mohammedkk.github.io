/* Oscilloscope and signal generator lab — University of Wasit EE portal (advanced labs series, lab 5).
   A two-channel digital oscilloscope (V/div, position, AC/DC/GND coupling, ×1/×10 probes with a compensation trimmer,
   time/div, trigger source/level/slope/mode, XY, maths, cursors, automatic measurements, autoset), a function
   generator (sine, square, triangle, ramp; frequency, amplitude, offset, duty), a second sine generator for Lissajous
   figures, and a circuit board: divider, RC low-pass, RC high-pass, series RLC and a half-wave rectifier with filter.
   Circuit waveforms are integrated in the time domain to periodic steady state (exponential and trapezoidal steps,
   piecewise-linear diode), so square-wave responses, ringing and ripple are the real ones.
   Designed by Mohammed Hamzah Khudhur. */
(function () {
'use strict';
const {UI, G, nets, clamp} = window.XLAB;
const T = UI.T;
const VDIV = [0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10];
const TDIV = [1e-6, 2e-6, 5e-6, 1e-5, 2e-5, 5e-5, 1e-4, 2e-4, 5e-4, 1e-3, 2e-3, 5e-3, 1e-2, 2e-2, 5e-2, 0.1];
const RC = 1000 * 100e-9, RLC = {R: 100, L: 10e-3, C: 100e-9}, REC = {R: 1000, C: 100e-6, Rd: 5, Vd: 0.7};
const fmtV = v => (Math.abs(v) >= 1 ? v.toFixed(2) + ' V' : (v * 1000).toFixed(0) + ' mV');
const fmtT = t => (t >= 1 ? t.toFixed(2) + ' s' : t >= 1e-3 ? (t * 1e3).toFixed(t >= 1e-2 ? 1 : 2) + ' ms' : (t * 1e6).toFixed(t >= 1e-5 ? 1 : 2) + ' µs');
const fmtF = f => (f >= 1e6 ? (f / 1e6).toFixed(3) + ' MHz' : f >= 1e3 ? (f / 1e3).toFixed(3) + ' kHz' : f.toFixed(2) + ' Hz');

function ch0() { return {on: true, vi: 8, pos: 0, cpl: 'DC', px: 1, pr: 1}; }
function init() {
  return {c1: ch0(), c2: Object.assign(ch0(), {pos: -2}), ti: 9, hpos: 0, tsrc: 1, tlvl: 0, tslope: '+', tmode: 'AUTO', run: true, xy: false, math: false, cur: 'off', ca: -2, cb: 2, comp: 1.0,
    fg: {on: false, wave: 'sin', fm: 1.0, dec: 3, amp: 4, off: 0, duty: 50}, fg2: {on: false, fm: 1.0, dec: 3, amp: 4}, ecap: true};
}
function jl(id) {
  const m = {'FG.o': ['خرج المولد 1', 'Generator 1 output'], 'FG.g': ['أرضي المولد 1', 'Generator 1 ground'], 'FG2.o': ['خرج المولد 2', 'Generator 2 output'], 'FG2.g': ['أرضي المولد 2', 'Generator 2 ground'],
    CH1: ['مجس CH1', 'CH1 probe'], CH2: ['مجس CH2', 'CH2 probe'], 'CH1.g': ['ملقط أرضي CH1', 'CH1 ground clip'], 'CH2.g': ['ملقط أرضي CH2', 'CH2 ground clip'], CAL: ['مخرج المعايرة 1 kHz', '1 kHz calibrator'],
    'A.in': ['مقسّم الجهد: دخل', 'Divider: in'], 'A.out': ['مقسّم الجهد: خرج', 'Divider: out'], 'B.in': ['RC منخفض: دخل', 'RC low-pass: in'], 'B.out': ['RC منخفض: خرج (على C)', 'RC low-pass: out (across C)'],
    'C.in': ['RC عالٍ: دخل', 'RC high-pass: in'], 'C.out': ['RC عالٍ: خرج (على R)', 'RC high-pass: out (across R)'], 'D.in': ['RLC: دخل', 'RLC: in'], 'D.vr': ['RLC: جهد R', 'RLC: V across R'], 'D.vc': ['RLC: جهد C', 'RLC: V across C'],
    'E.in': ['المقوّم: دخل', 'Rectifier: in'], 'E.out': ['المقوّم: خرج', 'Rectifier: out']};
  if (m[id]) return m[id]; if (id.startsWith('GND')) return ['الأرضي المشترك', 'common ground']; return [id, id];
}

/* ---------------- sources and circuits, periodic steady state ---------------- */
const f1 = S => S.fg.fm * Math.pow(10, S.fg.dec), f2 = S => S.fg2.fm * Math.pow(10, S.fg2.dec);
function srcWave(S, which, x) {   // x = phase 0..1
  if (which === 'fg') {
    const g = S.fg; if (!g.on) return 0; const A = g.amp / 2;
    let y; if (g.wave === 'sin') y = Math.sin(2 * Math.PI * x); else if (g.wave === 'sq') y = x < g.duty / 100 ? 1 : -1; else if (g.wave === 'tri') y = x < 0.5 ? -1 + 4 * x : 3 - 4 * x; else y = -1 + 2 * x;
    return A * y + g.off;
  }
  if (which === 'fg2') return S.fg2.on ? S.fg2.amp / 2 * Math.sin(2 * Math.PI * x) : 0;
  if (which === 'cal') return x < 0.5 ? 5 : 0;
  return 0;
}
const cache = {};
function periodic(S, key, which, circ) {
  const f = which === 'fg' ? f1(S) : which === 'fg2' ? f2(S) : which === 'cal' ? 1000 : 50, Tp = 1 / f;
  const sig = JSON.stringify([which, circ, which === 'fg' ? S.fg : which === 'fg2' ? S.fg2 : 0, circ === 'E' ? S.ecap : 0, circ === 'cal' ? S.comp : 0]);
  if (cache[key] && cache[key].sig === sig) return cache[key];
  const M = clamp(Math.round(Tp / 2e-6), 512, 8192), dt = Tp / M, x = new Float64Array(M);
  for (let k = 0; k < M; k++) x[k] = srcWave(S, which, k / M);
  let y = new Float64Array(M);
  if (!circ || circ === 'src') y = x;
  else if (circ === 'A') for (let k = 0; k < M; k++) y[k] = x[k] * 0.5;
  else {
    let tau = circ === 'D' ? 2 * Math.PI * Math.sqrt(RLC.L * RLC.C) * 10 : circ === 'E' ? (S.ecap ? REC.R * REC.C : 1e-6) : circ === 'cal' ? 5e-5 : RC;
    const P = clamp(Math.ceil(6 * tau / Tp) + 2, 2, Math.ceil(80000 / M));
    let vc = 0, il = 0, lp = 0;
    const e = Math.exp(-dt / (circ === 'cal' ? 5e-5 : RC));
    for (let p = 0; p < P; p++) for (let k = 0; k < M; k++) {
      const vin = x[k], vin1 = x[(k + 1) % M];
      if (circ === 'B' || circ === 'C') { vc = vin1 + (vc - vin) * e - (vin1 - vin) * (1 - e) * (RC / dt); if (p === P - 1) y[(k + 1) % M] = circ === 'B' ? vc : vin1 - vc; }
      else if (circ === 'cal') { lp = vin1 + (lp - vin1) * e; if (p === P - 1) y[(k + 1) % M] = lp + S.comp * (vin1 - lp); }
      else if (circ === 'D') {
        const {R, L, C} = RLC, a = dt / (2 * L), b = dt / (2 * C);
        // trapezoidal: [1 + aR, a; -b, 1] [i', v'] = [i - aR i - a v + a(vin + vin1), v + b i]
        const r1 = il - a * R * il - a * vc + a * (vin + vin1), r2 = vc + b * il;
        const det = (1 + a * R) * 1 + a * b; const ni = (r1 - a * r2) / det, nv = (r2 + b * ni);
        il = ni; vc = nv; if (p === P - 1) { y[(k + 1) % M] = il; }
      } else if (circ === 'E') {
        const {R, C, Rd, Vd} = REC;
        if (!S.ecap) { vc = Math.max(0, vin1 - Vd) * R / (R + Rd); }
        else { const cd = C / dt; let nv = (cd * vc + (vin1 - Vd) / Rd) / (cd + 1 / Rd + 1 / R); if (vin1 - nv - Vd <= 0) nv = cd * vc / (cd + 1 / R); vc = nv; }
        if (p === P - 1) y[(k + 1) % M] = vc;
      }
    }
    if (circ === 'D') { const yr = new Float64Array(M), yc = new Float64Array(M); /* recompute both node waves from current */ let q = 0; let mean = 0; for (let k = 0; k < M; k++) { yr[k] = y[k] * RLC.R; } // V across C from integral of i
      for (let k = 0; k < M; k++) { q += y[k] * dt; yc[k] = q / RLC.C; mean += yc[k]; } mean /= M; for (let k = 0; k < M; k++) yc[k] -= mean;
      cache[key] = {sig, Tp, M, y: yr, yc, f}; return cache[key]; }
  }
  cache[key] = {sig, Tp, M, y, f}; return cache[key];
}
function nodeWave(S, N, ch) {   // returns {w (periodic) | null, hum}
  const probe = ch === 1 ? 'CH1' : 'CH2';
  const nodes = ['FG.o', 'FG2.o', 'CAL', 'A.out', 'A.in', 'B.out', 'B.in', 'C.out', 'C.in', 'D.vr', 'D.vc', 'D.in', 'E.out', 'E.in'];
  const hit = nodes.find(n => N.same(n, probe));
  if (!hit) return null;
  // the probe's ground clip must be on a ground (a generator's ⏚ or the board ground), or the reading means nothing
  if (!['FG.g', 'FG2.g', 'GND.a'].some(g => N.same(probe + '.g', g))) return null;
  if (hit === 'FG.o') return {p: periodic(S, 'fg', 'fg', 'src')};
  if (hit === 'FG2.o') return {p: periodic(S, 'fg2', 'fg2', 'src')};
  if (hit === 'CAL') return {p: periodic(S, 'cal', 'cal', 'cal'), cal: 1};
  const c = hit[0], feed = N.same(c + '.in', 'FG.o') ? 'fg' : N.same(c + '.in', 'FG2.o') ? 'fg2' : null;
  if (!feed) return null;
  // the board circuit needs a return path: its ground joined to that generator's ground (directly, or through an earthed probe clip)
  if (!['FG' + (feed === 'fg2' ? '2' : '') + '.g', 'CH1.g', 'CH2.g'].some(g => N.same('GND.a', g))) return null;
  if (hit.endsWith('.in')) return {p: periodic(S, feed, feed, 'src')};
  const pw = periodic(S, feed + c, feed, c);
  if (hit === 'D.vc') return {p: {Tp: pw.Tp, M: pw.M, y: pw.yc, f: pw.f}};
  return {p: pw};
}
const at = (p, t) => { const u = ((t / p.Tp) % 1 + 1) % 1 * p.M, k = Math.floor(u), fr = u - k; return p.y[k % p.M] * (1 - fr) + p.y[(k + 1) % p.M] * fr; };
function chanFn(S, R, ch) {
  const c = ch === 1 ? S.c1 : S.c2, nw = R['n' + ch];
  const k = c.px / c.pr;   // scope probe setting ÷ actual probe attenuation
  if (c.cpl === 'GND' || !c.on) return {f: () => 0, p: null, k};
  if (!nw) return {f: t => (0.02 * Math.sin(2 * Math.PI * 50 * t) + 0.004 * Math.sin(2 * Math.PI * 150 * t + 1)) * k, p: null, k, open: true};
  const p = nw.p; let mean = 0; if (c.cpl === 'AC') { for (let i = 0; i < p.M; i++) mean += p.y[i]; mean /= p.M; }
  return {f: t => (at(p, t) - mean) * k, p, k, mean};
}
function measure(p, k, mean) {
  if (!p) return null; let mx = -1e9, mn = 1e9, s = 0, s2 = 0;
  for (let i = 0; i < p.M; i++) { const v = (p.y[i] - (mean || 0)) * k; mx = Math.max(mx, v); mn = Math.min(mn, v); s += v; s2 += v * v; }
  const avg = s / p.M, mid = (mx + mn) / 2; let hi = 0; for (let i = 0; i < p.M; i++) if ((p.y[i] - (mean || 0)) * k > mid) hi++;
  // rise time 10–90 % on the first rising edge
  let rise = null; const l10 = mn + 0.1 * (mx - mn), l90 = mn + 0.9 * (mx - mn);
  if (mx - mn > 1e-6) { let i0 = -1; for (let i = 0; i < 2 * p.M; i++) { const v = (p.y[i % p.M] - (mean || 0)) * k, vp = (p.y[(i - 1 + p.M) % p.M] - (mean || 0)) * k; if (i0 < 0 && vp < l10 && v >= l10) i0 = i; if (i0 >= 0 && vp < l90 && v >= l90) { rise = (i - i0) * p.Tp / p.M; break; } } }
  return {vpp: mx - mn, max: mx, min: mn, avg, rms: Math.sqrt(s2 / p.M), f: p.f, T: p.Tp, duty: 100 * hi / p.M, rise};
}
function phase(pa, pb) {   // phase of b relative to a, degrees, from the fundamental
  if (!pa || !pb || Math.abs(pa.f - pb.f) > 1e-6 * pa.f) return null;
  const fund = p => { let re = 0, im = 0; for (let i = 0; i < p.M; i++) { const a = 2 * Math.PI * i / p.M; re += p.y[i] * Math.cos(a); im += p.y[i] * Math.sin(a); } return Math.atan2(re, im); };
  let d = (fund(pb) - fund(pa)) * 180 / Math.PI; d = ((d + 180) % 360 + 360) % 360 - 180; return d;
}

/* ---------------- drawing ---------------- */
const SC = {x: 40, y: 70, w: 800, h: 640, dv: 80};
function stat() {
  let s = `<rect width="2000" height="1320" fill="#122634"/>`;
  s += UI.panel(20, 20, 1240, 770, ['راسم الإشارة الرقمي ذو القناتين', 'Two-channel digital oscilloscope'], {fill: '#d4d9de'});
  s += `<rect x="${SC.x - 8}" y="${SC.y - 8}" width="${SC.w + 16}" height="${SC.h + 16}" rx="10" fill="#111"/>`;
  s += UI.jack('CH1', 900, 768, '#f1c40f', 'CH1', {ly: -18}) + UI.jack('CH1.g', 950, 768, '#111', '⏚', {ly: -18}) + UI.jack('CH2', 1040, 768, '#38d6ff', 'CH2', {ly: -18}) + UI.jack('CH2.g', 1090, 768, '#111', '⏚', {ly: -18}) + UI.jack('CAL', 1190, 768, '#bbb', 'CAL 1 kHz', {ly: -18});
  s += UI.panel(1280, 20, 700, 450, ['مولد الإشارات 1 (دوال)', 'Function generator 1']);
  s += UI.jack('FG.o', 1880, 420, '#d63a2f', 'OUTPUT', {ly: -18}) + UI.jack('FG.g', 1940, 420, '#111', '⏚', {ly: -18});
  s += UI.panel(1280, 490, 700, 300, ['مولد الإشارات 2 (جيبي)', 'Generator 2 (sine)']);
  s += UI.jack('FG2.o', 1880, 745, '#d63a2f', 'OUTPUT', {ly: -18}) + UI.jack('FG2.g', 1940, 745, '#111', '⏚', {ly: -18});
  /* board */
  s += UI.panel(20, 810, 1960, 500, ['لوحة الدوائر', 'Circuit board'], {fill: '#2c6e49', st: '#1b4d32', tf: '#1b4d32'});
  const box = (x, w, t) => `<rect x="${x}" y="850" width="${w}" height="390" rx="10" fill="#357a54" stroke="#b9e4c9" stroke-width="1.5"/>` + T(x + w / 2, 880, t, {fs: 15, c: '#fff', w: 800});
  const res = (x, y, v, l) => `<rect x="${x - 34}" y="${y - 11}" width="68" height="22" rx="6" fill="#e3c99b" stroke="#333"/>` + T(x, y + 30, l, {fs: 12, c: '#fff'});
  const cap = (x, y, l) => `<line x1="${x - 18}" y1="${y - 6}" x2="${x + 18}" y2="${y - 6}" stroke="#fff" stroke-width="4"/><line x1="${x - 18}" y1="${y + 6}" x2="${x + 18}" y2="${y + 6}" stroke="#fff" stroke-width="4"/>` + T(x + 50, y + 5, l, {fs: 12, c: '#fff'});
  const wire = d => `<path d="${d}" stroke="#fff" stroke-width="2.5" fill="none"/>`;
  const gnd = (x, y) => `<path d="M${x - 14} ${y} h28 M${x - 9} ${y + 6} h18 M${x - 4} ${y + 12} h8" stroke="#fff" stroke-width="2.5"/>`;
  /* A divider */
  s += box(40, 280, ['مقسّم جهد 1k / 1k', 'Divider 1k / 1k']) + wire('M90 940 h90 M180 940 v30 M180 1030 v40 M180 1130 v60 M180 1100 h80');
  s += `<rect x="169" y="970" width="22" height="60" rx="6" fill="#e3c99b" stroke="#333"/><rect x="169" y="1070" width="22" height="60" rx="6" fill="#e3c99b" stroke="#333"/>` + T(130, 1005, '1 kΩ', {fs: 12, c: '#fff'}) + T(130, 1105, '1 kΩ', {fs: 12, c: '#fff'}) + gnd(180, 1195);
  s += UI.jack('A.in', 80, 940, '#d63a2f', 'IN', {lc: '#fff'}) + UI.jack('A.out', 270, 1100, '#f39c12', 'OUT', {lc: '#fff'});
  /* B low-pass */
  s += box(340, 320, ['RC منخفض التمرير', 'RC low-pass']) + res(470, 960, 0, 'R = 1 kΩ') + wire('M390 960 h46 M504 960 h80 M584 960 v40 M584 1030 v130') + cap(584, 1015, 'C = 100 nF') + gnd(584, 1165);
  s += UI.jack('B.in', 380, 960, '#d63a2f', 'IN', {lc: '#fff'}) + UI.jack('B.out', 620, 960, '#f39c12', 'OUT', {lc: '#fff'}) + wire('M584 960 h24');
  /* C high-pass */
  s += box(680, 320, ['RC عالي التمرير', 'RC high-pass']) + `<line x1="794" y1="942" x2="794" y2="978" stroke="#fff" stroke-width="4"/><line x1="806" y1="942" x2="806" y2="978" stroke="#fff" stroke-width="4"/>` + wire('M730 960 h64 M806 960 h118 M924 960 v40 M924 1080 v80') + `<rect x="913" y="1000" width="22" height="80" rx="6" fill="#e3c99b" stroke="#333"/>` + T(965, 1045, 'R = 1 kΩ', {fs: 12, c: '#fff'}) + T(800, 1000, 'C = 100 nF', {fs: 12, c: '#fff'}) + gnd(924, 1165);
  s += UI.jack('C.in', 720, 960, '#d63a2f', 'IN', {lc: '#fff'}) + UI.jack('C.out', 960, 960, '#f39c12', 'OUT', {lc: '#fff'}) + wire('M924 960 h24');
  /* D RLC */
  s += box(1020, 460, ['دائرة RLC توالي', 'Series RLC']) + T(1250, 905, 'R = 100 Ω · L = 10 mH · C = 100 nF', {fs: 12, c: '#dff'});
  s += wire('M1070 960 h140 M1290 960 h54 M1356 960 h44 M1400 960 v60 M1400 1100 v60') + `<path d="M1210 960 q10 -20 20 0 q10 -20 20 0 q10 -20 20 0 q10 -20 20 0" stroke="#fff" stroke-width="3" fill="none"/>` + T(1250, 940, 'L', {fs: 13, c: '#fff'});
  s += `<line x1="1344" y1="942" x2="1344" y2="978" stroke="#fff" stroke-width="4"/><line x1="1356" y1="942" x2="1356" y2="978" stroke="#fff" stroke-width="4"/>` + T(1350, 930, 'C', {fs: 13, c: '#fff'}) + `<rect x="1389" y="1020" width="22" height="80" rx="6" fill="#e3c99b" stroke="#333"/>` + T(1440, 1065, 'R', {fs: 13, c: '#fff'}) + gnd(1400, 1165) 
  s += `<rect x="1110" y="949" width="60" height="22" rx="6" fill="#e3c99b" opacity="0"/>`;
  s += UI.jack('D.in', 1060, 960, '#d63a2f', 'IN', {lc: '#fff'}) + UI.jack('D.vc', 1330, 1060, '#f39c12', 'Vc', {lc: '#fff'}) + UI.jack('D.vr', 1440, 1020, '#f39c12', 'VR', {lc: '#fff', ly: -16}) + wire('M1330 1048 v-88 h14');
  /* E rectifier */
  s += box(1500, 460, ['مقوّم نصف موجة مع مرشح', 'Half-wave rectifier and filter']) + wire('M1550 960 h60 M1650 960 h150 M1800 960 v60 M1800 1100 v60 M1700 960 v80 M1700 1052 v108') + `<line x1="1680" y1="1040" x2="1720" y2="1040" stroke="#fff" stroke-width="4"/><path d="M1680 1056 q20 -8 40 0" stroke="#fff" stroke-width="4" fill="none"/>` + T(1655, 1052, '100 µF', {fs: 11, c: '#fff', a: 'end'});
  s += `<path d="M1612 946 v28 l30 -14z M1642 946 v28" stroke="#fff" fill="#fff" stroke-width="3"/>` + T(1627, 935, 'D', {fs: 13, c: '#fff'}) + `<rect x="1789" y="1020" width="22" height="80" rx="6" fill="#e3c99b" stroke="#333"/>` + T(1840, 1065, '1 kΩ', {fs: 12, c: '#fff'}) + gnd(1800, 1165) + gnd(1700, 1165);
  s += UI.jack('E.in', 1540, 960, '#d63a2f', 'IN', {lc: '#fff'}) + UI.jack('E.out', 1900, 960, '#f39c12', 'OUT', {lc: '#fff'}) + wire('M1800 960 h88');
  /* ground bus */
  s += `<rect x="40" y="1255" width="1920" height="10" rx="5" fill="#111"/>`;
  ['a', 'b', 'c', 'd', 'e', 'f'].forEach((q, i) => { s += UI.jack('GND.' + q, 200 + i * 300, 1260, '#111', ['أرضي', 'GND'], {lc: '#fff', ly: -16}); });
  return s;
}
function dyn(S, R) {
  let s = '';
  const sc = R.screen || {};
  /* screen */
  s += `<rect x="${SC.x}" y="${SC.y}" width="${SC.w}" height="${SC.h}" fill="#07160f"/>`;
  for (let i = 1; i < 10; i++) s += `<line x1="${SC.x + i * SC.dv}" y1="${SC.y}" x2="${SC.x + i * SC.dv}" y2="${SC.y + SC.h}" stroke="#1c3a2a" stroke-width="${i === 5 ? 1.6 : 1}"/>`;
  for (let i = 1; i < 8; i++) s += `<line x1="${SC.x}" y1="${SC.y + i * SC.dv}" x2="${SC.x + SC.w}" y2="${SC.y + i * SC.dv}" stroke="#1c3a2a" stroke-width="${i === 4 ? 1.6 : 1}"/>`;
  (sc.paths || []).forEach(p => { s += `<path d="${p.d}" fill="none" stroke="${p.c}" stroke-width="2.2"/>`; });
  /* ground markers and trigger */
  [[S.c1, '#f1c40f', '1'], [S.c2, '#38d6ff', '2']].forEach(([c, col, n]) => { if (c.on && !S.xy) { const y = SC.y + SC.h / 2 - c.pos * SC.dv; if (y > SC.y && y < SC.y + SC.h) s += `<path d="M${SC.x - 2} ${y} l-14 -8 v16z" fill="${col}"/>` + `<text x="${SC.x - 24}" y="${y + 5}" font-size="12" fill="#111" font-weight="800">${n}</text>`; } });
  if (!S.xy) { const tc = S.tsrc === 1 ? S.c1 : S.c2, ty = SC.y + SC.h / 2 - (S.tlvl / VDIV[tc.vi] + tc.pos) * SC.dv; if (ty > SC.y && ty < SC.y + SC.h) s += `<path d="M${SC.x + SC.w + 2} ${ty} l14 -8 v16z" fill="#ff8c1a"/>`; s += `<path d="M${SC.x + SC.w / 2 - S.hpos * SC.dv} ${SC.y + 2} l-8 -12 h16z" fill="#ff8c1a"/>`; }
  /* cursors */
  if (S.cur === 't' && !S.xy) [S.ca, S.cb].forEach(c => { const x = SC.x + SC.w / 2 + c * SC.dv; s += `<line x1="${x}" y1="${SC.y}" x2="${x}" y2="${SC.y + SC.h}" stroke="#ff6bd6" stroke-dasharray="6 4" stroke-width="1.5"/>`; });
  if (S.cur === 'v' && !S.xy) [S.ca, S.cb].forEach(c => { const y = SC.y + SC.h / 2 - c * SC.dv; s += `<line x1="${SC.x}" y1="${y}" x2="${SC.x + SC.w}" y2="${y}" stroke="#ff6bd6" stroke-dasharray="6 4" stroke-width="1.5"/>`; });
  /* header and status */
  const hd = `${S.c1.on ? `CH1 ${fmtV(VDIV[S.c1.vi])}/div ${S.c1.cpl} ×${S.c1.px}` : ''}   ${S.c2.on ? `CH2 ${fmtV(VDIV[S.c2.vi])}/div ${S.c2.cpl} ×${S.c2.px}` : ''}`;
  s += `<text x="${SC.x + 6}" y="${SC.y + 20}" font-size="14" fill="#cfe" font-family="ui-monospace,monospace">${hd}</text>`;
  s += `<text x="${SC.x + SC.w - 6}" y="${SC.y + 20}" font-size="14" fill="#cfe" font-family="ui-monospace,monospace" text-anchor="end">${S.xy ? 'XY' : `${fmtT(TDIV[S.ti])}/div`}  ${S.run ? (sc.trig ? "Trig'd" : (S.tmode === 'NORM' ? 'Wait' : 'Auto')) : 'STOP'}</text>`;
  s += `<text x="${SC.x + SC.w - 6}" y="${SC.y + SC.h - 10}" font-size="13" fill="#ff8c1a" font-family="ui-monospace,monospace" text-anchor="end">T: CH${S.tsrc} ${S.tslope === '+' ? '↑' : '↓'} ${fmtV(S.tlvl)} ${S.tmode}</text>`;
  /* measurement readout */
  const ms = R.meas || {}, line = (m, col, n) => (m ? `<text x="${SC.x}" y="${n === 1 ? 742 : 768}" font-size="15" fill="${col}" font-family="ui-monospace,monospace" font-weight="700">CH${n}: Vpp ${fmtV(m.vpp)}  Vrms ${fmtV(m.rms)}  Vavg ${fmtV(m.avg)}  f ${fmtF(m.f)}  ${S.c1 ? `duty ${m.duty.toFixed(1)}%` : ''}${m.rise ? `  tr ${fmtT(m.rise)}` : ''}</text>` : '');
  s += line(ms.m1, '#8a6d00', 1) + line(ms.m2, '#0b6a86', 2);
  if (ms.ph != null) s += `<text x="${SC.x + SC.w}" y="768" font-size="15" fill="#6c2a80" font-family="ui-monospace,monospace" font-weight="700" text-anchor="end">φ(CH2−CH1) ${ms.ph.toFixed(1)}°</text>`;
  if (S.cur !== 'off' && !S.xy) { const dv = (S.cb - S.ca); const txt = S.cur === 't' ? `ΔT ${fmtT(Math.abs(dv) * TDIV[S.ti])}  1/ΔT ${fmtF(1 / Math.max(1e-12, Math.abs(dv) * TDIV[S.ti]))}` : `ΔV ${fmtV(Math.abs(dv) * VDIV[S.c1.vi])} (CH1)`; s += `<rect x="${SC.x + 8}" y="${SC.y + 30}" width="330" height="26" rx="5" fill="rgba(255,107,214,.15)"/><text x="${SC.x + 14}" y="${SC.y + 49}" font-size="14" fill="#ff6bd6" font-family="ui-monospace,monospace">${txt}</text>`; }
  /* vertical controls */
  [[S.c1, 'c1', 880, '#f1c40f', 'CH1'], [S.c2, 'c2', 1070, '#38d6ff', 'CH2']].forEach(([c, k, x, col, n]) => {
    s += `<rect x="${x - 10}" y="60" width="180" height="420" rx="10" fill="#c3c9cf" stroke="${col}" stroke-width="3"/>` + T(x + 80, 84, n, {fs: 16, w: 800});
    s += UI.knob(x + 60, 145, 30, k + '.vi', c.vi, 0, VDIV.length - 1, `${fmtV(VDIV[c.vi])}/div`, {fs: 12});
    s += UI.knob(x + 60, 265, 22, k + '.pos', c.pos, -4, 4, [`موضع ${c.pos}`, `position ${c.pos}`], {fs: 11});
    s += UI.btn(x, 330, 75, 30, `cyc:${k}.cpl:DC,AC,GND`, c.cpl, {fs: 13}) + UI.btn(x + 85, 330, 75, 30, `cyc:${k}.px:1,10`, `×${c.px}`, {fs: 13}) + UI.btn(x, 370, 160, 30, `tog:${k}.on`, c.on ? ['القناة تعمل', 'channel ON'] : ['القناة مطفأة', 'channel OFF'], {fs: 12, on: c.on});
    s += UI.btn(x, 410, 160, 30, `cyc:${k}.pr:1,10`, [`المجس ×${c.pr}`, `probe ×${c.pr}`], {fs: 12, fill: '#5b4a2e'}) + T(x + 80, 462, ['مفتاح على المجس', 'switch on the probe'], {fs: 10, c: '#555'});
  });
  /* horizontal + trigger + functions */
  s += `<rect x="870" y="490" width="370" height="230" rx="10" fill="#c3c9cf" stroke="#ff8c1a" stroke-width="2"/>`;
  s += UI.knob(930, 545, 28, 'ti', S.ti, 0, TDIV.length - 1, `${fmtT(TDIV[S.ti])}/div`, {fs: 12}) + UI.knob(1050, 545, 20, 'hpos', S.hpos, -5, 5, ['أفقي', 'H pos'], {fs: 11}) + UI.knob(1170, 545, 20, 'tlvl', S.tlvl, -20, 20, ['مستوى القدح', 'trig level'], {fs: 11});
  s += UI.btn(880, 615, 80, 28, 'cyc:tsrc:1,2', `T: CH${S.tsrc}`, {fs: 12}) + UI.btn(970, 615, 60, 28, "cyc:tslope:+,-", S.tslope === '+' ? '↑' : '↓', {fs: 14}) + UI.btn(1040, 615, 90, 28, 'cyc:tmode:AUTO,NORM,SINGLE', S.tmode, {fs: 12}) + UI.btn(1140, 615, 90, 28, 'tog:run', S.run ? 'RUN' : 'STOP', {fs: 12, on: S.run, fill: '#a2261b'});
  s += UI.btn(880, 655, 80, 28, 'act:autoset', 'AUTO', {fs: 12, fill: '#2d6fd6'}) + UI.btn(970, 655, 60, 28, 'tog:xy', 'XY', {fs: 12, on: S.xy}) + UI.btn(1040, 655, 90, 28, 'cyc:cur:off,t,v', S.cur === 'off' ? ['مؤشرات', 'Cursors'] : S.cur === 't' ? 'Cur ΔT' : 'Cur ΔV', {fs: 12, on: S.cur !== 'off'}) + UI.btn(1140, 655, 90, 28, 'tog:math', 'MATH +', {fs: 12, on: S.math});
  s += UI.arrows(905, 700, 'ca') + T(945, 705, ['مؤشر 1', 'C1'], {fs: 11}) + UI.arrows(1010, 700, 'cb') + T(1050, 705, ['مؤشر 2', 'C2'], {fs: 11});
  s += UI.knob(1225, 735, 13, 'comp', S.comp, 0.6, 1.4, null, {arrows: false}) + T(1205, 740, ['معايرة المجس', 'probe comp'], {fs: 10, a: 'end'});
  /* generator 1 */
  const g = S.fg;
  s += `<rect x="1300" y="60" width="440" height="110" rx="10" fill="#0d2b3a"/>`;
  s += `<text x="1720" y="105" font-size="34" fill="#4cd964" text-anchor="end" font-family="ui-monospace,monospace" font-weight="700">${fmtF(f1(S))}</text>`;
  s += `<text x="1320" y="150" font-size="18" fill="#8fd3ff" font-family="ui-monospace,monospace">${g.amp.toFixed(2)} Vpp  off ${g.off.toFixed(2)} V  ${g.wave === 'sq' ? 'duty ' + g.duty + '%' : ''}</text>`;
  [['sin', '∿'], ['sq', '⊓⊔'], ['tri', '⋀'], ['ramp', '⊿']].forEach(([w, l], i) => { s += UI.btn(1300 + i * 110, 185, 100, 34, `set:fg.wave:${w}`, l, {on: g.wave === w, fs: 16}); });
  s += UI.knob(1340, 290, 28, 'fg.fm', g.fm, 1, 9.99, ['التردد', 'frequency'], {fs: 11});
  ['1', '10', '100', '1k', '10k', '100k'].forEach((l, i) => { s += UI.btn(1430 + (i % 3) * 62, 250 + Math.floor(i / 3) * 40, 56, 32, `set:fg.dec:${i}`, '×' + l, {on: g.dec === i, fs: 11}); });
  s += UI.knob(1660, 290, 26, 'fg.amp', g.amp, 0, 20, ['السعة Vpp', 'amplitude'], {fs: 11}) + UI.knob(1800, 290, 22, 'fg.off', g.off, -5, 5, ['الإزاحة', 'offset'], {fs: 11}) + UI.knob(1910, 290, 20, 'fg.duty', g.duty, 10, 90, ['دورة العمل', 'duty'], {fs: 11});
  s += UI.btn(1760, 60, 200, 44, 'tog:fg.on', g.on ? ['المخرج يعمل', 'OUTPUT ON'] : ['المخرج مطفأ', 'OUTPUT OFF'], {on: g.on, fs: 14});
  /* generator 2 */
  const h = S.fg2;
  s += `<rect x="1300" y="530" width="340" height="70" rx="10" fill="#0d2b3a"/><text x="1620" y="577" font-size="30" fill="#4cd964" text-anchor="end" font-family="ui-monospace,monospace" font-weight="700">${fmtF(f2(S))}</text>`;
  s += UI.knob(1340, 680, 26, 'fg2.fm', h.fm, 1, 9.99, ['التردد', 'frequency'], {fs: 11});
  ['1', '10', '100', '1k'].forEach((l, i) => { s += UI.btn(1420 + (i % 2) * 62, 640 + Math.floor(i / 2) * 40, 56, 32, `set:fg2.dec:${i}`, '×' + l, {on: h.dec === i, fs: 11}); });
  s += UI.knob(1610, 680, 24, 'fg2.amp', h.amp, 0, 20, ['السعة Vpp', 'amplitude'], {fs: 11}) + UI.btn(1680, 530, 200, 40, 'tog:fg2.on', h.on ? ['المخرج يعمل', 'OUTPUT ON'] : ['المخرج مطفأ', 'OUTPUT OFF'], {on: h.on, fs: 13});
  /* rectifier capacitor switch */
  s += UI.btn(1640, 1180, 200, 34, 'tog:ecap', S.ecap ? ['C = 100 µF موصول', 'C = 100 µF in'] : ['بلا مكثف', 'no capacitor'], {on: S.ecap, fs: 12});
  return s;
}

/* ---------------- physics and screen ---------------- */
function tick(S, R, dt, X) {
  if (!R || R.clock == null) R = {clock: 0};
  R.clock += dt;
  const N = nets(S.cords.concat(GB));
  R.n1 = nodeWave(S, N, 1); R.n2 = nodeWave(S, N, 2);
  const A = chanFn(S, R, 1), B = chanFn(S, R, 2);
  R.meas = {m1: S.c1.on && S.c1.cpl !== 'GND' ? measure(A.p, A.k, A.mean) : null, m2: S.c2.on && S.c2.cpl !== 'GND' ? measure(B.p, B.k, B.mean) : null, ph: (A.p && B.p) ? phase(A.p, B.p) : null};
  if (!S.run) return R;
  if (R.frozen && S.tmode === 'SINGLE') return R;
  const yv = (v, c) => SC.y + SC.h / 2 - (v / VDIV[c.vi] + c.pos) * SC.dv;
  const clipY = y => clamp(y, SC.y - 4, SC.y + SC.h + 4);
  const paths = [];
  if (S.xy) {
    const Tw = Math.max(A.p ? A.p.Tp : 0.02, B.p ? B.p.Tp : 0.02) * 6, t0 = R.clock * 0.0;
    let d = ''; for (let i = 0; i <= 1500; i++) { const t = t0 + Tw * i / 1500, x = SC.x + SC.w / 2 + (A.f(t) / VDIV[S.c1.vi] + S.c1.pos) * SC.dv, y = yv(B.f(t), S.c2); d += (i ? 'L' : 'M') + clamp(x, SC.x, SC.x + SC.w).toFixed(1) + ' ' + clipY(y).toFixed(1); }
    paths.push({d, c: '#7dff9a'});
    R.screen = {paths, trig: true}; return R;
  }
  const td = TDIV[S.ti], win = 10 * td, src = S.tsrc === 1 ? A : B;
  let t0 = null, trig = false;
  if (src.p) {
    const p = src.p, lv = S.tlvl, M = p.M; let best = null;
    for (let k = 0; k < M; k++) { const a = (p.y[k] - (src.mean || 0)) * src.k, b = (p.y[(k + 1) % M] - (src.mean || 0)) * src.k; if (S.tslope === '+' ? (a < lv && b >= lv) : (a > lv && b <= lv)) { best = (k + (lv - a) / ((b - a) || 1)) * p.Tp / M; break; } }
    if (best != null) { const n = Math.floor(R.clock * 0.5 / p.Tp); t0 = n * p.Tp + best - win / 2 - S.hpos * td; trig = true; }
  }
  if (!trig) { if (S.tmode === 'AUTO') t0 = R.clock * 0.37; else { if (R.screen && R.screen.paths) { R.screen.trig = false; return R; } t0 = 0; } }
  [[A, S.c1, '#f1c40f'], [B, S.c2, '#38d6ff']].forEach(([ch, c, col]) => {
    if (!c.on) return; let d = '';
    for (let i = 0; i <= 600; i++) { const t = t0 + win * i / 600, y = yv(ch.f(t), c); d += (i ? 'L' : 'M') + (SC.x + SC.w * i / 600).toFixed(1) + ' ' + clipY(y).toFixed(1); }
    paths.push({d, c: col});
  });
  if (S.math && S.c1.on && S.c2.on) { let d = ''; for (let i = 0; i <= 600; i++) { const t = t0 + win * i / 600, y = SC.y + SC.h / 2 - ((A.f(t) + B.f(t)) / VDIV[S.c1.vi]) * SC.dv; d += (i ? 'L' : 'M') + (SC.x + SC.w * i / 600).toFixed(1) + ' ' + clipY(y).toFixed(1); } paths.push({d, c: '#e056fd'}); }
  R.screen = {paths, trig};
  if (S.tmode === 'SINGLE' && trig) R.frozen = true;
  return R;
}
const GB = ['b', 'c', 'd', 'e', 'f'].map(q => ['GND.a', 'GND.' + q]);
function autoset(S, R) {
  ['c1', 'c2'].forEach((k, i) => { const m = R.meas && R.meas['m' + (i + 1)]; const c = S[k]; if (!m) return; c.on = true; const need = Math.max(m.vpp, 0.004) / 5; c.vi = VDIV.findIndex(v => v >= need); if (c.vi < 0) c.vi = VDIV.length - 1; c.pos = 0; });
  const m = R.meas && (R.meas.m1 || R.meas.m2); if (m) { const need = m.T * 2.5 / 10; S.ti = TDIV.findIndex(v => v >= need); if (S.ti < 0) S.ti = TDIV.length - 1; S.tlvl = +(m.avg).toFixed(2); S.tsrc = R.meas.m1 ? 1 : 2; }
  S.tmode = 'AUTO'; S.run = true; S.hpos = 0; R.frozen = false;
}
function chips(S, R) {
  const c = [];
  const z = R.n1, w = R.n2;
  c.push(z ? {t: [`CH1 متصل: ${fmtF(z.p.f)}`, `CH1 connected: ${fmtF(z.p.f)}`], ok: 1} : {t: ['CH1 غير متصل بإشارة (يلتقط ضجيج 50 Hz)', 'CH1 has no signal (picks up 50 Hz hum)']});
  const Ng = nets(S.cords.concat(GB)), clipOff = ch => Ng.same('CH' + ch, 'CH' + ch) && S.cords.some(c => c.includes('CH' + ch)) && !['FG.g', 'FG2.g', 'GND.a'].some(g => Ng.same('CH' + ch + '.g', g));
  [1, 2].forEach(ch => { if (clipOff(ch)) c.push({t: [`ملقط أرضي CH${ch} غير موصول بأرضي: صِله بأرضي المولد أو أرضي اللوحة.`, `CH${ch} ground clip is not on a ground: clip it to the generator or board ground.`], bad: 1}); });
  if (S.cords.some(c => /^[A-E]\.in$/.test(c[0]) || /^[A-E]\.in$/.test(c[1])) && !['FG.g', 'FG2.g', 'CH1.g', 'CH2.g'].some(g => Ng.same('GND.a', g))) c.push({t: ['أرضي اللوحة غير موصول بأرضي المولد: لا يوجد مسار عودة، فالدائرة لا تعمل.', 'The board ground is not joined to the generator ground: no return path, so the circuit does not work.'], bad: 1});
  c.push(w ? {t: [`CH2 متصل: ${fmtF(w.p.f)}`, `CH2 connected: ${fmtF(w.p.f)}`], ok: 1} : {t: ['CH2 غير متصل', 'CH2 not connected']});
  if (S.c1.px !== S.c1.pr) c.push({t: ['CH1: إعداد المجس في الجهاز لا يطابق مفتاح المجس، القراءة خاطئة ×10', 'CH1: scope probe setting does not match the probe switch, readings off ×10'], bad: 1});
  if (S.c2.px !== S.c2.pr) c.push({t: ['CH2: إعداد المجس لا يطابق مفتاح المجس', 'CH2: probe setting does not match the probe switch'], bad: 1});
  if (R.screen && !R.screen.trig && !S.xy) c.push({t: ['غير مقدوح: اضبط مستوى القدح داخل مدى الإشارة', 'Not triggered: set the trigger level inside the signal'], bad: 1});
  return c;
}

/* ---------------- experiments ---------------- */
const W = s => s.trim().split(/\s+/).map(p => p.split('>'));
const set = (t, o, hl) => G.do(t, S => { Object.keys(o).forEach(k => { const ps = k.split('.'); if (ps.length === 2) S[ps[0]][ps[1]] = o[k]; else S[k] = o[k]; }); }, hl, 'tog');
const AUTO = G.do(['اضغط AUTO (الضبط التلقائي)', 'Press AUTO (autoset)'], (S, X) => autoset(S, X.R), ['c:act:autoset'], 'btn');
const steps = (w, extra) => [G.reset()].concat(w.map(([a, b]) => G.w(a, b, jl)), extra);
const ex = (id, t, aim, note, w, extra, more) => Object.assign({id, t, aim, note, w, g: () => steps(w, extra)}, more || {});
const M1 = (k, h, u, d, th, more) => Object.assign({h, u, d, v: (S, R) => (R.meas.m1 ? R.meas.m1[k] : null), th}, more || {});
const M2 = (k, h, u, d, th, more) => Object.assign({h, u, d, v: (S, R) => (R.meas.m2 ? R.meas.m2[k] : null), th}, more || {});
const FON = o => set(['اضبط المولد وشغّل مخرجه', 'Set the generator and switch its output on'], Object.assign({'fg.on': true}, o), ['c:fg.on']);
const fc = 1 / (2 * Math.PI * RC), f0 = 1 / (2 * Math.PI * Math.sqrt(RLC.L * RLC.C));
const sweep = (fs, rec) => fs.map(f => { const dec = Math.floor(Math.log10(f)), fm = +(f / Math.pow(10, dec)).toFixed(2); return [set([`التردد ${fmtF(f)}`, `Frequency ${fmtF(f)}`], {'fg.fm': fm, 'fg.dec': dec}, ['c:fg.fm']), AUTO, G.rec(rec || ['سجّل', 'Record'])]; }).flat();
function rippleTh(A, f) {   // capacitor discharges from the peak until the next rising half-wave catches it
  const w = 2 * Math.PI * f, tau = REC.R * REC.C, Vm = A - REC.Vd, tp = 1 / (4 * f); let lo = tp + 1 / (2 * f), hi = tp + 1 / f;
  for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2, g = Vm * Math.exp(-(m - tp) / tau) - (A * Math.sin(w * m) - REC.Vd); if (g > 0) lo = m; else hi = m; }
  return Vm - Vm * Math.exp(-(lo - tp) / tau);
}
const fset = (S, f) => { const dec = Math.floor(Math.log10(f)); S.fg.dec = dec; S.fg.fm = +(f / Math.pow(10, dec)).toFixed(2); };

const EXPS = [
  ex('e01', ['التعرف على الجهاز ومعايرة المجس ×10', 'Getting to know the scope and compensating the ×10 probe'],
    ['استعمال مخرج المعايرة 1 kHz لضبط تعويض المجس حتى تصبح الموجة المربعة مستوية الحواف.', 'Use the 1 kHz calibrator to adjust the probe compensation until the square wave is flat-topped.'],
    ['ضع المجس على ×10 واضبط الجهاز على ×10. المجس غير المعوَّض يعطي حواف مدوّرة (ناقص) أو نتوءات (زائد). اضبط «معايرة المجس» حتى تصبح القمة مستوية.', 'Set the probe to ×10 and the scope to ×10. An uncompensated probe gives rounded (under) or peaked (over) corners. Adjust “probe comp” until the top is flat.'],
    W('CAL>CH1 CH1.g>GND.a'), [set(['المجس والجهاز على ×10، والمعايرة ناقصة', 'Probe and scope at ×10, compensation low'], {'c1.pr': 10, 'c1.px': 10, comp: 0.7}, ['c:c1.pr']), AUTO, G.rec(['سجّل: تعويض ناقص', 'Record: under-compensated']), set(['ارفع المعايرة إلى 1.3', 'Raise the compensation to 1.3'], {comp: 1.3}, ['c:comp']), G.rec(['سجّل: تعويض زائد', 'Record: over-compensated']), set(['اضبطها على 1.0', 'Set it to 1.0'], {comp: 1.0}, ['c:comp']), G.rec(['سجّل: صحيح', 'Record: correct'])],
    {tol: 0.03, cols: [{h: ['المعايرة', 'Compensation'], d: 2, v: S => S.comp}, M1('max', ['أعلى قيمة', 'Max'], 'V', 2, S => (Math.abs(S.comp - 1) < 0.01 ? 5 : null)), M1('vpp', 'Vpp', 'V', 2), M1('f', ['التردد', 'Frequency'], 'Hz', 0, () => 1000)],
     chk: [{t: ['ظهرت الموجة المربعة 1 kHz', 'The 1 kHz square wave is on screen'], ok: (S, R) => R.n1 && R.n1.cal}, {t: ['التعويض مضبوط (قمة مستوية)', 'Compensation set (flat top)'], ok: S => Math.abs(S.comp - 1) < 0.051 && S.c1.pr === S.c1.px}]}),
  ex('e02', ['قياس السعة والجهد الفعّال', 'Measuring amplitude and RMS voltage'],
    ['قياس Vpp بعدّ التقسيمات ومقارنته بالقياس الآلي وحساب Vrms.', 'Measure Vpp by counting divisions, compare with the automatic reading and compute Vrms.'],
    ['Vpp = عدد التقسيمات العمودية × V/div. للموجة الجيبية Vrms = Vpp ÷ (2√2) = 0.354 Vpp. اختر V/div بحيث تملأ الإشارة معظم الشاشة لدقة أعلى.', 'Vpp = vertical divisions × V/div. For a sine Vrms = Vpp ÷ (2√2) = 0.354 Vpp. Choose V/div so the trace fills most of the screen for accuracy.'],
    W('FG.o>CH1 CH1.g>FG.g'), [FON({'fg.wave': 'sin', 'fg.fm': 1, 'fg.dec': 3, 'fg.amp': 4}), AUTO, G.rec(['سجّل 4 Vpp', 'Record 4 Vpp']), set(['غيّر السعة إلى 10 Vpp', 'Change the amplitude to 10 Vpp'], {'fg.amp': 10}, ['c:fg.amp']), AUTO, G.rec(['سجّل 10 Vpp', 'Record 10 Vpp'])],
    {tol: 0.01, cols: [{h: ['V/div', 'V/div'], u: 'V', d: 2, v: S => VDIV[S.c1.vi]}, {h: ['التقسيمات', 'Divisions'], d: 2, v: (S, R) => R.meas.m1 && R.meas.m1.vpp / VDIV[S.c1.vi]}, M1('vpp', 'Vpp', 'V', 2, S => S.fg.amp), M1('rms', 'Vrms', 'V', 3, S => S.fg.amp / (2 * Math.SQRT2))],
     chk: [{t: ['الإشارة الجيبية ظاهرة ومقدوحة', 'Sine on screen and triggered'], ok: (S, R) => R.n1 && R.screen && R.screen.trig}]}),
  ex('e03', ['قياس الزمن الدوري والتردد بالمؤشرات', 'Measuring period and frequency with cursors'],
    ['قياس الزمن الدوري بعدّ التقسيمات الأفقية وبمؤشرات الزمن وحساب التردد.', 'Measure the period by horizontal divisions and with time cursors, then the frequency.'],
    ['T = عدد التقسيمات الأفقية لدورة × Time/div، وf = 1/T. ضع المؤشرين C1 وC2 على قمتين متتاليتين لقراءة ΔT و1/ΔT.', 'T = horizontal divisions per cycle × Time/div, f = 1/T. Put cursors C1 and C2 on two successive peaks to read ΔT and 1/ΔT.'],
    W('FG.o>CH1 CH1.g>FG.g'), [FON({'fg.wave': 'sin', 'fg.fm': 2.5, 'fg.dec': 3, 'fg.amp': 6}), AUTO, set(['شغّل مؤشرات الزمن', 'Turn on time cursors'], {cur: 't'}, ['c:cyc:cur:off,t,v']), G.do(['ضع المؤشرين على بداية دورة ونهايتها', 'Put the cursors at the start and end of one cycle'], S => { const T = 1 / f1(S), td = TDIV[S.ti]; S.ca = -T / td / 2; S.cb = T / td / 2; }, ['c:ca', 'c:cb']), G.rec(['سجّل', 'Record'])],
    {tol: 0.01, cols: [{h: 'Time/div', u: 's', d: 6, v: S => TDIV[S.ti]}, {h: 'ΔT', u: 'ms', d: 3, v: S => Math.abs(S.cb - S.ca) * TDIV[S.ti] * 1000, th: S => 1000 / f1(S)}, {h: ['التردد 1/ΔT', 'Frequency 1/ΔT'], u: 'Hz', d: 1, v: S => 1 / (Math.abs(S.cb - S.ca) * TDIV[S.ti]), th: S => f1(S)}],
     chk: [{t: ['مؤشرات الزمن مفعّلة', 'Time cursors on'], ok: S => S.cur === 't'}]}),
  ex('e04', ['الإزاحة المستمرة والاقتران AC/DC/GND', 'DC offset and AC/DC/GND coupling'],
    ['رؤية مركّبة DC في الإشارة وأثر الاقتران عليها.', 'See a DC component in a signal and how coupling affects it.'],
    ['اقتران DC يعرض الإشارة كاملة. AC يحذف المتوسط (المكثف الداخلي) فتتوسط الإشارة حول الصفر. GND يعرض خطاً عند مستوى الصفر لتحديد المرجع.', 'DC coupling shows the whole signal. AC removes the average (internal capacitor) so the trace centres on zero. GND shows a flat line marking the zero reference.'],
    W('FG.o>CH1 CH1.g>FG.g'), [FON({'fg.wave': 'sin', 'fg.fm': 1, 'fg.dec': 3, 'fg.amp': 4, 'fg.off': 2}), AUTO, set(['اقتران DC', 'DC coupling'], {'c1.cpl': 'DC'}, ['c:c1.cpl']), G.rec(['سجّل DC', 'Record DC']), set(['اقتران AC', 'AC coupling'], {'c1.cpl': 'AC'}, ['c:c1.cpl']), G.rec(['سجّل AC', 'Record AC'])],
    {tol: 0.02, cols: [{h: ['الاقتران', 'Coupling'], v: S => S.c1.cpl}, M1('avg', ['المتوسط', 'Average'], 'V', 2, S => (S.c1.cpl === 'DC' ? S.fg.off : 0), {ta: 0.02}), M1('max', ['الأعلى', 'Max'], 'V', 2), M1('vpp', 'Vpp', 'V', 2, S => S.fg.amp)],
     chk: [{t: ['متوسط DC = الإزاحة', 'DC average = offset'], ok: (S, R) => S.c1.cpl === 'DC' && R.meas.m1 && Math.abs(R.meas.m1.avg - 2) < 0.05}, {t: ['اقتران AC يحذف الإزاحة', 'AC coupling removes the offset'], ok: (S, R) => S.c1.cpl === 'AC' && R.meas.m1 && Math.abs(R.meas.m1.avg) < 0.05}]}),
  ex('e05', ['أشكال الموجات والقيمة الفعالة', 'Waveforms and their RMS values'],
    ['مقارنة القيمة الفعالة للجيبية والمربعة والمثلثية بالسعة نفسها.', 'Compare the RMS of sine, square and triangle waves of equal amplitude.'],
    ['بقمة A: الجيبية Vrms = A/√2، المربعة Vrms = A، المثلثية Vrms = A/√3. لذلك يقرأ الملتيميتر غير الحقيقي-RMS خطأً على غير الجيبية.', 'For peak A: sine Vrms = A/√2, square Vrms = A, triangle Vrms = A/√3. That is why a non-true-RMS meter misreads non-sine waves.'],
    W('FG.o>CH1 CH1.g>FG.g'), [FON({'fg.fm': 1, 'fg.dec': 3, 'fg.amp': 6, 'fg.wave': 'sin'})].concat(['sin', 'sq', 'tri'].map(w => [set([`الموجة ${{sin: 'الجيبية', sq: 'المربعة', tri: 'المثلثية'}[w]}`, `Wave: ${{sin: 'sine', sq: 'square', tri: 'triangle'}[w]}`], {'fg.wave': w}, [`c:set:fg.wave:${w}`]), AUTO, G.rec(['سجّل', 'Record'])]).flat()),
    {tol: 0.01, cols: [{h: ['الموجة', 'Wave'], v: S => S.fg.wave}, M1('vpp', 'Vpp', 'V', 2), M1('rms', 'Vrms', 'V', 3, S => S.fg.amp / 2 * ({sin: 1 / Math.SQRT2, sq: 1, tri: 1 / Math.sqrt(3), ramp: 1 / Math.sqrt(3)})[S.fg.wave])],
     chk: [{t: ['قيست الموجات الثلاث', 'All three waves measured'], ok: (S, R, X) => X.rows().length >= 3}]}),
  ex('e06', ['دورة العمل وعرض النبضة', 'Duty cycle and pulse width'],
    ['قياس دورة العمل وعرض النبضة الموجبة لموجة مربعة.', 'Measure the duty cycle and positive pulse width of a square wave.'],
    ['دورة العمل = زمن المستوى العالي ÷ الزمن الدوري × 100%. عرض النبضة = دورة العمل × T. هذا ما تستعمله إشارات PWM للتحكم بالمحركات والإضاءة.', 'Duty = high time ÷ period × 100 %. Pulse width = duty × T. PWM signals use this to control motors and lighting.'],
    W('FG.o>CH1 CH1.g>FG.g'), [FON({'fg.wave': 'sq', 'fg.fm': 1, 'fg.dec': 3, 'fg.amp': 5, 'fg.off': 2.5, 'fg.duty': 25}), AUTO, G.rec(['سجّل 25%', 'Record 25 %']), set(['دورة العمل 70%', 'Duty 70 %'], {'fg.duty': 70}, ['c:fg.duty']), G.rec(['سجّل 70%', 'Record 70 %'])],
    {tol: 0.01, cols: [M1('duty', ['دورة العمل', 'Duty'], '%', 1, S => S.fg.duty, {ta: 0.3}), {h: ['عرض النبضة', 'Pulse width'], u: 'µs', d: 1, v: (S, R) => R.meas.m1 && R.meas.m1.duty / 100 * R.meas.m1.T * 1e6, th: S => S.fg.duty / 100 / f1(S) * 1e6, ta: 2}, M1('avg', ['المتوسط', 'Average'], 'V', 2, S => S.fg.amp * S.fg.duty / 100, {ta: 0.03})],
     chk: [{t: ['سجّلت دورتي عمل', 'Two duty cycles recorded'], ok: (S, R, X) => X.rows().length >= 2}]}),
  ex('e07', ['القدح: المستوى والميل والأنماط', 'Triggering: level, slope and modes'],
    ['فهم سبب عدم ثبات الصورة وكيف يثبّتها القدح.', 'See why a trace is unstable and how triggering steadies it.'],
    ['يبدأ الرسم عندما تعبر إشارة مصدر القدح المستوى بالميل المختار. إذا كان المستوى خارج مدى الإشارة لا يحدث قدح: في AUTO تتحرك الصورة، وفي NORM تتجمد آخر صورة. SINGLE يلتقط حدثاً واحداً.', 'Drawing starts when the trigger source crosses the level with the chosen slope. If the level is outside the signal no trigger occurs: AUTO free-runs, NORM holds the last trace. SINGLE captures one event.'],
    W('FG.o>CH1 CH1.g>FG.g'), [FON({'fg.wave': 'sin', 'fg.fm': 1, 'fg.dec': 3, 'fg.amp': 4}), AUTO, set(['ارفع مستوى القدح إلى 5 V (خارج الإشارة)', 'Raise the trigger level to 5 V (outside the signal)'], {tlvl: 5}, ['c:tlvl']), G.rec(['سجّل: غير مقدوح', 'Record: not triggered']), set(['أعد المستوى إلى 1 V والميل هابط', 'Level back to 1 V, falling slope'], {tlvl: 1, tslope: '-'}, ['c:tlvl']), G.rec(['سجّل: مقدوح', 'Record: triggered'])],
    {cols: [{h: ['المستوى', 'Level'], u: 'V', d: 2, v: S => S.tlvl}, {h: ['الميل', 'Slope'], v: S => S.tslope}, {h: ['الحالة', 'State'], v: (S, R) => (R.screen && R.screen.trig ? ['مقدوح', 'triggered'] : ['غير مقدوح', 'not triggered']), th: (S, R) => (R.meas.m1 && Math.abs(S.tlvl) < R.meas.m1.max ? ['مقدوح', 'triggered'] : ['غير مقدوح', 'not triggered'])}],
     chk: [{t: ['رأيت حالة «غير مقدوح»', 'Saw the “not triggered” state'], ok: (S, R) => R.screen && !R.screen.trig && R.n1}, {t: ['ثبّتت الصورة على الميل الهابط', 'Steady trace on the falling slope'], ok: (S, R) => R.screen && R.screen.trig && S.tslope === '-'}]}),
  ex('e08', ['المجس ×1 و×10 وخطأ عدم المطابقة', 'Probe ×1 and ×10 and the mismatch error'],
    ['معرفة أثر مفتاح المجس وإعداده في الجهاز على القراءة.', 'See how the probe switch and the scope setting affect the reading.'],
    ['المجس ×10 يقسم الجهد على 10 (ويقلل التحميل). إذا لم يُضبط الجهاز على ×10 يقرأ عُشر القيمة. احرص دائماً على تطابقهما.', 'A ×10 probe divides by 10 (and loads less). If the scope is not set to ×10 it reads one tenth. Always match them.'],
    W('FG.o>CH1 CH1.g>FG.g'), [FON({'fg.wave': 'sin', 'fg.fm': 1, 'fg.dec': 3, 'fg.amp': 8}), set(['المجس ×10 والجهاز ×1 (خطأ)', 'Probe ×10, scope ×1 (wrong)'], {'c1.pr': 10, 'c1.px': 1}, ['c:c1.pr']), AUTO, G.rec(['سجّل', 'Record']), set(['اضبط الجهاز على ×10', 'Set the scope to ×10'], {'c1.px': 10}, ['c:c1.px']), AUTO, G.rec(['سجّل', 'Record'])],
    {tol: 0.01, cols: [{h: ['المجس', 'Probe'], v: S => '×' + S.c1.pr}, {h: ['الجهاز', 'Scope'], v: S => '×' + S.c1.px}, M1('vpp', ['Vpp المقروء', 'Vpp read'], 'V', 2, S => S.fg.amp * S.c1.px / S.c1.pr)],
     chk: [{t: ['رأيت خطأ ×10 عند عدم المطابقة', 'Saw the ×10 error when mismatched'], ok: S => S.c1.pr !== S.c1.px}, {t: ['قراءة صحيحة بعد المطابقة', 'Correct reading when matched'], ok: (S, R) => S.c1.pr === 10 && S.c1.px === 10 && R.meas.m1 && Math.abs(R.meas.m1.vpp - 8) < 0.1}]}),
  ex('e09', ['القياس بقناتين: مقسّم الجهد', 'Two-channel measurement: voltage divider'],
    ['قياس دخل وخرج مقسّم جهد معاً وحساب نسبة التقسيم.', 'Measure input and output of a divider together and work out the ratio.'],
    ['CH1 على الدخل وCH2 على الخرج. بمقاومتين متساويتين الخرج نصف الدخل وبالطور نفسه (فرق الطور 0°).', 'CH1 on the input, CH2 on the output. With equal resistors the output is half the input and in phase (0°).'],
    W('FG.o>A.in A.in>CH1 A.out>CH2 CH1.g>GND.a CH2.g>GND.b FG.g>GND.c'), [FON({'fg.wave': 'sin', 'fg.fm': 1, 'fg.dec': 3, 'fg.amp': 8}), AUTO, G.rec(['سجّل', 'Record'])],
    {tol: 0.01, cols: [M1('vpp', ['Vpp الدخل', 'Vpp in'], 'V', 2), M2('vpp', ['Vpp الخرج', 'Vpp out'], 'V', 2, (S, R) => R.meas.m1 && R.meas.m1.vpp / 2), {h: ['النسبة', 'Ratio'], d: 3, v: (S, R) => R.meas.m1 && R.meas.m2 && R.meas.m2.vpp / R.meas.m1.vpp, th: () => 0.5}, {h: ['فرق الطور', 'Phase'], u: '°', d: 1, v: (S, R) => R.meas.ph, th: () => 0, ta: 0.5}],
     chk: [{t: ['القناتان تعرضان الدخل والخرج', 'Both channels show input and output'], ok: (S, R) => R.n1 && R.n2}]}),
  ex('e10', ['الاستجابة الترددية لمرشح RC منخفض التمرير', 'Frequency response of an RC low-pass filter'],
    ['قياس الكسب وفرق الطور عند ترددات مختلفة وإيجاد تردد القطع.', 'Measure gain and phase at several frequencies and find the cut-off.'],
    ['fc = 1/(2πRC) = 1.59 kHz. الكسب = 1/√(1 + (f/fc)²) وفرق الطور = −arctan(f/fc). عند fc: الكسب 0.707 (−3 dB) والطور −45°.', 'fc = 1/(2πRC) = 1.59 kHz. Gain = 1/√(1 + (f/fc)²), phase = −arctan(f/fc). At fc: gain 0.707 (−3 dB) and phase −45°.'],
    W('FG.o>B.in B.in>CH1 B.out>CH2 CH1.g>GND.a CH2.g>GND.b FG.g>GND.c'), [FON({'fg.wave': 'sin', 'fg.amp': 8})].concat(sweep([200, 1590, 5000])),
    {tol: 0.02, cols: [{h: 'f', u: 'Hz', d: 0, v: S => f1(S)}, {h: ['الكسب', 'Gain'], d: 3, v: (S, R) => R.meas.m1 && R.meas.m2 && R.meas.m2.vpp / R.meas.m1.vpp, th: S => 1 / Math.sqrt(1 + Math.pow(f1(S) / fc, 2))}, {h: ['الطور', 'Phase'], u: '°', d: 1, v: (S, R) => R.meas.ph, th: S => -Math.atan(f1(S) / fc) * 180 / Math.PI, ta: 1}],
     chk: [{t: ['الكسب ≈ 0.707 عند تردد القطع', 'Gain ≈ 0.707 at the cut-off'], ok: (S, R) => Math.abs(f1(S) - fc) < 60 && R.meas.m1 && R.meas.m2 && Math.abs(R.meas.m2.vpp / R.meas.m1.vpp - 0.707) < 0.03}]}),
  ex('e11', ['استجابة RC للموجة المربعة وزمن الصعود', 'RC square-wave response and rise time'],
    ['قياس زمن الصعود 10–90% وثابت الزمن من شحن المكثف.', 'Measure the 10–90 % rise time and the time constant from the capacitor charging.'],
    ['ثابت الزمن τ = RC = 0.1 ms. زمن الصعود 10–90% = 2.2 τ = 0.22 ms. اختر ترددًا يكون فيه نصف الدورة أطول من 5τ ليكتمل الشحن.', 'Time constant τ = RC = 0.1 ms. The 10–90 % rise time = 2.2 τ = 0.22 ms. Pick a frequency whose half-period exceeds 5τ so the charge completes.'],
    W('FG.o>B.in B.in>CH1 B.out>CH2 CH1.g>GND.a CH2.g>GND.b FG.g>GND.c'), [FON({'fg.wave': 'sq', 'fg.fm': 2, 'fg.dec': 2, 'fg.amp': 5, 'fg.off': 2.5, 'fg.duty': 50}), AUTO, G.rec(['سجّل', 'Record'])],
    {tol: 0.05, cols: [{h: 'f', u: 'Hz', d: 0, v: S => f1(S)}, M2('rise', ['زمن الصعود', 'Rise time'], 's', 6, () => 2.197 * RC), {h: 'τ', u: 'ms', d: 3, v: (S, R) => R.meas.m2 && R.meas.m2.rise / 2.197 * 1000, th: () => RC * 1000}],
     chk: [{t: ['ظهر منحنى الشحن والتفريغ على CH2', 'Charge/discharge curve on CH2'], ok: (S, R) => R.n2 && S.fg.wave === 'sq'}]}),
  ex('e12', ['مرشح RC عالي التمرير: تقدّم الطور', 'RC high-pass filter: phase lead'],
    ['قياس كسب مرشح عالي التمرير وتقدّم طوره عند ترددات مختلفة.', 'Measure the gain and phase lead of a high-pass filter.'],
    ['الكسب = (f/fc)/√(1 + (f/fc)²) والطور = +arctan(fc/f). عند fc: 0.707 و+45°. مع موجة مربعة منخفضة التردد يظهر الخرج نبضات (مفاضلة).', 'Gain = (f/fc)/√(1 + (f/fc)²), phase = +arctan(fc/f). At fc: 0.707 and +45°. With a low-frequency square the output shows spikes (differentiation).'],
    W('FG.o>C.in C.in>CH1 C.out>CH2 CH1.g>GND.a CH2.g>GND.b FG.g>GND.c'), [FON({'fg.wave': 'sin', 'fg.amp': 8})].concat(sweep([500, 1590, 8000])),
    {tol: 0.02, cols: [{h: 'f', u: 'Hz', d: 0, v: S => f1(S)}, {h: ['الكسب', 'Gain'], d: 3, v: (S, R) => R.meas.m1 && R.meas.m2 && R.meas.m2.vpp / R.meas.m1.vpp, th: S => (f1(S) / fc) / Math.sqrt(1 + Math.pow(f1(S) / fc, 2))}, {h: ['الطور', 'Phase'], u: '°', d: 1, v: (S, R) => R.meas.ph, th: S => Math.atan(fc / f1(S)) * 180 / Math.PI, ta: 1}],
     chk: [{t: ['طور الخرج متقدّم (موجب)', 'Output phase leads (positive)'], ok: (S, R) => R.meas.ph != null && R.meas.ph > 5 && R.n2}]}),
  ex('e13', ['رنين دائرة RLC توالي', 'Series RLC resonance'],
    ['إيجاد تردد الرنين من أعلى جهد على المقاومة وعرض النطاق.', 'Find resonance from the peak voltage across R, and the bandwidth.'],
    ['f₀ = 1/(2π√LC) = 5.03 kHz. عند الرنين تتلاشى المفاعلة فيكون جهد R مساوياً لجهد الدخل وطوره 0°. معامل الجودة Q = (1/R)√(L/C) = 3.16 فعرض النطاق ≈ f₀/Q = 1.59 kHz.', 'f₀ = 1/(2π√LC) = 5.03 kHz. At resonance the reactances cancel, so V_R equals the input and is in phase. Q = (1/R)√(L/C) = 3.16, so bandwidth ≈ f₀/Q = 1.59 kHz.'],
    W('FG.o>D.in D.in>CH1 D.vr>CH2 CH1.g>GND.a CH2.g>GND.b FG.g>GND.c'), [FON({'fg.wave': 'sin', 'fg.amp': 4})].concat(sweep([3000, 5030, 8000])),
    {tol: 0.03, cols: [{h: 'f', u: 'Hz', d: 0, v: S => f1(S)}, {h: ['VR / Vin', 'VR / Vin'], d: 3, v: (S, R) => R.meas.m1 && R.meas.m2 && R.meas.m2.vpp / R.meas.m1.vpp, th: S => { const w = 2 * Math.PI * f1(S), X = w * RLC.L - 1 / (w * RLC.C); return RLC.R / Math.hypot(RLC.R, X); }}, {h: ['الطور', 'Phase'], u: '°', d: 1, v: (S, R) => R.meas.ph, th: S => { const w = 2 * Math.PI * f1(S); return -Math.atan((w * RLC.L - 1 / (w * RLC.C)) / RLC.R) * 180 / Math.PI; }, ta: 1.5}],
     chk: [{t: ['وجدت الرنين: VR ≈ Vin وطور 0°', 'Found resonance: VR ≈ Vin, 0° phase'], ok: (S, R) => R.meas.ph != null && Math.abs(R.meas.ph) < 3 && R.n2}]}),
  ex('e14', ['أشكال ليساجو بوضع XY', 'Lissajous figures in XY mode'],
    ['استعمال وضع XY لمقارنة ترددين وقياس النسبة بينهما.', 'Use XY mode to compare two frequencies and measure their ratio.'],
    ['المولد 1 على CH1 (المحور X) والمولد 2 على CH2 (المحور Y). نسبة التردد fy/fx = عدد نقاط التماس الأفقية ÷ عدد نقاط التماس العمودية. 1:1 يعطي قطعاً ناقصاً، 1:2 يعطي شكل 8 أو قطعاً مكافئاً.', 'Generator 1 on CH1 (X axis), generator 2 on CH2 (Y axis). fy/fx = horizontal tangent points ÷ vertical tangent points. 1:1 gives an ellipse, 1:2 a figure eight or parabola.'],
    W('FG.o>CH1 FG2.o>CH2 CH1.g>FG.g CH2.g>FG2.g'), [FON({'fg.wave': 'sin', 'fg.fm': 1, 'fg.dec': 2, 'fg.amp': 6}), set(['شغّل المولد 2 على 100 Hz', 'Generator 2 on 100 Hz'], {'fg2.on': true, 'fg2.fm': 1, 'fg2.dec': 2, 'fg2.amp': 6}, ['c:fg2.on']), set(['وضع XY', 'XY mode'], {xy: true, 'c1.vi': 9, 'c2.vi': 9}, ['c:tog:xy']), G.rec(['سجّل 1:1', 'Record 1:1']), set(['المولد 2 على 200 Hz', 'Generator 2 at 200 Hz'], {'fg2.fm': 2}, ['c:fg2.fm']), G.rec(['سجّل 1:2', 'Record 1:2']), set(['المولد 2 على 150 Hz', 'Generator 2 at 150 Hz'], {'fg2.fm': 1.5}, ['c:fg2.fm']), G.rec(['سجّل 2:3', 'Record 2:3'])],
    {tol: 0.001, cols: [{h: 'fx', u: 'Hz', d: 1, v: (S, R) => (R.n1 ? R.n1.p.f : null)}, {h: 'fy', u: 'Hz', d: 1, v: (S, R) => (R.n2 ? R.n2.p.f : null)}, {h: 'fy/fx', d: 3, v: (S, R) => (R.n1 && R.n2 ? R.n2.p.f / R.n1.p.f : null), th: (S, R) => (R.n1 && R.n2 ? Math.round(f2(S) / f1(S) * 2) / 2 : null)}],
     chk: [{t: ['وضع XY يعرض شكل ليساجو', 'XY mode shows a Lissajous figure'], ok: (S, R) => S.xy && R.n1 && R.n2}]}),
  ex('e15', ['المقوّم نصف الموجة والتموج', 'Half-wave rectifier and ripple'],
    ['قياس جهد الخرج المقوّم والتموج بالمكثف ومن دونه.', 'Measure the rectified output and its ripple with and without the capacitor.'],
    ['بلا مكثف: نبضات موجبة قمتها Vp − 0.7 V. مع المكثف 100 µF والحمل 1 kΩ: التموج ≈ (Vp − 0.7)(1 − e^(−1/fRC)) ≈ 1.7 V عند 50 Hz وقمة 10 V. استعمل اقتران AC على CH2 لتكبير التموج.', 'Without the capacitor: positive pulses peaking at Vp − 0.7 V. With 100 µF and a 1 kΩ load: ripple ≈ (Vp − 0.7)(1 − e^(−1/fRC)) ≈ 1.7 V at 50 Hz and 10 V peak. Use AC coupling on CH2 to magnify the ripple.'],
    W('FG.o>E.in E.in>CH1 E.out>CH2 CH1.g>GND.a CH2.g>GND.b FG.g>GND.c'), [FON({'fg.wave': 'sin', 'fg.fm': 5, 'fg.dec': 1, 'fg.amp': 20}), set(['افصل المكثف', 'Remove the capacitor'], {ecap: false}, ['c:ecap']), AUTO, G.rec(['سجّل بلا مكثف', 'Record without capacitor']), set(['صِل المكثف', 'Connect the capacitor'], {ecap: true}, ['c:ecap']), AUTO, G.rec(['سجّل مع المكثف', 'Record with capacitor'])],
    {tol: 0.12, cols: [{h: ['المكثف', 'Capacitor'], v: S => (S.ecap ? '100 µF' : '—')}, M2('max', ['قمة الخرج', 'Output peak'], 'V', 2, S => (S.ecap ? null : (S.fg.amp / 2 - REC.Vd) * REC.R / (REC.R + REC.Rd)), {tol: 0.03}), M2('vpp', ['التموج', 'Ripple'], 'V', 2, S => (S.ecap ? rippleTh(S.fg.amp / 2, f1(S)) : null)), M2('avg', ['المتوسط', 'Average'], 'V', 2)],
     chk: [{t: ['رأيت نبضات نصف الموجة', 'Saw the half-wave pulses'], ok: S => !S.ecap}, {t: ['المكثف ينعّم الخرج', 'The capacitor smooths the output'], ok: (S, R) => S.ecap && R.meas.m2 && R.meas.m2.vpp < 3}]})
];


/* circuit diagram for the report */
function circuit(E, SC) {
  if (!E.w || !E.w.length) return null;
  const ar = document.documentElement.dataset.lang !== 'en', b = k => ['A.in', 'A.out', 'B.in', 'B.out', 'C.in', 'C.out', 'D.in', 'D.vc', 'D.vr', 'E.in', 'E.out'].filter(x => x[0] === k);
  return SC.fromWires(E.w, [
    {id: 'FG', kind: 'vac', a: 'FG.o', b: 'FG.g', label: ar ? 'مولد الإشارة 1' : 'Generator 1'}, {id: 'FG2', kind: 'vac', a: 'FG2.o', b: 'FG2.g', label: ar ? 'مولد الإشارة 2' : 'Generator 2'},
    {id: 'CAL', kind: 'vac', a: 'CAL', b: '_G', label: 'CAL', sub: '1 kHz, 2 Vp-p', need: ['CAL']},
    {id: 'CH1', kind: 'V', a: 'CH1', b: 'CH1.g', label: 'CH1', sub: ar ? 'راسم الإشارة' : 'scope'}, {id: 'CH2', kind: 'V', a: 'CH2', b: 'CH2.g', label: 'CH2', sub: ar ? 'راسم الإشارة' : 'scope'},
    {id: 'Ra1', kind: 'res', a: 'A.in', b: 'A.out', label: 'R1', sub: '1 kΩ', need: b('A')}, {id: 'Ra2', kind: 'res', a: 'A.out', b: '_G', label: 'R2', sub: '1 kΩ', need: b('A')},
    {id: 'Rb', kind: 'res', a: 'B.in', b: 'B.out', label: 'R', sub: '1 kΩ', need: b('B')}, {id: 'Cb', kind: 'cap', a: 'B.out', b: '_G', label: 'C', sub: '100 nF', need: b('B')},
    {id: 'Cc', kind: 'cap', a: 'C.in', b: 'C.out', label: 'C', sub: '100 nF', need: b('C')}, {id: 'Rc', kind: 'res', a: 'C.out', b: '_G', label: 'R', sub: '1 kΩ', need: b('C')},
    {id: 'Ld', kind: 'ind', a: 'D.in', b: 'D.vc', label: 'L', sub: '10 mH', need: b('D')}, {id: 'Cd', kind: 'cap', a: 'D.vc', b: 'D.vr', label: 'C', sub: '100 nF', need: b('D')}, {id: 'Rd', kind: 'res', a: 'D.vr', b: '_G', label: 'R', sub: '100 Ω', need: b('D')},
    {id: 'De', kind: 'diode', a: 'E.in', b: 'E.out', label: 'D', need: b('E')}, {id: 'Ce', kind: 'capp', a: 'E.out', b: '_G', label: 'C', sub: '100 µF', need: b('E')}, {id: 'Re', kind: 'res', a: 'E.out', b: '_G', label: 'RL', sub: '1 kΩ', need: b('E')}
  ], [['_G', 'GND.a', 'GND.b', 'GND.c']]);
}
window.XLAB.run({ circuit: circuit,
  id: 'scope', vb: [2000, 1320], init, exps: EXPS, jl, sub: 1,
  lims: {'c1.vi': {min: 0, max: VDIV.length - 1, step: 1}, 'c2.vi': {min: 0, max: VDIV.length - 1, step: 1}, 'c1.pos': {min: -4, max: 4, step: 0.2}, 'c2.pos': {min: -4, max: 4, step: 0.2}, ti: {min: 0, max: TDIV.length - 1, step: 1}, hpos: {min: -5, max: 5, step: 0.1}, tlvl: {min: -20, max: 20, step: 0.1},
    ca: {min: -5, max: 5, step: 0.05}, cb: {min: -5, max: 5, step: 0.05}, comp: {min: 0.6, max: 1.4, step: 0.05}, 'fg.fm': {min: 1, max: 9.99, step: 0.01}, 'fg.amp': {min: 0, max: 20, step: 0.1}, 'fg.off': {min: -5, max: 5, step: 0.1}, 'fg.duty': {min: 10, max: 90, step: 1}, 'fg2.fm': {min: 1, max: 9.99, step: 0.01}, 'fg2.amp': {min: 0, max: 20, step: 0.1}},
  fixed: () => GB,
  stat, dyn, chips,
  onSet: (S, k, X) => { if (X.R) X.R.frozen = false; },
  act: (k, S, X) => { if (k === 'autoset') autoset(S, X.R); },
  tick: (S, R, dt, X) => tick(S, R, dt, X),
  onReset: (S, X) => { const R = X.R; if (R) Object.keys(R).forEach(k => delete R[k]); Object.keys(cache).forEach(k => delete cache[k]); }
});
})();

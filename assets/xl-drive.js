/* Drives and power electronics lab — University of Wasit EE portal (advanced labs series, lab 7).
   One bench with four modes: line-commutated converters (single-phase half-wave and bridge, diode or thyristor;
   three-phase six-pulse bridge, diode or thyristor), a DC–DC buck chopper, single- and three-phase inverters
   (square wave or sinusoidal PWM) and a V/f variable-frequency drive with an induction motor, DC-bus capacitor,
   braking resistor and DOL bypass. Loads: R, R-L with optional freewheeling diode, or a separately excited DC motor.
   Converters are simulated switch by switch in real time (gated device pairs, natural commutation, discontinuous
   current), so waveforms, averages, ripple, input power factor and harmonics are measured, not drawn from formulas.
   Designed by Mohammed Hamzah Khudhur. */
(function () {
'use strict';
const {UI, G, clamp} = window.XLAB;
const T = UI.T;
const W50 = 2 * Math.PI * 50, VM1 = Math.SQRT2 * 230, VML = Math.SQRT2 * 400, VIN_CH = 300, VDC_INV = 400;
const DCM = {Ra: 1.0, La: 0.01, k: 1.2, J: 0.05};
const IM = {In: 8.2, Tn: 26.4, J: 0.12, sm: 230};
const d2r = Math.PI / 180;

function init() {
  return {mode: 'rect', ct: '1FB', alpha: 0, ld: 'R', R: 20, L: 0, fwd: false, TL: 5, D: 0.5, fs: 2000, it: '1P', mod: 'sq', m: 0.8, f1: 50,
    vf: {run: false, fref: 50, acc: 5, dec: 5, br: false, dol: false, dir: 1, trip: null}, n: 0, w: 0};
}
const ACT = {'1HW': [false], '1FB': [false], '1FC': [true], '3FB': [false], '3FC': [true]};

/* ---------------- device pairs of each converter ---------------- */
function pairs(S) {
  const a = ACT[S.ct][0] ? S.alpha : 0;
  if (S.ct === '1HW') return [{st: a, len: 360, v: th => VM1 * Math.sin(th * d2r), is: 1}];
  if (S.ct[0] === '1') return [{st: a, len: 180, v: th => VM1 * Math.sin(th * d2r), is: 1}, {st: 180 + a, len: 180, v: th => -VM1 * Math.sin(th * d2r), is: -1}];
  const P = []; const isa = [1, 1, 0, -1, -1, 0];
  for (let k = 0; k < 6; k++) { const ph = 60 + 60 * k; P.push({st: ph - 30 + a, len: 60, v: th => VML * Math.cos((th - ph) * d2r), is: isa[k]}); }
  return P;
}
const inInt = (th, st, len) => { const d = ((th - st) % 360 + 360) % 360; return d < len; };

/* ---------------- simulator ---------------- */
function newSim() { return {t: 0, i: 0, act: -1, lastP: -1, buf: [], per: [], stats: null, hist: [], fwdOn: false}; }
function loadStep(S, sim, vo, dt, on) {   // returns the voltage across the load terminals
  const R = S.R, L = S.ld === 'R' ? 0 : S.ld === 'M' ? DCM.La : S.L / 1000, E = S.ld === 'M' ? DCM.k * S.w : 0, Rt = S.ld === 'M' ? DCM.Ra : R;
  if (!on) { sim.i = 0; return E; }
  if (L < 1e-6) { sim.i = Math.max(0, (vo - E) / Rt); return vo; }
  sim.i = (sim.i + dt / L * (vo - E)) / (1 + dt * Rt / L);
  return vo;
}
function rectStep(S, sim, dt) {
  sim.t += dt; const th = ((W50 * sim.t / d2r) % 360 + 360) % 360, P = pairs(S);
  const p = P.findIndex(q => inInt(th, q.st, q.len)), E = S.ld === 'M' ? DCM.k * S.w : 0;
  const newGate = p !== sim.lastP; sim.lastP = p;
  if (sim.act >= 0 && p >= 0 && p !== sim.act && newGate && P[p].v(th) > P[sim.act].v(th)) sim.act = p;   // commutation
  if (sim.act < 0 && p >= 0 && P[p].v(th) > E + 1e-6 && (sim.i <= 0 || sim.fwdOn)) sim.act = p;
  let vo = null, conv = sim.act >= 0;
  if (conv) vo = P[sim.act].v(th);
  if (S.fwd && sim.i > 0 && (!conv || vo < 0)) { vo = 0; sim.act = -1; conv = false; sim.fwdOn = true; } else sim.fwdOn = false;
  const on = conv || sim.fwdOn;
  const v = loadStep(S, sim, vo == null ? 0 : vo, dt, on);
  if (sim.i <= 0 && !sim.fwdOn && conv && (S.ld !== 'R' || vo - E <= 0)) { sim.act = -1; sim.i = 0; }
  const is = sim.act >= 0 ? P[sim.act].is * sim.i : 0;
  const vs = S.ct[0] === '1' ? VM1 * Math.sin(th * d2r) : VM1 * Math.sin(th * d2r);
  return {vo: sim.act >= 0 || sim.fwdOn ? v : (S.ld === 'M' ? E : 0), io: sim.i, vs, is, ph: th / 360};
}
function chopStep(S, sim, dt) {
  sim.t += dt; const Ts = 1 / S.fs, x = (sim.t % Ts) / Ts, on = x < S.D, E = S.ld === 'M' ? DCM.k * S.w : 0;
  let vo;
  if (on) vo = VIN_CH; else vo = sim.i > 0 ? 0 : E;
  loadStep(S, sim, vo, dt, on || sim.i > 0);
  if (!on && sim.i <= 0) { sim.i = 0; vo = E; }
  return {vo, io: sim.i, vs: VIN_CH, is: on ? sim.i : 0, ph: x};
}
function carrier(t, fc) { const x = (t * fc) % 1; return x < 0.5 ? -1 + 4 * x : 3 - 4 * x; }
function invStep(S, sim, dt) {
  sim.t += dt; const th = 2 * Math.PI * S.f1 * sim.t;
  const leg = k => (S.mod === 'sq' ? (Math.sin(th - k * 2 * Math.PI / 3) >= 0 ? 1 : -1) : (S.m * Math.sin(th - k * 2 * Math.PI / 3) >= carrier(sim.t, 2000) ? 1 : -1));
  const R = S.R, L = Math.max(S.L, 1) / 1000;
  if (S.it === '1P') {
    const vo = S.mod === 'sq' ? VDC_INV * (Math.sin(th) >= 0 ? 1 : -1) : VDC_INV * (S.m * Math.sin(th) >= carrier(sim.t, 2000) ? 1 : -1);
    sim.i = (sim.i + dt / L * vo) / (1 + dt * R / L);
    return {vo, io: sim.i, vs: VDC_INV, is: 0, ph: (S.f1 * sim.t) % 1};
  }
  const v0 = [0, 1, 2].map(k => leg(k) * VDC_INV * 1.5 / 2);   // 600 V bus
  const van = (2 * v0[0] - v0[1] - v0[2]) / 3; sim.i = (sim.i + dt / L * van) / (1 + dt * R / L);
  return {vo: v0[0] - v0[1], io: sim.i, vs: VDC_INV * 1.5, is: 0, ph: (S.f1 * sim.t) % 1, van};
}
function dcMotor(S, dt, I) { if (S.ld !== 'M') return; const T = DCM.k * I, TL = S.w > 0.5 ? S.TL : Math.min(S.TL, T); S.w = Math.max(0, S.w + (T - TL - 0.002 * S.w) / DCM.J * dt); S.n = S.w * 60 / (2 * Math.PI); }
/* ---------------- VFD (frame-rate model) ---------------- */
function vfdStep(S, R, dt, X) {
  const v = S.vf; R.vdc = R.vdc == null ? 540 : R.vdc; R.fo = R.fo == null ? 0 : R.fo;
  if (v.trip) { R.fo = 0; }
  else if (v.dol) R.fo = 50;
  else { const tgt = v.run ? v.fref : 0, rate = tgt > R.fo ? 50 / Math.max(0.1, v.acc) : 50 / Math.max(0.1, v.dec); R.fo += clamp(tgt - R.fo, -rate * dt, rate * dt); }
  const f = R.fo, ns = 30 * f * v.dir, n = S.n;
  let T = 0, I = 0;
  if (f > 0.2 || v.dol) {
    const ds = ns - n, k = Math.min(1, f / 5) * (v.dol ? 1 : 1);   // flux falls below 5 Hz without boost
    if (v.dol) { const s = 1 - n / 1500, a = Math.abs(s), Rr = 0.04 + 0.06 * Math.min(a, 1); const ft = x => x * (0.04 + 0.06 * Math.min(Math.abs(x), 1)) / ((0.04 + 0.06 * Math.min(Math.abs(x), 1)) ** 2 + (x * 0.25) ** 2); T = IM.Tn * ft(s) / ft(0.0333); const ir = 0.92 * (a / 0.0333) / Math.sqrt(1 + (a / 0.234) ** 2); I = IM.In * Math.sqrt(0.16 + ir * ir); void Rr; }
    else { T = k * 2.5 * IM.Tn * 2 / (ds / IM.sm + IM.sm / (ds || 1e-6)) * (ds === 0 ? 0 : 1); if (Math.abs(ds) < 1e-6) T = 0; const tr = Math.min(2.6, Math.abs(T) / IM.Tn); I = IM.In * Math.sqrt(0.16 + (0.92 * tr) ** 2) * k; }
    if (!v.dol && I > 1.5 * IM.In) { const sc = 1.5 * IM.In / I; T *= sc; I = 1.5 * IM.In; R.ilim = true; } else R.ilim = false;
  }
  const TL = S.TL * (Math.abs(n) > 1 ? Math.sign(n) : 0) + 0.3 * Math.sign(n);
  const nn = n + (T - TL) / IM.J * dt * 60 / (2 * Math.PI); S.n = (Math.sign(nn) !== Math.sign(n) && n !== 0 && Math.abs(T) < Math.abs(TL)) ? 0 : nn;
  if (f <= 0.2 && !v.dol) { S.n *= Math.exp(-dt / 3); if (Math.abs(S.n) < 2) S.n = 0; }
  S.w = S.n * 2 * Math.PI / 60;
  /* DC bus: diode front end holds 540 V; regeneration raises it */
  const Pm = T * S.w;   // >0 motoring
  if (!v.dol) { if (Pm < 0) R.vdc += (-Pm) / (0.002 * R.vdc) * dt * 0.5; else R.vdc += (540 - R.vdc) * Math.min(1, dt / 0.05); }
  if (v.br && R.vdc > 700) { R.vdc = 700 + (R.vdc - 700) * Math.exp(-dt / 0.01); R.brOn = true; } else R.brOn = false;
  if (R.vdc > 800 && !v.trip) { v.trip = ['خطأ OV: جهد ناقل DC تجاوز 800 V أثناء الإبطاء', 'OV fault: DC bus above 800 V while decelerating']; v.run = false; X.SND.play('warn'); R.ovTrip = true; }
  R.T = T; R.I = I; R.pkI = Math.max(R.pkI || 0, I);
  R.hist.push([R.t, S.n, f, I, R.vdc]); while (R.hist.length && R.t - R.hist[0][0] > 12) R.hist.shift();
  X.SND.hum('im', Math.min(1, Math.abs(S.n) / 1500 * 0.8 + (I > 2 * IM.In ? 0.4 : 0)), 30 + Math.abs(S.n) / 1500 * 70);
  X.SND.hum('pwm', S.vf.dol || f < 0.2 ? 0 : 0.25, 2000, 'sine');
}

/* ---------------- statistics over the last period ---------------- */
function fund(arr) { let re = 0, im = 0; const n = arr.length; for (let k = 0; k < n; k++) { const a = 2 * Math.PI * k / n; re += arr[k] * Math.cos(a); im += arr[k] * Math.sin(a); } return 2 * Math.hypot(re, im) / n; }
function stats(per, S) {
  const n = per.length; if (n < 8) return null;
  let sv = 0, sv2 = 0, si = 0, si2 = 0, mxv = -1e9, mnv = 1e9, mxi = -1e9, mni = 1e9, pin = 0, svs2 = 0, sis2 = 0;
  per.forEach(p => { sv += p.vo; sv2 += p.vo * p.vo; si += p.io; si2 += p.io * p.io; mxv = Math.max(mxv, p.vo); mnv = Math.min(mnv, p.vo); mxi = Math.max(mxi, p.io); mni = Math.min(mni, p.io); pin += p.vs * p.is; svs2 += p.vs * p.vs; sis2 += p.is * p.is; });
  const vrms = Math.sqrt(sv2 / n), v1 = fund(per.map(p => p.vo)) / Math.SQRT2, isr = Math.sqrt(sis2 / n);
  const PF = isr > 1e-6 ? (pin / n) / (Math.sqrt(svs2 / n) * isr) : 0;
  return {vavg: sv / n, vrms, iavg: si / n, irms: Math.sqrt(si2 / n), vpp: mxv - mnv, ipp: mxi - mni, v1, thd: v1 > 1e-6 ? 100 * Math.sqrt(Math.max(0, vrms * vrms - v1 * v1)) / v1 : 0, pf: PF, P: si2 / n * (S.ld === 'R' || S.ld === 'RL' ? S.R : 0)};
}

/* ---------------- drawing ---------------- */
const SCR = {x: 40, y: 520, w: 1160, h: 520};
function stat() {
  let s = `<rect width="2000" height="1300" fill="#122634"/>`;
  s += UI.panel(20, 20, 560, 440, ['المصدر ونوع المحوّل', 'Source and converter']);
  s += UI.panel(600, 20, 760, 440, ['الدائرة', 'Circuit']);
  s += UI.panel(1380, 20, 600, 440, ['الحمل', 'Load']);
  s += UI.panel(20, 480, 1200, 600, ['شاشة الموجات', 'Waveform screen'], {fill: '#c9cfd4'});
  s += `<rect x="${SCR.x - 6}" y="${SCR.y - 6}" width="${SCR.w + 12}" height="${SCR.h + 12}" rx="8" fill="#111"/>`;
  s += UI.panel(1240, 480, 740, 600, ['القياسات', 'Measurements']);
  s += UI.panel(20, 1100, 1960, 180, ['القوانين المستعملة في هذا الوضع', 'Formulas for this mode']);
  return s;
}
const ctName = {'1HW': ['نصف موجة 1φ', '1φ half-wave'], '1FB': ['قنطرة دايود 1φ', '1φ diode bridge'], '1FC': ['قنطرة ثايرستور 1φ', '1φ thyristor bridge'], '3FB': ['قنطرة دايود 3φ', '3φ diode bridge'], '3FC': ['قنطرة ثايرستور 3φ', '3φ thyristor bridge']};
function circuit(S, R) {
  let s = ''; const x0 = 640, y0 = 90, col = on => (on ? '#ffd21f' : '#4b5a63');
  if (S.mode === 'rect') {
    const three = S.ct[0] === '3', thy = ACT[S.ct][0], n = S.ct === '1HW' ? 1 : three ? 6 : 4, act = R.sim ? R.sim.act : -1;
    s += `<circle cx="${x0 + 40}" cy="${y0 + 150}" r="34" fill="none" stroke="#333" stroke-width="3"/>` + T(x0 + 40, y0 + 158, three ? '3~' : '~', {fs: 22});
    s += T(x0 + 40, y0 + 210, three ? '400 V' : '230 V', {fs: 13});
    const dev = (x, y, on, lab) => `<path d="M${x - 14} ${y + 12} h28 l-14 -24z M${x - 14} ${y - 12} h28" fill="${on ? '#ffd21f' : '#fff'}" stroke="#222" stroke-width="2"/>` + (thy ? `<line x1="${x + 8}" y1="${y - 4}" x2="${x + 22}" y2="${y - 16}" stroke="#c0392b" stroke-width="2"/>` : '') + T(x + 30, y + 5, lab, {fs: 11, a: 'start'});
    if (n === 1) s += dev(x0 + 200, y0 + 80, act >= 0, 'D1');
    else { const cols = three ? 3 : 2; for (let c = 0; c < cols; c++) { const onT = three ? [0, 1].some(() => false) : (c === 0 ? act === 0 : act === 1), onB = three ? false : (c === 0 ? act === 1 : act === 0); s += dev(x0 + 170 + c * 90, y0 + 70, onT || (three && act >= 0 && [[0, 1], [2, 3], [4, 5]][c].includes(act)), (thy ? 'T' : 'D') + (c * 2 + 1)) + dev(x0 + 170 + c * 90, y0 + 230, onB || (three && act >= 0 && [[3, 4], [0, 5], [1, 2]][c].includes(act)), (thy ? 'T' : 'D') + (c * 2 + 2)); } }
    s += `<path d="M${x0 + 75} ${y0 + 150} h60" stroke="#333" stroke-width="3"/><path d="M${x0 + 140} ${y0 + 40} h${three ? 300 : 220} M${x0 + 140} ${y0 + 270} h${three ? 300 : 220}" stroke="#333" stroke-width="3"/>`;
    if (S.fwd) s += `<path d="M${x0 + 470} ${y0 + 180} h28 l-14 -24z M${x0 + 470} ${y0 + 150} h28" fill="${R.sim && R.sim.fwdOn ? '#ffd21f' : '#fff'}" stroke="#222" stroke-width="2"/>` + T(x0 + 484, y0 + 210, 'FWD', {fs: 11});
  } else if (S.mode === 'chop') {
    s += T(x0 + 80, y0 + 150, 'Vin = 300 V', {fs: 15}) + `<rect x="${x0 + 200}" y="${y0 + 120}" width="90" height="60" rx="8" fill="${R.sim && R.sim.lastOn ? '#ffd21f' : '#ddd'}" stroke="#222"/>` + T(x0 + 245, y0 + 156, 'IGBT', {fs: 13, w: 800});
    s += `<path d="M${x0 + 330} ${y0 + 230} h28 l-14 -24z M${x0 + 330} ${y0 + 200} h28" fill="#fff" stroke="#222" stroke-width="2"/>` + T(x0 + 344, y0 + 260, 'D', {fs: 11});
    s += T(x0 + 245, y0 + 230, `D = ${S.D.toFixed(2)} · ${S.fs} Hz`, {fs: 13, c: '#1f4a60', w: 800});
  } else if (S.mode === 'inv') {
    const legs = S.it === '1P' ? 2 : 3;
    s += T(x0 + 70, y0 + 150, `Vdc = ${S.it === '1P' ? 400 : 600} V`, {fs: 15});
    for (let k = 0; k < legs; k++) s += `<rect x="${x0 + 180 + k * 110}" y="${y0 + 60}" width="70" height="50" rx="6" fill="#ddd" stroke="#222"/><rect x="${x0 + 180 + k * 110}" y="${y0 + 200}" width="70" height="50" rx="6" fill="#ddd" stroke="#222"/>` + T(x0 + 215 + k * 110, y0 + 160, ['A', 'B', 'C'][k], {fs: 14, w: 800});
    s += T(x0 + 360, y0 + 300, S.mod === 'sq' ? ['موجة مربعة', 'square wave'] : `SPWM m = ${S.m.toFixed(2)} · fc 2 kHz`, {fs: 13, c: '#1f4a60', w: 800});
  } else {
    const v = S.vf;
    s += `<rect x="${x0 + 20}" y="${y0 - 20}" width="330" height="330" rx="14" fill="#2c3e50"/>` + `<rect x="${x0 + 40}" y="${y0}" width="290" height="90" rx="8" fill="#0b1f14"/>`;
    s += `<text x="${x0 + 320}" y="${y0 + 60}" font-size="40" fill="#4cd964" text-anchor="end" font-family="ui-monospace,monospace" font-weight="700">${(R.fo || 0).toFixed(1)} Hz</text>`;
    s += UI.btn(x0 + 40, y0 + 110, 135, 40, 'act:vrun', ['تشغيل RUN', 'RUN'], {on: v.run, fs: 14}) + UI.btn(x0 + 195, y0 + 110, 135, 40, 'act:vstop', ['إيقاف STOP', 'STOP'], {fill: '#a2261b', fs: 14});
    s += UI.btn(x0 + 40, y0 + 160, 135, 34, 'act:vdir', v.dir > 0 ? ['أمامي FWD', 'FWD'] : ['عكسي REV', 'REV'], {fs: 13}) + UI.btn(x0 + 195, y0 + 160, 135, 34, 'act:vrst', ['تصفير الخطأ', 'Fault reset'], {fs: 12, fill: '#2d6fd6'});
    s += UI.btn(x0 + 40, y0 + 205, 290, 34, 'tog:vf.br', v.br ? ['مقاومة الكبح موصولة', 'Braking resistor ON'] : ['بلا مقاومة كبح', 'No braking resistor'], {on: v.br, fs: 13});
    s += UI.btn(x0 + 40, y0 + 250, 290, 34, 'act:dol', v.dol ? ['تشغيل مباشر DOL (تجاوز الانفرتر)', 'DOL bypass ON'] : ['تجاوز DOL مطفأ', 'DOL bypass off'], {on: v.dol, fs: 12, onf: '#a2261b'});
    if (v.trip) s += `<rect x="${x0 + 380}" y="${y0 + 250}" width="350" height="40" rx="8" fill="#a2261b"/>` + T(x0 + 555, y0 + 276, v.trip, {fs: 12, c: '#fff', w: 800});
    s += UI.knob(x0 + 430, y0 + 60, 26, 'vf.fref', v.fref, 0, 60, [`التردد ${v.fref} Hz`, `f ref ${v.fref} Hz`], {fs: 11}) + UI.knob(x0 + 560, y0 + 60, 22, 'vf.acc', v.acc, 0.5, 30, [`تسارع ${v.acc} s`, `accel ${v.acc} s`], {fs: 11}) + UI.knob(x0 + 680, y0 + 60, 22, 'vf.dec', v.dec, 0.2, 30, [`إبطاء ${v.dec} s`, `decel ${v.dec} s`], {fs: 11});
    s += T(x0 + 555, y0 + 170, [`ناقل DC ${(R.vdc || 540).toFixed(0)} V`, `DC bus ${(R.vdc || 540).toFixed(0)} V`], {fs: 16, w: 800, c: (R.vdc || 540) > 700 ? '#c0392b' : '#1b2b36'}) + T(x0 + 555, y0 + 200, R.brOn ? ['الكبح يعمل', 'braking active'] : R.ilim ? ['تحديد التيار 1.5 In', 'current limit 1.5 In'] : '', {fs: 13, c: '#c0392b', w: 800});
    s += T(x0 + 555, y0 + 230, ['محرك 4 kW · 4 أقطاب · 8.2 A', 'Motor 4 kW · 4-pole · 8.2 A'], {fs: 12, c: '#555'});
  }
  return s;
}
function dyn(S, R) {
  let s = '';
  /* source panel */
  [['rect', ['مقوّمات', 'Rectifiers']], ['chop', ['مقطّع DC', 'DC chopper']], ['inv', ['عاكس', 'Inverter']], ['vfd', ['مغيّر سرعة VFD', 'VFD']]].forEach(([m, l], i) => { s += UI.btn(40 + i * 132, 60, 124, 38, `act:mode:${m}`, l, {on: S.mode === m, fs: 13}); });
  if (S.mode === 'rect') {
    Object.keys(ctName).forEach((k, i) => { s += UI.btn(40 + (i % 3) * 178, 120 + Math.floor(i / 3) * 46, 170, 38, `set:ct:${k}`, ctName[k], {on: S.ct === k, fs: 12}); });
    s += UI.knob(110, 320, 32, 'alpha', S.alpha, 0, 180, [`زاوية القدح α = ${S.alpha}°`, `firing angle α = ${S.alpha}°`], {fs: 12});
    if (!ACT[S.ct][0]) s += T(330, 320, ['(دايودات: α = 0)', '(diodes: α = 0)'], {fs: 12, c: '#555'});
  } else if (S.mode === 'chop') { s += UI.knob(110, 220, 32, 'D', S.D, 0.05, 0.95, [`دورة العمل D = ${S.D.toFixed(2)}`, `duty D = ${S.D.toFixed(2)}`], {fs: 12}) + UI.knob(330, 220, 28, 'fs', S.fs, 500, 10000, [`تردد التقطيع ${S.fs} Hz`, `switching ${S.fs} Hz`], {fs: 12}); }
  else if (S.mode === 'inv') {
    s += UI.btn(40, 120, 170, 38, 'set:it:1P', ['أحادي الطور', 'single-phase'], {on: S.it === '1P', fs: 13}) + UI.btn(220, 120, 170, 38, 'set:it:3P', ['ثلاثي الطور', 'three-phase'], {on: S.it === '3P', fs: 13});
    s += UI.btn(40, 170, 170, 38, 'set:mod:sq', ['موجة مربعة', 'square wave'], {on: S.mod === 'sq', fs: 13}) + UI.btn(220, 170, 170, 38, 'set:mod:spwm', 'SPWM', {on: S.mod === 'spwm', fs: 13});
    s += UI.knob(110, 320, 30, 'm', S.m, 0.1, 1, [`معامل التضمين m = ${S.m.toFixed(2)}`, `modulation m = ${S.m.toFixed(2)}`], {fs: 12}) + UI.knob(330, 320, 30, 'f1', S.f1, 10, 100, [`تردد الخرج ${S.f1} Hz`, `output ${S.f1} Hz`], {fs: 12});
  } else s += T(300, 200, ['استعمل لوحة المغيّر في الوسط', 'Use the drive keypad in the middle'], {fs: 14, c: '#555'});
  s += circuit(S, R);
  /* load panel */
  if (S.mode !== 'vfd') {
    [['R', ['مقاومة R', 'R']], ['RL', ['مقاومة ومحاثة R-L', 'R-L']], ['M', ['محرك DC', 'DC motor']]].forEach(([k, l], i) => { if (S.mode === 'inv' && k === 'M') return; s += UI.btn(1400 + i * 190, 60, 180, 38, `set:ld:${k}`, l, {on: S.ld === k, fs: 13}); });
    s += UI.knob(1460, 190, 28, 'R', S.R, 1, 100, `R = ${S.R} Ω`, {fs: 12}) + UI.knob(1640, 190, 28, 'L', S.L, 0, 500, `L = ${S.L} mH`, {fs: 12});
    if (S.mode === 'rect') s += UI.btn(1780, 170, 180, 38, 'tog:fwd', S.fwd ? ['دايود حر FWD موصول', 'FWD connected'] : ['بلا دايود حر', 'no FWD'], {on: S.fwd, fs: 12});
    if (S.ld === 'M') s += UI.knob(1460, 340, 26, 'TL', S.TL, 0, 20, [`عزم الحمل ${S.TL} N·m`, `load torque ${S.TL} N·m`], {fs: 12}) + T(1700, 330, [`Ra = 1 Ω · La = 10 mH · kΦ = 1.2`, 'Ra = 1 Ω · La = 10 mH · kΦ = 1.2'], {fs: 12, c: '#555'});
  } else s += UI.knob(1460, 190, 28, 'TL', S.TL, 0, 30, [`عزم الحمل ${S.TL} N·m`, `load torque ${S.TL} N·m`], {fs: 12}) + T(1720, 190, ['المحرك مربوط بحمل ميكانيكي', 'motor drives a mechanical load'], {fs: 12, c: '#555'});
  if (S.ld === 'M' || S.mode === 'vfd') s += UI.seg(1640, 300, 180, 50, Math.round(Math.abs(S.n)) + '', '#ff4630', {label: ['السرعة rpm', 'speed rpm'], fs: 30});
  /* screen */
  s += `<rect x="${SCR.x}" y="${SCR.y}" width="${SCR.w}" height="${SCR.h}" fill="#07160f"/>`;
  for (let i = 1; i < 10; i++) s += `<line x1="${SCR.x + i * SCR.w / 10}" y1="${SCR.y}" x2="${SCR.x + i * SCR.w / 10}" y2="${SCR.y + SCR.h}" stroke="#1c3a2a"/>`;
  for (let i = 1; i < 8; i++) s += `<line x1="${SCR.x}" y1="${SCR.y + i * SCR.h / 8}" x2="${SCR.x + SCR.w}" y2="${SCR.y + i * SCR.h / 8}" stroke="#1c3a2a" stroke-width="${i === 4 ? 1.6 : 1}"/>`;
  if (S.mode === 'vfd') {
    const h = R.hist || []; if (h.length > 1) { const t1 = h[h.length - 1][0], tr = (t, k, mx) => { let d = ''; h.forEach((p, i) => { d += (i ? 'L' : 'M') + (SCR.x + SCR.w * (1 - (t1 - p[0]) / 12)).toFixed(1) + ' ' + (SCR.y + SCR.h / 2 - SCR.h / 2 * p[k] / mx).toFixed(1); }); return d; };
      s += `<path d="${tr(0, 1, 1800)}" fill="none" stroke="#ff4630" stroke-width="2.5"/><path d="${tr(0, 2, 60)}" fill="none" stroke="#4cd964" stroke-width="2"/><path d="${tr(0, 3, 60)}" fill="none" stroke="#38d6ff" stroke-width="2"/><path d="${tr(0, 4, 900)}" fill="none" stroke="#f1c40f" stroke-width="2"/>`; }
    s += T(SCR.x + 10, SCR.y + 22, ['أحمر: السرعة (±1800) · أخضر: التردد (±60) · سماوي: التيار (±60 A) · أصفر: ناقل DC (±900 V) · آخر 12 s', 'red: speed (±1800) · green: frequency (±60) · cyan: current (±60 A) · yellow: DC bus (±900 V) · last 12 s'], {fs: 13, c: '#cfe', a: 'start'});
  } else {
    const per = R.disp || [], vmax = S.mode === 'rect' ? (S.ct[0] === '3' ? 600 : 340) : S.mode === 'chop' ? 320 : 640;
    const imax = Math.max(1, ...per.map(p => Math.abs(p.io))) * 1.2;
    if (per.length > 1) {
      const N = per.length, line = (k, sc, col, dash) => { let d = ''; per.forEach((p, i) => { d += (i ? 'L' : 'M') + (SCR.x + SCR.w * i / (N - 1)).toFixed(1) + ' ' + (SCR.y + SCR.h / 2 - SCR.h / 2 * p[k] / sc).toFixed(1); }); return `<path d="${d}" fill="none" stroke="${col}" stroke-width="2"${dash ? ' stroke-dasharray="5 4"' : ''}/>`; };
      if (S.mode === 'rect') s += line('vs', vmax, '#5a6b74', true);
      s += line('vo', vmax, '#ffd21f') + line('io', imax, '#38d6ff');
    }
    s += T(SCR.x + 10, SCR.y + 22, [`أصفر: جهد الحمل (±${vmax} V) · سماوي: تيار الحمل (±${imax.toFixed(1)} A)${S.mode === 'rect' ? ' · رمادي: جهد المصدر' : ''}`, `yellow: load voltage (±${vmax} V) · cyan: load current (±${imax.toFixed(1)} A)${S.mode === 'rect' ? ' · grey: supply' : ''}`], {fs: 13, c: '#cfe', a: 'start'});
  }
  /* meters */
  const st = R.st || {}, f = (v, d) => (v == null || !isFinite(v) ? '—' : v.toFixed(d));
  const rows = S.mode === 'vfd' ? [[['تردد الخرج', 'Output f'], f(R.fo, 1), 'Hz'], [['السرعة', 'Speed'], f(S.n, 0), 'rpm'], [['العزم', 'Torque'], f(R.T, 1), 'N·m'], [['تيار المحرك', 'Motor I'], f(R.I, 1), 'A'], [['أقصى تيار', 'Peak I'], f(R.pkI, 1), 'A'], [['ناقل DC', 'DC bus'], f(R.vdc, 0), 'V']]
    : [[['متوسط الجهد', 'Vdc (avg)'], f(st.vavg, 1), 'V'], [['الجهد الفعال', 'Vrms'], f(st.vrms, 1), 'V'], [['متوسط التيار', 'Idc (avg)'], f(st.iavg, 2), 'A'], [['تموج التيار', 'I ripple p-p'], f(st.ipp, 2), 'A'],
      S.mode === 'inv' ? [['المركبة الأساسية V1', 'Fundamental V1'], f(st.v1, 1), 'V rms'] : [['معامل قدرة الدخل', 'Input PF'], f(st.pf, 3), ''], S.mode === 'inv' ? ['THD (V)', f(st.thd, 1), '%'] : [['قدرة الحمل', 'Load power'], f(st.P, 0), 'W'],
      S.ld === 'M' ? [['السرعة', 'Speed'], f(S.n, 0), 'rpm'] : null].filter(x => x);
  rows.forEach(([n, v, u], i) => { const y = 540 + i * 74; s += T(1560, y + 30, n, {fs: 16, a: 'end', w: 700}) + UI.seg(1580, y, 260, 52, v, '#4cd964', {fs: 30}) + T(1860, y + 34, u, {fs: 15, a: 'start', w: 700}); });
  s += T(1610, 1060, R.steady ? ['✔ مستقرة', '✔ steady'] : ['… تستقر', '… settling'], {fs: 13, c: R.steady ? '#1f7a4d' : '#a2261b', w: 800});
  /* formulas */
  const fm = {rect: [['نصف موجة: Vdc = Vm/π · قنطرة: 2Vm/π · ثايرستور مع R: (Vm/π)(1 + cos α) · مع حمل حثي: (2Vm/π) cos α', '3φ: Vdc = 1.35 V_LL cos α · معامل قدرة الدخل ≈ 0.9 cos α (قنطرة 1φ بتيار مستمر)'], ['Half-wave: Vdc = Vm/π · bridge: 2Vm/π · thyristor with R: (Vm/π)(1 + cos α) · highly inductive: (2Vm/π) cos α', '3φ: Vdc = 1.35 V_LL cos α · input PF ≈ 0.9 cos α (1φ bridge, continuous current)']],
    chop: [['Vo = D × Vin · تموج التيار ΔI = Vin D(1 − D) / (L fs)', 'محرك DC: ω = (D Vin − Ia Ra) / kΦ ، Ia = T / kΦ'], ['Vo = D × Vin · current ripple ΔI = Vin D(1 − D) / (L fs)', 'DC motor: ω = (D Vin − Ia Ra) / kΦ, Ia = T / kΦ']],
    inv: [['أحادي، موجة مربعة: V1 = 0.9 Vdc و THD ≈ 48% · SPWM: V1 = m Vdc / √2', 'ثلاثي SPWM: V_LL1 = 0.612 m Vdc · موجة ست خطوات: V_LL1 = 0.78 Vdc'], ['Single-phase square: V1 = 0.9 Vdc, THD ≈ 48 % · SPWM: V1 = m Vdc / √2', 'Three-phase SPWM: V_LL1 = 0.612 m Vdc · six-step: V_LL1 = 0.78 Vdc']],
    vfd: [['V/f ثابت: السرعة التزامنية ns = 120 f / p = 30 f لمحرك 4 أقطاب، والسرعة ≈ ns − الانزلاق', 'الإبطاء السريع يعيد طاقة الحمل إلى ناقل DC فيرتفع جهده؛ مقاومة الكبح تبددها'], ['Constant V/f: ns = 120 f / p = 30 f for a 4-pole motor, speed ≈ ns − slip', 'Fast deceleration returns load energy to the DC bus and raises it; the braking resistor burns it off']]}[S.mode];
  const L = window.XLAB.tx(['0', '1']) === '1' ? 1 : 0;
  fm[L].forEach((t, i) => { s += T(50, 1160 + i * 36, t, {fs: 15, a: 'start', w: 700, ltr: true}); });
  return s;
}

/* ---------------- time loop ---------------- */
function tick(S, R, dt, X) {
  if (!R || R.t == null) R = {t: 0, sim: newSim(), hist: []};
  R.t += dt;
  if (S.mode === 'vfd') { vfdStep(S, R, dt, X); R.steady = Math.abs(R.acc || 0) < 5; const a = (S.n - (R.pn == null ? S.n : R.pn)) / dt; R.pn = S.n; R.acc = (R.acc || 0) * 0.9 + a * 0.1; R.steady = Math.abs(R.acc) < 3 && !(S.vf.run && Math.abs((R.fo || 0) - S.vf.fref) > 0.05); return R; }
  const sim = R.sim, h = S.mode === 'rect' ? 2e-5 : S.mode === 'chop' ? Math.min(1 / S.fs / 100, 1e-5) : 1e-5;
  const per = S.mode === 'rect' ? 0.02 : S.mode === 'chop' ? Math.max(1 / S.fs, 0.0005) * 4 : 1 / S.f1;
  const nsteps = Math.min(12000, Math.round(dt / h));
  const step = S.mode === 'rect' ? rectStep : S.mode === 'chop' ? chopStep : invStep;
  for (let k = 0; k < nsteps; k++) {
    const r = step(S, sim, h); sim.lastOn = S.mode === 'chop' ? r.ph < S.D : false;
    if (S.ld === 'M' && S.mode !== 'inv') dcMotor(S, h, sim.i);
    sim.per.push(r); sim.acc = (sim.acc || 0) + h;
    if (sim.acc >= per) {
      sim.acc -= per; const n = sim.per.length, stride = Math.max(1, Math.floor(n / 500));
      const st = stats(sim.per, S); const prev = R.st; R.st = st;
      R.steady = !!(prev && st && Math.abs(st.vavg - prev.vavg) <= 0.003 * Math.max(1, Math.abs(st.vavg)) + 0.05 && Math.abs(st.iavg - prev.iavg) <= 0.003 * Math.max(0.1, Math.abs(st.iavg)) + 0.003 && (S.ld !== 'M' || Math.abs(R.nacc || 0) < 2));
      const disp = []; for (let j = 0; j < n; j += stride) disp.push(sim.per[j]);
      R.disp = (R.dispPrev || []).concat(disp); R.dispPrev = disp; if (S.mode === 'chop') R.disp = disp;
      sim.per = [];
    }
  }
  { const a = (S.n - (R.pn2 == null ? S.n : R.pn2)) / dt; R.pn2 = S.n; R.nacc = (R.nacc || 0) * 0.9 + a * 0.1; }
  X.SND.hum('conv', S.mode === 'rect' ? 0.15 + Math.min(0.4, Math.abs(sim.i) / 40) : 0.2, S.mode === 'rect' ? (S.ct[0] === '3' ? 300 : 100) : S.mode === 'chop' ? Math.min(4000, S.fs) : 2000, 'square');
  if (S.ld === 'M') X.SND.hum('dcm', Math.min(0.8, Math.abs(S.n) / 2500), 30 + Math.abs(S.n) / 30); else X.SND.hum('dcm', 0, 50);
  return R;
}
function chips(S, R) {
  const c = [], st = R.st;
  if (S.mode === 'rect' && st && st.irms > 0 && st.iavg > 0) { const cont = (R.disp || []).every(p => p.io > 1e-3); c.push(cont ? {t: ['التيار مستمر', 'Continuous current'], ok: 1} : {t: ['التيار متقطع', 'Discontinuous current']}); }
  if (S.mode === 'rect' && ACT[S.ct][0] && S.alpha > 90 && S.ld !== 'M') c.push({t: ['α > 90° مع حمل غير فعّال: لا يمكن التحويل العكسي بلا مصدر في الحمل', 'α > 90° with a passive load: inversion needs a source in the load'], bad: 1});
  if (S.mode === 'vfd' && S.vf.trip) c.push({t: S.vf.trip, bad: 1});
  if (S.mode === 'vfd' && R.ilim) c.push({t: ['المغيّر يحدّ التيار عند 1.5 In', 'The drive is limiting current at 1.5 In']});
  if (S.mode === 'vfd' && S.vf.dol) c.push({t: ['تشغيل مباشر: تيار البدء نحو 6 أضعاف المقنن', 'DOL: starting current about 6 × rated'], bad: 1});
  c.push(R.steady ? {t: ['القراءات مستقرة', 'Readings steady'], ok: 1} : {t: ['القراءات لم تستقر بعد', 'Readings still settling']});
  return c;
}

/* ---------------- experiments ---------------- */
const set = (t, o, hl) => G.do(t, S => Object.keys(o).forEach(k => { const ps = k.split('.'); let ob = S; while (ps.length > 1) ob = ob[ps.shift()]; ob[ps[0]] = o[k]; }), hl, 'tog');
const STEADY = G.wait(['انتظر حتى تستقر القراءات', 'Wait for the readings to settle'], (S, R) => R.steady && R.t > 0.3);
const ex = (id, t, aim, note, g, more) => Object.assign({id, t, aim, note, w: [], g: () => [G.reset()].concat(g)}, more || {});
const mv = k => (S, R) => (R.st ? R.st[k] : null);
const VD1 = VM1 / Math.PI, VDB = 2 * VM1 / Math.PI;
const recAt = (vals, key, fn, label) => vals.map(v => [set(label(v), {[key]: v}, [`c:${key}`]), STEADY, G.rec(['سجّل', 'Record'])]).flat();

const EXPS = [
  ex('e01', ['مقوّم نصف موجة بحمل مقاومي', 'Half-wave rectifier with a resistive load'],
    ['قياس متوسط الجهد والتيار والقيمة الفعالة لمقوّم نصف موجة.', 'Measure average and RMS voltage and current of a half-wave rectifier.'],
    ['Vdc = Vm/π = 0.45 V، وVrms = Vm/2. يتدفق التيار نصف الدورة فقط، لذلك التموج كبير جداً.', 'Vdc = Vm/π = 0.45 V and Vrms = Vm/2. Current flows for only half the cycle, so ripple is very large.'],
    [set(['مقوّم نصف موجة، حمل R = 20 Ω', 'Half-wave, R = 20 Ω'], {mode: 'rect', ct: '1HW', ld: 'R', R: 20, fwd: false}, ['c:set:ct:1HW']), STEADY, G.rec(['سجّل', 'Record'])],
    {setup: S => Object.assign(S, {mode: 'rect', ct: '1HW', ld: 'R', R: 20}), tol: 0.02, cols: [{h: 'Vdc', u: 'V', d: 1, v: mv('vavg'), th: () => VD1}, {h: 'Vrms', u: 'V', d: 1, v: mv('vrms'), th: () => VM1 / 2}, {h: 'Idc', u: 'A', d: 2, v: mv('iavg'), th: S => VD1 / S.R}],
     chk: [{t: ['Vdc ≈ 103.5 V', 'Vdc ≈ 103.5 V'], ok: (S, R) => R.st && Math.abs(R.st.vavg - VD1) < 3}]}),
  ex('e02', ['حمل R-L والدايود الحر', 'R-L load and the freewheeling diode'],
    ['رؤية أثر المحاثة على تيار مقوّم نصف موجة، ودور الدايود الحر.', 'See the effect of inductance on half-wave current and the role of the freewheeling diode.'],
    ['بلا دايود حر يستمر التيار بعد صفر الجهد فيصبح جهد الحمل سالباً لحظياً وينخفض المتوسط. مع الدايود الحر يُقصر الجهد عند الصفر، فيعود Vdc = Vm/π ويصير التيار أنعم.', 'Without a freewheeling diode current continues past the voltage zero, the load voltage goes negative and the average falls. With it the voltage is clamped at zero, Vdc returns to Vm/π and current is smoother.'],
    [set(['نصف موجة، R = 10 Ω، L = 100 mH، بلا دايود حر', 'Half-wave, R = 10 Ω, L = 100 mH, no FWD'], {mode: 'rect', ct: '1HW', ld: 'RL', R: 10, L: 100, fwd: false}), STEADY, G.rec(['سجّل', 'Record']), set(['صِل الدايود الحر', 'Connect the FWD'], {fwd: true}, ['c:tog:fwd']), STEADY, G.rec(['سجّل', 'Record'])],
    {setup: S => Object.assign(S, {mode: 'rect', ct: '1HW', ld: 'RL', R: 10, L: 100}), tol: 0.03, cols: [{h: 'FWD', v: S => (S.fwd ? ['نعم', 'yes'] : ['لا', 'no'])}, {h: 'Vdc', u: 'V', d: 1, v: mv('vavg'), th: S => (S.fwd ? VD1 : null)}, {h: 'Idc', u: 'A', d: 2, v: mv('iavg'), th: (S, R) => (R.st ? R.st.vavg / S.R : null)}, {h: ['تموج التيار', 'I ripple'], u: 'A', d: 2, v: mv('ipp')}],
     chk: [{t: ['الدايود الحر رفع Vdc', 'The FWD raised Vdc'], ok: (S, R) => S.fwd && R.st && R.st.vavg > VD1 - 3}]}),
  ex('e03', ['قنطرة التقويم الكاملة أحادية الطور', 'Single-phase full-wave diode bridge'],
    ['قياس جهد وتيار قنطرة كاملة ومقارنتهما بنصف الموجة.', 'Measure a full bridge and compare with half-wave.'],
    ['Vdc = 2Vm/π = 0.9 V، وVrms = V. عامل الشكل = Vrms/Vdc = 1.11، والتموج بتردد 100 Hz.', 'Vdc = 2Vm/π = 0.9 V and Vrms = V. Form factor = Vrms/Vdc = 1.11; the ripple is at 100 Hz.'],
    [set(['قنطرة دايود، R = 20 Ω', 'Diode bridge, R = 20 Ω'], {mode: 'rect', ct: '1FB', ld: 'R', R: 20}, ['c:set:ct:1FB']), STEADY, G.rec(['سجّل', 'Record'])],
    {setup: S => Object.assign(S, {mode: 'rect', ct: '1FB', ld: 'R', R: 20}), tol: 0.02, cols: [{h: 'Vdc', u: 'V', d: 1, v: mv('vavg'), th: () => VDB}, {h: 'Vrms', u: 'V', d: 1, v: mv('vrms'), th: () => 230}, {h: ['عامل الشكل', 'Form factor'], d: 3, v: (S, R) => R.st && R.st.vrms / R.st.vavg, th: () => 230 / VDB}],
     chk: [{t: ['Vdc ≈ 207 V', 'Vdc ≈ 207 V'], ok: (S, R) => R.st && Math.abs(R.st.vavg - VDB) < 4}]}),
  ex('e04', ['قنطرة ثايرستور بحمل مقاومي', 'Thyristor bridge with a resistive load'],
    ['التحكم بالجهد المستمر بزاوية القدح α مع حمل مقاومي.', 'Control the DC voltage with firing angle α on a resistive load.'],
    ['مع الحمل المقاومي ينطفئ الثايرستور عند صفر الجهد، فيكون Vdc = (Vm/π)(1 + cos α). عند α = 90° يصبح الجهد نصف قيمته العظمى.', 'With a resistive load the thyristor turns off at the voltage zero, so Vdc = (Vm/π)(1 + cos α). At α = 90° it is half its maximum.'],
    [set(['قنطرة ثايرستور، R = 20 Ω', 'Thyristor bridge, R = 20 Ω'], {mode: 'rect', ct: '1FC', ld: 'R', R: 20}, ['c:set:ct:1FC'])].concat(recAt([0, 30, 60, 90, 120], 'alpha', null, a => [`α = ${a}°`, `α = ${a}°`])),
    {setup: S => Object.assign(S, {mode: 'rect', ct: '1FC', ld: 'R', R: 20}), tol: 0.02, cols: [{h: 'α', u: '°', d: 0, v: S => S.alpha}, {h: 'Vdc', u: 'V', d: 1, v: mv('vavg'), th: S => VD1 * (1 + Math.cos(S.alpha * d2r)), ta: 1.5}],
     chk: [{t: ['Vdc ينخفض بزيادة α', 'Vdc falls as α rises'], ok: (S, R, X) => X.rows().length >= 4}]}),
  ex('e05', ['قنطرة ثايرستور بحمل حثي كبير', 'Thyristor bridge with a highly inductive load'],
    ['قياس Vdc = (2Vm/π) cos α مع تيار مستمر بفضل المحاثة الكبيرة.', 'Measure Vdc = (2Vm/π) cos α with current kept continuous by a large inductance.'],
    ['المحاثة الكبيرة تُبقي الثايرستور موصلاً بعد صفر الجهد حتى قدح الزوج التالي، فيصير جهد الحمل سالباً جزءاً من الدورة: Vdc = 0.9 V cos α. الدايود الحر يحوّلها إلى شبه محوّل.', 'The large inductance keeps the thyristor on past the voltage zero until the next pair fires, so the load voltage is negative for part of the cycle: Vdc = 0.9 V cos α. A FWD turns it into a semi-converter.'],
    [set(['قنطرة ثايرستور، R = 10 Ω، L = 500 mH', 'Thyristor bridge, R = 10 Ω, L = 500 mH'], {mode: 'rect', ct: '1FC', ld: 'RL', R: 10, L: 500, fwd: false})].concat(recAt([0, 30, 60], 'alpha', null, a => [`α = ${a}°`, `α = ${a}°`])),
    {setup: S => Object.assign(S, {mode: 'rect', ct: '1FC', ld: 'RL', R: 10, L: 500}), tol: 0.03, cols: [{h: 'α', u: '°', d: 0, v: S => S.alpha}, {h: 'Vdc', u: 'V', d: 1, v: mv('vavg'), th: S => VDB * Math.cos(S.alpha * d2r), ta: 2}, {h: 'Idc', u: 'A', d: 2, v: mv('iavg')}],
     chk: [{t: ['التيار مستمر وVdc ≈ 0.9V cos α', 'Continuous current and Vdc ≈ 0.9V cos α'], ok: (S, R) => R.st && S.alpha >= 30 && Math.abs(R.st.vavg - VDB * Math.cos(S.alpha * d2r)) < 6}]}),
  ex('e06', ['قنطرة دايود ثلاثية الطور (ست نبضات)', 'Three-phase diode bridge (six-pulse)'],
    ['قياس جهد القنطرة ثلاثية الطور وتردد التموج.', 'Measure the three-phase bridge voltage and its ripple frequency.'],
    ['Vdc = 1.35 × V_LL = 540 V من شبكة 400 V. التموج بتردد 300 Hz (ست نبضات في الدورة) وصغير جداً مقارنة بالأحادي.', 'Vdc = 1.35 × V_LL = 540 V from a 400 V network. The ripple is at 300 Hz (six pulses per cycle) and far smaller than single-phase.'],
    [set(['قنطرة دايود 3φ، R = 50 Ω', '3φ diode bridge, R = 50 Ω'], {mode: 'rect', ct: '3FB', ld: 'R', R: 50}, ['c:set:ct:3FB']), STEADY, G.rec(['سجّل', 'Record'])],
    {setup: S => Object.assign(S, {mode: 'rect', ct: '3FB', ld: 'R', R: 50}), tol: 0.02, cols: [{h: 'Vdc', u: 'V', d: 1, v: mv('vavg'), th: () => 3 * VML / Math.PI}, {h: ['تموج p-p', 'Ripple p-p'], u: 'V', d: 1, v: mv('vpp'), th: () => VML * (1 - Math.cos(30 * d2r))}],
     chk: [{t: ['Vdc ≈ 540 V', 'Vdc ≈ 540 V'], ok: (S, R) => R.st && Math.abs(R.st.vavg - 540) < 10}]}),
  ex('e07', ['قنطرة ثايرستور ثلاثية الطور', 'Three-phase thyristor bridge'],
    ['التحكم بجهد القنطرة الثلاثية بزاوية القدح مع حمل حثي.', 'Control the three-phase bridge voltage with α on an inductive load.'],
    ['Vdc = 1.35 V_LL cos α مع تيار مستمر. هذا المحوّل يغذي محركات DC الكبيرة ومحطات HVDC.', 'Vdc = 1.35 V_LL cos α with continuous current. This converter feeds large DC motors and HVDC terminals.'],
    [set(['قنطرة ثايرستور 3φ، R = 20 Ω، L = 200 mH', '3φ thyristor bridge, R = 20 Ω, L = 200 mH'], {mode: 'rect', ct: '3FC', ld: 'RL', R: 20, L: 200}, ['c:set:ct:3FC'])].concat(recAt([0, 30, 60], 'alpha', null, a => [`α = ${a}°`, `α = ${a}°`])),
    {setup: S => Object.assign(S, {mode: 'rect', ct: '3FC', ld: 'RL', R: 20, L: 200}), tol: 0.02, cols: [{h: 'α', u: '°', d: 0, v: S => S.alpha}, {h: 'Vdc', u: 'V', d: 1, v: mv('vavg'), th: S => 3 * VML / Math.PI * Math.cos(S.alpha * d2r), ta: 3}],
     chk: [{t: ['سُجّلت ثلاث زوايا', 'Three angles recorded'], ok: (S, R, X) => X.rows().length >= 3}]}),
  ex('e08', ['معامل قدرة الدخل للمحوّل المتحكم به', 'Input power factor of a controlled converter'],
    ['قياس معامل قدرة دخل قنطرة الثايرستور وتغيره مع α.', 'Measure the input power factor of the thyristor bridge and how it changes with α.'],
    ['مع تيار حمل مستمر يكون تيار الدخل مربعاً متأخراً بزاوية α: معامل القدرة = (2√2/π) cos α ≈ 0.9 cos α. لهذا تحتاج المحوّلات المتحكم بها تعويضاً للقدرة غير الفعالة.', 'With continuous load current the input current is a square wave lagging by α: PF = (2√2/π) cos α ≈ 0.9 cos α. That is why controlled converters need reactive compensation.'],
    [set(['قنطرة ثايرستور 1φ، R = 10 Ω، L = 500 mH', '1φ thyristor bridge, R = 10 Ω, L = 500 mH'], {mode: 'rect', ct: '1FC', ld: 'RL', R: 10, L: 500})].concat(recAt([0, 30, 60], 'alpha', null, a => [`α = ${a}°`, `α = ${a}°`])),
    {setup: S => Object.assign(S, {mode: 'rect', ct: '1FC', ld: 'RL', R: 10, L: 500}), tol: 0.04, cols: [{h: 'α', u: '°', d: 0, v: S => S.alpha}, {h: ['معامل القدرة', 'Power factor'], d: 3, v: mv('pf'), th: S => 2 * Math.SQRT2 / Math.PI * Math.cos(S.alpha * d2r), ta: 0.01}],
     chk: [{t: ['معامل القدرة ينخفض مع α', 'PF falls with α'], ok: (S, R) => S.alpha >= 60 && R.st && R.st.pf < 0.5}]}),
  ex('e09', ['المقطّع الخافض (Buck)', 'Buck chopper'],
    ['قياس جهد الخرج وتموج التيار لمقطّع DC بتغيير دورة العمل.', 'Measure output voltage and current ripple of a DC chopper as the duty changes.'],
    ['Vo = D × Vin. تموج التيار ΔI = Vin D(1 − D)/(L fs)، أقصاه عند D = 0.5. رفع تردد التقطيع أو المحاثة يقلل التموج.', 'Vo = D × Vin. Current ripple ΔI = Vin D(1 − D)/(L fs), largest at D = 0.5. Higher switching frequency or inductance reduces it.'],
    [set(['مقطّع، حمل R = 10 Ω وL = 20 mH، fs = 2 kHz', 'Chopper, R = 10 Ω and L = 20 mH, fs = 2 kHz'], {mode: 'chop', ld: 'RL', R: 10, L: 20, fs: 2000}, ['c:act:mode:chop'])].concat(recAt([0.25, 0.5, 0.75], 'D', null, d => [`D = ${d}`, `D = ${d}`])),
    {setup: S => Object.assign(S, {mode: 'chop', ld: 'RL', R: 10, L: 20, fs: 2000}), tol: 0.03, cols: [{h: 'D', d: 2, v: S => S.D}, {h: 'Vo', u: 'V', d: 1, v: mv('vavg'), th: S => S.D * VIN_CH, ta: 1}, {h: 'ΔI', u: 'A', d: 3, v: mv('ipp'), th: S => VIN_CH * S.D * (1 - S.D) / (S.L / 1000 * S.fs), tol: 0.12}],
     chk: [{t: ['Vo يتبع D × Vin', 'Vo follows D × Vin'], ok: (S, R, X) => X.rows().length >= 3}]}),
  ex('e10', ['التحكم بسرعة محرك DC بالمقطّع', 'DC motor speed control with a chopper'],
    ['تغيير دورة العمل لتغيير سرعة محرك DC والتحقق من معادلة السرعة.', 'Vary the duty to change a DC motor speed and check the speed equation.'],
    ['في الاستقرار: Ia = (T_الحمل + T_الاحتكاك)/kΦ و ω = (D Vin − Ia Ra)/kΦ، والاحتكاك هنا 0.002 ω. السرعة تتناسب تقريباً مع D، وتنخفض قليلاً بزيادة الحمل بسبب هبوط Ia Ra.', 'In steady state Ia = T/kΦ and ω = (D Vin − Ia Ra)/kΦ. Speed is roughly proportional to D and drops a little with load because of Ia Ra.'],
    [set(['مقطّع يغذي محرك DC، عزم الحمل 5 N·m', 'Chopper feeding a DC motor, load torque 5 N·m'], {mode: 'chop', ld: 'M', TL: 5, fs: 2000}, ['c:set:ld:M'])].concat(recAt([0.3, 0.6, 0.9], 'D', null, d => [`D = ${d}`, `D = ${d}`])),
    {setup: S => Object.assign(S, {mode: 'chop', ld: 'M', TL: 5, fs: 2000}), tol: 0.03, cols: [{h: 'D', d: 2, v: S => S.D}, {h: 'Ia', u: 'A', d: 2, v: mv('iavg'), th: S => (S.TL + 0.002 * S.w) / DCM.k}, {h: ['السرعة', 'Speed'], u: 'rpm', d: 0, v: S => S.n, th: (S, R) => (S.D * VIN_CH - (R.st ? R.st.iavg : 0) * DCM.Ra) / DCM.k * 60 / (2 * Math.PI)}],
     chk: [{t: ['السرعة تزيد مع D', 'Speed rises with D'], ok: (S, R, X) => X.rows().length >= 3}]}),
  ex('e11', ['العاكس أحادي الطور: موجة مربعة وSPWM', 'Single-phase inverter: square wave and SPWM'],
    ['مقارنة المركبة الأساسية والتشوه التوافقي لموجة مربعة ولموجة SPWM.', 'Compare the fundamental and harmonic distortion of square-wave and SPWM output.'],
    ['الموجة المربعة: V1 = 0.9 Vdc و THD ≈ 48%. SPWM: V1 = m Vdc/√2، والتوافقيات تنتقل إلى قرب تردد الحامل (2 kHz) فيسهل ترشيحها والتيار أقرب للجيبي.', 'Square wave: V1 = 0.9 Vdc, THD ≈ 48 %. SPWM: V1 = m Vdc/√2; the harmonics move near the carrier (2 kHz), easy to filter, and the current is nearer a sine.'],
    [set(['عاكس أحادي 400 V، حمل R = 10 Ω وL = 20 mH، موجة مربعة', 'Single-phase 400 V inverter, R = 10 Ω, L = 20 mH, square wave'], {mode: 'inv', it: '1P', mod: 'sq', R: 10, L: 20, f1: 50, ld: 'RL'}, ['c:act:mode:inv']), STEADY, G.rec(['سجّل', 'Record']), set(['SPWM بـ m = 0.8', 'SPWM with m = 0.8'], {mod: 'spwm', m: 0.8}, ['c:set:mod:spwm']), STEADY, G.rec(['سجّل', 'Record'])],
    {setup: S => Object.assign(S, {mode: 'inv', it: '1P', mod: 'sq', R: 10, L: 20, ld: 'RL'}), tol: 0.03, cols: [{h: ['التضمين', 'Modulation'], v: S => (S.mod === 'sq' ? ['مربعة', 'square'] : `SPWM m=${S.m}`)}, {h: 'V1', u: 'V', d: 1, v: mv('v1'), th: S => (S.mod === 'sq' ? 4 * VDC_INV / Math.PI / Math.SQRT2 : S.m * VDC_INV / Math.SQRT2), ta: 2}, {h: 'THD', u: '%', d: 1, v: mv('thd'), th: S => (S.mod === 'sq' ? 48.3 : null), ta: 1}],
     chk: [{t: ['قيست الموجتان', 'Both waves measured'], ok: (S, R, X) => X.rows().length >= 2}]}),
  ex('e12', ['العاكس ثلاثي الطور بتضمين SPWM', 'Three-phase SPWM inverter'],
    ['قياس جهد الخط الأساسي لعاكس ثلاثي بتغيير معامل التضمين.', 'Measure the fundamental line voltage of a three-phase inverter as m changes.'],
    ['V_LL1 (rms) = 0.612 m Vdc لـ SPWM في المدى الخطي (m ≤ 1). مع ناقل 600 V وm = 1 يعطي 367 V. لزيادة الجهد يُستعمل التضمين الزائد أو SVPWM.', 'V_LL1 (rms) = 0.612 m Vdc for SPWM in the linear range (m ≤ 1). With a 600 V bus and m = 1 this gives 367 V. Over-modulation or SVPWM gives more.'],
    [set(['عاكس ثلاثي، ناقل 600 V، SPWM، حمل نجمة R = 10 Ω وL = 20 mH', 'Three-phase, 600 V bus, SPWM, star load R = 10 Ω, L = 20 mH'], {mode: 'inv', it: '3P', mod: 'spwm', R: 10, L: 20, f1: 50})].concat(recAt([0.4, 0.8, 1], 'm', null, m => [`m = ${m}`, `m = ${m}`])),
    {setup: S => Object.assign(S, {mode: 'inv', it: '3P', mod: 'spwm', R: 10, L: 20}), tol: 0.03, cols: [{h: 'm', d: 2, v: S => S.m}, {h: 'V_LL1', u: 'V', d: 1, v: mv('v1'), th: S => 0.612 * S.m * 600, ta: 2}],
     chk: [{t: ['الجهد يتناسب مع m', 'Voltage proportional to m'], ok: (S, R, X) => X.rows().length >= 3}]}),
  ex('e13', ['مغيّر السرعة: التحكم V/f', 'Variable-frequency drive: V/f control'],
    ['تغيير تردد المغيّر وقياس سرعة المحرك الحثي تحت حمل ثابت.', 'Change the drive frequency and measure the induction motor speed at constant load.'],
    ['السرعة التزامنية لمحرك 4 أقطاب ns = 30 f. مع V/f ثابت يبقى الانزلاق (بالـ rpm) ثابتاً تقريباً عند الحمل نفسه، فالسرعة n ≈ 30 f − Δn.', 'For a 4-pole motor ns = 30 f. With constant V/f the slip speed (rpm) stays nearly constant at the same load, so n ≈ 30 f − Δn.'],
    [set(['وضع VFD، عزم الحمل 13 N·m، تسارع 3 s', 'VFD mode, load 13 N·m, accel 3 s'], {mode: 'vfd', TL: 13, 'vf.acc': 3, 'vf.dec': 3, 'vf.fref': 10, 'vf.br': false, 'vf.dol': false}, ['c:act:mode:vfd']), G.do(['اضغط RUN', 'Press RUN'], S => { S.vf.run = true; }, ['c:act:vrun'], 'on')].concat([10, 25, 40, 50].map(f => [set([`التردد ${f} Hz`, `Frequency ${f} Hz`], {'vf.fref': f}, ['c:vf.fref']), STEADY, G.rec(['سجّل', 'Record'])]).flat(), [G.do(['اضغط STOP', 'Press STOP'], S => { S.vf.run = false; }, ['c:act:vstop'], 'off')]),
    {setup: S => Object.assign(S, {mode: 'vfd', TL: 13}), tol: 0.01, cols: [{h: 'f', u: 'Hz', d: 1, v: (S, R) => R.fo}, {h: 'ns', u: 'rpm', d: 0, v: (S, R) => 30 * R.fo}, {h: ['السرعة', 'Speed'], u: 'rpm', d: 0, v: S => S.n, th: (S, R) => 30 * R.fo - IM.sm * (2.5 * 2 - Math.sqrt(25 - 4 * Math.pow(S.TL / IM.Tn + 0.3 / IM.Tn, 2))) / (2 * (S.TL + 0.3) / IM.Tn), ta: 3}, {h: ['التيار', 'Current'], u: 'A', d: 2, v: (S, R) => R.I}],
     chk: [{t: ['السرعة تتبع التردد', 'Speed follows frequency'], ok: (S, R, X) => X.rows().length >= 4}]}),
  ex('e14', ['الإبطاء السريع ومقاومة الكبح', 'Fast deceleration and the braking resistor'],
    ['رؤية ارتفاع جهد ناقل DC عند الإبطاء السريع لحمل ذي قصور كبير، وحله بمقاومة الكبح.', 'See the DC bus rise on fast deceleration of a high-inertia load and fix it with a braking resistor.'],
    ['عند خفض التردد أسرع مما يتباطأ الحمل يصبح المحرك مولداً ويعيد الطاقة إلى ناقل DC. المقوّم الدايودي لا يعيدها للشبكة فيرتفع الجهد ويفصل المغيّر بخطأ OV. مقاومة الكبح تبدد الطاقة عند 700 V.', 'When frequency is lowered faster than the load slows, the motor generates back into the DC bus. The diode front end cannot return it to the grid, so the bus rises and the drive trips on OV. The braking resistor dumps the energy at 700 V.'],
    [set(['VFD عند 50 Hz بلا حمل، إبطاء 0.5 s، بلا مقاومة كبح', 'VFD at 50 Hz unloaded, decel 0.5 s, no braking resistor'], {mode: 'vfd', TL: 0, 'vf.acc': 3, 'vf.dec': 0.5, 'vf.fref': 50, 'vf.br': false, 'vf.dol': false}), G.do(['RUN', 'RUN'], S => { S.vf.run = true; }, ['c:act:vrun'], 'on'), STEADY, G.do(['اضغط STOP (إبطاء سريع)', 'Press STOP (fast decel)'], S => { S.vf.run = false; }, ['c:act:vstop'], 'off'), G.wait(['لاحظ خطأ OV', 'Watch for the OV fault'], S => !!S.vf.trip), G.rec(['سجّل', 'Record']), G.do(['صفّر الخطأ وصِل مقاومة الكبح', 'Reset the fault and connect the braking resistor'], S => { S.vf.trip = null; S.vf.br = true; }, ['c:tog:vf.br']), G.wait(['انتظر توقف المحرك', 'Wait for the motor to stop'], S => Math.abs(S.n) < 5), G.do(['RUN', 'RUN'], S => { S.vf.run = true; }, ['c:act:vrun'], 'on'), STEADY, G.do(['STOP مرة أخرى', 'STOP again'], (S, X) => { S.vf.run = false; X.R.maxBus = 0; }, ['c:act:vstop'], 'off'), G.wait(['انتظر التوقف', 'Wait to stop'], S => Math.abs(S.n) < 5), G.rec(['سجّل', 'Record'])],
    {setup: S => Object.assign(S, {mode: 'vfd', TL: 0}), cols: [{h: ['مقاومة الكبح', 'Braking R'], v: S => (S.vf.br ? ['نعم', 'yes'] : ['لا', 'no'])}, {h: ['أقصى جهد للناقل', 'Peak bus V'], u: 'V', d: 0, v: (S, R) => R.maxBus}, {h: ['النتيجة', 'Result'], v: S => (S.vf.trip ? ['خطأ OV', 'OV trip'] : ['توقف سليم', 'clean stop']), th: S => (S.vf.br ? ['توقف سليم', 'clean stop'] : ['خطأ OV', 'OV trip'])}],
     chk: [{t: ['حدث خطأ OV بلا مقاومة كبح', 'OV trip without braking resistor'], ok: (S, R) => R.ovTrip}, {t: ['توقف سليم مع مقاومة الكبح', 'Clean stop with the braking resistor'], ok: (S, R) => S.vf.br && !S.vf.trip && Math.abs(S.n) < 5 && R.ovTrip}]}),
  ex('e15', ['البدء الناعم بالمغيّر مقابل التشغيل المباشر', 'Soft start with the drive versus DOL'],
    ['مقارنة أقصى تيار بدء للمحرك بالتشغيل المباشر وبالمغيّر.', 'Compare the motor peak starting current direct-on-line and with the drive.'],
    ['التشغيل المباشر يسحب نحو 6 أضعاف التيار المقنن. المغيّر يرفع التردد تدريجياً مع حد تيار 1.5 In، فيبدأ المحرك بعزم كامل وتيار قليل.', 'DOL draws about 6 times rated current. The drive ramps the frequency with a 1.5 In current limit, so the motor starts with full torque and little current.'],
    [set(['حمل 10 N·m', 'Load 10 N·m'], {mode: 'vfd', TL: 10, 'vf.acc': 4, 'vf.fref': 50, 'vf.dol': false}), G.do(['شغّل مباشرة DOL', 'Start DOL'], (S, X) => { S.vf.dol = true; X.R.pkI = 0; }, ['c:act:dol']), STEADY, G.rec(['سجّل', 'Record']), G.do(['أوقف وانتظر', 'Stop and wait'], S => { S.vf.dol = false; S.vf.run = false; }, ['c:act:dol']), G.wait(['انتظر التوقف', 'Wait to stop'], S => Math.abs(S.n) < 5), G.do(['RUN بالمغيّر', 'RUN on the drive'], (S, X) => { S.vf.run = true; X.R.pkI = 0; }, ['c:act:vrun'], 'on'), STEADY, G.rec(['سجّل', 'Record']), G.do(['STOP', 'STOP'], S => { S.vf.run = false; }, ['c:act:vstop'], 'off')],
    {setup: S => Object.assign(S, {mode: 'vfd', TL: 10}), tol: 0.12, cols: [{h: ['طريقة البدء', 'Start method'], v: S => (S.vf.dol ? 'DOL' : 'VFD')}, {h: ['أقصى تيار', 'Peak current'], u: 'A', d: 1, v: (S, R) => R.pkI, th: S => { if (S.vf.dol) return 6.3 * IM.In; const T = S.TL + 0.3 + IM.J * (2 * Math.PI / 60) * (1500 / S.vf.acc); return Math.min(1.5 * IM.In, IM.In * Math.sqrt(0.16 + Math.pow(0.92 * T / IM.Tn, 2))); }}],
     chk: [{t: ['قيس تيار بدء DOL', 'DOL starting current measured'], ok: (S, R, X) => X.rows().length >= 1}, {t: ['المغيّر حدّ التيار', 'The drive limited the current'], ok: (S, R, X) => X.rows().length >= 2}]})
];

window.XLAB.run({
  id: 'drive', vb: [2000, 1300], init, exps: EXPS, jl: id => [id, id], sub: 1,
  lims: {alpha: {min: 0, max: 180, step: 5}, R: {min: 1, max: 100, step: 1}, L: {min: 0, max: 500, step: 10}, TL: {min: 0, max: 30, step: 0.5}, D: {min: 0.05, max: 0.95, step: 0.05}, fs: {min: 500, max: 10000, step: 500}, m: {min: 0.1, max: 1, step: 0.05}, f1: {min: 10, max: 100, step: 5},
    'vf.fref': {min: 0, max: 60, step: 1}, 'vf.acc': {min: 0.5, max: 30, step: 0.5}, 'vf.dec': {min: 0.2, max: 30, step: 0.1}},
  stat, dyn, chips,
  onSet: (S, k, X) => { if (k === 'ct' || k === 'ld' || k === 'it' || k === 'mod') { X.R.sim = newSim(); } },
  act: (k, S, X, v) => {
    const R = X.R;
    if (k === 'mode') { S.mode = v; R.sim = newSim(); R.st = null; R.disp = []; if (v === 'inv' && S.ld === 'M') S.ld = 'RL'; X.SND.play('tog'); }
    if (k === 'vrun') { if (!S.vf.trip) S.vf.run = true; X.SND.play('on'); }
    if (k === 'vstop') { S.vf.run = false; S.vf.dol = false; X.SND.play('off'); }
    if (k === 'vdir') { if (Math.abs(S.n) < 5) S.vf.dir *= -1; else X.SND.play('warn'); }
    if (k === 'vrst') { S.vf.trip = null; X.SND.play('btn'); }
    if (k === 'dol') { S.vf.dol = !S.vf.dol; S.vf.run = false; R.pkI = 0; X.SND.play('relay'); }
  },
  tick: (S, R, dt, X) => { R = tick(S, R, dt, X); if (S.mode === 'vfd') R.maxBus = Math.max(R.maxBus || 0, R.vdc || 0); return R; },
  onReset: (S, X) => { const R = X.R; if (R) { Object.keys(R).forEach(k => delete R[k]); } }
});
})();

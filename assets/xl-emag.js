/* Electromagnetics and magnetic flux lab — University of Wasit EE portal (advanced labs series, lab 12).
   Biot–Savart fields (straight wire, loop, Helmholtz pair, solenoid), force between parallel currents, the tangent galvanometer and
   the Earth's field, Faraday induction (a falling magnet through a coil, a rotating-coil generator), Lenz's law (a magnet falling in
   conducting tubes), mutual inductance of coaxial coils (Neumann formula with elliptic integrals), self inductance and cores,
   magnetic circuits with air gaps, B-H hysteresis loops and core loss, and electromagnet lifting force.
   Designed by Mohammed Hamzah Khudhur. */
(function () {
'use strict';
const {UI, G} = window.XLAB;
const T = UI.T;
const MU = 4e-7 * Math.PI, PI = Math.PI, g0 = 9.81, BH_EARTH = 30.5e-6;
/* --- field models --- */
const Bwire = (I, r) => MU * I / (2 * PI * r);
const Bloop = (N, I, R, z) => MU * N * I * R * R / (2 * Math.pow(R * R + z * z, 1.5));
const Bsol = (n, I, a, l, z) => MU * n * I / 2 * ((z + l / 2) / Math.hypot(a, z + l / 2) - (z - l / 2) / Math.hypot(a, z - l / 2));
function ellipKE(k) { let a = 1, b = Math.sqrt(1 - k * k), c = k, sum = c * c / 2, p = 1; for (let i = 0; i < 30; i++) { const an = (a + b) / 2, bn = Math.sqrt(a * b); c = (a - b) / 2; p *= 2; sum += p * c * c / 2; a = an; b = bn; if (c < 1e-15) break; } const K = PI / (2 * a); return [K, K * (1 - sum)]; }
function Mloops(N1, N2, a, b, d) { const k = Math.sqrt(4 * a * b / ((a + b) ** 2 + d * d)), [K, E] = ellipKE(k); return MU * N1 * N2 * Math.sqrt(a * b) * ((2 / k - k) * K - 2 / k * E); }
/* --- constants of the benches --- */
const COIL = {N: 50, R: 0.10}, SOL = {a: 0.02, l: 0.30}, TG = {R: 0.10}, DROP = {R: 0.015, m: 0.3}, GEN = {A: 0.01, B: 0.1};
const TUBE = {pvc: [0, ['أنبوب PVC', 'PVC tube']], slot: [0.35, ['نحاس مشقوق', 'slotted copper']], al: [1.25, ['ألمنيوم', 'aluminium']], cu: [2.1, ['نحاس', 'copper']]};
const MASS = 0.02, TL = 1.0;                                     // magnet mass kg, tube length m
const MUT = {a: 0.05, N: 50, r: 0.0005};
const CORE = {air: [1, ['هواء', 'air']], fer: [30, ['قضيب فرايت', 'ferrite rod']], fe: [80, ['قضيب حديد', 'iron rod']]};
const MC = {N: 500, lc: 0.4, A: 4e-4, mur: 2000};
const MAT = {soft: {n: ['حديد مطاوع', 'soft iron'], Bs: 1.5, Hc: 80, a: 150}, si: {n: ['حديد سليكوني', 'silicon steel'], Bs: 1.6, Hc: 40, a: 60}, hard: {n: ['فولاذ صلب (مغناطيس دائم)', 'hard steel (magnet)'], Bs: 1.2, Hc: 3000, a: 2500}};
const BHC = {N: 200, lc: 0.2, V: 1e-4};
const EM = {N: 500, A: 4e-4, lc: 0.3, mur: 2000, Bsat: 1.6};
const Lloop = (N, a, r) => MU * N * N * a * (Math.log(8 * a / r) - 2);
function bhB(M, H, Hm, up) { const d = M.Bs * (Math.tanh((Hm + M.Hc) / M.a) - Math.tanh((Hm - M.Hc) / M.a)); return MU * H + (up ? M.Bs * Math.tanh((H - M.Hc) / M.a) + d / 2 : M.Bs * Math.tanh((H + M.Hc) / M.a) - d / 2); }
function bhStats(M, Hm) {
  const Br = bhB(M, 0, Hm, false); let lo = -Hm, hi = 0; for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (bhB(M, m, Hm, false) > 0) hi = m; else lo = m; }
  let area = 0; const n = 400; for (let i = 0; i < n; i++) { const H1 = -Hm + 2 * Hm * i / n, H2 = -Hm + 2 * Hm * (i + 1) / n; area += (bhB(M, (H1 + H2) / 2, Hm, false) - bhB(M, (H1 + H2) / 2, Hm, true)) * (H2 - H1); }
  return {Br, Hc: -(lo + hi) / 2, W: area, Bm: bhB(M, Hm, Hm, true)};
}
function emB(S) { const B = MU * EM.N * S.I / (2 * S.g / 1000 + EM.lc / EM.mur); return EM.Bsat * Math.tanh(B / EM.Bsat); }
function mcB(S) { const Rc = MC.lc / (MU * MC.mur * MC.A), Rg = S.g / 1000 / (MU * MC.A); return MC.N * S.I / (Rc + Rg) / MC.A; }
/* drop-through-coil theory: peak emf along a free fall from height h */
function dropPk(S) { let best = 0; const R = DROP.R; for (let i = 1; i < 4000; i++) { const z = (S.h / 100) * i / 4000, v = Math.sqrt(2 * g0 * (S.h / 100 - z)), e = S.Nc * MU * DROP.m * R * R / 2 * 3 * z / Math.pow(R * R + z * z, 2.5) * v; if (e > best) best = e; } return best; }

function init() {
  return {bench: 'wire', I: 20, r: 2, I1: 20, I2: 20, d: 2, same: true, z: 0, s: 10, N: 400, Nt: 5, h: 20, Nc: 200, rpm: 600, tube: 'cu', md: 5, f: 1000, Nl: 400, core: 'air', g: 1, mat: 'soft', Ipk: 0.6, fb: 50, run: false};
}
const jl = id => [id, id];
const BEN = {wire: ['سلك مستقيم', 'Straight wire'], pw: ['سلكان متوازيان', 'Parallel wires'], coil: ['ملف دائري', 'Circular coil'], helm: ['ملفا هلمهولتز', 'Helmholtz pair'], sol: ['ملف لولبي', 'Solenoid'], tg: ['الغلفانومتر المماسي', 'Tangent galvanometer'], drop: ['مغناطيس ساقط في ملف', 'Magnet through a coil'],
  gen: ['ملف دوّار (مولد)', 'Rotating coil'], lenz: ['أنابيب لنز', "Lenz's tubes"], mut: ['الحث المتبادل', 'Mutual inductance'], ind: ['المحاثة الذاتية', 'Self inductance'], mc: ['دائرة مغناطيسية', 'Magnetic circuit'], bh: ['منحنى B-H', 'B-H loop'], em: ['مغناطيس كهربائي', 'Electromagnet']};

/* --- measurements for the current bench --- */
function meas(S, R) {
  const m = {};
  switch (S.bench) {
    case 'wire': m.B = Bwire(S.I, S.r / 100); break;
    case 'pw': m.F = 2e-7 * S.I1 * S.I2 * 0.5 / (S.d / 100) * (S.same ? -1 : 1); m.Bmid = Bwire(S.I1, S.d / 200) * (S.same ? 0 : 2) + (S.same ? Bwire(S.I1, S.d / 200) - Bwire(S.I2, S.d / 200) : 0); break;
    case 'coil': m.B = Bloop(COIL.N, S.I, COIL.R, S.z / 100); break;
    case 'helm': m.B = Bloop(COIL.N, S.I, COIL.R, S.z / 100 - S.s / 200) + Bloop(COIL.N, S.I, COIL.R, S.z / 100 + S.s / 200); m.B0 = Bloop(COIL.N, S.I, COIL.R, -S.s / 200) * 2; break;
    case 'sol': m.B = Bsol(S.N / SOL.l, S.I, SOL.a, SOL.l, S.z / 100); break;
    case 'tg': { const Bc = MU * S.Nt * S.I / (2 * TG.R); m.Bc = Bc; m.th = Math.atan2(Bc, BH_EARTH) * 180 / PI; m.thR = Math.round(m.th * 2) / 2; break; }
    case 'drop': m.v = R.dv || 0; m.e = R.de || 0; break;
    case 'gen': { const w = S.rpm * 2 * PI / 60; m.Epk = S.Nc * GEN.B * GEN.A * w; m.f = S.rpm / 60; m.e = m.Epk * Math.sin(w * (R.t || 0)); break; }
    case 'lenz': m.x = R.lx || 0; m.v = R.lv || 0; m.t = R.lt || 0; break;
    case 'mut': { const M = Mloops(MUT.N, MUT.N, MUT.a, MUT.a, S.md / 100), L1 = Lloop(MUT.N, MUT.a, MUT.r); m.M = M; m.k = M / L1; m.V2 = 2 * PI * S.f * M * 1.0; break; }
    case 'ind': { const L = MU * CORE[S.core][0] * S.Nl * S.Nl * (PI * SOL.a * SOL.a) / SOL.l, Rw = 0.005 * S.Nl, w = 2 * PI * S.f, Z = Math.hypot(Rw, w * L); m.L = L; m.Rw = Rw; m.Irms = 1 / Z; m.Z = Z; m.ph = Math.atan2(w * L, Rw) * 180 / PI; break; }
    case 'mc': { const B = mcB(S); m.B = B; m.Phi = B * MC.A; m.H = MC.N * S.I / MC.lc; break; }
    case 'bh': { const M = MAT[S.mat], Hm = BHC.N * S.Ipk / BHC.lc, st = bhStats(M, Hm); Object.assign(m, st, {Hm, P: st.W * BHC.V * S.fb}); const ph = 2 * PI * S.fb * (R.t || 0) / 20; m.H = Hm * Math.sin(ph); m.Bnow = bhB(M, m.H, Hm, Math.cos(ph) > 0); break; }
    case 'em': { const B = emB(S); m.B = B; m.F = B * B * EM.A / MU; m.kg = m.F / g0; break; }
  }
  return m;
}

/* ---------------- drawing ---------------- */
function stat() {
  let s = `<rect width="2000" height="1330" fill="#122634"/>`;
  s += UI.panel(20, 20, 1960, 140, ['المنضدة', 'Bench']);
  s += UI.panel(20, 180, 960, 1130, ['التجربة', 'Set-up']);
  s += UI.panel(1000, 180, 980, 1130, ['القياسات والمنحني', 'Readings and plot']);
  return s;
}
const fmtB = B => (Math.abs(B) >= 0.1 ? `${(B).toFixed(3)} T` : Math.abs(B) >= 1e-4 ? `${(B * 1000).toFixed(3)} mT` : `${(B * 1e6).toFixed(2)} µT`);
function plot(x0, y0, w, h, xs, ys, o) {
  o = o || {}; const xmn = o.xmn != null ? o.xmn : Math.min(...xs), xmx = o.xmx != null ? o.xmx : Math.max(...xs), ymn = o.ymn != null ? o.ymn : Math.min(0, ...ys), ymx = o.ymx != null ? o.ymx : Math.max(...ys) * 1.1 || 1;
  const X = x => x0 + w * (x - xmn) / ((xmx - xmn) || 1), Y = y => y0 + h - h * (y - ymn) / ((ymx - ymn) || 1);
  let s = `<rect x="${x0}" y="${y0}" width="${w}" height="${h}" fill="#08141b"/>`;
  if (ymn < 0 && ymx > 0) s += `<line x1="${x0}" y1="${Y(0)}" x2="${x0 + w}" y2="${Y(0)}" stroke="#2a4050"/>`;
  if (xmn < 0 && xmx > 0) s += `<line x1="${X(0)}" y1="${y0}" x2="${X(0)}" y2="${y0 + h}" stroke="#2a4050"/>`;
  s += `<path d="${xs.map((x, i) => (i ? 'L' : 'M') + X(x).toFixed(1) + ' ' + Y(Math.max(ymn, Math.min(ymx, ys[i]))).toFixed(1)).join('')}" stroke="${o.col || '#ffd21f'}" stroke-width="2.5" fill="none"/>`;
  if (o.xs2) s += `<path d="${o.xs2.map((x, i) => (i ? 'L' : 'M') + X(x).toFixed(1) + ' ' + Y(Math.max(ymn, Math.min(ymx, o.ys2[i]))).toFixed(1)).join('')}" stroke="${o.col2 || '#4cd964'}" stroke-width="2.5" fill="none"/>`;
  if (o.pt) s += `<circle cx="${X(o.pt[0])}" cy="${Y(Math.max(ymn, Math.min(ymx, o.pt[1])))}" r="7" fill="#ff4d4d"/>`;
  s += T(x0 + w / 2, y0 + h + 26, o.xl || '', {fs: 13, c: '#ddd', ltr: 1}) + T(x0 + 8, y0 + 18, o.yl || '', {fs: 13, c: '#cfe', a: 'start', ltr: 1});
  s += T(x0, y0 + h + 26, `${+xmn.toPrecision(3)}`, {fs: 11, c: '#aaa', a: 'start', ltr: 1}) + T(x0 + w, y0 + h + 26, `${+xmx.toPrecision(3)}`, {fs: 11, c: '#aaa', a: 'end', ltr: 1}) + T(x0 - 6, y0 + 12, `${+ymx.toPrecision(3)}`, {fs: 11, c: '#aaa', a: 'end', ltr: 1});
  return s;
}
const knob = (x, y, key, v, mn, mx, l) => UI.knob(x, y, 32, key, v, mn, mx, l);
const big = (y, lab, v) => T(1490, y, lab, {fs: 16, c: '#555'}) + T(1490, y + 52, v, {fs: 42, w: 800, ltr: 1});
function setup(S, R, m) {
  let s = '';
  const K = 1100, y = 1080;
  const coilSide = (x, yy, h, col) => `<ellipse cx="${x}" cy="${yy}" rx="16" ry="${h}" fill="none" stroke="${col || '#c87533'}" stroke-width="9"/>`;
  switch (S.bench) {
    case 'wire':
      s += `<rect x="485" y="240" width="20" height="600" fill="#c87533"/>` + T(495, 230, `I = ${S.I} A ↑`, {fs: 16, ltr: 1, w: 700});
      for (let i = 1; i <= 4; i++) s += `<ellipse cx="495" cy="540" rx="${40 * i}" ry="${12 * i}" fill="none" stroke="#2d6fd6" stroke-dasharray="6 5"/>`;
      s += `<rect x="${495 + S.r * 30}" y="530" width="120" height="20" rx="6" fill="#333"/>` + T(495 + S.r * 30 + 60, 575, ['مجس هول', 'Hall probe'], {fs: 13});
      s += knob(250, y - 140, 'I', S.I, 0, 50, [`التيار ${S.I} A`, `current ${S.I} A`]) + knob(600, y - 140, 'r', S.r, 0.5, 10, [`المسافة ${S.r} cm`, `distance ${S.r} cm`]); break;
    case 'pw':
      s += `<rect x="380" y="260" width="16" height="560" fill="#c87533"/><rect x="${388 + S.d * 40}" y="260" width="16" height="560" fill="#c87533"/>` + T(388, 250, `${S.I1} A ↑`, {fs: 15, ltr: 1}) + T(396 + S.d * 40, 250, `${S.I2} A ${S.same ? '↑' : '↓'}`, {fs: 15, ltr: 1});
      s += T(500, 870, m.F < 0 ? ['تجاذب ← →', 'attraction'] : ['تنافر', 'repulsion'], {fs: 20, w: 800, c: m.F < 0 ? '#1f7a4d' : '#c0392b'});
      s += knob(150, y - 120, 'I1', S.I1, 0, 30, [`I1 = ${S.I1} A`, `I1 = ${S.I1} A`]) + knob(350, y - 120, 'I2', S.I2, 0, 30, [`I2 = ${S.I2} A`, `I2 = ${S.I2} A`]) + knob(550, y - 120, 'd', S.d, 1, 10, [`التباعد ${S.d} cm`, `spacing ${S.d} cm`]) + UI.btn(680, y - 145, 240, 44, 'tog:same', S.same ? ['التياران بنفس الاتجاه', 'currents in the same direction'] : ['التياران متعاكسان', 'currents opposite'], {on: S.same, fs: 13});
      s += T(500, 920, ['طول السلكين 0.5 m على ميزان التيار', 'wire length 0.5 m on a current balance'], {fs: 14}); break;
    case 'coil': case 'helm': {
      const zx = z => 500 + z * 12;
      if (S.bench === 'coil') s += coilSide(500, 520, 120); else s += coilSide(zx(-S.s / 2), 520, 120) + coilSide(zx(S.s / 2), 520, 120);
      s += `<line x1="${zx(-32)}" y1="520" x2="${zx(32)}" y2="520" stroke="#888" stroke-dasharray="5 5"/><rect x="${zx(S.z) - 8}" y="505" width="16" height="30" fill="#333"/>` + T(zx(S.z), 560, `z = ${S.z} cm`, {fs: 13, ltr: 1});
      s += T(500, 300, ['N = 50 لفة لكل ملف، نصف القطر R = 10 cm', 'N = 50 turns per coil, radius R = 10 cm'], {fs: 14});
      s += knob(200, y - 120, 'I', S.I, 0, 5, [`التيار ${S.I} A`, `current ${S.I} A`]) + knob(450, y - 120, 'z', S.z, -30, 30, [`موقع المجس z = ${S.z} cm`, `probe z = ${S.z} cm`]) + (S.bench === 'helm' ? knob(700, y - 120, 's', S.s, 4, 20, [`التباعد ${S.s} cm`, `spacing ${S.s} cm`]) : ''); break; }
    case 'sol': {
      const zx = z => 500 + z * 12;
      for (let i = 0; i < 30; i++) s += `<ellipse cx="${zx(-15 + i)}" cy="520" rx="5" ry="40" fill="none" stroke="#c87533" stroke-width="3"/>`;
      s += `<line x1="${zx(-32)}" y1="520" x2="${zx(32)}" y2="520" stroke="#888" stroke-dasharray="5 5"/><rect x="${zx(S.z) - 8}" y="505" width="16" height="30" fill="#333"/>` + T(zx(S.z), 590, `z = ${S.z} cm`, {fs: 13, ltr: 1});
      s += T(500, 300, [`طول 30 cm، نصف قطر 2 cm، ${S.N} لفة`, `length 30 cm, radius 2 cm, ${S.N} turns`], {fs: 14});
      s += knob(200, y - 120, 'I', S.I, 0, 5, [`التيار ${S.I} A`, `current ${S.I} A`]) + knob(450, y - 120, 'z', S.z, -30, 30, [`موقع المجس z = ${S.z} cm`, `probe z = ${S.z} cm`]) + knob(700, y - 120, 'N', S.N, 100, 1000, [`اللفات ${S.N}`, `turns ${S.N}`]); break; }
    case 'tg': {
      s += `<circle cx="500" cy="520" r="230" fill="none" stroke="#c87533" stroke-width="12"/><circle cx="500" cy="520" r="120" fill="#f7f3e8" stroke="#333" stroke-width="3"/>`;
      for (let a = -90; a <= 90; a += 10) { const r = (a - 90) * PI / 180; s += `<line x1="${500 + 108 * Math.cos(r)}" y1="${520 + 108 * Math.sin(r)}" x2="${500 + 118 * Math.cos(r)}" y2="${520 + 118 * Math.sin(r)}" stroke="#333"/>`; }
      const r = (m.th - 90) * PI / 180; s += `<line x1="${500 - 95 * Math.cos(r)}" y1="${520 - 95 * Math.sin(r)}" x2="${500 + 95 * Math.cos(r)}" y2="${520 + 95 * Math.sin(r)}" stroke="#c0392b" stroke-width="7" stroke-linecap="round"/>` + T(500, 790, ['الملف في مستوى الزوال المغناطيسي (شمال-جنوب)', 'coil set in the magnetic meridian (north–south)'], {fs: 14});
      s += knob(250, y - 120, 'I', S.I, 0, 2, [`التيار ${S.I} A`, `current ${S.I} A`]) + UI.btn(500, y - 145, 220, 44, 'cyc:Nt:2,5,10', [`عدد اللفات ${S.Nt}`, `${S.Nt} turns`], {fs: 14}); break; }
    case 'drop': case 'lenz': {
      if (S.bench === 'drop') { for (let i = 0; i < 8; i++) s += `<ellipse cx="500" cy="${780 + i * 6}" rx="70" ry="12" fill="none" stroke="#c87533" stroke-width="4"/>`; s += `<rect x="470" y="240" width="60" height="640" fill="rgba(160,200,230,.25)" stroke="#88a"/>`; const zz = Math.min(870, 800 - (R.dz != null ? R.dz : S.h / 100) * 1000); s += `<rect x="480" y="${zz - 22}" width="40" height="22" fill="#b0262a"/><rect x="480" y="${zz - 11}" width="40" height="11" fill="#2d6fd6"/>`; s += T(620, 820, [`ملف ${S.Nc} لفة`, `${S.Nc}-turn coil`], {fs: 14}); }
      else { s += `<rect x="460" y="240" width="80" height="700" fill="${S.tube === 'pvc' ? '#ddd' : S.tube === 'al' ? '#b5bcc2' : '#c87533'}" stroke="#555" stroke-width="3"/>`; if (S.tube === 'slot') s += `<line x1="500" y1="240" x2="500" y2="940" stroke="#122634" stroke-width="5"/>`; const yy = 240 + Math.min(1, (R.lx || 0) / TL) * 680; s += `<rect x="480" y="${yy}" width="40" height="20" fill="#b0262a" opacity=".85"/>`; s += T(650, 600, TUBE[S.tube][1], {fs: 16, w: 800}); }
      s += S.bench === 'drop' ? knob(200, y - 120, 'h', S.h, 5, 50, [`الارتفاع ${S.h} cm`, `height ${S.h} cm`]) + UI.btn(330, y - 145, 160, 44, 'cyc:Nc:100,200,400', [`${S.Nc} لفة`, `${S.Nc} turns`], {fs: 14}) : UI.btn(150, y - 145, 340, 44, 'cyc:tube:pvc,slot,al,cu', TUBE[S.tube][1], {fs: 14});
      s += UI.btn(560, y - 145, 260, 50, 'act:drop:1', ['أسقط المغناطيس', 'drop the magnet'], {fs: 16, fill: '#2d6fd6'}); break; }
    case 'gen': {
      const a = (R.t || 0) * S.rpm / 60 * 2 * PI;
      s += `<rect x="200" y="380" width="80" height="280" fill="#c0392b"/><rect x="720" y="380" width="80" height="280" fill="#2d6fd6"/>` + T(240, 370, 'N', {fs: 24, w: 800, ltr: 1}) + T(760, 370, 'S', {fs: 24, w: 800, ltr: 1});
      s += `<rect x="${500 - 160 * Math.abs(Math.cos(a))}" y="420" width="${320 * Math.abs(Math.cos(a))}" height="200" fill="none" stroke="#c87533" stroke-width="10"/>`;
      s += T(500, 700, [`B = 0.1 T، مساحة الملف 0.01 m²`, `B = 0.1 T, coil area 0.01 m²`], {fs: 14});
      s += knob(250, y - 120, 'rpm', S.rpm, 0, 3000, [`السرعة ${S.rpm} rpm`, `speed ${S.rpm} rpm`]) + UI.btn(500, y - 145, 220, 44, 'cyc:Nc:100,200,400', [`${S.Nc} لفة`, `${S.Nc} turns`], {fs: 14}); break; }
    case 'mut': {
      s += coilSide(400, 520, 110) + coilSide(400 + S.md * 20, 520, 110, '#2d6fd6') + T(400, 380, ['الابتدائي 1 A', 'primary 1 A'], {fs: 14}) + T(400 + S.md * 20, 680, ['الثانوي', 'secondary'], {fs: 14});
      s += T(500, 300, ['ملفان متحدا المحور، N = 50، نصف القطر 5 cm', 'coaxial coils, N = 50, radius 5 cm'], {fs: 14});
      s += knob(250, y - 120, 'md', S.md, 0.5, 20, [`المسافة ${S.md} cm`, `separation ${S.md} cm`]) + knob(550, y - 120, 'f', S.f, 100, 5000, [`التردد ${S.f} Hz`, `frequency ${S.f} Hz`]); break; }
    case 'ind': {
      for (let i = 0; i < 26; i++) s += `<ellipse cx="${330 + i * 13}" cy="520" rx="5" ry="45" fill="none" stroke="#c87533" stroke-width="3"/>`;
      if (S.core !== 'air') s += `<rect x="300" y="505" width="400" height="30" fill="${S.core === 'fe' ? '#6b7680' : '#3a3a3a'}"/>`;
      s += T(500, 640, ['مصدر 1 V متناوب، يقاس التيار والطور', '1 V AC source; current and phase are measured'], {fs: 14});
      s += UI.btn(150, y - 145, 200, 44, 'cyc:Nl:200,400,800', [`${S.Nl} لفة`, `${S.Nl} turns`], {fs: 14}) + UI.btn(370, y - 145, 220, 44, 'cyc:core:air,fer,fe', CORE[S.core][1], {fs: 14}) + knob(720, y - 120, 'f', S.f, 100, 5000, [`التردد ${S.f} Hz`, `frequency ${S.f} Hz`]); break; }
    case 'mc': case 'em': {
      s += `<path d="M300 300 H700 V760 H${S.bench === 'em' ? 560 : 300} ${S.bench === 'em' ? '' : 'Z'}" fill="none" stroke="#6b7680" stroke-width="60"/>`;
      if (S.bench === 'mc') { s += `<rect x="670" y="${530 - S.g * 8}" width="60" height="${S.g * 16}" fill="#e9eef2"/>` + T(780, 535, `g = ${S.g} mm`, {fs: 15, ltr: 1}); }
      else { s += `<path d="M300 300 V760 H440" fill="none" stroke="#6b7680" stroke-width="60"/><rect x="250" y="${790 + S.g * 6}" width="500" height="50" fill="#8a949c"/>` + T(500, 900 + S.g * 6, [`حِمل معلّق · فجوة ${S.g} mm`, `keeper · gap ${S.g} mm`], {fs: 14}); }
      for (let i = 0; i < 9; i++) s += `<ellipse cx="300" cy="${420 + i * 22}" rx="48" ry="9" fill="none" stroke="#c87533" stroke-width="5"/>`;
      s += T(150, 520, ['N = 500', 'N = 500'], {fs: 14, ltr: 1});
      s += knob(200, y - 100, 'I', S.I, 0, S.bench === 'em' ? 3 : 2, [`التيار ${S.I} A`, `current ${S.I} A`]) + knob(500, y - 100, 'g', S.g, S.bench === 'em' ? 0.1 : 0, 5, [`الفجوة ${S.g} mm`, `gap ${S.g} mm`]); break; }
    case 'bh': {
      s += `<circle cx="500" cy="520" r="170" fill="none" stroke="#6b7680" stroke-width="50"/>`;
      for (let i = 0; i < 14; i++) { const a = (-60 + i * 9) * PI / 180; s += `<line x1="${500 + 140 * Math.cos(a)}" y1="${520 + 140 * Math.sin(a)}" x2="${500 + 200 * Math.cos(a)}" y2="${520 + 200 * Math.sin(a)}" stroke="#c87533" stroke-width="5"/>`; }
      s += T(500, 520, MAT[S.mat].n, {fs: 16, w: 800}) + T(500, 760, ['حلقة: N = 200، الطول المتوسط 0.2 m، الحجم 100 cm³', 'toroid: N = 200, mean length 0.2 m, volume 100 cm³'], {fs: 14});
      s += UI.btn(120, y - 145, 300, 44, 'cyc:mat:soft,si,hard', MAT[S.mat].n, {fs: 14}) + knob(550, y - 120, 'Ipk', S.Ipk, 0.2, 20, [`ذروة التيار ${S.Ipk} A`, `peak current ${S.Ipk} A`]) + knob(780, y - 120, 'fb', S.fb, 10, 400, [`التردد ${S.fb} Hz`, `frequency ${S.fb} Hz`]); break; }
  }
  return s;
}
function readings(S, R, m) {
  let s = '';
  const px = 1080, py = 600, pw = 820, ph = 560;
  switch (S.bench) {
    case 'wire': { s += big(230, ['المجال المغناطيسي B', 'Magnetic field B'], fmtB(m.B)); const xs = [], ys = []; for (let i = 0; i <= 100; i++) { const r = 0.5 + 9.5 * i / 100; xs.push(r); ys.push(Bwire(S.I, r / 100) * 1e6); } s += plot(px, py, pw, ph, xs, ys, {pt: [S.r, m.B * 1e6], xl: 'r (cm)', yl: 'B (µT)', ymn: 0}); break; }
    case 'pw': s += big(230, ['القوة على السلك (لكل 0.5 m)', 'Force on the wire (per 0.5 m)'], `${(Math.abs(m.F) * 1000).toFixed(3)} mN`) + big(380, ['قراءة الميزان', 'Balance reading'], `${(Math.abs(m.F) / g0 * 1e6).toFixed(1)} mg`); break;
    case 'coil': case 'helm': case 'sol': {
      s += big(230, ['المجال على المحور B', 'Axial field B'], fmtB(m.B));
      if (S.bench === 'helm') s += T(1490, 360, [`المجال في المركز ${fmtB(m.B0)}`, `centre field ${fmtB(m.B0)}`], {fs: 17, ltr: 0});
      const xs = [], ys = []; for (let i = 0; i <= 120; i++) { const z = -30 + 60 * i / 120; xs.push(z); const Sz = Object.assign({}, S, {z}); ys.push(meas(Sz, R).B * 1000); }
      s += plot(px, py, pw, ph, xs, ys, {pt: [S.z, m.B * 1000], xl: 'z (cm)', yl: 'B (mT)', ymn: 0}); break; }
    case 'tg': s += big(230, ['زاوية الانحراف θ', 'Deflection θ'], `${m.thR.toFixed(1)}°`) + big(380, ['مجال الملف', 'Coil field'], fmtB(m.Bc)); break;
    case 'drop': case 'gen': {
      s += S.bench === 'drop' ? big(230, ['ذروة القوة الدافعة الموجبة / السالبة', 'Positive / negative emf peak'], `${((R.dmax || 0) * 1000).toFixed(1)} / ${((R.dmin || 0) * 1000).toFixed(1)} mV`) : big(230, ['ذروة القوة الدافعة', 'Peak emf'], `${m.Epk.toFixed(2)} V · ${m.f.toFixed(1)} Hz`);
      const tr = S.bench === 'drop' ? (R.tr || []) : (() => { const a = []; const w = S.rpm * 2 * PI / 60; for (let i = 0; i <= 200; i++) a.push([i / 200 * 0.2, m.Epk * Math.sin(w * i / 200 * 0.2)]); return a; })();
      if (tr.length > 1) s += plot(px, py, pw, ph, tr.map(p => p[0] * 1000), tr.map(p => p[1] * (S.bench === 'drop' ? 1000 : 1)), {xl: 't (ms)', yl: S.bench === 'drop' ? 'emf (mV)' : 'emf (V)', ymn: S.bench === 'drop' ? -Math.max(1, (R.dmax || 1) * 1300) : -Math.max(1, m.Epk * 1.2), ymx: S.bench === 'drop' ? Math.max(1, (R.dmax || 1) * 1300) : Math.max(1, m.Epk * 1.2)});
      break; }
    case 'lenz': { s += big(230, ['زمن السقوط', 'Fall time'], R.lt != null ? `${R.lt.toFixed(3)} s` : '—') + big(380, ['السرعة', 'Speed'], `${(R.lv || 0).toFixed(3)} m/s`); const tr = R.ltr || []; if (tr.length > 1) s += plot(px, py, pw, ph, tr.map(p => p[0]), tr.map(p => p[1] * 100), {xl: 't (s)', yl: 'x (cm)', ymn: 0, ymx: 100}); break; }
    case 'mut': { s += big(230, ['جهد الثانوي (rms)', 'Secondary voltage (rms)'], `${(m.V2 * 1000).toFixed(2)} mV`) + T(1490, 380, [`M = ${(m.M * 1e6).toFixed(2)} µH · k = ${m.k.toFixed(3)}`, `M = ${(m.M * 1e6).toFixed(2)} µH · k = ${m.k.toFixed(3)}`], {fs: 18, ltr: 1}); const xs = [], ys = []; for (let i = 0; i <= 100; i++) { const d = 0.5 + 19.5 * i / 100; xs.push(d); ys.push(Mloops(MUT.N, MUT.N, MUT.a, MUT.a, d / 100) * 1e6); } s += plot(px, py, pw, ph, xs, ys, {pt: [S.md, m.M * 1e6], xl: 'd (cm)', yl: 'M (µH)', ymn: 0}); break; }
    case 'ind': s += big(230, ['التيار (rms)', 'Current (rms)'], `${(m.Irms * 1000).toFixed(2)} mA`) + big(380, ['زاوية الطور', 'Phase angle'], `${m.ph.toFixed(1)}°`) + T(1490, 520, [`مقاومة الملف ${m.Rw.toFixed(1)} Ω`, `winding resistance ${m.Rw.toFixed(1)} Ω`], {fs: 17}); break;
    case 'mc': case 'em': {
      s += S.bench === 'mc' ? big(230, ['كثافة الفيض في القلب B', 'Core flux density B'], fmtB(m.B)) + T(1490, 360, [`Φ = ${(m.Phi * 1e6).toFixed(1)} µWb · H = ${m.H.toFixed(0)} A/m`, `Φ = ${(m.Phi * 1e6).toFixed(1)} µWb · H = ${m.H.toFixed(0)} A/m`], {fs: 18, ltr: 1}) : big(230, ['قوة الرفع', 'Lifting force'], `${m.F.toFixed(1)} N`) + T(1490, 360, [`≈ ${m.kg.toFixed(2)} kg · B = ${m.B.toFixed(3)} T`, `≈ ${m.kg.toFixed(2)} kg · B = ${m.B.toFixed(3)} T`], {fs: 18, ltr: 1});
      const xs = [], ys = []; for (let i = 0; i <= 100; i++) { const g = (S.bench === 'em' ? 0.1 : 0) + 4.9 * i / 100; xs.push(g); ys.push(S.bench === 'em' ? emB(Object.assign({}, S, {g})) ** 2 * EM.A / MU : mcB(Object.assign({}, S, {g}))); }
      s += plot(px, py, pw, ph, xs, ys, {pt: [S.g, S.bench === 'em' ? m.F : m.B], xl: 'g (mm)', yl: S.bench === 'em' ? 'F (N)' : 'B (T)', ymn: 0}); break; }
    case 'bh': {
      s += T(1490, 250, [`Br = ${m.Br.toFixed(3)} T · Hc = ${m.Hc.toFixed(0)} A/m · Bmax = ${m.Bm.toFixed(3)} T`, `Br = ${m.Br.toFixed(3)} T · Hc = ${m.Hc.toFixed(0)} A/m · Bmax = ${m.Bm.toFixed(3)} T`], {fs: 19, ltr: 1, w: 700}) + T(1490, 300, [`فقد التخلف ${m.W.toFixed(1)} J/m³ لكل دورة → ${m.P.toFixed(2)} W`, `hysteresis loss ${m.W.toFixed(1)} J/m³ per cycle → ${m.P.toFixed(2)} W`], {fs: 18});
      const M = MAT[S.mat], xs = [], ys = [], x2 = [], y2 = []; for (let i = 0; i <= 160; i++) { const H = -m.Hm + 2 * m.Hm * i / 160; xs.push(H); ys.push(bhB(M, H, m.Hm, true)); x2.push(H); y2.push(bhB(M, H, m.Hm, false)); }
      s += plot(px, 360, pw, 800, xs, ys, {xs2: x2, ys2: y2, pt: [m.H, m.Bnow], xl: 'H (A/m)', yl: 'B (T)', ymn: -1.8, ymx: 1.8, xmn: -m.Hm, xmx: m.Hm}); break; }
  }
  return s;
}
const FORM = {wire: 'B = μ0 I / (2π r)', pw: 'F / L = μ0 I1 I2 / (2π d)', coil: 'B(z) = μ0 N I R² / [2 (R² + z²)^(3/2)]', helm: 's = R  →  B = (4/5)^(3/2) μ0 N I / R', sol: 'B = μ0 n I ,  n = N / l', tg: 'tan θ = B_coil / B_H ,  B_coil = μ0 N I / 2R', drop: 'ε = −N dΦ/dt', gen: 'ε = N B A ω sin ωt', lenz: 'm dv/dt = m g − k v  →  v_t = m g / k', mut: 'V2 = ω M I1 ,  k = M / √(L1 L2)', ind: 'L = μ0 μr N² A / l ,  X_L = ω L', mc: 'Φ = N I / (ℜ_core + ℜ_gap) ,  ℜ = l / (μ A)', bh: 'P = f · V · ∮ H dB', em: 'F = B² A / μ0'};
function dyn(S, R) {
  let s = `<rect x="60" y="1180" width="880" height="80" rx="10" fill="#fff" stroke="#c3ccd3"/>` + T(500, 1230, FORM[S.bench], {fs: 24, w: 700, ltr: 1});
  Object.keys(BEN).forEach((k, i) => { s += UI.btn(35 + i * 139, 70, 133, 70, `set:bench:${k}`, BEN[k], {on: S.bench === k, fs: 12}); });
  const m = meas(S, R);
  return s + setup(S, R, m) + readings(S, R, m);
}

function tick(S, R, dt, X) {
  if (!R || R.t == null) R = {t: 0};
  R.t += dt;
  if (S.bench === 'drop' && R.drun) {                       // magnet falls from h, coil at 0; fine sub-steps
    const n = 200, h = dt / n, Rr = DROP.R;
    for (let i = 0; i < n && R.drun; i++) {
      R.dvv += g0 * h; R.dz -= R.dvv * h; R.dtt += h;
      const z = R.dz, e = -S.Nc * MU * DROP.m * Rr * Rr / 2 * (-3 * z / Math.pow(Rr * Rr + z * z, 2.5)) * (-R.dvv);
      R.de = e; R.dmax = Math.max(R.dmax, e); R.dmin = Math.min(R.dmin, e);
      if (R.tr.length === 0 && Math.abs(z) < 0.12) R.t0 = R.dtt;
      if (i % 20 === 0 && Math.abs(z) < 0.12) R.tr.push([R.dtt - R.t0, e]);
      if (R.dz < -0.15) { R.drun = false; X.SND.play('done'); }
    }
  }
  if (S.bench === 'lenz' && R.lrun) {
    const k = TUBE[S.tube][0], n = 50, h = dt / n;
    for (let i = 0; i < n && R.lrun; i++) { R.lv += (g0 - k / MASS * R.lv) * h; R.lx += R.lv * h; R.ltt += h; if (i % 25 === 0) R.ltr.push([R.ltt, R.lx]); if (R.lx >= TL) { R.lrun = false; R.lt = R.ltt; X.SND.play('done'); } }
  }
  X.SND.hum('em', S.bench === 'gen' ? Math.min(0.4, S.rpm / 4000) : S.bench === 'bh' || S.bench === 'ind' || S.bench === 'mut' ? 0.12 : 0, S.bench === 'gen' ? 40 + S.rpm / 20 : 100);
  return R;
}
function act(k, S, X) {
  const R = X.R;
  if (k === 'drop') {
    if (S.bench === 'drop') { Object.assign(R, {drun: true, dz: S.h / 100, dvv: 0, dtt: 0, t0: 0, de: 0, dmax: 0, dmin: 0, tr: []}); }
    else Object.assign(R, {lrun: true, lx: 0, lv: 0, ltt: 0, lt: null, ltr: []});
    X.SND.play('click');
  }
}
function chips(S, R) {
  const c = [], m = meas(S, R);
  if (S.bench === 'em' && m.B > 1.4) c.push({t: ['القلب قريب من التشبع: زيادة التيار لا تزيد القوة كثيراً', 'The core is near saturation: more current adds little force'], bad: 1});
  if (S.bench === 'mc' && m.B > 1.5) c.push({t: ['B أعلى من حد التشبع للحديد، النموذج الخطي لم يعد صالحاً', 'B is beyond iron saturation; the linear model no longer holds'], bad: 1});
  if (S.bench === 'tg' && m.th > 70) c.push({t: ['الانحراف كبير: الدقة أفضل قرب 45°', 'Large deflection: accuracy is best near 45°'], bad: 1});
  return c;
}

/* ---------------- experiments ---------------- */
const set = (t, o, hl) => G.do(t, (S, X) => { Object.assign(S, o); }, hl, 'tog');
const rec = G.rec(['سجّل', 'Record']);
const sweep = (key, vals, lab, unit) => vals.map(v => [set([`${lab[0]} ${v} ${unit || ''}`, `${lab[1]} ${v} ${unit || ''}`], {[key]: v}, ['c:' + key]), rec]).flat();
const ex = (id, t, aim, note, setupO, g, more) => Object.assign({id, t, aim, note, w: [], setup: S => Object.assign(S, init(), setupO), g: () => [G.reset()].concat(g)}, more || {});
const M = (S, R) => meas(S, R);
const dropRun = [G.do(['أسقط المغناطيس', 'Drop the magnet'], (S, X) => act('drop', S, X), ['c:act:drop:1'], 'btn'), G.wait(['انتظر', 'Wait'], (S, R) => R.drun === false), rec];
const lenzRun = [G.do(['أسقط المغناطيس', 'Drop the magnet'], (S, X) => act('drop', S, X), ['c:act:drop:1'], 'btn'), G.wait(['انتظر وصوله للأسفل', 'Wait until it reaches the bottom'], (S, R) => R.lrun === false), rec];

const EXPS = [
  ex('e01', ['مجال سلك مستقيم طويل', 'Field of a long straight wire'],
    ['قياس المجال حول سلك يحمل تياراً على مسافات مختلفة.', 'Measure the field around a current-carrying wire at several distances.'],
    ['من قانون أمبير: B = μ0 I / (2π r). المجال دوائر حول السلك ويقل عكسياً مع المسافة، فمضاعفة r تنصف B.', "From Ampère's law: B = μ0 I / (2π r). Field lines circle the wire and fall as 1/r, so doubling r halves B."],
    {bench: 'wire', I: 20}, sweep('r', [1, 2, 4, 8], ['المسافة', 'Distance'], 'cm'),
    {tol: 0.001, cols: [{h: 'r', u: 'cm', d: 1, v: S => S.r}, {h: 'B', u: 'µT', d: 2, v: (S, R) => M(S, R).B * 1e6, th: S => 2e-7 * S.I / (S.r / 100) * 1e6}, {h: 'B·r', u: 'µT·cm', d: 1, v: (S, R) => M(S, R).B * 1e6 * S.r}],
     chk: [{t: ['حاصل B·r ثابت', 'B·r stays constant'], ok: (S, R, X) => X.rows().length >= 4}]}),
  ex('e02', ['القوة بين سلكين متوازيين', 'Force between two parallel wires'],
    ['قياس القوة بين سلكين بتيارين متساويين في الاتجاه ومتعاكسين.', 'Measure the force between two wires with currents in the same and opposite directions.'],
    ['F/L = μ0 I1 I2 / (2π d). التياران بنفس الاتجاه يتجاذبان، والمتعاكسان يتنافران. على هذه القوة عُرّف الأمبير سابقاً.', 'F/L = μ0 I1 I2 / (2π d). Parallel currents attract, opposite currents repel. The ampere used to be defined by this force.'],
    {bench: 'pw', I1: 20, I2: 20, d: 2, same: true}, [rec, set(['التياران متعاكسان', 'Opposite currents'], {same: false}, ['c:tog:same']), rec, ...sweep('d', [4, 8], ['التباعد', 'Spacing'], 'cm')],
    {tol: 0.001, cols: [{h: ['الاتجاه', 'Direction'], v: S => (S.same ? ['نفسه', 'same'] : ['متعاكس', 'opposite'])}, {h: 'd', u: 'cm', d: 0, v: S => S.d}, {h: 'F', u: 'mN', d: 3, v: (S, R) => Math.abs(M(S, R).F) * 1000, th: S => 2e-7 * S.I1 * S.I2 * 0.5 / (S.d / 100) * 1000}, {h: ['النوع', 'Type'], v: (S, R) => (M(S, R).F < 0 ? ['تجاذب', 'attract'] : ['تنافر', 'repel'])}],
     chk: [{t: ['ظهر التجاذب والتنافر', 'Attraction and repulsion seen'], ok: (S, R, X) => X.rows().length >= 2}]}),
  ex('e03', ['مجال ملف دائري على محوره', 'Field of a circular coil on its axis'],
    ['قياس المجال على محور ملف دائري عند مواقع مختلفة.', 'Measure the field along the axis of a circular coil.'],
    ['B(z) = μ0 N I R² / (2 (R² + z²)^{3/2}). أقصى قيمة في المركز μ0 N I / 2R، وعند z = R تصبح 35% منها.', 'B(z) = μ0 N I R² / (2 (R² + z²)^{3/2}). The maximum at the centre is μ0 N I / 2R; at z = R it is 35 % of that.'],
    {bench: 'coil', I: 2}, sweep('z', [0, 5, 10, 20], ['الموقع z =', 'Position z ='], 'cm'),
    {tol: 0.001, cols: [{h: 'z', u: 'cm', d: 0, v: S => S.z}, {h: 'B', u: 'mT', d: 4, v: (S, R) => M(S, R).B * 1000, th: S => Bloop(50, S.I, 0.1, S.z / 100) * 1000}, {h: 'B/B0', u: '%', d: 1, v: (S, R) => 100 * M(S, R).B / Bloop(50, S.I, 0.1, 0)}],
     chk: [{t: ['المجال عند z = R نحو 35%', 'About 35 % at z = R'], ok: (S, R, X) => X.rows().length >= 3}]}),
  ex('e04', ['ملفا هلمهولتز والمجال المنتظم', 'Helmholtz coils and a uniform field'],
    ['مقارنة انتظام المجال بين الملفين لتباعدات مختلفة.', 'Compare field uniformity between the coils for several spacings.'],
    ['عندما يساوي التباعد نصف القطر (s = R) تنعدم المشتقة الثانية في المركز فيصبح المجال منتظماً جداً: B = (4/5)^{3/2} μ0 N I / R. تُستعمل لمعايرة الحساسات وإلغاء المجال الأرضي.', 'With spacing equal to the radius (s = R) the second derivative vanishes at the centre, making the field very uniform: B = (4/5)^{3/2} μ0 N I / R. Used to calibrate sensors and cancel the Earth field.'],
    {bench: 'helm', I: 2, s: 5}, [5, 10, 15].map(sp => [set([`التباعد ${sp} cm، المجس في المركز`, `Spacing ${sp} cm, probe at centre`], {s: sp, z: 0}, ['c:s']), G.do(['سجّل مجال المركز', 'Note the centre field'], (S, X) => { X.R.hb0 = meas(S, X.R).B; }), set(['حرّك المجس إلى z = 3 cm', 'Move the probe to z = 3 cm'], {z: 3}, ['c:z']), rec]).flat(),
    {tol: 0.002, cols: [{h: 's', u: 'cm', d: 0, v: S => S.s}, {h: 'B(0)', u: 'mT', d: 4, v: (S, R) => R.hb0 * 1000}, {h: 'B(3 cm)', u: 'mT', d: 4, v: (S, R) => M(S, R).B * 1000}, {h: ['الانحراف', 'Deviation'], u: '%', d: 2, v: (S, R) => 100 * (M(S, R).B - R.hb0) / R.hb0}],
     chk: [{t: ['أقل انحراف عند s = R', 'Smallest deviation at s = R'], ok: (S, R, X) => X.rows().length >= 3}]}),
  ex('e05', ['مجال الملف اللولبي', 'Field of a solenoid'],
    ['قياس المجال داخل الملف وعند طرفه وخارجه، ثم أثر عدد اللفات.', 'Measure the field inside, at the end and outside the solenoid, then the effect of turns.'],
    ['داخل ملف طويل B = μ0 n I منتظم تقريباً، وعند الطرف ينخفض إلى النصف، وخارجه يتلاشى بسرعة.', 'Inside a long solenoid B = μ0 n I and is nearly uniform; at the end it drops to half and outside it fades quickly.'],
    {bench: 'sol', I: 2, N: 400}, [...sweep('z', [0, 15, 25], ['الموقع z =', 'Position z ='], 'cm'), set(['800 لفة، المركز', '800 turns, centre'], {N: 800, z: 0}, ['c:N']), rec],
    {tol: 0.001, cols: [{h: 'N', d: 0, v: S => S.N}, {h: 'z', u: 'cm', d: 0, v: S => S.z}, {h: 'B', u: 'mT', d: 3, v: (S, R) => M(S, R).B * 1000, th: S => Bsol(S.N / 0.3, S.I, 0.02, 0.3, S.z / 100) * 1000}, {h: 'μ0 n I', u: 'mT', d: 3, v: S => MU * S.N / 0.3 * S.I * 1000}],
     chk: [{t: ['المجال عند الطرف ≈ النصف', 'End field ≈ half'], ok: (S, R, X) => X.rows().length >= 2}]}),
  ex('e06', ['الغلفانومتر المماسي والمجال الأرضي', 'Tangent galvanometer and the Earth field'],
    ['قياس انحراف البوصلة مع التيار وحساب المركبة الأفقية للمجال الأرضي.', 'Measure the compass deflection against current and work out the horizontal Earth field.'],
    ['تستقر الإبرة باتجاه محصلة المجالين: tan θ = B_coil / B_H، و B_coil = μ0 N I / 2R. المركبة الأفقية في الكوت نحو 30 µT.', 'The needle settles along the resultant: tan θ = B_coil / B_H, with B_coil = μ0 N I / 2R. The horizontal component at Kut is about 30 µT.'],
    {bench: 'tg', Nt: 5}, sweep('I', [0.25, 0.5, 1, 1.5], ['التيار', 'Current'], 'A'),
    {tol: 0.03, cols: [{h: 'I', u: 'A', d: 2, v: S => S.I}, {h: 'θ', u: '°', d: 1, v: (S, R) => M(S, R).thR}, {h: 'B_H = B_coil / tan θ', u: 'µT', d: 1, v: (S, R) => M(S, R).Bc / Math.tan(M(S, R).thR * PI / 180) * 1e6, th: () => 30.5}],
     chk: [{t: ['حُسب المجال الأرضي', 'Earth field worked out'], ok: (S, R, X) => X.rows().length >= 4}]}),
  ex('e07', ['قانون فاراداي: مغناطيس يسقط في ملف', "Faraday's law: a magnet falling through a coil"],
    ['قياس نبضة القوة الدافعة المستحثة من ارتفاعات مختلفة وبعدد لفات مختلف.', 'Measure the induced emf pulse from several heights and turn counts.'],
    ['ε = −N dΦ/dt. يقترب المغناطيس فتظهر نبضة بإشارة، ثم يبتعد فتنعكس الإشارة. النبضة الثانية أكبر وأقصر لأن المغناطيس يتسارع. السرعة الأعلى والعدد الأكبر من اللفات يزيدان الذروة.', 'ε = −N dΦ/dt. The approaching magnet gives a pulse of one sign; leaving, the sign flips. The second pulse is taller and shorter because the magnet is speeding up. Higher speed and more turns raise the peak.'],
    {bench: 'drop', h: 10, Nc: 200}, [...dropRun, set(['الارتفاع 40 cm', 'Height 40 cm'], {h: 40}, ['c:h']), ...dropRun, set(['400 لفة', '400 turns'], {Nc: 400}, ['c:cyc:Nc:100,200,400']), ...dropRun],
    {tol: 0.03, cols: [{h: 'h', u: 'cm', d: 0, v: S => S.h}, {h: 'N', d: 0, v: S => S.Nc}, {h: ['الذروة السالبة', 'Negative peak'], u: 'mV', d: 1, v: (S, R) => -R.dmin * 1000, th: S => dropPk(S) * 1000}, {h: ['الذروة الموجبة', 'Positive peak'], u: 'mV', d: 1, v: (S, R) => R.dmax * 1000}],
     chk: [{t: ['الإشارة انعكست بين الدخول والخروج', 'The sign flipped between entry and exit'], ok: (S, R) => R.dmax > 0 && R.dmin < 0}]}),
  ex('e08', ['الملف الدوّار ومبدأ المولد', 'Rotating coil and the generator principle'],
    ['قياس القوة الدافعة الجيبية لملف يدور في مجال منتظم.', 'Measure the sinusoidal emf of a coil turning in a uniform field.'],
    ['Φ = N B A cos ωt، إذن ε = N B A ω sin ωt. الذروة تتناسب مع السرعة وعدد اللفات، والتردد = rpm / 60.', 'Φ = N B A cos ωt, so ε = N B A ω sin ωt. The peak follows speed and turns, and the frequency is rpm / 60.'],
    {bench: 'gen', Nc: 100, rpm: 600}, [...sweep('rpm', [600, 1500, 3000], ['السرعة', 'Speed'], 'rpm'), set(['400 لفة', '400 turns'], {Nc: 400}, ['c:cyc:Nc:100,200,400']), rec],
    {tol: 0.001, cols: [{h: 'rpm', d: 0, v: S => S.rpm}, {h: 'N', d: 0, v: S => S.Nc}, {h: 'f', u: 'Hz', d: 1, v: (S, R) => M(S, R).f}, {h: 'Epk', u: 'V', d: 3, v: (S, R) => M(S, R).Epk, th: S => S.Nc * 0.1 * 0.01 * S.rpm * 2 * PI / 60}],
     chk: [{t: ['الذروة تضاعفت بمضاعفة السرعة', 'Peak doubled with speed'], ok: (S, R, X) => X.rows().length >= 3}]}),
  ex('e09', ['قانون لنز: أنابيب موصلة', "Lenz's law: conducting tubes"],
    ['إسقاط مغناطيس في أنابيب PVC ونحاس مشقوق وألمنيوم ونحاس، وقياس زمن السقوط.', 'Drop a magnet through PVC, slotted copper, aluminium and copper tubes and time the fall.'],
    ['التيارات الدوامية في الجدار تولد مجالاً يعاكس حركة المغناطيس (لنز)، فتظهر قوة كبح تتناسب مع السرعة فيصل لسرعة حدية v = mg/k. الشق يقطع مسار التيار فيضعف الكبح.', 'Eddy currents in the wall make a field opposing the motion (Lenz), a braking force proportional to speed, so the magnet reaches a terminal speed v = mg/k. A slot cuts the current path and weakens the braking.'],
    {bench: 'lenz', tube: 'pvc'}, ['pvc', 'slot', 'al', 'cu'].map(tb => [set([TUBE[tb][1][0], TUBE[tb][1][1]], {tube: tb}, ['c:cyc:tube:pvc,slot,al,cu']), ...lenzRun]).flat(),
    {tol: 0.02, cols: [{h: ['الأنبوب', 'Tube'], v: S => TUBE[S.tube][1]}, {h: ['زمن السقوط', 'Fall time'], u: 's', d: 3, v: (S, R) => R.lt, th: S => { const k = TUBE[S.tube][0]; if (!k) return Math.sqrt(2 * TL / g0); const vt = MASS * g0 / k, tau = MASS / k; let t = TL / vt; for (let i = 0; i < 30; i++) t = (TL + vt * tau * (1 - Math.exp(-t / tau))) / vt; return t; }}, {h: ['السرعة الحدية', 'Terminal speed'], u: 'm/s', d: 3, v: S => (TUBE[S.tube][0] ? MASS * g0 / TUBE[S.tube][0] : Infinity)}],
     chk: [{t: ['النحاس أبطأ بكثير من PVC', 'Copper far slower than PVC'], ok: (S, R) => S.tube === 'cu' && R.lt > 5}]}),
  ex('e10', ['الحث المتبادل بين ملفين', 'Mutual inductance between two coils'],
    ['قياس جهد الثانوي لمسافات مختلفة وحساب M ومعامل الاقتران.', 'Measure the secondary voltage at several separations and work out M and the coupling coefficient.'],
    ['V2 = ω M I1. صيغة نيومان لملفين متحدي المحور تعطي M بالتكاملات الناقصية. الاقتران k = M / √(L1 L2) يهبط بسرعة مع البعد، وهذا أساس الشحن اللاسلكي وحساسات القرب.', 'V2 = ω M I1. Neumann\'s formula for coaxial coils gives M with elliptic integrals. Coupling k = M / √(L1 L2) falls fast with distance, the basis of wireless charging and proximity sensors.'],
    {bench: 'mut', f: 1000}, sweep('md', [1, 3, 6, 12], ['المسافة', 'Separation'], 'cm'),
    {tol: 0.001, cols: [{h: 'd', u: 'cm', d: 0, v: S => S.md}, {h: 'V2', u: 'mV', d: 2, v: (S, R) => M(S, R).V2 * 1000}, {h: 'M = V2/(ωI)', u: 'µH', d: 2, v: (S, R) => M(S, R).V2 / (2 * PI * S.f) * 1e6, th: S => Mloops(50, 50, 0.05, 0.05, S.md / 100) * 1e6}, {h: 'k', d: 3, v: (S, R) => M(S, R).k}],
     chk: [{t: ['الاقتران هبط مع البعد', 'Coupling fell with distance'], ok: (S, R, X) => X.rows().length >= 4}]}),
  ex('e11', ['المحاثة الذاتية وأثر القلب', 'Self inductance and the core'],
    ['قياس محاثة ملف بالتيار المتناوب لعدد لفات مختلف وقلوب مختلفة.', 'Measure a coil inductance with AC for several turn counts and cores.'],
    ['L = μ0 μr N² A / l: مضاعفة اللفات تضاعف المحاثة أربع مرات، والقلب الحديدي يضاعفها بمعامل النفاذية الفعالة. نحسب L من Z = V/I و XL = √(Z² − R²).', 'L = μ0 μr N² A / l: doubling the turns quadruples L, and an iron core multiplies it by its effective permeability. L comes from Z = V/I and XL = √(Z² − R²).'],
    {bench: 'ind', f: 1000, Nl: 200, core: 'air'}, [rec, set(['400 لفة', '400 turns'], {Nl: 400}, ['c:cyc:Nl:200,400,800']), rec, set(['قلب فرايت', 'Ferrite core'], {core: 'fer'}, ['c:cyc:core:air,fer,fe']), rec, set(['قلب حديد', 'Iron core'], {core: 'fe'}, ['c:cyc:core:air,fer,fe']), rec],
    {tol: 0.001, cols: [{h: 'N', d: 0, v: S => S.Nl}, {h: ['القلب', 'Core'], v: S => CORE[S.core][1]}, {h: 'I', u: 'mA', d: 2, v: (S, R) => M(S, R).Irms * 1000}, {h: 'L = √(Z²−R²)/ω', u: 'mH', d: 3, v: (S, R) => { const m = M(S, R); return Math.sqrt((1 / m.Irms) ** 2 - m.Rw ** 2) / (2 * PI * S.f) * 1000; }, th: S => MU * CORE[S.core][0] * S.Nl * S.Nl * PI * 0.0004 / 0.3 * 1000}],
     chk: [{t: ['المحاثة تضاعفت 4 مرات بمضاعفة اللفات', 'L quadrupled with double the turns'], ok: (S, R, X) => X.rows().length >= 2}]}),
  ex('e12', ['الدائرة المغناطيسية والفجوة الهوائية', 'Magnetic circuit and the air gap'],
    ['قياس كثافة الفيض في قلب حديدي مع فجوات هوائية مختلفة.', 'Measure flux density in an iron core with several air gaps.'],
    ['قانون أوم المغناطيسي: Φ = N I / (ℜcore + ℜgap)، و ℜ = l / (μ A). فجوة 1 mm ممانعتها أكبر من 40 cm من الحديد، لذلك تحدد الفجوة الفيض في المحركات والمحاثات.', 'Magnetic Ohm\'s law: Φ = N I / (ℜcore + ℜgap), with ℜ = l / (μ A). A 1 mm gap has more reluctance than 40 cm of iron, so the gap sets the flux in motors and chokes.'],
    {bench: 'mc', I: 0.2}, sweep('g', [0, 0.5, 1, 2, 4], ['الفجوة', 'Gap'], 'mm'),
    {tol: 0.001, cols: [{h: 'g', u: 'mm', d: 1, v: S => S.g}, {h: 'B', u: 'T', d: 4, v: (S, R) => M(S, R).B, th: S => MC.N * S.I / (MC.lc / MC.mur + S.g / 1000) * MU}, {h: ['ℜgap / ℜcore', 'ℜgap / ℜcore'], d: 2, v: S => (S.g / 1000) / (MC.lc / MC.mur)}],
     chk: [{t: ['1 mm خفضت الفيض أكثر من 5 مرات', '1 mm cut the flux more than 5 times'], ok: (S, R, X) => X.rows().length >= 3}]}),
  ex('e13', ['حلقة التخلف المغناطيسي B-H', 'The B-H hysteresis loop'],
    ['رسم حلقة التخلف لحديد مطاوع وقراءة المغناطيسية المتبقية والقوة القاهرة والتشبع.', 'Trace the hysteresis loop of soft iron and read remanence, coercivity and saturation.'],
    ['عند إزالة التيار يبقى فيض Br (المغناطيسية المتبقية)، ونحتاج مجالاً عكسياً Hc لإزالته. المواد اللينة Hc صغيرة (محولات)، والصلبة Hc كبيرة (مغانط دائمة).', 'When the current is removed a flux Br remains (remanence), and a reverse field Hc is needed to clear it. Soft materials have small Hc (transformers); hard ones large Hc (permanent magnets).'],
    {bench: 'bh', mat: 'soft', Ipk: 0.6}, [rec, set(['فولاذ صلب، 20 A', 'Hard steel, 20 A'], {mat: 'hard', Ipk: 20}, ['c:cyc:mat:soft,si,hard']), rec],
    {tol: 0.001, cols: [{h: ['المادة', 'Material'], v: S => MAT[S.mat].n}, {h: 'Hmax', u: 'A/m', d: 0, v: (S, R) => M(S, R).Hm}, {h: 'Bmax', u: 'T', d: 3, v: (S, R) => M(S, R).Bm}, {h: 'Br', u: 'T', d: 3, v: (S, R) => M(S, R).Br}, {h: 'Hc', u: 'A/m', d: 0, v: (S, R) => M(S, R).Hc}],
     chk: [{t: ['Hc للفولاذ الصلب أكبر بكثير', 'Hard steel Hc much larger'], ok: (S, R) => S.mat === 'hard' && M(S, R).Hc > 1000}]}),
  ex('e14', ['فقد التخلف والتردد', 'Hysteresis loss and frequency'],
    ['مقارنة فقد التخلف لثلاث مواد ثم أثر التردد.', 'Compare hysteresis loss of three materials, then the effect of frequency.'],
    ['مساحة الحلقة = الطاقة المفقودة لكل m³ في كل دورة، فالقدرة P = W × V × f تزداد خطياً مع التردد. لهذا تصنع قلوب المحولات من حديد سليكوني رقيق بحلقة ضيقة.', 'Loop area is the energy lost per m³ each cycle, so P = W × V × f grows linearly with frequency. That is why transformer cores use thin silicon steel with a narrow loop.'],
    {bench: 'bh', mat: 'soft', Ipk: 0.6, fb: 50}, [...['soft', 'si'].map(mt => [set([MAT[mt].n[0], MAT[mt].n[1]], {mat: mt}, ['c:cyc:mat:soft,si,hard']), rec]).flat(), ...sweep('fb', [100, 400], ['التردد', 'Frequency'], 'Hz')],
    {tol: 0.001, cols: [{h: ['المادة', 'Material'], v: S => MAT[S.mat].n}, {h: 'f', u: 'Hz', d: 0, v: S => S.fb}, {h: 'W', u: 'J/m³', d: 1, v: (S, R) => M(S, R).W}, {h: 'P', u: 'W', d: 3, v: (S, R) => M(S, R).P, th: (S, R) => M(S, R).W * BHC.V * S.fb}],
     chk: [{t: ['الحديد السليكوني أقل فقداً', 'Silicon steel loses less'], ok: (S, R, X) => X.rows().length >= 2}]}),
  ex('e15', ['قوة رفع المغناطيس الكهربائي', 'Electromagnet lifting force'],
    ['قياس قوة الرفع مع تغير الفجوة والتيار، ورؤية التشبع.', 'Measure lifting force against gap and current, and see saturation.'],
    ['F = B² A / μ0 للقطبين معاً. B يتحدد بالفجوة غالباً: B ≈ μ0 N I / (2g + l/μr). القوة تهبط بسرعة مع الفجوة (≈ 1/g²)، ويحدها التشبع عند نحو 1.6 T.', 'F = B² A / μ0 for both poles. The gap mostly sets B: B ≈ μ0 N I / (2g + l/μr). Force falls fast with the gap (≈ 1/g²) and is capped by saturation near 1.6 T.'],
    {bench: 'em', I: 1, g: 0.5}, [...sweep('g', [0.5, 1, 2], ['الفجوة', 'Gap'], 'mm'), set(['فجوة 0.2 mm وتيار 3 A', 'Gap 0.2 mm and 3 A'], {g: 0.2, I: 3}, ['c:I']), rec],
    {tol: 0.001, cols: [{h: 'g', u: 'mm', d: 1, v: S => S.g}, {h: 'I', u: 'A', d: 1, v: S => S.I}, {h: 'B', u: 'T', d: 3, v: (S, R) => M(S, R).B}, {h: 'F', u: 'N', d: 1, v: (S, R) => M(S, R).F, th: S => emB(S) ** 2 * EM.A / MU}, {h: ['الكتلة', 'Mass'], u: 'kg', d: 2, v: (S, R) => M(S, R).kg}],
     chk: [{t: ['ظهر التشبع', 'Saturation shown'], ok: (S, R) => S.bench === 'em' && M(S, R).B > 1.4}]})
];

window.XLAB.run({
  id: 'emag', vb: [2000, 1330], init, exps: EXPS, jl, sub: 1,
  lims: {I: {min: 0, max: 50, step: 0.05}, r: {min: 0.5, max: 10, step: 0.5}, I1: {min: 0, max: 30, step: 1}, I2: {min: 0, max: 30, step: 1}, d: {min: 1, max: 10, step: 0.5}, z: {min: -30, max: 30, step: 0.5}, s: {min: 4, max: 20, step: 1}, N: {min: 100, max: 1000, step: 50}, h: {min: 5, max: 50, step: 1}, rpm: {min: 0, max: 3000, step: 50}, md: {min: 0.5, max: 20, step: 0.5}, f: {min: 100, max: 5000, step: 50}, g: {min: 0, max: 5, step: 0.1}, Ipk: {min: 0.2, max: 20, step: 0.2}, fb: {min: 10, max: 400, step: 10}},
  stat, dyn, chips, act,
  tick: (S, R, dt, X) => tick(S, R, dt, X),
  onSet: (S, k, X) => { if (k === 'bench' && X.R) { X.R.drun = false; X.R.lrun = false; } },
  onReset: (S, X) => { const R = X.R; if (R) Object.keys(R).forEach(k => delete R[k]); }
});
})();

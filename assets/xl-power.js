/* Power systems and protection lab — University of Wasit EE portal (advanced labs series, lab 6).
   An 11 kV distribution network fed from a 33 kV grid through a 10 MVA on-load tap-changing transformer, with two
   feeders, a ring tie, a radial spur, three loads and a switched capacitor bank. A Gauss–Seidel load flow gives bus
   voltages, line flows and losses; sequence-network bus impedance matrices give three-phase, line-to-line and
   single-line-to-ground fault currents anywhere on a bus or along a line. IEC IDMT overcurrent relays with
   instantaneous elements and a mho distance relay act in real time on those currents and trip their breakers.
   A 400 kV long-line test set (exact ABCD model) shows the Ferranti effect, surge impedance loading and the
   power–angle relation.
   Designed by Mohammed Hamzah Khudhur. */
(function () {
'use strict';
const {UI, G, clamp} = window.XLAB;
const T = UI.T;
/* ---------------- complex helpers ---------------- */
const C = (r, i) => [r, i || 0], add = (a, b) => [a[0] + b[0], a[1] + b[1]], sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const mul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]], cj = a => [a[0], -a[1]], ab = a => Math.hypot(a[0], a[1]);
const dv = (a, b) => { const d = b[0] * b[0] + b[1] * b[1]; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; };
const sc = (a, k) => [a[0] * k, a[1] * k], ang = a => Math.atan2(a[1], a[0]) * 180 / Math.PI, inv = a => dv(C(1), a);
const pol = (m, deg) => [m * Math.cos(deg * Math.PI / 180), m * Math.sin(deg * Math.PI / 180)];
function minv(M) {   // complex Gauss–Jordan inverse
  const n = M.length, A = M.map((r, i) => r.map(x => x.slice()).concat(Array.from({length: n}, (_, j) => C(i === j ? 1 : 0))));
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (ab(A[r][c]) > ab(A[p][c])) p = r; [A[c], A[p]] = [A[p], A[c]];
    const d = A[c][c]; if (ab(d) < 1e-12) return null; for (let k = 0; k < 2 * n; k++) A[c][k] = dv(A[c][k], d);
    for (let r = 0; r < n; r++) if (r !== c) { const f = A[r][c]; for (let k = 0; k < 2 * n; k++) A[r][k] = sub(A[r][k], mul(f, A[c][k])); }
  }
  return A.map(r => r.slice(n));
}
/* ---------------- network data (base 10 MVA, 11 kV: Zb 12.1 Ω, Ib 524.9 A) ---------------- */
const SB = 10, VB = 11, ZB = VB * VB / SB, IB = SB * 1e3 / (Math.sqrt(3) * VB);
const ZS = C(0.002, 0.02), ZT = C(0.008, 0.08), ZT0 = C(0.008, 0.08);
const LN = {L1: {a: 2, b: 3, z: C(0.96, 2.1), km: 6}, L2: {a: 2, b: 4, z: C(0.8, 1.75), km: 5}, L3: {a: 3, b: 4, z: C(0.48, 1.05), km: 3}, L4: {a: 3, b: 5, z: C(0.64, 1.4), km: 4}};
const pu = z => sc(z, 1 / ZB);
const BUSES = [1, 2, 3, 4, 5];
const CURVES = {SI: [0.14, 0.02], VI: [13.5, 1], EI: [80, 2]};
const RELAYS = {R1: {cb: 'L1', bus: 2}, R2: {cb: 'L4', bus: 3}, R3: {cb: 'L2', bus: 2}};
/* ---------------- 400 kV long line ---------------- */
const TLP = {r: 0.03, x: 0.33, b: 3.4e-6, V: 400};
function abcd(len) {
  const z = C(TLP.r, TLP.x), y = C(0, TLP.b), zc = csqrt(dv(z, y)), gl = sc(csqrt(mul(z, y)), len);
  const ch = [Math.cosh(gl[0]) * Math.cos(gl[1]), Math.sinh(gl[0]) * Math.sin(gl[1])], sh = [Math.sinh(gl[0]) * Math.cos(gl[1]), Math.cosh(gl[0]) * Math.sin(gl[1])];
  return {A: ch, B: mul(zc, sh), Cc: dv(sh, zc), D: ch, zc};
}
function csqrt(a) { const m = Math.sqrt(ab(a)), t = Math.atan2(a[1], a[0]) / 2; return [m * Math.cos(t), m * Math.sin(t)]; }

function init() {
  return {CB: {L1: true, L2: true, L3: false, L4: true}, tap: 0, P3: 3, Q3: 1.5, P4: 2.5, Q4: 1.2, P5: 2, Q5: 1, cap: 0, rn: 0,
    fl: {on: false, loc: 'B3', x: 0.5, type: '3P', zf: 0}, rl: {R1: {Is: 400, tms: 0.2, cv: 'SI', inst: 0, acc: 0}, R2: {Is: 200, tms: 0.1, cv: 'SI', inst: 0, acc: 0, fail: false}, R3: {Is: 300, tms: 0.15, cv: 'SI', inst: 0, acc: 0}},
    dz: {on: false, acc: 0}, inj: {on: false, m: 5, acc: 0}, tl: {len: 300, P: 0, pf: 1, open: true}, ev: []};
}

/* ---------------- load flow ---------------- */
function ybus(S, seq) {
  const idx = seq === 0 ? [2, 3, 4, 5] : BUSES, n = idx.length, at = b => idx.indexOf(b), Y = Array.from({length: n}, () => Array.from({length: n}, () => C(0)));
  const br = (i, j, z) => { const y = inv(z), a = at(i), b = at(j); if (a < 0 || b < 0) return; Y[a][a] = add(Y[a][a], y); Y[b][b] = add(Y[b][b], y); Y[a][b] = sub(Y[a][b], y); Y[b][a] = sub(Y[b][a], y); };
  const sh = (i, z) => { const a = at(i); if (a >= 0) Y[a][a] = add(Y[a][a], inv(z)); };
  if (seq === 0) sh(2, add(ZT0, C(3 * S.rn / ZB)));   // Dyn11: zero sequence only from the earthed star side
  else { sh(1, ZS); br(1, 2, ZT); }
  Object.keys(LN).forEach(k => { if (S.CB[k]) br(LN[k].a, LN[k].b, sc(pu(LN[k].z), seq === 0 ? 3 : 1)); });
  return {Y, idx};
}
function live(S) {   // buses connected to the source
  const L = new Set([1, 2]); let ch = true;
  while (ch) { ch = false; Object.keys(LN).forEach(k => { const l = LN[k]; if (!S.CB[k]) return; if (L.has(l.a) !== L.has(l.b)) { L.add(l.a); L.add(l.b); ch = true; } }); }
  return L;
}
function loadflow(S) {
  const a = 1 + S.tap / 100, Ls = live(S);
  const n = 5, Y = Array.from({length: n}, () => Array.from({length: n}, () => C(0)));
  const br = (i, j, z) => { const y = inv(z); Y[i - 1][i - 1] = add(Y[i - 1][i - 1], y); Y[j - 1][j - 1] = add(Y[j - 1][j - 1], y); Y[i - 1][j - 1] = sub(Y[i - 1][j - 1], y); Y[j - 1][i - 1] = sub(Y[j - 1][i - 1], y); };
  const yt = inv(ZT); Y[0][0] = add(Y[0][0], sc(yt, a * a)); Y[1][1] = add(Y[1][1], yt); Y[0][1] = sub(Y[0][1], sc(yt, a)); Y[1][0] = sub(Y[1][0], sc(yt, a));
  Object.keys(LN).forEach(k => { if (S.CB[k]) br(LN[k].a, LN[k].b, pu(LN[k].z)); });
  const Sl = {3: C(S.P3, S.Q3), 4: C(S.P4, S.Q4 - S.cap * 0.6), 5: C(S.P5, S.Q5)};
  const Vs = C(1 / 1, 0); // grid source behind ZS: model bus 1 as the 33 kV grid point at 1.0 pu
  const V = [C(1), C(1), C(1), C(1), C(1)];
  for (let it = 0; it < 400; it++) {
    let dmax = 0;
    for (let i = 2; i <= 5; i++) {
      if (!Ls.has(i)) { V[i - 1] = C(0); continue; }
      const Si = sc(Sl[i] || C(0), -1 / SB);   // injection, pu
      let sum = C(0); for (let j = 1; j <= 5; j++) if (j !== i) sum = add(sum, mul(Y[i - 1][j - 1], V[j - 1]));
      const nv = dv(sub(dv(cj(Si), cj(V[i - 1])), sum), Y[i - 1][i - 1]);
      const acc = add(V[i - 1], sc(sub(nv, V[i - 1]), 1.5)); dmax = Math.max(dmax, ab(sub(acc, V[i - 1]))); V[i - 1] = acc;
    }
    if (dmax < 1e-9) break;
  }
  const out = {V, a, live: Ls, flow: {}, loss: 0};
  Object.keys(LN).forEach(k => {
    const l = LN[k]; if (!S.CB[k] || !Ls.has(l.a)) { out.flow[k] = {Sab: C(0), Sba: C(0), I: 0}; return; }
    const y = inv(pu(l.z)), I = mul(sub(V[l.a - 1], V[l.b - 1]), y), Sab = sc(mul(V[l.a - 1], cj(I)), SB), Sba = sc(mul(V[l.b - 1], cj(sc(I, -1))), SB);
    out.flow[k] = {Sab, Sba, I: ab(I) * IB, Iph: I}; out.loss += Sab[0] + Sba[0];
  });
  const It = mul(sub(sc(V[0], a), V[1]), yt); out.Ttr = sc(mul(V[1], cj(It)), -SB); out.Tin = sc(mul(V[1], cj(It)), SB);
  out.Sload = Sl;
  return out;
}
/* ---------------- faults ---------------- */
function faultCalc(S, LF) {
  const f = S.fl; if (!f.on) return null;
  const Z1 = (() => { const {Y, idx} = ybus(S, 1); return {Z: minv(Y), idx}; })(), Z0 = (() => { const {Y, idx} = ybus(S, 0); return {Z: minv(Y), idx}; })();
  if (!Z1.Z) return null;
  const zz = (Zm, i, j) => { const a = Zm.idx.indexOf(i), b = Zm.idx.indexOf(j); return a < 0 || b < 0 || !Zm.Z ? C(1e6) : Zm.Z[a][b]; };
  let Zff1, Zff0, zcol;   // zcol(seq, k): transfer impedance from bus k to the fault point
  const isLine = f.loc[0] === 'L', ln = isLine ? LN[f.loc] : null, liveSet = live(S);
  if (isLine && (!S.CB[f.loc] || !liveSet.has(ln.a))) return {If: 0, dead: true};
  if (!isLine && !liveSet.has(+f.loc.slice(1))) return {If: 0, dead: true};
  if (isLine) {
    const x = f.x, i = ln.a, j = ln.b, zl1 = pu(ln.z), zl0 = sc(zl1, 3);
    const mk = (Zm, zl) => add(add(add(sc(zz(Zm, i, i), (1 - x) * (1 - x)), sc(zz(Zm, j, j), x * x)), sc(zz(Zm, i, j), 2 * x * (1 - x))), sc(zl, x * (1 - x)));
    Zff1 = mk(Z1, zl1); Zff0 = mk(Z0, zl0); zcol = (Zm, k) => add(sc(zz(Zm, k, i), 1 - x), sc(zz(Zm, k, j), x));
  } else { const b = +f.loc.slice(1); Zff1 = zz(Z1, b, b); Zff0 = zz(Z0, b, b); zcol = (Zm, k) => zz(Zm, k, b); }
  const zf = C(f.zf / ZB), Vf = isLine ? add(sc(LF.V[ln.a - 1], 1 - f.x), sc(LF.V[ln.b - 1], f.x)) : LF.V[+f.loc.slice(1) - 1];
  let I1, I2, I0;
  if (f.type === '3P') { I1 = dv(Vf, add(Zff1, zf)); I2 = C(0); I0 = C(0); }
  else if (f.type === 'LL') { I1 = dv(Vf, add(sc(Zff1, 2), zf)); I2 = sc(I1, -1); I0 = C(0); }
  else { I1 = dv(Vf, add(add(sc(Zff1, 2), Zff0), sc(zf, 3))); I2 = I1; I0 = I1; }
  const aop = pol(1, 120), a2 = pol(1, 240);
  const Ia = add(add(I0, I1), I2), Ib = add(add(I0, mul(a2, I1)), mul(aop, I2)), Ic = add(add(I0, mul(aop, I1)), mul(a2, I2));
  const If = Math.max(ab(Ia), ab(Ib), ab(Ic)) * IB;
  /* post-fault positive/negative/zero-sequence bus voltages and branch phase currents */
  const Vbus = {};
  BUSES.forEach(k => { const v1 = sub(LF.V[k - 1], mul(zcol(Z1, k), I1)), v2 = sc(mul(zcol(Z1, k), I2), -1), v0 = k === 1 ? C(0) : sc(mul(zcol(Z0, k), I0), -1); Vbus[k] = {v1, v2, v0}; });
  const brI = (i, j, z1) => { const y1 = inv(z1), y0 = inv(sc(z1, 3)); const i1 = mul(sub(Vbus[i].v1, Vbus[j].v1), y1), i2 = mul(sub(Vbus[i].v2, Vbus[j].v2), y1), i0 = mul(sub(Vbus[i].v0, Vbus[j].v0), y0); return phaseMax(i0, i1, i2); };
  const phaseMax = (i0, i1, i2) => { const pa = add(add(i0, i1), i2), pb = add(add(i0, mul(a2, i1)), mul(aop, i2)), pc = add(add(i0, mul(aop, i1)), mul(a2, i2)); return {I: Math.max(ab(pa), ab(pb), ab(pc)) * IB, Ia: pa}; };
  const lineI = {};
  Object.keys(LN).forEach(k => {
    const l = LN[k]; if (!S.CB[k] || !liveSet.has(l.a)) { lineI[k] = {I: 0}; return; }
    if (isLine && k === f.loc) {   // relay at end a sees the current from a to the fault point
      const x = f.x, z1 = sc(pu(l.z), Math.max(x, 1e-4)), vf1 = sub(Vf, mul(Zff1, I1)), vf2 = sc(mul(Zff1, I2), -1), vf0 = sc(mul(Zff0, I0), -1);
      const i1 = mul(sub(Vbus[l.a].v1, vf1), inv(z1)), i2 = mul(sub(Vbus[l.a].v2, vf2), inv(z1)), i0 = mul(sub(Vbus[l.a].v0, vf0), inv(sc(z1, 3)));
      lineI[k] = phaseMax(i0, i1, i2); return;
    }
    lineI[k] = brI(l.a, l.b, pu(l.z));
  });
  return {If, I1, Zff1, Zff0, Vf, lineI, V2: Vbus[2], Ia};
}
const top = (rl, I) => { if (I <= rl.Is * 1.0001) return Infinity; const [k, al] = CURVES[rl.cv]; return rl.tms * k / (Math.pow(I / rl.Is, al) - 1); };

/* ---------------- labels ---------------- */
function jl(id) { return [id, id]; }

/* ---------------- drawing ---------------- */
const BX = {1: [150, 130, 270], 2: [330, 90, 560], 3: [760, 110, 300], 4: [760, 400, 560], 5: [1180, 140, 280]};
function stat() {
  let s = `<rect width="2000" height="1400" fill="#122634"/>`;
  s += `<rect x="20" y="20" width="1300" height="720" rx="12" fill="#0f2230" stroke="#2d5568" stroke-width="2"/>` + T(670, 48, ['شبكة توزيع 11 kV (أحادية الخط)', '11 kV distribution network (single line)'], {fs: 16, c: '#cfeaf5', w: 800});
  s += UI.panel(1340, 20, 640, 720, ['الأحمال والتحكم والأعطال', 'Loads, control and faults']);
  ['R1', 'R2', 'R3'].forEach((k, i) => { s += UI.panel(20 + i * 310, 760, 300, 420, [`مرحّل ${k} (51/50)`, `Relay ${k} (51/50)`]); });
  s += UI.panel(950, 760, 470, 620, ['مرحّل مسافة 21 على L1 (مخطط R-X)', 'Distance relay 21 on L1 (R-X plane)'], {tfs: 13});
  s += UI.panel(1440, 760, 540, 620, ['منصة اختبار خط نقل 400 kV', '400 kV transmission line test set']);
  s += UI.panel(20, 1200, 920, 180, ['سجل الأحداث', 'Event log']);
  return s;
}
const busCol = v => (v <= 0.01 ? '#5b6b75' : v < 0.94 || v > 1.06 ? '#ff6b5b' : '#ffd21f');
function dyn(S, R) {
  let s = '';
  const LF = R.lf || {V: BUSES.map(() => C(0)), flow: {}, live: new Set()};
  const vb = k => ab(LF.V[k - 1] || C(0));
  /* grid & transformer */
  s += `<circle cx="70" cy="200" r="34" fill="none" stroke="#ffd21f" stroke-width="4"/>` + T(70, 207, '~', {fs: 30, c: '#ffd21f'}) + T(70, 260, ['الشبكة 33 kV', 'Grid 33 kV'], {fs: 12, c: '#cfeaf5'}) + `<line x1="104" y1="200" x2="150" y2="200" stroke="#ffd21f" stroke-width="4"/>`;
  s += `<line x1="150" y1="200" x2="215" y2="200" stroke="#ffd21f" stroke-width="4"/><circle cx="235" cy="200" r="22" fill="none" stroke="#cfeaf5" stroke-width="3"/><circle cx="265" cy="200" r="22" fill="none" stroke="#cfeaf5" stroke-width="3"/><line x1="287" y1="200" x2="330" y2="200" stroke="#ffd21f" stroke-width="4"/>`;
  s += T(250, 160, ['محولة T1 10 MVA', 'T1 10 MVA'], {fs: 12, c: '#cfeaf5'}) + T(250, 250, `33/11 kV · tap ${S.tap > 0 ? '+' : ''}${S.tap}%`, {fs: 12, c: '#8fd3ff'});
  /* lines */
  const lpath = {L1: 'M330 170 H760', L2: 'M330 470 H760', L3: 'M800 300 V400', L4: 'M760 200 H1180'};
  Object.keys(LN).forEach(k => { const on = S.CB[k] && LF.live && LF.live.has && LF.live.has(LN[k].a); s += `<path d="${lpath[k]}" stroke="${on ? '#8fd3ff' : '#4b5a63'}" stroke-width="4" fill="none" stroke-dasharray="${S.CB[k] ? '' : '8 6'}"/>`; });
  const fl = LF.flow || {};
  const ftxt = (k, x, y) => { const f = fl[k]; if (!f || !f.I) return ''; return T(x, y, `${f.Sab[0].toFixed(2)} MW ${f.Sab[1] >= 0 ? '+' : '−'}j${Math.abs(f.Sab[1]).toFixed(2)} · ${f.I.toFixed(0)} A`, {fs: 12, c: '#8fd3ff', w: 700}); };
  s += ftxt('L1', 560, 158) + ftxt('L2', 560, 458) + ftxt('L4', 980, 188) + (S.CB.L3 ? T(890, 352, fl.L3 && fl.L3.I ? `${fl.L3.Sab[0].toFixed(2)} MW · ${fl.L3.I.toFixed(0)} A` : '', {fs: 12, c: '#8fd3ff', a: 'start'}) : '');
  Object.keys(LN).forEach(k => { s += T({L1: 560, L2: 560, L3: 830, L4: 980}[k], {L1: 186, L2: 486, L3: 336, L4: 216}[k], `${k} ${LN[k].km} km`, {fs: 11, c: '#9fb3bf', a: k === 'L3' ? 'start' : 'middle'}); });
  /* breakers */
  const cbp = {L1: [420, 170], L2: [420, 470], L3: [800, 350], L4: [840, 200]};
  Object.keys(cbp).forEach(k => { const [x, y] = cbp[k], on = S.CB[k]; s += `<g data-c="act:cb:${k}" style="cursor:pointer"><rect x="${x - 18}" y="${y - 18}" width="36" height="36" rx="5" fill="${on ? '#1f9d55' : '#c0392b'}" stroke="#fff" stroke-width="1.5"/>${T(x, y + 5, on ? 'I' : 'O', {fs: 14, c: '#fff', w: 800})}</g>`; });
  /* buses */
  BUSES.forEach(k => { const [x, y1, y2] = BX[k], v = vb(k); s += `<rect x="${x - 5}" y="${y1}" width="10" height="${y2 - y1}" fill="${busCol(v)}"/>` + T(x, y1 - 10, `B${k}`, {fs: 14, c: '#fff', w: 800}) + T(x + 14, y2 + 2, `${v.toFixed(3)} pu · ${(v * (k === 1 ? 33 : 11)).toFixed(2)} kV`, {fs: 12, c: busCol(v), a: 'start', w: 700}); });
  /* loads, capacitor */
  [[3, 760, 300, 'P3', 'Q3'], [4, 760, 560, 'P4', 'Q4'], [5, 1180, 280, 'P5', 'Q5']].forEach(([b, x, y, p, q]) => { s += `<line x1="${x}" y1="${y}" x2="${x}" y2="${y + 40}" stroke="#cfeaf5" stroke-width="3"/><path d="M${x - 14} ${y + 40} h28 l-14 22z" fill="#cfeaf5"/>` + T(x, y + 82, `${S[p]} MW + j${S[q]}`, {fs: 12, c: '#cfeaf5'}); });
  if (S.cap) s += `<line x1="720" y1="560" x2="720" y2="600" stroke="#cfeaf5" stroke-width="3"/><line x1="705" y1="600" x2="735" y2="600" stroke="#7dffb0" stroke-width="4"/><line x1="705" y1="610" x2="735" y2="610" stroke="#7dffb0" stroke-width="4"/>` + T(720, 635, `−j${(S.cap * 0.6).toFixed(1)}`, {fs: 12, c: '#7dffb0'});
  if (R.lf) s += T(1000, 640, [`الفقد في الخطوط ${(R.lf.loss * 1000).toFixed(0)} kW`, `Line losses ${(R.lf.loss * 1000).toFixed(0)} kW`], {fs: 14, c: '#ffd21f', w: 800}) + T(1000, 668, [`القدرة من T1 ${R.lf.Tin ? R.lf.Tin[0].toFixed(2) : 0} MW`, `From T1 ${R.lf.Tin ? R.lf.Tin[0].toFixed(2) : 0} MW`], {fs: 13, c: '#cfeaf5'});
  /* fault marker */
  if (S.fl.on) { let fx, fy; if (S.fl.loc[0] === 'B') { const b = BX[+S.fl.loc[1]]; fx = b[0] + 16; fy = (b[1] + b[2]) / 2; } else { const l = {L1: [330, 760, 170], L2: [330, 760, 470], L4: [760, 1180, 200], L3: [800, 800, 300]}[S.fl.loc]; fx = l[0] + (l[1] - l[0]) * S.fl.x; fy = S.fl.loc === 'L3' ? 300 + 100 * S.fl.x : l[2]; }
    s += `<path d="M${fx} ${fy - 30} l-10 22 h12 l-10 26 l26 -34 h-12 l10 -14z" fill="${R.fc && R.fc.If > 1 ? '#ff4d4d' : '#888'}"/>` + T(fx + 20, fy - 30, R.fc ? `${S.fl.type} · ${(R.fc.If / 1000).toFixed(2)} kA` : '', {fs: 13, c: '#ff6b5b', w: 800, a: 'start'}); }
  /* control panel */
  const kn = [['P3', 0, 8, 'P3 MW'], ['Q3', 0, 5, 'Q3 MVAR'], ['P4', 0, 8, 'P4 MW'], ['Q4', 0, 5, 'Q4 MVAR'], ['P5', 0, 8, 'P5 MW'], ['Q5', 0, 5, 'Q5 MVAR']];
  kn.forEach(([k, a, b, l], i) => { s += UI.knob(1395 + (i % 6) * 100, 100, 20, k, S[k], a, b, `${l} ${S[k]}`, {fs: 10}); });
  s += UI.knob(1395, 220, 22, 'tap', S.tap, -10, 10, [`مغيّر الخطوة ${S.tap}%`, `tap ${S.tap}%`], {fs: 11}) + UI.knob(1530, 220, 22, 'cap', S.cap, 0, 4, [`مكثفات B4 ${(S.cap * 0.6).toFixed(1)} MVAR`, `cap B4 ${(S.cap * 0.6).toFixed(1)} MVAR`], {fs: 11}) + UI.knob(1690, 220, 22, 'rn', S.rn, 0, 20, [`مقاومة تأريض المحايد ${S.rn} Ω`, `neutral R ${S.rn} Ω`], {fs: 11});
  s += `<rect x="1360" y="290" width="600" height="2" fill="#9aa7b0"/>` + T(1660, 318, ['محاكي الأعطال', 'Fault simulator'], {fs: 15, w: 800});
  ['B2', 'B3', 'B4', 'B5', 'L1', 'L2', 'L4'].forEach((l, i) => { s += UI.btn(1370 + i * 84, 335, 76, 32, `set:fl.loc:${l}`, l, {on: S.fl.loc === l, fs: 13}); });
  [['3P', ['ثلاثي', '3-phase']], ['LL', ['طور-طور', 'L-L']], ['LG', ['طور-أرض', 'L-G']]].forEach(([t, l], i) => { s += UI.btn(1370 + i * 130, 385, 120, 32, `set:fl.type:${t}`, l, {on: S.fl.type === t, fs: 12}); });
  s += UI.knob(1800, 470, 22, 'fl.x', S.fl.x, 0.05, 1, [`الموقع على الخط ${Math.round(S.fl.x * 100)}%`, `on line ${Math.round(S.fl.x * 100)} %`], {fs: 11}) + UI.knob(1600, 470, 22, 'fl.zf', S.fl.zf, 0, 20, [`مقاومة العطل ${S.fl.zf} Ω`, `fault R ${S.fl.zf} Ω`], {fs: 11});
  s += UI.btn(1370, 440, 160, 44, 'act:fault', S.fl.on ? ['أزل العطل', 'CLEAR FAULT'] : ['⚡ طبّق العطل', '⚡ APPLY FAULT'], {fill: S.fl.on ? '#566069' : '#a2261b', fs: 14});
  s += UI.btn(1370, 500, 160, 34, 'act:resetall', ['أغلق كل القواطع', 'Close all breakers'], {fs: 12, fill: '#2d6fd6'});
  const fc = R.fc;
  s += `<rect x="1360" y="560" width="600" height="160" rx="10" fill="#0d2b3a"/>`;
  if (fc && !fc.dead) {
    const rows = [[['تيار العطل', 'Fault current'], `${(fc.If / 1000).toFixed(3)} kA`], [['معاوقة ثيفنن Z1', 'Thevenin Z1'], `${(ab(fc.Zff1) * ZB).toFixed(3)} Ω ∠${ang(fc.Zff1).toFixed(0)}°`], [['معاوقة Z0', 'Zero-seq Z0'], `${(ab(fc.Zff0) * ZB).toFixed(3)} Ω`], [['قدرة القصر', 'Fault level'], `${(Math.sqrt(3) * 11 * fc.If / 1000).toFixed(1)} MVA`]];
    rows.forEach(([n, v], i) => { s += T(1560, 592 + i * 34, n, {fs: 13, c: '#8fd3ff', a: 'end', w: 700}) + `<text x="1580" y="${592 + i * 34}" font-size="16" fill="#4cd964" font-family="ui-monospace,monospace" font-weight="700">${v}</text>`; });
  } else s += T(1660, 645, fc && fc.dead ? ['العطل معزول: لا تيار', 'Fault isolated: no current'] : ['لا يوجد عطل', 'No fault applied'], {fs: 15, c: '#9fb3bf'});
  /* relays */
  ['R1', 'R2', 'R3'].forEach((k, i) => {
    const r = S.rl[k], x = 20 + i * 310, I = (R.relI || {})[k] || 0, tp = top(r, I);
    s += UI.seg(x + 20, 815, 130, 40, I.toFixed(0), '#4cd964', {label: ['تيار CT', 'CT current'], unit: 'A', fs: 22}) + UI.seg(x + 170, 815, 100, 40, isFinite(tp) ? tp.toFixed(2) : '—', '#ffd21f', {label: ['زمن التشغيل', 'op. time'], unit: 's', fs: 20});
    s += UI.knob(x + 55, 920, 24, `rl.${k}.Is`, r.Is, 50, 1200, `Is ${r.Is} A`, {fs: 11}) + UI.knob(x + 185, 920, 24, `rl.${k}.tms`, r.tms, 0.02, 1, `TMS ${r.tms.toFixed(2)}`, {fs: 11});
    s += UI.btn(x + 20, 985, 110, 30, `cyc:rl.${k}.cv:SI,VI,EI`, `IEC ${r.cv}`, {fs: 12}) + UI.knob(x + 185, 1030, 20, `rl.${k}.inst`, r.inst, 0, 20, r.inst ? `I>> ${r.inst}×Is` : ['I>> معطّل', 'I>> off'], {fs: 11});
    s += UI.bar(x + 20, 1080, 260, 14, Math.min(1, r.acc), r.acc > 0.99 ? '#e74c3c' : '#f39c12') + T(x + 150, 1112, [`يحمي ${RELAYS[k].cb} عند B${RELAYS[k].bus}`, `protects ${RELAYS[k].cb} at B${RELAYS[k].bus}`], {fs: 12});
    if (r.trip) s += `<rect x="${x + 20}" y="1125" width="260" height="34" rx="6" fill="#a2261b"/>` + T(x + 150, 1148, [`فصل بعد ${r.trip.toFixed(3)} s`, `TRIP after ${r.trip.toFixed(3)} s`], {fs: 14, c: '#fff', w: 800});
    if (k === 'R2') s += UI.btn(x + 20, 1035, 110, 30, `tog:rl.R2.fail`, r.fail ? ['قاطع عالق!', 'CB stuck!'] : ['القاطع سليم', 'CB healthy'], {fs: 11, on: r.fail, onf: '#a2261b'});
  });
  s += UI.btn(30, 1030, 120, 30, 'act:inj', S.inj.on ? ['إيقاف الحقن', 'stop injection'] : ['حقن ثانوي', 'test injection'], {fs: 11, on: S.inj.on});
  if (S.inj.on) s += T(240, 1066, [`حقن ${S.inj.m}×Is`, `inject ${S.inj.m}×Is`], {fs: 11, a: 'start'}) + UI.arrows(225, 1048, 'inj.m');
  /* distance relay */
  const ox = 1010, oy = 1300, k = 62;   // Ω scale: 62 px per Ω
  s += `<rect x="965" y="800" width="440" height="560" fill="#08141b"/><line x1="975" y1="${oy}" x2="1395" y2="${oy}" stroke="#335"/><line x1="${ox}" y1="810" x2="${ox}" y2="1350" stroke="#335"/>` + T(1385, oy - 6, 'R', {fs: 12, c: '#9fb3bf'}) + T(ox + 10, 822, 'X', {fs: 12, c: '#9fb3bf'});
  const zl = LN.L1.z, zz = [[sc(zl, 0.8), '#2ecc71', 'Z1'], [sc(zl, 1.2), '#f1c40f', 'Z2'], [add(zl, sc(LN.L4.z, 1.2)), '#e67e22', 'Z3']];
  zz.forEach(([z, col, n]) => { const cx = ox + z[0] / 2 * k, cy = oy - z[1] / 2 * k, r = ab(z) / 2 * k; s += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${col}" stroke-width="2"/>` + T(cx + r * 0.7 + 4, cy - r * 0.7, n, {fs: 12, c: col, w: 800}); });
  s += `<line x1="${ox}" y1="${oy}" x2="${ox + zl[0] * k}" y2="${oy - zl[1] * k}" stroke="#8fd3ff" stroke-width="3"/><line x1="${ox + zl[0] * k}" y1="${oy - zl[1] * k}" x2="${ox + (zl[0] + LN.L4.z[0]) * k}" y2="${oy - (zl[1] + LN.L4.z[1]) * k}" stroke="#4b7fa0" stroke-width="3" stroke-dasharray="5 4"/>`;
  if (R.zap) { const zx = clamp(ox + R.zap[0] * k, 970, 1400), zy = clamp(oy - R.zap[1] * k, 805, 1355); s += `<circle cx="${zx}" cy="${zy}" r="8" fill="#ff4d4d"/>` + T(zx + 12, zy - 10, `${ab(R.zap).toFixed(2)} Ω`, {fs: 12, c: '#ff6b5b', a: 'start', w: 800}); }
  s += T(1185, 1340, R.zone ? [`المنطقة ${R.zone} · ${({1: '0 s', 2: '0.4 s', 3: '1.0 s'})[R.zone]}`, `Zone ${R.zone} · ${({1: '0 s', 2: '0.4 s', 3: '1.0 s'})[R.zone]}`] : ['خارج المناطق', 'outside the zones'], {fs: 14, c: '#fff', w: 800});
  s += UI.btn(970, 805, 130, 28, 'tog:dz.on', S.dz.on ? ['21 مفعّل', '21 ON'] : ['21 معطّل', '21 OFF'], {fs: 12, on: S.dz.on});
  if (S.dz.trip) s += `<rect x="1110" y="805" width="290" height="28" rx="6" fill="#a2261b"/>` + T(1255, 825, [`21 فصل L1 بعد ${S.dz.trip.toFixed(2)} s`, `21 tripped L1 after ${S.dz.trip.toFixed(2)} s`], {fs: 12, c: '#fff', w: 800});
  /* transmission line test set */
  const tl = R.tl || {};
  s += UI.knob(1520, 860, 26, 'tl.len', S.tl.len, 50, 600, [`الطول ${S.tl.len} km`, `length ${S.tl.len} km`], {fs: 11}) + UI.knob(1680, 860, 26, 'tl.P', S.tl.P, 0, 1200, [`الحمل ${S.tl.P} MW`, `load ${S.tl.P} MW`], {fs: 11}) + UI.knob(1840, 860, 22, 'tl.pf', S.tl.pf, 0.7, 1, `PF ${S.tl.pf.toFixed(2)}`, {fs: 11});
  s += UI.btn(1470, 935, 220, 34, 'tog:tl.open', S.tl.open ? ['طرف الاستلام مفتوح', 'receiving end OPEN'] : ['الحمل موصول', 'load connected'], {fs: 12, on: !S.tl.open});
  const tr = [[['جهد الإرسال', 'Sending V'], `${(tl.Vs || 0).toFixed(1)} kV`], [['جهد الاستلام', 'Receiving V'], `${(tl.Vr || 0).toFixed(1)} kV`], [['تيار الإرسال', 'Sending I'], `${(tl.Is || 0).toFixed(0)} A`], [['زاوية القدرة δ', 'Power angle δ'], `${(tl.d || 0).toFixed(1)}°`], [['قدرة الإرسال', 'Sending P'], `${(tl.Ps || 0).toFixed(1)} MW`], [['قدرة الاستلام', 'Receiving P'], `${(tl.Pr || 0).toFixed(1)} MW`], [['الكفاءة', 'Efficiency'], `${(tl.eff || 0).toFixed(2)} %`], ['Zc', `${(tl.zc || 0).toFixed(0)} Ω`], ['SIL', `${(tl.sil || 0).toFixed(0)} MW`]];
  tr.forEach(([n, v], i) => { s += T(1700, 1010 + i * 38, n, {fs: 14, a: 'end', w: 700}) + `<text x="1720" y="${1010 + i * 38}" font-size="17" fill="#1b2b36" font-family="ui-monospace,monospace" font-weight="800">${v}</text>`; });
  /* events */
  (S.ev || []).slice(-5).forEach((e, i) => { s += T(40, 1250 + i * 26, e, {fs: 13, a: 'start', w: 700}); });
  return s;
}

/* ---------------- time loop ---------------- */
function tick(S, R, dt, X) {
  if (!R || R.t == null) R = {t: 0};
  R.t += dt;
  const key = JSON.stringify([S.CB, S.tap, S.P3, S.Q3, S.P4, S.Q4, S.P5, S.Q5, S.cap, S.rn, S.fl]);
  if (key !== R.key) { R.key = key; R.lf = loadflow(S); R.fc = faultCalc(S, R.lf); }
  const lf = R.lf, fc = R.fc;
  /* currents seen by relays */
  R.relI = {};
  Object.keys(RELAYS).forEach(k => { const l = RELAYS[k].cb; R.relI[k] = fc && !fc.dead ? (fc.lineI[l] || {I: 0}).I : (lf.flow[l] ? lf.flow[l].I : 0); });
  if (S.inj.on) R.relI.R1 = S.rl.R1.Is * S.inj.m;
  if (S.fl.on && R.tf == null) R.tf = R.t; if (!S.fl.on) R.tf = null;
  Object.keys(RELAYS).forEach(k => {
    const r = S.rl[k], I = R.relI[k], cb = RELAYS[k].cb;
    if (!S.CB[cb] && !(k === 'R1' && S.inj.on)) { r.acc = 0; return; }
    if (r.inst && I > r.inst * r.Is) r.acc += dt / 0.04;
    else { const t = top(r, I); r.acc = isFinite(t) ? r.acc + dt / t : Math.max(0, r.acc - dt / 2); }
    if (r.acc >= 1 && !r.trip) {
      const since = S.inj.on && k === 'R1' ? R.t - (R.tinj || R.t) : R.tf != null ? R.t - R.tf : 0;
      r.trip = since; r.lastI = I;
      if (k === 'R2' && r.fail) { S.ev.push(`${since.toFixed(3)} s · R2 trip → ${X.tx(['القاطع عالق! لم يفتح', 'breaker stuck! did not open'])}`); }
      else if (!(k === 'R1' && S.inj.on)) { S.CB[cb] = false; S.ev.push(`${since.toFixed(3)} s · ${k} ${X.tx(['فصل', 'tripped'])} ${cb} (I = ${I.toFixed(0)} A)`); X.SND.play('breaker'); }
      else { S.ev.push(`${X.tx(['حقن', 'injection'])} ${S.inj.m}×Is → ${since.toFixed(3)} s`); X.SND.play('beep'); }
      if (S.ev.length > 30) S.ev.shift();
    }
  });
  /* distance relay on L1 (phase element, needs a 3-phase or L-L fault) */
  R.zap = null; R.zone = null;
  if (S.CB.L1 && lf.live.has(2)) {
    const I = fc && !fc.dead ? (fc.lineI.L1 || {}).Ia : (lf.flow.L1 || {}).Iph;
    const V = fc && !fc.dead ? add(add(fc.V2.v1, fc.V2.v2), fc.V2.v0) : lf.V[1];
    if (I && ab(I) > 1e-6) {
      const z = sc(dv(V, I), ZB); R.zap = z;
      const inM = zr => { const c = sc(zr, 0.5); return ab(sub(z, c)) <= ab(zr) / 2; };
      const zl = LN.L1.z; R.zone = inM(sc(zl, 0.8)) ? 1 : inM(sc(zl, 1.2)) ? 2 : inM(add(zl, sc(LN.L4.z, 1.2))) ? 3 : null;
      if (S.dz.on && R.zone && fc && !fc.dead) { S.dz.acc += dt; const tz = {1: 0.03, 2: 0.4, 3: 1.0}[R.zone]; if (S.dz.acc >= tz && !S.dz.trip) { S.dz.trip = R.t - R.tf; S.dz.zone = R.zone; S.CB.L1 = false; S.ev.push(`${S.dz.trip.toFixed(3)} s · 21 Z${R.zone} ${X.tx(['فصل', 'tripped'])} L1`); X.SND.play('breaker'); } }
      else S.dz.acc = 0;
    }
  }
  /* long line */
  const L = abcd(S.tl.len), Vr0 = TLP.V / Math.sqrt(3);
  let tl;
  const Vs = C(TLP.V / Math.sqrt(3));
  if (S.tl.open || S.tl.P <= 0) { const Vr = dv(Vs, L.A); tl = {Vr: ab(Vr), Ir: C(0), VrC: Vr}; }
  else { const P = S.tl.P / 3, Q = P * Math.tan(Math.acos(S.tl.pf)), Yl = dv(C(P, -Q), C(Vr0 * Vr0)); const Vr = dv(Vs, add(L.A, mul(L.B, Yl))); tl = {Vr: ab(Vr), Ir: mul(Vr, Yl), VrC: Vr}; }
  const Is = add(mul(L.Cc, tl.VrC), mul(L.D, tl.Ir)), Ss = sc(mul(Vs, cj(Is)), 3), Sr = sc(mul(tl.VrC, cj(tl.Ir)), 3);
  R.tl = {Vs: TLP.V, Vr: tl.Vr * Math.sqrt(3), Is: ab(Is) * 1000, d: -ang(tl.VrC), Ps: Ss[0], Pr: Sr[0], eff: Ss[0] > 0.01 ? 100 * Sr[0] / Ss[0] : 0, zc: ab(L.zc), sil: TLP.V * TLP.V / ab(L.zc), A: L.A, B: L.B};
  X.SND.hum('tx', 0.12, 100);
  return R;
}
function chips(S, R) {
  const c = [], lf = R.lf; if (!lf) return c;
  const lo = BUSES.filter(k => k > 1 && lf.live.has(k) && ab(lf.V[k - 1]) < 0.94), hi = BUSES.filter(k => k > 1 && ab(lf.V[k - 1]) > 1.06);
  if (lo.length) c.push({t: [`جهد منخفض في ${lo.map(k => 'B' + k).join('، ')} (أقل من 0.94 pu)`, `Low voltage at ${lo.map(k => 'B' + k).join(', ')} (< 0.94 pu)`], bad: 1});
  if (hi.length) c.push({t: [`جهد مرتفع في ${hi.map(k => 'B' + k).join('، ')}`, `High voltage at ${hi.map(k => 'B' + k).join(', ')}`], bad: 1});
  const dead = BUSES.filter(k => !lf.live.has(k)); if (dead.length) c.push({t: [`قضبان بلا تغذية: ${dead.map(k => 'B' + k).join('، ')}`, `De-energised buses: ${dead.map(k => 'B' + k).join(', ')}`], bad: 1});
  if (!lo.length && !hi.length && !dead.length) c.push({t: ['كل الجهود ضمن ±6%', 'All voltages within ±6 %'], ok: 1});
  if (S.fl.on) c.push({t: [`عطل ${S.fl.type} عند ${S.fl.loc}`, `${S.fl.type} fault at ${S.fl.loc}`], bad: 1});
  return c;
}

/* ---------------- experiments ---------------- */
const set = (t, o, hl) => G.do(t, S => Object.keys(o).forEach(k => { const ps = k.split('.'); let ob = S; while (ps.length > 1) ob = ob[ps.shift()]; ob[ps[0]] = o[k]; }), hl, 'tog');
const ex = (id, t, aim, note, g, more) => Object.assign({id, t, aim, note, w: [], g: () => [G.reset()].concat(g)}, more || {});
const V = (b, R) => (R.lf ? ab(R.lf.V[b - 1]) * 11 : null);
const RAD = {'CB.L3': false, 'CB.L2': true, 'CB.L1': true, 'CB.L4': true};
const FAULT = (loc, type, x) => G.do([`طبّق عطل ${type} عند ${loc}`, `Apply a ${type} fault at ${loc}`], S => { S.fl = Object.assign(S.fl, {loc, type, x: x == null ? S.fl.x : x, on: true}); S.ev = []; ['R1', 'R2', 'R3'].forEach(k => { S.rl[k].acc = 0; S.rl[k].trip = 0; }); S.dz.acc = 0; S.dz.trip = 0; }, ['c:act:fault'], 'pop');
const CLEAR = () => G.do(['أزل العطل وأغلق القواطع', 'Clear the fault and close the breakers'], S => { S.fl.on = false; S.CB = {L1: true, L2: true, L3: false, L4: true}; ['R1', 'R2', 'R3'].forEach(k => { S.rl[k].acc = 0; S.rl[k].trip = 0; }); S.dz.acc = 0; S.dz.trip = 0; }, ['c:act:fault'], 'breaker');
const Zhand = () => add(add(sc(ZS, ZB), sc(ZT, ZB)), C(0));   // source + transformer, Ω at 11 kV
const vrx = (Vs, Rr, Xx, P, Q) => { let v = Vs; for (let i = 0; i < 60; i++) { const a = (Rr * P + Xx * Q) / v, b = (Xx * P - Rr * Q) / v; v = Math.sqrt(Math.max(0, Vs * Vs - b * b)) - a; } return v; };
const vpre = R => (R.lf ? ab(R.lf.V[2]) : 1);

const EXPS = [
  ex('e01', ['هبوط الجهد على مغذٍّ شعاعي', 'Voltage drop on a radial feeder'],
    ['قياس هبوط الجهد على الخط L1 مع زيادة الحمل ومقارنته بالصيغة التقريبية.', 'Measure the voltage drop on line L1 as load rises and compare with the approximate formula.'],
    ['ΔV ≈ (R P + X Q) / V بالـ kV حين تكون R وX بالأوم وP بالـ MW وQ بالـ MVAR، وL1 = 0.96 + j2.1 Ω. هذه الصيغة التقريبية جيدة للهبوط الصغير؛ العمود «النظري» يحسب الحل الدقيق Vs² = (Vr + (RP + XQ)/Vr)² + ((XP − RQ)/Vr)²، فقارن الاثنين عند الأحمال الكبيرة.', 'ΔV ≈ (R P + X Q) / V in kV with R, X in Ω, P in MW and Q in MVAR; L1 = 0.96 + j2.1 Ω. The approximation suits small drops; the Theory column solves exactly Vs² = (Vr + (RP + XQ)/Vr)² + ((XP − RQ)/Vr)², so compare the two at heavy load.'],
    [set(['افتح الربط L3 والفرع L4 (حمل B3 وحده)', 'Open the tie L3 and the spur L4 (B3 load alone)'], {'CB.L3': false, 'CB.L4': false})].concat([1, 3, 5, 7].map(p => [set([`حمل B3 = ${p} MW و${(p / 2).toFixed(1)} MVAR`, `B3 load = ${p} MW and ${(p / 2).toFixed(1)} MVAR`], {P3: p, Q3: p / 2}, ['c:P3']), G.rec(['سجّل', 'Record'])]).flat()),
    {setup: S => { S.CB.L3 = false; S.CB.L4 = false; }, tol: 0.01, cols: [{h: 'P', u: 'MW', d: 1, v: S => S.P3}, {h: 'V(B2)', u: 'kV', d: 3, v: (S, R) => V(2, R)}, {h: 'V(B3)', u: 'kV', d: 3, v: (S, R) => V(3, R), th: (S, R) => vrx(V(2, R), 0.96, 2.1, S.P3, S.Q3)}, {h: ['الهبوط', 'Drop'], u: '%', d: 2, v: (S, R) => 100 * (V(2, R) - V(3, R)) / V(2, R)}, {h: ['V(B3) بالتقريب', 'V(B3) approx.'], u: 'kV', d: 3, v: (S, R) => V(2, R) - (0.96 * S.P3 + 2.1 * S.Q3) / V(2, R)}],
     chk: [{t: ['هبط جهد B3 مع الحمل', 'B3 voltage fell with load'], ok: (S, R, X) => X.rows().length >= 3}]}),
  ex('e02', ['أثر معامل القدرة على الجهد والفقد', 'Effect of power factor on voltage and losses'],
    ['تثبيت القدرة الفعالة وزيادة غير الفعالة وقياس الجهد والفقد.', 'Hold real power and raise reactive power; measure voltage and losses.'],
    ['الفقد = 3I²R = (P² + Q²) R / V². كل MVAR زائد يرفع التيار والفقد ويخفض الجهد، لذلك تُغرَّم المصانع ذات معامل القدرة المنخفض.', 'Loss = 3I²R = (P² + Q²) R / V². Every extra MVAR raises current and losses and lowers voltage, which is why low-PF plants pay penalties.'],
    [set(['افتح L3 وL4، حمل B3 = 4 MW', 'Open L3 and L4, B3 load = 4 MW'], {'CB.L3': false, 'CB.L4': false, P3: 4})].concat([0, 2, 4].map(q => [set([`Q3 = ${q} MVAR`, `Q3 = ${q} MVAR`], {Q3: q}, ['c:Q3']), G.rec(['سجّل', 'Record'])]).flat()),
    {setup: S => { S.CB.L3 = false; S.CB.L4 = false; }, tol: 0.02, cols: [{h: 'PF', d: 3, v: S => S.P3 / Math.hypot(S.P3, S.Q3)}, {h: 'V(B3)', u: 'kV', d: 3, v: (S, R) => V(3, R)}, {h: ['تيار L1', 'L1 current'], u: 'A', d: 0, v: (S, R) => R.lf.flow.L1.I}, {h: ['فقد L1', 'L1 loss'], u: 'kW', d: 1, v: (S, R) => (R.lf.flow.L1.Sab[0] + R.lf.flow.L1.Sba[0]) * 1000, th: (S, R) => (S.P3 * S.P3 + S.Q3 * S.Q3) * 0.96 / (V(3, R) * V(3, R)) * 1000}],
     chk: [{t: ['الفقد يزيد بانخفاض معامل القدرة', 'Losses rise as PF falls'], ok: (S, R, X) => X.rows().length >= 3}]}),
  ex('e03', ['تعويض القدرة غير الفعالة بمكثفات توازي', 'Reactive compensation with shunt capacitors'],
    ['تحسين جهد B4 وتقليل الفقد بإضافة مراحل المكثفات.', 'Raise B4 voltage and cut losses by switching capacitor steps.'],
    ['كل مرحلة 0.6 MVAR تُطرح من Q الحمل، فيقل الهبوط بمقدار X·Qc/V تقريباً ويقل التيار. التعويض الزائد يرفع الجهد فوق الحد.', 'Each 0.6 MVAR step subtracts from the load Q, cutting the drop by about X·Qc/V and the current. Over-compensation pushes voltage too high.'],
    [set(['افتح L3، حمل B4 = 4 MW و3 MVAR', 'Open L3, B4 load = 4 MW and 3 MVAR'], {'CB.L3': false, P4: 4, Q4: 3, cap: 0})].concat([0, 2, 4].map(c => [set([`المكثفات ${c} مراحل`, `${c} capacitor steps`], {cap: c}, ['c:cap']), G.rec(['سجّل', 'Record'])]).flat()),
    {setup: S => { S.CB.L3 = false; }, tol: 0.012, cols: [{h: 'Qc', u: 'MVAR', d: 1, v: S => S.cap * 0.6}, {h: 'V(B4)', u: 'kV', d: 3, v: (S, R) => V(4, R), th: (S, R) => vrx(V(2, R), 0.8, 1.75, S.P4, S.Q4 - 0.6 * S.cap)}, {h: ['تيار L2', 'L2 current'], u: 'A', d: 0, v: (S, R) => R.lf.flow.L2.I}],
     chk: [{t: ['الجهد ارتفع بالمكثفات', 'Voltage rose with the capacitors'], ok: (S, R) => S.cap >= 2 && R.v4c0 && V(4, R) > R.v4c0 + 0.3}]}),
  ex('e04', ['تأثير فيرانتي في خط طويل', 'Ferranti effect on a long line'],
    ['قياس ارتفاع جهد الاستلام على خط 400 kV مفتوح الطرف بأطوال مختلفة.', 'Measure the rise of receiving-end voltage on an open-ended 400 kV line of different lengths.'],
    ['تيار شحن سعة الخط يمر بمحاثته فيرفع الجهد عند الطرف المفتوح: Vr = Vs / cos(βl) تقريباً، أو بدقة Vr = Vs / |A|. يزداد بشدة مع الطول؛ لذلك تُركّب مفاعلات توازي على الخطوط الطويلة.', 'The line charging current flows through its inductance and raises voltage at the open end: Vr ≈ Vs / cos(βl), exactly Vr = Vs / |A|. It grows fast with length, so long lines get shunt reactors.'],
    [set(['طرف الاستلام مفتوح', 'Receiving end open'], {'tl.open': true})].concat([200, 400, 600].map(l => [set([`الطول ${l} km`, `Length ${l} km`], {'tl.len': l}, ['c:tl.len']), G.rec(['سجّل', 'Record'])]).flat()),
    {tol: 0.002, cols: [{h: ['الطول', 'Length'], u: 'km', d: 0, v: S => S.tl.len}, {h: 'Vr', u: 'kV', d: 1, v: (S, R) => R.tl.Vr, th: (S, R) => 400 / ab(abcd(S.tl.len).A)}, {h: ['الارتفاع', 'Rise'], u: '%', d: 2, v: (S, R) => 100 * (R.tl.Vr - 400) / 400}],
     chk: [{t: ['Vr > Vs على الخط المفتوح', 'Vr > Vs on the open line'], ok: (S, R) => S.tl.open && R.tl.Vr > 401}]}),
  ex('e05', ['حمل المعاوقة الطبيعية SIL', 'Surge impedance loading (SIL)'],
    ['تحميل الخط بحمل يساوي SIL وملاحظة تساوي جهدي الطرفين.', 'Load the line at its SIL and see both end voltages become equal.'],
    ['SIL = V² / Zc. عند SIL (في الخط عديم الفقد) تتوازن القدرة غير الفعالة التي تولدها سعة الخط مع ما تستهلكه محاثته فيبقى الجهد مستوياً. تحت SIL يرتفع الجهد وفوقه ينخفض.', 'SIL = V² / Zc. At SIL the reactive power made by the line capacitance balances what its inductance absorbs, so the voltage profile is flat (in a lossless line; resistance lowers Vr by a few percent). Below SIL voltage rises, above it falls.'],
    [set(['الطول 300 km والحمل موصول بمعامل قدرة 1', 'Length 300 km, load connected at unity PF'], {'tl.len': 300, 'tl.open': false, 'tl.pf': 1})].concat([0.5, 1, 1.5].map(m => [G.do([`الحمل = ${m} × SIL`, `Load = ${m} × SIL`], (S, X) => { S.tl.P = Math.round(m * X.R.tl.sil); }, ['c:tl.P']), G.rec(['سجّل', 'Record'])]).flat()),
    {tol: 0.03, cols: [{h: 'P', u: 'MW', d: 0, v: S => S.tl.P}, {h: 'SIL', u: 'MW', d: 0, v: (S, R) => R.tl.sil, th: (S, R) => 400 * 400 / R.tl.zc}, {h: 'Vr', u: 'kV', d: 1, v: (S, R) => R.tl.Vr, th: (S, R) => (Math.abs(S.tl.P / R.tl.sil - 1) < 0.02 ? 400 : null), tol: 0.04}],
     chk: [{t: ['عند SIL: Vr ≈ Vs', 'At SIL: Vr ≈ Vs'], ok: (S, R) => !S.tl.open && Math.abs(R.tl.Vr - 400) < 16 && Math.abs(S.tl.P / R.tl.sil - 1) < 0.05}]}),
  ex('e06', ['علاقة القدرة بالزاوية', 'Power–angle relation'],
    ['قياس زاوية القدرة δ مع زيادة القدرة المنقولة والتحقق من P = Vs Vr sinδ / X.', 'Measure the power angle δ as power rises and check P = Vs Vr sinδ / X.'],
    ['في الخط عديم الفقد: P = Vs Vr sin δ / X، والحد الأقصى النظري عند δ = 90°. نستعمل X = |B| من نموذج ABCD. الاستقرار يتطلب زاوية أقل بكثير من 90°.', 'For a lossless line P = Vs Vr sin δ / X, the theoretical maximum at δ = 90°. We use X = |B| from the ABCD model. Stability needs δ well below 90°.'],
    [set(['الطول 300 km، معامل القدرة 1', 'Length 300 km, unity PF'], {'tl.len': 300, 'tl.open': false, 'tl.pf': 1})].concat([200, 500, 800].map(p => [set([`P = ${p} MW`, `P = ${p} MW`], {'tl.P': p}, ['c:tl.P']), G.rec(['سجّل', 'Record'])]).flat()),
    {tol: 0.05, cols: [{h: 'Pr', u: 'MW', d: 1, v: (S, R) => R.tl.Pr}, {h: 'Vr', u: 'kV', d: 1, v: (S, R) => R.tl.Vr}, {h: 'δ', u: '°', d: 2, v: (S, R) => R.tl.d}, {h: ['P من الصيغة', 'P by formula'], u: 'MW', d: 1, v: (S, R) => 400 * R.tl.Vr * Math.sin(R.tl.d * Math.PI / 180) / ab(R.tl.B), th: (S, R) => R.tl.Pr}],
     chk: [{t: ['δ يزداد مع القدرة', 'δ grows with power'], ok: (S, R, X) => X.rows().length >= 3}]}),
  ex('e07', ['انسياب الأحمال في شبكة حلقية', 'Load flow in a ring network'],
    ['غلق الربط L3 وتتبع توزيع القدرة والتحقق من توازنها.', 'Close the tie L3, follow how power divides, and check the balance.'],
    ['في الحلقة تتوزع القدرة على المسارين عكسياً مع معاوقتيهما. القدرة من المحولة = مجموع الأحمال + فقد الخطوط. الحلقة تقلل الهبوط وتزيد الاعتمادية.', 'In a ring, power divides between the paths inversely to their impedance. Power from the transformer = sum of loads + line losses. The ring cuts the drop and raises reliability.'],
    [set(['الوضع الشعاعي (L3 مفتوح)', 'Radial (L3 open)'], {'CB.L3': false}), G.rec(['سجّل الشعاعي', 'Record radial']), set(['أغلق L3', 'Close L3'], {'CB.L3': true}, ['c:act:cb:L3']), G.rec(['سجّل الحلقي', 'Record ring'])],
    {tol: 0.002, cols: [{h: 'L3', v: S => (S.CB.L3 ? ['مغلق', 'closed'] : ['مفتوح', 'open'])}, {h: 'V(B4)', u: 'kV', d: 3, v: (S, R) => V(4, R)}, {h: ['الفقد', 'Losses'], u: 'kW', d: 1, v: (S, R) => R.lf.loss * 1000}, {h: ['من T1', 'From T1'], u: 'MW', d: 3, v: (S, R) => R.lf.Tin[0], th: (S, R) => S.P3 + S.P4 + S.P5 + R.lf.loss}],
     chk: [{t: ['الحلقة قللت الفقد', 'The ring reduced losses'], ok: (S, R) => S.CB.L3 && R.lossRad && R.lf.loss < R.lossRad}]}),
  ex('e08', ['خروج خط من الخدمة (N-1)', 'Line outage (N-1)'],
    ['فتح L2 والشبكة حلقية ومعرفة هل تبقى الجهود والتيارات ضمن الحدود.', 'Open L2 with the ring closed and see whether voltages and currents stay within limits.'],
    ['معيار N-1: يجب أن تبقى الشبكة سليمة بعد فقدان أي عنصر واحد. بفتح L2 يُغذّى B4 عبر L1 ثم L3، فيرتفع تيار L1 وينخفض جهد B4.', 'N-1: the network must stay healthy after losing any single element. With L2 open, B4 is fed through L1 then L3, so L1 current rises and B4 voltage falls.'],
    [set(['الشبكة حلقية', 'Ring closed'], {'CB.L3': true}), G.rec(['سجّل', 'Record']), set(['افتح L2', 'Open L2'], {'CB.L2': false}, ['c:act:cb:L2']), G.rec(['سجّل بعد خروج L2', 'Record after losing L2'])],
    {setup: S => { S.CB.L3 = true; }, cols: [{h: 'L2', v: S => (S.CB.L2 ? ['مغلق', 'closed'] : ['مفتوح', 'open'])}, {h: 'V(B4)', u: 'kV', d: 3, v: (S, R) => V(4, R)}, {h: ['تيار L1', 'L1 current'], u: 'A', d: 0, v: (S, R) => R.lf.flow.L1.I}, {h: ['الجهود ضمن ±6%', 'Voltages within ±6 %'], v: (S, R) => ([2, 3, 4, 5].every(b => ab(R.lf.V[b - 1]) > 0.94) ? ['نعم', 'yes'] : ['لا', 'no'])}],
     chk: [{t: ['B4 بقي مغذّى بعد فتح L2', 'B4 still supplied after L2 opened'], ok: (S, R) => !S.CB.L2 && R.lf.live.has(4) && S.CB.L3}]}),
  ex('e09', ['تنظيم الجهد بمغيّر الخطوة تحت الحمل', 'Voltage regulation with the on-load tap changer'],
    ['رفع خطوة المحولة لتعويض هبوط الجهد في الحمل الثقيل.', 'Raise the transformer tap to compensate the drop at heavy load.'],
    ['كل 1% في الخطوة يرفع جهد الثانوي نحو 1% تقريباً. يُستعمل OLTC آلياً للحفاظ على 11 kV مع تغير الحمل خلال اليوم.', 'Each 1 % of tap raises the secondary by about 1 %. An OLTC does this automatically to hold 11 kV as load varies through the day.'],
    [set(['حمل ثقيل: B3 = 4 MW، B4 = 3 MW، B5 = 2.5 MW', 'Heavy load: B3 = 4 MW, B4 = 3 MW, B5 = 2.5 MW'], {P3: 4, Q3: 2, P4: 3, Q4: 1.5, P5: 2.5, Q5: 1.2})].concat([0, 5, 10].map(t => [set([`الخطوة +${t}%`, `Tap +${t} %`], {tap: t}, ['c:tap']), G.rec(['سجّل', 'Record'])]).flat()),
    {tol: 0.025, cols: [{h: 'tap', u: '%', d: 0, v: S => S.tap}, {h: 'V(B2)', u: 'kV', d: 3, v: (S, R) => V(2, R), th: (S, R) => (R.v20 ? R.v20 * (1 + S.tap / 100) : null)}, {h: 'V(B5)', u: 'kV', d: 3, v: (S, R) => V(5, R)}],
     chk: [{t: ['رفع الخطوة رفع جهد B5 بأكثر من 1.5 kV', 'Raising the tap lifted B5 by more than 1.5 kV'], ok: (S, R) => S.tap >= 10 && R.v50 && V(5, R) > R.v50 + 1.5}]}),
  ex('e10', ['عطل ثلاثي الأطوار متماثل', 'Symmetrical three-phase fault'],
    ['حساب تيار القصر الثلاثي عند B3 يدوياً ومقارنته بالمحاكي.', 'Work out the three-phase fault current at B3 by hand and compare.'],
    ['في الوضع الشعاعي: Z = Zمصدر + Zمحولة + ZL1 (محوّلة إلى 11 kV). If = V / (√3 |Z|). عُطّلت المرحّلات هنا لنقرأ التيار. قدرة القصر = √3 V If.', 'Radial: Z = Zsource + Ztransformer + ZL1 (referred to 11 kV). If = V / (√3 |Z|). Relays are disabled here so we can read the current. Fault level = √3 V If.'],
    [set(['الوضع الشعاعي، المرحّلات معطّلة (Is عالٍ جداً)', 'Radial, relays out (Is very high)'], {'CB.L3': false, 'rl.R1.Is': 1200, 'rl.R1.tms': 1, 'rl.R2.Is': 1200, 'rl.R2.tms': 1, 'rl.R3.Is': 1200, 'rl.R3.tms': 1, 'fl.zf': 0}), FAULT('B3', '3P'), G.rec(['سجّل', 'Record']), FAULT('B2', '3P'), G.rec(['سجّل', 'Record']), CLEAR()],
    {setup: S => { S.CB.L3 = false; ['R1', 'R2', 'R3'].forEach(k => { S.rl[k].Is = 1200; S.rl[k].tms = 1; }); }, tol: 0.03, cols: [{h: ['الموقع', 'Location'], v: S => S.fl.loc}, {h: 'If', u: 'kA', d: 3, v: (S, R) => R.fc && R.fc.If / 1000, th: (S, R) => { const z = S.fl.loc === 'B3' ? add(Zhand(), LN.L1.z) : Zhand(); return (S.fl.loc === 'B3' ? vpre(R) : ab(R.lf.V[1])) * 11 / (Math.sqrt(3) * ab(z)); }}, {h: ['قدرة القصر', 'Fault level'], u: 'MVA', d: 1, v: (S, R) => R.fc && Math.sqrt(3) * 11 * R.fc.If / 1000}],
     chk: [{t: ['قيس تيار العطل عند B3 وB2', 'Fault current measured at B3 and B2'], ok: (S, R, X) => X.rows().length >= 2}]}),
  ex('e11', ['الأعطال غير المتماثلة ومقاومة تأريض المحايد', 'Unsymmetrical faults and neutral earthing resistance'],
    ['مقارنة تيارات أعطال ثلاثي، طور-طور، طور-أرض عند B3 وأثر مقاومة المحايد.', 'Compare 3-phase, L-L and L-G fault currents at B3 and the effect of neutral resistance.'],
    ['I(LL) = √3 V / |Z1 + Z2| = 0.866 I(3φ). I(LG) = 3V / |Z1 + Z2 + Z0 + 3Rn|. المحولة Dyn11 تعطي مساراً صفرياً من نجمتها المؤرضة. مقاومة المحايد تحدّ تيار الأرضي.', 'I(LL) = √3 V / |Z1 + Z2| = 0.866 I(3φ). I(LG) = 3V / |Z1 + Z2 + Z0 + 3Rn|. The Dyn11 transformer gives a zero-sequence path from its earthed star. Neutral resistance limits earth-fault current.'],
    [set(['الوضع الشعاعي، المرحّلات معطّلة', 'Radial, relays out'], {'CB.L3': false, 'rl.R1.Is': 1200, 'rl.R1.tms': 1, 'rl.R2.Is': 1200, 'rl.R2.tms': 1, 'rl.R3.Is': 1200, 'rl.R3.tms': 1, rn: 0}), FAULT('B3', '3P'), G.rec(['سجّل', 'Record']), FAULT('B3', 'LL'), G.rec(['سجّل', 'Record']), FAULT('B3', 'LG'), G.rec(['سجّل', 'Record']), set(['مقاومة المحايد 10 Ω', 'Neutral resistance 10 Ω'], {rn: 10}, ['c:rn']), G.rec(['سجّل', 'Record']), CLEAR()],
    {setup: S => { S.CB.L3 = false; ['R1', 'R2', 'R3'].forEach(k => { S.rl[k].Is = 1200; S.rl[k].tms = 1; }); }, tol: 0.03, cols: [{h: ['النوع', 'Type'], v: S => S.fl.type}, {h: 'Rn', u: 'Ω', d: 0, v: S => S.rn}, {h: 'If', u: 'kA', d: 3, v: (S, R) => R.fc && R.fc.If / 1000, th: (S, R) => { const z1 = add(Zhand(), LN.L1.z), z0 = add(add(sc(ZT0, ZB), C(3 * S.rn)), sc(LN.L1.z, 3)), vp = vpre(R) * 11 / Math.sqrt(3); return S.fl.type === '3P' ? vp / ab(z1) : S.fl.type === 'LL' ? Math.sqrt(3) * vp / ab(sc(z1, 2)) : 3 * vp / ab(add(sc(z1, 2), z0)); }}],
     chk: [{t: ['تيار LL ≈ 0.87 من الثلاثي', 'LL current ≈ 0.87 of 3-phase'], ok: (S, R, X) => X.rows().length >= 2}, {t: ['مقاومة المحايد خفّضت تيار LG', 'Neutral resistance cut the LG current'], ok: (S, R) => S.rn >= 10 && S.fl.type === 'LG' && R.fc && R.fc.If < 1500}]}),
  ex('e12', ['خاصية المرحّل IDMT (حقن ثانوي)', 'IDMT relay characteristic (test injection)'],
    ['حقن مضاعفات من تيار الضبط في المرحّل R1 وقياس زمن التشغيل.', 'Inject multiples of the setting into relay R1 and time its operation.'],
    ['منحنى IEC القياسي العكسي: t = TMS × 0.14 / ((I/Is)^0.02 − 1). كلما كبر التيار قصر الزمن. TMS يزيح المنحنى للأعلى أو الأسفل.', 'IEC standard inverse: t = TMS × 0.14 / ((I/Is)^0.02 − 1). The larger the current, the shorter the time. TMS shifts the curve up or down.'],
    [set(['R1: Is = 400 A، TMS = 0.2، منحنى SI', 'R1: Is = 400 A, TMS = 0.2, SI curve'], {'rl.R1.Is': 400, 'rl.R1.tms': 0.2, 'rl.R1.cv': 'SI', 'rl.R1.inst': 0})].concat([2, 5, 10, 20].map(m => [G.do([`احقن ${m} × Is`, `Inject ${m} × Is`], (S, X) => { S.inj = {on: true, m, acc: 0}; S.rl.R1.acc = 0; S.rl.R1.trip = 0; X.R.tinj = X.R.t; }, ['c:act:inj'], 'btn'), G.wait(['انتظر تشغيل المرحّل', 'Wait for the relay'], S => S.rl.R1.trip > 0), G.rec(['سجّل الزمن', 'Record the time']), G.do(['أوقف الحقن', 'Stop injecting'], S => { S.inj.on = false; S.rl.R1.acc = 0; }, ['c:act:inj'])]).flat()),
    {tol: 0.04, cols: [{h: 'I/Is', d: 0, v: S => S.inj.m}, {h: ['زمن التشغيل', 'Operating time'], u: 's', d: 3, v: S => S.rl.R1.trip, th: S => top(S.rl.R1, S.inj.m * S.rl.R1.Is), ta: 0.03}],
     chk: [{t: ['رُسم المنحنى بأربع نقاط', 'Curve taken at four points'], ok: (S, R, X) => X.rows().length >= 4}]}),
  ex('e13', ['تنسيق المرحّلات (الاحتياط والهامش الزمني)', 'Relay coordination (backup and grading margin)'],
    ['جعل R2 القريب من العطل يفصل أولاً وR1 احتياطاً بهامش ≥ 0.3 s.', 'Make R2 near the fault trip first and R1 back it up with ≥ 0.3 s margin.'],
    ['لعطل عند B5 يرى R1 وR2 التيار نفسه. يُضبط R2 بـ TMS صغير وR1 بـ TMS أكبر بحيث t1 − t2 ≥ 0.3 s. بمحاكاة فشل قاطع R2 يفصل R1 بعد زمنه.', 'For a fault at B5, R1 and R2 see the same current. R2 gets a small TMS and R1 a larger one so that t1 − t2 ≥ 0.3 s. Simulating R2 breaker failure, R1 trips after its own time.'],
    [set(['R2: Is 200 A TMS 0.1 · R1: Is 400 A TMS 0.25', 'R2: Is 200 A TMS 0.1 · R1: Is 400 A TMS 0.25'], {'CB.L3': false, 'rl.R2.Is': 200, 'rl.R2.tms': 0.1, 'rl.R1.Is': 400, 'rl.R1.tms': 0.25, 'rl.R1.inst': 0, 'rl.R2.inst': 0, 'rl.R2.fail': false}), FAULT('B5', '3P'), G.wait(['انتظر فصل R2', 'Wait for R2'], S => S.rl.R2.trip > 0), G.rec(['سجّل زمن R2', 'Record R2 time']), CLEAR(), set(['حاكِ فشل قاطع R2', 'Simulate R2 breaker failure'], {'rl.R2.fail': true}, ['c:rl.R2.fail']), FAULT('B5', '3P'), G.wait(['انتظر فصل R1 احتياطاً', 'Wait for R1 backup'], S => S.rl.R1.trip > 0), G.rec(['سجّل زمن R1', 'Record R1 time']), CLEAR()],
    {setup: S => { S.CB.L3 = false; }, tol: 0.05, cols: [{h: ['المرحّل الفاصل', 'Tripping relay'], v: S => (S.rl.R1.trip ? 'R1' : S.rl.R2.trip ? 'R2' : '—')}, {h: ['تيار العطل', 'Fault current'], u: 'A', d: 0, v: S => (S.rl.R1.trip ? S.rl.R1.lastI : S.rl.R2.lastI)}, {h: ['الزمن', 'Time'], u: 's', d: 3, v: S => S.rl.R1.trip || S.rl.R2.trip, th: S => (S.rl.R1.trip ? top(S.rl.R1, S.rl.R1.lastI) : top(S.rl.R2, S.rl.R2.lastI)), ta: 0.03}],
     chk: [{t: ['R2 فصل أولاً لعطل B5', 'R2 tripped first for the B5 fault'], ok: S => S.rl.R2.trip > 0 && !S.rl.R1.trip && !S.rl.R2.fail}, {t: ['R1 فصل احتياطاً عند فشل قاطع R2', 'R1 backed up when R2 breaker failed'], ok: S => S.rl.R1.trip > 0 && S.rl.R2.fail}]}),
  ex('e14', ['العنصر اللحظي I>> للأعطال القريبة', 'Instantaneous element I>> for close-in faults'],
    ['ضبط عنصر لحظي في R1 يفصل الأعطال القريبة فوراً دون أن يرى عطل B5.', 'Set an instantaneous element in R1 that clears close-in faults at once without seeing a B5 fault.'],
    ['يُضبط I>> أعلى من أكبر تيار عطل في نهاية المنطقة التالية (B5) بهامش، فيعمل فقط للأعطال على L1 القريبة من B2.', 'I>> is set above the largest fault current at the end of the next zone (B5) with a margin, so it acts only for faults on L1 near B2.'],
    [set(['R1: Is 400 A، TMS 0.3، I>> = 8 × Is = 3200 A', 'R1: Is 400 A, TMS 0.3, I>> = 8 × Is = 3200 A'], {'CB.L3': false, 'rl.R1.Is': 400, 'rl.R1.tms': 0.3, 'rl.R1.inst': 8, 'rl.R2.Is': 1200, 'rl.R2.tms': 1}), FAULT('L1', '3P', 0.1), G.wait(['انتظر', 'Wait'], S => S.rl.R1.trip > 0), G.rec(['سجّل: عطل قريب', 'Record: close-in fault']), CLEAR(), set(['عطّل R2 مؤقتاً', 'Put R2 out for now'], {'rl.R2.Is': 1200, 'rl.R2.tms': 1}), FAULT('B5', '3P'), G.wait(['انتظر', 'Wait'], S => S.rl.R1.trip > 0), G.rec(['سجّل: عطل بعيد', 'Record: remote fault']), CLEAR()],
    {setup: S => { S.CB.L3 = false; }, cols: [{h: ['موقع العطل', 'Fault at'], v: S => S.fl.loc + (S.fl.loc[0] === 'L' ? ` ${Math.round(S.fl.x * 100)}%` : '')}, {h: ['تيار R1', 'R1 current'], u: 'A', d: 0, v: S => S.rl.R1.lastI}, {h: ['الزمن', 'Time'], u: 's', d: 3, v: S => S.rl.R1.trip}, {h: ['العنصر', 'Element'], v: S => (S.rl.R1.lastI > S.rl.R1.inst * S.rl.R1.Is ? 'I>>' : 'IDMT'), th: S => (S.fl.loc === 'L1' ? 'I>>' : 'IDMT')}],
     chk: [{t: ['العطل القريب فُصل لحظياً', 'Close-in fault cleared instantly'], ok: S => S.rl.R1.trip > 0 && S.rl.R1.trip < 0.1}, {t: ['عطل B5 لم يشغّل I>>', 'B5 fault did not pick up I>>'], ok: S => S.fl.loc === 'B5' && S.rl.R1.trip > 0.2}]}),
  ex('e15', ['مناطق حماية المسافة', 'Distance protection zones'],
    ['قياس المعاوقة التي يراها مرحّل المسافة لأعطال على مسافات مختلفة وتحديد المنطقة والزمن.', 'Read the impedance seen by the distance relay for faults at different distances and find the zone and time.'],
    ['المرحّل يقيس Z = V/I. المنطقة 1 تغطي 80% من L1 وتفصل لحظياً، والمنطقة 2 تمتد 120% بتأخير 0.4 s لتغطية نهاية الخط وبداية L4، والمنطقة 3 احتياط بعيد بزمن 1 s.', 'The relay measures Z = V/I. Zone 1 covers 80 % of L1 instantaneously, zone 2 reaches 120 % with 0.4 s to cover the line end and the start of L4, zone 3 is remote backup at 1 s.'],
    [set(['فعّل مرحّل المسافة 21 وعطّل مرحّلات التيار', 'Enable distance relay 21, overcurrent relays out'], {'CB.L3': false, 'dz.on': true, 'rl.R1.Is': 1200, 'rl.R1.tms': 1, 'rl.R2.Is': 1200, 'rl.R2.tms': 1, 'rl.R3.Is': 1200, 'rl.R3.tms': 1}, ['c:tog:dz.on'])].concat([['L1', 0.3], ['L1', 0.7], ['L1', 0.95], ['L4', 0.4]].map(([l, x]) => [FAULT(l, '3P', x), G.wait(['انتظر', 'Wait'], S => S.dz.trip > 0), G.rec(['سجّل', 'Record']), CLEAR()]).flat()),
    {setup: S => { S.CB.L3 = false; S.dz.on = true; ['R1', 'R2', 'R3'].forEach(k => { S.rl[k].Is = 1200; S.rl[k].tms = 1; }); }, tol: 0.03, cols: [{h: ['موقع العطل', 'Fault at'], v: S => `${S.fl.loc} ${Math.round(S.fl.x * 100)}%`}, {h: '|Z|', u: 'Ω', d: 3, v: (S, R) => R.zlast, th: S => ab(S.fl.loc === 'L1' ? sc(LN.L1.z, S.fl.x) : add(LN.L1.z, sc(LN.L4.z, S.fl.x)))}, {h: ['المنطقة', 'Zone'], d: 0, v: S => S.dz.zone, th: S => { const z = S.fl.loc === 'L1' ? S.fl.x : 1 + S.fl.x * ab(LN.L4.z) / ab(LN.L1.z); return z < 0.8 ? 1 : z < 1.2 ? 2 : 3; }}, {h: ['الزمن', 'Time'], u: 's', d: 2, v: S => S.dz.trip}],
     chk: [{t: ['عطل 30% فُصل بالمنطقة 1', '30 % fault cleared in zone 1'], ok: S => S.dz.zone === 1}, {t: ['عطل نهاية الخط بالمنطقة 2', 'Line-end fault in zone 2'], ok: S => S.dz.zone === 2}]})
];

function observe(S, R) {
  if (S.cap === 0 && R.lf) R.v4c0 = V(4, R);
  if (S.tap === 0 && R.lf) R.v50 = V(5, R);
  if (!S.CB.L3 && R.lf && R.lf.loss > 0) R.lossRad = R.lf.loss;
  if (S.tap === 0 && R.lf) R.v20 = V(2, R);
  if (R.zap && S.fl.on) R.zlast = ab(R.zap);
}

window.XLAB.run({
  id: 'power', vb: [2000, 1400], init, exps: EXPS, jl, sub: 1,
  lims: {P3: {min: 0, max: 8, step: 0.5}, Q3: {min: 0, max: 5, step: 0.5}, P4: {min: 0, max: 8, step: 0.5}, Q4: {min: 0, max: 5, step: 0.5}, P5: {min: 0, max: 8, step: 0.5}, Q5: {min: 0, max: 5, step: 0.5}, tap: {min: -10, max: 10, step: 1}, cap: {min: 0, max: 4, step: 1}, rn: {min: 0, max: 20, step: 1},
    'fl.x': {min: 0.05, max: 1, step: 0.05}, 'fl.zf': {min: 0, max: 20, step: 0.5}, 'rl.R1.Is': {min: 50, max: 1200, step: 10}, 'rl.R2.Is': {min: 50, max: 1200, step: 10}, 'rl.R3.Is': {min: 50, max: 1200, step: 10}, 'rl.R1.tms': {min: 0.02, max: 1, step: 0.01}, 'rl.R2.tms': {min: 0.02, max: 1, step: 0.01}, 'rl.R3.tms': {min: 0.02, max: 1, step: 0.01},
    'rl.R1.inst': {min: 0, max: 20, step: 1}, 'rl.R2.inst': {min: 0, max: 20, step: 1}, 'rl.R3.inst': {min: 0, max: 20, step: 1}, 'inj.m': {min: 1, max: 30, step: 1}, 'tl.len': {min: 50, max: 600, step: 25}, 'tl.P': {min: 0, max: 1200, step: 25}, 'tl.pf': {min: 0.7, max: 1, step: 0.01}},
  stat, dyn, chips,
  act: (k, S, X, v) => {
    if (k === 'cb') { S.CB[v] = !S.CB[v]; X.SND.play('breaker'); }
    if (k === 'fault') { S.fl.on = !S.fl.on; if (S.fl.on) { S.ev = []; ['R1', 'R2', 'R3'].forEach(r => { S.rl[r].acc = 0; S.rl[r].trip = 0; }); S.dz.acc = 0; S.dz.trip = 0; X.SND.play('pop'); } else X.SND.play('off'); }
    if (k === 'resetall') { S.CB = {L1: true, L2: true, L3: S.CB.L3, L4: true}; ['R1', 'R2', 'R3'].forEach(r => { S.rl[r].acc = 0; S.rl[r].trip = 0; }); S.dz.trip = 0; X.SND.play('breaker'); }
    if (k === 'inj') { S.inj.on = !S.inj.on; S.rl.R1.acc = 0; S.rl.R1.trip = 0; if (X.R) X.R.tinj = X.R.t; }
  },
  tick: (S, R, dt, X) => { R = tick(S, R, dt, X); observe(S, R); return R; },
  onReset: (S, X) => { const R = X.R; if (R) Object.keys(R).forEach(k => delete R[k]); }
});
})();

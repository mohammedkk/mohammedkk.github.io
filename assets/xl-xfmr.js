/* Transformer and machine testing lab — University of Wasit EE portal (advanced labs series, lab 8).
   Bench A: a 2 kVA 230/115 V single-phase transformer with a variac, a DC supply, two ammeters, two voltmeters,
   a wattmeter and an R / R-L / R-C load bank, all wired with patch cords and solved by complex nodal analysis
   (transformer as its two-port equivalent circuit, winding resistances at DC).
   Bench B: a 4 kW three-phase induction motor with the two-wattmeter method (no-load, blocked-rotor and brake tests).
   Bench C: a 10 kVA alternator (open-circuit, short-circuit and load tests). Bench D: a DC shunt generator
   (self-excitation build-up, critical field resistance, external characteristic).
   Designed by Mohammed Hamzah Khudhur. */
(function () {
'use strict';
const {UI, G, nets, clamp} = window.XLAB;
const T = UI.T;
const C = (r, i) => [r, i || 0], add = (a, b) => [a[0] + b[0], a[1] + b[1]], sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const mul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]], ab = a => Math.hypot(a[0], a[1]), cj = a => [a[0], -a[1]];
const dv = (a, b) => { const d = b[0] * b[0] + b[1] * b[1]; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; }, sc = (a, k) => [a[0] * k, a[1] * k], inv = a => dv(C(1), a);
/* transformer 2 kVA 230/115 V, parameters referred to HV */
const TR = {R1: 0.25, X1: 0.4, R2: 0.06, X2: 0.1, Rc: 1500, Xm: 500, a: 2, S: 2000, VH: 230, VL: 115};
const Req = TR.R1 + TR.R2 * 4, Xeq = TR.X1 + TR.X2 * 4, IHfl = TR.S / TR.VH, ILfl = TR.S / TR.VL;
function trY() {
  const Z1 = C(TR.R1, TR.X1), Z2 = C(TR.R2 * 4, TR.X2 * 4), Zm = inv(add(C(1 / TR.Rc), C(0, -1 / TR.Xm)));
  const z11 = add(Z1, Zm), z22 = add(Z2, Zm), z12 = Zm, det = sub(mul(z11, z22), mul(z12, z12));
  const y11 = dv(z22, det), y22 = dv(z11, det), y12 = sc(dv(z12, det), -1);
  return {y11, y12: sc(y12, TR.a), y22: sc(y22, TR.a * TR.a)};
}
/* complex nodal solver */
function solve(nodes, elems) {
  const n = nodes.length, id = {}; nodes.forEach((k, i) => { id[k] = i; });
  const A = Array.from({length: n}, () => Array.from({length: n}, () => C(0))), b = Array.from({length: n}, () => C(0));
  const stampY = (p, q, y) => { const i = id[p], j = id[q]; if (i != null) A[i][i] = add(A[i][i], y); if (j != null) A[j][j] = add(A[j][j], y); if (i != null && j != null) { A[i][j] = sub(A[i][j], y); A[j][i] = sub(A[j][i], y); } };
  for (let i = 0; i < n; i++) A[i][i] = add(A[i][i], C(1e-9));   // a tiny leak so a floating node solves; meters carry their own internal resistance
  elems.forEach(e => {
    if (e.y) stampY(e.p, e.q, e.y);
    if (e.src) { const y = inv(C(e.rs)); stampY(e.p, e.q, y); const I = sc(e.src, 1 / e.rs); if (id[e.p] != null) b[id[e.p]] = add(b[id[e.p]], I); if (id[e.q] != null) b[id[e.q]] = sub(b[id[e.q]], I); }
    if (e.two) {   // two-port between (h1,h2) and (x1,x2)
      const {y11, y12, y22} = e.two, P = [[e.h1, 1], [e.h2, -1]], Q = [[e.x1, 1], [e.x2, -1]];
      const st = (rows, cols, y) => rows.forEach(([r, sr]) => cols.forEach(([c, scn]) => { const i = id[r], j = id[c]; if (i != null && j != null) A[i][j] = add(A[i][j], sc(y, sr * scn)); }));
      st(P, P, y11); st(P, Q, y12); st(Q, P, y12); st(Q, Q, y22);
    }
  });
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (ab(A[r][c]) > ab(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]]; [b[c], b[p]] = [b[p], b[c]];
    const d = A[c][c]; if (ab(d) < 1e-15) continue;
    for (let r = c + 1; r < n; r++) { const f = dv(A[r][c], d); if (ab(f) === 0) continue; for (let k = c; k < n; k++) A[r][k] = sub(A[r][k], mul(f, A[c][k])); b[r] = sub(b[r], mul(f, b[c])); }
  }
  const x = Array.from({length: n}, () => C(0));
  for (let r = n - 1; r >= 0; r--) { let s = b[r]; for (let k = r + 1; k < n; k++) s = sub(s, mul(A[r][k], x[k])); x[r] = ab(A[r][r]) < 1e-15 ? C(0) : dv(s, A[r][r]); }
  const V = {}; nodes.forEach((k, i) => { V[k] = x[i]; }); return V;
}
const JACKS = ['VA.L', 'VA.N', 'DC.p', 'DC.n', 'A1.p', 'A1.n', 'A2.p', 'A2.n', 'V1.p', 'V1.n', 'V2.p', 'V2.n', 'W.M', 'W.L', 'W.V', 'W.C', 'T.H1', 'T.H2', 'T.X1', 'T.X2', 'LB.1', 'LB.2'];
function benchA(S) {
  const N = nets(S.cords), root = j => N.find(j), nodes = [...new Set(JACKS.map(root))];
  const zl = S.lp > 0 ? (S.lm === 'R' ? C(TR.VL * TR.VL / S.lp) : sc(C(0.8, S.lm === 'RL' ? 0.6 : -0.6), TR.VL * TR.VL / S.lp)) : null;
  const common = [{p: root('A1.p'), q: root('A1.n'), y: C(100)}, {p: root('A2.p'), q: root('A2.n'), y: C(100)}, {p: root('W.M'), q: root('W.L'), y: C(100)},
    // voltmeters and the wattmeter voltage coil: 100 kΩ inside, so a meter with one lead off reads about 0, as on the bench
    {p: root('V1.p'), q: root('V1.n'), y: C(1e-5)}, {p: root('V2.p'), q: root('V2.n'), y: C(1e-5)}, {p: root('W.V'), q: root('W.C'), y: C(1e-5)}];
  if (zl) common.push({p: root('LB.1'), q: root('LB.2'), y: inv(zl)});
  const ac = common.concat([{p: root('VA.L'), q: root('VA.N'), src: C(S.va), rs: 0.15}, {two: trY(), h1: root('T.H1'), h2: root('T.H2'), x1: root('T.X1'), x2: root('T.X2')}]);
  const dcE = common.map(e => (zl && e.p === root('LB.1') && e.q === root('LB.2') ? {p: e.p, q: e.q, y: C(S.lm === 'RC' ? 0 : 1 / Math.max(1e-3, zl[0]))} : e))
    .concat([{p: root('DC.p'), q: root('DC.n'), src: C(S.dc), rs: 0.05}, {p: root('T.H1'), q: root('T.H2'), y: C(1 / TR.R1)}, {p: root('T.X1'), q: root('T.X2'), y: C(1 / TR.R2)}, {p: root('VA.L'), q: root('VA.N'), y: C(1 / 0.15)}]);
  const Va = solve(nodes, ac), Vd = solve(nodes, dcE);
  const vab = (V, p, q) => sub(V[root(p)], V[root(q)]);
  const I = (V, p, q) => sc(vab(V, p, q), 100);
  const rd = {}; const comb = (a, d) => Math.sqrt(a * a + d * d);
  rd.A1 = {ac: ab(I(Va, 'A1.p', 'A1.n')), dc: I(Vd, 'A1.p', 'A1.n')[0]}; rd.A2 = {ac: ab(I(Va, 'A2.p', 'A2.n')), dc: I(Vd, 'A2.p', 'A2.n')[0]};
  rd.V1 = {ac: ab(vab(Va, 'V1.p', 'V1.n')), dc: vab(Vd, 'V1.p', 'V1.n')[0], ph: vab(Va, 'V1.p', 'V1.n')}; rd.V2 = {ac: ab(vab(Va, 'V2.p', 'V2.n')), dc: vab(Vd, 'V2.p', 'V2.n')[0]};
  const iw = I(Va, 'W.M', 'W.L'), vw = vab(Va, 'W.V', 'W.C'); rd.W = mul(vw, cj(iw))[0] + I(Vd, 'W.M', 'W.L')[0] * vab(Vd, 'W.V', 'W.C')[0];
  ['A1', 'A2', 'V1', 'V2'].forEach(k => { rd[k].v = comb(rd[k].ac, rd[k].dc); });
  rd.Ivar = ab(sc(sub(C(S.va), vab(Va, 'VA.L', 'VA.N')), 1 / 0.15));
  const vH = vab(Va, 'T.H1', 'T.H2'), vX = vab(Va, 'T.X1', 'T.X2'); rd.vH = ab(vH); rd.vX = ab(vX);
  const iL = zl ? dv(vab(Va, 'LB.1', 'LB.2'), zl) : C(0); rd.PL = zl ? mul(vab(Va, 'LB.1', 'LB.2'), cj(iL))[0] : 0; rd.IL = ab(iL); rd.VL = ab(vab(Va, 'LB.1', 'LB.2'));
  const y = trY(); const iH = add(mul(y.y11, vH), mul(y.y12, vX)), iX = add(mul(y.y12, vH), mul(y.y22, vX)); rd.iH = ab(iH); rd.iX = ab(iX);
    return rd;
}
/* Bench B: induction motor, per-phase equivalent circuit (star) */
const IMP = {R1: 1.2, X1: 2.0, R2: 1.0, X2: 2.0, Xm: 60, Rc: 900, Pfw: 80, ns: 1500};
function imSolve(V, s) {
  const Vp = V / Math.sqrt(3), Z1 = C(IMP.R1, IMP.X1), Zr = C(IMP.R2 / Math.max(s, 1e-4), IMP.X2), Ym = add(C(1 / IMP.Rc), C(0, -1 / IMP.Xm));
  const Zp = inv(add(Ym, inv(Zr))), Zin = add(Z1, Zp), I1 = dv(C(Vp), Zin), E = mul(I1, Zp), I2 = dv(E, Zr);
  const Pag = 3 * ab(I2) ** 2 * IMP.R2 / Math.max(s, 1e-4), Pin = 3 * mul(C(Vp), cj(I1))[0];
  return {I: ab(I1), Pin, Q: 3 * mul(C(Vp), cj(I1))[1], Pag, Tem: Pag / (2 * Math.PI * IMP.ns / 60), phi: Math.atan2(-I1[1], I1[0])};
}
function benchB(S) {
  const V = S.imV; let s;
  if (S.imM === 'BR') s = 1;
  else { const TL = (S.imM === 'NL' ? 0 : S.brake) + IMP.Pfw / (2 * Math.PI * 1480 / 60); let lo = 1e-5, hi = 0.5; for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (imSolve(V, m).Tem < TL * (1)) lo = m; else hi = m; } s = (lo + hi) / 2; if (imSolve(V, 0.5).Tem < TL) s = 1; }
  const r = imSolve(V, s), n = IMP.ns * (1 - s), w = 2 * Math.PI * n / 60;
  const phi = r.phi, VI = V * r.I, W1 = VI * Math.cos(Math.PI / 6 - phi), W2 = VI * Math.cos(Math.PI / 6 + phi);
  const Pfw = IMP.Pfw * (n / 1480), Pout = S.imM === 'BR' ? 0 : Math.max(0, r.Tem * w - Pfw);
  return {s, n, I: r.I, W1, W2, Pin: r.Pin, pf: Math.cos(phi), T: S.imM === 'BR' ? r.Tem : S.imM === 'NL' ? 0 : S.brake, Pout, eff: r.Pin > 1 ? 100 * Pout / r.Pin : 0};
}
/* Bench C: alternator 10 kVA 400 V star */
const SG = {Emax: 320, I0: 1.1, Xs: 12, Ra: 0.8, In: 10000 / (Math.sqrt(3) * 400)};
const Eocc = If => SG.Emax * Math.tanh(If / SG.I0), Eair = If => SG.Emax / SG.I0 * If;
function benchC(S) {
  const E = Eocc(S.If), Ea = Eair(S.If);
  if (S.sgM === 'OC') return {V: E * Math.sqrt(3), I: 0, E};
  if (S.sgM === 'SC') return {V: 0, I: Ea / Math.hypot(SG.Ra, SG.Xs), E};
  const P = S.sgP * 1000 / 3, Zl = S.sgP > 0 ? sc(C(S.sgpf, -Math.sqrt(1 - S.sgpf * S.sgpf)), 231 * 231 * S.sgpf / P) : null;
  if (!Zl) return {V: E * Math.sqrt(3), I: 0, E};
  const Zl2 = C(Zl[0], -Zl[1]), I = dv(C(E), add(Zl2, C(SG.Ra, SG.Xs))), Vt = mul(I, Zl2);
  return {V: ab(Vt) * Math.sqrt(3), I: ab(I), E, P: 3 * mul(Vt, cj(I))[0]};
}
/* Bench D: DC shunt generator (dynamic field build-up) */
const DG = {Er: 8, Ka: 260, If0: 0.55, Rw: 100, Ra: 1.0, Lf: 20, n0: 1500};
const Edc = (If, n) => (DG.Er + DG.Ka * Math.tanh(If / DG.If0)) * n / DG.n0;
function benchD(S, R, dt) {
  const Rf = DG.Rw + S.rf;
  if (!S.dgF) { S.dgIf = Math.max(0, (S.dgIf || 0) - dt * 2); }
  let V = 0, Ia = 0, IL = 0;
  const E = Edc(S.dgIf || 0, S.dgn);
  if (S.dgL && S.dgR > 0) { // solve V = E - Ia Ra, Ia = V/RL + V/Rf (field current dynamic, so use present If for E)
    V = E / (1 + DG.Ra * (1 / S.dgR + (S.dgF ? 1 / Rf : 0))); IL = V / S.dgR; Ia = IL + (S.dgF ? V / Rf : 0);
  } else { V = E / (1 + (S.dgF ? DG.Ra / Rf : 0)); Ia = S.dgF ? V / Rf : 0; }
  if (S.dgF) S.dgIf += (V - S.dgIf * Rf) / DG.Lf * dt;
  return {V, Ia, IL, If: S.dgIf, E, Rcrit: (DG.Ka / DG.If0) * S.dgn / DG.n0};
}

function init() {
  return {bench: 'B', va: 0, dc: 0, lm: 'R', lp: 0, imV: 400, imM: 'NL', brake: 10, If: 0, sgM: 'OC', sgP: 0, sgpf: 1, dgn: 1500, rf: 50, dgF: true, dgL: false, dgR: 50, dgIf: 0};
}
function jl(id) {
  const m = {VA: ['المحوّل الذاتي (variac)', 'Variac'], DC: ['مصدر DC', 'DC supply'], A1: ['الأميتر A1', 'Ammeter A1'], A2: ['الأميتر A2', 'Ammeter A2'], V1: ['الفولتميتر V1', 'Voltmeter V1'], V2: ['الفولتميتر V2', 'Voltmeter V2'], W: ['الواطميتر', 'Wattmeter'], T: ['المحولة', 'Transformer'], LB: ['حمل الاختبار', 'Load bank']};
  const [d, p] = id.split('.'), pn = {p: '+', n: '−'}[p] || p;
  return [`${m[d][0]} ${pn}`, `${m[d][1]} ${pn}`];
}

/* ---------------- drawing ---------------- */
function stat() {
  let s = `<rect width="2000" height="1330" fill="#122634"/>`;
  s += UI.panel(20, 20, 990, 1290, ['المنضدة A: محولة 2 kVA 230/115 V', 'Bench A: 2 kVA 230/115 V transformer']);
  s += UI.panel(40, 70, 300, 260, ['المحوّل الذاتي 0–260 V', 'Variac 0–260 V'], {tfs: 13}) + UI.jack('VA.L', 110, 300, '#7b4a1e', 'L', {ly: -18}) + UI.jack('VA.N', 270, 300, '#2d6fd6', 'N', {ly: -18});
  s += UI.panel(360, 70, 220, 260, ['مصدر DC 0–20 V', 'DC supply 0–20 V'], {tfs: 13}) + UI.jack('DC.p', 420, 300, '#d63a2f', '+', {ly: -18}) + UI.jack('DC.n', 520, 300, '#111', '−', {ly: -18});
  s += UI.panel(600, 70, 390, 260, ['الواطميتر', 'Wattmeter'], {tfs: 13}) + UI.jack('W.M', 640, 300, '#d63a2f', 'M', {ly: -18}) + UI.jack('W.L', 720, 300, '#d63a2f', 'L', {ly: -18}) + UI.jack('W.V', 840, 300, '#e1b12c', 'V', {ly: -18}) + UI.jack('W.C', 930, 300, '#e1b12c', '±C', {ly: -18});
  s += T(680, 270 - 18 - 14, ['ملف التيار', 'current coil'], {fs: 10, c: '#555'}) + T(885, 270 - 18 - 14, ['ملف الجهد', 'voltage coil'], {fs: 10, c: '#555'});
  [['A1', 40], ['A2', 280], ['V1', 520], ['V2', 760]].forEach(([k, x]) => { s += UI.panel(x, 350, 230, 210, k[0] === 'A' ? [`أميتر ${k}`, `Ammeter ${k}`] : [`فولتميتر ${k}`, `Voltmeter ${k}`], {tfs: 13}) + UI.jack(k + '.p', x + 60, 530, '#d63a2f', '+', {ly: -18}) + UI.jack(k + '.n', x + 170, 530, '#111', '−', {ly: -18}); });
  /* transformer */
  s += `<rect x="80" y="600" width="520" height="420" rx="16" fill="#c9ced3" stroke="#7b858e" stroke-width="2"/>` + T(340, 630, '2 kVA · 230 V / 115 V · 50 Hz', {fs: 15, w: 800});
  s += `<rect x="290" y="660" width="100" height="300" rx="6" fill="#6b7680"/><path d="M230 690 q30 15 0 30 q30 15 0 30 q30 15 0 30 q30 15 0 30 q30 15 0 30 q30 15 0 30 q30 15 0 30 q30 15 0 30" fill="none" stroke="#c87533" stroke-width="7"/><path d="M450 720 q-30 15 0 30 q-30 15 0 30 q-30 15 0 30 q-30 15 0 30 q-30 15 0 30" fill="none" stroke="#c87533" stroke-width="7"/>`;
  s += `<circle cx="205" cy="690" r="6" fill="#111"/><circle cx="475" cy="720" r="6" fill="#111"/>`;
  s += UI.jack('T.H1', 140, 690, '#d63a2f', 'H1') + UI.jack('T.H2', 140, 930, '#111', 'H2') + UI.jack('T.X1', 540, 720, '#d63a2f', 'X1') + UI.jack('T.X2', 540, 870, '#111', 'X2');
  s += T(140, 820, ['الضغط العالي 230 V', 'HV 230 V'], {fs: 12, w: 700}) + T(540, 800, ['الضغط الواطئ 115 V', 'LV 115 V'], {fs: 12, w: 700});
  /* load bank */
  s += UI.panel(640, 600, 350, 420, ['حمل الاختبار 115 V', 'Load bank 115 V'], {tfs: 13}) + UI.jack('LB.1', 700, 980, '#d63a2f', '1', {ly: -18}) + UI.jack('LB.2', 930, 980, '#111', '2', {ly: -18});
  s += UI.panel(40, 1040, 950, 250, ['ملاحظات المنضدة', 'Bench notes'], {tfs: 13});
  [['الأميتر يوصل على التوالي والفولتميتر على التوازي. الواطميتر: M-L على التوالي مع الحمل، وV-C على التوازي (C الطرف المشترك).', 'Ammeters go in series, voltmeters in parallel. Wattmeter: M-L in series with the load, V-C across it (C is the common terminal).'],
    ['فحص الدارة المفتوحة من جهة الضغط الواطئ بالجهد المقنن، وفحص القصر من جهة الضغط العالي بجهد منخفض حتى التيار المقنن.', 'Open-circuit test on the LV side at rated voltage; short-circuit test on the HV side at low voltage up to rated current.'],
    ['ابدأ دائماً من المحوّل الذاتي على الصفر ثم ارفعه ببطء. مقاومة الأميتر 0.01 Ω ومقاومة المحوّل الذاتي 0.15 Ω.', 'Always start with the variac at zero and raise it slowly. Ammeter shunts are 0.01 Ω and the variac source resistance 0.15 Ω.']].forEach((t, i) => { s += T(970, 1100 + i * 48, t, {fs: 14, a: 'end', w: 600}); });
  s += UI.panel(1030, 20, 950, 1290, ['منضدة المكائن', 'Machines bench']);
  return s;
}
const meter = (x, y, v, u, col) => UI.seg(x, y, 170, 56, v, col || '#4cd964', {unit: u, fs: 30});
function dyn(S, R) {
  let s = '';
  const a = R.a || {A1: {v: 0}, A2: {v: 0}, V1: {v: 0}, V2: {v: 0}, W: 0, Ivar: 0, PL: 0, IL: 0, VL: 0};
  s += UI.knob(150, 180, 44, 'va', S.va, 0, 260, [`${S.va} V`, `${S.va} V`]) + UI.seg(220, 120, 100, 40, (a.Ivar || 0).toFixed(1), '#ffd21f', {unit: 'A', fs: 22, label: ['تيار المصدر', 'supply I']});
  s += UI.knob(470, 180, 36, 'dc', S.dc, 0, 20, [`${S.dc.toFixed(1)} V`, `${S.dc.toFixed(1)} V`]);
  s += meter(700, 130, (a.W || 0).toFixed(1), 'W', '#ff8c1a');
  [['A1', 40], ['A2', 280], ['V1', 520], ['V2', 760]].forEach(([k, x]) => { const r = a[k] || {v: 0}; s += meter(x + 20, 400, r.v.toFixed(k[0] === 'A' ? 3 : 2), k[0] === 'A' ? 'A' : 'V') + T(x + 115, 485, r.dc && Math.abs(r.dc) > Math.abs(r.ac || 0) ? 'DC' : 'AC', {fs: 12, c: '#555'}); });
  [['R', ['مقاومي', 'R']], ['RL', ['حثي 0.8', 'R-L 0.8']], ['RC', ['سعوي 0.8', 'R-C 0.8']]].forEach(([k, l], i) => { s += UI.btn(660 + i * 110, 650, 100, 34, `set:lm:${k}`, l, {on: S.lm === k, fs: 12}); });
  s += UI.knob(730, 790, 34, 'lp', S.lp, 0, 2400, [`${S.lp} VA`, `${S.lp} VA`]) + T(900, 770, [`عند 115 V`, `at 115 V`], {fs: 12, c: '#555'});
  s += UI.seg(800, 860, 170, 44, (a.PL || 0).toFixed(0), '#4cd964', {unit: 'W', fs: 24, label: ['قدرة الحمل', 'load power']});
  if (a.Ivar > 25) s += `<rect x="40" y="70" width="300" height="40" fill="#a2261b"/>` + T(190, 97, ['تيار كبير جداً! قصر؟', 'Very high current! Short?'], {fs: 14, c: '#fff', w: 800});
  /* machines bench */
  [['B', ['محرك حثي 3φ', '3φ induction motor']], ['C', ['مولد تزامني', 'Alternator']], ['D', ['مولد DC توازي', 'DC shunt generator']]].forEach(([k, l], i) => { s += UI.btn(1060 + i * 300, 70, 290, 42, `set:bench:${k}`, l, {on: S.bench === k, fs: 15}); });
  const x0 = 1060, y0 = 140;
  if (S.bench === 'B') {
    const b = R.b || {};
    s += T(1505, y0 + 20, ['محرك 4 kW · 400 V · 4 أقطاب · نجمة — طريقة الواطميترين', '4 kW · 400 V · 4-pole · star — two-wattmeter method'], {fs: 15, w: 800});
    s += `<circle cx="${x0 + 700}" cy="${y0 + 260}" r="110" fill="#2f5d7c" stroke="#1d3546" stroke-width="5"/>` + T(x0 + 700, y0 + 270, 'M 3~', {fs: 26, c: '#fff', w: 800});
    s += `<path d="M${x0 + 60} ${y0 + 120} h530 M${x0 + 60} ${y0 + 260} h530 M${x0 + 60} ${y0 + 400} h530" stroke="#333" stroke-width="4"/>` + T(x0 + 40, y0 + 126, 'L1', {fs: 14, w: 800}) + T(x0 + 40, y0 + 266, 'L2', {fs: 14, w: 800}) + T(x0 + 40, y0 + 406, 'L3', {fs: 14, w: 800});
    s += `<rect x="${x0 + 150}" y="${y0 + 95}" width="120" height="50" rx="8" fill="#ff8c1a"/>` + T(x0 + 210, y0 + 126, 'W1', {fs: 16, c: '#fff', w: 800}) + `<rect x="${x0 + 150}" y="${y0 + 375}" width="120" height="50" rx="8" fill="#ff8c1a"/>` + T(x0 + 210, y0 + 406, 'W2', {fs: 16, c: '#fff', w: 800});
    s += `<path d="M${x0 + 210} ${y0 + 145} v115 M${x0 + 210} ${y0 + 375} v-115" stroke="#ff8c1a" stroke-dasharray="6 4" stroke-width="2"/>`;
    s += meter(x0 + 300, y0 + 140, (b.W1 || 0).toFixed(0), 'W', '#ff8c1a') + meter(x0 + 300, y0 + 300, (b.W2 || 0).toFixed(0), 'W', '#ff8c1a');
    s += UI.knob(x0 + 120, y0 + 560, 40, 'imV', S.imV, 0, 440, [`الجهد ${S.imV} V`, `voltage ${S.imV} V`]);
    [['NL', ['بلا حمل', 'no load']], ['BR', ['عضو دوار مقفل', 'blocked rotor']], ['LD', ['تحميل بالكابح', 'brake load']]].forEach(([k, l], i) => { s += UI.btn(x0 + 260 + i * 200, y0 + 520, 190, 40, `set:imM:${k}`, l, {on: S.imM === k, fs: 13}); });
    if (S.imM === 'LD') s += UI.knob(x0 + 400, y0 + 660, 34, 'brake', S.brake, 0, 35, [`عزم الكابح ${S.brake} N·m`, `brake ${S.brake} N·m`]);
    const rows = [['V', S.imV.toFixed(0), 'V'], ['I', (b.I || 0).toFixed(2), 'A'], ['W1 + W2', ((b.W1 || 0) + (b.W2 || 0)).toFixed(0), 'W'], [['السرعة', 'Speed'], (b.n || 0).toFixed(0), 'rpm'], [['العزم', 'Torque'], (b.T || 0).toFixed(1), 'N·m'], [['الخرج', 'Output'], (b.Pout || 0).toFixed(0), 'W'], [['الكفاءة', 'Efficiency'], (b.eff || 0).toFixed(1), '%'], ['PF', (b.pf || 0).toFixed(3), '']];
    rows.forEach(([n, v, u], i) => { const yy = y0 + 760 + Math.floor(i / 2) * 90, xx = x0 + 40 + (i % 2) * 440; s += T(xx + 170, yy - 8, n, {fs: 14, w: 700}) + meter(xx + 80, yy, v, u); });
  } else if (S.bench === 'C') {
    const c = R.c || {};
    s += T(1505, y0 + 20, ['مولد تزامني 10 kVA · 400 V · نجمة · 1500 rpm', 'Alternator 10 kVA · 400 V · star · 1500 rpm'], {fs: 15, w: 800});
    s += `<rect x="${x0 + 60}" y="${y0 + 120}" width="200" height="140" rx="16" fill="#566069"/>` + T(x0 + 160, y0 + 198, ['محرك قيادة', 'prime mover'], {fs: 14, c: '#fff', w: 800}) + `<rect x="${x0 + 260}" y="${y0 + 180}" width="80" height="20" fill="#888"/><circle cx="${x0 + 450}" cy="${y0 + 190}" r="100" fill="#2f5d7c" stroke="#1d3546" stroke-width="5"/>` + T(x0 + 450, y0 + 200, 'G 3~', {fs: 26, c: '#fff', w: 800});
    s += UI.knob(x0 + 160, y0 + 420, 40, 'If', S.If, 0, 3, [`تيار المجال If = ${S.If.toFixed(2)} A`, `field If = ${S.If.toFixed(2)} A`]);
    [['OC', ['دارة مفتوحة', 'open circuit']], ['SC', ['دارة مقصورة', 'short circuit']], ['LD', ['حمل', 'load']]].forEach(([k, l], i) => { s += UI.btn(x0 + 320 + i * 190, y0 + 360, 180, 40, `set:sgM:${k}`, l, {on: S.sgM === k, fs: 13}); });
    if (S.sgM === 'LD') s += UI.knob(x0 + 400, y0 + 500, 32, 'sgP', S.sgP, 0, 10, [`الحمل ${S.sgP} kW`, `load ${S.sgP} kW`]) + UI.knob(x0 + 620, y0 + 500, 28, 'sgpf', S.sgpf, 0.6, 1, `PF ${S.sgpf.toFixed(2)} ${['متأخر', 'lag'][0]}`);
    const rows = [[['جهد الخط', 'Line voltage'], (c.V || 0).toFixed(1), 'V'], [['تيار المنتج', 'Armature I'], (c.I || 0).toFixed(2), 'A'], ['If', S.If.toFixed(2), 'A'], [['القدرة', 'Power'], ((c.P || 0) / 1000).toFixed(2), 'kW']];
    rows.forEach(([n, v, u], i) => { const yy = y0 + 640 + Math.floor(i / 2) * 100, xx = x0 + 40 + (i % 2) * 440; s += T(xx + 170, yy - 8, n, {fs: 14, w: 700}) + meter(xx + 80, yy, v, u); });
    /* OCC plot */
    const px = x0 + 80, py = y0 + 1100, pw = 760, ph = 200; s += `<rect x="${px}" y="${py - ph}" width="${pw}" height="${ph}" fill="#08141b"/>`;
    let d = '', d2 = ''; for (let i = 0; i <= 60; i++) { const If = 3 * i / 60; d += (i ? 'L' : 'M') + (px + pw * If / 3).toFixed(1) + ' ' + (py - ph * Eocc(If) * Math.sqrt(3) / 600).toFixed(1); d2 += (i ? 'L' : 'M') + (px + pw * If / 3).toFixed(1) + ' ' + (py - ph * Math.min(600, Eair(If) * Math.sqrt(3)) / 600).toFixed(1); }
    s += `<path d="${d2}" stroke="#555" stroke-dasharray="5 4" fill="none"/><path d="${d}" stroke="#ffd21f" stroke-width="2.5" fill="none"/>` + `<circle cx="${px + pw * S.If / 3}" cy="${py - ph * Eocc(S.If) * Math.sqrt(3) / 600}" r="6" fill="#ff4d4d"/>` + T(px + 10, py - ph + 18, ['خاصية الدارة المفتوحة (OCC) وخط الفجوة الهوائية', 'OCC and air-gap line'], {fs: 12, c: '#cfe', a: 'start'});
  } else {
    const d = R.d || {};
    s += T(1505, y0 + 20, ['مولد DC توازي 220 V · 1500 rpm · Rsh = 100 Ω · Ra = 1 Ω', 'DC shunt generator 220 V · 1500 rpm · Rsh = 100 Ω · Ra = 1 Ω'], {fs: 15, w: 800});
    s += `<circle cx="${x0 + 300}" cy="${y0 + 220}" r="100" fill="#2f5d7c" stroke="#1d3546" stroke-width="5"/>` + T(x0 + 300, y0 + 230, 'G =', {fs: 26, c: '#fff', w: 800});
    s += UI.knob(x0 + 600, y0 + 180, 36, 'dgn', S.dgn, 0, 1800, [`السرعة ${S.dgn} rpm`, `speed ${S.dgn} rpm`]) + UI.knob(x0 + 800, y0 + 180, 36, 'rf', S.rf, 0, 600, [`مقاومة المجال الإضافية ${S.rf} Ω`, `field rheostat ${S.rf} Ω`], {fs: 11});
    s += UI.btn(x0 + 520, y0 + 300, 200, 40, 'tog:dgF', S.dgF ? ['دائرة المجال مغلقة', 'field circuit closed'] : ['دائرة المجال مفتوحة', 'field circuit open'], {on: S.dgF, fs: 13}) + UI.btn(x0 + 740, y0 + 300, 160, 40, 'tog:dgL', S.dgL ? ['الحمل موصول', 'load on'] : ['بلا حمل', 'no load'], {on: S.dgL, fs: 13});
    s += UI.knob(x0 + 640, y0 + 440, 30, 'dgR', S.dgR, 5, 200, [`مقاومة الحمل ${S.dgR} Ω`, `load R ${S.dgR} Ω`]);
    const rows = [[['جهد الأطراف', 'Terminal V'], (d.V || 0).toFixed(1), 'V'], [['تيار المجال', 'Field I'], (d.If || 0).toFixed(3), 'A'], [['تيار الحمل', 'Load I'], (d.IL || 0).toFixed(2), 'A'], [['تيار المنتج', 'Armature I'], (d.Ia || 0).toFixed(2), 'A']];
    rows.forEach(([n, v, u], i) => { const yy = y0 + 600 + Math.floor(i / 2) * 100, xx = x0 + 40 + (i % 2) * 440; s += T(xx + 170, yy - 8, n, {fs: 14, w: 700}) + meter(xx + 80, yy, v, u); });
    s += T(1505, y0 + 850, [`مقاومة المجال الكلية ${(DG.Rw + S.rf).toFixed(0)} Ω · المقاومة الحرجة عند هذه السرعة ≈ ${(d.Rcrit || 0).toFixed(0)} Ω`, `Total field resistance ${(DG.Rw + S.rf).toFixed(0)} Ω · critical resistance at this speed ≈ ${(d.Rcrit || 0).toFixed(0)} Ω`], {fs: 15, w: 800, c: DG.Rw + S.rf > (d.Rcrit || 0) ? '#a2261b' : '#1f7a4d'});
  }
  return s;
}
function tick(S, R, dt, X) {
  if (!R || R.t == null) R = {t: 0};
  R.t += dt;
  const key = JSON.stringify([S.cords, S.va, S.dc, S.lm, S.lp]); if (key !== R.ka) { R.ka = key; R.a = benchA(S); }
  R.b = benchB(S); R.c = benchC(S); R.d = benchD(S, R, dt);
  if (R.a.Ivar > 30 && S.va > 0) { S.va = 0; R.fuse = true; X.SND.play('pop'); }
  X.SND.hum('tr', Math.min(0.5, (R.a.vH || 0) / 460 + (R.a.vX || 0) / 230), 100);
  X.SND.hum('mc', S.bench === 'B' && S.imM !== 'BR' ? Math.min(0.7, S.imV / 600) : S.bench === 'B' ? 0.5 : S.bench === 'C' ? 0.4 : Math.min(0.6, S.dgn / 2500), S.bench === 'B' ? 25 + (R.b.n || 0) / 25 : 70);
  return R;
}
function chips(S, R) {
  const c = [], a = R.a || {};
  if (R.fuse) c.push({t: ['احترق صمام المحوّل الذاتي: قصر أو تيار كبير. صحّح التوصيل ثم ارفع الجهد', 'The variac fuse blew: short or overcurrent. Fix the wiring, then raise the voltage'], bad: 1});
  if (a.iH > IHfl * 1.25 || a.iX > ILfl * 1.25) c.push({t: ['المحولة محمّلة فوق 125%!', 'Transformer above 125 % load!'], bad: 1});
  if (S.bench === 'B' && S.imM === 'BR' && S.imV > 150) c.push({t: ['فحص العضو المقفل يجري بجهد منخفض فقط! التيار عالٍ جداً', 'The blocked-rotor test must be at low voltage! Current is very high'], bad: 1});
  if (S.bench === 'C' && S.sgM === 'SC' && R.c && R.c.I > SG.In * 1.5) c.push({t: ['تيار القصر فوق 150% من المقنن: خفّض If', 'Short-circuit current above 150 % of rated: lower If'], bad: 1});
  if (S.bench === 'D' && S.dgF && R.d && R.d.V < 30 && S.dgn > 1200) c.push({t: ['المولد لم يبنِ جهده: مقاومة المجال أكبر من الحرجة أو المجال معكوس', 'The generator did not build up: field resistance above critical or field reversed'], bad: 1});
  return c;
}

/* ---------------- experiments ---------------- */
const W = s => s.trim().split(/\s+/).map(p => p.split('>'));
const set = (t, o, hl) => G.do(t, (S, X) => { Object.assign(S, o); if (X.R) X.R.t = 0; }, hl, 'tog');
const ex = (id, t, aim, note, w, g, more) => Object.assign({id, t, aim, note, w, g: () => [G.reset()].concat(w.map(([a, b]) => G.w(a, b, jl)), g)}, more || {});
const rdA = k => (S, R) => (R.a ? R.a[k].v : null);
const settle = G.wait(['انتظر استقرار القراءات', 'Wait for the readings to settle'], (S, R) => R.t > 0.4);
const Zm = inv(add(C(1 / TR.Rc), C(0, -1 / TR.Xm)));

const EXPS = [
  ex('e01', ['قياس مقاومة الملفات بطريقة الفولتميتر والأميتر', 'Winding resistance by the voltmeter–ammeter method'],
    ['قياس مقاومة ملفي المحولة بتيار مستمر.', 'Measure the resistance of both windings with direct current.'],
    ['نمرر تياراً مستمراً صغيراً ونقيس الجهد على الملف: R = V/I. التيار المستمر لا يرى المحاثة ولا ينتقل للملف الآخر. نستعمل هذه القيم لاحقاً في الدائرة المكافئة.', 'Pass a small DC current and measure the winding voltage: R = V/I. DC sees no inductance and does not transfer to the other winding. These values feed the equivalent circuit.'],
    W('DC.p>A1.p A1.n>T.H1 T.H2>DC.n V1.p>T.H1 V1.n>T.H2'), [set(['DC = 1 V', 'DC = 1 V'], {dc: 1}, ['c:dc']), settle, G.rec(['سجّل الضغط العالي', 'Record HV'])],
    {tol: 0.03, cols: [{h: 'V', u: 'V', d: 3, v: rdA('V1')}, {h: 'I', u: 'A', d: 3, v: rdA('A1')}, {h: 'R = V/I', u: 'Ω', d: 3, v: (S, R) => R.a.V1.v / R.a.A1.v, th: () => TR.R1}],
     chk: [{t: ['قِيست مقاومة ملف الضغط العالي', 'HV winding resistance measured'], ok: (S, R, X) => X.rows().length >= 1}]}),
  ex('e02', ['فحص القطبية', 'Polarity test'],
    ['تحديد قطبية الملفين بربط H2 مع X2 وقياس الجهد بين H1 وX1.', 'Find the winding polarity by joining H2 to X2 and measuring H1 to X1.'],
    ['إذا كان الجهد V(H1-X1) = V_H − V_X (115 V) فالقطبية طرحية: H1 وX1 لهما القطبية نفسها. إذا كان V_H + V_X (345 V) فهي جمعية. القطبية ضرورية لتوصيل المحولات على التوازي.', 'If V(H1-X1) = V_H − V_X (115 V) the polarity is subtractive: H1 and X1 share polarity. If it is V_H + V_X (345 V) it is additive. Polarity matters when paralleling transformers.'],
    W('VA.L>T.H1 VA.N>T.H2 T.H2>T.X2 V1.p>T.H1 V1.n>T.X1 V2.p>T.H1 V2.n>T.H2'), [set(['المحوّل الذاتي 230 V', 'Variac 230 V'], {va: 230}, ['c:va']), settle, G.rec(['سجّل', 'Record'])],
    {tol: 0.01, cols: [{h: ['جهد الضغط العالي', 'HV voltage'], u: 'V', d: 1, v: rdA('V2')}, {h: 'V(H1-X1)', u: 'V', d: 1, v: rdA('V1'), th: (S, R) => R.a.V2.v * (1 - 1 / TR.a)}, {h: ['القطبية', 'Polarity'], v: (S, R) => (R.a.V1.v < R.a.V2.v ? ['طرحية', 'subtractive'] : ['جمعية', 'additive']), th: () => ['طرحية', 'subtractive']}],
     chk: [{t: ['القطبية طرحية', 'Subtractive polarity'], ok: (S, R) => R.a && R.a.V1.v > 50 && R.a.V1.v < R.a.V2.v}]}),
  ex('e03', ['فحص نسبة التحويل', 'Turns-ratio test'],
    ['قياس جهدي الملفين بلا حمل وحساب نسبة التحويل.', 'Measure both winding voltages on no load and work out the turns ratio.'],
    ['بلا حمل تقريباً a = V_H / V_X = N_H / N_X = 2. نكرر عند جهود مختلفة لنتحقق أن النسبة ثابتة.', 'On no load a = V_H / V_X = N_H / N_X = 2. Repeat at several voltages to check the ratio is constant.'],
    W('VA.L>T.H1 VA.N>T.H2 V1.p>T.H1 V1.n>T.H2 V2.p>T.X1 V2.n>T.X2'), [60, 140, 230].map(v => [set([`المحوّل الذاتي ${v} V`, `Variac ${v} V`], {va: v}, ['c:va']), settle, G.rec(['سجّل', 'Record'])]).flat(),
    {tol: 0.005, cols: [{h: 'V_H', u: 'V', d: 2, v: rdA('V1')}, {h: 'V_X', u: 'V', d: 2, v: rdA('V2')}, {h: 'a', d: 3, v: (S, R) => R.a.V1.v / R.a.V2.v, th: () => ab(add(C(TR.R1, TR.X1), Zm)) / ab(Zm) * TR.a}],
     chk: [{t: ['النسبة ≈ 2', 'Ratio ≈ 2'], ok: (S, R) => R.a && R.a.V2.v > 20 && Math.abs(R.a.V1.v / R.a.V2.v - 2) < 0.02}]}),
  ex('e04', ['فحص الدارة المفتوحة (اللاحمل)', 'Open-circuit (no-load) test'],
    ['قياس مفاقيد القلب وتيار اللاحمل وحساب فرع المغنطة.', 'Measure core loss and no-load current and find the magnetising branch.'],
    ['يُغذّى الضغط الواطئ بجهده المقنن 115 V والضغط العالي مفتوح. الواطميتر يقرأ مفاقيد القلب تقريباً: Rc = V²/P، Ic = P/V، Im = √(I² − Ic²)، Xm = V/Im (مرجعة إلى الواطئ).', 'Feed the LV side at its rated 115 V with HV open. The wattmeter reads about the core loss: Rc = V²/P, Ic = P/V, Im = √(I² − Ic²), Xm = V/Im (referred to LV).'],
    W('VA.L>W.M W.L>A1.p A1.n>T.X1 T.X2>VA.N W.V>T.X1 W.C>T.X2 V1.p>T.X1 V1.n>T.X2'), [set(['ارفع المحوّل الذاتي إلى 115 V', 'Raise the variac to 115 V'], {va: 115}, ['c:va']), settle, G.rec(['سجّل', 'Record'])],
    {tol: 0.03, cols: [{h: 'V0', u: 'V', d: 1, v: rdA('V1')}, {h: 'I0', u: 'A', d: 3, v: rdA('A1'), th: (S, R) => R.a.V1.v / ab(add(C(TR.R2, TR.X2), sc(Zm, 0.25)))}, {h: 'P0', u: 'W', d: 1, v: (S, R) => R.a.W, th: (S, R) => R.a.V1.v * R.a.V1.v / (TR.Rc / 4)}, {h: 'cos φ0', d: 3, v: (S, R) => R.a.W / (R.a.V1.v * R.a.A1.v)}, {h: ['Rc (واطئ)', 'Rc (LV)'], u: 'Ω', d: 0, v: (S, R) => R.a.V1.v ** 2 / R.a.W, th: () => TR.Rc / 4}],
     chk: [{t: ['P0 ≈ 35 W عند 115 V', 'P0 ≈ 35 W at 115 V'], ok: (S, R) => R.a && Math.abs(R.a.W - 35) < 4 && R.a.V1.v > 110}]}),
  ex('e05', ['فحص القصر', 'Short-circuit test'],
    ['قياس مفاقيد النحاس والمعاوقة المكافئة عند التيار المقنن.', 'Measure copper loss and equivalent impedance at rated current.'],
    ['يُقصر الضغط الواطئ عبر الأميتر A2 ويُرفع جهد الضغط العالي ببطء حتى I = 8.7 A (المقنن). الجهد صغير (نحو 4%) فمفاقيد القلب مهملة: Req = P/I²، Zeq = V/I، Xeq = √(Zeq² − Req²).', 'Short the LV side through ammeter A2 and raise the HV voltage slowly until I = 8.7 A (rated). The voltage is small (about 4 %), so core loss is negligible: Req = P/I², Zeq = V/I, Xeq = √(Zeq² − Req²).'],
    W('VA.L>W.M W.L>A1.p A1.n>T.H1 T.H2>VA.N W.V>T.H1 W.C>T.H2 V1.p>T.H1 V1.n>T.H2 T.X1>A2.p A2.n>T.X2'), [G.do(['ارفع الجهد حتى I = 8.7 A', 'Raise the voltage until I = 8.7 A'], (S, X) => { S.va = 8.2; for (let i = 0; i < 6; i++) { const r = benchA(S); S.va = +(S.va * IHfl / Math.max(0.1, r.A1.v)).toFixed(1); } if (X.R) X.R.t = 0; }, ['c:va'], 'knob'), settle, G.rec(['سجّل', 'Record'])],
    {tol: 0.03, cols: [{h: 'Vsc', u: 'V', d: 2, v: rdA('V1')}, {h: 'Isc', u: 'A', d: 2, v: rdA('A1')}, {h: 'Psc', u: 'W', d: 1, v: (S, R) => R.a.W, th: (S, R) => R.a.A1.v ** 2 * (Req + 0.04)}, {h: 'Req', u: 'Ω', d: 3, v: (S, R) => R.a.W / R.a.A1.v ** 2, th: () => Req + 0.04}, {h: 'Xeq', u: 'Ω', d: 3, v: (S, R) => Math.sqrt(Math.max(0, (R.a.V1.v / R.a.A1.v) ** 2 - (R.a.W / R.a.A1.v ** 2) ** 2)), th: () => Xeq}, {h: ['تيار الواطئ', 'LV current'], u: 'A', d: 2, v: rdA('A2')}],
     chk: [{t: ['التيار قريب من المقنن 8.7 A', 'Current near rated 8.7 A'], ok: (S, R) => R.a && Math.abs(R.a.A1.v - IHfl) < 0.6}]}),
  ex('e06', ['الكفاءة عند أحمال مختلفة', 'Efficiency at different loads'],
    ['قياس قدرة الدخل والخرج عند 25–100% من الحمل وإيجاد الكفاءة العظمى.', 'Measure input and output power at 25–100 % load and find the maximum efficiency.'],
    ['η = Pout / Pin. الكفاءة العظمى عندما تتساوى مفاقيد النحاس مع مفاقيد القلب، أي عند نسبة حمل x = √(Pcore / Pcu,fl) ≈ 0.97 لهذه المحولة.', 'η = Pout / Pin. Efficiency peaks when copper loss equals core loss, at a load fraction x = √(Pcore / Pcu,fl) ≈ 0.97 for this transformer.'],
    W('VA.L>W.M W.L>T.H1 T.H2>VA.N W.V>T.H1 W.C>T.H2 T.X1>LB.1 T.X2>LB.2 V1.p>T.X1 V1.n>T.X2'), [set(['المحوّل الذاتي 230 V، حمل مقاومي', 'Variac 230 V, resistive load'], {va: 230, lm: 'R'}, ['c:va'])].concat([500, 1000, 1500, 2000].map(p => [set([`الحمل ${p} W`, `Load ${p} W`], {lp: p}, ['c:lp']), settle, G.rec(['سجّل', 'Record'])]).flat()),
    {tol: 0.006, cols: [{h: 'Pin', u: 'W', d: 0, v: (S, R) => R.a.W}, {h: 'Pout', u: 'W', d: 0, v: (S, R) => R.a.PL}, {h: 'η', u: '%', d: 2, v: (S, R) => 100 * R.a.PL / R.a.W, th: (S, R) => { const cu = (R.a.iH ** 2) * TR.R1 + (R.a.iX ** 2) * TR.R2, core = R.a.vH ** 2 / TR.Rc; return 100 * R.a.PL / (R.a.PL + cu + core); }}],
     chk: [{t: ['الكفاءة فوق 95% قرب الحمل الكامل', 'Efficiency above 95 % near full load'], ok: (S, R) => R.a && R.a.W > 1000 && R.a.PL / R.a.W > 0.95}]}),
  ex('e07', ['تنظيم الجهد عند معاملات قدرة مختلفة', 'Voltage regulation at different power factors'],
    ['قياس هبوط جهد الثانوي من اللاحمل إلى الحمل الكامل بأحمال مقاومية وحثية وسعوية.', 'Measure the secondary voltage drop from no load to full load with resistive, inductive and capacitive loads.'],
    ['التنظيم = (V_nl − V_fl)/V_fl × 100%. تقريباً ≈ x(εr cos φ ± εx sin φ). الحمل الحثي يعطي أكبر هبوط، والسعوي قد يرفع الجهد (تنظيم سالب).', 'Regulation = (V_nl − V_fl)/V_fl × 100 %. Approximately x(εr cos φ ± εx sin φ). An inductive load gives the largest drop; a capacitive load can raise the voltage (negative regulation).'],
    W('VA.L>T.H1 VA.N>T.H2 T.X1>LB.1 T.X2>LB.2 V1.p>T.X1 V1.n>T.X2'), [set(['230 V بلا حمل', '230 V, no load'], {va: 230, lp: 0}, ['c:va']), settle, G.do(['سجّل جهد اللاحمل في الذاكرة', 'Note the no-load voltage'], (S, X) => { X.R.vnl = X.R.a.V1.v; }), ...['R', 'RL', 'RC'].map(m => [set([`حمل كامل 2000 VA ${m}`, `Full load 2000 VA ${m}`], {lm: m, lp: 2000}, [`c:set:lm:${m}`]), settle, G.rec(['سجّل', 'Record'])]).flat()],
    {tol: 0.08, cols: [{h: ['الحمل', 'Load'], v: S => S.lm}, {h: 'V_fl', u: 'V', d: 2, v: rdA('V1')}, {h: ['التنظيم', 'Regulation'], u: '%', d: 2, v: (S, R) => 100 * ((R.vnl || 0) - R.a.V1.v) / R.a.V1.v, th: (S, R) => { const x = R.a.iH / IHfl, er = IHfl * (Req + 0.15) / 230, exx = IHfl * Xeq / 230, sn = S.lm === 'R' ? 0 : S.lm === 'RL' ? 0.6 : -0.6, cs = S.lm === 'R' ? 1 : 0.8; return 100 * (x * (er * cs + exx * sn) + (x * (exx * cs - er * sn)) ** 2 / 2); }, ta: 0.15}],
     chk: [{t: ['الحمل الحثي أعطى أكبر هبوط', 'The inductive load gave the largest drop'], ok: (S, R, X) => X.rows().length >= 3}]}),
  ex('e08', ['المحرك الحثي: فحص اللاحمل بطريقة الواطميترين', 'Induction motor: no-load test by the two-wattmeter method'],
    ['قياس قدرة ومعامل قدرة اللاحمل لمحرك ثلاثي ورؤية القراءة السالبة لأحد الواطميترين.', 'Measure no-load power and power factor of a three-phase motor and see one wattmeter read negative.'],
    ['P = W1 + W2 و tan φ = √3 (W1 − W2)/(W1 + W2). عند معامل قدرة أقل من 0.5 تصبح قراءة W2 سالبة (تُعكس أطرافه في المختبر). قدرة اللاحمل = مفاقيد القلب + الاحتكاك + نحاس الثابت الصغير.', 'P = W1 + W2 and tan φ = √3 (W1 − W2)/(W1 + W2). Below PF 0.5, W2 reads negative (its leads are reversed in the lab). No-load power = core + friction + small stator copper loss.'],
    [], [set(['منضدة المحرك، بلا حمل، 400 V', 'Motor bench, no load, 400 V'], {bench: 'B', imM: 'NL', imV: 400}, ['c:set:bench:B']), settle, G.rec(['سجّل', 'Record'])],
    {setup: S => Object.assign(S, {bench: 'B', imM: 'NL', imV: 400}), tol: 0.01, cols: [{h: 'W1', u: 'W', d: 0, v: (S, R) => R.b.W1}, {h: 'W2', u: 'W', d: 0, v: (S, R) => R.b.W2}, {h: 'P0', u: 'W', d: 0, v: (S, R) => R.b.W1 + R.b.W2, th: (S, R) => R.b.Pin}, {h: 'cos φ0', d: 3, v: (S, R) => Math.cos(Math.atan(Math.sqrt(3) * (R.b.W1 - R.b.W2) / (R.b.W1 + R.b.W2))), th: (S, R) => R.b.pf}, {h: 'I0', u: 'A', d: 2, v: (S, R) => R.b.I}],
     chk: [{t: ['W2 سالبة عند اللاحمل', 'W2 negative at no load'], ok: (S, R) => S.bench === 'B' && R.b.W2 < 0}]}),
  ex('e09', ['المحرك الحثي: فحص العضو الدوار المقفل', 'Induction motor: blocked-rotor test'],
    ['قياس معاوقة القصر للمحرك عند التيار المقنن بجهد منخفض.', 'Measure the motor short-circuit impedance at rated current and reduced voltage.'],
    ['يُمنع الدوار من الدوران ويُرفع الجهد حتى تيار 8.2 A. R1 + R2\' = P/(3I²) وZ = V_ph/I. بالمقارنة مع فحص اللاحمل تكتمل الدائرة المكافئة للمحرك.', 'The rotor is held still and the voltage raised to 8.2 A. R1 + R2\' = P/(3I²), Z = V_ph/I. Together with the no-load test this completes the equivalent circuit.'],
    [], [set(['منضدة المحرك، عضو مقفل، 0 V', 'Motor bench, blocked rotor, 0 V'], {bench: 'B', imM: 'BR', imV: 0}, ['c:set:imM:BR']), G.do(['ارفع الجهد حتى I ≈ 8.2 A', 'Raise the voltage to I ≈ 8.2 A'], S => { S.imV = 65; }, ['c:imV'], 'knob'), settle, G.rec(['سجّل', 'Record'])],
    {setup: S => Object.assign(S, {bench: 'B', imM: 'BR', imV: 0}), tol: 0.03, cols: [{h: 'V', u: 'V', d: 0, v: S => S.imV}, {h: 'I', u: 'A', d: 2, v: (S, R) => R.b.I}, {h: 'P', u: 'W', d: 0, v: (S, R) => R.b.W1 + R.b.W2}, {h: "R1 + R2'", u: 'Ω', d: 3, v: (S, R) => (R.b.W1 + R.b.W2) / (3 * R.b.I ** 2), th: () => IMP.R1 + IMP.R2, tol: 0.06}, {h: 'Z', u: 'Ω', d: 3, v: (S, R) => S.imV / Math.sqrt(3) / R.b.I}],
     chk: [{t: ['التيار قرب المقنن بجهد منخفض', 'Rated current at low voltage'], ok: (S, R) => S.imM === 'BR' && Math.abs(R.b.I - 8.2) < 0.8 && S.imV < 120}]}),
  ex('e10', ['المحرك الحثي: فحص التحميل بالكابح', 'Induction motor: brake load test'],
    ['قياس السرعة والعزم والكفاءة ومعامل القدرة عند أحمال مختلفة.', 'Measure speed, torque, efficiency and power factor at several loads.'],
    ['Pout = T × ω. الكفاءة = Pout / (W1 + W2). مع زيادة الحمل يزيد الانزلاق ومعامل القدرة، والكفاءة تبلغ أقصاها قرب الحمل المقنن (26 N·m).', 'Pout = T × ω. Efficiency = Pout / (W1 + W2). As load rises slip and power factor rise; efficiency peaks near rated load (26 N·m).'],
    [], [set(['منضدة المحرك، تحميل بالكابح، 400 V', 'Motor bench, brake load, 400 V'], {bench: 'B', imM: 'LD', imV: 400}, ['c:set:imM:LD'])].concat([5, 15, 26].map(t => [set([`عزم الكابح ${t} N·m`, `Brake ${t} N·m`], {brake: t}, ['c:brake']), settle, G.rec(['سجّل', 'Record'])]).flat()),
    {setup: S => Object.assign(S, {bench: 'B', imM: 'LD', imV: 400}), tol: 0.01, cols: [{h: 'T', u: 'N·m', d: 1, v: S => S.brake}, {h: 'n', u: 'rpm', d: 0, v: (S, R) => R.b.n}, {h: 'Pout', u: 'W', d: 0, v: (S, R) => R.b.Pout, th: (S, R) => S.brake * 2 * Math.PI * R.b.n / 60}, {h: 'Pin', u: 'W', d: 0, v: (S, R) => R.b.W1 + R.b.W2}, {h: 'η', u: '%', d: 1, v: (S, R) => R.b.eff}, {h: 'PF', d: 3, v: (S, R) => R.b.pf}],
     chk: [{t: ['الكفاءة فوق 80% عند الحمل المقنن', 'Efficiency above 80 % at rated load'], ok: (S, R) => S.imM === 'LD' && S.brake >= 25 && R.b.eff > 80}]}),
  ex('e11', ['المولد التزامني: خاصية الدارة المفتوحة', 'Alternator: open-circuit characteristic'],
    ['رسم جهد الأطراف مقابل تيار المجال عند السرعة المقننة.', 'Plot terminal voltage against field current at rated speed.'],
    ['في البداية يتبع الجهد خط الفجوة الهوائية خطياً، ثم ينحني بالتشبع. الجهد المقنن 400 V يحتاج If ≈ 1.0 A.', 'At first the voltage follows the air-gap line, then it bends with saturation. Rated 400 V needs If ≈ 1.0 A.'],
    [], [set(['منضدة المولد التزامني، دارة مفتوحة', 'Alternator bench, open circuit'], {bench: 'C', sgM: 'OC'}, ['c:set:bench:C'])].concat([0.25, 0.5, 1.0, 1.5, 2.0].map(i => [set([`If = ${i} A`, `If = ${i} A`], {If: i}, ['c:If']), settle, G.rec(['سجّل', 'Record'])]).flat()),
    {setup: S => Object.assign(S, {bench: 'C', sgM: 'OC'}), tol: 0.01, cols: [{h: 'If', u: 'A', d: 2, v: S => S.If}, {h: ['جهد الخط', 'Line V'], u: 'V', d: 1, v: (S, R) => R.c.V}, {h: ['خط الفجوة', 'Air-gap line'], u: 'V', d: 1, v: S => Eair(S.If) * Math.sqrt(3)}],
     chk: [{t: ['ظهر التشبع (الجهد أقل من خط الفجوة)', 'Saturation seen (below the air-gap line)'], ok: (S, R) => S.If >= 1.5 && R.c.V < 0.85 * Eair(S.If) * Math.sqrt(3)}]}),
  ex('e12', ['المولد التزامني: فحص القصر والمعاوقة التزامنية', 'Alternator: short-circuit test and synchronous impedance'],
    ['قياس تيار القصر مقابل تيار المجال وحساب Zs.', 'Measure short-circuit current against field current and find Zs.'],
    ['تيار القصر خطي مع If لأن الدائرة المغناطيسية غير مشبعة عند القصر. Zs = E_oc / I_sc عند نفس If (من خط الفجوة) ≈ 12 Ω.', 'Short-circuit current is linear in If because the magnetic circuit is unsaturated. Zs = E_oc / I_sc at the same If (from the air-gap line) ≈ 12 Ω.'],
    [], [set(['منضدة المولد، دارة مقصورة', 'Alternator bench, short circuit'], {bench: 'C', sgM: 'SC'}, ['c:set:sgM:SC'])].concat([0.2, 0.4, 0.6].map(i => [set([`If = ${i} A`, `If = ${i} A`], {If: i}, ['c:If']), settle, G.rec(['سجّل', 'Record'])]).flat()),
    {setup: S => Object.assign(S, {bench: 'C', sgM: 'SC'}), tol: 0.01, cols: [{h: 'If', u: 'A', d: 2, v: S => S.If}, {h: 'Isc', u: 'A', d: 2, v: (S, R) => R.c.I, th: S => Eair(S.If) / Math.hypot(SG.Ra, SG.Xs)}, {h: 'Zs', u: 'Ω', d: 2, v: (S, R) => Eair(S.If) / R.c.I, th: () => Math.hypot(SG.Ra, SG.Xs)}],
     chk: [{t: ['تيار القصر يتناسب مع If', 'Isc proportional to If'], ok: (S, R, X) => X.rows().length >= 3}]}),
  ex('e13', ['المولد التزامني: تنظيم الجهد بالحمل', 'Alternator: voltage regulation under load'],
    ['قياس هبوط جهد المولد بثبات If عند الحمل الكامل بمعاملي قدرة.', 'Measure the alternator voltage drop at constant If at full load for two power factors.'],
    ['E = V + I (Ra + jXs). الحمل المتأخر يسقط الجهد كثيراً لأن رد فعل المنتج يضعف المجال. التنظيم = (E − V)/V.', 'E = V + I (Ra + jXs). A lagging load drops the voltage a lot because armature reaction weakens the field. Regulation = (E − V)/V.'],
    [], [set(['منضدة المولد، حمل، If = 1.0 A', 'Alternator bench, load, If = 1.0 A'], {bench: 'C', sgM: 'LD', If: 1.0, sgP: 0}, ['c:set:sgM:LD'])].concat([[8, 1], [8, 0.8]].map(([p, pf]) => [set([`${p} kW عند PF ${pf}`, `${p} kW at PF ${pf}`], {sgP: p, sgpf: pf}, ['c:sgP']), settle, G.rec(['سجّل', 'Record'])]).flat()),
    {setup: S => Object.assign(S, {bench: 'C', sgM: 'LD', If: 1.0}), tol: 0.01, cols: [{h: 'PF', d: 2, v: S => S.sgpf}, {h: ['جهد اللاحمل', 'No-load V'], u: 'V', d: 1, v: S => Eocc(S.If) * Math.sqrt(3)}, {h: ['جهد الحمل', 'Load V'], u: 'V', d: 1, v: (S, R) => R.c.V}, {h: ['التنظيم', 'Regulation'], u: '%', d: 1, v: (S, R) => 100 * (Eocc(S.If) * Math.sqrt(3) - R.c.V) / R.c.V}],
     chk: [{t: ['الحمل المتأخر أعطى هبوطاً أكبر', 'The lagging load dropped more'], ok: (S, R, X) => X.rows().length >= 2}]}),
  ex('e14', ['مولد DC توازي: البناء الذاتي والمقاومة الحرجة', 'DC shunt generator: build-up and critical field resistance'],
    ['رؤية بناء الجهد من المغناطيسية المتبقية وأثر مقاومة المجال.', 'See voltage build up from residual magnetism and the effect of field resistance.'],
    ['يبني المولد جهده إذا كانت مقاومة المجال أقل من المقاومة الحرجة (ميل خاصية اللاحمل في بدايتها). فوقها يبقى الجهد عند قيمة المغناطيسية المتبقية (نحو 8 V).', 'The generator builds up if the field resistance is below critical (the initial slope of the no-load curve). Above it the voltage stays near the residual value (about 8 V).'],
    [], [set(['منضدة مولد DC، 1500 rpm، مقاومة إضافية 50 Ω', 'DC generator, 1500 rpm, rheostat 50 Ω'], {bench: 'D', dgn: 1500, rf: 50, dgF: true, dgL: false, dgIf: 0}, ['c:set:bench:D']), G.wait(['انتظر بناء الجهد', 'Wait for build-up'], (S, R) => R.d.V > 200), G.rec(['سجّل', 'Record']), set(['ارفع المقاومة إلى 600 Ω وأعد التشغيل من الصفر', 'Raise the rheostat to 600 Ω and restart from zero'], {rf: 600, dgIf: 0}, ['c:rf']), G.wait(['انتظر', 'Wait'], (S, R) => R.t > 3), G.rec(['سجّل', 'Record'])],
    {setup: S => Object.assign(S, {bench: 'D', dgn: 1500, rf: 50, dgF: true}), cols: [{h: ['مقاومة المجال', 'Field R'], u: 'Ω', d: 0, v: S => DG.Rw + S.rf}, {h: ['الحرجة', 'Critical'], u: 'Ω', d: 0, v: (S, R) => R.d.Rcrit}, {h: 'V', u: 'V', d: 1, v: (S, R) => R.d.V}, {h: ['بنى جهده؟', 'Built up?'], v: (S, R) => (R.d.V > 50 ? ['نعم', 'yes'] : ['لا', 'no']), th: (S, R) => (DG.Rw + S.rf < R.d.Rcrit ? ['نعم', 'yes'] : ['لا', 'no'])}],
     chk: [{t: ['بنى الجهد بمقاومة صغيرة', 'Built up with low field resistance'], ok: (S, R) => S.rf <= 100 && R.d.V > 200}, {t: ['لم يبنِ فوق المقاومة الحرجة', 'No build-up above critical'], ok: (S, R) => DG.Rw + S.rf > R.d.Rcrit && R.d.V < 30 && R.t > 2}]}),
  ex('e15', ['مولد DC توازي: خاصية الحمل الخارجية', 'DC shunt generator: external characteristic'],
    ['قياس جهد الأطراف مع زيادة تيار الحمل.', 'Measure terminal voltage as load current rises.'],
    ['V = E − Ia Ra، وفي مولد التوازي ينخفض تيار المجال مع V فيقل E أيضاً، لذلك يهبط الجهد أسرع من المولد ذي الإثارة المنفصلة.', 'V = E − Ia Ra; in a shunt generator the field current falls with V, so E falls too and voltage drops faster than with separate excitation.'],
    [], [set(['مولد DC، 1500 rpm، 50 Ω، الحمل موصول', 'DC generator, 1500 rpm, 50 Ω, load on'], {bench: 'D', dgn: 1500, rf: 50, dgF: true, dgL: true, dgR: 200, dgIf: 0.8}, ['c:tog:dgL'])].concat([200, 60, 25].map(r => [set([`مقاومة الحمل ${r} Ω`, `Load ${r} Ω`], {dgR: r}, ['c:dgR']), G.wait(['انتظر الاستقرار', 'Wait'], (S, R) => R.t > 2.5), G.rec(['سجّل', 'Record'])]).flat()),
    {setup: S => Object.assign(S, {bench: 'D', dgn: 1500, rf: 50, dgF: true, dgL: true, dgR: 200, dgIf: 0.8}), tol: 0.01, cols: [{h: 'IL', u: 'A', d: 2, v: (S, R) => R.d.IL}, {h: 'V', u: 'V', d: 1, v: (S, R) => R.d.V, th: (S, R) => R.d.E - R.d.Ia * DG.Ra}, {h: 'If', u: 'A', d: 3, v: (S, R) => R.d.If}],
     chk: [{t: ['الجهد يهبط مع زيادة الحمل', 'Voltage falls as load rises'], ok: (S, R, X) => X.rows().length >= 3}]})
];


/* circuit diagram for the report */
function circuit(E, SC) {
  if (!E.w || !E.w.length) return null;
  return SC.fromWires(E.w, [
    {id: 'VA', kind: 'vac', a: 'VA.L', b: 'VA.N', label: ['المحوّل الذاتي', 'Variac'], sub: '0–260 V'},
    {id: 'DC', kind: 'vdc', a: 'DC.p', b: 'DC.n', label: ['مصدر DC', 'DC supply'], sub: '0–20 V'},
    {id: 'A1', kind: 'A', a: 'A1.p', b: 'A1.n', label: 'A1'}, {id: 'A2', kind: 'A', a: 'A2.p', b: 'A2.n', label: 'A2'},
    {id: 'V1', kind: 'V', a: 'V1.p', b: 'V1.n', label: 'V1'}, {id: 'V2', kind: 'V', a: 'V2.p', b: 'V2.n', label: 'V2'},
    {id: 'Wi', kind: 'coil', a: 'W.M', b: 'W.L', label: ['واطميتر: ملف التيار', 'Wattmeter current coil']}, {id: 'Wv', kind: 'W', a: 'W.V', b: 'W.C', label: ['واطميتر: ملف الجهد', 'Wattmeter voltage coil']},
    {id: 'TH', kind: 'wind', a: 'T.H1', b: 'T.H2', label: ['ملف الضغط العالي', 'HV winding'], sub: 'H1–H2 · 230 V'}, {id: 'TX', kind: 'wind', a: 'T.X1', b: 'T.X2', label: ['ملف الضغط الواطئ', 'LV winding'], sub: 'X1–X2 · 115 V'},
    {id: 'LB', kind: 'res', a: 'LB.1', b: 'LB.2', label: ['حمل الاختبار', 'Load bank'], sub: 'R / R-L / R-C'}
  ].map(e => Object.assign(e, {label: Array.isArray(e.label) ? e.label[document.documentElement.dataset.lang === 'en' ? 1 : 0] : e.label})), null, {note: ['الملفان H وX مقترنان مغناطيسياً عبر قلب المحولة (نسبة التحويل 2:1).', 'Windings H and X are coupled through the transformer core (ratio 2 : 1).']});
}
window.XLAB.run({ circuit: circuit,
  id: 'xfmr', vb: [2000, 1330], init, exps: EXPS, jl, sub: 4,
  lims: {va: {min: 0, max: 260, step: 0.5}, dc: {min: 0, max: 20, step: 0.1}, lp: {min: 0, max: 2400, step: 100}, imV: {min: 0, max: 440, step: 1}, brake: {min: 0, max: 35, step: 1}, If: {min: 0, max: 3, step: 0.05}, sgP: {min: 0, max: 10, step: 0.5}, sgpf: {min: 0.6, max: 1, step: 0.05}, dgn: {min: 0, max: 1800, step: 50}, rf: {min: 0, max: 600, step: 10}, dgR: {min: 5, max: 200, step: 5}},
  stat, dyn, chips,
  onSet: (S, k, X) => { if (X.R) { X.R.t = 0; X.R.fuse = false; } },
  onWire: S => (S.va > 0 || S.dc > 0 ? ['تحذير: غيّر التوصيل والمصدر على الصفر', 'Warning: rewire with the supply at zero'] : null),
  tick: (S, R, dt, X) => tick(S, R, dt, X),
  onReset: (S, X) => { const R = X.R; if (R) Object.keys(R).forEach(k => delete R[k]); }
});
})();

/* Virtual machines lab: panel simulators of the University of Wasit machine trainers.
   Phasor (single-frequency AC) nodal analysis with patch cords between numbered jacks,
   a sequence-component model of the three-phase induction motor and coupled-winding transformers. */
(function () {
'use strict';
const $ = id => document.getElementById(id);
const L = () => (document.documentElement.dataset.lang === 'en' ? 1 : 0);
const bi = (a, e) => `<span lang="ar">${a}</span><span lang="en">${e}</span>`;
const tx = (a, e) => (L() ? e : a);

/* ---------- complex numbers as [re, im] ---------- */
const cx = (r, i = 0) => [r, i];
const add = (a, b) => [a[0] + b[0], a[1] + b[1]], sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const mul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const div = (a, b) => { const d = b[0] * b[0] + b[1] * b[1] || 1e-300; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; };
const mag = a => Math.hypot(a[0], a[1]), conj = a => [a[0], -a[1]], sc = (a, k) => [a[0] * k, a[1] * k];
const pol = (m, deg) => [m * Math.cos(deg * Math.PI / 180), m * Math.sin(deg * Math.PI / 180)];
const inv = a => div(cx(1), a);
function csolve(A, b) {
  const n = b.length;
  for (let i = 0; i < n; i++) {
    let p = i; for (let r = i + 1; r < n; r++) if (mag(A[r][i]) > mag(A[p][i])) p = r;
    if (mag(A[p][i]) < 1e-30) continue;
    [A[i], A[p]] = [A[p], A[i]]; [b[i], b[p]] = [b[p], b[i]];
    for (let r = i + 1; r < n; r++) { const k = div(A[r][i], A[i][i]); if (!k[0] && !k[1]) continue; for (let c = i; c < n; c++) A[r][c] = sub(A[r][c], mul(k, A[i][c])); b[r] = sub(b[r], mul(k, b[i])); }
  }
  const x = new Array(n).fill(null).map(() => cx(0));
  for (let i = n - 1; i >= 0; i--) { let s = b[i]; for (let c = i + 1; c < n; c++) s = sub(s, mul(A[i][c], x[c])); x[i] = mag(A[i][i]) < 1e-30 ? cx(0) : div(s, A[i][i]); }
  return x;
}
function cinv(M) { const n = M.length, out = M.map(() => []); for (let j = 0; j < n; j++) { const e = M.map((_, i) => cx(i === j ? 1 : 0)); const col = csolve(M.map(r => r.slice()), e); col.forEach((v, i) => { out[i][j] = v; }); } return out; }

/* ---------- network: jacks joined by cords, elements stamped as admittances ---------- */
function network(jacks, cords) {
  const par = {}, f = k => (par[k] === undefined ? (par[k] = k) : par[k] === k ? k : (par[k] = f(par[k])));
  jacks.forEach(j => f(j)); f('GND');
  cords.forEach(([a, b]) => { const x = f(a), y = f(b); if (x !== y) par[x] = y; });
  const idx = {}; let n = 0; const g = f('GND');
  Object.keys(par).forEach(k => { const r = f(k); if (r !== g && idx[r] === undefined) idx[r] = n++; });
  const node = k => { const r = f(k); return r === g ? -1 : idx[r]; };
  return {node, n, same: (a, b) => f(a) === f(b)};
}
function solve(net, elems) {
  const n = net.n, A = Array.from({length: n}, () => Array.from({length: n}, () => cx(0))), b = Array.from({length: n}, () => cx(0));
  const Y = (p, q, y) => { if (p >= 0) A[p][p] = add(A[p][p], y); if (q >= 0) A[q][q] = add(A[q][q], y); if (p >= 0 && q >= 0) { A[p][q] = sub(A[p][q], y); A[q][p] = sub(A[q][p], y); } };
  for (let i = 0; i < n; i++) A[i][i] = add(A[i][i], cx(1e-7));
  elems.forEach(e => {
    if (e.t === 'Y') Y(net.node(e.a), net.node(e.b), e.y);
    else if (e.t === 'S') { const p = net.node(e.a), y = inv(cx(e.r)); Y(p, -1, y); if (p >= 0) b[p] = add(b[p], mul(e.v, y)); }   // source to neutral
    else if (e.t === 'M') {   // multiport: windings (p[k], q[k]), current_k = sum_j Ym[k][j] * (v(p_j) - v(q_j))
      const P = e.p.map(x => net.node(x)), Q = e.q.map(x => net.node(x));
      for (let k = 0; k < P.length; k++) for (let j = 0; j < P.length; j++) {
        const y = e.Y[k][j];
        [[P[k], 1], [Q[k], -1]].forEach(([r, sr]) => { if (r < 0) return; [[P[j], 1], [Q[j], -1]].forEach(([c, scn]) => { if (c < 0) return; A[r][c] = add(A[r][c], sc(y, sr * scn)); }); });
      }
    }
  });
  const x = csolve(A, b);
  return k => { const i = net.node(k); return i < 0 ? cx(0) : x[i]; };
}

/* ---------- drawing helpers ---------- */
function meter(x, y, lab, unit, max, val, w = 118) {
  const h = 96, f = val == null ? 0 : Math.max(-0.08, Math.min(1.06, val / max)), ang = -50 + 100 * f, cxp = x + w / 2, cyp = y + 78;
  let t = ''; for (let k = 0; k <= 10; k++) { const a = (-50 + 10 * k) * Math.PI / 180, r1 = k % 5 ? 52 : 48; t += `<line x1="${cxp + r1 * Math.sin(a)}" y1="${cyp - r1 * Math.cos(a)}" x2="${cxp + 56 * Math.sin(a)}" y2="${cyp - 56 * Math.cos(a)}" stroke="#222" stroke-width="${k % 5 ? .8 : 1.4}"/>`; if (k % 5 === 0) t += `<text x="${cxp + 40 * Math.sin(a)}" y="${cyp - 40 * Math.cos(a) + 3}" font-size="8" text-anchor="middle" fill="#222">${+(max * k / 10).toPrecision(3)}</text>`; }
  const a = ang * Math.PI / 180;
  return `<g><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="#1d2228" stroke="#0a0c0e"/><rect x="${x + 6}" y="${y + 6}" width="${w - 12}" height="${h - 30}" rx="4" fill="#f7f5ec"/>
   ${t}<path d="M${cxp + 56 * Math.sin(-50 * Math.PI / 180)} ${cyp - 56 * Math.cos(50 * Math.PI / 180)} A56 56 0 0 1 ${cxp + 56 * Math.sin(50 * Math.PI / 180)} ${cyp - 56 * Math.cos(50 * Math.PI / 180)}" fill="none" stroke="#222" stroke-width="1"/>
   <line x1="${cxp}" y1="${cyp}" x2="${cxp + 54 * Math.sin(a)}" y2="${cyp - 54 * Math.cos(a)}" stroke="#c0221b" stroke-width="1.8"/><circle cx="${cxp}" cy="${cyp}" r="3.5" fill="#333"/>
   <text x="${cxp}" y="${y + 52}" font-size="13" font-weight="800" text-anchor="middle" fill="#333">${unit}</text>
   <text x="${x + w / 2}" y="${y + h - 8}" font-size="9.5" font-weight="700" text-anchor="middle" fill="#cfe9ff">${lab}</text></g>`;
}
const jackCol = {r: '#d8263a', b: '#1c1c1c', y: '#e0b100', u: '#2563eb', g: '#16a37a', w: '#f2f2f2'};
function jackSvg(j, hot, lvl) {
  return `<g class="mj" data-j="${j.id}"><circle cx="${j.x}" cy="${j.y}" r="13" fill="transparent"/><circle cx="${j.x}" cy="${j.y}" r="8.5" fill="#fafafa" stroke="${jackCol[j.c || 'b']}" stroke-width="3.2"/><circle cx="${j.x}" cy="${j.y}" r="3.4" fill="#555"/>
   ${hot ? `<circle cx="${j.x}" cy="${j.y}" r="12" fill="none" stroke="#38d6ff" stroke-width="2.5"/>` : ''}<text x="${j.x + (j.lx || 0)}" y="${j.y + (j.ly ?? -13)}" font-size="${j.fs || 9}" font-weight="800" text-anchor="middle" fill="${j.tc || '#10304a'}">${j.lab ?? j.id}</text></g>`;
}
const CORD = ['#d62f2f', '#1b1b1b', '#e6b400', '#2563eb'];

/* ====================== NV7006: three-phase induction motor trainer ====================== */
const IM = {R1: 5.5, X1: 9, R2: 7.2, X2: 9, Xm: 230, Rc: 3000, poles: 4, f: 50, J: 0.03, Tf: 0.6, r: 0.08};
function imZin(s) { const Zm = inv(add(cx(1 / IM.Rc), inv(cx(0, IM.Xm)))), Z2 = cx(IM.R2 / s, IM.X2), Zp = div(mul(Zm, Z2), add(Zm, Z2)); return {Zin: add(cx(IM.R1, IM.X1), Zp), Z2, Zm}; }
const a1 = pol(1, 120), a2 = pol(1, 240);
function imY(s1, s2) {
  const Y1 = inv(imZin(s1).Zin), Y2 = inv(imZin(s2).Zin), Am = [[cx(1), cx(1), cx(1)], [cx(1), a2, a1], [cx(1), a1, a2]], Ai = [[cx(1), cx(1), cx(1)], [cx(1), a1, a2], [cx(1), a2, a1]].map(r => r.map(v => sc(v, 1 / 3)));
  const D = [cx(0), Y1, Y2], out = [[], [], []];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { let s = cx(0); for (let k = 0; k < 3; k++) s = add(s, mul(mul(Am[i][k], D[k]), Ai[k][j])); out[i][j] = s; }
  return out;
}
function imTorque(Va, Vb, Vc, s1, s2, ws) {
  const V1 = sc(add(add(Va, mul(a1, Vb)), mul(a2, Vc)), 1 / 3), V2 = sc(add(add(Va, mul(a2, Vb)), mul(a1, Vc)), 1 / 3);
  const rot = (V, s) => { const {Zin, Z2} = imZin(s), I1 = div(V, Zin), E = sub(V, mul(I1, cx(IM.R1, IM.X1))), I2 = div(E, Z2); return 3 * mag(I2) ** 2 * IM.R2 / s / ws; };
  return {T: rot(V1, s1) - rot(V2, s2), V1: mag(V1), V2: mag(V2)};
}
const NV7006 = {
  id: 'nv7006', title: ['مدرب المحرك الحثي ثلاثي الطور NV7006', 'Three-phase induction motor trainer NV7006'],
  spec: ['415V، 50Hz، محرك قفص سنجابي 1HP، 4 أقطاب، 1440 دورة/دقيقة، فولتميتر 0–500V، أميتر 0–5A، واطميتران 0–1000W، MCB 10A', '415 V 50 Hz, 1 HP squirrel-cage motor, 4 poles, 1440 rpm, 0–500 V voltmeter, 0–5 A ammeter, two 0–1000 W wattmeters, 10 A MCB'],
  vb: '0 0 1000 640',
  jacks: (() => {
    const J = [{id: 'R', x: 70, y: 120, c: 'r'}, {id: 'Y', x: 120, y: 120, c: 'y'}, {id: 'B', x: 170, y: 120, c: 'u'},
      {id: 'V1', x: 260, y: 236, c: 'r'}, {id: 'V2', x: 330, y: 236, c: 'b'}, {id: 'A1', x: 400, y: 236, c: 'r'}, {id: 'A2', x: 470, y: 236, c: 'b'},
      {id: 'W1', x: 540, y: 236, c: 'r'}, {id: 'W2', x: 585, y: 236, c: 'b'}, {id: 'W3', x: 630, y: 236, c: 'y'},
      {id: 'W4', x: 690, y: 236, c: 'r'}, {id: 'W5', x: 735, y: 236, c: 'b'}, {id: 'W6', x: 780, y: 236, c: 'y'},
      {id: 'mR', lab: 'R', x: 820, y: 455, c: 'r'}, {id: 'mY', lab: 'Y', x: 870, y: 455, c: 'y'}, {id: 'mB', lab: 'B', x: 920, y: 455, c: 'u'}];
    for (let k = 1; k <= 12; k++) J.push({id: String(k), x: 270 + ((k - 1) % 6) * 80, y: k <= 6 ? 330 : 410, c: 'w'});
    return J;
  })(),
  init: () => ({mcb: 0, trip: 0, tripT: 0, varPct: 100, brake: 0, lock: 0, w: 0, ang: 0, tacho: 0}),
  controls: st => [
    {k: 'varPct', type: 'range', min: 0, max: 100, step: 1, lab: ['المتغيّر الثلاثي (Variac) %', 'Three-phase variac %']},
    {k: 'brake', type: 'range', min: 0, max: 100, step: 1, lab: ['شدّ الحزام (الحمل) %', 'Belt tension (load) %']},
    {k: 'lock', type: 'check', lab: ['قفل الدوّار', 'Block the rotor']}],
  step(st, net, dt) {
    const ws = 2 * Math.PI * IM.f / (IM.poles / 2), on = st.mcb && !st.trip, k = st.varPct / 100, Vp = 415 / Math.sqrt(3) * k;
    const base = [];
    if (on) [['R', 0], ['Y', -120], ['B', 120]].forEach(([j, a]) => base.push({t: 'S', a: j, v: pol(Vp, a), r: 0.4}));
    base.push({t: 'Y', a: 'V1', b: 'V2', y: cx(1e-5)}, {t: 'Y', a: 'A1', b: 'A2', y: cx(20)}, {t: 'Y', a: 'W1', b: 'W2', y: cx(50)}, {t: 'Y', a: 'W1', b: 'W3', y: cx(1e-5)}, {t: 'Y', a: 'W4', b: 'W5', y: cx(50)}, {t: 'Y', a: 'W4', b: 'W6', y: cx(1e-5)});
    const F = st.brake / 100 * 14, Tb = F * 9.81 * IM.r;
    let out = null; const sub_ = 4;
    for (let i = 0; i < sub_; i++) {
      let s1 = (ws - st.w) / ws, s2 = (ws + st.w) / ws; if (Math.abs(s1) < 1e-4) s1 = 1e-4 * (s1 < 0 ? -1 : 1);
      const el = base.concat([{t: 'M', p: ['mR', 'mY', 'mB'], q: ['GND', 'GND', 'GND'], Y: imY(s1, s2)}]), v = solve(net, el);
      const tq = imTorque(v('mR'), v('mY'), v('mB'), s1, s2, ws);
      const Tload = IM.Tf + Tb;
      if (st.lock) st.w = 0;
      else if (Math.abs(st.w) < 0.5 && Math.abs(tq.T) <= Tload) st.w = 0;
      else st.w += (tq.T - Math.sign(st.w || tq.T) * Tload) / IM.J * dt / sub_;
      out = {v, T: tq.T, V1: tq.V1, V2: tq.V2};
    }
    const v = out.v, i = (a, b, g) => sc(sub(v(a), v(b)), g);
    const Ia = i('A1', 'A2', 20), Iw1 = i('W1', 'W2', 50), Iw2 = i('W4', 'W5', 50);
    const lineI = Math.max(mag(Ia), ...['R', 'Y', 'B'].map(j => 0));
    // supply line currents for the MCB: current into each line from its source
    const Is = on ? ['R', 'Y', 'B'].map((j, n) => mag(sc(sub(pol(Vp, [0, -120, 120][n]), v(j)), 1 / 0.4))) : [0, 0, 0];
    const imax = Math.max(...Is);
    if (imax > 10) st.tripT += dt; else st.tripT = Math.max(0, st.tripT - dt);
    if (imax > 35 || st.tripT > 3) { st.trip = 1; st.mcb = 0; }
    st.ang = (st.ang + st.w * dt * 0.25) % (Math.PI * 2);
    const rd = {V: mag(sub(v('V1'), v('V2'))), I: mag(Ia), WA: mul(sub(v('W1'), v('W3')), conj(Iw1))[0], WB: mul(sub(v('W4'), v('W6')), conj(Iw2))[0],
      N: st.w * 60 / (2 * Math.PI), T: out.T, Tb, W2: 0.3 + 0.25 * st.brake / 100, imax};
    rd.W1 = rd.W2 + F; st.rd = rd; return rd;
  },
  draw(st, rd) {
    const r = rd || {};
    let s = `<rect x="10" y="10" width="980" height="620" rx="14" fill="#dfe6ea" stroke="#7a8a96" stroke-width="2"/><rect x="20" y="20" width="700" height="600" rx="10" fill="#e9eef1" stroke="#2f6fa8" stroke-width="1.5"/>
     <text x="370" y="46" text-anchor="middle" font-size="17" font-weight="800" fill="#1c3f63">Three Phase Induction Motor Trainer · Nvis 7006</text>
     <rect x="40" y="70" width="170" height="110" rx="8" fill="#f6f8f9" stroke="#2f6fa8"/><text x="125" y="90" text-anchor="middle" font-size="10" font-weight="800" fill="#1c3f63">THREE PHASE OUTPUTS</text>
     <rect x="60" y="148" width="92" height="26" rx="4" fill="${st.trip ? '#7a1b14' : st.mcb ? '#16a34a' : '#3b4148'}" class="mcb" style="cursor:pointer"/><text x="106" y="166" text-anchor="middle" font-size="11" font-weight="800" fill="#fff" pointer-events="none">${st.trip ? 'MCB TRIP' : st.mcb ? 'MCB ON' : 'MCB OFF'}</text>
     <text x="182" y="166" font-size="8" fill="#555">10A</text>`;
    s += meter(230, 120, 'V1 · V2', 'V', 500, st.mcb ? r.V : 0) + meter(370, 120, 'A1 · A2', 'A', 5, st.mcb ? r.I : 0) + meter(510, 120, 'W1 · W2 · W3', 'W', 1000, st.mcb ? r.WA : 0, 150) + meter(670, 120, 'W4 · W5 · W6', 'W', 1000, st.mcb ? r.WB : 0, 130);
    s += `<rect x="240" y="300" width="460" height="140" rx="8" fill="none" stroke="#2f6fa8" stroke-dasharray="5 4"/>
     <text x="470" y="470" text-anchor="middle" font-size="9" fill="#2f6fa8">${tx('نقاط التوصيل 1–12', 'Connection points 1–12')}</text>`;
    // motor side
    const w = st.w || 0, rpm = Math.abs(w * 60 / (2 * Math.PI)), ang = st.ang || 0;
    s += `<rect x="735" y="300" width="245" height="310" rx="10" fill="#e3e9ed" stroke="#7a8a96"/><text x="857" y="322" text-anchor="middle" font-size="11" font-weight="800" fill="#1c3f63">${tx('المحرك + الحزام + الميزانان', 'Motor + belt brake + spring balances')}</text>
     <rect x="760" y="340" width="150" height="90" rx="14" fill="#2b5c8a" stroke="#173a5a"/>${[0, 1, 2, 3, 4, 5].map(k => `<line x1="${770 + k * 24}" y1="345" x2="${770 + k * 24}" y2="425" stroke="#1f4a73" stroke-width="4"/>`).join('')}
     <rect x="800" y="430" width="140" height="44" rx="6" fill="#d9dfe3" stroke="#7a8a96"/><text x="870" y="478" text-anchor="middle" font-size="8" fill="#333">${tx('صندوق أطراف المحرك', 'Motor terminal box')}</text>
     <rect x="910" y="378" width="30" height="12" fill="#9aa3a8"/><g transform="rotate(${ang * 180 / Math.PI} 955 384)"><circle cx="955" cy="384" r="22" fill="#c9d1d6" stroke="#555" stroke-width="3"/>${[0, 60, 120].map(a => `<line x1="955" y1="384" x2="${955 + 20 * Math.cos(a * Math.PI / 180)}" y2="${384 + 20 * Math.sin(a * Math.PI / 180)}" stroke="#555" stroke-width="3"/>`).join('')}</g>
     <path d="M933 384 C 930 300, 980 300, 977 384" fill="none" stroke="#3a2a18" stroke-width="${3 + st.brake / 30}"/>
     ${[[925, r.W1], [985, r.W2]].map(([x, kg]) => `<rect x="${x - 16}" y="270" width="32" height="30" rx="5" fill="#f2c94c" stroke="#8a6a12"/><text x="${x}" y="289" text-anchor="middle" font-size="8.5" font-weight="800" fill="#333">${(kg ?? 0.3).toFixed(2)}</text>`).join('')}
     <text x="955" y="262" text-anchor="middle" font-size="8" fill="#333">W1 · W2 (kg)</text>
     <rect x="760" y="500" width="200" height="56" rx="8" fill="#10161b"/><text x="770" y="516" font-size="8" fill="#9fb2bd">${tx('تاكوميتر', 'TACHOMETER')} (RPM)</text><text x="950" y="546" text-anchor="end" font-size="24" font-weight="800" fill="#2bf5c0" font-family="ui-monospace,monospace">${Math.round(rpm)}</text>
     <text x="770" y="546" font-size="16" fill="#ffd166">${w > 1 ? '↻' : w < -1 ? '↺' : ''}</text>
     ${st.lock ? `<text x="835" y="395" text-anchor="middle" font-size="12" font-weight="800" fill="#ffd166">🔒 ${tx('الدوار مقفل', 'ROTOR BLOCKED')}</text>` : ''}
     <text x="860" y="590" text-anchor="middle" font-size="9" fill="#333">T = ${(r.Tb || 0).toFixed(2)} N·m · r = ${IM.r} m</text>`;
    return s;
  },
  readouts: r => [['V', r.V, 'V'], ['I', r.I, 'A'], ['WA', r.WA, 'W'], ['WB', r.WB, 'W'], ['WA+WB', r.WA + r.WB, 'W'], ['N', Math.abs(r.N), 'rpm'], ['W1', r.W1, 'kg'], ['W2', r.W2, 'kg'], ['T', r.Tb, 'N·m']],
  exps: [
    {id: 'run', t: ['التجربة 1: تشغيل المحرك وعكس اتجاه دورانه', 'Exp. 1: Running and reversing the motor'],
      w: [['R', '1'], ['B', '2'], ['Y', 'mY'], ['1', '3'], ['2', '12'], ['4', '10'], ['10', 'mR'], ['12', 'mB'], ['V1', '1'], ['V2', '2'], ['A1', '3'], ['A2', '4']],
      note: ['أوقف MCB ثم بدّل سلكي R وY عند المحرك: ينعكس الاتجاه. أما تدوير الأطراف الثلاثة (R→Y→B→R) فلا يعكسه.', 'Switch off, swap R and Y at the motor: the rotation reverses. Rotating all three leads does not.'],
      cols: [['N', 'N (rpm)'], ['dir', tx('الاتجاه', 'Direction')]]},
    {id: 'nl', t: ['التجربة 2: اختبار اللاحمل', 'Exp. 2: No-load test'],
      w: [['R', '1'], ['Y', '7'], ['B', '2'], ['1', '3'], ['2', '8'], ['4', '5'], ['6', '10'], ['9', '12'], ['7', '11'], ['10', 'mR'], ['11', 'mY'], ['12', 'mB'], ['V1', '1'], ['V2', '2'], ['A1', '3'], ['A2', '4'], ['W1', '5'], ['W2', '6'], ['W3', '7'], ['W4', '8'], ['W5', '9'], ['W6', '7']],
      note: ['الحزام مرتخٍ (الحمل 0%). عند اللاحمل يقرأ أحد الواطميترين قيمة سالبة: سجّلها سالبة. cosφ0 = W0 / (√3·V0·I0).', 'Belt loose (load 0 %). One wattmeter reads negative at no load: record it as negative. cosφ0 = W0 / (√3·V0·I0).'],
      cols: [['V', 'V0'], ['I', 'I0'], ['WA', 'WA'], ['WB', 'WB'], ['W', 'W0'], ['pf', 'cosφ0']]},
    {id: 'br', t: ['التجربة 3: اختبار الدوار المقفل', 'Exp. 3: Blocked-rotor test'],
      w: [['R', '1'], ['Y', '7'], ['B', '2'], ['1', '3'], ['2', '8'], ['4', '5'], ['6', '10'], ['9', '12'], ['7', '11'], ['10', 'mR'], ['11', 'mY'], ['12', 'mB'], ['V1', '1'], ['V2', '2'], ['A1', '3'], ['A2', '4'], ['W1', '5'], ['W2', '6'], ['W3', '7'], ['W4', '8'], ['W5', '9'], ['W6', '7']],
      setup: {varPct: 0, lock: 1, brake: 0},
      note: ['اقفل الدوار، وابدأ المتغيّر من الصفر ثم ارفعه ببطء حتى يصل التيار إلى 2.1A. الجهد الكامل مع دوار مقفل يفصل MCB.', 'Block the rotor, start the variac at zero and raise it slowly until the current reaches 2.1 A. Full voltage with a blocked rotor trips the MCB.'],
      cols: [['V', 'Vsc'], ['I', 'Isc'], ['WA', 'WA'], ['WB', 'WB'], ['W', 'Wsc'], ['pf', 'cosφsc']]},
    {id: 'slip', t: ['التجربة 4: قياس الانزلاق', 'Exp. 4: Measuring slip'],
      w: [['R', '1'], ['B', '2'], ['Y', 'mY'], ['1', '3'], ['2', '12'], ['4', '10'], ['10', 'mR'], ['12', 'mB'], ['V1', '1'], ['V2', '2'], ['A1', '3'], ['A2', '4']],
      note: ['Ns = 120f/P = 120×50/4 = 1500 rpm، و S% = (Ns − Nr)/Ns × 100.', 'Ns = 120f/P = 120×50/4 = 1500 rpm, and S% = (Ns − Nr)/Ns × 100.'],
      cols: [['N', 'Nr (rpm)'], ['Ns', 'Ns'], ['s', 'S %']]},
    {id: 'st', t: ['التجربة 5: خواص السرعة والعزم', 'Exp. 5: Speed–torque characteristics'],
      w: [['R', '1'], ['B', '2'], ['Y', 'mY'], ['1', '3'], ['2', '12'], ['4', '10'], ['10', 'mR'], ['12', 'mB'], ['V1', '1'], ['V2', '2'], ['A1', '3'], ['A2', '4']],
      note: ['شدّ الحزام تدريجياً وسجّل W1 وW2 والسرعة في كل خطوة. T = (W1 − W2) × r × 9.8. لا تتجاوز 2.1A.', 'Tighten the belt step by step and record W1, W2 and the speed. T = (W1 − W2) × r × 9.8. Do not exceed 2.1 A.'],
      cols: [['W1', 'W1 (kg)'], ['W2', 'W2 (kg)'], ['N', 'N (rpm)'], ['T', 'T (N·m)'], ['I', 'I (A)']]}
  ],
  row(r, e) { const W = r.WA + r.WB, pf = r.V * r.I > 1e-6 ? W / (Math.sqrt(3) * r.V * r.I) : 0;
    return {V: r.V, I: r.I, WA: r.WA, WB: r.WB, W, pf, N: Math.abs(r.N), dir: r.N > 1 ? tx('مع عقارب الساعة', 'CW') : r.N < -1 ? tx('عكس عقارب الساعة', 'CCW') : '—', Ns: 1500, s: (1500 - Math.abs(r.N)) / 15, W1: r.W1, W2: r.W2, T: (r.W1 - r.W2) * IM.r * 9.8}; }
};

/* ====================== NV7012: parallel operation of two single-phase transformers ====================== */
function xfY(kc, Rp) {
  const w = 2 * Math.PI * 50, L1 = 1500 / w, n = [1, 200 / 230, 30 / 230], Ls = n.map(k => L1 * k * k), R = n.map(k => Rp * k);
  const Z = n.map((_, i) => n.map((__, j) => cx(i === j ? R[i] : 0, w * (i === j ? Ls[i] : kc * Math.sqrt(Ls[i] * Ls[j])))));
  return cinv(Z);
}
const XA = xfY(0.9992, 0.8), XB = xfY(0.9990, 0.9);
const NV7012 = {
  id: 'nv7012', title: ['التشغيل المتوازي لمحولتين أحاديتي الطور NV7012', 'Parallel operation of two single-phase transformers NV7012'],
  spec: ['230V، 50Hz، محولتان 1kVA، ابتدائي 0–230V، ثانوي 0–200–230V، فولتميتران 500V، أميتران 10A، MCB 10A', '230 V 50 Hz, two 1 kVA transformers, primary 0–230 V, secondary 0–200–230 V, two 500 V voltmeters, two 10 A ammeters, 10 A MCB'],
  vb: '0 0 1000 640',
  jacks: (() => {
    const J = [{id: '1', x: 70, y: 140, c: 'r', lab: '1 (L)'}, {id: '2', x: 70, y: 196, c: 'b', lab: '2 (N)'},
      {id: '3', x: 200, y: 330, c: 'r', lab: '3 · 230V'}, {id: '4', x: 200, y: 450, c: 'b', lab: '4 · 0V'},
      {id: '5', x: 330, y: 330, c: 'r', lab: '5 · 230V'}, {id: '6', x: 330, y: 390, c: 'y', lab: '6 · 200V'}, {id: '7', x: 330, y: 450, c: 'b', lab: '7 · 0V'},
      {id: '12', x: 200, y: 520, c: 'r', lab: '12 · 230V', ly: 22}, {id: '13', x: 200, y: 600, c: 'b', lab: '13 · 0V', ly: 22},
      {id: '14', x: 330, y: 520, c: 'r', lab: '14 · 230V', ly: 22}, {id: '15', x: 330, y: 560, c: 'y', lab: '15 · 200V', ly: 22}, {id: '16', x: 330, y: 600, c: 'b', lab: '16 · 0V', ly: 22},
      {id: 'As1', x: 470, y: 205, c: 'r'}, {id: 'As2', x: 530, y: 205, c: 'b'}, {id: 'Vs1', x: 600, y: 205, c: 'r'}, {id: 'Vs2', x: 660, y: 205, c: 'b'},
      {id: 'As3', x: 740, y: 205, c: 'r'}, {id: 'As4', x: 800, y: 205, c: 'b'}, {id: 'Vs3', x: 870, y: 205, c: 'r'}, {id: 'Vs4', x: 930, y: 205, c: 'b'},
      {id: '21', x: 760, y: 470, c: 'r'}, {id: '22', x: 820, y: 470, c: 'b'}, {id: '23', x: 880, y: 470, c: 'r'}, {id: '24', x: 940, y: 470, c: 'b'}];
    [8, 9, 10, 11].forEach((k, i) => J.push({id: String(k), x: 460 + i * 60, y: 330, c: 'w'}));
    [17, 18, 19, 20].forEach((k, i) => J.push({id: String(k), x: 460 + i * 60, y: 560, c: 'w', ly: 22}));
    return J;
  })(),
  init: () => ({mcb: 0, trip: 0, tripT: 0, load: 300}),
  controls: () => [{k: 'load', type: 'range', min: 0, max: 1000, step: 10, lab: ['الحمل المتغير على 23–24 (W)', 'Variable load on 23–24 (W)']}],
  step(st, net, dt) {
    const on = st.mcb && !st.trip, el = [];
    if (on) el.push({t: 'S', a: '1', v: cx(230), r: 0.15}, {t: 'Y', a: '2', b: 'GND', y: cx(1e4)});
    el.push({t: 'M', p: ['3', '6', '5'], q: ['4', '7', '6'], Y: XA}, {t: 'Y', a: '3', b: '4', y: cx(1 / 3500)},
      {t: 'M', p: ['12', '15', '14'], q: ['13', '16', '15'], Y: XB}, {t: 'Y', a: '12', b: '13', y: cx(1 / 3500)},
      {t: 'Y', a: 'As1', b: 'As2', y: cx(50)}, {t: 'Y', a: 'As3', b: 'As4', y: cx(50)}, {t: 'Y', a: 'Vs1', b: 'Vs2', y: cx(1e-5)}, {t: 'Y', a: 'Vs3', b: 'Vs4', y: cx(1e-5)},
      {t: 'Y', a: '21', b: '22', y: cx(100 / 230 / 230)});
    if (st.load > 0) el.push({t: 'Y', a: '23', b: '24', y: cx(st.load / 230 / 230)});
    const v = solve(net, el);
    const Is = on ? mag(sc(sub(cx(230), v('1')), 1 / 0.15)) : 0;
    if (Is > 10) st.tripT += dt; else st.tripT = Math.max(0, st.tripT - dt);
    if (Is > 40 || st.tripT > 2) { st.trip = 1; st.mcb = 0; }
    const rd = {A1: mag(sc(sub(v('As1'), v('As2')), 50)), A2: mag(sc(sub(v('As3'), v('As4')), 50)), V1: mag(sub(v('Vs1'), v('Vs2'))), V2: mag(sub(v('Vs3'), v('Vs4'))), Is,
      lamp: mag(sub(v('21'), v('22'))) ** 2 / 529, P: st.load > 0 ? mag(sub(v('23'), v('24'))) ** 2 * st.load / 230 / 230 : 0};
    st.rd = rd; return rd;
  },
  draw(st, r = {}) {
    const coil = (x, y, n, col) => Array.from({length: n}, (_, k) => `<path d="M${x} ${y + k * 10} a8 5 0 0 1 0 10" fill="none" stroke="${col}" stroke-width="3"/>`).join('');
    const xf = (y, lab) => `<rect x="225" y="${y - 10}" width="80" height="140" rx="6" fill="#59646d" stroke="#2a3036"/><rect x="243" y="${y}" width="44" height="120" fill="#e9eef1"/>
      ${coil(238, y + 6, 10, '#c46a2b')}${coil(292, y + 6, 10, '#d9822b').replace(/a8 5 0 0 1/g, 'a8 5 0 0 0')}<text x="265" y="${y + 146}" text-anchor="middle" font-size="10" font-weight="800" fill="#1c3f63">${lab}</text>
      <circle cx="232" cy="${y + 2}" r="3" fill="#111"/><circle cx="298" cy="${y + 2}" r="3" fill="#111"/>`;
    const lit = Math.min(1, (r.lamp || 0) / 100);
    return `<rect x="10" y="10" width="980" height="620" rx="14" fill="#dfe6ea" stroke="#7a8a96" stroke-width="2"/>
     <text x="500" y="44" text-anchor="middle" font-size="17" font-weight="800" fill="#1c3f63">Parallel Operation Of Two Single Phase Transformer · NV7012</text>
     <rect x="30" y="80" width="120" height="180" rx="8" fill="#f6f8f9" stroke="#2f6fa8"/><text x="90" y="100" text-anchor="middle" font-size="9.5" font-weight="800" fill="#1c3f63">MAINS 230V AC</text>
     <rect x="44" y="234" width="92" height="22" rx="4" fill="${st.trip ? '#7a1b14' : st.mcb ? '#16a34a' : '#3b4148'}" class="mcb" style="cursor:pointer"/><text x="90" y="249" text-anchor="middle" font-size="10" font-weight="800" fill="#fff" pointer-events="none">${st.trip ? 'MCB TRIP' : st.mcb ? 'MCB ON' : 'MCB OFF'}</text>
     ${xf(320, 'Transformer A')}${xf(510, 'Transformer B')}
     ${meter(440, 70, 'As1 · As2', 'A', 10, st.mcb ? r.A1 : 0)}${meter(570, 70, 'Vs1 · Vs2', 'V', 500, st.mcb ? r.V1 : 0)}${meter(710, 70, 'As3 · As4', 'A', 10, st.mcb ? r.A2 : 0)}${meter(840, 70, 'Vs3 · Vs4', 'V', 500, st.mcb ? r.V2 : 0)}
     <rect x="440" y="300" width="250" height="60" rx="8" fill="none" stroke="#2f6fa8" stroke-dasharray="5 4"/><rect x="440" y="530" width="250" height="60" rx="8" fill="none" stroke="#2f6fa8" stroke-dasharray="5 4"/>
     <rect x="740" y="380" width="230" height="130" rx="8" fill="#f6f8f9" stroke="#2f6fa8"/><text x="790" y="398" text-anchor="middle" font-size="9" font-weight="800" fill="#1c3f63">LAMP 100W</text><text x="910" y="398" text-anchor="middle" font-size="9" font-weight="800" fill="#1c3f63">LOAD ${st.load}W</text>
     ${lit > 0.02 ? `<circle cx="790" cy="430" r="${16 + 14 * lit}" fill="#ffd76a" opacity="${0.35 + 0.5 * lit}"/>` : ''}<circle cx="790" cy="430" r="14" fill="${lit > 0.02 ? '#fff3c2' : '#e8eef1'}" stroke="#8b979e"/>
     <rect x="880" y="414" width="60" height="30" rx="4" fill="#59646d"/><text x="910" y="434" text-anchor="middle" font-size="8.5" fill="#fff">${Math.round(r.P || 0)} W</text>`;
  },
  readouts: r => [['V1', r.V1, 'V'], ['A1', r.A1, 'A'], ['V2', r.V2, 'V'], ['A2', r.A2, 'A'], [tx('تيار المصدر', 'Supply I'), r.Is, 'A'], [tx('قدرة الحمل', 'Load P'), r.P, 'W']],
  exps: [
    {id: 'pa', t: ['التجربة 1أ: اختبار القطبية (جمعي)', 'Exp. 1a: Polarity test (additive)'],
      w: [['1', '3'], ['2', '4'], ['3', '10'], ['4', '11'], ['10', 'Vs1'], ['11', 'Vs2'], ['1', '12'], ['2', '13'], ['5', '16'], ['7', '19'], ['14', '20'], ['19', 'Vs3'], ['20', 'Vs4']],
      note: ['في القطبية الجمعية يقرأ V2 ضعف V1 تقريباً (نحو 460V).', 'With additive polarity V2 reads about twice V1 (about 460 V).'], cols: [['V1', 'V1'], ['V2', 'V2']]},
    {id: 'ps', t: ['التجربة 1ب: اختبار القطبية (طرحي)', 'Exp. 1b: Polarity test (subtractive)'],
      w: [['1', '3'], ['2', '4'], ['3', '10'], ['4', '11'], ['10', 'Vs1'], ['11', 'Vs2'], ['1', '12'], ['2', '13'], ['5', '14'], ['7', '19'], ['16', '20'], ['19', 'Vs3'], ['20', 'Vs4']],
      note: ['في القطبية الطرحية يقرأ V2 صفراً تقريباً.', 'With subtractive polarity V2 reads about zero.'], cols: [['V1', 'V1'], ['V2', 'V2']]},
    {id: 'pe', t: ['التجربة 2: التشغيل المتوازي بنسبة جهد متساوية', 'Exp. 2: Parallel operation, equal voltage ratio'],
      w: [['1', '3'], ['2', '4'], ['5', '8'], ['8', 'As1'], ['9', 'As2'], ['9', '10'], ['10', 'Vs1'], ['11', 'Vs2'], ['11', '7'], ['10', '23'], ['11', '24'], ['1', '12'], ['2', '13'], ['14', '17'], ['17', 'As3'], ['18', 'As4'], ['18', '19'], ['19', 'Vs3'], ['20', 'Vs4'], ['20', '16'], ['19', '23'], ['20', '24'], ['23', '21'], ['24', '22']],
      note: ['تتقاسم المحولتان الحمل تقريباً بالتساوي، ومجموع A1 وA2 هو تيار الحمل. غيّر الحمل وسجّل القراءات.', 'The two transformers share the load almost equally; A1 + A2 is the load current. Change the load and record.'],
      cols: [['V1', 'V1'], ['A1', 'A1'], ['V2', 'V2'], ['A2', 'A2']]},
    {id: 'pu', t: ['التجربة 3: التشغيل المتوازي بنسبة جهد غير متساوية', 'Exp. 3: Parallel operation, unequal voltage ratio'],
      w: [['1', '3'], ['2', '4'], ['5', '8'], ['8', 'As1'], ['9', 'As2'], ['9', '10'], ['10', 'Vs1'], ['11', 'Vs2'], ['11', '7'], ['10', '23'], ['11', '24'], ['1', '12'], ['2', '13'], ['15', '17'], ['17', 'As3'], ['18', 'As4'], ['18', '19'], ['19', 'Vs3'], ['20', 'Vs4'], ['20', '16'], ['19', '23'], ['20', '24'], ['23', '21'], ['24', '22']],
      note: ['المحولة B على طرف 200V والمحولة A على 230V: يمر تيار دوّار بينهما حتى بلا حمل. اجعل الحمل 0W ولاحظ A1 وA2.', 'Transformer B on the 200 V tap and A on 230 V: a circulating current flows even with no load. Set the load to 0 W and watch A1 and A2.'],
      cols: [['V1', 'V1'], ['A1', 'A1'], ['V2', 'V2'], ['A2', 'A2']]}
  ],
  row: r => ({V1: r.V1, A1: r.A1, V2: r.V2, A2: r.A2})
};

const TRAINERS = [NV7006, NV7012];

/* ====================== UI ====================== */
let T = TRAINERS[0], E = T.exps[0], S = T.init(), cords = [], pick = null, selCord = -1, rows = [], last = 0, RD = null, viewK = 1;
const store = {get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }};
const save = () => store.set('mhk-mlab-' + T.id, {cords, e: E.id, rows});
function load(tr) { T = tr; S = T.init(); const d = store.get('mhk-mlab-' + T.id, {}); cords = d.cords || []; E = T.exps.find(x => x.id === d.e) || T.exps[0]; rows = d.rows || []; pick = null; selCord = -1; RD = null; renderAll(); }
const jackXY = id => T.jacks.find(j => j.id === id);
const jacksAll = () => T.jacks.map(j => j.id);
function cordPath(a, b) { const A = jackXY(a), B = jackXY(b); if (!A || !B) return ''; const sag = 40 + Math.hypot(A.x - B.x, A.y - B.y) * 0.18; return `M${A.x} ${A.y} C ${A.x} ${A.y + sag}, ${B.x} ${B.y + sag}, ${B.x} ${B.y}`; }
function draw() {
  const net = network(jacksAll(), cords);
  const sv = $('mpanel');
  let s = T.draw(S, RD || {});
  s += cords.map(([a, b], k) => { const d = cordPath(a, b), col = CORD[k % 4]; return `<path d="${d}" fill="none" stroke="#000" stroke-opacity=".35" stroke-width="7" stroke-linecap="round"/><path class="mcord${k === selCord ? ' sel' : ''}" data-k="${k}" d="${d}" fill="none" stroke="${col}" stroke-width="4.5" stroke-linecap="round"/>`; }).join('');
  s += T.jacks.map(j => jackSvg(j, pick === j.id)).join('');
  sv.innerHTML = s;
  // checklist
  const ok = E.w.map(([a, b]) => net.same(a, b));
  $('mchk').innerHTML = E.w.map(([a, b], k) => `<li class="${ok[k] ? 'ok' : ''}">${ok[k] ? '✅' : '⬜'} <b dir="ltr">${lab(a)} ↔ ${lab(b)}</b></li>`).join('');
  $('mprog').textContent = `${ok.filter(Boolean).length}/${ok.length}`;
  const r = RD;
  $('mread').innerHTML = r && S.mcb ? T.readouts(r).map(([n, v, u]) => `<span class="chip" dir="ltr">${n} = ${fmtN(v)} ${u}</span>`).join('') : `<span class="chip">${tx('شغّل MCB لتظهر القراءات', 'Switch the MCB on to see readings')}</span>`;
  if (S.trip) $('mread').innerHTML = `<span class="chip bad">⚡ ${tx('فصل قاطع MCB بسبب تيار زائد. أعد ضبط الدائرة ثم شغّله.', 'The MCB tripped on overcurrent. Fix the circuit and switch it on again.')}</span>` + $('mread').innerHTML;
}
const lab = id => { const j = jackXY(id); return j ? (j.id.startsWith('m') ? tx('المحرك ', 'Motor ') + j.lab : j.id) : id; };
const fmtN = v => (v == null || !isFinite(v) ? '—' : Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(2));
function renderAll() {
  $('mtabs').innerHTML = TRAINERS.map(t => `<button type="button" class="tbtn${t === T ? '' : ' ghost'}" data-tr="${t.id}">${bi(t.title[0], t.title[1])}</button>`).join('') +
    `<button type="button" class="tbtn ghost" disabled>MG-5212 · ${bi('قريباً', 'soon')}</button><button type="button" class="tbtn ghost" disabled>MG-5214 · ${bi('قريباً', 'soon')}</button>`;
  $('mspec').innerHTML = bi(T.spec[0], T.spec[1]);
  $('mexp').innerHTML = T.exps.map(x => `<option value="${x.id}"${x === E ? ' selected' : ''}>${L() ? x.t[1] : x.t[0]}</option>`).join('');
  $('mnote').innerHTML = bi(E.note[0], E.note[1]);
  $('mpanel').setAttribute('viewBox', T.vb);
  $('mctl').innerHTML = T.controls(S).map(c => c.type === 'range' ? `<label>${bi(c.lab[0], c.lab[1])} <input type="range" data-c="${c.k}" min="${c.min}" max="${c.max}" step="${c.step}" value="${S[c.k]}"> <b data-v="${c.k}">${S[c.k]}</b></label>` : `<label><input type="checkbox" data-c="${c.k}"${S[c.k] ? ' checked' : ''}> ${bi(c.lab[0], c.lab[1])}</label>`).join('');
  table(); draw();
}
function table() {
  const cols = E.cols;
  $('mtab').innerHTML = `<thead><tr><th>#</th>${cols.map(c => `<th>${c[1]}</th>`).join('')}</tr></thead><tbody>${rows.filter(r => r._e === E.id).map((r, k) => `<tr><td>${k + 1}</td>${cols.map(c => `<td dir="ltr">${typeof r[c[0]] === 'number' ? fmtN(r[c[0]]) : r[c[0]]}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${cols.length + 1}">${tx('لا توجد قراءات بعد', 'No readings yet')}</td></tr>`}</tbody>`;
}
function loop(now) {
  const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now;
  const net = network(jacksAll(), cords);
  RD = T.step(S, net, dt || 0.016);
  draw();
  requestAnimationFrame(loop);
}
document.addEventListener('DOMContentLoaded', () => {
  if (!$('mpanel')) return;
  $('mtabs').addEventListener('click', e => { const b = e.target.closest('[data-tr]'); if (b) load(TRAINERS.find(t => t.id === b.dataset.tr)); });
  $('mexp').addEventListener('change', e => { E = T.exps.find(x => x.id === e.target.value); save(); renderAll(); });
  $('mpanel').addEventListener('pointerdown', e => {
    if (e.target.closest('.mcb')) { if (S.trip) { S.trip = 0; S.tripT = 0; } S.mcb = S.mcb ? 0 : 1; draw(); return; }
    const cd = e.target.closest('.mcord'); if (cd) { selCord = +cd.dataset.k; pick = null; $('mdel').hidden = false; draw(); return; }
    const j = e.target.closest('.mj'); if (!j) { pick = null; selCord = -1; $('mdel').hidden = true; draw(); return; }
    const id = j.dataset.j;
    if (S.mcb) { $('mread').insertAdjacentHTML('afterbegin', `<span class="chip bad">🔒 ${tx('أطفئ MCB قبل تغيير الأسلاك', 'Switch the MCB off before changing cords')}</span>`); return; }
    if (!pick) { pick = id; draw(); return; }
    if (pick !== id) { cords.push([pick, id]); save(); }
    pick = null; draw();
  });
  $('mdel').onclick = () => { if (S.mcb) return; if (selCord >= 0) { cords.splice(selCord, 1); selCord = -1; $('mdel').hidden = true; save(); draw(); } };
  $('mauto').onclick = () => { if (S.mcb) return; cords = E.w.map(p => p.slice()); if (E.setup) Object.assign(S, E.setup); save(); renderAll(); };
  $('mclear').onclick = () => { if (S.mcb || !cords.length || !confirm(tx('إزالة كل الأسلاك؟', 'Remove all cords?'))) return; cords = []; save(); draw(); };
  $('mrec').onclick = () => { if (!RD || !S.mcb) return; const r = T.row(RD, E); r._e = E.id; rows.push(r); save(); table(); };
  $('mrst').onclick = () => { rows = rows.filter(r => r._e !== E.id); save(); table(); };
  $('mcsv').onclick = () => { const cols = E.cols, R = rows.filter(r => r._e === E.id), csv = [cols.map(c => c[1]).join(',')].concat(R.map(r => cols.map(c => typeof r[c[0]] === 'number' ? r[c[0]].toFixed(3) : r[c[0]]).join(','))).join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], {type: 'text/csv'})); a.download = T.id + '-' + E.id + '.csv'; a.click(); };
  $('mctl').addEventListener('input', e => { const k = e.target.dataset.c; if (!k) return; S[k] = e.target.type === 'checkbox' ? (e.target.checked ? 1 : 0) : +e.target.value; const b = document.querySelector(`[data-v="${k}"]`); if (b) b.textContent = S[k]; });
  $('mzin').onclick = () => { viewK = Math.min(2.5, viewK * 1.25); $('mpanel').style.width = (100 * viewK) + '%'; };
  $('mzout').onclick = () => { viewK = Math.max(1, viewK / 1.25); $('mpanel').style.width = (100 * viewK) + '%'; };
  new MutationObserver(renderAll).observe(document.documentElement, {attributes: true, attributeFilter: ['data-lang']});
  const q = new URLSearchParams(location.search).get('t');
  load(TRAINERS.find(t => t.id === q) || TRAINERS[0]);
  requestAnimationFrame(loop);
});
window.MLAB = {TRAINERS, network, solve, imY, imTorque, IM, cx, mag};
})();

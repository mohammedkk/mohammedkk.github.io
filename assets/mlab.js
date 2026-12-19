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
  jacks.forEach(j => { if (typeof j === 'string') { f(j); return; } const x = f(j.id); if (j.n) { const y = f(j.n); if (x !== y) par[x] = y; } }); f('GND');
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
const jackCol = {r: '#d8263a', b: '#1a1a1a', y: '#e3b505', u: '#2160d8', g: '#16a37a', w: '#f2f2f2'};
function jackSvg(j, hot) {
  const r = j.r || 15, c = jackCol[j.c || 'b'];
  return `<g class="mj" data-j="${j.id}"><circle cx="${j.x}" cy="${j.y}" r="${r + 9}" fill="transparent"/><circle cx="${j.x}" cy="${j.y}" r="${r}" fill="${c}" stroke="#0b0b0b" stroke-width="1.6"/><circle cx="${j.x}" cy="${j.y}" r="${r * .56}" fill="#cfd4d8" stroke="#6b7279" stroke-width="1.2"/><circle cx="${j.x}" cy="${j.y}" r="${r * .3}" fill="#161616"/>
   ${hot ? `<circle cx="${j.x}" cy="${j.y}" r="${r + 7}" fill="none" stroke="#18c8ff" stroke-width="4"/>` : ''}${j.lab ? `<text x="${j.x + (j.lx || 0)}" y="${j.y + (j.ly ?? -24)}" font-size="${j.fs || 17}" font-weight="700" text-anchor="middle" fill="${j.tc || '#1d2b45'}">${j.lab}</text>` : ''}</g>`;
}
/* square analogue panel meter, as on the Nvis trainers */
function meterSq(x, y, w, h, unit, max, val) {
  const cxp = x + w / 2, R = Math.min(w * .38, h * .5), cyp = y + h * .8, f = val == null ? 0 : Math.max(-.05, Math.min(1.05, val / max)), A0 = -48, A1 = 48;
  let t = '';
  for (let k = 0; k <= 20; k++) { const a = (A0 + (A1 - A0) * k / 20) * Math.PI / 180, big = k % 5 === 0, r1 = R - (big ? 13 : 7);
    t += `<line x1="${cxp + r1 * Math.sin(a)}" y1="${cyp - r1 * Math.cos(a)}" x2="${cxp + R * Math.sin(a)}" y2="${cyp - R * Math.cos(a)}" stroke="#1a1a1a" stroke-width="${big ? 2.2 : 1.1}"/>`;
    if (k % 10 === 0) t += `<text x="${cxp + (R + 13) * Math.sin(a)}" y="${cyp - (R + 13) * Math.cos(a) + 4}" font-size="${Math.round(w * .085)}" text-anchor="middle" fill="#1a1a1a">${+(max * k / 20).toPrecision(3)}</text>`; }
  const a = (A0 + (A1 - A0) * f) * Math.PI / 180, ar = (d) => d * Math.PI / 180;
  return `<g><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5" fill="#26292d" stroke="#0a0a0a" stroke-width="2"/><rect x="${x + w * .06}" y="${y + h * .06}" width="${w * .88}" height="${h * .88}" rx="3" fill="#fbfaf3"/>
   <path d="M${cxp + R * Math.sin(ar(A0))} ${cyp - R * Math.cos(ar(A0))} A${R} ${R} 0 0 1 ${cxp + R * Math.sin(ar(A1))} ${cyp - R * Math.cos(ar(A1))}" fill="none" stroke="#1a1a1a" stroke-width="1.6"/>${t}
   <text x="${cxp}" y="${cyp - R * .22}" font-size="${Math.round(w * .15)}" font-weight="700" text-anchor="middle" fill="#1a1a1a">${unit}</text>
   <line x1="${cxp}" y1="${cyp}" x2="${cxp + (R - 4) * Math.sin(a)}" y2="${cyp - (R - 4) * Math.cos(a)}" stroke="#c4161c" stroke-width="2.6"/><circle cx="${cxp}" cy="${cyp}" r="${w * .04}" fill="#2b2b2b"/>
   <rect x="${x + w * .06}" y="${cyp + 6}" width="${w * .88}" height="${y + h * .94 - cyp - 6}" fill="#e9e7de"/></g>`;
}
/* digital panel meter with red LED digits, as fitted on the NV7006 in the lab */
function meterDig(x, y, w, title, model, unit, val, dec) {
  const h = w, on = val != null && isFinite(val), txt = on ? (Math.abs(val) >= 1000 ? val.toFixed(0) : val.toFixed(dec)) : '';
  return `<g><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="7" fill="#141618" stroke="#000" stroke-width="2"/>
   <text x="${x + w * .07}" y="${y + h * .12}" font-size="${w * (title.length > 14 ? .045 : .055)}" fill="#e8e8e8">${title}</text><text x="${x + w * .93}" y="${y + h * .12}" font-size="${w * .045}" text-anchor="end" fill="#e8e8e8">${model}</text>
   <rect x="${x + w * .08}" y="${y + h * .2}" width="${w * .84}" height="${h * .3}" rx="3" fill="#2a0606" stroke="#3b0b0b"/>
   <text x="${x + w * .88}" y="${y + h * .435}" font-size="${h * .23}" text-anchor="end" fill="#4a0d0d" font-family="ui-monospace,Consolas,monospace" font-weight="700" letter-spacing="2">${on ? txt.replace(/[0-9-]/g, '8') : '8888'}</text>
   ${on ? `<text x="${x + w * .88}" y="${y + h * .435}" font-size="${h * .23}" text-anchor="end" fill="#ff2a1f" font-family="ui-monospace,Consolas,monospace" font-weight="700" letter-spacing="2" style="filter:drop-shadow(0 0 3px #ff2a1f)">${txt}</text>` : ''}
   <text x="${x + w * .72}" y="${y + h * .6}" font-size="${w * .06}" text-anchor="middle" fill="#e8e8e8">${unit}</text>
   <path d="M${x + w * .06} ${y + h * .86} C ${x + w * .35} ${y + h * .66}, ${x + w * .6} ${y + h * .9}, ${x + w * .94} ${y + h * .7}" fill="none" stroke="#21a35a" stroke-width="${w * .05}" stroke-linecap="round"/>
   <path d="M${x + w * .06} ${y + h * .9} C ${x + w * .35} ${y + h * .72}, ${x + w * .6} ${y + h * .95}, ${x + w * .94} ${y + h * .76}" fill="none" stroke="#e8e8e8" stroke-width="${w * .012}"/>
   <text x="${x + w * .55}" y="${y + h * .95}" font-size="${w * .05}" text-anchor="middle" font-style="italic" fill="#e8e8e8">Nvis Technologies Pvt. Ltd.</text></g>`;
}
/* winding symbol between two points: straight leads with loops in the middle */
function coil(x1, y1, x2, y2, n, col, sw) {
  const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L, nx = -uy, ny = ux, a = L * .3, b = L * .7, st = (b - a) / n, rr = st * .75;
  let d = `M${x1} ${y1} L${x1 + ux * a} ${y1 + uy * a}`;
  for (let k = 0; k < n; k++) { const s0 = a + k * st, s1 = s0 + st; d += ` C ${x1 + ux * s0 + nx * rr} ${y1 + uy * s0 + ny * rr}, ${x1 + ux * s1 + nx * rr} ${y1 + uy * s1 + ny * rr}, ${x1 + ux * s1} ${y1 + uy * s1}`; }
  return `<path d="${d} L${x2} ${y2}" fill="none" stroke="${col}" stroke-width="${sw}"/>`;
}
const ln = (pts, col, sw) => `<polyline points="${pts.map(p => p.join(',')).join(' ')}" fill="none" stroke="${col}" stroke-width="${sw}" stroke-linejoin="round"/>`;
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
  vb: '0 0 1900 1370',
  /* layout traced from the panel drawing in the NV7006 manual (Experiment 1) and the trainer photo */
  jacks: (() => {
    const J = [{id: 'R', x: 225, y: 573, c: 'r'}, {id: 'Y', x: 80, y: 900, c: 'y'}, {id: 'B', x: 368, y: 900, c: 'u'},
      {id: 'V1', x: 445, y: 470, c: 'r', lab: 'V1', lx: -34, ly: 6}, {id: 'V2', x: 507, y: 470, c: 'b', lab: 'V2', lx: 34, ly: 6},
      {id: 'A1', x: 817, y: 470, c: 'r', lab: 'A1', lx: -34, ly: 6}, {id: 'A2', x: 879, y: 470, c: 'r', lab: 'A2', lx: 34, ly: 6},
      {id: 'W1', x: 407, y: 1055, c: 'r', lab: 'W1', ly: -28}, {id: 'W2', x: 537, y: 1055, c: 'r', lab: 'W2', ly: -28}, {id: 'W3', x: 537, y: 1140, c: 'b', lab: 'W3', ly: -28},
      {id: 'W4', x: 783, y: 1055, c: 'r', lab: 'W4', ly: -28}, {id: 'W5', x: 912, y: 1055, c: 'r', lab: 'W5', ly: -28}, {id: 'W6', x: 912, y: 1140, c: 'b', lab: 'W6', ly: -28},
      {id: 'mR', x: 1712, y: 748, c: 'r', lab: 'R', ly: -22, r: 13}, {id: 'mY', x: 1757, y: 748, c: 'y', lab: 'Y', ly: -22, r: 13}, {id: 'mB', x: 1802, y: 748, c: 'u', lab: 'B', ly: -22, r: 13}];
    const C = {'1': [[437, 538], [437, 585], [437, 632], 'r'], '2': [[437, 820], [437, 867], [437, 915], 'b'], '3': [[522, 538], [522, 585], 'r'], '4': [[626, 540], [626, 587], 'r'],
      '5': [[707, 540], [707, 587], 'r'], '6': [[837, 540], [837, 587], 'r'], '7': [[785, 705], [835, 705], [785, 752], [835, 752], 'b'], '8': [[708, 857], [708, 907], 'r'], '9': [[838, 857], [838, 907], 'r'],
      '10': [[1071, 530], [1041, 572], [1101, 572], [1071, 614], 'r'], '11': [[922, 820], [892, 860], [952, 860], [922, 900], 'y'], '12': [[1217, 820], [1187, 860], [1247, 860], [1217, 900], 'u']};
    Object.entries(C).forEach(([n, a]) => { const col = a.pop(); a.forEach(([x, y], k) => J.push({id: n + 'abcd'[k], n, x, y, c: col, r: 14})); });
    return J;
  })(),
  init: () => ({mcb: 0, trip: 0, tripT: 0, varPct: 100, t1: 0, t2: 0, lock: 0, w: 0, ang: 0, tacho: 0}),
  controls: st => [
    {k: 'varPct', type: 'range', min: 0, max: 100, step: 1, lab: ['المتغيّر الثلاثي (Variac) %', 'Three-phase variac %']},
    {k: 't1', type: 'range', min: 0, max: 100, step: 1, lab: ['لولب الميزان W1 (اليسار) %', 'Screw of balance W1 (left) %']},
    {k: 't2', type: 'range', min: 0, max: 100, step: 1, lab: ['لولب الميزان W2 (اليمين) %', 'Screw of balance W2 (right) %']},
    {k: 'lock', type: 'check', lab: ['قفل الدوّار', 'Block the rotor']}],
  step(st, net, dt) {
    const ws = 2 * Math.PI * IM.f / (IM.poles / 2), on = st.mcb && !st.trip, k = st.varPct / 100, Vp = 415 / Math.sqrt(3) * k;
    const base = [];
    if (on) [['R', 0], ['Y', -120], ['B', 120]].forEach(([j, a]) => base.push({t: 'S', a: j, v: pol(Vp, a), r: 0.4}));
    base.push({t: 'Y', a: 'V1', b: 'V2', y: cx(1e-5)}, {t: 'Y', a: 'A1', b: 'A2', y: cx(20)}, {t: 'Y', a: 'W1', b: 'W2', y: cx(50)}, {t: 'Y', a: 'W1', b: 'W3', y: cx(1e-5)}, {t: 'Y', a: 'W4', b: 'W5', y: cx(50)}, {t: 'Y', a: 'W4', b: 'W6', y: cx(1e-5)});
    /* belt brake: each screw sets the pull of its own spring balance; while the pulley turns the belt slips,
       so the tight-side / slack-side ratio is e^(μθ) (μ = 0.3, θ = π), and the two balances share the change equally */
    const belt = () => { const N1 = 0.3 + 12 * st.t1 / 100, N2 = 0.3 + 12 * st.t2 / 100, k = Math.exp(0.3 * Math.PI), fwd = (st.w || 0) >= 0;
      const Nt = fwd ? N1 : N2, Ns = fwd ? N2 : N1; let d = (k * Ns - Nt) / (1 + k), Wt = Nt + d, Ws = Ns - d; if (Ws < 0) { Wt = Nt + Ns; Ws = 0; }
      const Tb = Math.max(0, Wt - Ws) * 9.81 * IM.r, moving = Math.abs(st.w || 0) > 0.5;
      return {Tb, W1: moving ? (fwd ? Wt : Ws) : N1, W2: moving ? (fwd ? Ws : Wt) : N2}; };
    let B = belt(), Tb = B.Tb;
    let out = null; const sub_ = 4;
    for (let i = 0; i < sub_; i++) {
      let s1 = (ws - st.w) / ws, s2 = (ws + st.w) / ws; if (Math.abs(s1) < 1e-4) s1 = 1e-4 * (s1 < 0 ? -1 : 1);
      const el = base.concat([{t: 'M', p: ['mR', 'mY', 'mB'], q: ['GND', 'GND', 'GND'], Y: imY(s1, s2)}]), v = solve(net, el);
      const tq = imTorque(v('mR'), v('mY'), v('mB'), s1, s2, ws);
      B = belt(); Tb = B.Tb; const Tload = IM.Tf + Tb;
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
      N: st.w * 60 / (2 * Math.PI), T: out.T, Tb: Math.abs(B.W1 - B.W2) * 9.81 * IM.r, W1: B.W1, W2: B.W2, imax};
    st.rd = rd; return rd;
  },
  draw(st, rd) {
    const r = rd || {}, L = '#1c1c1c', on = st.mcb && !st.trip, T = (x, y, t, fs = 17, a = 'middle', w = 600) => `<text x="${x}" y="${y}" font-size="${fs}" text-anchor="${a}" font-weight="${w}" fill="#1d2b45">${t}</text>`;
    let s = `<defs><linearGradient id="pg6" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ece9dc"/><stop offset="1" stop-color="#e0dccb"/></linearGradient></defs>
     <rect x="20" y="28" width="1290" height="1262" rx="10" fill="url(#pg6)" stroke="#a9a593" stroke-width="5"/>${[[50, 60], [1280, 60], [50, 690], [1280, 690], [665, 1260], [50, 1260], [1280, 1260]].map(([a, b]) => `<circle cx="${a}" cy="${b}" r="8" fill="#b9b6a8" stroke="#7d7a6c"/>`).join('')}
     ${[210, 508, 952].map(y => `<line x1="20" y1="${y}" x2="1310" y2="${y}" stroke="${L}" stroke-width="5"/>`).join('')}
     ${[['R', 180, '#ff3b30', '#6e2622'], ['Y', 245, '#ffb000', '#6b5214'], ['B', 308, '#2f7bff', '#1d3566']].map(([n, x, c1, c0]) => `${on ? `<circle cx="${x}" cy="150" r="34" fill="${c1}" opacity=".35"/>` : ''}<circle cx="${x}" cy="150" r="27" fill="#3a3a3a"/><circle cx="${x}" cy="150" r="21" fill="${on ? c1 : c0}" stroke="#111" stroke-width="2"/><circle cx="${x - 7}" cy="143" r="6" fill="#fff" opacity=".35"/>${T(x, 200, n, 15)}`).join('')}
     <path d="M445 60 L1000 60 L1050 112 L1150 112 L1150 122 L445 122 Z" fill="#3fb6b0"/><path d="M445 60 L1000 60 L1040 104 L445 104 Z" fill="#ffffff" opacity=".18"/>
     <ellipse cx="510" cy="88" rx="44" ry="20" fill="#2a8f8a" stroke="#d8f0c8" stroke-width="3"/><text x="510" y="94" font-size="16" text-anchor="middle" font-style="italic" fill="#fff">nvis</text>
     <text x="745" y="100" font-size="31" text-anchor="middle" font-style="italic" fill="#fff" font-family="Georgia,serif">Nvis Technologies Pvt. Ltd.</text><text x="1085" y="98" font-size="32" text-anchor="middle" fill="#1f2b3c">Nvis 7006</text>
     ${T(780, 178, 'Three Phase Induction Motor Trainer', 34, 'middle', 500)}
     ${[['Designed by', 338, 18, 120], ['Mohammed Hamzah Khudhur', 368, 20, 290]].map(([t, y, fs, tl]) => `<text x="1122" y="${y + 1.4}" font-size="${fs}" textLength="${tl}" lengthAdjust="spacingAndGlyphs" text-anchor="middle" font-weight="700" fill="#ffffff" opacity=".75" font-family="Georgia,serif" font-style="italic">${t}</text><text x="1122" y="${y}" font-size="${fs}" textLength="${tl}" lengthAdjust="spacingAndGlyphs" text-anchor="middle" font-weight="700" fill="#b3ad96" opacity=".8" font-family="Georgia,serif" font-style="italic">${t}</text>`).join('')}
     <g class="mcb" style="cursor:pointer"><rect x="150" y="300" width="190" height="118" rx="4" fill="#f5f5f3" stroke="#9a9a94" stroke-width="2"/><rect x="150" y="300" width="190" height="20" fill="#e6e6e2"/>
       <text x="168" y="315" font-size="11" fill="#b01c1c" font-weight="800">HAVELLS</text>${[0, 1, 2, 3].map(k => `<line x1="${150 + k * 47.5}" y1="300" x2="${150 + k * 47.5}" y2="418" stroke="#c9c9c3"/><rect x="${160 + k * 47.5}" y="${on ? 330 : 372}" width="28" height="30" rx="3" fill="${k === 3 ? (st.trip ? '#9a1d14' : '#d6332b') : st.trip ? '#9a1d14' : '#1d1d1d'}"/>`).join('')}
       <rect x="150" y="${on ? 352 : 382}" width="190" height="10" fill="#2a2a2a" opacity=".85"/><text x="320" y="410" font-size="10" fill="#777">10A</text></g>
     ${T(245, 450, 'Mains', 17)}${T(245, 290, st.trip ? 'TRIP' : on ? 'ON' : 'OFF', 15, 'middle', 800)}
     ${meterDig(395, 262, 170, 'AC Voltmeter', 'Nvis 7077', 'Volt', on ? r.V : null, 0)}${meterDig(767, 262, 170, 'AC Ammeter', 'NV7079', 'Amp', on ? r.I : null, 2)}
     ${T(125, 670, 'Three Phase', 15, 'middle', 500)}${T(125, 690, 'Output', 15, 'middle', 500)}${T(200, 578, 'R', 15)}${T(80, 870, 'Y', 15)}${T(368, 868, 'B', 15)}
     ${coil(225, 790, 225, 588, 6, L, 4)}${coil(225, 790, 92, 893, 6, L, 4)}${coil(225, 790, 356, 893, 6, L, 4)}
     ${ln([[437, 538], [437, 632]], L, 4)}${ln([[437, 632], [437, 710]], L, 4)}<circle cx="437" cy="728" r="18" fill="#fff" stroke="${L}" stroke-width="3.5"/>${T(437, 734, 'V', 17, 'middle', 700)}${ln([[437, 746], [437, 915]], L, 4)}
     ${T(470, 545, '1', 16)}${T(470, 922, '2', 16)}${T(522, 622, '3', 16)}${T(626, 622, '4', 16)}${T(707, 622, '5', 16)}${T(837, 622, '6', 16)}${T(862, 735, '7', 16)}${T(708, 945, '8', 16)}${T(838, 945, '9', 16)}${T(1018, 578, '10', 16)}${T(922, 945, '11', 16)}${T(1217, 945, '12', 16)}
     ${ln([[522, 538], [522, 585]], L, 4)}${ln([[522, 540], [557, 540]], L, 4)}<circle cx="575" cy="540" r="18" fill="#fff" stroke="${L}" stroke-width="3.5"/>${T(575, 546, 'A', 17, 'middle', 700)}${ln([[593, 540], [626, 540], [626, 587]], L, 4)}
     ${ln([[707, 540], [707, 587]], L, 4)}${ln([[837, 540], [837, 587]], L, 4)}${coil(707, 540, 837, 540, 5, L, 4)}${ln([[808, 548], [808, 866]], L, 3)}
     ${ln([[785, 705], [835, 705]], L, 4)}${ln([[785, 752], [835, 752]], L, 4)}${ln([[785, 705], [785, 752]], L, 4)}
     ${ln([[708, 857], [708, 907]], L, 4)}${ln([[838, 857], [838, 907]], L, 4)}${coil(708, 907, 838, 907, 5, L, 4)}${coil(738, 880, 808, 880, 3, L, 3)}
     ${[[1071, 572], [922, 860], [1217, 860]].map(([x, y]) => ln([[x - 30, y], [x + 30, y]], L, 4) + ln([[x, y - 42], [x, y + 42]], L, 4)).join('')}
     ${coil(1071, 772, 1071, 614, 5, L, 4)}${coil(1071, 772, 952, 860, 5, L, 4)}${coil(1071, 772, 1187, 860, 5, L, 4)}${T(1015, 745, 'Stator', 16, 'middle', 500)}
     <circle cx="1200" cy="678" r="40" fill="none" stroke="${L}" stroke-width="3"/>${[0, 1, 2, 3, 4, 5, 6, 7].map(k => `<circle cx="${1200 + 28 * Math.cos(k * Math.PI / 4)}" cy="${678 + 28 * Math.sin(k * Math.PI / 4)}" r="7" fill="none" stroke="${L}" stroke-width="2.5"/>`).join('')}<circle cx="1200" cy="678" r="12" fill="none" stroke="${L}" stroke-width="2.5"/>${T(1200, 610, 'Rotor', 16, 'middle', 500)}
     ${meterDig(140, 990, 210, '1φ Watt Meter', 'NV7072', 'Watt', on ? r.WA : null, 1)}${T(372, 1214, 'W<tspan font-size="12">A</tspan>', 18)}${meterDig(980, 990, 210, '1φ Watt Meter', 'Nvis 7072', 'Watt', on ? r.WB : null, 1)}${T(962, 1214, 'W<tspan font-size="12">B</tspan>', 18)}
     ${[0, 376].map(o => coil(407 + o, 1055, 537 + o, 1055, 5, L, 4) + ln([[427 + o, 1055], [427 + o, 1140], [452 + o, 1140]], L, 4) + coil(452 + o, 1140, 537 + o, 1140, 5, L, 4) + T(472 + o, 1030, 'CC', 15, 'middle', 500) + T(482 + o, 1115, 'PC', 15, 'middle', 500)).join('')}`;
    // motor on its stand with the belt brake and two spring balances, as in the trainer photo
    const w = st.w || 0, rpm = Math.abs(w * 60 / (2 * Math.PI)), ang = (st.ang || 0) * 180 / Math.PI, F = (st.t1 + st.t2) / 200, kg1 = r.W1 ?? .3, kg2 = r.W2 ?? .3;
    s += `<rect x="1420" y="250" width="34" height="1010" fill="#e3e0cc" stroke="#a6a28c" stroke-width="2"/><rect x="1826" y="250" width="34" height="1010" fill="#e3e0cc" stroke="#a6a28c" stroke-width="2"/>
     <rect x="1400" y="300" width="480" height="42" fill="#e3e0cc" stroke="#a6a28c" stroke-width="2"/><rect x="1390" y="1222" width="500" height="40" fill="#dcd8c2" stroke="#a6a28c" stroke-width="2"/>
     <rect x="1452" y="1180" width="376" height="42" fill="#e3e0cc" stroke="#a6a28c"/>
     ${[[1560, kg1, 'W1'], [1720, kg2, 'W2']].map(([x, kg, n]) => { const ext = 40 * Math.min(1, kg / 13), tt = n === 'W1' ? st.t1 : st.t2; return `<line x1="${x}" y1="${250 - tt * .6}" x2="${x}" y2="390" stroke="#a8aaa6" stroke-width="7"/>${[0, 1, 2, 3, 4, 5, 6, 7, 8].map(q => `<line x1="${x - 5}" y1="${300 + q * 10}" x2="${x + 5}" y2="${305 + q * 10}" stroke="#7d8287" stroke-width="2"/>`).join('')}
       <g transform="rotate(${tt * 3.6} ${x} ${244 - tt * .6})"><rect x="${x - 38}" y="${238 - tt * .6}" width="76" height="13" rx="4" fill="#8e9398" stroke="#555"/><circle cx="${x - 38}" cy="${244 - tt * .6}" r="7" fill="#555"/><circle cx="${x + 38}" cy="${244 - tt * .6}" r="7" fill="#555"/></g>
       <rect x="${x - 15}" y="390" width="30" height="${200 + ext}" rx="6" fill="#17191b" stroke="#000"/><text x="${x + 5}" y="${470}" font-size="11" fill="#ddd" transform="rotate(90 ${x + 5} 470)">SUPER SAMSON · SALTER</text><rect x="${x - 10}" y="${420 + ext * .5}" width="20" height="60" fill="#e7e7e0"/><line x1="${x - 10}" y1="${450 + ext * .5}" x2="${x + 10}" y2="${450 + ext * .5}" stroke="#d11" stroke-width="3"/>
       <path d="M${x} ${590 + ext} q0 22 -12 26" fill="none" stroke="#222" stroke-width="4"/>
       <rect x="${x - 76}" y="16" width="152" height="122" rx="10" fill="#fff8da" stroke="#a5852a" stroke-width="3"/><text x="${x}" y="50" font-size="24" font-weight="700" text-anchor="middle" fill="#333">${n} (kg)</text><text x="${x}" y="110" font-size="50" font-weight="800" text-anchor="middle" fill="#1d1d1d" font-family="ui-monospace,Consolas,monospace">${kg.toFixed(2)}</text>`; }).join('')}
     <rect x="1652" y="770" width="200" height="190" rx="34" fill="#e9e5d2" stroke="#a29d86" stroke-width="3"/>${[0, 1, 2, 3, 4, 5].map(k => `<line x1="${1672 + k * 30}" y1="786" x2="${1672 + k * 30}" y2="944" stroke="#cfcab3" stroke-width="7"/>`).join('')}
     <rect x="1690" y="718" width="134" height="58" rx="6" fill="#efebd9" stroke="#a29d86" stroke-width="2"/>
     <path d="M1555 ${616 + 40 * Math.min(1, kg1 / 14)} L1553 870 A88 88 0 0 0 1727 870 L1725 ${616 + 40 * Math.min(1, kg2 / 14)}" fill="none" stroke="#1f6b45" stroke-width="${26 + F * 4}" stroke-opacity=".92"/>
     <g transform="rotate(${ang} 1640 870)"><circle cx="1640" cy="870" r="84" fill="#c7ccd0" stroke="#6b7277" stroke-width="5"/><circle cx="1640" cy="870" r="70" fill="#d9dde0" stroke="#9aa1a6" stroke-width="2"/><circle cx="1640" cy="870" r="30" fill="#7d8489" stroke="#4d5358" stroke-width="3"/>${[0, 120, 240].map(a => `<line x1="1640" y1="870" x2="${1640 + 52 * Math.cos(a * Math.PI / 180)}" y2="${870 + 52 * Math.sin(a * Math.PI / 180)}" stroke="#7d8489" stroke-width="6"/>`).join('')}<circle cx="1640" cy="870" r="16" fill="#62696e"/><rect x="1690" y="862" width="20" height="16" fill="#2b2f33"/></g>
     ${st.lock ? `<rect x="1600" y="955" width="80" height="34" rx="5" fill="#ffd166" stroke="#7a5a00"/><text x="1640" y="978" font-size="16" font-weight="800" text-anchor="middle" fill="#3b2a00">LOCK</text>` : ''}
     <rect x="1450" y="1040" width="230" height="120" rx="14" fill="#2c3136" stroke="#111" stroke-width="2"/><rect x="1466" y="1060" width="198" height="62" rx="5" fill="#a9c9a3"/><text x="1655" y="1106" font-size="40" font-weight="800" text-anchor="end" fill="#18301a" font-family="ui-monospace,monospace">${Math.round(rpm)}</text>
     <text x="1565" y="1145" font-size="15" text-anchor="middle" fill="#dfe6ea">TACHOMETER · RPM ${w > 1 ? '↻' : w < -1 ? '↺' : ''}</text>
     <text x="1640" y="1018" font-size="15" text-anchor="middle" fill="#333">r = ${IM.r} m · T = ${(r.Tb || 0).toFixed(2)} N·m</text>`;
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
      setup: {varPct: 0, lock: 1, t1: 0, t2: 0},
      note: ['اقفل الدوار، وابدأ المتغيّر من الصفر ثم ارفعه ببطء حتى يصل التيار إلى 2.1A. الجهد الكامل مع دوار مقفل يفصل MCB.', 'Block the rotor, start the variac at zero and raise it slowly until the current reaches 2.1 A. Full voltage with a blocked rotor trips the MCB.'],
      cols: [['V', 'Vsc'], ['I', 'Isc'], ['WA', 'WA'], ['WB', 'WB'], ['W', 'Wsc'], ['pf', 'cosφsc']]},
    {id: 'slip', t: ['التجربة 4: قياس الانزلاق', 'Exp. 4: Measuring slip'],
      w: [['R', '1'], ['B', '2'], ['Y', 'mY'], ['1', '3'], ['2', '12'], ['4', '10'], ['10', 'mR'], ['12', 'mB'], ['V1', '1'], ['V2', '2'], ['A1', '3'], ['A2', '4']],
      note: ['Ns = 120f/P = 120×50/4 = 1500 rpm، و S% = (Ns − Nr)/Ns × 100.', 'Ns = 120f/P = 120×50/4 = 1500 rpm, and S% = (Ns − Nr)/Ns × 100.'],
      cols: [['N', 'Nr (rpm)'], ['Ns', 'Ns'], ['s', 'S %']]},
    {id: 'st', t: ['التجربة 5: خواص السرعة والعزم', 'Exp. 5: Speed–torque characteristics'],
      w: [['R', '1'], ['B', '2'], ['Y', 'mY'], ['1', '3'], ['2', '12'], ['4', '10'], ['10', 'mR'], ['12', 'mB'], ['V1', '1'], ['V2', '2'], ['A1', '3'], ['A2', '4']],
      note: ['شدّ لولبي الميزانين W1 وW2 تدريجياً، كل لولب يشدّ جهته فقط، وسجّل W1 وW2 والسرعة في كل خطوة. T = (W1 − W2) × r × 9.8. لا تتجاوز 2.1A.', 'Tighten the screws of balances W1 and W2 step by step (each screw pulls its own side) and record W1, W2 and the speed. T = (W1 − W2) × r × 9.8. Do not exceed 2.1 A.'],
      cols: [['W1', 'W1 (kg)'], ['W2', 'W2 (kg)'], ['N', 'N (rpm)'], ['T', 'T (N·m)'], ['I', 'I (A)']]}
  ],
  row(r, e) { const W = r.WA + r.WB, pf = r.V * r.I > 1e-6 ? W / (Math.sqrt(3) * r.V * r.I) : 0;
    return {V: r.V, I: r.I, WA: r.WA, WB: r.WB, W, pf, N: Math.abs(r.N), dir: r.N > 1 ? tx('مع عقارب الساعة', 'CW') : r.N < -1 ? tx('عكس عقارب الساعة', 'CCW') : '—', Ns: 1500, s: (1500 - Math.abs(r.N)) / 15, W1: r.W1, W2: r.W2, T: Math.abs(r.W1 - r.W2) * IM.r * 9.8}; }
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
  vb: '200 0 1645 1290',
  /* layout traced from Figure 17 of the NV7012 manual */
  jacks: (() => {
    const J = [['As1', 594, 'r'], ['As2', 679, 'b'], ['Vs1', 917, 'r'], ['Vs2', 1002, 'b'], ['As3', 1205, 'r'], ['As4', 1291, 'b'], ['Vs3', 1521, 'r'], ['Vs4', 1607, 'b']].map(([id, x, c]) => ({id, x, y: 459, c, lab: id, ly: 44, tc: '#f2f4f6'}));
    const C = {'1': [[314, 640], [314, 690], [314, 740], 'r'], '2': [[307, 982], [307, 1032], [307, 1082], 'b'], '3': [[424, 638], [474, 638], [424, 690], 'r'], '4': [[424, 1040], [424, 1088], [472, 1088], 'b'],
      '5': [[620, 640], [668, 640], [670, 690], 'r'], '6': [[623, 816], [671, 816], 'r'], '7': [[666, 1038], [666, 1086], [618, 1086], 'b'], '8': [[782, 722], [782, 772], 'r'], '9': [[895, 722], [895, 772], 'b'],
      '10': [[782, 976], [782, 1026], [782, 1076], 'r'], '11': [[895, 976], [895, 1026], [895, 1076], 'b'], '12': [[1009, 645], [1058, 645], [1010, 693], 'r'], '13': [[1009, 1045], [1009, 1094], [1058, 1094], 'b'],
      '14': [[1205, 647], [1254, 647], [1254, 695], 'r'], '15': [[1208, 822], [1257, 820], 'r'], '16': [[1251, 1043], [1251, 1092], [1203, 1092], 'b'], '17': [[1376, 723], [1376, 773], 'r'], '18': [[1489, 722], [1489, 770], 'b'],
      '19': [[1376, 977], [1376, 1025], [1376, 1075], 'r'], '20': [[1489, 975], [1489, 1025], [1489, 1075], 'b'], '21': [[1591, 720], [1591, 768], 'r'], '22': [[1735, 718], [1735, 767], 'b'],
      '23': [[1605, 1077], [1580, 1124], [1630, 1124], 'r'], '24': [[1730, 1077], [1705, 1124], [1753, 1124], 'b']};
    Object.entries(C).forEach(([n, a]) => { const col = a.pop(); a.forEach(([x, y], k) => J.push({id: n + 'abcd'[k], n, x, y, c: col, r: 16})); });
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
    const W = '#eef1f3', on = st.mcb && !st.trip, T = (x, y, t, fs = 19, a = 'middle') => `<text x="${x}" y="${y}" font-size="${fs}" text-anchor="${a}" fill="${W}">${t}</text>`, lit = Math.min(1, (r.lamp || 0) / 100);
    const xf = (p, s2, top, bot, mid, pj, pb, st5, s6, s7, lab, lx) => `${[0, 6, 12].map(d => `<line x1="${p + 14 + d}" y1="662" x2="${p + 14 + d}" y2="1052" stroke="${W}" stroke-width="2.4"/>`).join('')}
      ${coil(p, 662, p, 1052, 15, W, 3)}${coil(s2, 662, s2, 1052, 15, W, 3)}
      ${ln([[pj, top], [p, top], [p, 662]], W, 3)}${ln([[p, 1052], [p, bot], [pb, bot]], W, 3)}
      ${ln([[s2, 662], [s2, top + 2], [st5, top + 2]], W, 3)}${ln([[s2, mid], [s6, mid]], W, 3)}${ln([[s2, 1052], [s2, bot - 2], [s7, bot - 2]], W, 3)}${T(lx, 1170, lab, 20)}`;
    let s = `<rect x="213" y="10" width="1617" height="1205" rx="12" fill="#1c1e21" stroke="#4a4e53" stroke-width="6"/>
     ${on ? `<circle cx="389" cy="110" r="46" fill="#ff5a3c" opacity=".35"/>` : ''}<circle cx="389" cy="110" r="30" fill="${on ? '#ff6a4a' : '#4a2420'}" stroke="${W}" stroke-width="2"/>${T(393, 168, 'Lamp', 18)}
     ${T(1080, 80, 'Parallel Operation Of Two Single Phase Transformer', 36)}<ellipse cx="862" cy="123" rx="34" ry="12" fill="none" stroke="#9aa0a6" stroke-width="4"/>${T(1015, 136, 'NV7012', 38)}
     <line x1="222" y1="190" x2="1828" y2="190" stroke="${W}" stroke-width="2.5"/><line x1="218" y1="567" x2="1828" y2="567" stroke="${W}" stroke-width="2.5"/><line x1="1537" y1="567" x2="1537" y2="1213" stroke="${W}" stroke-width="2.5"/>
     <g class="mcb" style="cursor:pointer"><rect x="361" y="290" width="60" height="134" rx="5" fill="#e9eaec" stroke="#888" stroke-width="2"/><rect x="376" y="${on ? 300 : 356}" width="30" height="58" rx="4" fill="${st.trip ? '#9a1d14' : on ? '#1d9a46' : '#202020'}"/></g>${T(391, 450, 'Mains', 18)}${T(391, 280, st.trip ? 'TRIP' : on ? 'ON' : 'OFF', 15)}
     ${meterSq(547, 224, 179, 183, 'A', 10, on ? r.A1 : 0)}${meterSq(870, 224, 179, 183, 'V', 500, on ? r.V1 : 0)}${meterSq(1159, 224, 179, 183, 'A', 10, on ? r.A2 : 0)}${meterSq(1475, 224, 179, 183, 'V', 500, on ? r.V2 : 0)}
     ${xf(527, 567, 638, 1088, 816, 474, 472, 620, 623, 618, 'Transformer A', 549)}${xf(1112, 1152, 645, 1094, 822, 1058, 1058, 1205, 1208, 1203, 'Transformer B', 1140)}
     ${[[314, 640, 740], [307, 982, 1082], [782, 976, 1076], [895, 976, 1076], [1376, 977, 1075], [1489, 975, 1075], [782, 722, 772], [895, 722, 772], [1376, 723, 773], [1489, 722, 770], [1591, 720, 768], [1735, 718, 767]].map(([x, a, b]) => ln([[x, a], [x, b]], W, 3)).join('')}
     ${ln([[424, 638], [424, 690]], W, 3)}${ln([[424, 1040], [424, 1088]], W, 3)}${ln([[670, 640], [670, 690]], W, 3)}${ln([[666, 1038], [666, 1086]], W, 3)}${ln([[1010, 645], [1010, 693]], W, 3)}${ln([[1009, 1045], [1009, 1094]], W, 3)}${ln([[1254, 647], [1254, 695]], W, 3)}${ln([[1251, 1043], [1251, 1092]], W, 3)}
     ${[[841, 724, 782, 895, 'A'], [1433, 724, 1376, 1489, 'A'], [841, 980, 782, 895, 'V'], [1433, 978, 1376, 1489, 'V']].map(([x, y, a, b, t]) => ln([[a, y], [b, y]], W, 3) + `<circle cx="${x}" cy="${y}" r="15" fill="#1c1e21" stroke="${W}" stroke-width="2.5"/>` + T(x, y + 7, t, 18)).join('')}
     ${[[1605, 1077], [1730, 1077]].map(([x, y]) => `<polygon points="${x},${y} ${x - 25},${y + 47} ${x + 25},${y + 47}" fill="none" stroke="${W}" stroke-width="3"/>`).join('')}
     ${[['1', 314, 615], ['3', 448, 615], ['5', 645, 615], ['12', 1028, 615], ['14', 1229, 615], ['8', 782, 697], ['9', 895, 697], ['17', 1378, 697], ['18', 1491, 697], ['6', 706, 828], ['15', 1289, 836], ['10', 779, 950], ['11', 897, 950], ['19', 1381, 950], ['20', 1494, 950],
        ['2', 304, 1139], ['4', 447, 1139], ['7', 646, 1139], ['13', 1033, 1139], ['16', 1231, 1139], ['21', 1594, 817], ['22', 1736, 817], ['23', 1600, 1043], ['24', 1734, 1043]].map(([t, x, y]) => T(x, y, t, 18)).join('')}
     ${T(436, 744, '230V', 18)}${T(660, 744, '230V', 18)}${T(1020, 744, '230V', 18)}${T(1246, 750, '230V', 18)}${T(658, 860, '200V', 18)}${T(1243, 866, '200V', 18)}${T(425, 1012, '0V', 18)}${T(666, 1004, '0V', 18)}${T(1010, 1012, '0V', 18)}${T(1250, 1006, '0V', 18)}
     ${T(305, 845, 'Single Phase', 18)}${T(305, 866, 'Supply', 18)}${T(305, 889, '230V', 18)}
     ${lit > .02 ? `<circle cx="1655" cy="640" r="${40 + 30 * lit}" fill="#ffd76a" opacity="${.25 + .5 * lit}"/>` : ''}<circle cx="1655" cy="640" r="36" fill="${lit > .02 ? '#fff1b8' : '#2a2c2f'}" stroke="${W}" stroke-width="2.5"/>${T(1667, 843, 'Fixed  Load', 19)}
     <rect x="1630" y="909" width="84" height="85" fill="#2a2c2f" stroke="${W}" stroke-width="2.5"/><text x="1672" y="947" font-size="17" text-anchor="middle" fill="#ffd166">${st.load} W</text><text x="1672" y="972" font-size="15" text-anchor="middle" fill="#cfd5da">${Math.round(r.P || 0)} W</text>${T(1670, 1172, 'Variable Load (Nv726)', 18)}`;
    return s;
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
const save = () => store.set('mhk-mlab2-' + T.id, {cords, e: E.id, rows});
function load(tr) { T = tr; S = T.init(); const d = store.get('mhk-mlab2-' + T.id, {}); cords = (d.cords || []).filter(([a, b]) => jackXY(a) && jackXY(b)); E = T.exps.find(x => x.id === d.e) || T.exps[0]; rows = d.rows || []; pick = null; selCord = -1; RD = null; renderAll(); }
const jackXY = id => T.jacks.find(j => j.id === id);
const jacksAll = () => T.jacks;
const nodeJacks = n => T.jacks.filter(j => (j.n || j.id) === n);
function autoCords(pairs) { const use = {}; const pk = n => { const js = nodeJacks(n); if (!js.length) return n; const k = use[n] || 0; use[n] = k + 1; return js[k % js.length].id; }; return pairs.map(([a, b]) => [pk(a), pk(b)]); }
function cordPath(a, b) { const A = jackXY(a), B = jackXY(b); if (!A || !B) return ''; const sag = 70 + Math.hypot(A.x - B.x, A.y - B.y) * 0.22; return `M${A.x} ${A.y} C ${A.x} ${A.y + sag}, ${B.x} ${B.y + sag}, ${B.x} ${B.y}`; }
function draw() {
  const net = network(jacksAll(), cords);
  const sv = $('mpanel');
  let s = T.draw(S, RD || {});
  s += cords.map(([a, b], k) => { const d = cordPath(a, b), col = CORD[k % 4]; return `<path d="${d}" fill="none" stroke="#000" stroke-opacity=".3" stroke-width="13" stroke-linecap="round"/><path class="mcord${k === selCord ? ' sel' : ''}" data-k="${k}" d="${d}" fill="none" stroke="${col}" stroke-width="8" stroke-linecap="round"/>`; }).join('');
  s += T.jacks.map(j => jackSvg(j, pick === j.id)).join('');
  s += cords.map(([a, b], k) => [a, b].map(id => { const J = jackXY(id); return J ? `<circle cx="${J.x}" cy="${J.y}" r="${(J.r || 15) * .62}" fill="${CORD[k % 4]}" stroke="#000" stroke-width="2" pointer-events="none"/><circle cx="${J.x}" cy="${J.y}" r="${(J.r || 15) * .22}" fill="#c9ced2" pointer-events="none"/>` : ''; }).join('')).join('');
  const vb = T.vb.split(' ').map(Number);
  s += `<text x="${vb[0] + vb[2] / 2}" y="${vb[1] + vb[3] - 22}" font-size="30" font-weight="700" text-anchor="middle" fill="#cfe9ff" letter-spacing="1" stroke="#06131c" stroke-width="8" paint-order="stroke" pointer-events="none">Designed by Mohammed Hamzah Khudhur</text>`;
  sv.innerHTML = s;
  // checklist
  const ok = E.w.map(([a, b]) => net.same(a, b));
  $('mchk').innerHTML = E.w.map(([a, b], k) => `<li class="${ok[k] ? 'ok' : ''}">${ok[k] ? '✅' : '⬜'} <b dir="ltr">${lab(a)} ↔ ${lab(b)}</b></li>`).join('');
  $('mprog').textContent = `${ok.filter(Boolean).length}/${ok.length}`;
  const r = RD;
  $('mread').innerHTML = r && S.mcb ? T.readouts(r).map(([n, v, u]) => `<span class="chip" dir="ltr">${n} = ${fmtN(v)} ${u}</span>`).join('') : `<span class="chip">${tx('شغّل MCB لتظهر القراءات', 'Switch the MCB on to see readings')}</span>`;
  if (S.trip) $('mread').innerHTML = `<span class="chip bad">⚡ ${tx('فصل قاطع MCB بسبب تيار زائد. أعد ضبط الدائرة ثم شغّله.', 'The MCB tripped on overcurrent. Fix the circuit and switch it on again.')}</span>` + $('mread').innerHTML;
}
const lab = n => (/^m[RYB]$/.test(n) ? tx('المحرك ', 'Motor ') + n.slice(1) : n);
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
  $('mauto').onclick = () => { if (S.mcb) return; cords = autoCords(E.w); if (E.setup) Object.assign(S, E.setup); save(); renderAll(); };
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

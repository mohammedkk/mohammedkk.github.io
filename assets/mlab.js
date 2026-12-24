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
function network(jacks, cords, extra = []) {
  const par = {}, f = k => (par[k] === undefined ? (par[k] = k) : par[k] === k ? k : (par[k] = f(par[k])));
  jacks.forEach(j => { if (typeof j === 'string') { f(j); return; } const x = f(j.id); if (j.n) { const y = f(j.n); if (x !== y) par[x] = y; } }); f('GND'); extra.forEach(k => f(k));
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
    else if (e.t === 'E') { const p = net.node(e.a), q = net.node(e.b), y = inv(e.z || cx(e.r)), j = mul(e.v, y); Y(p, q, y); if (p >= 0) b[p] = add(b[p], j); if (q >= 0) b[q] = sub(b[q], j); }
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
const jackCol = {r: '#d8263a', b: '#1a1a1a', y: '#e3b505', u: '#2160d8', g: '#16a37a', w: '#f2f2f2', k: '#4a1616'};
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
const XA = xfY(0.99912, 0.84), XB = xfY(0.99908, 0.86);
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

/* ====================== shared helpers for the ED (MG-52xx) trainers ====================== */
const SWc = (a, b) => ({t: 'Y', a, b, y: cx(1e3)});
const RR = (a, b, R) => ({t: 'Y', a, b, y: cx(1 / Math.max(R, 1e-3))});
const AMm = (a, b) => ({t: 'Y', a, b, y: cx(100)});
const VMm = (a, b) => ({t: 'Y', a, b, y: cx(1e-5)});
const vd = (v, a, b) => sub(v(a), v(b));
/* analogue panel meter of the ED trainers: scale on top, range label and zero screw below */
function meterMG(x, y, w, h, unit, range, max, val, k = 1) {
  const cxp = x + w / 2, cyp = y + h * .62, R = w * .4, f = val == null ? 0 : Math.max(-.03, Math.min(1.04, val / max)), A0 = -50, A1 = 50;
  let t = '';
  for (let i = 0; i <= 25; i++) { const a = (A0 + (A1 - A0) * i / 25) * Math.PI / 180, big = i % 5 === 0, r1 = R - (big ? 13 : 7) * k; t += `<line x1="${cxp + r1 * Math.sin(a)}" y1="${cyp - r1 * Math.cos(a)}" x2="${cxp + R * Math.sin(a)}" y2="${cyp - R * Math.cos(a)}" stroke="#111" stroke-width="${(big ? 2.2 : 1.1) * k}"/>`; }
  for (let q = 0; q <= 5; q++) { const a = (A0 + (A1 - A0) * q / 5) * Math.PI / 180; t += `<text x="${cxp + (R + 13 * k) * Math.sin(a)}" y="${cyp - (R + 13 * k) * Math.cos(a)}" font-size="${13 * k}" text-anchor="middle" fill="#111">${+(max * q / 5).toPrecision(3)}</text>`; }
  const a = (A0 + (A1 - A0) * f) * Math.PI / 180;
  return `<g><rect x="${x - 6 * k}" y="${y - 6 * k}" width="${w + 12 * k}" height="${h + 12 * k}" rx="${4 * k}" fill="#cfd3d6" stroke="#8d9296" stroke-width="${2 * k}"/><rect x="${x}" y="${y}" width="${w}" height="${h * .66}" fill="#fbfbf8"/>
   <path d="M${cxp + R * Math.sin(A0 * Math.PI / 180)} ${cyp - R * Math.cos(A0 * Math.PI / 180)} A${R} ${R} 0 0 1 ${cxp + R * Math.sin(A1 * Math.PI / 180)} ${cyp - R * Math.cos(A1 * Math.PI / 180)}" fill="none" stroke="#111" stroke-width="${1.5 * k}"/>${t}
   <text x="${cxp}" y="${cyp - R * .3}" font-size="${24 * k}" font-weight="500" text-anchor="middle" fill="#111">${unit}</text><text x="${cxp}" y="${cyp - R * .3 + 14 * k}" font-size="${11 * k}" text-anchor="middle" fill="#333">${range}</text>
   <path d="M${cxp - 26 * k} ${y + h * .66} A${26 * k} ${18 * k} 0 0 1 ${cxp + 26 * k} ${y + h * .66}" fill="#5b5f63"/>
   <line x1="${cxp}" y1="${y + h * .66}" x2="${cxp + R * 1.05 * Math.sin(a)}" y2="${cyp + h * .04 - R * 1.05 * Math.cos(a)}" stroke="#111" stroke-width="${2.2 * k}"/>
   <rect x="${x}" y="${y + h * .66}" width="${w}" height="${h * .34}" fill="#45494d"/><circle cx="${cxp}" cy="${y + h * .83}" r="${h * .1}" fill="#efe9d8" stroke="#9a937f" stroke-width="${2 * k}"/><line x1="${cxp - h * .05}" y1="${y + h * .83}" x2="${cxp + h * .05}" y2="${y + h * .83}" stroke="#8a836f" stroke-width="${2 * k}"/></g>`;
}
function tachoMG(x, y, w, h, rpm, on, k = 1) {
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${4 * k}" fill="#1b1d20" stroke="#000" stroke-width="${2 * k}"/><text x="${x + w / 2}" y="${y + h * .16}" font-size="${13 * k}" text-anchor="middle" fill="#e8e8e8" font-weight="700">PULSE METER</text>
   <rect x="${x + w * .2}" y="${y + h * .22}" width="${w * .58}" height="${h * .34}" fill="#160f26"/><text x="${x + w * .76}" y="${y + h * .5}" font-size="${h * .28}" text-anchor="end" fill="${on ? '#9b7bff' : '#3a2d63'}" font-family="ui-monospace,Consolas,monospace" font-weight="700">${on ? Math.round(rpm) : '88888'}</text>
   <rect x="${x + w * .81}" y="${y + h * .3}" width="${w * .13}" height="${h * .12}" fill="#f2f2f2"/><text x="${x + w * .875}" y="${y + h * .39}" font-size="${10 * k}" text-anchor="middle" fill="#2a3a8a">R.P.M</text>
   <rect x="${x + w * .24}" y="${y + h * .66}" width="${w * .09}" height="${h * .16}" fill="#e7c94a"/>${[0, 1, 2].map(i => `<rect x="${x + w * (.4 + i * .14)}" y="${y + h * .66}" width="${w * .1}" height="${h * .16}" rx="${2 * k}" fill="#55595e"/>`).join('')}
   <text x="${x + w * .05}" y="${y + h * .9}" font-size="${11 * k}" fill="#ddd">MP5W</text><text x="${x + w * .95}" y="${y + h * .9}" font-size="${11 * k}" text-anchor="end" font-style="italic" fill="#ddd">Autonics</text>`;
}
const zig = (x1, y1, x2, y2, n = 6, amp = 10, sw = 3) => { const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L, nx = -uy * amp, ny = ux * amp; let d = `M${x1} ${y1}`; for (let i = 1; i < n * 2; i++) { const t = i / (n * 2), sg = i % 2 ? 1 : -1; d += ` L${x1 + dx * t + nx * sg} ${y1 + dy * t + ny * sg}`; } return `<path d="${d} L${x2} ${y2}" fill="none" stroke="#111" stroke-width="${sw}"/>`; };
const dash = (x1, y1, x2, y2, sw = 2.5) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#111" stroke-width="${sw}" stroke-dasharray="9 7"/>`;
const L2 = (pts, sw = 3.5) => ln(pts, '#111', sw);
const capH = (x, y, k = 1) => `<rect x="${x - 7 * k}" y="${y - 16 * k}" width="${14 * k}" height="${32 * k}" fill="#d9dcd8"/><line x1="${x - 6 * k}" y1="${y - 15 * k}" x2="${x - 6 * k}" y2="${y + 15 * k}" stroke="#111" stroke-width="${4 * k}"/><line x1="${x + 6 * k}" y1="${y - 15 * k}" x2="${x + 6 * k}" y2="${y + 15 * k}" stroke="#111" stroke-width="${4 * k}"/>`;
const nfb = (x, y, k = 1) => `<rect x="${x - 26 * k}" y="${y - 6 * k}" width="${52 * k}" height="${12 * k}" fill="#d9dcd8"/><path d="M${x - 22 * k} ${y} A${22 * k} ${16 * k} 0 0 1 ${x + 22 * k} ${y}" fill="none" stroke="#111" stroke-width="${3 * k}"/><circle cx="${x - 24 * k}" cy="${y}" r="${4 * k}" fill="#fff" stroke="#111" stroke-width="${2 * k}"/><circle cx="${x + 24 * k}" cy="${y}" r="${4 * k}" fill="#fff" stroke="#111" stroke-width="${2 * k}"/>`;
const swH = (x, y, on, k = 1) => `<rect x="${x - 24 * k}" y="${y - 8 * k}" width="${48 * k}" height="${16 * k}" fill="#d9dcd8"/><circle cx="${x - 18 * k}" cy="${y}" r="${4 * k}" fill="#fff" stroke="#111" stroke-width="${2 * k}"/><circle cx="${x + 18 * k}" cy="${y}" r="${4 * k}" fill="#fff" stroke="#111" stroke-width="${2 * k}"/><line x1="${x - 18 * k}" y1="${y}" x2="${x + 16 * k}" y2="${on ? y - 3 * k : y - 18 * k}" stroke="#111" stroke-width="${3 * k}"/>`;
const swV = (x, y, on, k = 1) => `<rect x="${x - 8 * k}" y="${y - 24 * k}" width="${16 * k}" height="${48 * k}" fill="#d9dcd8"/><circle cx="${x}" cy="${y - 18 * k}" r="${4 * k}" fill="#fff" stroke="#111" stroke-width="${2 * k}"/><circle cx="${x}" cy="${y + 18 * k}" r="${4 * k}" fill="#fff" stroke="#111" stroke-width="${2 * k}"/><line x1="${x}" y1="${y + 18 * k}" x2="${on ? x + 3 * k : x + 18 * k}" y2="${y - 16 * k}" stroke="#111" stroke-width="${3 * k}"/>`;
const coilV = (x, y1, y2, k = 1) => coil(x, y1, x, y2, 5, '#111', 3.5 * k);
const TX = (x, y, t, fs = 20, a = 'middle', w = 700) => `<text x="${x}" y="${y}" font-size="${fs}" text-anchor="${a}" font-weight="${w}" fill="#111">${t}</text>`;
const screw = (x, y, k = 1) => `<circle cx="${x}" cy="${y}" r="${10 * k}" fill="#9aa0a6" stroke="#333" stroke-width="${2 * k}"/><circle cx="${x}" cy="${y}" r="${4 * k}" fill="#333"/>`;
function toggleMG(x, y, on, act, lab, k = 1) {
  return `<g data-act="${act}" style="cursor:pointer"><rect x="${x - 42 * k}" y="${y - 56 * k}" width="${84 * k}" height="${112 * k}" rx="${3 * k}" fill="#1b1c1e" stroke="#000" stroke-width="${2 * k}"/>
   <rect x="${x - 30 * k}" y="${y - 40 * k}" width="${26 * k}" height="${80 * k}" fill="#2a2c2f"/><rect x="${x - 28 * k}" y="${on ? y - 38 * k : y}" width="${22 * k}" height="${36 * k}" rx="${2 * k}" fill="${on ? '#e9e9e4' : '#3b3e42'}"/>
   <rect x="${x + 6 * k}" y="${y - 40 * k}" width="${22 * k}" height="${14 * k}" fill="${on ? '#d32f2f' : '#2b7a2b'}"/><circle cx="${x + 17 * k}" cy="${y + 4 * k}" r="${9 * k}" fill="#f2f2f2"/><text x="${x + 17 * k}" y="${y + 9 * k}" font-size="${12 * k}" text-anchor="middle" fill="#111">×</text>
   <text x="${x + 17 * k}" y="${y + 36 * k}" font-size="${10 * k}" text-anchor="middle" fill="#ddd">LS</text></g>
   ${TX(x, y - 68 * k, 'ON', 18 * k)}${TX(x, y + 80 * k, 'OFF', 18 * k)}${lab ? TX(x, y + 108 * k, lab, 22 * k) : ''}`;
}
function dblMG(x, y, on, act, lab, k = 1) {
  return `<g data-act="${act}" style="cursor:pointer"><rect x="${x - 56 * k}" y="${y - 56 * k}" width="${112 * k}" height="${112 * k}" rx="${3 * k}" fill="#1b1c1e" stroke="#000" stroke-width="${2 * k}"/>
   ${[-24, 24].map(d => `<rect x="${x + d * k - 15 * k}" y="${y - 40 * k}" width="${30 * k}" height="${80 * k}" fill="#2a2c2f"/><rect x="${x + d * k - 13 * k}" y="${on ? y - 38 * k : y}" width="${26 * k}" height="${36 * k}" rx="${2 * k}" fill="${on ? '#e9e9e4' : '#3b3e42'}"/>`).join('')}
   <rect x="${x - 40 * k}" y="${on ? y - 26 * k : y + 12 * k}" width="${80 * k}" height="${7 * k}" fill="#7a7d80"/></g>
   ${TX(x, y - 68 * k, 'ON', 18 * k)}${TX(x, y + 80 * k, 'OFF', 18 * k)}${lab ? TX(x, y + 108 * k, lab, 22 * k) : ''}`;
}
function smallTog(x, y, on, act, top, k = 1) {
  return `${top ? TX(x, y - 72 * k, top, 15 * k) : ''}${TX(x, y - 46 * k, 'ON', 16 * k)}<g data-act="${act}" style="cursor:pointer"><circle cx="${x}" cy="${y}" r="${22 * k}" fill="#cfd2d5" stroke="#6c7176" stroke-width="${2.5 * k}"/><circle cx="${x}" cy="${y}" r="${12 * k}" fill="#9ea3a8" stroke="#555"/><line x1="${x}" y1="${y}" x2="${x}" y2="${on ? y - 34 * k : y + 34 * k}" stroke="#b7bcc1" stroke-width="${11 * k}" stroke-linecap="round"/><line x1="${x}" y1="${y}" x2="${x}" y2="${on ? y - 34 * k : y + 34 * k}" stroke="#7d8287" stroke-width="${3 * k}" stroke-linecap="round"/></g>${TX(x, y + 58 * k, 'OFF', 16 * k)}`;
}
function pushMG(x, y, act, lab, pressed, k = 1) {
  return `<g data-act="${act}" style="cursor:pointer"><circle cx="${x}" cy="${y}" r="${32 * k}" fill="#1d1e20"/><circle cx="${x}" cy="${y}" r="${27 * k}" fill="#c9ccd0"/><circle cx="${x}" cy="${y}" r="${21 * k}" fill="${lab === 'START' ? (pressed ? '#5ee08a' : '#2fbf5e') : '#d6506a'}" stroke="#555" stroke-width="${1.5 * k}"/><circle cx="${x - 7 * k}" cy="${y - 7 * k}" r="${6 * k}" fill="#fff" opacity=".35"/></g>${TX(x, y + 64 * k, lab, 22 * k)}`;
}
function knobMG(x, y, frac, lab1, lab2, k = 1, nums) {
  const a = (-135 + 270 * frac) * Math.PI / 180; let t = '';
  for (let i = 0; i <= 10; i++) { const b = (-135 + 27 * i) * Math.PI / 180; t += `<line x1="${x + 80 * k * Math.sin(b)}" y1="${y - 80 * k * Math.cos(b)}" x2="${x + 98 * k * Math.sin(b)}" y2="${y - 98 * k * Math.cos(b)}" stroke="#111" stroke-width="${3 * k}"/>`; if (nums) t += TX(x + 114 * k * Math.sin(b), y - 114 * k * Math.cos(b) + 6 * k, i, 16 * k, 'middle', 500); }
  return `${t}<circle cx="${x}" cy="${y}" r="${76 * k}" fill="#e8e1c8" stroke="#a79e80" stroke-width="${3 * k}" stroke-dasharray="${3 * k} ${3 * k}"/><circle cx="${x}" cy="${y}" r="${60 * k}" fill="#141414"/><circle cx="${x - 18 * k}" cy="${y - 18 * k}" r="${16 * k}" fill="#fff" opacity=".08"/><line x1="${x + 20 * k * Math.sin(a)}" y1="${y - 20 * k * Math.cos(a)}" x2="${x + 70 * k * Math.sin(a)}" y2="${y - 70 * k * Math.cos(a)}" stroke="#5a5a5a" stroke-width="${5 * k}" stroke-linecap="round"/>
   ${TX(x - 60 * k, y + 104 * k, 'MIN.', 15 * k)}${TX(x + 60 * k, y + 104 * k, 'MAX.', 15 * k)}${lab2 ? TX(x, y + 128 * k, lab2, 17 * k) : ''}${TX(x, y + (lab2 ? 156 : 134) * k, lab1, 22 * k)}`;
}
const pilot = (x, y, on, k = 1) => `${on ? `<circle cx="${x}" cy="${y}" r="${30 * k}" fill="#ff5a3c" opacity=".35"/>` : ''}<circle cx="${x}" cy="${y}" r="${18 * k}" fill="${on ? '#ff6a4a' : '#5a2a24'}" stroke="#111" stroke-width="${3 * k}"/>`;
function bedMG(st, x0, x1, left, right) {
  const W = x1 - x0, a = (st.ang || 0) * 57.3, cyl = (x, w, lab, kind) => {
    const y = -650, h = 440;
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="60" fill="#3b3f44" stroke="#1d1f22" stroke-width="4"/><rect x="${x + 14}" y="${y + 20}" width="${w - 28}" height="40" rx="18" fill="#4c5157"/>
      ${[0.12, 0.88].map(q => `<rect x="${x + w * q - 14}" y="${y - 8}" width="28" height="${h + 16}" rx="10" fill="#33373b"/>`).join('')}
      <rect x="${x + w * .25}" y="${y + 70}" width="${w * .4}" height="96" rx="4" fill="#e9ecef" stroke="#999"/><text x="${x + w * .45}" y="${y + 100}" font-size="20" text-anchor="middle" fill="#123" font-weight="700">ED LABORATORY</text><text x="${x + w * .45}" y="${y + 128}" font-size="17" text-anchor="middle" fill="#123">${lab}</text><text x="${x + w * .45}" y="${y + 152}" font-size="14" text-anchor="middle" fill="#456">VOLTS · AMPS · H.P · R.P.M</text>
      ${kind === 'ac' ? `<rect x="${x + w * .3}" y="${y - 70}" width="${w * .32}" height="74" rx="10" fill="#2e3236" stroke="#1d1f22" stroke-width="3"/>` : `<rect x="${x + w * .72}" y="${y - 40}" width="${w * .18}" height="54" rx="6" fill="#b8a77a" stroke="#6e6349" stroke-width="3"/><circle cx="${x + w * .82}" cy="${y + h * .5}" r="22" fill="#25282b"/>`}`; };
  const ped = x => `<path d="M${x - 60} -150 L${x - 60} -560 A60 60 0 0 1 ${x + 60} -560 L${x + 60} -150 Z" fill="#b9bdc1" stroke="#7d8287" stroke-width="3"/><circle cx="${x}" cy="-430" r="24" fill="#8d9296"/>`;
  const L = x0 + W * .1, R1 = x0 + W * .52;
  return `<rect x="${x0}" y="-190" width="${W}" height="60" fill="#a6aaae" stroke="#73787d" stroke-width="3"/><polygon points="${x0},-130 ${x1},-130 ${x1 + 30},-60 ${x0 - 30},-60" fill="#8e9398" stroke="#6c7176" stroke-width="3"/>
    ${[[L + W * .05, 'l'], [R1 + W * .05, 'r']].map(([x]) => `<rect x="${x - 40}" y="-210" width="${W * .32}" height="24" fill="#c4c7ca" stroke="#888"/><polygon points="${x + W * .12},-210 ${x + W * .12 + 30},-240 ${x + W * .12 + 60},-210" fill="#1d1d1d"/><circle cx="${x + W * .12 + 30}" cy="-236" r="16" fill="#f08a2a" stroke="#7a3d00" stroke-width="3"/>`).join('')}
    <line x1="${x0 + W * .04}" y1="-430" x2="${x1 - W * .04}" y2="-430" stroke="#1b1d1f" stroke-width="30"/>
    ${ped(x0 + W * .08)}${ped(x0 + W * .5)}${ped(x1 - W * .07)}
    ${cyl(L, W * .32, left[0], left[1])}${cyl(R1, W * .34, right[0], right[1])}
    <g transform="rotate(${a} ${x0 + W * .5} -430)"><rect x="${x0 + W * .5 - 6}" y="-454" width="12" height="48" fill="#f2f2f2"/></g>
    ${[x0 - 20, x1 + 20].map(x => `<rect x="${x - 16}" y="-310" width="32" height="70" rx="6" fill="#3a3a3a"/><path d="M${x} -310 C ${x} -420, ${x + (x < x0 ? 40 : -40)} -460, ${x + (x < x0 ? 70 : -70)} -470" fill="none" stroke="#1e1e1e" stroke-width="22"/>`).join('')}
    <rect x="-40" y="-60" width="${x1 + 160}" height="${0}" fill="none"/>`;
}
const cabMG = (w, h) => `<rect x="-34" y="-46" width="${w + 68}" height="${h + 92}" rx="18" fill="#2c6fd8" stroke="#1d4fa0" stroke-width="6"/><rect x="-34" y="${h + 14}" width="${w + 68}" height="32" rx="6" fill="#2a66c8"/>`;
const mgAct = (st, a) => {
  if (a === 'motor') { st.motor = st.motor ? 0 : 1; if (!st.motor) st.mc = 0; }
  else if (a === 'start') { if (st.mcb && st.motor && !st.trip && (st.vbus || 0) > 30 && st.flok !== 0) st.mc = 1; }
  else if (a === 'stop') st.mc = 0;
  else st[a] = st[a] ? 0 : 1;
};
const mech = (st, Tm, Tl, Tf, J, dt) => { const net = Tm - Tl; if (Math.abs(st.w) < .5 && Math.abs(net) <= Tf) st.w = 0; else st.w += (net - Math.sign(st.w || net) * Tf) / J * dt; st.ang = ((st.ang || 0) + st.w * dt * .25) % (2 * Math.PI); };

/* ====================== MG-5212: capacitor-start squirrel-cage motor + separately excited DC generator ====================== */
const MG1 = {R1: 1.6, X1: 2.2, R2: 2.6, X2: 2.2, Xm: 42, Rs: 4.5, Xs: 3, C: 200e-6, Ka: .021, J: .02, Tf: .08, Rf: 100, Ra: 6};
function mg1Z(s) { const p = (a, b) => div(mul(a, b), add(a, b)), Zf = p(cx(0, MG1.Xm), cx(MG1.R2 / s, MG1.X2)), Zb = p(cx(0, MG1.Xm), cx(MG1.R2 / (2 - s), MG1.X2)); return {Z: add(add(cx(MG1.R1, MG1.X1), sc(Zf, .5)), sc(Zb, .5)), Zf, Zb}; }
const kphiG = If => (3 * (If < 0 ? -1 : 1) + 185 * If / (.45 + Math.abs(If))) / 180.6;
const MG5212 = {
  id: 'mg5212', title: ['محرك حثّي أحادي الطور ومولّد تيار مستمر MG-5212', 'Single-phase induction motor + DC generator MG-5212'],
  spec: ['محرك قفص سنجابي ببدء بمتسعة: AC 110V، 6.6A، 60Hz، 4 أقطاب، 1/3HP، 1725 دورة/دقيقة، متسعة بدء 180–220µF. مولّد DC بتهييج منفصل: 120V، 1A، تهييج DC 0–120V، RH-1 = 300Ω، حمل 120–480Ω', 'Capacitor-start squirrel-cage motor: AC 110 V, 6.6 A, 60 Hz, 4 poles, 1/3 HP, 1725 rpm, 180–220 µF start capacitor. Separately excited DC generator: 120 V, 1 A, excitation DC 0–120 V, RH-1 = 300 Ω, load 120–480 Ω'],
  vb: '-60 -800 3172 2240', credit: 1,
  labs: {aM1p: 'M-1 J1', aM1n: 'M-1 J2', aM2p: 'M-2 (meter)', aM2n: 'M-2 (meter)', aWc1: 'W (C)', aWc2: 'W (C/V)', aWv: 'W (V)', srcA: 'AC 0~110V', srcB: 'AC 0~110V', aA: 'A', aB: 'B', aJ1: 'J1', aJ2: 'J2', aM2a: 'M-2', aM2b: 'M-2', aC1: 'C1', aC2: 'C2', aWV: 'V (WATT-METER)', aJ3: 'J3', aJ4: 'J4', aJ5: 'J5', aJ6: 'J6',
    gM1p: 'G M-1', gM1n: 'G M-1', gM2p: 'G M-2', gM2n: 'G M-2', gM3p: 'G M-3 J3', gM3n: 'G M-3 J4', gM4p: 'G M-4 J5', gM4n: 'G M-4 J6', gM1a: 'G M-1 (circuit)', gM1b: 'G M-1 (circuit)', gM2a: 'G M-2 (circuit)', gM2b: 'G M-2 (circuit)', gJ3: 'G J3', gJ4: 'G J4', gJ5: 'G J5', gJ6: 'G J6'},
  jacks: [
    ['aM1p', 172, 348, 'y', 'J1', -34, 6], ['aM1n', 234, 348, 'y', 'J2', 36, 6], ['aM2p', 470, 348, 'b'], ['aM2n', 532, 348, 'b'], ['aWc1', 766, 348, 'b'], ['aWc2', 829, 348, 'b'], ['aWv', 941, 348, 'y'],
    ['srcA', 190, 524, 'k'], ['aA', 253, 524, 'k', 'A', 0, -30], ['aJ1', 404, 524, 'y', 'J1', 30, -18], ['srcB', 190, 853, 'k'], ['aB', 253, 853, 'k', 'B', 0, -30], ['aJ2', 404, 853, 'y', 'J2', 30, -18],
    ['aM2a', 582, 480, 'b', 'M-2', 32, -30, 'aJ1'], ['aM2b', 647, 480, 'b'], ['aC1', 748, 480, 'b', 'C1', 0, -30, 'aM2b'], ['aC2', 811, 480, 'b', 'C2', 0, -30], ['aWV', 777, 548, 'y', 'V', 0, -26, 'aJ2'],
    ['aJ3', 1158, 480, 'y', 'J3', 0, -30], ['aJ4', 1220, 480, 'y', 'J4', 0, -30], ['aJ5', 1158, 898, 'y', 'J5', 0, 44], ['aJ6', 1220, 898, 'y', 'J6', 0, 44],
    ['gM1p', 1789, 348, 'w'], ['gM1n', 1851, 348, 'b'], ['gM2p', 2086, 348, 'b'], ['gM2n', 2148, 348, 'w'], ['gM3p', 2381, 348, 'r', 'J3', -34, 6], ['gM3n', 2443, 348, 'b', 'J4', 36, 6], ['gM4p', 2680, 348, 'r', 'J5', -34, 6], ['gM4n', 2741, 348, 'b', 'J6', 36, 6],
    ['gJ1', 1683, 460, 'r', 'J1', -30, -14], ['gJ2', 1683, 940, 'b', 'J2', -30, -14], ['gM2a', 2185, 460, 'b', 'M-2', 32, -30, 'gJ1'], ['gM2b', 2247, 460, 'w'],
    ['gF1', 1799, 557, 'y'], ['gF2', 1799, 887, 'b'], ['gM1a', 2003, 557, 'w', 'M-1', 32, -30], ['gM1b', 2066, 557, 'b'], ['gJ3', 2267, 557, 'r', 'J3', 0, -30], ['gJ4', 2267, 887, 'b', 'J4', 0, -30],
    ['gJ5', 2628, 460, 'r', 'J5', 0, -30], ['gJ6', 2628, 985, 'b', 'J6', 0, -30], ['gOp', 2910, 557, 'r', '+', 0, -30, 'gJ5'], ['gOn', 2910, 887, 'b', '−', 0, -30, 'gJ6']
  ].map(([id, x, y, c, lab, lx, ly, n]) => ({id, x, y, c, lab, lx, ly, n, r: 17, fs: 20})),
  init: () => ({mcb: 0, trip: 0, motor: 0, mc: 0, cs: 1, w: 0, ang: 0, vac: 0, rh1: 150, exc: 0, excsw: 0, out: 0, s1: 0, s2: 0, s3: 0, s4: 0, If: 0, olT: 0, vbus: 0}),
  controls: () => [
    {k: 'vac', type: 'range', min: 0, max: 110, step: 1, lab: ['مصدر AC الخارجي 0~110V (V)', 'External AC source 0~110 V (V)']},
    {k: 'rh1', type: 'range', min: 0, max: 300, step: 5, lab: ['EXCITE FIELD (RH-1) Ω', 'EXCITE FIELD (RH-1) Ω']},
    {k: 'exc', type: 'range', min: 0, max: 120, step: 1, lab: ['EXCITING SOURCE DC 0~120V (V)', 'EXCITING SOURCE DC 0~120 V (V)']}],
  act: mgAct,
  step(st, net, dt) {
    const on = st.mcb && !st.trip, ws = 2 * Math.PI * 60 / 2;
    if (!on || !st.motor) st.mc = 0;
    let out, n = 4;
    for (let i = 0; i < n; i++) {
      const el = [], s = Math.max(1e-4, 1 - Math.abs(st.w) / ws), mz = mg1Z(s), Zs = cx(MG1.Rs, MG1.Xs - 1 / (2 * Math.PI * 60 * MG1.C)), Kp = kphiG(st.If);
      if (on) el.push({t: 'E', a: 'srcA', b: 'srcB', v: cx(st.vac), z: cx(.3)}, {t: 'E', a: 'gJ3', b: 'gJ4', v: cx(st.exc), z: cx(1)});
      if (on && st.motor) el.push(SWc('aA', 'aJ1'), SWc('aB', 'aJ2'));
      el.push(VMm('aM1p', 'aM1n'), AMm('aM2p', 'aM2n'), AMm('aWc1', 'aWc2'), VMm('aWc2', 'aWv'));
      if (st.mc) el.push(SWc('aC2', 'aJ3'), SWc('aJ5', 'aJ2'));
      el.push({t: 'Y', a: 'aJ4', b: 'aJ6', y: inv(mz.Z)});
      if (st.cs) el.push({t: 'Y', a: 'aJ3', b: 'aJ5', y: inv(Zs)});
      if (st.excsw) el.push(SWc('gM1b', 'gJ3'), SWc('gF2', 'gJ4'));
      el.push(RR('gF1', 'gF2', MG1.Rf), RR('gF1', 'gM1a', st.rh1 + .5), AMm('gM1p', 'gM1n'), AMm('gM2p', 'gM2n'), VMm('gM3p', 'gM3n'), VMm('gM4p', 'gM4n'));
      el.push({t: 'E', a: 'gJ1', b: 'gJ2', v: cx(Kp * st.w), z: cx(MG1.Ra)});
      if (st.out) el.push(SWc('gM2b', 'gJ5'), SWc('gJ2', 'gJ6'));
      [['s1', 480], ['s2', 480], ['s3', 120], ['s4', 120]].forEach(([k, R]) => { if (st[k]) el.push(RR('gJ5', 'gJ6', R)); });
      const v = solve(net, el);
      const Im = mul(vd(v, 'aJ4', 'aJ6'), inv(mz.Z)), Is = st.cs ? div(vd(v, 'aJ3', 'aJ5'), Zs) : cx(0);
      const Tmain = mag(Im) ** 2 * .5 * (mz.Zf[0] - mz.Zb[0]) / ws, Taux = st.cs ? MG1.Ka * mag(Im) * mag(Is) * Math.sin(Math.atan2(Is[1], Is[0]) - Math.atan2(Im[1], Im[0])) : 0;
      const Tm = Taux + Math.sign(st.w) * Tmain;
      st.If = vd(v, 'gF1', 'gF2')[0] / MG1.Rf;
      const Ia = -(vd(v, 'gJ1', 'gJ2')[0] - Kp * st.w) / MG1.Ra, Tg = Kp * Ia;
      mech(st, Tm, Tg, MG1.Tf, MG1.J, dt / n);
      if (Math.abs(st.w) > .75 * ws) st.cs = 0; else if (Math.abs(st.w) < .55 * ws) st.cs = 1;
      out = {v, Im, Is, Ia, Tm, Kp};
    }
    const v = out.v, Iin = mag(add(out.Im, out.Is));
    st.vbus = on && st.motor ? mag(vd(v, 'aJ1', 'aJ2')) : 0;
    if (Iin > 7) st.olT += dt; else st.olT = Math.max(0, st.olT - dt * .5);
    if (st.olT > 4 || Iin > 40) { st.trip = 1; st.mc = 0; st.olT = 0; }
    const Iw = sc(vd(v, 'aWc1', 'aWc2'), 100);
    const rd = {V: mag(vd(v, 'aM1p', 'aM1n')), I: mag(sc(vd(v, 'aM2p', 'aM2n'), 100)), W: mul(vd(v, 'aWc2', 'aWv'), conj(Iw))[0], N: st.w * 60 / (2 * Math.PI),
      If: vd(v, 'gM1p', 'gM1n')[0] * 100, IL: vd(v, 'gM2p', 'gM2n')[0] * 100, Vf: vd(v, 'gM3p', 'gM3n')[0], Vt: vd(v, 'gM4p', 'gM4n')[0], Iin, cs: st.cs, T: out.Tm};
    st.rd = rd; return rd;
  },
  draw(st, r) {
    const on = st.mcb && !st.trip, o = on;
    let s = `${cabMG(3052, 1338)}${bedMG(st, 260, 2860, ['ALTERNATING CURRENT · 110V 1φ', 'ac'], ['DIRECT CURRENT · 120V', 'dc'])}<rect x="8" y="8" width="3036" height="1322" rx="6" fill="#d9dcd8" stroke="#9aa09c" stroke-width="4"/>
     ${[[60, 30], [790, 30], [1525, 30], [2257, 30], [2988, 30], [60, 1310], [790, 1310], [1525, 1310], [2257, 1310], [2988, 1310]].map(([x, y]) => screw(x, y)).join('')}
     ${TX(670, 82, 'SQUIRREL−CAGE INDUCTION MOTOR', 48, 'middle', 500)}${TX(1500, 76, '<tspan text-decoration="underline">MODEL MG−5212</tspan>', 34)}${TX(2315, 82, 'DC GENERATOR (EXTERNAL EXCITING)', 48, 'middle', 500)}
     ${meterMG(140, 110, 265, 198, 'V', 'AC 150V', 150, o ? r.V : 0)}${meterMG(437, 110, 262, 198, 'A', 'AC 8A', 8, o ? r.I : 0)}${meterMG(733, 110, 265, 198, 'W', 'AC 1200W', 1200, o ? r.W : 0)}${tachoMG(1030, 148, 319, 160, Math.abs(r.N || 0), o)}${TX(1068, 342, 'R.P.M', 18)}
     ${meterMG(1755, 110, 265, 198, 'A', 'DC 1A', 1, o ? r.If : 0)}${meterMG(2052, 110, 265, 198, 'A', 'DC 2.5A', 2.5, o ? r.IL : 0)}${meterMG(2349, 110, 265, 198, 'V', 'DC 150V', 150, o ? r.Vf : 0)}${meterMG(2645, 110, 266, 198, 'V', 'DC 150V', 150, o ? r.Vt : 0)}
     ${TX(204, 392, 'M−1')}${TX(500, 392, 'M−2')}${TX(1820, 392, 'M−1')}${TX(2117, 392, 'M−2')}${TX(2412, 392, 'M−3')}${TX(2710, 392, 'M−4')}
     ${L2([[766, 370], [766, 384], [829, 384], [829, 370]], 2.5)}${L2([[829, 384], [941, 384], [941, 370]], 2.5)}${TX(797, 392, 'C', 18)}${TX(860, 392, 'V', 18)}<path d="M958 392 l14 -24 l14 24 z" fill="none" stroke="#111" stroke-width="3"/>
     ${L2([[138, 524], [172, 524]])}<circle cx="138" cy="524" r="7" fill="#fff" stroke="#111" stroke-width="3"/>${L2([[138, 853], [172, 853]])}<circle cx="138" cy="853" r="7" fill="#fff" stroke="#111" stroke-width="3"/>
     ${dash(190, 524, 253, 524)}${dash(190, 853, 253, 853)}${L2([[270, 524], [300, 524]])}${nfb(325, 524)}${L2([[350, 524], [388, 524]])}${L2([[270, 853], [300, 853]])}${nfb(325, 853)}${L2([[350, 853], [388, 853]])}${TX(325, 492, 'NFB', 20)}
     ${dash(325, 538, 325, 1105)}${dash(325, 1105, 386, 1105)}
     <text x="160" y="690" font-size="20" font-weight="700" fill="#111" transform="rotate(90 160 690)" text-anchor="middle">AC 0 ~ 110V SOURCE</text><text x="252" y="690" font-size="22" font-weight="700" fill="#111" transform="rotate(-90 252 690)" text-anchor="middle">INPUT</text>
     ${L2([[404, 541], [404, 670]])}${L2([[404, 710], [404, 836]])}<circle cx="404" cy="690" r="24" fill="${o && st.motor ? '#ff3b2f' : '#6a1a14'}" stroke="#111" stroke-width="4"/><circle cx="404" cy="690" r="13" fill="none" stroke="#111" stroke-width="2"/>
     ${L2([[404, 507], [404, 480], [565, 480]])}${dash(582, 480, 647, 480)}${L2([[664, 480], [731, 480]])}${dash(748, 480, 811, 480)}${L2([[828, 480], [940, 480]])}${capH(955, 480)}${L2([[970, 480], [1141, 480]])}${TX(955, 456, 'MC', 18)}
     ${dash(1158, 480, 1220, 480)}${L2([[1220, 497], [1220, 640]])}${coilV(1220, 640, 750)}${L2([[1220, 750], [1220, 881]])}${TX(1170, 690, 'MAIN', 16)}${TX(1170, 708, 'WINDING', 16)}${TX(1200, 632, '1', 18)}${TX(1200, 756, '2', 18)}
     ${dash(1158, 898, 1220, 898)}${L2([[1141, 898], [970, 898]])}${capH(955, 898)}${L2([[940, 898], [404, 898], [404, 870]])}${TX(955, 874, 'MC', 18)}
     ${L2([[1085, 480], [1085, 535]])}${coilV(1085, 535, 640)}${L2([[1085, 640], [1085, 695]])}${st.cs ? L2([[1085, 695], [1085, 735]]) : L2([[1085, 695], [1100, 728]])}<line x1="1070" y1="728" x2="1100" y2="700" stroke="#111" stroke-width="3"/>${L2([[1085, 735], [1085, 798]])}<line x1="1066" y1="800" x2="1104" y2="800" stroke="#111" stroke-width="4"/><line x1="1066" y1="812" x2="1104" y2="812" stroke="#111" stroke-width="4"/>${L2([[1085, 812], [1085, 898]])}
     ${TX(1012, 585, 'START', 16)}${TX(1012, 603, 'WINDING', 16)}${TX(1010, 710, 'CENTRIFUGAL', 15)}${TX(1010, 728, 'SWITCH', 15)}${TX(1012, 822, 'START', 15)}${TX(1012, 840, 'CAPACITOR', 15)}${TX(1100, 505, '1', 18)}${TX(1100, 888, '2', 18)}
     ${L2([[777, 565], [777, 898]])}${TX(840, 556, 'WATT−METER', 16, 'start')}
     ${L2([[498, 480], [498, 998], [622, 998]])}<line x1="632" y1="982" x2="670" y2="982" stroke="#111" stroke-width="4"/><line x1="651" y1="970" x2="651" y2="982" stroke="#111" stroke-width="4"/>${L2([[678, 998], [780, 998]])}<line x1="786" y1="994" x2="826" y2="994" stroke="#111" stroke-width="4"/>${L2([[830, 998], [902, 998], [902, 972]])}
     <circle cx="902" cy="948" r="24" fill="#f3f3ef" stroke="#111" stroke-width="3.5"/>${TX(902, 955, 'MC', 18)}${L2([[902, 924], [902, 898]])}${L2([[590, 998], [590, 1052], [640, 1052]])}${capH(655, 1052)}${L2([[670, 1052], [720, 1052], [720, 998]])}${TX(652, 958, 'START', 16)}${TX(805, 958, 'STOP', 16)}${TX(655, 1028, 'MC', 15)}
     ${pilot(222, 987, o)}${toggleMG(222, 1137, st.mcb, 'mcb', 'MAIN')}${dblMG(463, 1137, st.motor, 'motor', 'MOTOR')}${pushMG(822, 1137, 'start', 'START', st.mc)}${pushMG(1022, 1137, 'stop', 'STOP', 0)}
     ${knobMG(1457, 1137, st.rh1 / 300, 'EXCITE FIELD (RH−1)', 'MIN. (300Ω) MAX.')}
     <circle cx="1310" cy="690" r="46" fill="#f3f3ef" stroke="#111" stroke-width="4"/><g transform="rotate(${(st.ang || 0) * 57.3} 1310 690)"><text x="1310" y="700" font-size="30" font-weight="700" text-anchor="middle" fill="#111">R</text></g>${TX(1310, 620, 'ROTOR', 20)}
     <line x1="1357" y1="690" x2="1642" y2="690" stroke="#111" stroke-width="12"/><line x1="1357" y1="690" x2="1642" y2="690" stroke="#d9dcd8" stroke-width="5" stroke-dasharray="20 12" stroke-dashoffset="${-(st.ang || 0) * 60}"/>
     <circle cx="1683" cy="690" r="42" fill="#f3f3ef" stroke="#111" stroke-width="4"/>${TX(1683, 700, 'ARM', 26)}<rect x="1672" y="640" width="22" height="12" fill="#111"/><rect x="1672" y="728" width="22" height="12" fill="#111"/>${TX(1708, 640, '1', 18)}${TX(1708, 752, '2', 18)}
     ${L2([[1683, 640], [1683, 477]])}${L2([[1683, 740], [1683, 923]])}${L2([[1700, 460], [2168, 460]])}${dash(2185, 460, 2247, 460)}${L2([[2264, 460], [2440, 460]])}${nfb(2465, 460)}${L2([[2490, 460], [2611, 460]])}${TX(2465, 428, 'NFB', 20)}
     ${L2([[1683, 957], [1683, 985], [2440, 985]])}${nfb(2465, 985)}${L2([[2490, 985], [2611, 985]])}${dash(2465, 474, 2465, 971)}${dash(2465, 999, 2465, 1105)}${dash(2465, 1105, 2412, 1105)}
     ${L2([[2628, 477], [2628, 557]])}${L2([[2530, 557], [2893, 557]])}${L2([[2628, 968], [2628, 887]])}${L2([[2530, 887], [2893, 887]])}${TX(2730, 536, 'LOAD', 20)}${TX(2910, 504, 'OUTPUT', 18)}${TX(2930, 526, '+', 24)}
     ${['s1', 's2', 's3', 's4'].map((k, i) => { const x = 2530 + i * 100; return L2([[x, 557], [x, 615]]) + swV(x, 640, st[k]) + L2([[x, 664], [x, 720]]) + zig(x, 720, x, 820, 5, 11) + L2([[x, 820], [x, 887]]) + TX(x + 30, 650, 'S−' + (i + 1), 16, 'start') + TX(x + 22, 776, 'RL−' + (i + 1), 15, 'start') + TX(x + 22, 794, i < 2 ? '480Ω' : '120Ω', 15, 'start'); }).join('')}
     ${L2([[1816, 557], [1840, 557]])}${zig(1840, 557, 1930, 557, 5, 12)}<path d="M1870 585 L1905 530 m-10 2 l10 -2 l-2 10" fill="none" stroke="#111" stroke-width="3"/>${L2([[1930, 557], [1986, 557]])}${TX(1900, 600, 'RH−1 (300Ω)', 16)}
     ${dash(2003, 557, 2066, 557)}${L2([[2083, 557], [2130, 557]])}${swH(2155, 557, st.excsw)}${L2([[2180, 557], [2250, 557]])}${L2([[2284, 557], [2341, 557], [2341, 650]])}<circle cx="2341" cy="662" r="10" fill="#fff" stroke="#111" stroke-width="3"/>${TX(2368, 670, '+', 24)}
     ${TX(2341, 702, 'EXCITING', 18)}${TX(2341, 722, 'SOURCE', 18)}${TX(2341, 744, 'DC 0 ~ 120V', 18)}<circle cx="2341" cy="785" r="10" fill="#fff" stroke="#111" stroke-width="3"/>${TX(2368, 792, '−', 24)}${L2([[2341, 797], [2341, 887], [2284, 887]])}
     ${L2([[2250, 887], [2180, 887]])}${swH(2155, 887, st.excsw)}${L2([[2130, 887], [1816, 887]])}${L2([[1799, 574], [1799, 630]])}${coilV(1799, 630, 790)}${L2([[1799, 790], [1799, 870]])}${TX(1850, 710, 'SHUNT', 16)}${TX(1850, 728, 'FIELD', 16)}${TX(1820, 660, '1', 18)}${TX(1820, 790, '2', 18)}
     ${dash(2155, 571, 2155, 873)}${dash(2155, 901, 2155, 1137)}${dash(2155, 1137, 2134, 1137)}
     ${knobMG(1837, 1137, st.exc / 120, '')}${L2([[1720, 1288], [1790, 1288]], 10)}${TX(1960, 1296, 'EXCITING SOURCE  DC 0 ~ 120V', 22)}${L2([[2132, 1288], [2200, 1288]], 10)}
     ${smallTog(2108, 1137, st.excsw, 'excsw')}${TX(2108, 1222, 'EXCITING', 20)}${dblMG(2330, 1137, st.out, 'out', 'OUTPUT')}
     ${['s1', 's2', 's3', 's4'].map((k, i) => smallTog(2557 + i * 99, 1137, st[k], k, 'S−' + (i + 1))).join('')}${L2([[2557, 1220], [2557, 1232], [2600, 1232]], 3)}${TX(2705, 1240, 'LOAD CONTROL', 22)}${L2([[2810, 1232], [2853, 1232], [2853, 1220]], 3)}
     ${st.trip ? `<rect x="80" y="1250" width="520" height="56" rx="8" fill="#9a1d14"/>${'<text x="340" y="1287" font-size="26" font-weight="800" text-anchor="middle" fill="#fff">OVERLOAD TRIP · MAIN</text>'}` : ''}`;
    return s;
  },
  readouts: r => [['M-1 V', r.V, 'V'], ['M-2 I', r.I, 'A'], ['W', r.W, 'W'], ['N', Math.abs(r.N), 'rpm'], ['G If', r.If, 'A'], ['G IL', r.IL, 'A'], ['G Vf', r.Vf, 'V'], ['G Vt', r.Vt, 'V'], [tx('مفتاح الطرد', 'C.switch'), r.cs ? 'ON' : 'OFF', '']],
  exps: (() => {
    const M = [['srcA', 'aA'], ['srcB', 'aB'], ['aM1p', 'aJ1'], ['aM1n', 'aJ2'], ['aM2p', 'aM2a'], ['aM2n', 'aM2b'], ['aWc1', 'aC1'], ['aWc2', 'aC2'], ['aWv', 'aWV']],
      G = [['gM1p', 'gM1b'], ['gM1n', 'gM1a'], ['gM2p', 'gM2a'], ['gM2n', 'gM2b'], ['gM3p', 'gJ3'], ['gM3n', 'gJ4'], ['gM4p', 'gJ5'], ['gM4n', 'gJ6']],
      FWD = [['aJ3', 'aJ4'], ['aJ5', 'aJ6']], REV = [['aJ3', 'aJ6'], ['aJ5', 'aJ4']];
    return [
      {id: 'st', t: ['التجربة 2: خواص البدء والانزلاق للمحرك القفصي', 'Exp. 2: Starting characteristics & slip'], w: [...M, ...FWD, ...G],
        note: ['شغّل MAIN وMOTOR، ثم اضغط START وارفع مصدر AC ببطء واقرأ M-2 وM-1 قبل أن يبدأ الدوران مباشرة. ثم ارفعه إلى 110V وسجّل التيار والسرعة بلا حمل. الانزلاق S = (1800 − N)/1800.', 'Turn MAIN and MOTOR on, press START, raise the AC source slowly and read M-2 and M-1 just before the motor starts. Then go to 110 V and record current and speed at no load. Slip S = (1800 − N)/1800.'],
        cols: [['V', 'V (V)'], ['I', 'I (A)'], ['N', 'N (rpm)'], ['s', 'S %']]},
      {id: 'rev', t: ['التجربة 3: تغيير اتجاه دوران المحرك القفصي', 'Exp. 3: Changing the rotation direction'], w: [...M, ...REV, ...G],
        note: ['سجّل الاتجاه بالتوصيل العادي J3–J4 وJ5–J6، ثم أطفئ MOTOR ووصّل J3–J6 وJ5–J4 فينعكس اتجاه الملف الرئيسي ويدور المحرك بالعكس.', 'Record the direction with the normal links J3–J4 and J5–J6, then switch MOTOR off and link J3–J6 and J5–J4: the main winding is reversed and the motor turns the other way.'],
        cols: [['dir', tx('الاتجاه', 'Direction')], ['N', 'N (rpm)']]},
      {id: 'load', t: ['التجربة 4: خواص الحمل والعزم للمحرك الحثي', 'Exp. 4: Load characteristics & torque'], w: [...M, ...FWD, ...G],
        note: ['اجعل المصدر 110V، شغّل EXCITING وOUTPUT، وزد الحمل بمفاتيح S-1~S-4 خطوة خطوة. سجّل قراءات المحرك والمولّد في كل خطوة.', 'Keep the source at 110 V, switch EXCITING and OUTPUT on and add load with S-1~S-4 step by step. Record motor and generator readings at each step.'],
        cols: [['V', 'V'], ['I', 'I'], ['W', 'W'], ['N', 'N'], ['Vt', 'Vg'], ['IL', 'Ig'], ['T', 'T (N·m)']]},
      {id: 'pf', t: ['التجربة 5: قياس معامل القدرة للمحرك الحثي', 'Exp. 5: Measuring the power factor'], w: [...M, ...FWD, ...G],
        note: ['cosφ = W / (V × I). قِس عند اللاحمل ثم مع زيادة الحمل ولاحظ تحسّن معامل القدرة.', 'cos φ = W / (V × I). Measure at no load and then with increasing load and note how the power factor improves.'],
        cols: [['V', 'V'], ['I', 'I'], ['W', 'W'], ['pf', 'cosφ']]},
      {id: 'gload', t: ['التجربة 6: خواص الحمل لمولّد DC بتهييج منفصل', 'Exp. 6: Load characteristics of the separately excited DC generator'], w: [...M, ...FWD, ...G],
        note: ['شغّل المحرك عند 110V، شغّل EXCITING واضبط مصدر التهييج حتى يقرأ M-4 نحو 120V بلا حمل، ثم شغّل OUTPUT وأضف الحمل وسجّل Vt وIL.', 'Run the motor at 110 V, switch EXCITING on and set the exciting source for about 120 V on M-4 at no load, then switch OUTPUT on, add load and record Vt and IL.'],
        cols: [['IL', 'IL (A)'], ['Vt', 'Vt (V)'], ['If', 'If (A)'], ['N', 'N']]},
      {id: 'sat', t: ['التجربة 7: منحني التشبّع لمولّد DC', 'Exp. 7: Saturation characteristic of the DC generator'], w: [...M, ...FWD, ...G],
        note: ['بلا حمل (OUTPUT مطفأ)، زد تيار التهييج بخطوات بمصدر التهييج وسجّل If وفولتية الخرج E. ثم أنزله وسجّل المنحني الهابط.', 'With no load (OUTPUT off) raise the field current in steps with the exciting source and record If and the output voltage E, then lower it for the falling curve.'],
        cols: [['If', 'If (A)'], ['Vt', 'E (V)'], ['N', 'N']]},
      {id: 'eff', t: ['التجربة 8: الخسائر والكفاءة لمولّد DC', 'Exp. 8: Loss & efficiency of the DC generator'], w: [...M, ...FWD, ...G],
        note: ['سجّل قدرة دخل المحرك W وقدرة خرج المولّد Vt × IL عند كل حمل. الكفاءة الكلية = (Vt × IL) / W × 100.', 'Record the motor input W and the generator output Vt × IL at each load. Overall efficiency = (Vt × IL) / W × 100.'],
        cols: [['W', 'W in'], ['Po', 'P out'], ['eta', 'η %'], ['N', 'N']]}
    ];
  })(),
  row: r => ({V: r.V, I: r.I, W: r.W, N: Math.abs(r.N), s: (1800 - Math.abs(r.N)) / 18, dir: r.N > 5 ? tx('أمامي', 'Forward') : r.N < -5 ? tx('عكسي', 'Reverse') : '—', Vt: r.Vt, IL: r.IL, If: r.If, T: r.T, pf: r.V * r.I > .01 ? r.W / (r.V * r.I) : 0, Po: r.Vt * r.IL, eta: r.W > 1 ? 100 * r.Vt * r.IL / r.W : 0})
};

/* ====================== MG-5214: DC shunt/compound motor + three-phase synchronous generator ====================== */
const MG2 = {Ra: 2.5, Rse: .6, Rsh: 285, J: .03, Tf: .25, Rfg: 110, Rag: 20, Xs60: 330};
const kphiM = (If, Ise) => 1.3 * If / (.25 + Math.abs(If)) + .035 * Ise;
const eLine = If => 4 + 280 * Math.abs(If) / (.4 + Math.abs(If));
const M4 = (x, y) => [x * 1.6, y * 1.6 + 120];
const MG5214 = {
  id: 'mg5214', title: ['محرك DC (توازي/مركّب) ومولّد تزامني ثلاثي MG-5214', 'DC shunt/compound motor + 3-phase synchronous generator MG-5214'],
  spec: ['محرك DC: 115V، 3.5A، 1/3HP، قطبان، 1250–1800 دورة/دقيقة، مجال توازي 115V 0.4A، RH-1 = 300Ω، RH-2 = 10Ω. مولّد تزامني: 3φ 4-wire، 200V، 120VA، 1800 دورة/دقيقة، 60Hz، تهييج DC 0–120V 1A، حمل 375Ω–2kΩ', 'DC motor: 115 V, 3.5 A, 1/3 HP, 2 poles, 1250–1800 rpm, shunt field 115 V 0.4 A, RH-1 = 300 Ω, RH-2 = 10 Ω. Synchronous generator: 3φ 4-wire, 200 V, 120 VA, 1800 rpm, 60 Hz, excitation DC 0–120 V 1 A, load 375 Ω–2 kΩ'],
  vb: '-60 -800 3160 2350', credit: 1, inodes: ['gR2', 'gR3', 'gPA', 'gPB', 'gPC'],
  labs: {srcP: 'DC 0~120V +', srcN: 'DC 0~120V −', dP: 'INPUT +', dN: 'INPUT −', mM1p: 'M-1 J1', mM1n: 'M-1 J2', mJ1: 'J1', mJ2: 'J2', mM2p: 'M-2 (meter)', mM2n: 'M-2 (meter)', mM2a: 'M-2', mM2b: 'M-2', m10A: 'M-3 10A', m5A: 'M-3 5A', mCOM: 'M-3 COM', mM3a: 'M-3', mM3b: tx('M-3 / طرف المجال المتوالي 1', 'M-3 / series field 1'), mJ3: 'J3', mJ4: 'J4', mJ5: 'J5', mJ6: 'J6',
    gM1p: 'G M-1 J1', gM1n: 'G M-1 J2', gJ1: 'G J1', gJ2: 'G J2', gM2p: 'G M-2', gM2n: 'G M-2', gM2a: 'G M-2 (circuit)', gM2b: 'G M-2 (circuit)', gM3p: 'G M-3', gM3n: 'G M-3', gM3a: 'G M-3 (circuit)', gM3b: 'G M-3 (circuit)', gM4p: 'G M-4', gM4n: 'G M-4', gJ3: 'G J3', gJ4: 'G J4', gJ5: 'G J5'},
  jacks: [
    ['mM1p', 100, 157, 'r', 'J1', -22, 4], ['mM1n', 143, 157, 'b', 'J2', 22, 4], ['mM2p', 290, 157, 'w'], ['mM2n', 330, 157, 'g'], ['m5A', 477, 157, 'g', '5A', 0, -18], ['m10A', 517, 157, 'w', '10A', 0, -18], ['mCOM', 556, 157, 'w', 'COM', 0, -18],
    ['srcP', 112, 284, 'k', '+', 0, -18], ['dP', 153, 284, 'k', '+', 0, -18], ['mJ1', 247, 284, 'r', 'J1', 18, -14], ['srcN', 112, 490, 'k', '−', 0, -18], ['dN', 153, 490, 'k', '−', 0, -18], ['mJ2', 247, 490, 'b', 'J2', 18, -14],
    ['mM2a', 376, 228, 'r', 'M-2', 28, 22, 'mJ1'], ['mM2b', 376, 262, 'g'], ['mSH2', 376, 393, 'y'], ['mM3a', 556, 228, 'g', 'M-3', 22, 24, 'mJ1'], ['mM3b', 600, 228, 'w'],
    ['mJ3', 810, 228, 'r', 'J3', 0, -18], ['mJ4', 853, 228, 'r', 'J4', 0, -18], ['mA2', 853, 393, 'y'], ['mJ6', 853, 555, 'b', 'J6', 0, -18], ['mJ5', 810, 555, 'b', 'J5', 0, -18],
    ['gM1p', 1115, 158, 'r', 'J1', -22, 4], ['gM1n', 1155, 158, 'b', 'J2', 22, 4], ['gM2p', 1300, 158, 'r'], ['gM2n', 1340, 158, 'b'], ['gM3p', 1486, 160, 'r'], ['gM3n', 1526, 160, 'b'], ['gM4p', 1671, 162, 'r'], ['gM4n', 1711, 162, 'b'],
    ['gM2a', 1260, 320, 'r', 'M-2', 20, -18, 'gR2'], ['gM2b', 1300, 320, 'b'], ['gJ1', 1191, 470, 'r', 'J1', -18, -14], ['gJ2', 1328, 470, 'b', 'J2', 18, -14],
    ['gM3a', 1400, 236, 'r', 'M-3', 20, -18, 'gPC'], ['gM3b', 1440, 236, 'b'], ['gN', 1630, 405, 'b', 'N', 0, -18], ['gJ3', 1682, 405, 'y', 'J3', 0, -18], ['gJ4', 1738, 405, 'y', 'J4', 0, -18], ['gJ5', 1785, 405, 'y', 'J5', 0, -18]
  ].map(([id, x, y, c, lab, lx, ly, n]) => { const [X, Y] = M4(x, y); return {id, x: X, y: Y, c, lab, lx: (lx || 0) * 1.6, ly: (ly ?? -18) * 1.6, n, r: 15, fs: 19}; }),
  init: () => ({mcb: 0, trip: 0, motor: 0, mc: 0, w: 0, ang: 0, vdc: 0, rh1: 0, rh2: 10, exc: 0, excsw: 0, out: 0, s1: 0, s2: 0, s3: 0, s4: 0, If: 0, Ise: 0, Ifg: 0, olT: 0, vbus: 0, flok: 1}),
  controls: () => [
    {k: 'vdc', type: 'range', min: 0, max: 120, step: 1, lab: ['مصدر DC الخارجي 0~120V (V)', 'External DC source 0~120 V (V)']},
    {k: 'rh1', type: 'range', min: 0, max: 300, step: 5, lab: ['SHUNT FIELD (RH-1) Ω', 'SHUNT FIELD (RH-1) Ω']},
    {k: 'rh2', type: 'range', min: 0, max: 10, step: .5, lab: ['ARMATURE (RH-2) Ω', 'ARMATURE (RH-2) Ω']},
    {k: 'exc', type: 'range', min: 0, max: 120, step: 1, lab: ['EXCITING SOURCE DC 0~120V (V)', 'EXCITING SOURCE DC 0~120 V (V)']}],
  act: mgAct,
  step(st, net, dt) {
    const on = st.mcb && !st.trip;
    if (!on || !st.motor) st.mc = 0;
    let out; const n = 4;
    for (let i = 0; i < n; i++) {
      const el = [], Kp = kphiM(st.If, 0), f = Math.abs(st.w) / Math.PI, Zs = cx(MG2.Rag, MG2.Xs60 * Math.max(f, 1) / 60), Ef = eLine(st.Ifg) / Math.sqrt(3) * Math.abs(st.w) / 188.5;
      if (on) el.push({t: 'E', a: 'srcP', b: 'srcN', v: cx(st.vdc), z: cx(.2)}, {t: 'E', a: 'gJ1', b: 'gJ2', v: cx(st.exc), z: cx(1)});
      if (on && st.motor) el.push(SWc('dP', 'mJ1'), SWc('dN', 'mJ2'));
      el.push(VMm('mM1p', 'mM1n'), AMm('mM2p', 'mM2n'), AMm('m5A', 'mCOM'), AMm('m10A', 'mCOM'));
      el.push(RR('mM2b', 'mSH2', MG2.Rsh), RR('mSH2', 'mJ2', st.rh1 + 5), RR('mM3b', 'mJ3', MG2.Rse), {t: 'E', a: 'mJ4', b: 'mA2', v: cx(Kp * st.w), z: cx(MG2.Ra + .035 * Math.abs(st.w))}, RR('mA2', 'mJ6', st.rh2 + .02));
      if (st.mc) el.push(SWc('mJ5', 'mJ2'));
      if (st.excsw) el.push(SWc('gR3', 'gJ1'), SWc('gM2b', 'gJ2'));
      el.push(RR('gR3', 'gR2', MG2.Rfg), VMm('gM1p', 'gM1n'), AMm('gM2p', 'gM2n'), AMm('gM3p', 'gM3n'), VMm('gM4p', 'gM4n'));
      const ph = Math.sign(st.w) >= 0 ? [0, -120, 120] : [0, 120, -120];
      [['gPA', 0], ['gPB', 1], ['gPC', 2]].forEach(([p, k]) => el.push({t: 'E', a: p, b: 'gN', v: pol(Ef, ph[k]), z: Zs}));
      if (st.out) el.push(SWc('gPA', 'gJ3'), SWc('gPB', 'gJ4'), SWc('gM3b', 'gJ5'));
      const g = [st.s1 && 2000, st.s2 && 2000, st.s3 && 1200, st.s4 && 1200].filter(Boolean);
      if (g.length) { const R = 1 / g.reduce((a, b) => a + 1 / b, 0); ['gJ3', 'gJ4', 'gJ5'].forEach(p => el.push(RR(p, 'gN', R))); }
      const v = solve(net, el);
      st.If = vd(v, 'mM2b', 'mSH2')[0] / MG2.Rsh; st.Ise = vd(v, 'mM3b', 'mJ3')[0] / MG2.Rse; st.Ifg = vd(v, 'gR3', 'gR2')[0] / MG2.Rfg;
      const Ia = (vd(v, 'mJ4', 'mA2')[0] - Kp * st.w) / (MG2.Ra + .035 * Math.abs(st.w)), Tm = (Kp + .035 * st.Ise) * Ia;
      let Pg = 0; [['gPA', 0], ['gPB', 1], ['gPC', 2]].forEach(([p, k]) => { const E = pol(Ef, ph[k]), I = div(sub(E, vd(v, p, 'gN')), Zs); Pg += mul(E, conj(I))[0]; });
      const Tg = Math.abs(st.w) > 1 ? Pg / Math.abs(st.w) * Math.sign(st.w) : 0;
      mech(st, Tm, Tg, MG2.Tf, MG2.J, dt / n);
      out = {v, Ia, Tm, Kp, Pg, f};
    }
    const v = out.v, Iin = Math.abs(vd(v, 'dP', 'mJ1')[0] * 1e3);
    st.vbus = on && st.motor ? Math.abs(vd(v, 'mJ1', 'mJ2')[0]) : 0;
    st.flok = Math.abs(st.If) > .08 ? 1 : 0; if (!st.flok) st.mc = 0;
    if (Iin > 4) st.olT += dt; else st.olT = Math.max(0, st.olT - dt * .5);
    if (st.olT > 5 || Iin > 30) { st.trip = 1; st.mc = 0; st.olT = 0; }
    const a5 = vd(v, 'm5A', 'mCOM')[0] * 100, a10 = vd(v, 'm10A', 'mCOM')[0] * 100;
    const rd = {V: vd(v, 'mM1p', 'mM1n')[0], If: vd(v, 'mM2p', 'mM2n')[0] * 100, Ia: Math.abs(a10) > Math.abs(a5) ? a10 : a5, r10: Math.abs(a10) >= Math.abs(a5), N: st.w * 60 / (2 * Math.PI), Iin, Pin: Iin * st.vbus,
      Vx: vd(v, 'gM1p', 'gM1n')[0], Ix: vd(v, 'gM2p', 'gM2n')[0] * 100, IL: mag(sc(vd(v, 'gM3p', 'gM3n'), 100)), VL: mag(vd(v, 'gM4p', 'gM4n')), f: out.f, Pg: out.Pg, T: out.Tm, Iarm: out.Ia, Kp: out.Kp, J4: v('mJ4')[0], A2: v('mA2')[0], J3: v('mJ3')[0], M3b: v('mM3b')[0], J1: v('mJ1')[0], J2: v('mJ2')[0], J6: v('mJ6')[0], J5: v('mJ5')[0]};
    st.rd = rd; return rd;
  },
  draw(st, r) {
    const on = st.mcb && !st.trip, o = on, k = 1 / 1.6, T2 = (x, y, t, fs = 13, a = 'middle', w = 700) => TX(x, y, t, fs, a, w);
    const l = (pts, sw = 2.2) => L2(pts, sw), d2 = (a, b, c, e) => dash(a, b, c, e, 1.6);
    let s = `${cabMG(3040, 1460)}${bedMG(st, 300, 2840, ['DIRECT CURRENT · 115V', 'dc'], ['SYNCHRONOUS · 200V 3φ', 'ac'])}<rect x="6" y="6" width="3028" height="1448" rx="6" fill="#d9dcd8" stroke="#9aa09c" stroke-width="4"/>
     ${[[50, 40], [1520, 40], [2990, 40], [50, 1420], [1520, 1420], [2990, 1420]].map(([x, y]) => screw(x, y)).join('')}
     ${TX(640, 86, 'DC MOTOR (SHUNT/COMPOUND WINDING)', 44, 'middle', 500)}${TX(1480, 80, '<tspan text-decoration="underline">MODEL MG−5214</tspan>', 32)}${TX(2360, 86, 'AC GENERATOR (SYNCHRONOUS MACHINE)', 44, 'middle', 500)}
     <g transform="translate(0 120) scale(1.6)">
     ${meterMG(78, 5, 170, 125, 'V', 'DC VOLTS', 150, o ? r.V : 0, k)}${meterMG(268, 5, 168, 125, 'A', 'DC AMPERE', 1, o ? r.If : 0, k)}${meterMG(455, 5, 168, 125, 'A', 'DC AMPERE', r.r10 ? 10 : 5, o ? r.Ia : 0, k)}${tachoMG(642, 5, 194, 125, Math.abs(r.N || 0), o, k)}${T2(668, 150, 'R.P.M', 11)}
     ${meterMG(1095, 5, 168, 125, 'V', 'DC VOLTS', 150, o ? r.Vx : 0, k)}${meterMG(1280, 5, 167, 125, 'A', 'DC AMPERE', 1, o ? r.Ix : 0, k)}${meterMG(1466, 5, 166, 125, 'A', 'AC AMPERE', 1, o ? r.IL : 0, k)}${meterMG(1651, 5, 167, 125, 'V', 'AC VOLTS', 300, o ? r.VL : 0, k)}
     ${T2(122, 182, 'M−1')}${T2(310, 182, 'M−2')}${T2(517, 182, 'M−3')}${T2(1135, 182, 'M−1')}${T2(1320, 182, 'M−2')}${T2(1506, 182, 'M−3')}${T2(1691, 184, 'M−4')}<path d="M560 196 l8 -14 l8 14 z" fill="none" stroke="#111" stroke-width="1.6"/>
     ${l([[85, 284], [104, 284]])}<circle cx="85" cy="284" r="4" fill="#fff" stroke="#111" stroke-width="1.6"/>${l([[85, 490], [104, 490]])}<circle cx="85" cy="490" r="4" fill="#fff" stroke="#111" stroke-width="1.6"/>
     ${d2(112, 284, 153, 284)}${d2(112, 490, 153, 490)}${l([[162, 284], [184, 284]])}${nfb(200, 284, k)}${l([[216, 284], [238, 284]])}${l([[162, 490], [184, 490]])}${nfb(200, 490, k)}${l([[216, 490], [238, 490]])}${T2(200, 266, 'NFB', 12)}
     ${d2(200, 292, 200, 628)}${d2(200, 628, 236, 628)}<text x="80" y="388" font-size="12" font-weight="700" fill="#111" transform="rotate(90 80 388)" text-anchor="middle">DC 0 ~ 120V SOURCE</text><text x="152" y="388" font-size="13" font-weight="700" fill="#111" transform="rotate(-90 152 388)" text-anchor="middle">INPUT</text>
     ${l([[247, 293], [247, 373]])}${l([[247, 403], [247, 481]])}<circle cx="247" cy="388" r="15" fill="${o && st.motor ? '#ff3b2f' : '#6a1a14'}" stroke="#111" stroke-width="2.4"/>${T2(272, 393, 'FL', 12, 'start')}
     ${l([[247, 275], [247, 228], [367, 228]])}${d2(376, 228, 376, 262)}${l([[385, 228], [547, 228]])}${d2(556, 228, 600, 228)}${l([[609, 228], [640, 228]])}${coil(640, 228, 760, 228, 5, '#111', 2.2)}${l([[760, 228], [801, 228]])}${T2(672, 210, '1', 11)}${T2(737, 210, '2', 11)}${T2(700, 252, 'SERIES FIELD', 11)}
     ${d2(810, 228, 853, 228)}${l([[853, 237], [853, 300]])}<circle cx="853" cy="327" r="26" fill="#f3f3ef" stroke="#111" stroke-width="2.4"/>${T2(853, 332, 'ARM', 13)}<rect x="846" y="298" width="14" height="7" fill="#111"/><rect x="846" y="349" width="14" height="7" fill="#111"/>${T2(840, 296, '1', 11)}${T2(840, 370, '2', 11)}${l([[853, 356], [853, 384]])}
     ${l([[853, 402], [853, 420]])}${zig(853, 420, 853, 480, 4, 7, 2)}<path d="M838 470 L868 430 m-6 0 l6 0 l0 6" fill="none" stroke="#111" stroke-width="1.8"/>${T2(880, 450, 'RH−2', 10, 'start')}${T2(880, 462, '(10Ω)', 10, 'start')}${l([[853, 480], [853, 546]])}
     ${d2(810, 555, 853, 555)}${l([[801, 555], [775, 555]])}${capH(765, 555, k)}${l([[755, 555], [376, 555], [247, 555], [247, 499]])}${T2(765, 540, 'MC', 10)}
     ${l([[376, 271], [376, 290]])}${coilV(376, 290, 365, k)}${l([[376, 365], [376, 384]])}${T2(360, 296, '1', 11)}${T2(360, 370, '2', 11)}${T2(400, 325, 'SHUNT', 9, 'start')}${T2(400, 336, 'FIELD', 9, 'start')}
     ${l([[376, 402], [376, 420]])}${zig(376, 420, 376, 478, 4, 7, 2)}<path d="M362 470 L390 432" fill="none" stroke="#111" stroke-width="1.8"/>${l([[376, 420], [350, 420], [350, 478], [376, 478]], 1.4)}${T2(400, 452, 'RH−1', 10, 'start')}${T2(400, 464, '(300Ω)', 10, 'start')}${l([[376, 478], [376, 500]])}<circle cx="376" cy="513" r="13" fill="#f3f3ef" stroke="#111" stroke-width="2"/>${T2(376, 517, 'FL', 10)}${l([[376, 526], [376, 555]])}
     ${l([[470, 228], [470, 430], [500, 430]])}${capH(510, 430, k)}${l([[520, 430], [580, 430]])}<line x1="586" y1="421" x2="610" y2="421" stroke="#111" stroke-width="2.4"/>${l([[616, 430], [660, 430]])}<line x1="664" y1="427" x2="686" y2="427" stroke="#111" stroke-width="2.4"/>${l([[690, 430], [722, 430], [722, 476]])}
     <circle cx="722" cy="490" r="14" fill="#f3f3ef" stroke="#111" stroke-width="2"/>${T2(722, 494, 'MC', 10)}${l([[722, 504], [722, 555]])}${l([[560, 430], [560, 490], [588, 490]])}${capH(598, 490, k)}${l([[608, 490], [635, 490], [635, 430]])}${T2(510, 414, 'FL', 10)}${T2(598, 414, 'START', 10)}${T2(675, 414, 'STOP', 10)}${T2(598, 512, 'MC', 10)}
     ${pilot(130, 553, o, k)}${toggleMG(130, 655, st.mcb, 'mcb', 'MAIN', k)}${dblMG(268, 655, st.motor, 'motor', 'MOTOR', k)}${knobMG(458, 655, st.rh1 / 300, 'SHUNT FIELD (RH−1)', '(300Ω)', k * .66, 1)}${pushMG(610, 648, 'start', 'START', st.mc, k)}${pushMG(723, 648, 'stop', 'STOP', 0, k)}${knobMG(890, 655, st.rh2 / 10, 'ARMATURE (RH−2)', '(10Ω)', k * .66, 1)}
     <line x1="880" y1="327" x2="1026" y2="327" stroke="#111" stroke-width="7"/><line x1="880" y1="327" x2="1026" y2="327" stroke="#d9dcd8" stroke-width="3" stroke-dasharray="12 8" stroke-dashoffset="${-(st.ang || 0) * 40}"/>
     <circle cx="1088" cy="327" r="62" fill="none" stroke="#111" stroke-width="1.8" stroke-dasharray="6 5"/>${T2(1048, 332, 'ROTOR', 11)}<g transform="rotate(${(st.ang || 0) * 57.3} 1088 327)"><line x1="1088" y1="272" x2="1088" y2="382" stroke="#999" stroke-width="1"/></g>${coilV(1100, 295, 360, k)}
     ${l([[1100, 295], [1100, 273], [1150, 273]])}${l([[1100, 327], [1150, 318]])}${l([[1100, 360], [1100, 380], [1150, 380]])}
     <circle cx="1158" cy="273" r="9" fill="#f3f3ef" stroke="#111" stroke-width="1.8"/><circle cx="1158" cy="318" r="9" fill="#f3f3ef" stroke="#111" stroke-width="1.8"/><circle cx="1158" cy="380" r="9" fill="#f3f3ef" stroke="#111" stroke-width="1.8"/>
     ${l([[1167, 318], [1251, 320]])}${d2(1260, 320, 1300, 320)}${l([[1309, 320], [1330, 320], [1330, 400]])}${swV(1330, 425, st.excsw, k)}${l([[1330, 450], [1328, 461]])}${l([[1328, 479], [1328, 520]])}<circle cx="1328" cy="525" r="5" fill="#fff" stroke="#111" stroke-width="1.6"/>${T2(1342, 540, '−', 16)}
     ${l([[1167, 380], [1191, 380], [1191, 400]])}${swV(1191, 425, st.excsw, k)}${l([[1191, 450], [1191, 461]])}${l([[1191, 479], [1191, 520]])}<circle cx="1191" cy="525" r="5" fill="#fff" stroke="#111" stroke-width="1.6"/>${T2(1191, 545, '+', 16)}
     ${T2(1260, 500, 'EXCITING', 11)}${T2(1260, 513, 'SOURCE', 11)}${T2(1260, 526, 'DC 0 ~ 120V', 11)}${d2(1200, 425, 1375, 425)}${d2(1375, 425, 1375, 655)}${d2(1375, 655, 1346, 655)}
     ${coil(1420, 312, 1420, 405, 4, '#111', 2.2)}${coil(1420, 312, 1488, 290, 4, '#111', 2.2)}${coil(1420, 312, 1358, 282, 4, '#111', 2.2)}${T2(1460, 268, 'STATOR', 11)}${T2(1406, 364, 'A', 11)}${T2(1462, 318, 'B', 11)}${T2(1378, 278, 'C', 11)}
     ${l([[1358, 282], [1358, 236], [1391, 236]])}${d2(1400, 236, 1440, 236)}${l([[1449, 236], [1565, 236]])}${nfb(1578, 236, k)}${l([[1591, 236], [1785, 236], [1785, 396]])}
     ${l([[1488, 290], [1565, 290]])}${nfb(1578, 290, k)}${l([[1591, 290], [1738, 290], [1738, 396]])}${l([[1420, 405], [1500, 405], [1500, 340], [1565, 340]])}${nfb(1578, 340, k)}${l([[1591, 340], [1682, 340], [1682, 396]])}
     ${l([[1420, 312], [1395, 335], [1395, 425], [1540, 425], [1540, 375], [1630, 375], [1630, 396]])}${T2(1470, 442, 'NEUTRAL LINE', 10)}${d2(1578, 244, 1578, 640)}${d2(1578, 640, 1520, 640)}
     ${[[1630, 'N'], [1682, 'A'], [1738, 'B'], [1785, 'C']].map(([x, t]) => l([[x, 414], [x, 460]]) + T2(x + 8, 455, t, 10, 'start')).join('')}<rect x="1600" y="460" width="218" height="100" fill="#f3f3ef" stroke="#111" stroke-width="2"/>${T2(1709, 492, 'VARIABLE LOAD', 14)}${T2(1709, 510, '3−WAY', 14)}${T2(1709, 534, '(375Ω~2kΩ)', 12)}
     ${knobMG(1195, 655, st.exc / 120, '', '', k * .66)}${T2(1230, 748, 'EXCITING SOURCE  DC 0 ~ 120V', 12)}${smallTog(1330, 655, st.excsw, 'excsw', '', k)}${T2(1330, 705, 'EXCITING', 11)}${dblMG(1470, 660, st.out, 'out', 'OUTPUT', k * .8)}
     ${['s1', 's2', 's3', 's4'].map((q, i) => smallTog(1611 + i * 64, 660, st[q], q, ['S−1 2kΩ', 'S−2 2kΩ', 'S−3 1.2kΩ', 'S−4 1.2kΩ'][i], k)).join('')}${l([[1611, 702], [1611, 712], [1650, 712]], 1.4)}${T2(1705, 717, 'LOAD CONTROL', 13)}${l([[1760, 712], [1800, 712], [1800, 702]], 1.4)}
     ${st.trip ? `<rect x="60" y="738" width="300" height="34" rx="5" fill="#9a1d14"/>${T2(210, 760, '', 0)}<text x="210" y="761" font-size="16" font-weight="800" text-anchor="middle" fill="#fff">OVERLOAD TRIP · MAIN</text>` : ''}
     </g>`;
    return s;
  },
  readouts: r => [['M-1 V', r.V, 'V'], ['M-2 If', r.If, 'A'], ['M-3 Ia', r.Ia, 'A'], ['N', Math.abs(r.N), 'rpm'], ['G Vf', r.Vx, 'V'], ['G If', r.Ix, 'A'], ['G IL', r.IL, 'A'], ['G VL', r.VL, 'V'], ['f', r.f, 'Hz']],
  exps: (() => {
    const M = [['srcP', 'dP'], ['srcN', 'dN'], ['mM1p', 'mJ1'], ['mM1n', 'mJ2'], ['mM2p', 'mM2a'], ['mM2n', 'mM2b'], ['m10A', 'mM3a'], ['mCOM', 'mM3b']],
      CMP = [['mJ3', 'mJ4'], ['mJ5', 'mJ6']], SH = [['mJ4', 'mM3b'], ['mJ5', 'mJ6']], REV = [['mJ3', 'mJ6'], ['mJ4', 'mJ5']],
      G = [['gM1p', 'gJ1'], ['gM1n', 'gJ2'], ['gM2p', 'gM2a'], ['gM2n', 'gM2b'], ['gM3p', 'gM3a'], ['gM3n', 'gM3b'], ['gM4p', 'gJ3'], ['gM4n', 'gJ4']];
    return [
      {id: 'cmp', t: ['التجربة 2: خواص الحمل لمحرك DC مركّب', 'Exp. 2: Load characteristics of the DC compound motor'], w: [...M, ...CMP, ...G],
        note: ['ابدأ بـ RH-1 على الصفر وRH-2 على الأعلى. شغّل MAIN وMOTOR واضبط المصدر على 60V ثم اضغط START وارفعه إلى 115V. اجعل RH-2 صفراً واضبط RH-1 لتحصل على 1800 دورة/دقيقة. للحمل: شغّل EXCITING وOUTPUT وS-1~S-3.', 'Start with RH-1 at zero and RH-2 at maximum. Turn MAIN and MOTOR on, set the source to 60 V, press START and raise it to 115 V. Set RH-2 to zero and adjust RH-1 for 1800 rpm. For load switch EXCITING, OUTPUT and S-1~S-3 on.'],
        cols: [['V', 'E (V)'], ['Iin', 'I (A)'], ['N', 'N (rpm)']]},
      {id: 'sh', t: ['التجربة 2ب: خواص الحمل لمحرك DC توازي', 'Exp. 2b: Load characteristics of the DC shunt motor'], w: [...M, ...SH, ...G],
        note: ['افتح وصلة J3–J4 ووصّل J4 بطرف المجال المتوالي رقم 1 (مقبس M-3 الثاني)، فيصبح المحرك توازياً. كرّر القياسات بلا حمل وبحمل كامل.', 'Remove the J3–J4 link and connect J4 to series-field terminal 1 (the second M-3 jack): the motor becomes a shunt motor. Repeat the no-load and full-load readings.'],
        cols: [['V', 'E (V)'], ['Iin', 'I (A)'], ['N', 'N (rpm)']]},
      {id: 'loss', t: ['التجربة 3: الخسائر والكفاءة لمحرك DC مركّب', 'Exp. 3: Loss & efficiency of the DC compound motor'], w: [...M, ...CMP, ...G],
        note: ['سجّل V وIf وIa والسرعة بلا حمل وبحمل كامل. خسائر النحاس = Ia²(Ra + Rse) + V·If، والكفاءة = (الدخل − الخسائر)/الدخل.', 'Record V, If, Ia and speed at no load and full load. Copper losses = Ia²(Ra + Rse) + V·If; efficiency = (input − losses)/input.'],
        cols: [['V', 'V'], ['If', 'If'], ['Ia', 'Ia'], ['N', 'N'], ['Pin', 'P in (W)']]},
      {id: 'rev', t: ['التجربة 4: تغيير اتجاه الدوران وتيار البدء', 'Exp. 4: Direction of rotation and starting current'], w: [...M, ...REV, ...G],
        note: ['سجّل الاتجاه الأمامي بـ J3–J4 وJ5–J6، ثم أطفئ MOTOR ووصّل J3–J6 وJ4–J5 فتنعكس قطبية المنتج. لاحظ أعلى تيار على M-3 لحظة الضغط على START.', 'Record the forward direction with J3–J4 and J5–J6, then switch MOTOR off and link J3–J6 and J4–J5 to reverse the armature. Watch the peak current on M-3 when you press START.'],
        cols: [['dir', tx('الاتجاه', 'Direction')], ['Ia', 'Ia (A)'], ['N', 'N']]},
      {id: 'spd', t: ['التجربة 5: السرعة والعزم لمحرك DC', 'Exp. 5: Speed and torque of a DC motor'], w: [...M, ...CMP, ...G],
        note: ['غيّر فولتية الدخل بخطوات 10V من 60 إلى 120V وسجّل السرعة والتيار، بلا حمل ثم بحمل كامل. العزم T = Kφ·Ia.', 'Change the input voltage in 10 V steps from 60 to 120 V and record speed and current, at no load and at full load. Torque T = Kφ·Ia.'],
        cols: [['V', 'V'], ['Ia', 'Ia'], ['N', 'N'], ['T', 'T (N·m)']]},
      {id: 'sat', t: ['التجربة 6: منحني التشبّع للمولّد التزامني', 'Exp. 6: Saturation curve of the alternator'], w: [...M, ...CMP, ...G],
        note: ['ثبّت السرعة على 1800 دورة/دقيقة، وOUTPUT مطفأ. ارفع مصدر التهييج بخطوات وسجّل تيار التهييج M-2 وفولتية الخط M-4.', 'Hold 1800 rpm with OUTPUT off. Raise the exciting source in steps and record the field current on M-2 and the line voltage on M-4.'],
        cols: [['Ix', 'If (A)'], ['VL', 'V line (V)'], ['N', 'N'], ['f', 'f (Hz)']]},
      {id: 'alt', t: ['التجربة 7: خواص الحمل للمولّد التزامني', 'Exp. 7: Load characteristics of the alternator'], w: [...M, ...CMP, ...G],
        note: ['عند 1800 دورة/دقيقة اضبط الخرج على 200V بلا حمل، ثم شغّل OUTPUT وزد الحمل المقاومي S-1~S-4 مع تثبيت السرعة. الحمل الحثّي والسعوي يحتاجان وحدات خارجية (ED-5605/ED-5609) غير مضافة في المحاكاة بعد.', 'At 1800 rpm set 200 V at no load, then switch OUTPUT on and add resistive load S-1~S-4 while holding the speed. Inductive and capacitive loads need the external units (ED-5605/ED-5609), not yet in the simulation.'],
        cols: [['IL', 'IL (A)'], ['VL', 'V (V)'], ['N', 'N'], ['f', 'f']]},
      {id: 'aloss', t: ['التجربة 8: الخسائر والكفاءة للمولّد التزامني', 'Exp. 8: Loss & efficiency of the alternator'], w: [...M, ...CMP, ...G],
        note: ['سجّل دخل المحرك بلا تحميل للمولّد ثم مع تهييجه ثم بحمل كامل. خرج المولّد = √3·V·I، والكفاءة = الخرج/(الدخل الإضافي للمحرك).', 'Record the motor input with the generator unexcited, excited, and at full load. Generator output = √3·V·I; efficiency = output / extra motor input.'],
        cols: [['Pin', 'P motor (W)'], ['VL', 'V'], ['IL', 'I'], ['Po', 'P gen (W)']]},
      {id: 'yd', t: ['التجربة 9: قدرة الخرج بتوصيل Y', 'Exp. 9: Output power with the Y connection'], w: [...M, ...CMP, ...G],
        note: ['توصيل Y هو التوصيل الافتراضي للوحة MG-5214. اتبع خطوات التجربة 7 واحسب P = √3·VL·IL.', 'Y is the default configuration of MG-5214. Follow the steps of Exp. 7 and compute P = √3·VL·IL.'],
        cols: [['VL', 'VL'], ['IL', 'IL'], ['Po', 'P (W)']]}
    ];
  })(),
  row: r => ({V: r.V, Iin: r.Iin, N: Math.abs(r.N), If: r.If, Ia: r.Ia, Pin: r.Pin, dir: r.N > 5 ? tx('أمامي', 'Forward') : r.N < -5 ? tx('عكسي', 'Reverse') : '—', T: r.T, Ix: r.Ix, VL: r.VL, IL: r.IL, f: r.f, Po: Math.sqrt(3) * r.VL * r.IL})
};

const TRAINERS = [NV7006, NV7012, MG5212, MG5214];

/* ====================== UI ====================== */
let T = TRAINERS[0], E = T.exps[0], S = T.init(), cords = [], pick = null, selCord = -1, rows = [], last = 0, RD = null, viewK = 1;
const store = {get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }};
const save = () => store.set('mhk-mlab2-' + T.id, {cords, e: E.id, rows});
function load(tr) { SND.prev = {}; T = tr; S = T.init(); const d = store.get('mhk-mlab2-' + T.id, {}); cords = (d.cords || []).filter(([a, b]) => jackXY(a) && jackXY(b)); E = T.exps.find(x => x.id === d.e) || T.exps[0]; rows = d.rows || []; pick = null; selCord = -1; RD = null; renderAll(); if (window.XLABR) window.XLABR.onExp(); }
const jackXY = id => T.jacks.find(j => j.id === id);
const jacksAll = () => T.jacks;
const nodeJacks = n => T.jacks.filter(j => (j.n || j.id) === n);
function autoCords(pairs) { const use = {}; const pk = n => { if (T.jacks.find(j => j.id === n)) return n; const js = nodeJacks(n); if (!js.length) return n; const k = use[n] || 0; use[n] = k + 1; return js[k % js.length].id; }; return pairs.map(([a, b]) => [pk(a), pk(b)]); }
function cordPath(a, b) { const A = jackXY(a), B = jackXY(b); if (!A || !B) return ''; const sag = 70 + Math.hypot(A.x - B.x, A.y - B.y) * 0.22; return `M${A.x} ${A.y} C ${A.x} ${A.y + sag}, ${B.x} ${B.y + sag}, ${B.x} ${B.y}`; }
function draw() {
  const net = network(jacksAll(), cords, T.inodes || []);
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
  $('mread').innerHTML = r && S.mcb ? T.readouts(r).map(([n, v, u]) => `<span class="chip" dir="ltr">${n} = ${typeof v === 'string' ? v : fmtN(v)} ${u}</span>`).join('') : `<span class="chip">${tx('شغّل MCB لتظهر القراءات', 'Switch the MCB on to see readings')}</span>`;
  if (S.trip) $('mread').innerHTML = `<span class="chip bad">⚡ ${tx('فصل قاطع MCB بسبب تيار زائد. أعد ضبط الدائرة ثم شغّله.', 'The MCB tripped on overcurrent. Fix the circuit and switch it on again.')}</span>` + $('mread').innerHTML;
}
const lab = n => (T.labs && T.labs[n]) || (/^m[RYB]$/.test(n) ? tx('المحرك ', 'Motor ') + n.slice(1) : n);
const fmtN = v => (v == null || !isFinite(v) ? '—' : Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(2));
function renderAll() {
  $('mtabs').innerHTML = TRAINERS.map(t => `<button type="button" class="tbtn${t === T ? '' : ' ghost'}" data-tr="${t.id}">${bi(t.title[0], t.title[1])}</button>`).join('') +
    `<button type="button" class="tbtn ghost" disabled>MG-5211 · ${bi('بانتظار الدليل', 'manual needed')}</button>`;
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
/* ---------- machine sounds (Web Audio): mains hum, rotor whine, bearing/brush noise, contactor clicks ---------- */
const SND = {on: store.get('mhk-mlab-snd', 1), ctx: null, prev: {}};
function sndInit() {
  if (SND.ctx || !SND.on) { if (SND.ctx && SND.ctx.state === 'suspended') SND.ctx.resume(); return; }
  const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
  const c = SND.ctx = new C(), m = SND.master = c.createGain(); m.gain.value = .55; m.connect(c.destination);
  const g = () => { const x = c.createGain(); x.gain.value = 0; return x; };
  SND.hum = c.createOscillator(); SND.hum.type = 'sine'; SND.hum2 = c.createOscillator(); SND.hum2.type = 'triangle';
  SND.humG = g(); const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 500;
  SND.hum.connect(SND.humG); SND.hum2.connect(lp); lp.connect(SND.humG); SND.humG.connect(m);
  SND.wh = c.createOscillator(); SND.wh.type = 'sawtooth'; SND.whF = c.createBiquadFilter(); SND.whF.type = 'bandpass'; SND.whF.Q.value = 5; SND.whG = g();
  SND.wh.connect(SND.whF); SND.whF.connect(SND.whG); SND.whG.connect(m);
  SND.sh = c.createOscillator(); SND.sh.type = 'sine'; SND.shG = g(); SND.sh.connect(SND.shG); SND.shG.connect(m);
  const b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  SND.nz = c.createBufferSource(); SND.nz.buffer = b; SND.nz.loop = true; SND.nzF = c.createBiquadFilter(); SND.nzF.type = 'bandpass'; SND.nzF.Q.value = .9; SND.nzG = g();
  SND.nz.connect(SND.nzF); SND.nzF.connect(SND.nzG); SND.nzG.connect(m);
  SND.noise = b; [SND.hum, SND.hum2, SND.wh, SND.sh, SND.nz].forEach(o => o.start());
}
function sndClick(strong) {
  const c = SND.ctx; if (!c || !SND.on) return;
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime;
  s.buffer = SND.noise; f.type = 'highpass'; f.frequency.value = strong ? 900 : 2200; g.gain.setValueAtTime(strong ? .9 : .5, t); g.gain.exponentialRampToValueAtTime(.001, t + (strong ? .09 : .04));
  s.connect(f); f.connect(g); g.connect(SND.master); s.start(t, Math.random()); s.stop(t + .12);
}
/* what each trainer sounds like: sp = speed / rated speed, hum = electrical hum level, hz = hum frequency (2 × supply), brush = DC commutator noise */
function sndOf() {
  const r = RD || {}, st = S, on = st.mcb && !st.trip;
  if (T.id === 'nv7012') return {sp: 0, hum: on ? Math.min(1.2, (r.V1 || 0) / 230 * .6 + (r.Is || 0) / 8) : 0, hz: 100, brush: 0, slots: 0};
  const ref = T.id === 'nv7006' ? 157 : 188.5, sp = Math.min(1.3, Math.abs(st.w || 0) / ref);
  if (T.id === 'nv7006') return {sp, hum: on ? Math.min(1.2, (r.I || 0) / 2.1 * .7 + .15 * (r.V || 0) / 415) : 0, hz: 100, brush: 0, slots: 28};
  if (T.id === 'mg5212') return {sp, hum: on && st.mc ? Math.min(1.2, (r.I || 0) / 6.6 * .8 + .1) : 0, hz: 120, brush: sp * .6, slots: 24};
  return {sp, hum: on ? Math.min(1, (r.IL || 0) * 2 + (Math.abs(st.Ifg || 0) > .05 ? .12 * sp : 0)) : 0, hz: 2 * (r.f || 60), brush: sp, slots: 20};
}
function sndUpdate() {
  if (!SND.ctx) return; const c = SND.ctx, t = c.currentTime, k = .08, z = SND.on ? 1 : 0, o = sndOf(), rps = o.sp * (T.id === 'nv7006' ? 25 : 30);
  SND.hum.frequency.setTargetAtTime(Math.max(20, o.hz), t, k); SND.hum2.frequency.setTargetAtTime(Math.max(20, o.hz * 3), t, k);
  SND.humG.gain.setTargetAtTime(z * .14 * o.hum, t, k);
  SND.wh.frequency.setTargetAtTime(Math.max(20, rps * (o.slots || 1)), t, k); SND.whF.frequency.setTargetAtTime(Math.max(40, rps * (o.slots || 1)), t, k);
  SND.whG.gain.setTargetAtTime(z * (o.slots ? .09 : 0) * Math.min(1, o.sp * o.sp), t, k);
  SND.sh.frequency.setTargetAtTime(Math.max(15, rps * 2), t, k); SND.shG.gain.setTargetAtTime(z * .12 * Math.min(1, o.sp), t, k);
  SND.nzF.frequency.setTargetAtTime(500 + 2600 * Math.min(1, o.sp), t, k); SND.nzG.gain.setTargetAtTime(z * (.05 * Math.min(1, o.sp) + .1 * o.brush), t, k);
  const keys = ['mcb', 'mc', 'motor', 'out', 'excsw', 'trip', 's1', 's2', 's3', 's4', 'lock'];
  keys.forEach(q => { if (SND.prev[q] !== undefined && SND.prev[q] !== S[q]) sndClick(q === 'mcb' || q === 'mc' || q === 'trip' || q === 'motor' || q === 'out'); SND.prev[q] = S[q]; });
}
function loop(now) {
  const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now;
  const net = network(jacksAll(), cords, T.inodes || []);
  RD = T.step(S, net, dt || 0.016);
  draw(); sndUpdate();
  requestAnimationFrame(loop);
}
document.addEventListener('DOMContentLoaded', () => {
  if (!$('mpanel')) return;
  $('mtabs').addEventListener('click', async e => { const b = e.target.closest('[data-tr]'); if (!b) return;
    const t = TRAINERS.find(x => x.id === b.dataset.tr);
    if (t !== TRAINERS[0] && window.mhkSimGate && !(await window.mhkSimGate('vlab/machines:' + t.id))) return;   // panels after the first may be paid
    if (t === TRAINERS[0] && window.mhkPanelFree) window.mhkPanelFree();
    load(t); });
  $('mexp').addEventListener('change', e => { E = T.exps.find(x => x.id === e.target.value); save(); renderAll(); if (window.XLABR) window.XLABR.onExp(); });
  $('mpanel').addEventListener('pointerdown', e => {
    const ac = e.target.closest('[data-act]'); if (ac && ac.dataset.act !== 'mcb') { if (T.act) T.act(S, ac.dataset.act); draw(); return; }
    if (e.target.closest('.mcb') || (ac && ac.dataset.act === 'mcb')) { if (S.trip) { S.trip = 0; S.tripT = 0; } S.mcb = S.mcb ? 0 : 1; draw(); return; }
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
  $('mrec').onclick = () => { if (!RD || !S.mcb) return; const r = T.row(RD, E); r._e = E.id; rows.push(r); save(); table(); if (window.XLABR) window.XLABR.onRecord(rows.filter(x => x._e === E.id).length); };
  $('mrst').onclick = () => { rows = rows.filter(r => r._e !== E.id); save(); table(); if (window.XLABR) window.XLABR.onClear(); };
  $('mcsv').onclick = () => { if (window.XLABR) return window.XLABR.excel(); const cols = E.cols, R = rows.filter(r => r._e === E.id), csv = [cols.map(c => c[1]).join(',')].concat(R.map(r => cols.map(c => typeof r[c[0]] === 'number' ? r[c[0]].toFixed(3) : r[c[0]]).join(','))).join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], {type: 'text/csv'})); a.download = T.id + '-' + E.id + '.csv'; a.click(); };
  $('mctl').addEventListener('input', e => { const k = e.target.dataset.c; if (!k) return; S[k] = e.target.type === 'checkbox' ? (e.target.checked ? 1 : 0) : +e.target.value; const b = document.querySelector(`[data-v="${k}"]`); if (b) b.textContent = S[k]; });
  const sb = () => { $('msnd').innerHTML = SND.on ? '🔊 ' + bi('الصوت', 'Sound') : '🔇 ' + bi('الصوت', 'Sound'); }; sb();
  $('msnd').onclick = () => { SND.on = SND.on ? 0 : 1; store.set('mhk-mlab-snd', SND.on); if (SND.on) sndInit(); sb(); };
  $('ml').addEventListener('pointerdown', sndInit, true);
  $('mzin').onclick = () => { viewK = Math.min(2.5, viewK * 1.25); $('mpanel').style.width = (100 * viewK) + '%'; };
  $('mzout').onclick = () => { viewK = Math.max(1, viewK / 1.25); $('mpanel').style.width = (100 * viewK) + '%'; };
  new MutationObserver(renderAll).observe(document.documentElement, {attributes: true, attributeFilter: ['data-lang']});
  const qs = new URLSearchParams(location.search), q = qs.get('t'), qe = qs.get('e');
  const want = TRAINERS.find(t => t.id === q) || TRAINERS[0];
  load(TRAINERS[0]);                                   // a link to a later panel opens it only after the access check
  const pickExp = () => { if (qe && T.exps.find(x => x.id === qe)) { E = T.exps.find(x => x.id === qe); save(); renderAll(); } };
  if (want === TRAINERS[0]) pickExp();
  else setTimeout(async () => { if (!window.mhkSimGate || await window.mhkSimGate('vlab/machines:' + want.id)) { load(want); pickExp(); } }, 1500);
  requestAnimationFrame(loop);
});

/* ---------------- experiment report (assets/xlab-report.js) ---------------- */
const mlabl = id => lab(id);
/* theoretical relations used to check each recorded row (calculated from the other readings or from the machine data) */
const MTH = {
  'nv7006-nl': r => ({W: r.WA + r.WB, pf: r.W / (Math.sqrt(3) * r.V * r.I)}),
  'nv7006-br': r => ({W: r.WA + r.WB, pf: r.W / (Math.sqrt(3) * r.V * r.I)}),
  'nv7006-slip': r => ({Ns: 120 * 50 / 4, s: 100 * (1500 - r.N) / 1500}),
  'mg5212-st': r => ({s: 100 * (1800 - r.N) / 1800}),
  'mg5212-pf': r => ({pf: r.W / (r.V * r.I)}),
  'mg5212-eff': r => ({eta: 100 * r.Po / r.W}),
  'mg5214-sat': r => ({f: r.N / 30}),
  'mg5214-alt': r => ({f: r.N / 30}),
  'mg5214-yd': r => ({Po: Math.sqrt(3) * r.VL * r.IL}),
  'nv7012-pe': r => ({A2: r.A1})
};
const MTX = {
  'nv7006-nl': ['W0 = WA + WB (طريقة الواطميترين)، cosφ0 = W0 / (√3 V0 I0).', 'W0 = WA + WB (two-wattmeter method), cosφ0 = W0 / (√3 V0 I0).'],
  'nv7006-br': ['Wsc = WA + WB، cosφsc = Wsc / (√3 Vsc Isc). من هذا الاختبار تحسب مقاومة ومفاعلة الملفات المكافئة.', 'Wsc = WA + WB, cosφsc = Wsc / (√3 Vsc Isc). The equivalent winding resistance and reactance come from this test.'],
  'nv7006-slip': ['السرعة التزامنية Ns = 120 f / P = 120 × 50 / 4 = 1500 rpm، والانزلاق S = (Ns − Nr) / Ns × 100%.', 'Synchronous speed Ns = 120 f / P = 120 × 50 / 4 = 1500 rpm, and slip S = (Ns − Nr) / Ns × 100 %.'],
  'mg5212-st': ['المحرك 4 أقطاب على 60 Hz فسرعته التزامنية 1800 rpm، والانزلاق S = (1800 − N) / 1800 × 100%.', 'The motor has 4 poles on 60 Hz, so Ns = 1800 rpm and slip S = (1800 − N) / 1800 × 100 %.'],
  'mg5212-pf': ['معامل القدرة لمحرك أحادي الطور cosφ = W / (V I).', 'Single-phase power factor cosφ = W / (V I).'],
  'mg5212-eff': ['الكفاءة η = P out / P in × 100%، والفرق بينهما هو مفاقيد النحاس والحديد والاحتكاك.', 'Efficiency η = P out / P in × 100 %; the difference is copper, iron and friction loss.'],
  'mg5214-sat': ['تردد المولّد التزامني f = P N / 120، وللمولّد ذي 4 أقطاب f = N / 30.', 'Alternator frequency f = P N / 120; with 4 poles f = N / 30.'],
  'mg5214-alt': ['تردد المولّد التزامني f = P N / 120 = N / 30 لأربعة أقطاب، وجهد الأطراف يهبط مع الحمل بسبب ممانعة المنتج.', 'Alternator frequency f = P N / 120 = N / 30 for 4 poles; the terminal voltage falls with load through the armature impedance.'],
  'mg5214-yd': ['قدرة الحمل المقاومي المتوازن P = √3 VL IL.', 'Balanced resistive load power P = √3 VL IL.'],
  'nv7012-pe': ['محولتان بنسبة تحويل متساوية وممانعة متساوية تتقاسمان الحمل بالتساوي، فيتساوى A1 و A2.', 'Two transformers with equal ratio and impedance share the load equally, so A1 equals A2.']
};
const mkey = () => T.id + '-' + E.id;
if (window.XLABR) window.XLABR.use({
  id: 'machines', noIdx: true, eid: () => T.id + '-' + E.id, idx: () => T.exps.indexOf(E) + 1, title: () => [`${T.title[0]} — ${E.t[0]}`, `${T.title[1]} — ${E.t[1]}`],
  aim: () => [`تنفيذ «${E.t[0]}» على لوحة ${T.title[0]}، وتسجيل القراءات وتحليلها.`, `Carry out "${E.t[1]}" on the ${T.title[1]} panel, record the readings and analyse them.`],
  theory: () => (MTX[mkey()] ? [E.note[0] + ' ' + MTX[mkey()][0], E.note[1] + ' ' + MTX[mkey()][1]] : E.note), tol: 0.03,
  steps: () => [['أطفئ MCB وارفع كل الأسلاك.', 'Switch the MCB off and remove all cords.']].concat(E.w.map(([a, b]) => [`وصّل ${mlabl(a)} ← ${mlabl(b)}`, `Connect ${mlabl(a)} → ${mlabl(b)}`]), [E.note, ['شغّل MCB، واضبط أدوات اللوحة كما في التجربة، وسجّل القراءات في كل خطوة.', 'Switch the MCB on, set the panel controls as the experiment asks and record the readings at each step.']]),
  conn: () => E.w.map(([a, b]) => `${mlabl(a)} ↔ ${mlabl(b)}`),
  cols: () => { const f = MTH[mkey()], r0 = rows.find(r => r._e === E.id), th = f && r0 ? f(r0) : {}; return E.cols.map(c => ({h: c[1], th: c[0] in th, ta: c[0] === 's' ? 0.3 : 0})); },
  rows: () => { const f = MTH[mkey()]; return rows.filter(r => r._e === E.id).map(r => { let th = {}; try { th = f ? f(r) : {}; } catch (e) {} return E.cols.map(c => [r[c[0]], c[0] in th && isFinite(th[c[0]]) ? th[c[0]] : null]); }); },
  tasks: () => [...document.querySelectorAll('#mchk li')].map(li => ({ok: li.classList.contains('ok'), t: li.textContent.replace(/^\s*\S+\s*/, '')})),
  parts: () => [$('mpanel')],
  // the bench wired for this experiment (cords as «توصيل تلقائي» would place them), drawn once and restored
  setupPic: async grab => {
    if (!E.w || !E.w.length) return null;
    const c0 = cords, s0 = S; let s1; try { s1 = structuredClone(S); } catch (e) { s1 = Object.assign({}, S); }
    try { cords = autoCords(E.w); S = s1; if (E.setup) Object.assign(S, E.setup); S.mcb = 0; draw(); return await grab(); }
    finally { cords = c0; S = s0; draw(); }
  }
});
window.MLAB = {TRAINERS, network, solve, imY, imTorque, IM, cx, mag, get S() { return S; }, get RD() { return RD; }, get cords() { return cords; }};
})();

/* DEL 003 digital trainer simulator: chip blocks with every pin on a jack, logic switches, LEDs, 7-segment displays,
   clock generator, debounced pulse buttons, logic tester, +5 V / GND rails and two test sockets.
   TTL behaviour: an unconnected input reads 1; two outputs tied together give a clash. Chips come from vlab-logic.js. */
(function () {
'use strict';
const $ = id => document.getElementById(id);
const L = () => (document.documentElement.dataset.lang === 'en' ? 1 : 0);
const bi = (a, e) => `<span lang="ar">${a}</span><span lang="en">${e}</span>`;
const tx = (a, e) => (L() ? e : a);
const ICS = window.VLOGIC.ICS;
const XM = window.MHKXM || null; let xmMsg = null;   // the trainer inside an exam (exam/sim.js): every aid is off
const store = {get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }};

/* ---------------- board layout: traced from the DEL 003 photo (photo pixels × 2), 1988 × 1310 ---------------- */
const COLX = [78, 436, 792, 1102], ROWS = [{t: 150, f0: 184, f1: 300, b: 326}, {t: 410, f0: 440, f1: 556, b: 582}, {t: 666, f0: 698, f1: 812, b: 838}, {t: 940, f0: 972, f1: 1076, b: 1100}];
const BLOCKS = [
  ['jk1', '7476', 'J-K FLIP FLOP', 0, 0], ['jk2', '7476', 'J-K FLIP FLOP', 1, 0], ['and', '7408', 'AND GATE', 2, 0], ['nand', '7400', 'NAND GATE', 3, 0],
  ['cmp', '7485', 'Comparator', 0, 1], ['add', '7483', '4-bit Full Adder', 1, 1], ['nor', '7402', 'NOR GATE', 2, 1], ['not1', '7404', 'NOT GATE', 3, 1],
  ['dec', '7442', 'BCD -TO- Decimal|DECODER', 0, 2], ['enc', '74147', 'Decimal -TO- BCD|ENCODER', 1, 2], ['or', '7432', 'OR GATE', 2, 2], ['not2', '7404', 'NOT GATE', 3, 2],
  ['tb14', '', '14 - PIN|TEST BOARD', 0, 3], ['tb16', '', '16 - PIN|TEST BOARD', 1, 3], ['d', '7474', 'D-TYPE|FLIP FLOP', 2, 3], ['xor', '7486', 'XOR GATE', 3, 3]
].map(([id, chip, title, c, r]) => ({id, chip, title, c, r, x: COLX[c], row: ROWS[r]}));
const TB = {tb14: ['7410', '7411', '7427', '74266', '7490', '7408', '7432', '7400', '7402', '7486', '7404', '7474'], tb16: ['74153', '74138', '74151', '7483', '7485', '7442', '74147', '7476']};
const PITCH = 32, CHIPW = 72;
// jack labels printed on the real board where they differ from the data-sheet names
const LBL = {'7476': {1: 'CK', 2: 'PR', 3: 'CLR', 4: 'J', 6: 'CK', 7: 'PR', 8: 'CLR', 9: 'J', 10: 'Q̄', 11: 'Q', 12: 'K', 14: 'Q̄', 15: 'Q', 16: 'K'},
  '7474': {1: 'CLR', 2: 'D', 3: 'CK', 4: 'PR', 5: 'Q', 6: 'Q̄', 8: 'Q̄', 9: 'Q', 10: 'PR', 11: 'CK', 12: 'D', 13: 'CLR'},
  '7432': {13: '4A', 12: '4B', 10: '3A', 9: '3B'}, '7486': {13: '4A', 12: '4B', 10: '3A', 9: '3B'}, '74147': {15: ''}};
const xesc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function blockPins(b, chip, tbn) {
  const ic = ICS[chip], n = ic ? ic.pins : tbn, half = n / 2, out = [], test = !b.chip;
  for (let p = 1; p <= n; p++) {
    const bottom = p <= half, k = bottom ? p - 1 : n - p, pw = !test && ic && p === ic.vcc, gd = !test && ic && p === ic.gnd, L = LBL[chip] || {};
    // no chip takes its supply from the board by itself: the student patches the chip's VCC jack to +5 V and its GND jack to ground, as in the lab
    out.push({id: `${b.id}.${p}`, x: b.x + k * PITCH, y: bottom ? b.row.b : b.row.t, c: pw ? 'r' : gd ? 'b' : test ? 'u' : bottom ? 'y' : 'g',
      lab: test ? String(p) : pw ? 'VCC' : gd ? 'GND' : (p in L ? L[p] : (ic.lbl[p] || '')), ly: bottom ? 30 : -20, fs: 14, r: 11, pin: p, blk: b.id});
  }
  return out;
}
const CLKS = [['C1', 1, '1 Hz'], ['C100', 100, '100 Hz'], ['C500', 500, '500 Hz'], ['C1k', 1e3, '1 KHz'], ['C100k', 1e5, '100 KHz'], ['C500k', 5e5, '500 KHz'], ['C1M', 1e6, '1 MHz']];
function jacksFor(S) {
  const J = [];
  BLOCKS.forEach(b => J.push(...blockPins(b, b.chip || S.tb[b.id], b.id === 'tb16' ? 16 : 14)));
  for (let i = 1; i <= 12; i++) {
    const col = i <= 6 ? 0 : 1, row = (i - 1) % 6, y = 604 + row * 50;
    J.push({id: 'L' + i, x: col ? 1540 : 1428, y, c: 'r', r: 12});
    J.push({id: 'S' + i, x: col ? 1816 : 1686, y, c: 'r', r: 12});
  }
  ['A', 'B', 'C', 'D'].forEach((q, k) => { J.push({id: 'D1' + q, x: 1424 + k * 37, y: 1246, c: 'g', lab: q, ly: 30, fs: 14, r: 12}); J.push({id: 'D2' + q, x: 1568 + k * 37, y: 1246, c: 'g', lab: q, ly: 30, fs: 14, r: 12}); });
  J.push({id: 'PRB', x: 1548, y: 392, c: 'y', r: 12});
  CLKS.forEach(([id], k) => J.push({id, x: 1800, y: 232 + k * 34, c: 'y', r: 12}));
  J.push({id: 'P1', x: 1744, y: 974, c: 'r', r: 12}, {id: 'P2', x: 1744, y: 1124, c: 'r', r: 12});
  for (let i = 0; i < 8; i++) { J.push({id: 'V' + i, n: 'VCC', x: 330 + i * 28, y: 84, c: 'r', r: 12}, {id: 'V' + (i + 8), n: 'VCC', x: 980 + i * 28, y: 90, c: 'r', r: 12});
    J.push({id: 'G' + i, n: 'GND', x: 300 + i * 28, y: 1214, c: 'b', r: 12}, {id: 'G' + (i + 8), n: 'GND', x: 980 + i * 28, y: 1214, c: 'b', r: 12}); }
  return J;
}
/* ---------------- logic solver ---------------- */
function nets(J, cords) {
  const par = {}, f = k => (par[k] === undefined ? (par[k] = k) : par[k] === k ? k : (par[k] = f(par[k])));
  J.forEach(j => { const x = f(j.id); if (j.n) { const y = f(j.n); if (x !== y) par[x] = y; } }); f('VCC'); f('GND');
  cords.forEach(([a, b]) => { const x = f(a), y = f(b); if (x !== y) par[x] = y; });
  return f;
}
const FFST = {};
function evaluate(S, J, cords) {
  const f = nets(J, cords), on = S.power;
  const pinsOf = {}; J.forEach(j => { if (j.blk) (pinsOf[j.blk] = pinsOf[j.blk] || {})[j.pin] = j.id; });
  const chipOf = b => b.chip || S.tb[b.id];
  const fed = b => { const ic = ICS[chipOf(b)], P = pinsOf[b.id]; return !!(ic && P && f('VCC') !== f('GND') && f(P[ic.vcc]) === f('VCC') && f(P[ic.gnd]) === f('GND')); };
  const live = {}; BLOCKS.forEach(b => { live[b.id] = on && fed(b); if (!live[b.id]) delete FFST[b.id]; });   // an unpowered chip drives nothing and forgets its state
  // drivers: node -> list of values
  let out = S.out || {};
  const read = (drv, id) => { const r = f(id), d = drv[r]; if (!d || !d.length) return null; if (d.some(v => v !== d[0])) return 'X'; return d[0]; };
  const lvlIn = (drv, id) => { const v = read(drv, id); return v === null ? 1 : v === 'X' ? 1 : v; };   // floating TTL input = 1
  const build = () => {
    const drv = {}; const put = (id, v) => { const r = f(id); (drv[r] = drv[r] || []).push(v); };
    if (on) {
      put('VCC', 1); put('GND', 0);
      for (let i = 1; i <= 12; i++) put('S' + i, S.sw[i - 1]);
      CLKS.forEach(([id], k) => put(id, S.ck[k])); put('P1', S.p1); put('P2', 1 - S.p2);
      BLOCKS.forEach(b => { const ic = ICS[chipOf(b)], o = out[b.id]; if (!ic || !o || !live[b.id]) return; ic.outs.forEach(p => { if (o[p] !== undefined && pinsOf[b.id] && pinsOf[b.id][p]) put(pinsOf[b.id][p], o[p]); }); });
    }
    return drv;
  };
  const comb = (drv) => {
    const no = {};
    BLOCKS.forEach(b => {
      const ic = ICS[chipOf(b)]; if (!ic || !pinsOf[b.id] || !live[b.id]) return;
      const I = p => (pinsOf[b.id][p] ? lvlIn(drv, pinsOf[b.id][p]) : 1);
      if (ic.ff) { const st = FFST[b.id] = FFST[b.id] || {q: ic.ff.map(() => 0), last: {}}; const o = {};
        ic.ff.forEach((ff, k) => { if (!I(ff.clr)) st.q[k] = 0; else if (!I(ff.pre)) st.q[k] = 1; const pq = !I(ff.pre) && !I(ff.clr) ? 1 : st.q[k]; o[ff.q] = pq; o[ff.qn] = !I(ff.pre) && !I(ff.clr) ? 1 : 1 - st.q[k]; });
        no[b.id] = o; }
      else if (ic.counter) { const st = FFST[b.id] = FFST[b.id] || {a: 0, b: 0, last: {}}; if (I(2) && I(3)) { st.a = 0; st.b = 0; } if (I(6) && I(7)) { st.a = 1; st.b = 4; } no[b.id] = {12: st.a, 9: st.b & 1, 8: (st.b >> 1) & 1, 11: (st.b >> 2) & 1}; }
      else no[b.id] = ic.f(I);
    });
    return no;
  };
  const edges = (drv) => {   // clock edges on sequential chips; returns true when a state changed
    let ch = false;
    BLOCKS.forEach(b => {
      const ic = ICS[chipOf(b)]; if (!ic || !pinsOf[b.id] || !(ic.ff || ic.counter) || !live[b.id]) return;
      const I = p => (pinsOf[b.id][p] ? lvlIn(drv, pinsOf[b.id][p]) : 1), st = FFST[b.id] = FFST[b.id] || {q: ic.ff ? ic.ff.map(() => 0) : [], a: 0, b: 0, last: {}};
      if (ic.ff) ic.ff.forEach((ff, k) => {
        const c = I(ff.clk), was = st.last[k]; st.last[k] = c;
        if (was === undefined || was === c) return;
        const hit = ic.edge ? (was === 0 && c === 1) : (was === 1 && c === 0);
        if (!hit || !I(ff.clr) || !I(ff.pre)) return;
        const q0 = st.q[k];
        if (ff.d) st.q[k] = I(ff.d); else { const j = I(ff.j), kk = I(ff.k); st.q[k] = j && kk ? 1 - q0 : j ? 1 : kk ? 0 : q0; }
        if (st.q[k] !== q0) ch = true;
      });
      else { const ca = I(14), cb = I(1), wa = st.last.a, wb = st.last.b; st.last.a = ca; st.last.b = cb;
        if (wa === 1 && ca === 0) { st.a ^= 1; ch = true; } if (wb === 1 && cb === 0) { st.b = (st.b + 1) % 5; ch = true; } }
    });
    return ch;
  };
  let drv = build(), osc = false;
  for (let round = 0; round < 6; round++) {
    let k = 0;
    for (; k < 40; k++) { const no = comb(drv), same = JSON.stringify(no) === JSON.stringify(out); out = no; S.out = out; drv = build(); if (same) break; }
    if (k >= 40) osc = true;
    if (!edges(drv)) break;
    out = comb(drv); S.out = out; drv = build();
  }
  const val = id => (on ? read(drv, id) : null);
  const clash = on && Object.values(drv).some(d => d.length > 1 && d.some(v => v !== d[0]));
  return {val, lvl: id => (on ? lvlIn(drv, id) : 0), clash, osc, f, live, short: f('VCC') === f('GND')};
}

/* ---------------- drawing (green PCB, white silkscreen) ---------------- */
const JC = {r: '#d8263a', b: '#1a1a1a', y: '#e8c21a', g: '#2fb35a', u: '#2f6fe0'};
const W = '#f4f7f2', PCB = '#16804a';
const T = (x, y, t, fs = 16, a = 'middle', w = 700, c = W) => `<text x="${x}" y="${y}" font-size="${fs}" text-anchor="${a}" font-weight="${w}" fill="${c}">${t}</text>`;
function jackSvg(j, hot) {
  const r = j.r || 12;
  return `<g class="dj" data-j="${j.id}"><circle cx="${j.x}" cy="${j.y}" r="${r + 8}" fill="transparent"/><circle cx="${j.x}" cy="${j.y}" r="${r}" fill="${JC[j.c] || '#1a1a1a'}" stroke="#0a3a20" stroke-width="1.6"/><circle cx="${j.x}" cy="${j.y}" r="${r * .52}" fill="#e3e7ea"/><circle cx="${j.x}" cy="${j.y}" r="${r * .27}" fill="#141414"/>
    ${hot ? `<circle cx="${j.x}" cy="${j.y}" r="${r + 6}" fill="none" stroke="#18c8ff" stroke-width="4"/>` : ''}${j.lab ? `<text x="${j.x}" y="${j.y + (j.ly || -18)}" font-size="${String(j.lab).length > 3 ? 11.5 : (j.fs || 13)}" font-weight="700" text-anchor="middle" fill="${W}">${xesc(j.lab)}</text>` : ''}</g>`;
}
function dipSmall(cx, cy, n, w = n === 16 ? 62 : 54) {
  let s = `<rect x="${cx - w / 2}" y="${cy - 12}" width="${w}" height="24" rx="2" fill="#1b1c1e"/>`;
  for (let i = 0; i < n / 2; i++) { const x = cx - w / 2 + 5 + i * (w - 10) / (n / 2 - 1); s += `<rect x="${x - 2}" y="${cy - 16}" width="4" height="5" fill="#c7ccd0"/><rect x="${x - 2}" y="${cy + 11}" width="4" height="5" fill="#c7ccd0"/>`; }
  return s;
}
const GK = {'7408': 'and', '7400': 'nand', '7432': 'or', '7402': 'nor', '7486': 'xor', '7404': 'not'};
// [inputs..., output] for each gate of the quad/hex chips
const GPINS = {std: [[1, 2, 3], [4, 5, 6], [10, 9, 8], [13, 12, 11]], '7402': [[2, 3, 1], [5, 6, 4], [8, 9, 10], [11, 12, 13]], '7404': [[1, 2], [3, 4], [5, 6], [9, 8], [11, 10], [13, 12]]};
const ln2 = pts => `<polyline points="${pts.map(p => p.join(',')).join(' ')}" fill="none" stroke="${W}" stroke-width="1.8" stroke-linejoin="round"/>`;
// one gate drawn in local coordinates (near input pin at x = 0, output pin at x = PITCH), traces running to the block edge
function gateSil(kind, ys, edge, near, out) {
  const st = `fill="none" stroke="${W}" stroke-width="1.8"`, top = edge < ys, P = PITCH;
  if (kind === 'not') return `<path d="M4 -9 L22 0 L4 9 Z" ${st}/><circle cx="25" cy="0" r="3" ${st}/>` + ln2([[0, edge - ys], [0, 0], [4, 0]]) + ln2([[28, 0], [P, 0], [P, edge - ys]]);
  const body = {and: 'M-12 -11 h10 a11 11 0 0 1 0 22 h-10 z', nand: 'M-12 -11 h10 a11 11 0 0 1 0 22 h-10 z', or: 'M-14 -11 q8 11 0 22 q18 0 26 -11 q-8 -11 -26 -11 z',
    nor: 'M-14 -11 q8 11 0 22 q18 0 26 -11 q-8 -11 -26 -11 z', xor: 'M-14 -11 q8 11 0 22 q18 0 26 -11 q-8 -11 -26 -11 z'}[kind];
  const tip = kind === 'and' || kind === 'nand' ? 9 : 12, bub = kind === 'nand' || kind === 'nor', o0 = bub ? tip + 6 : tip, xi = kind === 'and' || kind === 'nand' ? -12 : -9;
  const e = edge - ys, sgn = top ? -1 : 1;
  return `<path d="${body}" ${st}/>${kind === 'xor' ? `<path d="M-19 -11 q8 11 0 22" ${st}/>` : ''}${bub ? `<circle cx="${tip + 3}" cy="0" r="3" ${st}/>` : ''}`
    + ln2([[-P, e], [-P, -sgn * 6], [xi, -sgn * 6]])                       // far input straight in
    + ln2([[0, e], [0, sgn * 18], [-24, sgn * 18], [-24, sgn * 6], [xi, sgn * 6]])   // near input jogs round the body
    + ln2([[o0, 0], [P, 0], [P, e]]);
}
function ffSil(ff, kind, bx, by, pinX, y0, y1) {
  // flip-flop symbol with ports, traces to its own pins
  const w = 44, h = 54, st = `fill="none" stroke="${W}" stroke-width="1.8"`;
  let s = `<rect x="${bx}" y="${by}" width="${w}" height="${h}" ${st}/>`;
  const port = {pre: [bx + w / 2, by, 'PR'], clr: [bx + w / 2, by + h, 'CLR'], q: [bx + w, by + 12, 'Q'], qn: [bx + w, by + h - 12, 'Q̄'],
    clk: [bx, by + h / 2, 'CK'], j: [bx, by + 12, 'J'], k: [bx, by + h - 12, 'K'], d: [bx, by + 12, 'D']};
  s += Object.entries(port).filter(([k]) => ff[k] !== undefined).map(([k, [x, y, t]]) => {
    const fs = 9, dx = k === 'q' || k === 'qn' ? -9 : k === 'pre' || k === 'clr' ? 0 : k === 'clk' ? 15 : 9, dy = k === 'pre' ? 10 : k === 'clr' ? -4 : 3;
    return `<text x="${x + dx}" y="${y + dy}" font-size="${fs}" font-weight="700" fill="${W}" text-anchor="middle">${t}</text>`; }).join('');
  if (ff.clk !== undefined) s += `<path d="M${bx} ${by + h / 2 - 5} l6 5 l-6 5" ${st}/>` + (kind === 'fall' ? `<circle cx="${bx - 3}" cy="${by + h / 2}" r="3" ${st}/>` : '');
  let lt = 0, lb = 0, kl = 0, kr = 0;
  Object.keys(port).forEach(k => {
    if (ff[k] === undefined || !pinX[ff[k]]) return; const [px, top] = pinX[ff[k]], [x, y] = port[k];
    const ty = top ? y0 + 7 + 5 * lt++ : y1 - 7 - 5 * lb++, ey = top ? y0 : y1;
    if (k === 'pre' || k === 'clr') { s += ln2([[px, ey], [px, ty], [x, ty], [x, y]]); return; }
    const left = k === 'j' || k === 'k' || k === 'clk' || k === 'd', ax = left ? bx - 8 - 5 * kl++ - (k === 'clk' ? 4 : 0) : bx + w + 8 + 5 * kr++;
    s += ln2([[px, ey], [px, ty], [ax, ty], [ax, y], [left && k === 'clk' && kind === 'fall' ? x - 6 : x, y]]);
  });
  return s;
}
function seg7(x, y, v, on) {
  const segs = {a: [10, 0, 40, 8], b: [50, 6, 8, 40], c: [50, 52, 8, 40], d: [10, 90, 40, 8], e: [0, 52, 8, 40], f: [0, 6, 8, 40], g: [10, 45, 40, 8]};
  const map = ['abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'acdefg', 'abc', 'abcdefg', 'abcdfg'], lit = on && v >= 0 && v <= 9 ? map[v] : '';
  return `<rect x="${x - 16}" y="${y - 14}" width="100" height="128" rx="4" fill="#111"/>` + Object.entries(segs).map(([k, [a, b, w, h]]) => `<rect x="${x + a + 6}" y="${y + b}" width="${w}" height="${h}" rx="3" fill="${lit.includes(k) ? '#ff3020' : '#3a1414'}"/>`).join('') + `<circle cx="${x + 74}" cy="${y + 96}" r="4" fill="#3a1414"/>`;
}
const box = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="${W}" stroke-width="2.5"/>`;
function boardSvg(S, R, J) {
  const on = S.power;
  let s = `<rect x="4" y="4" width="1980" height="1302" rx="10" fill="${PCB}" stroke="#0c4f2c" stroke-width="6"/>
    ${[[58, 24], [1070, 24], [1924, 24], [58, 1280], [1070, 1280], [1924, 1280]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="13" fill="#1d1d1d"/><circle cx="${x}" cy="${y}" r="5" fill="#555"/>`).join('')}
    ${T(262, 92, 'VCC', 20, 'end', 600)}${T(560, 92, 'VCC', 20, 'start', 600)}${T(950, 98, 'VCC', 20, 'end', 600)}${T(1210, 98, 'VCC', 20, 'start', 600)}${T(236, 1222, 'GND', 20, 'end', 600)}${T(530, 1222, 'GND', 20, 'start', 600)}${T(940, 1222, 'GND', 20, 'end', 600)}${T(1210, 1222, 'GND', 20, 'start', 600)}`;
  BLOCKS.forEach(b => {
    const chip = b.chip || S.tb[b.id], ic = ICS[chip], n = ic ? ic.pins : (b.id === 'tb16' ? 16 : 14), half = n / 2, wide = (half - 1) * PITCH;
    const x0 = b.x - 22, xe = b.x + wide + 20, y0 = b.row.f0, y1 = b.row.f1, h = y1 - y0, ym = (y0 + y1) / 2, gk = GK[b.chip], lab = b.title.split('|');
    const pinX = {}; for (let p = 1; p <= n; p++) pinX[p] = [b.x + (p <= half ? p - 1 : n - p) * PITCH, p > half];
    s += box(x0, y0, xe + CHIPW - x0, h) + `<line x1="${xe}" y1="${y0}" x2="${xe}" y2="${y1}" stroke="${W}" stroke-width="2.5"/>`;
    if (gk || !b.chip) s += `<path d="M${x0} ${ym - 12} a12 12 0 0 1 0 24" fill="none" stroke="${W}" stroke-width="2.5"/>`;
    if (gk) {
      (gk === 'not' ? GPINS['7404'] : GPINS[b.chip] || GPINS.std).forEach(g => {
        const out = g[g.length - 1], ins = g.slice(0, -1), [xo, top] = pinX[out], d = Math.sign(xo - pinX[ins[0]][0]);
        const near = ins.reduce((a, p) => Math.abs(pinX[p][0] - xo) < Math.abs(pinX[a][0] - xo) ? p : a, ins[0]), xn = pinX[near][0];
        const yg = top ? y0 + 36 : y1 - 36, edge = top ? y0 : y1;
        s += `<g transform="translate(${xn} ${yg}) scale(${d} 1)">${gateSil(gk, yg, edge)}</g>`;
      });
    } else if (b.chip === '7476') {
      ic.ff.forEach((ff, k) => { s += ffSil(ff, 'fall', b.x + (k ? 4.5 : .5) * PITCH + 2, ym - 27, pinX, y0, y1); });
    } else if (b.chip === '7474') {
      ic.ff.forEach((ff, k) => { s += ffSil(ff, 'rise', b.x + (k ? 3.2 : .9) * PITCH, k ? y0 + 14 : y1 - 68, pinX, y0, y1); });
    } else {
      lab.forEach((t, k) => { s += T((x0 + xe) / 2, ym + 8 + (k - (lab.length - 1) / 2) * 32, xesc(t), lab.length > 1 ? 20 : 23, 'middle', 700); });
      if (b.chip === '7485') { const bx = p => pinX[p][0]; s += ln2([[bx(2) - 8, y1 - 6], [bx(2) - 8, y1 - 16], [bx(4) + 8, y1 - 16], [bx(4) + 8, y1 - 6]]) + ln2([[bx(5) - 8, y1 - 6], [bx(5) - 8, y1 - 16], [bx(7) + 8, y1 - 16], [bx(7) + 8, y1 - 6]])
        + T(bx(3), y1 - 22, 'IN', 12, 'middle', 700) + T(bx(6), y1 - 22, 'OUT', 12, 'middle', 700); }
    }
    const cx = xe + CHIPW / 2;
    s += T(cx, y0 + 18, chip || '', 12, 'middle', 700) + dipSmall(cx, ym, n);
    if (gk || b.chip === '7476' || b.chip === '7474') { const L2 = gk ? [lab[0]] : b.chip === '7476' ? ['J-K', 'FLIP FLOP'] : ['D-TYPE', 'FLIP FLOP']; L2.forEach((t, k) => { s += T(cx, y1 - 10 - (L2.length - 1 - k) * 12, t, 9.5, 'middle', 700); }); }
    if (!b.chip) s += `<g class="tbsel" data-tb="${b.id}" style="cursor:pointer"><rect x="${xe + 4}" y="${y1 - 26}" width="${CHIPW - 8}" height="20" rx="5" fill="#ffd166"/>${T(cx, y1 - 11, (chip || '') + ' ▾', 12, 'middle', 800, '#3a2a00')}</g>`;
  });
  // title, logic tester, clock generator, power
  const probe = R && on ? R.val('PRB') : null;
  s += box(1394, 70, 566, 100) + T(1677, 112, 'Digital Electronic Lab.', 32, 'middle', 700) + T(1677, 156, 'DEL 003', 32, 'middle', 700) + `<circle cx="1590" cy="146" r="7" fill="none" stroke="${W}" stroke-width="2"/><circle cx="1766" cy="146" r="7" fill="none" stroke="${W}" stroke-width="2"/>`;
  s += box(1456, 184, 186, 262) + T(1549, 214, 'LOGIC TESTER', 18, 'middle', 600)
    + `<circle cx="1500" cy="258" r="11" fill="${probe === 1 ? '#7dff6a' : '#2f5a2a'}" stroke="#cfe" stroke-width="2"/>${probe === 1 ? '<circle cx="1500" cy="258" r="20" fill="#7dff6a" opacity=".35"/>' : ''}<circle cx="1592" cy="258" r="11" fill="${probe === 0 ? '#ffe14a' : '#5a5a2a'}" stroke="#cfe" stroke-width="2"/>${probe === 0 ? '<circle cx="1592" cy="258" r="20" fill="#ffe14a" opacity=".35"/>' : ''}
    ${T(1500, 296, 'Logic', 12, 'middle', 500)}${T(1500, 312, '" 1 "', 12, 'middle', 500)}${T(1592, 296, 'Logic', 12, 'middle', 500)}${T(1592, 312, '" 0 "', 12, 'middle', 500)}${T(1548, 366, 'PROBE', 13, 'middle', 600)}`;
  s += box(1650, 184, 180, 262) + T(1740, 212, 'CLOCK GENERATOR', 15, 'middle', 600) + CLKS.map(([id, f, t], k) => T(1668, 238 + k * 34, t, 14, 'start', 600) + (on && S.ck[k] && f <= 2 ? `<circle cx="1800" cy="${232 + k * 34}" r="20" fill="#ffd400" opacity=".3"/>` : '')).join('');
  s += box(1456, 456, 374, 92) + T(1474, 512, 'ON', 22, 'start', 600) + T(1690, 512, 'OFF', 22, 'start', 600) + `<g class="pwr" style="cursor:pointer"><rect x="1530" y="468" width="96" height="70" rx="4" fill="#111"/><rect x="1540" y="476" width="76" height="54" rx="3" fill="${on ? '#ff2a2a' : '#8a1212'}"/>${on ? '<rect x="1540" y="476" width="76" height="54" rx="3" fill="#ff6a5a" opacity=".5"/>' : ''}<text x="${on ? 1566 : 1586}" y="510" font-size="20" font-weight="800" fill="#fff">${on ? 'I' : 'O'}</text></g>
    <circle cx="1790" cy="502" r="22" fill="#222" stroke="#999" stroke-width="3"/><circle cx="1790" cy="502" r="9" fill="#ddd"/>`;
  // LED indicators and logic switches
  s += box(1400, 560, 242, 330) + T(1521, 584, 'LED Indicators', 18, 'middle', 600) + box(1644, 560, 266, 330) + T(1777, 584, 'Logic Switches', 18, 'middle', 600);
  for (let i = 1; i <= 12; i++) { const col = i <= 6 ? 0 : 1, y = 604 + ((i - 1) % 6) * 50, lx = col ? 1584 : 1472, v = R && on ? R.val('L' + i) : null, lit = v === 1;
    s += T((col ? 1540 : 1428) + 30, y - 12, 'Led' + i, 10, 'start', 500) + `${lit ? `<circle cx="${lx}" cy="${y}" r="17" fill="#ff3b2f" opacity=".4"/>` : ''}<rect x="${lx - 8}" y="${y - 9}" width="16" height="18" rx="7" fill="${lit ? '#ff3b2f' : v === 'X' ? '#ffb000' : '#7a1810'}" stroke="#300" stroke-width="1"/><line x1="${lx + 8}" y1="${y}" x2="${lx + 22}" y2="${y}" stroke="#ccc" stroke-width="2"/>`; }
  for (let i = 1; i <= 12; i++) { const col = i <= 6 ? 0 : 1, y = 604 + ((i - 1) % 6) * 50, x = col ? 1876 : 1746, v = S.sw[i - 1];
    s += T(x - 24, y + 6, '1', 13, 'end', 700) + T(x + 22, y + 6, '0', 12, 'start', 700) + T(x, y - 20, 'S' + i, 10, 'middle', 500)
      + `<g class="sw" data-s="${i - 1}" style="cursor:pointer"><circle cx="${x}" cy="${y}" r="18" fill="transparent"/><circle cx="${x}" cy="${y}" r="11" fill="#c9cdd1" stroke="#555" stroke-width="2"/><line x1="${x}" y1="${y}" x2="${v ? x - 15 : x + 15}" y2="${y - 4}" stroke="#e9ecef" stroke-width="8" stroke-linecap="round"/><line x1="${x}" y1="${y}" x2="${v ? x - 15 : x + 15}" y2="${y - 4}" stroke="#8d9297" stroke-width="2.5" stroke-linecap="round"/></g>`; }
  // 7-segment displays with their decoder chips
  s += box(1400, 904, 290, 376) + T(1545, 934, '7-Segment Display', 20, 'middle', 600) + box(1700, 904, 220, 376) + T(1810, 934, 'CLOCK Pulse', 20, 'middle', 600);
  const dv = k => { if (!R || !on) return -1; return ['A', 'B', 'C', 'D'].map((q, n) => R.lvl(`D${k}${q}`) << n).reduce((a, c) => a + c, 0); };
  s += seg7(1446, 970, dv(1), on) + seg7(1592, 970, dv(2), on);
  [1478, 1624].forEach(cx => { s += `${[0, 1, 2, 3, 4, 5, 6].map(k => `<rect x="${cx - 30 + k * 9}" y="1112" width="5" height="22" fill="#c2884a"/>`).join('')}` + dipSmall(cx, 1162, 16); });
  // clock pulse buttons: P1 gives a rising edge (red), P2 a falling edge (yellow)
  s += [['p1', 1040, '#d61f1f', 'M1830 1056 h22 v-34 h22'], ['p2', 1190, '#f2c400', 'M1830 1172 h22 v34 h22']].map(([k, y, c, edge]) =>
    `<g class="pbtn" data-p="${k}" style="cursor:pointer"><circle cx="1750" cy="${y}" r="30" fill="#111"/><circle cx="1750" cy="${y}" r="23" fill="${c}" opacity="${S[k] ? .65 : 1}"/><circle cx="1742" cy="${y - 8}" r="7" fill="#fff" opacity=".35"/></g><path d="${edge}" fill="none" stroke="${W}" stroke-width="4"/>`).join('');
  return s;
}
/* ---------------- experiments ---------------- */
const g = (blk, k) => { const nor = blk === 'nor', p = nor ? [[2, 3, 1], [5, 6, 4], [8, 9, 10], [11, 12, 13]][k] : [[1, 2, 3], [4, 5, 6], [9, 10, 8], [12, 13, 11]][k]; return {a: `${blk}.${p[0]}`, b: `${blk}.${p[1]}`, y: `${blk}.${p[2]}`}; };
const nt = (blk, k) => { const p = [[1, 2], [3, 4], [5, 6], [9, 8], [11, 10], [13, 12]][k]; return {a: `${blk}.${p[0]}`, y: `${blk}.${p[1]}`}; };
const G2 = (blk, k, A, B, Y) => { const q = g(blk, k), w = [[A, q.a], [B, q.b]]; if (Y) w.push([q.y, Y]); return w; };
const ADD = {A: [10, 8, 3, 1], B: [11, 7, 4, 16], S: [9, 6, 2, 15], C0: 13, C4: 14};
const bitsOf = (v, n) => Array.from({length: n}, (_, k) => (v >> k) & 1);
const num = a => a.reduce((s, b, k) => s + (b << k), 0);
const EXPS = [
  {id: 'e01', t: ['التعرّف على جهاز التدريب والمستويات المنطقية', 'Trainer & logic levels'], ins: ['S1', 'S2'], outs: ['L1', 'L2'], w: [['S1', 'L1'], ['S2', 'L2'], ['S3', 'PRB'], ['C1', 'L3']], fx: ([a, b]) => [a, b],
    note: ['وصّل S1 بـ L1 وS2 بـ L2 وS3 بمدخل الفاحص المنطقي PROBE، ومخرج 1 Hz بـ L3. غيّر المفاتيح ولاحظ أن الـ LED يضيء عند 1، والفاحص يضيء «1» أو «0».', 'Wire S1 to L1, S2 to L2, S3 to the logic tester PROBE and the 1 Hz output to L3. Flip the switches: an LED lights for 1 and the tester lights “1” or “0”.']},
  {id: 'e02', t: ['البوابة AND (7408)', 'AND gate (7408)'], ins: ['S1', 'S2'], outs: ['L1'], w: G2('and', 0, 'S1', 'S2', 'L1'), fx: ([a, b]) => [a & b], note: ['A = S1، B = S2، Y = L1. المخرج 1 فقط عندما يكون المدخلان 1.', 'A = S1, B = S2, Y = L1. The output is 1 only when both inputs are 1.']},
  {id: 'e03', t: ['البوابة OR (7432)', 'OR gate (7432)'], ins: ['S1', 'S2'], outs: ['L1'], w: G2('or', 0, 'S1', 'S2', 'L1'), fx: ([a, b]) => [a | b], note: ['المخرج 1 إذا كان أي مدخل 1.', 'The output is 1 when any input is 1.']},
  {id: 'e04', t: ['البوابة NOT (7404)', 'NOT gate (7404)'], ins: ['S1'], outs: ['L1'], w: [['S1', nt('not1', 0).a], [nt('not1', 0).y, 'L1']], fx: ([a]) => [1 - a], note: ['المخرج عكس المدخل.', 'The output is the inverse of the input.']},
  {id: 'e05', t: ['البوابة NAND (7400)', 'NAND gate (7400)'], ins: ['S1', 'S2'], outs: ['L1'], w: G2('nand', 0, 'S1', 'S2', 'L1'), fx: ([a, b]) => [1 - (a & b)], note: ['المخرج 0 فقط عندما يكون المدخلان 1.', 'The output is 0 only when both inputs are 1.']},
  {id: 'e06', t: ['البوابة NOR (7402)', 'NOR gate (7402)'], ins: ['S1', 'S2'], outs: ['L1'], w: G2('nor', 0, 'S1', 'S2', 'L1'), fx: ([a, b]) => [1 - (a | b)], note: ['انتبه: في 7402 طرف المخرج يأتي أولاً (1Y = الطرف 1، والمدخلان 2 و3).', 'Note: on the 7402 the output pin comes first (1Y = pin 1, inputs on pins 2 and 3).']},
  {id: 'e07', t: ['البوابة XOR (7486)', 'XOR gate (7486)'], ins: ['S1', 'S2'], outs: ['L1'], w: G2('xor', 0, 'S1', 'S2', 'L1'), fx: ([a, b]) => [a ^ b], note: ['المخرج 1 عندما يختلف المدخلان.', 'The output is 1 when the inputs differ.']},
  {id: 'e08', t: ['البوابة XNOR (7486 + 7404)', 'XNOR gate (7486 + 7404)'], ins: ['S1', 'S2'], outs: ['L1'], w: [...G2('xor', 0, 'S1', 'S2'), [g('xor', 0).y, nt('not1', 0).a], [nt('not1', 0).y, 'L1']], fx: ([a, b]) => [1 - (a ^ b)], note: ['خرج XOR يمر بعاكس: المخرج 1 عندما يتساوى المدخلان.', 'The XOR output goes through an inverter: the output is 1 when the inputs are equal.']},
  {id: 'e09', t: ['البوابة NAND كبوابة عامة', 'NAND as a universal gate'], ins: ['S1', 'S2'], outs: ['L1', 'L2'],
    w: [['S1', g('nand', 0).a], [g('nand', 0).a, g('nand', 0).b], [g('nand', 0).y, 'L1'], ...G2('nand', 1, 'S1', 'S2'), [g('nand', 1).y, g('nand', 2).a], [g('nand', 2).a, g('nand', 2).b], [g('nand', 2).y, 'L2']], fx: ([a, b]) => [1 - a, a & b],
    note: ['L1: بوابة NAND بمدخلين مربوطين = NOT. L2: بوابة NAND يتبعها NAND كعاكس = AND.', 'L1: a NAND with its inputs tied = NOT. L2: a NAND followed by a NAND inverter = AND.']},
  {id: 'e10', t: ['البوابة NOR كبوابة عامة', 'NOR as a universal gate'], ins: ['S1', 'S2'], outs: ['L1', 'L2'],
    w: [['S1', g('nor', 0).a], [g('nor', 0).a, g('nor', 0).b], [g('nor', 0).y, 'L1'], ...G2('nor', 1, 'S1', 'S2'), [g('nor', 1).y, g('nor', 2).a], [g('nor', 2).a, g('nor', 2).b], [g('nor', 2).y, 'L2']], fx: ([a, b]) => [1 - a, a | b],
    note: ['L1: NOR بمدخلين مربوطين = NOT. L2: NOR يتبعه NOR كعاكس = OR.', 'L1: a NOR with its inputs tied = NOT. L2: a NOR followed by a NOR inverter = OR.']},
  {id: 'e11', t: ['قوانين الجبر البولياني (الامتصاص A + AB = A)', 'Boolean algebra laws (absorption A + AB = A)'], ins: ['S1', 'S2'], outs: ['L1', 'L2'], w: [...G2('and', 0, 'S1', 'S2'), [g('and', 0).y, g('or', 0).a], ['S1', g('or', 0).b], [g('or', 0).y, 'L1'], ['S1', 'L2']], fx: ([a]) => [a, a],
    note: ['L1 = A + AB وL2 = A. يجب أن يتطابقا في كل الحالات.', 'L1 = A + AB and L2 = A. They must match for every input.']},
  {id: 'e12', t: ['نظريتا دي مورغان', "De Morgan's theorems"], ins: ['S1', 'S2'], outs: ['L1', 'L2'], w: [...G2('nand', 0, 'S1', 'S2', 'L1'), ['S1', nt('not1', 0).a], ['S2', nt('not1', 1).a], [nt('not1', 0).y, g('or', 0).a], [nt('not1', 1).y, g('or', 0).b], [g('or', 0).y, 'L2']], fx: ([a, b]) => [1 - (a & b), 1 - (a & b)],
    note: ["L1 = (AB)' وL2 = A' + B'. يتطابقان دائماً.", "L1 = (AB)' and L2 = A' + B'. They always match."]},
  {id: 'e13', t: ['صيغة مجموع النواتج SOP: F = AB\' + BC', "Sum of products: F = AB' + BC"], ins: ['S1', 'S2', 'S3'], outs: ['L1'],
    w: [['S2', nt('not1', 0).a], ['S1', g('and', 0).a], [nt('not1', 0).y, g('and', 0).b], ...G2('and', 1, 'S2', 'S3'), [g('and', 0).y, g('or', 0).a], [g('and', 1).y, g('or', 0).b], [g('or', 0).y, 'L1']], fx: ([a, b, c]) => [(a & (1 - b)) | (b & c)],
    note: ['A = S1، B = S2، C = S3.', 'A = S1, B = S2, C = S3.']},
  {id: 'e14', t: ["صيغة ناتج المجاميع POS: F = (A + B)(A' + C)", "Product of sums: F = (A + B)(A' + C)"], ins: ['S1', 'S2', 'S3'], outs: ['L1'],
    w: [...G2('or', 0, 'S1', 'S2'), ['S1', nt('not1', 0).a], [nt('not1', 0).y, g('or', 1).a], ['S3', g('or', 1).b], [g('or', 0).y, g('and', 0).a], [g('or', 1).y, g('and', 0).b], [g('and', 0).y, 'L1']], fx: ([a, b, c]) => [(a | b) & ((1 - a) | c)],
    note: ['A = S1، B = S2، C = S3.', 'A = S1, B = S2, C = S3.']},
  {id: 'e15', t: ["خرائط كارنو: F = Σ(1,3,6,7) = A'C + AB", "Karnaugh map: F = Σ(1,3,6,7) = A'C + AB"], ins: ['S1', 'S2', 'S3'], outs: ['L1'],
    w: [['S1', nt('not1', 0).a], [nt('not1', 0).y, g('and', 0).a], ['S3', g('and', 0).b], ...G2('and', 1, 'S1', 'S2'), [g('and', 0).y, g('or', 0).a], [g('and', 1).y, g('or', 0).b], [g('or', 0).y, 'L1']], fx: ([a, b, c]) => [((1 - a) & c) | (a & b)],
    note: ['A = S1 هو البت الأعلى. بسّطنا الدالة بخريطة كارنو إلى A\'C + AB.', 'A = S1 is the most significant bit. The map simplifies F to A\'C + AB.']},
  {id: 'e16', t: ['الجامع النصفي', 'Half adder'], ins: ['S1', 'S2'], outs: ['L1', 'L2'], w: [...G2('xor', 0, 'S1', 'S2', 'L1'), ...G2('and', 0, 'S1', 'S2', 'L2')], fx: ([a, b]) => [a ^ b, a & b], note: ['المجموع S = L1، والمحمول C = L2.', 'Sum S = L1, carry C = L2.']},
  {id: 'e17', t: ['الجامع الكامل', 'Full adder'], ins: ['S1', 'S2', 'S3'], outs: ['L1', 'L2'],
    w: [...G2('xor', 0, 'S1', 'S2'), [g('xor', 0).y, g('xor', 1).a], ['S3', g('xor', 1).b], [g('xor', 1).y, 'L1'], ...G2('and', 0, 'S1', 'S2'), [g('xor', 0).y, g('and', 1).a], ['S3', g('and', 1).b], [g('and', 0).y, g('or', 0).a], [g('and', 1).y, g('or', 0).b], [g('or', 0).y, 'L2']],
    fx: ([a, b, c]) => [a ^ b ^ c, (a & b) | ((a ^ b) & c)], note: ['A = S1، B = S2، Cin = S3. المجموع L1، والمحمول Cout = L2.', 'A = S1, B = S2, Cin = S3. Sum on L1, Cout on L2.']},
  {id: 'e18', t: ['الطارح النصفي', 'Half subtractor'], ins: ['S1', 'S2'], outs: ['L1', 'L2'], w: [...G2('xor', 0, 'S1', 'S2', 'L1'), ['S1', nt('not1', 0).a], [nt('not1', 0).y, g('and', 0).a], ['S2', g('and', 0).b], [g('and', 0).y, 'L2']], fx: ([a, b]) => [a ^ b, (1 - a) & b], note: ["الفرق D = A ⊕ B على L1، والاستلاف B = A'B على L2.", "Difference D = A ⊕ B on L1, borrow = A'B on L2."]},
  {id: 'e19', t: ['الطارح الكامل', 'Full subtractor'], ins: ['S1', 'S2', 'S3'], outs: ['L1', 'L2'],
    w: [...G2('xor', 0, 'S1', 'S2'), [g('xor', 0).y, g('xor', 1).a], ['S3', g('xor', 1).b], [g('xor', 1).y, 'L1'], ['S1', nt('not1', 0).a], [nt('not1', 0).y, g('and', 0).a], ['S2', g('and', 0).b], [g('xor', 0).y, nt('not1', 1).a], [nt('not1', 1).y, g('and', 1).a], ['S3', g('and', 1).b], [g('and', 0).y, g('or', 0).a], [g('and', 1).y, g('or', 0).b], [g('or', 0).y, 'L2']],
    fx: ([a, b, c]) => [a ^ b ^ c, ((1 - a) & b) | ((1 - (a ^ b)) & c)], note: ["A = S1، B = S2، Bin = S3. D = L1، Bout = A'B + (A ⊕ B)'Bin على L2.", "A = S1, B = S2, Bin = S3. D on L1, Bout = A'B + (A ⊕ B)'Bin on L2."]},
  {id: 'e20', t: ['الجامع الثنائي 7483', '7483 4-bit binary adder'], ins: ['S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7', 'S8', 'S9'], outs: ['L1', 'L2', 'L3', 'L4', 'L5'],
    w: [...ADD.A.map((p, k) => ['S' + (k + 1), 'add.' + p]), ...ADD.B.map((p, k) => ['S' + (k + 5), 'add.' + p]), ['S9', 'add.13'], ...ADD.S.map((p, k) => ['add.' + p, 'L' + (k + 1)]), ['add.14', 'L5'], ...ADD.S.map((p, k) => ['add.' + p, 'D1' + 'ABCD'[k]])],
    fx: x => { const s = num(x.slice(0, 4)) + num(x.slice(4, 8)) + x[8]; return bitsOf(s, 5); }, note: ['A = S4..S1 (S1 أصغر بت)، B = S8..S5، C0 = S9. المجموع على L4..L1 والمحمول C4 على L5، ويظهر المجموع على الشاشة السباعية.', 'A = S4..S1 (S1 is the LSB), B = S8..S5, C0 = S9. The sum is on L4..L1 and C4 on L5; the sum also shows on the 7-segment display.']},
  {id: 'e21', t: ['دائرة الجمع والطرح (7483 + 7486)', '4-bit adder-subtractor (7483 + 7486)'], ins: ['S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7', 'S8', 'S9'], outs: ['L1', 'L2', 'L3', 'L4', 'L5'],
    w: [...ADD.A.map((p, k) => ['S' + (k + 1), 'add.' + p]), ...[0, 1, 2, 3].map(k => ['S' + (k + 5), g('xor', k).a]), ['S9', g('xor', 0).b], [g('xor', 0).b, g('xor', 1).b], [g('xor', 1).b, g('xor', 2).b], [g('xor', 2).b, g('xor', 3).b], ['S9', 'add.13'], ...ADD.B.map((p, k) => [g('xor', k).y, 'add.' + p]), ...ADD.S.map((p, k) => ['add.' + p, 'L' + (k + 1)]), ['add.14', 'L5']],
    fx: x => { const m = x[8], b = num(x.slice(4, 8)), s = num(x.slice(0, 4)) + (m ? (~b & 15) : b) + m; return bitsOf(s, 5); }, note: ['M = S9: صفر للجمع، وواحد للطرح A − B بالمتمم الثاني. عند الطرح يعني C4 = 1 أن النتيجة موجبة.', 'M = S9: 0 adds, 1 subtracts A − B in two\'s complement. When subtracting, C4 = 1 means the result is positive.']},
  {id: 'e22', t: ['جامع BCD (7483 + 7483 على لوحة الاختبار)', 'BCD adder (7483 + a second 7483 on the test board)'], ins: ['S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7', 'S8', 'S9'], outs: ['L1', 'L2', 'L3', 'L4', 'L5'], setup: {tb16: '7483'},
    w: [...ADD.A.map((p, k) => ['S' + (k + 1), 'add.' + p]), ...ADD.B.map((p, k) => ['S' + (k + 5), 'add.' + p]), ['S9', 'add.13'],
      ['add.15', g('and', 0).a], ['add.2', g('and', 0).b], ['add.15', g('and', 1).a], ['add.6', g('and', 1).b], [g('and', 0).y, g('or', 0).a], [g('and', 1).y, g('or', 0).b], [g('or', 0).y, g('or', 1).a], ['add.14', g('or', 1).b], [g('or', 1).y, 'L5'],
      ...ADD.S.map((p, k) => ['add.' + p, 'tb16.' + ADD.A[k]]), ['G0', 'tb16.11'], [g('or', 1).y, 'tb16.7'], [g('or', 1).y, 'tb16.4'], ['G1', 'tb16.16'], ['G2', 'tb16.13'],
      ...ADD.S.map((p, k) => ['tb16.' + p, 'L' + (k + 1)]), ...ADD.S.map((p, k) => ['tb16.' + p, 'D1' + 'ABCD'[k]]), [g('or', 1).y, 'D2A'], ['G3', 'D2B'], ['G4', 'D2C'], ['G5', 'D2D']],
    fx: x => { const s = num(x.slice(0, 4)) + num(x.slice(4, 8)) + x[8], K = s > 9 ? 1 : 0, r = K ? (s + 6) & 15 : s; return [...bitsOf(r, 4), K]; },
    note: ['أدخل رقمين BCD (0–9) على S4..S1 وS8..S5. إذا تجاوز المجموع 9 يضيف الجامع الثاني 0110، ويظهر الناتج رقمين على الشاشتين. الجامع الثاني 7483 في لوحة الاختبار ذات 16 طرفاً.', 'Enter two BCD digits (0–9) on S4..S1 and S8..S5. When the sum passes 9 the second adder adds 0110 and the result shows as two digits. The second 7483 sits in the 16-pin test board.']},
  {id: 'e23', t: ['المقارن أحادي البت', '1-bit comparator'], ins: ['S1', 'S2'], outs: ['L1', 'L2', 'L3'],
    w: [['S2', nt('not1', 0).a], ['S1', g('and', 0).a], [nt('not1', 0).y, g('and', 0).b], [g('and', 0).y, 'L1'], ...G2('xor', 0, 'S1', 'S2'), [g('xor', 0).y, nt('not1', 1).a], [nt('not1', 1).y, 'L2'], ['S1', nt('not1', 2).a], [nt('not1', 2).y, g('and', 1).a], ['S2', g('and', 1).b], [g('and', 1).y, 'L3']],
    fx: ([a, b]) => [a > b ? 1 : 0, a === b ? 1 : 0, a < b ? 1 : 0], note: ['L1: A > B، L2: A = B، L3: A < B.', 'L1: A > B, L2: A = B, L3: A < B.']},
  {id: 'e24', t: ['المقارن 7485', '7485 4-bit comparator'], ins: ['S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7', 'S8'], outs: ['L1', 'L2', 'L3'],
    w: [...[10, 12, 13, 15].map((p, k) => ['S' + (k + 1), 'cmp.' + p]), ...[9, 11, 14, 1].map((p, k) => ['S' + (k + 5), 'cmp.' + p]), ['V0', 'cmp.3'], ['G0', 'cmp.2'], ['G1', 'cmp.4'], ['cmp.5', 'L1'], ['cmp.6', 'L2'], ['cmp.7', 'L3']],
    fx: x => { const a = num(x.slice(0, 4)), b = num(x.slice(4, 8)); return [a > b ? 1 : 0, a === b ? 1 : 0, a < b ? 1 : 0]; }, note: ['A = S4..S1، B = S8..S5. مدخل التتابع I(A=B) على +5V وI(A<B) وI(A>B) على الأرضي.', 'A = S4..S1, B = S8..S5. Cascade input I(A=B) on +5 V, I(A<B) and I(A>B) on ground.']},
  {id: 'e25', t: ['مولّد التماثل (زوجي لثلاثة بتات)', 'Parity generator (even, 3 bits)'], ins: ['S1', 'S2', 'S3'], outs: ['L1'], w: [...G2('xor', 0, 'S1', 'S2'), [g('xor', 0).y, g('xor', 1).a], ['S3', g('xor', 1).b], [g('xor', 1).y, 'L1']], fx: ([a, b, c]) => [a ^ b ^ c], note: ['بت التماثل P = A ⊕ B ⊕ C يجعل عدد الآحاد زوجياً.', 'The parity bit P = A ⊕ B ⊕ C makes the number of 1s even.']},
  {id: 'e26', t: ['فاحص التماثل (أربعة بتات)', 'Parity checker (4 bits)'], ins: ['S1', 'S2', 'S3', 'S4'], outs: ['L1'], w: [...G2('xor', 0, 'S1', 'S2'), ...G2('xor', 1, 'S3', 'S4'), [g('xor', 0).y, g('xor', 2).a], [g('xor', 1).y, g('xor', 2).b], [g('xor', 2).y, 'L1']], fx: ([a, b, c, d]) => [a ^ b ^ c ^ d], note: ['S4 هو بت التماثل المستلم. L1 = 1 يعني وجود خطأ.', 'S4 is the received parity bit. L1 = 1 means an error.']},
  {id: 'e27', t: ['تحويل الثنائي إلى شفرة غراي', 'Binary to Gray code'], ins: ['S1', 'S2', 'S3', 'S4'], outs: ['L1', 'L2', 'L3', 'L4'], w: [['S4', 'L4'], ...G2('xor', 0, 'S4', 'S3', 'L3'), ...G2('xor', 1, 'S3', 'S2', 'L2'), ...G2('xor', 2, 'S2', 'S1', 'L1')], fx: ([b0, b1, b2, b3]) => [b0 ^ b1, b1 ^ b2, b2 ^ b3, b3], note: ['B3 = S4 هو البت الأعلى. G3 = B3 وGi = Bi+1 ⊕ Bi.', 'B3 = S4 is the MSB. G3 = B3 and Gi = Bi+1 ⊕ Bi.']},
  {id: 'e28', t: ['إضافي: القلّاب D (7474)', 'Extra: D flip-flop (7474)'], ins: ['S1'], outs: ['L1', 'L2'], seq: 1, w: [['S1', 'd.2'], ['P1', 'd.3'], ['d.5', 'L1'], ['d.6', 'L2']],
    note: ['D = S1، النبضة من زر الحافة الصاعدة P1 (الأحمر). Q على L1 وQ̄ على L2: Q يأخذ قيمة D عند كل ضغطة فقط.', 'D = S1, clock from the rising-edge button P1 (red). Q on L1 and Q̄ on L2: Q takes D only at each press.']},
  {id: 'e29', t: ['إضافي: القلّاب J-K (7476)', 'Extra: J-K flip-flop (7476)'], ins: ['S1', 'S2'], outs: ['L1', 'L2'], seq: 1, w: [['S1', 'jk1.4'], ['S2', 'jk1.16'], ['P2', 'jk1.1'], ['jk1.15', 'L1'], ['jk1.14', 'L2']],
    note: ['J = S1، K = S2، والنبضة من P̄1 (الحافة الهابطة عند ترك الزر). J = K = 1 يقلب الحالة في كل نبضة.', 'J = S1, K = S2, clock from the falling-edge button P2 (yellow). J = K = 1 toggles on every pulse.']},
  {id: 'e30', t: ['إضافي: عداد تموجي بأربعة بتات (7476 × 2)', 'Extra: 4-bit ripple counter (7476 × 2)'], ins: [], outs: ['L1', 'L2', 'L3', 'L4'], seq: 1,
    w: [['C1', 'jk1.1'], ['jk1.15', 'jk1.6'], ['jk1.11', 'jk2.1'], ['jk2.15', 'jk2.6'], ['jk1.15', 'L1'], ['jk1.11', 'L2'], ['jk2.15', 'L3'], ['jk2.11', 'L4'], ['jk1.15', 'D1A'], ['jk1.11', 'D1B'], ['jk2.15', 'D1C'], ['jk2.11', 'D1D']],
    note: ['J وK غير موصولة فتقرأ 1، فكل قلّاب يقلب حالته. النبضة من مخرج 1 Hz في مولّد النبضات؛ شاهد العدّ من 0 إلى 15 على الـ LED، ومن 0 إلى 9 على الشاشة.', 'J and K are left open so they read 1 and each flip-flop toggles. The clock comes from the 1 Hz output; watch the count 0–15 on the LEDs and 0–9 on the display.']}
];

const RAILS = {V: [...Array(8)].map((_, i) => 330 + i * 28).concat([...Array(8)].map((_, i) => 980 + i * 28)), G: [...Array(8)].map((_, i) => 300 + i * 28).concat([...Array(8)].map((_, i) => 980 + i * 28))};
EXPS.forEach(e => {
  const blks = [...new Set(e.w.flat().map(j => (/^(\w+)\.\d+$/.exec(j) || [])[1]).filter(Boolean))], tb = Object.assign({tb14: '7410', tb16: '74153'}, e.setup || {});
  const pw = [], taken = new Set(e.w.flat());
  const freeRail = (k, x) => { const order = RAILS[k].map((v, i) => [Math.abs(v - x), i]).sort((a, c) => a[0] - c[0]); const hit = order.find(([, i]) => !taken.has(k + i)) || order[0]; taken.add(k + hit[1]); return k + hit[1]; };
  blks.forEach(id => { const b = BLOCKS.find(x => x.id === id), ic = b && ICS[b.chip || tb[id]]; if (!ic) return;
    const pin = p => { const half = ic.pins / 2, k = p <= half ? p - 1 : ic.pins - p; return b.x + k * PITCH; };
    pw.push([freeRail('V', pin(ic.vcc)), `${id}.${ic.vcc}`], [freeRail('G', pin(ic.gnd)), `${id}.${ic.gnd}`]); });
  e.pw = pw.length; e.w = pw.concat(e.w.filter(([a, c]) => !pw.some(([x, y]) => (x === a && y === c) || (x === c && y === a))));
});

/* ---------------- UI ---------------- */
let S, E, cords = [], pick = null, selCord = -1, rows = [], R = null, last = 0, clkAcc = 0, viewK = 1, J = [];
const init = () => ({power: 0, sw: Array(12).fill(0), ck: CLKS.map(() => 0), t: 0, p1: 0, p2: 0, tb: {tb14: '7410', tb16: '74153'}, out: {}});
const save = () => XM ? XM.save() : window.__mhkExam ? 0 : store.set('mhk-dlab2', {cords, e: E.id, rows, tb: S.tb});
const jackXY = id => J.find(j => j.id === id);
const BNAME = {jk1: 'J-K 1', jk2: 'J-K 2', not1: 'NOT 1', not2: 'NOT 2', d: 'D-FF', add: '7483', cmp: '7485', dec: '7442', enc: '74147', tb14: 'TEST-14', tb16: 'TEST-16', and: 'AND', or: 'OR', nand: 'NAND', nor: 'NOR', xor: 'XOR'};
const lab = id => { const j = jackXY(id); if (!j) return id;
  if (j.blk) { const b = BLOCKS.find(x => x.id === j.blk), ic = ICS[b.chip || S.tb[b.id]], sup = ic && (j.pin === ic.vcc ? 'VCC' : j.pin === ic.gnd ? 'GND' : '');
    return `${BNAME[b.id] || b.title.split(' ')[0]} ${!b.chip ? `pin ${j.pin}${sup ? ` (${sup})` : ''}` : j.lab}`; }
  return j.n === 'VCC' ? '+5 V' : j.n === 'GND' ? 'GND' : j.lab || id; };
const chipName = b => { const c = b.chip || S.tb[b.id]; return !b.chip ? tx(`${c} (لوحة الاختبار ${b.id.slice(2)})`, `${c} (${b.id.slice(2)}-pin test board)`) : /^(not|jk)\d$/.test(b.id) ? `${c} (${BNAME[b.id]})` : c; };
function autoCords(pairs) { return pairs.map(p => p.slice()); }
function cordPath(a, b) { const A = jackXY(a), B = jackXY(b); if (!A || !B) return ''; const sag = 40 + Math.hypot(A.x - B.x, A.y - B.y) * .18; return `M${A.x} ${A.y} C ${A.x} ${A.y + sag}, ${B.x} ${B.y + sag}, ${B.x} ${B.y}`; }
const CC = ['#d62f2f', '#1b1b1b', '#e6b400', '#2563eb', '#16a37a', '#8e44ad'];

/* ---------------- sounds (Web Audio, synthesised: no files) ---------------- */
const SND = {on: store.get('mhk-dlab-snd', 1), ac: null, hum: null, log: []};
function sndInit() {
  if (SND.ac) { if (SND.ac.state === 'suspended') SND.ac.resume(); return SND.ac; }
  try { SND.ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { SND.ac = null; }
  return SND.ac;
}
function noiseBuf(ac, sec) { const b = ac.createBuffer(1, Math.ceil(ac.sampleRate * sec), ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; }
// one short transient: filtered noise burst plus an optional pitched body
function burst(t0, {dur = .02, f = 3000, q = 1.5, vol = .5, tone = 0, tdur = .04, type = 'bandpass'} = {}) {
  const ac = SND.ac, n = ac.createBufferSource(), bp = ac.createBiquadFilter(), g = ac.createGain();
  n.buffer = noiseBuf(ac, dur + .02); bp.type = type; bp.frequency.value = f; bp.Q.value = q;
  g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(.0005, t0 + dur);
  n.connect(bp).connect(g).connect(ac.destination); n.start(t0); n.stop(t0 + dur + .02);
  if (tone) { const o = ac.createOscillator(), og = ac.createGain(); o.frequency.setValueAtTime(tone, t0); o.frequency.exponentialRampToValueAtTime(tone * .6, t0 + tdur);
    og.gain.setValueAtTime(vol * .5, t0); og.gain.exponentialRampToValueAtTime(.0005, t0 + tdur); o.connect(og).connect(ac.destination); o.start(t0); o.stop(t0 + tdur + .02); }
}
function snd(kind) {
  SND.log.push(kind); if (SND.log.length > 20) SND.log.shift();
  if (!SND.on || !sndInit()) return; const t = SND.ac.currentTime + .005;
  switch (kind) {
    case 'pwrOn': burst(t, {dur: .035, f: 1600, q: 1, vol: .8, tone: 150, tdur: .09}); beep(t + .08, 660, .09, .07); beep(t + .17, 990, .14, .07); humStart(); break;   // clack + rising two-tone
    case 'pwrOff': burst(t, {dur: .035, f: 1300, q: 1, vol: .8, tone: 110, tdur: .1}); sweep(t + .06, 700, 180, .35, .08); humStop(); break;            // clack + falling whine
    case 'sw1': burst(t, {dur: .012, f: 5200, q: 2.5, vol: .6}); burst(t + .016, {dur: .018, f: 3200, q: 2, vol: .45, tone: 1300, tdur: .03}); break;          // toggle to 1: bright click
    case 'sw0': burst(t, {dur: .014, f: 2600, q: 2, vol: .6}); burst(t + .02, {dur: .024, f: 1500, q: 1.6, vol: .45, tone: 520, tdur: .04}); break;           // toggle to 0: duller click
    case 'ok': burst(t, {dur: .025, f: 1200, q: 1, vol: .55, tone: 220, tdur: .05}); beep(t + .05, 880, .07, .06); beep(t + .12, 1320, .12, .06); break;     // cord on a correct step
    case 'done': [523, 659, 784, 1047].forEach((f, k) => beep(t + .05 + k * .1, f, k === 3 ? .3 : .1, .07)); break;                                          // every step wired
    case 'sw': burst(t, {dur: .012, f: 4200, q: 2, vol: .55}); break;
    case 'btnDn': burst(t, {dur: .015, f: 2000, q: 1.2, vol: .45, tone: 380, tdur: .03}); break;
    case 'btnUp': burst(t, {dur: .012, f: 2800, q: 1.2, vol: .3}); break;
    case 'plug': burst(t, {dur: .025, f: 1200, q: 1, vol: .55, tone: 220, tdur: .05}); burst(t + .03, {dur: .01, f: 3500, vol: .3}); break;
    case 'unplug': burst(t, {dur: .03, f: 900, q: .8, vol: .45, tone: 300, tdur: .06}); break;
    case 'pick': burst(t, {dur: .008, f: 5000, q: 3, vol: .2}); break;
    case 'chip': burst(t, {dur: .02, f: 1600, vol: .4}); burst(t + .05, {dur: .02, f: 1900, vol: .35}); break;
    case 'tick': burst(t, {dur: .006, f: 6000, q: 4, vol: .12}); break;
    case 'warn': { const ac = SND.ac, o = ac.createOscillator(), g = ac.createGain(); o.type = 'square'; o.frequency.value = 420; g.gain.setValueAtTime(.06, t); g.gain.setValueAtTime(0, t + .12); g.gain.setValueAtTime(.06, t + .18); g.gain.linearRampToValueAtTime(0, t + .3); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + .32); break; }
  }
}
function beep(t0, f, d, vol, type = 'sine') { const ac = SND.ac, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vol, t0 + .01); g.gain.exponentialRampToValueAtTime(.0005, t0 + d); o.connect(g).connect(ac.destination); o.start(t0); o.stop(t0 + d + .02); }
function sweep(t0, f1, f2, d, vol) { const ac = SND.ac, o = ac.createOscillator(), g = ac.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(f1, t0); o.frequency.exponentialRampToValueAtTime(f2, t0 + d); g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(.0005, t0 + d); o.connect(g).connect(ac.destination); o.start(t0); o.stop(t0 + d + .02); }
// faint mains hum of the power supply while the board is on
function humStart() {
  if (!SND.ac || SND.hum) return; const ac = SND.ac, g = ac.createGain(), lp = ac.createBiquadFilter(), o1 = ac.createOscillator(), o2 = ac.createOscillator();
  o1.frequency.value = 100; o2.frequency.value = 200; o2.type = 'triangle'; lp.type = 'lowpass'; lp.frequency.value = 400;
  g.gain.setValueAtTime(0, ac.currentTime); g.gain.linearRampToValueAtTime(.018, ac.currentTime + .25);
  o1.connect(lp); o2.connect(lp); lp.connect(g).connect(ac.destination); o1.start(); o2.start(); SND.hum = {g, o: [o1, o2]};
}
function humStop() {
  if (!SND.hum) return; const h = SND.hum, t = SND.ac.currentTime; SND.hum = null;
  h.g.gain.cancelScheduledValues(t); h.g.gain.setValueAtTime(h.g.gain.value, t); h.g.gain.linearRampToValueAtTime(0, t + .4); h.o.forEach(o => o.stop(t + .45));
}
function draw() {
  J = jacksFor(S);
  let s = boardSvg(S, R, J);
  s += cords.map(([a, b], k) => { const d = cordPath(a, b); return `<path d="${d}" fill="none" stroke="#000" stroke-opacity=".25" stroke-width="8" stroke-linecap="round"/><path class="dcord${k === selCord ? ' sel' : ''}" data-k="${k}" d="${d}" fill="none" stroke="${CC[k % 6]}" stroke-width="5" stroke-linecap="round"/>`; }).join('');
  s += J.map(j => jackSvg(j, pick === j.id)).join('');
  s += cords.map(([a, b], k) => [a, b].map(id => { const q = jackXY(id); return q ? `<circle cx="${q.x}" cy="${q.y}" r="7" fill="${CC[k % 6]}" stroke="#000" stroke-width="1.5" pointer-events="none"/>` : ''; }).join('')).join('');
  // inside an exam: the task's own switches and lamps are ringed, so the circuit is built on them
  if (XM && !XM.view) [...E.ins.map(id => [id, '#38b6ff']), ...E.outs.map(id => [id, '#ff9f43'])].forEach(([id, c]) => { const q = jackXY(id); if (q) s += `<circle cx="${q.x}" cy="${q.y}" r="22" fill="none" stroke="${c}" stroke-width="5" pointer-events="none"/><text x="${q.x}" y="${q.y - 28}" font-size="24" font-weight="800" text-anchor="middle" fill="${c}" stroke="#06131c" stroke-width="5" paint-order="stroke" pointer-events="none">${id}</text>`; });
  s += `<text x="994" y="1345" font-size="28" font-weight="700" text-anchor="middle" fill="#cfe9ff" stroke="#06131c" stroke-width="6" paint-order="stroke">Designed by Mohammed Hamzah Khudhur</text>`;
  $('dpanel').innerHTML = s;
  const f = nets(J, cords), shortNow = f('VCC') === f('GND'), ok = E.w.map(([a, b], k) => f(a) === f(b) && !(shortNow && k < (E.pw || 0)));
  if (XM) { if (XM.view) { $('dstat').innerHTML = ''; return; }
    const f3 = nets(J, cords), wired = id => cords.some(c => c.some(j => f3(j) === f3(id))), loose = E.outs.filter(o => !wired(o)), lin = E.ins.filter(i => !wired(i));
    const other = [...new Set(cords.flat().filter(j => /^[SL]\d+$/.test(j) && !E.ins.includes(j) && !E.outs.includes(j)))], B = t => `<bdi dir="ltr">${t}</bdi>`;
    const ch = [];
    if (!S.power) ch.push('⚠️ ' + tx('شغّل POWER لتعمل اللوحة.', 'Switch POWER on.'));
    else ch.push(`<span dir="ltr">${E.ins.map(i => `${i}=${S.sw[+i.slice(1) - 1]}`).join(' ')} → ${E.outs.map(o => `${o}=${R ? R.val(o) ?? '·' : '·'}`).join(' ')}</span>`);
    if (other.length) ch.push('⚠️ ' + tx(`وصّلت ${B(other.join(' ، '))} وهي ليست من المهمة. المهمة تطلب المداخل على ${B(E.ins.join(' ، '))} والمخارج على ${B(E.outs.join(' ، '))} (المؤشَّرة بحلقات على اللوحة)، والقراءات تُؤخذ منها فقط.`, `You wired ${B(other.join(', '))}, which the task does not use. Inputs go on ${B(E.ins.join(', '))} and outputs on ${B(E.outs.join(', '))} (ringed on the board); readings are taken from them only.`));
    else if (cords.length && (loose.length || lin.length)) ch.push('⚠️ ' + tx(`غير موصول بعد: ${B([...lin, ...loose].join(' ، '))}.`, `Not wired yet: ${B([...lin, ...loose].join(', '))}.`));
    $('dstat').innerHTML = (xmMsg && Date.now() < xmMsg.t ? xmMsg.h : '') + ch.map(x => `<span class="chip${/^⚠️/.test(x) ? ' bad' : ''}" style="white-space:normal;font-family:inherit;line-height:1.7">${x}</span>`).join(''); return; }
  $('dchk').innerHTML = E.w.map(([a, b], k) => `<li class="${ok[k] ? 'ok' : ''}">${ok[k] ? '✅' : '⬜'} <b dir="ltr">${lab(a)} ↔ ${lab(b)}</b></li>`).join('');
  $('dprog').textContent = `${ok.filter(Boolean).length}/${ok.length}`;
  const st = [];
  if (!S.power) st.push(tx('شغّل POWER لتعمل اللوحة. غيّر الأسلاك والقدرة مطفأة.', 'Switch POWER on to run the board. Change cords with the power off.'));
  { const f2 = nets(J, cords), bad = [], rev = [], P5 = '<bdi dir="ltr">+5 V</bdi>';
    if (E.setup) Object.entries(E.setup).forEach(([id, c]) => { if (S.tb[id] !== c) st.push('⚠️ ' + tx(`هذه التجربة تحتاج ${c} في لوحة الاختبار ذات ${id.slice(2)} طرفاً، والموجود الآن ${S.tb[id]}. أطفئ POWER واضغط اسم الشريحة لتغييرها.`, `This experiment needs a ${c} in the ${id.slice(2)}-pin test board; it now holds a ${S.tb[id]}. Switch POWER off and tap the chip name to change it.`)); });
    if (f2('VCC') === f2('GND')) st.push('⛔ ' + tx(`قصر: ${P5} والأرضي صارا موصولين معاً (مباشرةً أو عبر طرف شريحة). افصل السلك الذي ربطهما.`, `Short: ${P5} and ground are joined (directly or through a chip pin). Remove the cord that joins them.`));
    else BLOCKS.forEach(b => { const chip = b.chip || S.tb[b.id], ic = ICS[chip]; if (!ic || !cords.some(c => c.some(x => x.startsWith(b.id + '.')))) return;
      const pv = f2(b.id + '.' + ic.vcc), pg = f2(b.id + '.' + ic.gnd), v = pv === f2('VCC'), g0 = pg === f2('GND'), nm = chipName(b);
      if (pv === f2('GND') || pg === f2('VCC')) rev.push(tx(`${nm}: الطرف ${ic.vcc} (VCC) إلى ${P5} والطرف ${ic.gnd} (GND) إلى الأرضي`, `${nm}: pin ${ic.vcc} (VCC) goes to ${P5} and pin ${ic.gnd} (GND) to ground`));
      else if (!v || !g0) bad.push(tx(`${nm} – ${!v ? `الطرف ${ic.vcc} (VCC) بـ ${P5}` : ''}${!v && !g0 ? ' و' : ''}${!g0 ? `الطرف ${ic.gnd} (GND) بالأرضي` : ''}`, `${nm} – ${!v ? `pin ${ic.vcc} (VCC) to ${P5}` : ''}${!v && !g0 ? ' and ' : ''}${!g0 ? `pin ${ic.gnd} (GND) to ground` : ''}`)); });
    if (rev.length) st.push('⛔ ' + tx('قطبية التغذية معكوسة. في المختبر هذا يُتلف الشريحة. الصحيح: ', 'Reversed supply. On the real board this ruins the chip. Correct: ') + rev.join(tx('، ', '; ')));
    if (bad.length) st.push('⚠️ ' + tx('هذه الشرائح بلا تغذية فلا تعمل. صِل: ', 'No supply on these chips, so they do nothing. Patch: ') + bad.join(tx('، ', '; '))); }
  if (R && R.clash && !R.short) st.push('⚠️ ' + tx('مخرجان موصولان معاً بقيمتين مختلفتين (تعارض).', 'Two outputs with different levels are tied together (clash).'));
  if (R && R.osc) st.push('⚠️ ' + tx('الدائرة تتذبذب ولا تستقر.', 'The circuit oscillates and does not settle.'));
  if (S.power) st.push(`<span dir="ltr">${E.ins.map(i => `${i}=${S.sw[+i.slice(1) - 1]}`).join(' ')} → ${E.outs.map(o => `${o}=${R ? R.val(o) ?? '·' : '·'}`).join(' ')}</span>`);
  if (window.__mhkExam) st.splice(S.power ? 0 : 1);   // exam: no wiring or chip-supply hints
  $('dstat').innerHTML = st.map(x => `<span class="chip${/^(⛔|⚠️)/.test(x) ? ' bad' : ''}">${x}</span>`).join('');
}
function table() {
  const h = `<thead><tr><th>#</th>${E.ins.map(i => `<th>${i}</th>`).join('')}${E.outs.map(o => `<th>${o}</th>`).join('')}${E.fx && !XM ? `<th>${tx('النظري', 'Theory')}</th>` : ''}</tr></thead>`;
  const b = rows.filter(r => r.e === E.id).map((r, k) => `<tr><td>${k + 1}</td>${r.i.map(v => `<td>${v}</td>`).join('')}${r.o.map(v => `<td>${v}</td>`).join('')}${E.fx && !XM ? `<td>${r.ok ? '✅' : '❌ ' + r.th.join('')}</td>` : ''}</tr>`).join('');
  $('dtab').innerHTML = h + `<tbody>${b || `<tr><td colspan="${E.ins.length + E.outs.length + 2}">${tx('لا توجد قراءات بعد', 'No readings yet')}</td></tr>`}</tbody>`;
}
function record() {
  if (!S.power || !R) return;
  // in an exam a lamp of the task that is not wired would be written as 0: say so instead of recording it
  if (XM) { const f3 = nets(J, cords), loose = E.outs.filter(o => !cords.some(c => c.some(j => f3(j) === f3(o))));
    if (loose.length) { snd('warn'); xmMsg = {t: Date.now() + 6000, h: `<span class="chip bad" style="white-space:normal;font-family:inherit;line-height:1.7">⛔ ${tx(`لم تُسجَّل: المخرج <bdi dir="ltr">${loose.join(' ، ')}</bdi> غير موصول. وصّل مخرج دائرتك بالثنائي المطلوب في المهمة.`, `Not recorded: output <bdi dir="ltr">${loose.join(', ')}</bdi> is not wired. Wire your circuit's output to the lamp the task names.`)}</span>`}; return; }  xmMsg = null; }
  const i = E.ins.map(x => S.sw[+x.slice(1) - 1]), o = E.outs.map(x => (R.val(x) === 1 ? 1 : 0)), th = E.fx ? E.fx(i) : null;
  rows.push({e: E.id, i, o, th, ok: th ? th.every((v, k) => v === o[k]) : true}); save(); table(); if (XM) { snd('sw'); return XM.push(); }
  { const f = nets(J, cords), n = E.ins.length; window.dispatchEvent(new CustomEvent('lab-rec', {detail: {e: E.id, key: i.join('') + (E.fx ? '' : '/' + rows.length), wired: f('VCC') !== f('GND') && E.w.every(([a, b]) => f(a) === f(b)), ok: rows[rows.length - 1].ok, need: E.fx ? (n > 4 ? 8 : 1 << n) : 4}})); }
  if (window.XLABR && !bulk) { const n = rows.filter(r => r.e === E.id).length; window.XLABR.onRecord(n); }
}
/* inside an exam (exam/sim.js): the student's own switches and lamps, and three points for the teacher:
   [the circuit gives the right output for every input, the named ICs are used and supplied, truth table recorded] */
function xmStart(d) {
  const m = {}; E.ins.forEach((x, k) => { m[x] = XM.q.io.i[k]; }); E.outs.forEach((x, k) => { m[x] = XM.q.io.o[k]; });
  E = Object.assign({}, E, {ins: E.ins.map(x => m[x]), outs: E.outs.map(x => m[x]), w: E.w.map(p => p.map(j => m[j] || j))});
  if (d.sw) S.sw = d.sw.slice(); if (XM.view) S.power = 1;
  XM.api = {rows: () => rows.length, answer: xmAnswer};
}
function xmAnswer() {
  const f = nets(J, cords), chipOf = id => { const b = BLOCKS.find(x => x.id === id); return b && (b.chip || S.tb[id]); }, blk = w => [...new Set(w.flat().map(j => (/^(\w+)\.\d+$/.exec(j) || [])[1]).filter(Boolean))];
  const fed = id => { const ic = ICS[chipOf(id)]; return ic && f('VCC') !== f('GND') && f(`${id}.${ic.vcc}`) === f('VCC') && f(`${id}.${ic.gnd}`) === f('GND'); };
  const mine = blk(cords).filter(fed).map(chipOf), chips = [...new Set(blk(E.w).map(chipOf))].every(c => mine.includes(c)) ? 1 : 0;
  // try every input on the student's own wiring
  const n = E.ins.length, keep = {sw: S.sw.slice(), power: S.power, out: S.out}; let right = 0; S.power = 1;
  for (let v = 0; v < (1 << n); v++) { const i = E.ins.map((x, k) => (v >> (n - 1 - k)) & 1); E.ins.forEach((x, k) => { S.sw[+x.slice(1) - 1] = i[k]; }); let r = evaluate(S, J, cords); r = evaluate(S, J, cords);
    if (E.fx(i).every((t, k) => r.val(E.outs[k]) === t)) right++; }
  S.sw = keep.sw; S.power = keep.power; S.out = keep.out; R = evaluate(S, J, cords);
  const works = chips && right === 1 << n ? 1 : 0, seen = new Set(rows.filter(r => r.ok).map(r => r.i.join('')));
  return {k: [works, chips, works ? Math.round(seen.size / (1 << n) * 100) / 100 : 0], cords, e: E.id, tb: S.tb, sw: S.sw, h: [...E.ins, ...E.outs], rows: rows.map(r => Object.assign({}, r, {x: [...r.i, ...r.o].join(' | ')}))};
}
function renderAll() {
  if (XM) { table(); draw(); return; }
  $('dexp').innerHTML = EXPS.map(x => `<option value="${x.id}"${x === E ? ' selected' : ''}>${(L() ? x.t[1] : x.t[0])}</option>`).join('');
  $('dnote').innerHTML = bi(E.note[0], E.note[1]);
  $('dall').hidden = !E.fx || E.ins.length > 4;
  table(); draw();
}
function tick(now) {
  const dt = Math.min(.1, (now - (last || now)) / 1000); last = now;
  if (S.power) {
    // the fastest clock that is actually wired sets the step; very fast clocks are slowed to at most 60 steps a frame
    const used = CLKS.map(([id], k) => (cords.some(c => c.includes(id)) ? k : -1)).filter(k => k >= 0), fmax = used.length ? Math.max(...used.map(k => CLKS[k][1])) : 1;
    const steps = Math.min(60, Math.max(1, Math.ceil(dt * fmax * 2))), h = dt / steps, slow = fmax * 2 * dt > 60 ? 60 / (fmax * 2 * dt) : 1;
    for (let n = 0; n < steps; n++) { S.t += h * slow; const ck = CLKS.map(([, f]) => (Math.floor(S.t * f * 2) % 2)); if (ck.some((v, k) => v !== S.ck[k])) { if (ck[0] !== S.ck[0] && cords.some(c => c.includes('C1'))) snd('tick'); S.ck = ck; if (used.length) R = evaluate(S, J, cords); } }
  }
  R = evaluate(S, J, cords); draw(); requestAnimationFrame(tick);
}

/* ---------------- exam mode ----------------
   A clean board: nothing from earlier visits, no experiment, auto-wiring, checklist, truth table, hints or
   "correct cord" sounds, nothing saved. The task is on top. "Submit the answer" runs every combination of the
   task's inputs on S1…Sn, reads L1…Lk (floating = 0) and sends the output columns ("0110-0001") to the exam. */
function examMode(T) {
  window.__mhkExam = 1; cords = []; rows = []; S = init(); J = jacksFor(S);
  E = Object.assign({}, EXPS[0], {id: 'exam', w: [], pw: 0, ins: [], outs: [], fx: null, setup: null, note: ['', '']});
  const css = document.createElement('style');
  css.textContent = `body.dexam>*:not(main):not(.xlock):not(script):not(style),body.dexam main>*:not(#dl),body.dexam label:has(#dexp),body.dexam #dauto,body.dexam #dnote,body.dexam .mgrid,body.dexam #prelab,body.dexam a{display:none!important}
  body.dexam main{padding-top:6px}.xtask{position:sticky;top:0;z-index:20;background:#0f2633;color:#e6f3fb;border:1px solid #1f5068;border-radius:14px;padding:10px 12px;margin:0 0 8px;line-height:1.8}
  .xtask button{font:inherit;font-weight:700;min-height:40px;padding:0 16px;border-radius:10px;border:0;background:#1f7a4d;color:#fff;cursor:pointer}.xlock{position:fixed;inset:0;z-index:99;background:rgba(8,20,28,.82);color:#fff;display:grid;place-items:center;font-size:22px;text-align:center;padding:20px}`;
  document.head.appendChild(css); document.body.classList.add('dexam');
  document.addEventListener('contextmenu', e => e.preventDefault());
  $('dl').insertAdjacentHTML('afterbegin', `<div class="xtask" dir="rtl"><b>📝 ${tx('مهمة الامتحان', 'Exam task')}:</b> ${xesc(T.ar)}.replace(/([A-Za-z0-9][A-Za-z0-9 .,+−\-×\/·'⊕()=<>Ωµ\[\]]*[A-Za-z0-9\])'Ωµ]|[A-Za-z0-9])/g, '<bdi dir="ltr">$1</bdi>')}
    <div style="margin-top:6px"><button type="button" id="xsend">✅ ${tx('تسليم الجواب', 'Submit the answer')}</button></div></div>`);
  addEventListener('blur', () => { try { parent.postMessage({t: 'mhk-sim-blur'}, location.origin); } catch (e) {} });
  // only the basic gate blocks may be used (no MSI blocks, test boards, flip-flops or clocks); a clash, oscillation,
  // short or an undefined LED level in any input combination makes the answer invalid ("x")
  const GATES = new Set(['and', 'nand', 'nor', 'or', 'xor', 'not1', 'not2']);
  const allowed = () => cords.every(c => c.every(id => { const b = id.split('.')[0]; return !id.includes('.') ? /^(S\d+|L\d+|V\d+|G\d+|VCC|GND|PRB)$/.test(id) : GATES.has(b); }));
  const check = () => {
    if (!S.power) return null;
    if (!allowed()) return 'x';
    const keep = S.sw.slice(), n = T.n || 2, k = T.k || 1, cols = Array(k).fill(''); let bad = 0;
    for (let v = 0; v < (1 << n); v++) {
      for (let i = 0; i < n; i++) S.sw[i] = (v >> (n - 1 - i)) & 1;
      const r = evaluate(S, J, cords);
      if (r.clash || r.osc || r.short) bad = 1;
      for (let j = 0; j < k; j++) { const x = r.val('L' + (j + 1)); if (x === 'X') bad = 1; cols[j] += x === 1 ? '1' : '0'; }
    }
    S.sw = keep; R = evaluate(S, J, cords);
    return bad ? 'x' : cols.join('-');
  };
  let sent = 0;
  const send = v => { if (sent) return; sent = 1; $('xsend').disabled = true;
    try { parent.postMessage({t: 'mhk-sim', id: T.id, v}, location.origin); } catch (e) {}
    document.body.insertAdjacentHTML('beforeend', `<div class="xlock">🔒 ${tx('سُلِّم الجواب وقُفل المحاكي.', 'Answer submitted; the simulator is locked.')}</div>`); };
  // the exam page asks for the answer when the question's time runs out
  addEventListener('message', e => { if (e.source === parent && e.origin === location.origin && e.data && e.data.t === 'mhk-sim-collect') send(check()); });
  $('xsend').onclick = () => {
    if (sent) return;
    const v = check();
    window.LABASK.yes(v == null ? tx('اللوحة مطفأة (POWER)، فلا يمكن فحص الدائرة. تسليم المهمة دون جواب؟', 'The board is off (POWER), so the circuit cannot be checked. Submit without an answer?')
      : v === 'x' ? tx('الدائرة لا تطابق شروط المهمة (استعمل بوابات اللوحة الأساسية فقط، بلا تعارض بين المخارج). إن سلّمت الآن يُحسب الجواب خاطئاً. تسليم؟', 'The circuit does not meet the task rules (basic gate blocks only, no clashing outputs). Submitting now counts as wrong. Submit?')
      : tx('ستُفحص دائرتك الآن لكل تراكيب المداخل ويُسلَّم الجواب، ولا يمكن تعديله بعد التسليم. متابعة؟', 'Your circuit will be checked for every input combination and submitted; it cannot be changed afterwards. Go on?'), () => send(v));
  };
}
document.addEventListener('DOMContentLoaded', () => {
  if (!$('dpanel')) return;
  if (/[?&]exam=1/.test(location.search) && window.parent === window) { $('dl').innerHTML = `<p class="note" style="font-size:18px">${tx('هذه مهمة امتحان: تُؤدّى من شاشة الامتحان فقط.', 'This is an exam task: it is done from the exam screen only.')}</p>`; return; }
  S = init(); const d = XM ? XM.state : store.get('mhk-dlab2', {}); E = EXPS.find(x => x.id === (XM ? XM.q.e : d.e)) || EXPS[0]; rows = d.rows || []; if (d.tb) S.tb = d.tb;
  J = jacksFor(S); cords = (d.cords || []).filter(([a, b]) => jackXY(a) && jackXY(b));
  const qe = !XM && new URLSearchParams(location.search).get('e'); if (qe && EXPS.find(x => x.id === qe)) E = EXPS.find(x => x.id === qe);
  // exam mode (الامتحان الأونلاين المدمج بالمحاكي): opened inside the exam page with ?exam=1&task=…
  { const XQ = new URLSearchParams(location.search); let XT = null; try { XT = XQ.get('exam') && window.parent !== window ? JSON.parse(decodeURIComponent(escape(atob(XQ.get('task') || '')))) : null; } catch (e) {} if (XT) examMode(XT); }
  const warn = () => { snd('warn'); $('dstat').insertAdjacentHTML('afterbegin', `<span class="chip bad">🔒 ${tx('أطفئ POWER قبل تغيير الأسلاك أو الشرائح', 'Switch POWER off before changing cords or chips')}</span>`); };
  $('dpanel').addEventListener('pointerdown', e => {
    const t = e.target;
    if (t.closest('.pwr')) { S.power = S.power ? 0 : 1; snd(S.power ? 'pwrOn' : 'pwrOff'); if (!S.power) { Object.keys(FFST).forEach(k => delete FFST[k]); S.out = {}; } return; }
    const sw = t.closest('.sw'); if (sw) { S.sw[+sw.dataset.s] ^= 1; snd(S.sw[+sw.dataset.s] ? 'sw1' : 'sw0'); return; }
    const pb = t.closest('.pbtn'); if (pb) { const k = pb.dataset.p; S[k] = 1; snd('btnDn'); const up = () => { S[k] = 0; snd('btnUp'); window.removeEventListener('pointerup', up); }; window.addEventListener('pointerup', up); return; }
    const tb = t.closest('.tbsel'); if (tb) { if (S.power) return warn(); const L2 = TB[tb.dataset.tb], i = L2.indexOf(S.tb[tb.dataset.tb]), was = ICS[S.tb[tb.dataset.tb]]; S.tb[tb.dataset.tb] = L2[(i + 1) % L2.length];
      // the old chip's supply cords would land on the new chip's inputs: they come off with the chip
      if (was) { const old = [`${tb.dataset.tb}.${was.vcc}`, `${tb.dataset.tb}.${was.gnd}`]; cords = cords.filter(c => !c.some(x => old.includes(x))); } snd('chip'); delete FFST[tb.dataset.tb]; J = jacksFor(S); cords = cords.filter(([a, b]) => jackXY(a) && jackXY(b)); save(); draw(); return; }
    const cd = t.closest('.dcord'); if (cd) { selCord = +cd.dataset.k; pick = null; $('ddel').hidden = false; return; }
    const j = t.closest('.dj'); if (!j) { pick = null; selCord = -1; $('ddel').hidden = true; return; }
    if (S.power) return warn();
    const id = j.dataset.j; if (!pick) { pick = id; snd('pick'); return; }
    if (pick !== id) { const f0 = nets(J, cords), b0 = E.w.filter(([a, c]) => f0(a) === f0(c)).length; cords.push([pick, id]); save();
      const f1 = nets(J, cords), b1 = E.w.filter(([a, c]) => f1(a) === f1(c)).length; snd(XM ? 'plug' : b1 === E.w.length && b1 > b0 ? 'done' : b1 > b0 ? 'ok' : 'plug'); } pick = null;
  });
  $('ddel').onclick = () => { if (S.power) return warn(); if (selCord >= 0) { cords.splice(selCord, 1); snd('unplug'); selCord = -1; $('ddel').hidden = true; save(); } };
  if (!XM) $('dexp').onchange = e => { E = EXPS.find(x => x.id === e.target.value); save(); renderAll(); if (window.XLABR) window.XLABR.onExp(); };
  if (!XM) $('dauto').onclick = () => { if (S.power) return warn(); window.dispatchEvent(new Event('lab-help')); if (E.setup) Object.assign(S.tb, E.setup); Object.keys(FFST).forEach(k => delete FFST[k]); J = jacksFor(S); cords = autoCords(E.w); snd('plug'); setTimeout(() => snd('plug'), 90); save(); renderAll(); };
  $('dclear').onclick = () => { if (S.power) return warn(); if (window.__mhkExam) return cords.length && window.LABASK.yes(tx('إزالة كل الأسلاك؟', 'Remove all cords?'), () => { cords = []; snd('unplug'); draw(); }); if (cords.length && !confirm(tx('إزالة كل الأسلاك؟', 'Remove all cords?'))) return; cords = []; window.dispatchEvent(new Event('lab-clear')); snd('unplug'); save(); draw(); };
  $('drec').onclick = record;
  if (!XM) $('dall').onclick = () => { if (!S.power) return; const n = E.ins.length, keep = S.sw.slice(); bulk = true; for (let v = 0; v < (1 << n); v++) { E.ins.forEach((x, k) => { S.sw[+x.slice(1) - 1] = (v >> (n - 1 - k)) & 1; }); R = evaluate(S, J, cords); R = evaluate(S, J, cords); record(); } bulk = false; S.sw = keep; R = evaluate(S, J, cords); draw(); if (window.XLABR) window.XLABR.snapAs(['جدول الصدق لكل الحالات', 'Truth table for all combinations']); };
  $('drst').onclick = () => { rows = rows.filter(r => r.e !== E.id); save(); table(); if (window.XLABR) window.XLABR.onClear(); };
  if (!XM) $('dcsv').onclick = () => { if (window.XLABR) return window.XLABR.excel(); const R2 = rows.filter(r => r.e === E.id), csv = [[...E.ins, ...E.outs, 'theory'].join(',')].concat(R2.map(r => [...r.i, ...r.o, r.th ? r.th.join('') : ''].join(','))).join('\n'); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], {type: 'text/csv'})); a.download = 'del003-' + E.id + '.csv'; a.click(); };
  const sb = () => { $('dsnd').innerHTML = (SND.on ? '🔊 ' : '🔇 ') + bi('الصوت', 'Sound'); }; sb();
  $('dsnd').onclick = () => { SND.on = SND.on ? 0 : 1; store.set('mhk-dlab-snd', SND.on); if (SND.on) { sndInit(); if (S.power) humStart(); snd('sw'); } else humStop(); sb(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) humStop(); else if (S.power && SND.on && SND.ac) humStart(); });
  $('dzin').onclick = () => { viewK = Math.min(2.5, viewK * 1.25); $('dpanel').style.width = (100 * viewK) + '%'; };
  $('dzout').onclick = () => { viewK = Math.max(1, viewK / 1.25); $('dpanel').style.width = (100 * viewK) + '%'; };
  new MutationObserver(renderAll).observe(document.documentElement, {attributes: true, attributeFilter: ['data-lang']});
  if (XM) xmStart(d);
  renderAll(); requestAnimationFrame(tick);
});

/* logic diagram of the experiment for the report: gates from the wired chip pins, switches as inputs, LEDs as outputs */
const GT = {'7408': 'and', '7432': 'or', '7400': 'nand', '7486': 'xor', '7402': 'nor', '74266': 'xnor', '7404': 'not', '7410': 'nand', '7411': 'and', '7427': 'nor'};
function logicOf(E) {
  const par = {}, f = x => { while (par[x] && par[x] !== x) x = par[x]; return x; }, u = (a, b) => { par[a] = par[a] || a; par[b] = par[b] || b; const A = f(a), B = f(b); if (A !== B) par[A] = B; };
  const W2 = E.w.slice(E.pw || 0);   // the supply cords are not part of the logic diagram
  W2.forEach(([a, b]) => u(a, b));
  const net = j => (par[j] ? f(j) : j), used = new Set(W2.flat()), tb = Object.assign({}, S.tb, (E.setup || {}));
  const pinOf = j => { const m = /^(\w+)\.(\d+)$/.exec(j); return m ? {blk: m[1], p: +m[2]} : null; };
  const nodes = [], ins = [], outs = [], seen = {};
  BLOCKS.forEach(b => {
    const chip = b.chip || tb[b.id], ic = ICS[chip]; if (!ic) return;
    const pins = [...used].map(pinOf).filter(x => x && x.blk === b.id && x.p !== ic.vcc && x.p !== ic.gnd).map(x => x.p);
    if (!pins.length) return;
    const lb = p => (LBL[chip] && p in LBL[chip] && LBL[chip][p]) || ic.lbl[p] || String(p), t = GT[chip];
    if (t) {
      ic.outs.forEach(o => {
        const grp = String(ic.lbl[o]).replace(/\D/g, ''), gi = Object.keys(ic.lbl).map(Number).filter(p => p !== o && !ic.outs.includes(p) && String(ic.lbl[p]).replace(/\D/g, '') === grp).sort((a, c) => String(ic.lbl[a]).localeCompare(String(ic.lbl[c])));
        if (!used.has(`${b.id}.${o}`) && !gi.some(p => used.has(`${b.id}.${p}`))) return;
        nodes.push({id: `${b.id}.${o}`, type: t, ins: gi.map(p => used.has(`${b.id}.${p}`) ? net(`${b.id}.${p}`) : null), outs: [net(`${b.id}.${o}`)], label: `${chip} (${gi.join(',')}→${o})`});
      });
    } else {
      const pi = pins.filter(p => !ic.outs.includes(p)).sort((a, c) => a - c), po = pins.filter(p => ic.outs.includes(p)).sort((a, c) => a - c);
      nodes.push({id: b.id, box: 1, ins: pi.map(p => net(`${b.id}.${p}`)), outs: po.map(p => net(`${b.id}.${p}`)), label: chip, pins: {i: pi.map(lb), o: po.map(lb)}});
    }
  });
  const isOut = j => /^(L\d+|PRB|D\d[A-D])$/.test(j);
  [...used].filter(j => !pinOf(j)).sort((a, c) => a.localeCompare(c, 'en', {numeric: true})).forEach(j => {
    const k = net(j); if (seen[j]) return; seen[j] = 1;
    if (isOut(j)) outs.push({net: k, label: j === 'PRB' ? 'PROBE' : j});
    else if (/^[VG]\d+$/.test(j)) { const c = j[0] === 'V' ? '1 (VCC)' : '0 (GND)'; if (!ins.some(x => x.label === c && x.net === k)) ins.push({net: k, label: c}); }
    else if (!/^(VCC|GND)$/.test(j)) ins.push({net: k, label: j});
  });
  // a net driven only by VCC/GND shows as a constant input
  ['VCC', 'GND'].forEach(j => { if (used.has(j)) ins.push({net: net(j), label: j === 'VCC' ? '1 (VCC)' : '0 (GND)'}); });
  // the gate's null input (unwired TTL input reads 1) is drawn by schem as a "1"
  nodes.forEach(n => { n.ins = n.ins.map(x => x == null ? '__one' + Math.random() : x); });
  return {logic: {inputs: ins, outputs: outs, nodes}};
}
/* ---------------- experiment report (assets/xlab-report.js) ---------------- */
let bulk = false;
if (window.XLABR) window.XLABR.use({
  id: 'del003', eid: () => E.id, idx: () => EXPS.indexOf(E) + 1, title: () => E.t,
  aim: () => [`التحقق عملياً من عمل «${E.t[0]}» على جهاز التدريب DEL 003، وبناء جدول الصدق ومقارنته بالجدول النظري.`, `Check "${E.t[1]}" on the DEL 003 trainer, build its truth table and compare it with the theoretical table.`],
  theory: () => [`${E.note[0]} المستوى المنطقي 1 في TTL يعني جهداً قرب 5 V، و0 يعني جهداً قرب 0 V، والمدخل غير الموصول يُقرأ 1. ولا تعمل أي شريحة حتى يوصل طرف VCC فيها بـ +5 V وطرف GND بالأرضي.`, `${E.note[1]} In TTL a logic 1 is near 5 V and a 0 near 0 V; an unconnected input reads 1. No chip works until its VCC pin is patched to +5 V and its GND pin to ground.`],
  steps: () => [E.setup ? [`أطفئ POWER وضع ${Object.entries(E.setup).map(([id, c]) => `${c} في لوحة الاختبار ذات ${id.slice(2)} طرفاً`).join(' و')}.`, `Switch POWER off and fit ${Object.entries(E.setup).map(([id, c]) => `a ${c} in the ${id.slice(2)}-pin test board`).join(' and ')}.`] : ['أطفئ POWER قبل التوصيل.', 'Switch POWER off before wiring.']]
    .concat(E.w.map(([a, b], k) => k < (E.pw || 0) ? [`صِل تغذية الشريحة: ${lab(a)} ← ${lab(b)}`, `Supply the chip: ${lab(a)} → ${lab(b)}`] : [`وصّل ${lab(a)} ← ${lab(b)}`, `Connect ${lab(a)} → ${lab(b)}`]))
    .concat([['شغّل POWER.', 'Switch POWER on.'], E.ins.length ? [`غيّر المفاتيح ${E.ins.join('، ')} لكل التركيبات، وسجّل حالة المخارج ${E.outs.join('، ')} بعد كل تغيير (أو اضغط «كل الحالات»).`, `Set switches ${E.ins.join(', ')} through every combination and record outputs ${E.outs.join(', ')} each time (or press All combinations).`] : ['راقب المخارج مع نبضات الساعة وسجّل الحالات.', 'Watch the outputs with the clock and record the states.'], ['قارن الجدول العملي بالنظري.', 'Compare the measured table with theory.']]),
  conn: () => E.w.map(([a, b]) => `${lab(a)} ↔ ${lab(b)}`),
  circuit: () => logicOf(E),
  cols: () => E.ins.map(i => ({h: i})).concat(E.outs.map(o => ({h: o, th: !!E.fx}))),
  rows: () => rows.filter(r => r.e === E.id).map(r => r.i.map(v => [String(v), null]).concat(r.o.map((v, k) => [String(v), r.th ? String(r.th[k]) : null]))),
  tasks: () => [...document.querySelectorAll('#dchk li')].map(li => ({ok: li.classList.contains('ok'), t: li.textContent.replace(/^\s*\S+\s*/, '')})),
  parts: () => [$('dpanel')]
});
if (!XM) window.DLAB = {logicOf, SND,EXPS, BLOCKS, evaluate, jacksFor, nets, get S() { return S; }, get R() { return R; }, get cords() { return cords; }, set cords(v) { cords = v; save(); }};
})();

/* Circuit diagrams for the experiment reports — University of Wasit EE portal.
   Input: a netlist of two-terminal elements {id, kind, a, b, label}. Each connected part is drawn as a closed loop
   around its source: the rest of the part is reduced to a series–parallel tree between the source terminals and drawn
   with standard symbols (series left to right, parallel branches stacked between two buses). Parts that are not
   series–parallel (a bridge, for example) are drawn as a node graph instead. Output: an SVG string.
   Designed by Mohammed Hamzah Khudhur. */
(function () {
'use strict';
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
const LW = 150, LH = 96, UP = 52, INK = '#1b2a33';
/* ---------- symbols: drawn horizontally, terminals at x = 0 and x = w, centre line y = 0 ---------- */
function sym(kind, w, rev) {
  const m = w / 2, ln = (x1, x2) => `<line x1="${x1}" y1="0" x2="${x2}" y2="0"/>`;
  let s = '', a = m - 34, b = m + 34;
  switch (kind) {
    case 'res': case 'pot': {
      let d = `M${a} 0`; for (let i = 0; i < 6; i++) d += ` L${a + 68 * (i + 0.5) / 6} ${i % 2 ? 9 : -9}`; d += ` L${b} 0`;
      s = ln(0, a) + `<path d="${d}" fill="none"/>` + ln(b, w);
      if (kind === 'pot') s += `<line x1="${a + 4}" y1="16" x2="${b - 2}" y2="-18"/><path d="M${b - 2} -18 l-9 2 l5 7 z" fill="${INK}"/>`;
      break; }
    case 'cap': case 'capp':
      s = ln(0, m - 6) + `<line x1="${m - 6}" y1="-16" x2="${m - 6}" y2="16"/>` + (kind === 'capp' ? `<path d="M${m + 10} -16 q-8 16 0 32" fill="none"/>` : `<line x1="${m + 6}" y1="-16" x2="${m + 6}" y2="16"/>`) + ln(kind === 'capp' ? m + 5 : m + 6, w) + (kind === 'capp' ? `<text x="${m - 18}" y="-12" font-size="13">+</text>` : '');
      break;
    case 'ind': case 'wind': {
      let d = `M${a} 0`; for (let i = 0; i < 4; i++) d += ` a8.5 8.5 0 0 1 17 0`;
      s = ln(0, a) + `<path d="${d}" fill="none"/>` + ln(b, w); if (kind === 'wind') s += `<line x1="${a}" y1="14" x2="${b}" y2="14"/><line x1="${a}" y1="19" x2="${b}" y2="19"/>`;
      break; }
    case 'diode': case 'zener': case 'led':
      s = ln(0, m - 12) + `<path d="M${m - 12} -12 L${m - 12} 12 L${m + 10} 0 Z" fill="${INK}"/><line x1="${m + 10}" y1="-12" x2="${m + 10}" y2="12"/>` + ln(m + 10, w) + (kind === 'zener' ? `<path d="M${m + 10} -12 l-5 -4 M${m + 10} 12 l5 4" fill="none"/>` : '') + (kind === 'led' ? `<path d="M${m} -14 l8 -10 M${m + 8} -14 l8 -10" fill="none"/>` : '');
      break;
    case 'vdc':
      s = ln(0, m - 6) + `<line x1="${m - 6}" y1="-20" x2="${m - 6}" y2="20" stroke-width="3"/><line x1="${m + 6}" y1="-10" x2="${m + 6}" y2="10" stroke-width="5"/>` + ln(m + 6, w) + `<text x="${m - 20}" y="-22" font-size="14">+</text>`;
      break;
    case 'vac': case 'gen':
      s = ln(0, m - 20) + `<circle cx="${m}" cy="0" r="20" fill="#fff"/><path d="M${m - 11} 0 q5.5 -11 11 0 q5.5 11 11 0" fill="none"/>` + ln(m + 20, w);
      break;
    case 'pv': s = ln(0, m - 24) + `<rect x="${m - 24}" y="-18" width="48" height="36" fill="#fff"/><path d="M${m - 24} 18 L${m + 24} -18"/><path d="M${m - 6} -30 l8 8 M${m + 8} -32 l8 8" fill="none"/>` + ln(m + 24, w) + `<text x="${m - 36}" y="-8" font-size="13">+</text>`; break;
    case 'sw': s = ln(0, m - 18) + `<circle cx="${m - 18}" cy="0" r="3" fill="${INK}"/><line x1="${m - 18}" y1="0" x2="${m + 16}" y2="-14"/><circle cx="${m + 18}" cy="0" r="3" fill="${INK}"/>` + ln(m + 18, w); break;
    case 'no': s = ln(0, m - 7) + `<line x1="${m - 7}" y1="-14" x2="${m - 7}" y2="14"/><line x1="${m + 7}" y1="-14" x2="${m + 7}" y2="14"/>` + ln(m + 7, w); break;
    case 'nc': s = sym('no', w) + `<line x1="${m - 14}" y1="14" x2="${m + 14}" y2="-14"/>`; break;
    case 'coil': s = ln(0, m - 22) + `<rect x="${m - 22}" y="-14" width="44" height="28" fill="#fff"/>` + ln(m + 22, w); break;
    case 'lamp': s = ln(0, m - 16) + `<circle cx="${m}" cy="0" r="16" fill="#fff"/><path d="M${m - 11} -11 L${m + 11} 11 M${m - 11} 11 L${m + 11} -11"/>` + ln(m + 16, w); break;
    case 'fuse': s = ln(0, m - 22) + `<rect x="${m - 22}" y="-8" width="44" height="16" fill="#fff"/><line x1="${m - 22}" y1="0" x2="${m + 22}" y2="0"/>` + ln(m + 22, w); break;
    case 'V': case 'A': case 'O': case 'W': case 'M': case 'Hz': {
      const t = {V: 'V', A: 'A', O: 'Ω', W: 'W', M: 'M', Hz: 'f'}[kind];
      s = ln(0, m - 20) + `<circle cx="${m}" cy="0" r="20" fill="#fff"/><text x="${m}" y="7" font-size="20" font-weight="700" text-anchor="middle" stroke="none" fill="${INK}">${t}</text>` + ln(m + 20, w);
      if (kind !== 'M' && kind !== 'Hz') s += `<text x="${m - 30}" y="-8" font-size="13" stroke="none" fill="${INK}">+</text>`;
      break; }
    default: s = ln(0, m - 30) + `<rect x="${m - 30}" y="-16" width="60" height="32" fill="#fff"/>` + ln(m + 30, w);
  }
  return rev ? `<g transform="translate(${w} 0) scale(-1 1)">${s.replace(/<text([^>]*)>([^<]*)<\/text>/g, (q, at, tt) => `<text${at} transform="scale(-1 1)" style="transform-box:fill-box;transform-origin:center">${tt}</text>`)}</g>` : s;
}
/* ---------- series–parallel reduction ---------- */
function flip(t) { if (t.leaf) return Object.assign({}, t, {rev: !t.rev}); if (t.s === 'S') return {s: 'S', c: t.c.slice().reverse().map(flip)}; return {s: 'P', c: t.c.map(flip)}; }
function reduce(edges, p, q) {
  let E = edges.map(e => ({a: e.a, b: e.b, t: {leaf: 1, el: e, rev: false}}));
  for (let guard = 0; guard < 500; guard++) {
    E = E.filter(e => e.a !== e.b);
    const deg = {}; E.forEach(e => { deg[e.a] = (deg[e.a] || 0) + 1; deg[e.b] = (deg[e.b] || 0) + 1; });
    const dang = E.findIndex(e => (deg[e.a] === 1 && e.a !== p && e.a !== q) || (deg[e.b] === 1 && e.b !== p && e.b !== q));
    if (dang >= 0) { E.splice(dang, 1); continue; }
    let done = false;
    for (let i = 0; i < E.length && !done; i++) for (let j = i + 1; j < E.length; j++) {
      const x = E[i], y = E[j];
      if ((x.a === y.a && x.b === y.b) || (x.a === y.b && x.b === y.a)) { const ty = x.a === y.a ? y.t : flip(y.t); const kids = (x.t.s === 'P' ? x.t.c : [x.t]).concat(ty.s === 'P' ? ty.c : [ty]); E[i] = {a: x.a, b: x.b, t: {s: 'P', c: kids}}; E.splice(j, 1); done = true; break; }
    }
    if (done) continue;
    const w = Object.keys(deg).find(n => deg[n] === 2 && n !== p && n !== q);
    if (w !== undefined) {
      const i1 = E.findIndex(e => e.a === w || e.b === w), e1 = E[i1], i2 = E.findIndex((e, k) => k !== i1 && (e.a === w || e.b === w)), e2 = E[i2];
      const A = e1.b === w ? e1 : {a: e1.b, b: e1.a, t: flip(e1.t)}, B = e2.a === w ? e2 : {a: e2.b, b: e2.a, t: flip(e2.t)};
      const kids = (A.t.s === 'S' ? A.t.c : [A.t]).concat(B.t.s === 'S' ? B.t.c : [B.t]);
      E = E.filter((e, k) => k !== i1 && k !== i2); E.push({a: A.a, b: B.b, t: {s: 'S', c: kids}}); continue;
    }
    break;
  }
  if (E.length === 1 && ((E[0].a === p && E[0].b === q) || (E[0].a === q && E[0].b === p))) return E[0].a === p ? E[0].t : flip(E[0].t);
  if (!E.length) return null;
  return false;
}
/* ---------- layout ---------- */
function size(t) {
  if (t.leaf) return Object.assign(t, {w: LW, h: LH, up: UP});
  t.c.forEach(size);
  if (t.s === 'S') { t.w = t.c.reduce((a, c) => a + c.w, 0); t.up = Math.max(...t.c.map(c => c.up)); t.h = t.up + Math.max(...t.c.map(c => c.h - c.up)); }
  else { t.w = Math.max(...t.c.map(c => c.w)) + 60; t.h = t.c.reduce((a, c) => a + c.h, 0) + 14 * (t.c.length - 1); t.up = t.c[0].up; }
  return t;
}
function render(t, x, yc, W, out) {
  if (t.leaf) {
    const e = t.el, x0 = x + (W - LW) / 2;
    out.push(`<line x1="${x}" y1="${yc}" x2="${x0}" y2="${yc}"/><line x1="${x0 + LW}" y1="${yc}" x2="${x + W}" y2="${yc}"/><g transform="translate(${x0} ${yc})">${sym(e.kind, LW, t.rev)}</g>`);
    out.push(`<text x="${x0 + LW / 2}" y="${yc - 30}" font-size="15" text-anchor="middle" stroke="none" fill="${INK}" font-weight="700">${esc(e.label || e.id)}</text>`);
    if (e.sub) out.push(`<text x="${x0 + LW / 2}" y="${yc + 38}" font-size="13" text-anchor="middle" stroke="none" fill="#555">${esc(e.sub)}</text>`);
    return;
  }
  if (t.s === 'S') { let xx = x; const extra = (W - t.w) / t.c.length; t.c.forEach(c => { render(c, xx, yc, c.w + extra, out); xx += c.w + extra; }); return; }
  const xl = x + 14, xr = x + W - 14; let y = yc - t.up, last = yc;
  t.c.forEach((c, i) => { const cy = y + c.up; render(c, xl + 16, cy, xr - xl - 32, out); out.push(`<line x1="${xl}" y1="${cy}" x2="${xl + 16}" y2="${cy}"/><line x1="${xr - 16}" y1="${cy}" x2="${xr}" y2="${cy}"/>`); last = cy; y += c.h + 14; });
  out.push(`<line x1="${xl}" y1="${yc}" x2="${xl}" y2="${last}"/><line x1="${xr}" y1="${yc}" x2="${xr}" y2="${last}"/><line x1="${x}" y1="${yc}" x2="${xl}" y2="${yc}"/><line x1="${xr}" y1="${yc}" x2="${x + W}" y2="${yc}"/>`);
  out.push(`<circle cx="${xl}" cy="${yc}" r="4.5" fill="${INK}"/><circle cx="${xr}" cy="${yc}" r="4.5" fill="${INK}"/>`);
}
const PRI = {vdc: 9, vac: 9, gen: 8, pv: 8, wind: 6, O: 5, box: 1, V: 3, A: 2};
function part(els, ox, oy, out) {
  const root = els.slice().sort((a, b) => (PRI[b.kind] || 0) - (PRI[a.kind] || 0))[0];
  const rest = els.filter(e => e !== root);
  const t = rest.length ? reduce(rest, root.a, root.b) : null;
  if (t === false) return graph(els, ox, oy, out);
  const x0 = ox + 260, yc = oy + 70;
  let W = 260, bottom = yc + 160;
  if (t) { size(t); W = Math.max(W, t.w); bottom = yc + (t.h - t.up) + 50; render(t, x0, yc, W, out); }
  const xs = ox + 160, ym = (yc + bottom) / 2;
  out.push(`<line x1="${xs}" y1="${yc}" x2="${x0}" y2="${yc}"/><line x1="${x0 + W}" y1="${yc}" x2="${x0 + W}" y2="${bottom}"/><line x1="${x0 + W}" y1="${bottom}" x2="${xs}" y2="${bottom}"/>`);
  out.push(`<line x1="${xs}" y1="${yc}" x2="${xs}" y2="${ym - LW / 2}"/><line x1="${xs}" y1="${ym + LW / 2}" x2="${xs}" y2="${bottom}"/>`);
  if (/^(V|A|O|W|M|Hz)$/.test(root.kind)) out.push(`<line x1="${xs}" y1="${ym - LW / 2}" x2="${xs}" y2="${ym + LW / 2}"/><circle cx="${xs}" cy="${ym}" r="20" fill="#fff"/><text x="${xs}" y="${ym + 7}" font-size="20" font-weight="700" text-anchor="middle">${{V: 'V', A: 'A', O: 'Ω', W: 'W', M: 'M', Hz: 'f'}[root.kind]}</text>${root.kind !== 'M' && root.kind !== 'Hz' ? `<text x="${xs + 10}" y="${ym - 26}" font-size="13">+</text>` : ''}`);
  else out.push(`<g transform="translate(${xs} ${ym - LW / 2}) rotate(90)">${sym(root.kind, LW, false)}</g>`);
  out.push(`<text x="${xs - 30}" y="${ym - 4}" font-size="15" text-anchor="end" stroke="none" fill="${INK}" font-weight="700">${esc(root.label || root.id)}</text>`);
  if (root.sub) out.push(`<text x="${xs - 30}" y="${ym + 16}" font-size="13" text-anchor="end" stroke="none" fill="#555">${esc(root.sub)}</text>`);
  if (!t) out.push(`<line x1="${x0}" y1="${yc}" x2="${x0 + W}" y2="${yc}"/>`);
  return {w: x0 + W - ox + 40, h: bottom - oy + 30};
}
function graph(els, ox, oy, out) {
  const nets = [...new Set(els.flatMap(e => [e.a, e.b]))], n = nets.length, R = Math.max(130, 50 * n), cx = ox + R + 90, cy = oy + R + 60, P = {};
  nets.forEach((k, i) => { const a = -Math.PI / 2 + 2 * Math.PI * i / n; P[k] = [cx + R * Math.cos(a), cy + R * Math.sin(a)]; });
  const seen = {};
  els.forEach(e => {
    const [x1, y1] = P[e.a], [x2, y2] = P[e.b], key = [e.a, e.b].sort().join('|'), k = seen[key] = (seen[key] || 0) + 1, off = (k - 1) * 46;
    const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1, nx = -dy / L * off, ny = dx / L * off, ang = Math.atan2(dy, dx) * 180 / Math.PI;
    const ax = x1 + nx, ay = y1 + ny, sl = Math.min(LW, L - 20), mx = (x1 + x2) / 2 + nx, my = (y1 + y2) / 2 + ny;
    if (off) out.push(`<line x1="${x1}" y1="${y1}" x2="${ax}" y2="${ay}"/><line x1="${x2}" y1="${y2}" x2="${x2 + nx}" y2="${y2 + ny}"/>`);
    out.push(`<line x1="${ax}" y1="${ay}" x2="${mx - dx / L * sl / 2}" y2="${my - dy / L * sl / 2}"/><line x1="${mx + dx / L * sl / 2}" y1="${my + dy / L * sl / 2}" x2="${x2 + nx}" y2="${y2 + ny}"/>`);
    out.push(`<g transform="translate(${mx - dx / L * sl / 2} ${my - dy / L * sl / 2}) rotate(${ang})">${sym(e.kind, sl, false)}</g>`);
    out.push(`<text x="${mx - ny / (off || 1) * 0 - dy / L * 34}" y="${my + dx / L * 34 * -1 + 5}" font-size="14" text-anchor="middle" stroke="none" fill="${INK}" font-weight="700">${esc(e.label || e.id)}</text>`);
  });
  nets.forEach(k => out.push(`<circle cx="${P[k][0]}" cy="${P[k][1]}" r="5" fill="${INK}"/>`));
  return {w: 2 * R + 180, h: 2 * R + 120};
}
function draw(net) {
  if (net && net.logic) return logic(net.logic);
  if (net && net.raw) return {svg: net.raw, w: net.w, h: net.h};
  const els = (net.els || []).filter(e => e.a != null && e.b != null);
  if (!els.length) return null;
  // split into connected parts
  const par = {}, f = x => (par[x] === undefined || par[x] === x ? (par[x] = x) : (par[x] = f(par[x])));
  els.forEach(e => { par[f(e.a)] = f(e.b); });
  const groups = {}; els.forEach(e => { const g = f(e.a); (groups[g] = groups[g] || []).push(e); });
  const out = []; let x = 10, H = 0;
  Object.values(groups).forEach(g => { const r = part(g, x, 10, out); x += r.w + 30; H = Math.max(H, r.h); });
  const W = x, Hh = H + 30;
  const notes = (net.notes || []).map((t, i) => `<text x="${W / 2}" y="${Hh + 22 + i * 22}" font-size="15" text-anchor="middle" stroke="none" fill="#444">${esc(t)}</text>`).join('');
  const tot = Hh + (net.notes ? net.notes.length * 22 + 14 : 0);
  return {svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${tot}" viewBox="0 0 ${W} ${tot}"><style>text{font-family:Tahoma,Arial,sans-serif;stroke:none;fill:#1b2a33}</style><rect width="${W}" height="${tot}" fill="#fff"/><g stroke="${INK}" stroke-width="2.4" fill="none" stroke-linecap="round">${out.join('')}</g>${notes}</svg>`, w: W, h: tot};
}

/* ---------- logic diagrams: {inputs:[{net,label}], outputs:[{net,label}], nodes:[{id,type,ins:[net],outs:[net],label,pins}]} ---------- */
function gateShape(t) {
  const b = (x) => `<circle cx="${x + 5}" cy="0" r="5" fill="#fff"/>`, base = t.replace(/^n(and|or)$/, '$1').replace('xnor', 'xor');
  let s = '';
  if (t === 'not' || t === 'buf') s = `<path d="M0 -20 L36 0 L0 20 Z" fill="#fff"/>` + (t === 'not' ? b(36) : '');
  else if (base === 'and') s = `<path d="M0 -24 H32 A24 24 0 0 1 32 24 H0 Z" fill="#fff"/>` + (t === 'nand' ? b(56) : '');
  else s = (base === 'xor' ? `<path d="M-8 -24 Q8 0 -8 24" fill="none"/>` : '') + `<path d="M0 -24 Q34 -24 56 0 Q34 24 0 24 Q16 0 0 -24 Z" fill="#fff"/>` + (/^(nor|xnor)$/.test(t) ? b(56) : '');
  return s;
}
function logic(L) {
  const nodes = L.nodes || [], drv = {}, lvl = {}, inN = new Set((L.inputs || []).map(i => i.net));
  (L.inputs || []).forEach(i => { drv[i.net] = {kind: 'in', i}; });
  nodes.forEach(n => n.outs.forEach((o, k) => { if (o != null && !drv[o]) drv[o] = {kind: 'node', n, k}; }));
  const level = (n, seen) => { if (lvl[n.id] != null) return lvl[n.id]; if (seen.has(n.id)) return 1; seen.add(n.id); let m = 0; n.ins.forEach(x => { const d = drv[x]; if (d && d.kind === 'node') m = Math.max(m, level(d.n, seen)); }); return (lvl[n.id] = m + 1); };
  nodes.forEach(n => level(n, new Set()));
  const maxL = Math.max(0, ...nodes.map(n => lvl[n.id])), col = {}, CW = 230, X0 = 170;
  nodes.forEach(n => (col[lvl[n.id]] = col[lvl[n.id]] || []).push(n));
  const pos = {}, H = n => Math.max(70, 34 * Math.max(n.ins.length, n.outs.length) + 20);
  const ins = L.inputs || [], outs = L.outputs || [];
  ins.forEach((i, k) => { pos['in' + k] = {x: 60, y: 70 + k * 80}; i._p = {x: 120, y: 70 + k * 80}; });
  const yOf = net => { const d = drv[net]; if (!d) return 0; if (d.kind === 'in') return d.i._p.y; const p = pos[d.n.id]; return p ? p.y : 0; };
  for (let c = 1; c <= maxL; c++) {
    const list = (col[c] || []).map(n => ({n, w: n.ins.length ? n.ins.reduce((a, x) => a + yOf(x), 0) / n.ins.length : 0})).sort((a, b) => a.w - b.w);
    let y = 50; list.forEach(({n, w}) => { const h = H(n); y = Math.max(y, w - h / 2 + 10); pos[n.id] = {x: X0 + (c - 1) * CW, y: y + h / 2, h}; y += h + 26; });
  }
  const xo = X0 + maxL * CW + 40;
  outs.forEach((o, k) => { o._y = yOf(o.net) || 70 + k * 80; });
  outs.sort((a, b) => a._y - b._y).forEach((o, k, arr) => { if (k && o._y < arr[k - 1]._y + 60) o._y = arr[k - 1]._y + 60; });
  const out = [], dots = [], netX = {}; let tracks = 0;
  const pinIn = (n, k) => { const p = pos[n.id], gate = !n.box, m = n.ins.length; return {x: p.x - (gate && /or/.test(n.type) && !/^n?and/.test(n.type) ? 2 : 0), y: gate ? p.y + (m === 1 ? 0 : -18 + 36 * k / (m - 1)) * (m > 2 ? 1 : 1) : p.y - p.h / 2 + 30 + k * 34}; };
  const pinOut = (n, k) => { const p = pos[n.id]; if (!n.box) return {x: p.x + (n.type === 'not' ? 46 : /^(nand|nor|xnor)$/.test(n.type) ? 66 : 56), y: p.y}; return {x: p.x + 110, y: p.y - p.h / 2 + 30 + k * 34}; };
  const src = net => { const d = drv[net]; if (!d) return null; return d.kind === 'in' ? d.i._p : pinOut(d.n, d.k); };
  const route = (net, to) => {
    const a = src(net); if (!a) { out.push(`<line x1="${to.x - 30}" y1="${to.y}" x2="${to.x}" y2="${to.y}"/><text x="${to.x - 34}" y="${to.y + 5}" font-size="13" text-anchor="end">1</text>`); return; }
    if (netX[net] == null) netX[net] = a.x + 18 + 9 * (tracks++ % 6);
    const xm = Math.min(netX[net], to.x - 12);
    out.push(`<polyline points="${a.x},${a.y} ${xm},${a.y} ${xm},${to.y} ${to.x},${to.y}" fill="none"/>`);
    dots.push(`<circle cx="${xm}" cy="${a.y}" r="3.5" fill="#1b2a33"/>`);
  };
  nodes.forEach(n => {
    const p = pos[n.id];
    if (n.box) { out.push(`<rect x="${p.x}" y="${p.y - p.h / 2}" width="110" height="${p.h}" fill="#fff"/><text x="${p.x + 55}" y="${p.y - p.h / 2 - 8}" font-size="14" font-weight="700" text-anchor="middle">${esc(n.label)}</text>`);
      n.ins.forEach((x, k) => out.push(`<text x="${p.x + 6}" y="${p.y - p.h / 2 + 34 + k * 34}" font-size="12">${esc(n.pins.i[k])}</text>`)); n.outs.forEach((x, k) => out.push(`<text x="${p.x + 104}" y="${p.y - p.h / 2 + 34 + k * 34}" font-size="12" text-anchor="end">${esc(n.pins.o[k])}</text>`)); }
    else out.push(`<g transform="translate(${p.x} ${p.y})">${gateShape(n.type)}</g><text x="${p.x + 24}" y="${p.y + 42}" font-size="12" text-anchor="middle" fill="#555">${esc(n.label)}</text>`);
    n.ins.forEach((x, k) => route(x, pinIn(n, k)));
  });
  ins.forEach((i, k) => { const q = i._p; out.push(`<circle cx="${q.x - 50}" cy="${q.y}" r="5" fill="#fff"/><line x1="${q.x - 45}" y1="${q.y}" x2="${q.x}" y2="${q.y}"/><text x="${q.x - 60}" y="${q.y + 5}" font-size="16" font-weight="700" text-anchor="end">${esc(i.label)}</text>`); });
  outs.forEach(o => { const y = o._y; route(o.net, {x: xo, y}); out.push(`<line x1="${xo}" y1="${y}" x2="${xo + 20}" y2="${y}"/><circle cx="${xo + 34}" cy="${y}" r="14" fill="#ffd21f"/><text x="${xo + 56}" y="${y + 5}" font-size="16" font-weight="700">${esc(o.label)}</text>`); });
  const W = xo + 140, Hh = Math.max(...Object.values(pos).map(p => p.y + (p.h || 40) / 2), ...outs.map(o => o._y), ...ins.map(i => i._p.y)) + 60;
  return {svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${Hh}" viewBox="0 0 ${W} ${Hh}"><style>text{font-family:Tahoma,Arial,sans-serif;stroke:none;fill:#1b2a33}</style><rect width="${W}" height="${Hh}" fill="#fff"/><g stroke="#1b2a33" stroke-width="2.2" fill="none">${out.join('')}${dots.join('')}</g></svg>`, w: W, h: Hh};
}
/* netlist from patch cords: elems [{id, kind, a, b, label, sub}] use jack ids; jacks starting with "_" are internal
   (always present); same = groups of jacks that are one node inside the equipment. An element is kept when its outside
   jacks are all wired. */
function fromWires(wires, elems, same, extra) {
  const par = {}, f = x => (par[x] === undefined || par[x] === x ? (par[x] = x) : (par[x] = f(par[x]))), j = (a, b) => { par[f(a)] = f(b); };
  (same || []).forEach(g => g.forEach(x => j(x, g[0])));
  const used = new Set(); (wires || []).forEach(([a, b]) => { used.add(a); used.add(b); j(a, b); });
  const ok = id => id[0] === '_' || used.has(id) || (same || []).some(g => g.includes(id) && g.some(x => used.has(x)));
  const els = elems.filter(e => (e.need ? e.need.some(x => used.has(x)) : ok(e.a) && ok(e.b) && (used.has(e.a) || used.has(e.b) || e.keep))).map(e => Object.assign({}, e, {a: f(e.a), b: f(e.b)}));
  return Object.assign({els}, extra || {});
}
window.SCHEM = {draw, reduce, fromWires, logic};
})();

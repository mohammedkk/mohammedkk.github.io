(()=>{
/* ---------- IPv4 / IPv6 / MAC helpers ---------- */
const ip2n = s => { if (typeof s !== 'string') return null; const p = s.trim().split('.'); if (p.length !== 4) return null; let n = 0; for (const x of p) { if (!/^\d{1,3}$/.test(x) || +x > 255) return null; n = n * 256 + +x; } return n >>> 0; };
const n2ip = n => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');
const isIp = s => ip2n(s) !== null;
const pfx2mask = p => p === 0 ? 0 : (0xffffffff << (32 - p)) >>> 0;
const mask2pfx = m => { const n = typeof m === 'string' ? ip2n(m) : m; if (n === null) return -1; let p = 0; while (p < 32 && (n & (0x80000000 >>> p))) p++; return pfx2mask(p) === n ? p : -1; };
const netOf = (ip, m) => (ip2n(ip) & ip2n(m)) >>> 0;
const sameNet = (a, b, m) => netOf(a, m) === netOf(b, m);
const bcastOf = (ip, m) => (netOf(ip, m) | (~ip2n(m) >>> 0)) >>> 0;
const wildMatch = (ip, base, wild) => (((ip2n(ip) ^ ip2n(base)) & ~ip2n(wild)) >>> 0) === 0;
const classfulMask = ip => { const a = ip2n(ip) >>> 24; return a < 128 ? '255.0.0.0' : a < 192 ? '255.255.0.0' : '255.255.255.0'; };
const classfulNet = ip => n2ip(netOf(ip, classfulMask(ip)));
const validHost = (ip, m) => { const p = mask2pfx(m); if (p < 0) return false; if (p >= 31) return true; const n = ip2n(ip); return n !== netOf(ip, m) && n !== bcastOf(ip, m); };

/* IPv6: kept as 8 x 16-bit numbers */
function v6parse(s) {
  if (typeof s !== 'string') return null; s = s.trim().toLowerCase(); let pl = null;
  const sl = s.indexOf('/'); if (sl >= 0) { pl = +s.slice(sl + 1); s = s.slice(0, sl); if (!(pl >= 0 && pl <= 128)) return null; }
  if (!/^[0-9a-f:]+$/.test(s) || (s.match(/::/g) || []).length > 1) return null;
  let parts;
  if (s.includes('::')) { const [a, b] = s.split('::'); const A = a ? a.split(':') : [], B = b ? b.split(':') : []; if (A.length + B.length > 7) return null; parts = [...A, ...Array(8 - A.length - B.length).fill('0'), ...B]; }
  else { parts = s.split(':'); if (parts.length !== 8) return null; }
  if (parts.some(p => !/^[0-9a-f]{1,4}$/.test(p))) return null;
  return { w: parts.map(p => parseInt(p, 16)), pl };
}
function v6str(w) {
  let best = -1, bl = 0;
  for (let i = 0; i < 8;) { if (w[i] === 0) { let j = i; while (j < 8 && w[j] === 0) j++; if (j - i > bl && j - i > 1) { best = i; bl = j - i; } i = j; } else i++; }
  const h = w.map(x => x.toString(16).toUpperCase());
  if (best < 0) return h.join(':');
  return (h.slice(0, best).join(':') + '::' + h.slice(best + bl).join(':'));
}
const v6eq = (a, b) => a && b && a.every((x, i) => x === b[i]);
const v6inNet = (a, net, pl) => { for (let i = 0; i < 8; i++) { const bits = Math.max(0, Math.min(16, pl - i * 16)); if (!bits) break; const m = (0xffff << (16 - bits)) & 0xffff; if ((a[i] & m) !== (net[i] & m)) return false; } return true; };
const v6net = (a, pl) => a.map((x, i) => { const bits = Math.max(0, Math.min(16, pl - i * 16)); return x & ((0xffff << (16 - bits)) & 0xffff); });
const isLinkLocal = w => (w[0] & 0xffc0) === 0xfe80;

let MACSEQ = 0x1000;
const newMac = (oui) => { MACSEQ += 0x11; const n = MACSEQ; const o = oui || '0001.6400'; return o + '.' + (n & 0xffff).toString(16).padStart(4, '0'); };
const eui64 = mac => { const h = mac.replace(/\./g, ''); const b = [0, 2, 4, 6, 8, 10].map(i => parseInt(h.slice(i, i + 2), 16)); b[0] ^= 2; return [0xfe80, 0, 0, 0, (b[0] << 8) | b[1], (b[2] << 8) | 0xff, (0xfe << 8) | b[3], (b[4] << 8) | b[5]]; };

const pad = (s, n) => { s = String(s); return s.length >= n ? s + ' ' : s + ' '.repeat(n - s.length); };
const pd = (s, n) => String(s).padEnd(n);
const padL = (s, n) => { s = String(s); return s.length >= n ? s : ' '.repeat(n - s.length) + s; };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const clone = o => JSON.parse(JSON.stringify(o));
const L = (ar, en) => (document.documentElement.lang || 'ar').startsWith('en') ? en : ar;
/* ---------- devices, interfaces, links ---------- */
const NET = { devs: {}, links: [], seq: 1, ver: 0 };

const IFL = { Fa: 'FastEthernet', Gi: 'GigabitEthernet', Po: 'Port-channel', Vlan: 'Vlan', Lo: 'Loopback' };
const longIf = n => { const m = /^(Fa|Gi|Po|Vlan|Lo)(.*)$/.exec(n); return m ? IFL[m[1]] + m[2] : n; };

/* parse what the user typed ("g0/0.10", "fastEthernet 0/1", "po 1", "vlan 10") → canonical name */
function ifParse(s) {
  if (!s) return null; s = s.replace(/\s+/g, '').toLowerCase();
  const m = /^([a-z-]+)([\d/.]+)$/.exec(s); if (!m) return null;
  const k = m[1], num = m[2];
  const pick = (full, ab) => full.startsWith(k) && k.length >= 1 ? ab : null;
  let ab = null;
  if ('fastethernet'.startsWith(k) && k.length >= 1) ab = 'Fa';
  else if ('gigabitethernet'.startsWith(k) && k.length >= 1) ab = 'Gi';
  else if ('port-channel'.startsWith(k) && k.length >= 2) ab = 'Po';
  else if ('vlan'.startsWith(k) && k.length >= 1) ab = 'Vlan';
  else if ('loopback'.startsWith(k) && k.length >= 1) ab = 'Lo';
  else if (k === 'f' || k === 'fa') ab = 'Fa';
  void pick;
  if (!ab) return null;
  if ((ab === 'Fa' || ab === 'Gi') && !/^\d+\/\d+(\.\d+)?$/.test(num)) return null;
  if ((ab === 'Po' || ab === 'Vlan' || ab === 'Lo') && !/^\d+$/.test(num)) return null;
  return ab + num;
}
/* expand "fa0/1 - 3, fa0/5" into names */
function ifRange(s) {
  const out = [];
  for (const part of s.split(',')) {
    const t = part.trim(); if (!t) continue;
    const m = /^(.*?)(\d+)\s*\/\s*(\d+)\s*-\s*(\d+)$/.exec(t);
    if (m) { const base = ifParse(m[1] + m[2] + '/' + m[3]); if (!base) return null; const pre = base.replace(/\d+$/, ''); for (let i = +m[3]; i <= +m[4]; i++) out.push(pre + i); }
    else { const n = ifParse(t); if (!n) return null; out.push(n); }
  }
  return out;
}

const DEFVTY = () => ({ password: null, login: null, transport: 'all', accessClass: null, execTimeout: [10, 0] });
function baseCfg(hn) {
  return { hostname: hn, enableSecret: null, enablePassword: null, con: { password: null, login: false, logSync: false, execTimeout: [10, 0] }, vty: DEFVTY(), users: {}, domain: null, noLookup: false, rsa: 0, sshVer: 0, banner: null, servicePE: false };
}
function mkSwPort(n) { return { shutdown: false, mode: 'dyn-auto', access: 1, native: 1, allowed: null, portfast: false, desc: '', ps: null, cg: null, errdis: false, speed: n.startsWith('Gi') ? 1000 : 100 }; }
function mkRtIf(n) { return { shutdown: true, ip: null, mask: null, v6: [], ll: null, desc: '', natIn: false, natOut: false, aclIn: null, aclOut: null, helper: null, dot1q: null, parent: n.includes('.') ? n.split('.')[0] : null, speed: 1000 }; }

function mkDevice(type, name, x, y) {
  const id = 'd' + (NET.seq++);
  const d = { id, type, name, x, y, ports: [], mac: newMac(type === 'sw' ? '0060.5C' + ((NET.seq * 7) % 99 + 10) : type === 'rt' ? '0090.2B' + ((NET.seq * 3) % 89 + 10) : '00E0.F7' + ((NET.seq * 5) % 89 + 10)) };
  if (type === 'sw') {
    d.model = '2960-24TT';
    for (let i = 1; i <= 24; i++) d.ports.push('Fa0/' + i); d.ports.push('Gi0/1', 'Gi0/2');
    d.cfg = Object.assign(baseCfg(name), { vlans: { 1: { name: 'default' } }, ifs: {}, svis: { Vlan1: { ip: null, mask: null, shutdown: true } }, defGw: null, stp: { mode: 'pvst', prio: {} }, pcs: {}, acls: {} });
    for (const p of d.ports) d.cfg.ifs[p] = mkSwPort(p);
    d.pmac = {}; d.ports.forEach((p, i) => d.pmac[p] = d.mac.slice(0, 10) + ((parseInt(d.mac.slice(10), 16) + i + 1) & 0xffff).toString(16).padStart(4, '0'));
  } else if (type === 'rt') {
    d.model = '2911';
    d.ports.push('Gi0/0', 'Gi0/1', 'Gi0/2');
    d.cfg = Object.assign(baseCfg(name), { ifs: {}, routes: [], v6routes: [], v6routing: false, rip: null, ospf: null, dhcp: { excl: [], pools: {} }, nat: { static: [], dyn: [] }, acls: {}, ipRouting: true });
    for (const p of d.ports) d.cfg.ifs[p] = mkRtIf(p);
    d.pmac = {}; d.ports.forEach((p, i) => d.pmac[p] = d.mac.slice(0, 10) + ((parseInt(d.mac.slice(10), 16) + i + 1) & 0xffff).toString(16).padStart(4, '0'));
  } else {
    d.model = type === 'server' ? 'Server-PT' : 'PC-PT';
    d.ports.push('Fa0');
    d.nic = { ip: null, mask: null, gw: null, dns: null, dhcp: false, v6: null, v6pl: 64, gw6: null, v6auto: false };
    d.pmac = { Fa0: d.mac };
    if (type === 'server') d.svc = { dns: { on: false, recs: [] }, http: { on: true, page: null } };
  }
  d.rt = { arp: {}, mac: {}, nat: [], nd: {}, leases: {}, history: [], cnt: {} };
  d.saved = null;               // startup-config snapshot
  NET.devs[id] = d; NET.ver++;
  return d;
}
const devByName = n => Object.values(NET.devs).find(d => d.name.toLowerCase() === String(n).toLowerCase());
const linkAt = (dev, port) => NET.links.find(l => (l.a.d === dev.id && l.a.p === port) || (l.b.d === dev.id && l.b.p === port));
const peerOf = (dev, port) => { const l = linkAt(dev, port); if (!l) return null; const o = l.a.d === dev.id && l.a.p === port ? l.b : l.a; return { dev: NET.devs[o.d], port: o.p, link: l }; };
function addLink(a, ap, b, bp) {
  if (linkAt(a, ap) || linkAt(b, bp) || a === b) return null;
  const l = { id: 'l' + (NET.seq++), a: { d: a.id, p: ap }, b: { d: b.id, p: bp } };
  NET.links.push(l); NET.ver++; return l;
}
function delLink(l) { NET.links = NET.links.filter(x => x !== l); NET.ver++; }
function delDevice(d) { NET.links = NET.links.filter(l => l.a.d !== d.id && l.b.d !== d.id); delete NET.devs[d.id]; NET.ver++; }
const freePorts = d => d.ports.filter(p => !linkAt(d, p));
/* ---------- network engine: L1/L2 state, STP, EtherChannel, routing ---------- */
let S = null, SVER = -1;   // computed state, rebuilt whenever NET.ver changes

const isSw = d => d && d.type === 'sw', isRt = d => d && d.type === 'rt', isHost = d => d && (d.type === 'pc' || d.type === 'server');
function adminUp(d, p) {
  if (!d || d.off) return false;
  if (isSw(d)) { const c = d.cfg.ifs[p]; return c && !c.shutdown && !c.errdis; }
  if (isRt(d)) { const c = d.cfg.ifs[p]; return c && !c.shutdown; }
  return true;
}
function linkUp(l) { const a = NET.devs[l.a.d], b = NET.devs[l.b.d]; return adminUp(a, l.a.p) && adminUp(b, l.b.p); }

/* effective switchport mode, with DTP between two Catalyst switches */
function swMode(d, p) {
  const c = d.cfg.ifs[p]; if (c.mode === 'access') return 'access'; if (c.mode === 'trunk') return 'trunk';
  const pr = peerOf(d, p); if (!pr || !isSw(pr.dev)) return 'access';
  const pm = pr.dev.cfg.ifs[pr.port].mode;
  if (pm === 'trunk' || pm === 'dyn-desirable' || (c.mode === 'dyn-desirable' && pm === 'dyn-auto')) return 'trunk';
  return 'access';
}
const vlanExists = (d, v) => !!d.cfg.vlans[v];
function allowedHas(c, v) { return !c.allowed || c.allowed.includes(v); }
const pcCost = p => p.startsWith('Po') ? 3 : p.startsWith('Gi') ? 4 : 19;

function compute() {
  if (SVER === NET.ver && S) return S;
  const st = { up: {}, ec: {}, logical: [], stp: {}, dom: {}, svi: {}, eps: [], rtab: {}, rtab6: {}, ospf: {}, rip: {}, portStatus: {}, mode: {} };
  const devs = Object.values(NET.devs);
  for (const l of NET.links) st.up[l.id] = linkUp(l);

  /* ---- EtherChannel ---- */
  for (const d of devs.filter(isSw)) {
    const groups = {};
    for (const p of d.ports) { const cg = d.cfg.ifs[p].cg; if (cg) (groups[cg.id] = groups[cg.id] || []).push(p); }
    st.ec[d.id] = {};
    for (const [gid, mem] of Object.entries(groups)) {
      const info = { id: +gid, members: {}, proto: mem.some(p => d.cfg.ifs[p].cg.mode !== 'on') ? 'LACP' : '-', up: false, peer: null };
      const ref = d.cfg.ifs[mem[0]];
      for (const p of mem) {
        const c = d.cfg.ifs[p], l = linkAt(d, p), pr = peerOf(d, p);
        let flag = 'D';
        if (l && st.up[l.id]) {
          const same = c.mode === ref.mode && c.access === ref.access && c.native === ref.native && JSON.stringify(c.allowed) === JSON.stringify(ref.allowed);
          const pc = pr && isSw(pr.dev) ? pr.dev.cfg.ifs[pr.port].cg : null;
          const m1 = c.cg.mode, m2 = pc && pc.mode;
          const ok = pc && ((m1 === 'on' && m2 === 'on') || (m1 === 'active' && (m2 === 'active' || m2 === 'passive')) || (m1 === 'passive' && m2 === 'active'));
          if (!same) flag = 's'; else if (ok) { flag = 'P'; info.peer = info.peer || { dev: pr.dev.id, gid: pc.id }; } else flag = (m1 === 'on' ? 'D' : 'I');
        }
        info.members[p] = flag;
      }
      info.up = Object.values(info.members).includes('P');
      st.ec[d.id]['Po' + gid] = info;
    }
  }
  const bundledOf = (d, p) => { const cg = isSw(d) && d.cfg.ifs[p] && d.cfg.ifs[p].cg; if (!cg) return null; const e = st.ec[d.id]['Po' + cg.id]; return e && e.members[p] === 'P' ? 'Po' + cg.id : null; };

  /* ---- logical links (a bundle counts as one) ---- */
  const seenPo = new Set();
  for (const l of NET.links) {
    if (!st.up[l.id]) continue;
    const A = NET.devs[l.a.d], B = NET.devs[l.b.d];
    const pa = bundledOf(A, l.a.p), pb = bundledOf(B, l.b.p);
    if (pa && pb) { const k = A.id + pa + '|' + B.id + pb, k2 = B.id + pb + '|' + A.id + pa; if (seenPo.has(k) || seenPo.has(k2)) { st.logical.find(x => x.key === k || x.key === k2).members.push(l); continue; } seenPo.add(k); st.logical.push({ key: k, a: { d: A, p: pa }, b: { d: B, p: pb }, members: [l] }); }
    else st.logical.push({ key: l.id, a: { d: A, p: l.a.p }, b: { d: B, p: l.b.p }, members: [l] });
  }
  const cfgOf = (d, p) => p.startsWith('Po') ? d.cfg.ifs[d.ports.find(x => d.cfg.ifs[x].cg && 'Po' + d.cfg.ifs[x].cg.id === p)] : d.cfg.ifs[p];
  /* side map: tag ('u' or vlan) → L2 node key */
  function side(d, p) {
    const m = {};
    if (isSw(d)) {
      const c = cfgOf(d, p); const mode = p.startsWith('Po') ? (c.mode === 'trunk' ? 'trunk' : 'access') : swMode(d, p); st.mode[d.id + p] = mode;
      if (mode === 'access') { if (vlanExists(d, c.access)) m.u = 'S' + d.id + ':' + c.access; }
      else { if (vlanExists(d, c.native) && allowedHas(c, c.native)) m.u = 'S' + d.id + ':' + c.native; for (const v of Object.keys(d.cfg.vlans).map(Number)) if (v !== c.native && allowedHas(c, v) && v < 1002) m[v] = 'S' + d.id + ':' + v; }
    } else if (isRt(d)) {
      const c = d.cfg.ifs[p];
      if (c && !c.shutdown) { m.u = 'R' + d.id + ':' + p; for (const [n, s] of Object.entries(d.cfg.ifs)) if (s.parent === p && s.dot1q && !s.shutdown) { if (s.dot1qNative) m.u = 'R' + d.id + ':' + n; else m[s.dot1q] = 'R' + d.id + ':' + n; } }
    } else m.u = 'H' + d.id;
    return m;
  }
  for (const L of st.logical) { L.ma = side(L.a.d, L.a.p); L.mb = side(L.b.d, L.b.p); }

  /* ---- spanning tree per VLAN ---- */
  const sws = devs.filter(isSw);
  const vlans = new Set(); sws.forEach(d => Object.keys(d.cfg.vlans).forEach(v => +v < 1002 && vlans.add(+v)));
  const bid = (d, v) => { const pr = d.cfg.stp.prio[v] != null ? d.cfg.stp.prio[v] : 32768; return { prio: pr + v, mac: d.mac }; };
  const bidCmp = (a, b) => a.prio - b.prio || (a.mac < b.mac ? -1 : a.mac > b.mac ? 1 : 0);
  const portId = p => (p.startsWith('Po') ? 1000 : p.startsWith('Gi') ? 24 : 0) + parseInt(p.split('/').pop());
  for (const v of vlans) {
    const nodes = sws.filter(d => vlanExists(d, v) && d.cfg.stp.on !== false && !(d.cfg.stp.off || []).includes(v));
    const edges = [];
    for (const L of st.logical) if (isSw(L.a.d) && isSw(L.b.d) && nodes.includes(L.a.d) && nodes.includes(L.b.d)) {
      const ta = Object.entries(L.ma).find(([t, k]) => k.endsWith(':' + v)), tb = Object.entries(L.mb).find(([t, k]) => k.endsWith(':' + v));
      if (ta && tb && (ta[0] === tb[0] || (ta[0] === 'u' || tb[0] === 'u'))) edges.push(L);
    }
    const B = {}; nodes.forEach(d => B[d.id] = bid(d, v));
    const cost = {}, res = {}, rootOf = {}; nodes.forEach(d => { cost[d.id] = Infinity; res[d.id] = {}; });
    // spanning tree runs separately in every connected group of switches
    const comp = {}; const find = x => comp[x] === x ? x : (comp[x] = find(comp[x])); nodes.forEach(d => comp[d.id] = d.id);
    for (const L of edges) comp[find(L.a.d.id)] = find(L.b.d.id);
    let gRoot = null;
    for (const cid of new Set(nodes.map(d => find(d.id)))) {
      const cn = nodes.filter(d => find(d.id) === cid);
      let root = cn[0]; cn.forEach(d => { if (bidCmp(B[d.id], B[root.id]) < 0) root = d; });
      if (!gRoot || cn.length > nodes.filter(d => find(d.id) === find(gRoot.id)).length || (cn.length === nodes.filter(d => find(d.id) === find(gRoot.id)).length && bidCmp(B[root.id], B[gRoot.id]) < 0)) gRoot = root;
      cn.forEach(d => rootOf[d.id] = root.id); cost[root.id] = 0;
      const done = new Set();
      for (;;) {
        let u = null; for (const d of cn) if (!done.has(d.id) && cost[d.id] < Infinity && (!u || cost[d.id] < cost[u.id] || (cost[d.id] === cost[u.id] && bidCmp(B[d.id], B[u.id]) < 0))) u = d;
        if (!u) break; done.add(u.id);
        for (const L of edges) { const me = L.a.d === u ? L.a : L.b.d === u ? L.b : null; if (!me) continue; const ot = me === L.a ? L.b : L.a; const c = cost[u.id] + pcCost(ot.p); if (c < cost[ot.d.id]) cost[ot.d.id] = c; }
      }
      for (const d of cn) {
        if (d === root || cost[d.id] === Infinity) continue;
        let best = null;
        for (const L of edges) { const me = L.a.d === d ? L.a : L.b.d === d ? L.b : null; if (!me) continue; const ot = me === L.a ? L.b : L.a; if (cost[ot.d.id] === Infinity) continue;
          const cand = { c: cost[ot.d.id] + pcCost(me.p), b: B[ot.d.id], op: portId(ot.p), lp: portId(me.p), p: me.p };
          if (!best || cand.c < best.c || (cand.c === best.c && (bidCmp(cand.b, best.b) < 0 || (bidCmp(cand.b, best.b) === 0 && (cand.op < best.op || (cand.op === best.op && cand.lp < best.lp)))))) best = cand; }
        if (best) res[d.id][best.p] = { role: 'Root', state: 'FWD', cost: pcCost(best.p) };
      }
    }
    const root = gRoot;
    for (const L of edges) {
      const a = L.a, b = L.b; if (res[a.d.id][a.p] && res[a.d.id][a.p].role === 'Root' && res[b.d.id][b.p] && res[b.d.id][b.p].role === 'Root') continue;
      const ka = [cost[a.d.id], B[a.d.id], portId(a.p)], kb = [cost[b.d.id], B[b.d.id], portId(b.p)];
      const aWins = ka[0] < kb[0] || (ka[0] === kb[0] && (bidCmp(ka[1], kb[1]) < 0 || (bidCmp(ka[1], kb[1]) === 0 && ka[2] < kb[2])));
      const [W, Lo] = aWins ? [a, b] : [b, a];
      res[W.d.id][W.p] = { role: 'Desg', state: 'FWD', cost: pcCost(W.p) };
      if (!res[Lo.d.id][Lo.p]) res[Lo.d.id][Lo.p] = { role: 'Altn', state: 'BLK', cost: pcCost(Lo.p) };
    }
    st.stp[v] = { root: root && root.id, rootOf, cost, bid: B, ports: res, nodes: nodes.map(d => d.id) };
  }
  const stpFwd = (d, p, v) => { if (!isSw(d)) return true; const s = st.stp[v]; if (!s || !s.ports[d.id]) return true; const r = s.ports[d.id][p]; return !r || r.state === 'FWD'; };

  /* ---- broadcast domains (union-find over L2 nodes) ---- */
  const par = {}; const find = k => { while (par[k] && par[k] !== k) { par[k] = par[par[k]] || par[k]; k = par[k]; } return k; };
  const uni = (a, b) => { par[a] = par[a] || a; par[b] = par[b] || b; const ra = find(a), rb = find(b); if (ra !== rb) par[ra] = rb; };
  st.linkVlans = {};
  for (const L of st.logical) {
    for (const [t, ka] of Object.entries(L.ma)) {
      const kb = L.mb[t]; if (!kb) continue;
      const va = ka.startsWith('S') ? +ka.split(':')[1] : null, vb = kb.startsWith('S') ? +kb.split(':')[1] : null;
      if (va !== null && !stpFwd(L.a.d, L.a.p, va)) continue;
      if (vb !== null && !stpFwd(L.b.d, L.b.p, vb)) continue;
      uni(ka, kb); (st.linkVlans[L.key] = st.linkVlans[L.key] || []).push({ t, ka, kb });
    }
  }
  /* SVIs: up when the VLAN has an active forwarding port */
  for (const d of sws) {
    const active = new Set();
    for (const L of st.logical) for (const [me, m] of [[L.a, L.ma], [L.b, L.mb]]) if (me.d === d) for (const k of Object.values(m)) { const v = +k.split(':')[1]; if (stpFwd(d, me.p, v)) active.add(v); }
    for (const [n, s] of Object.entries(d.cfg.svis)) {
      const v = +n.slice(4), line = vlanExists(d, v) && active.has(v), up = !s.shutdown && line;
      st.svi[d.id + n] = { status: s.shutdown ? 'administratively down' : line ? 'up' : 'down', proto: up ? 'up' : 'down', up };
      if (up) uni('V' + d.id + ':' + n, 'S' + d.id + ':' + v);
    }
  }
  /* port status for show interfaces status / lights */
  for (const d of devs) for (const p of d.ports) {
    const l = linkAt(d, p); let s;
    if (isSw(d) && d.cfg.ifs[p].errdis) s = 'err-disabled';
    else if ((isSw(d) || isRt(d)) && d.cfg.ifs[p].shutdown) s = 'disabled';
    else if (!l) s = 'notconnect';
    else s = st.up[l.id] ? 'connected' : 'notconnect';
    st.portStatus[d.id + p] = s;
  }

  /* ---- L3 endpoints ---- */
  const dom = k => find(par[k] ? k : (par[k] = k));
  for (const d of devs) {
    if (isHost(d)) { const k = 'H' + d.id; st.eps.push({ d, ifn: 'Fa0', dom: dom(k), ip: d.nic.ip, mask: d.nic.mask, mac: d.mac, v6: d.nic.v6 && v6parse(d.nic.v6) ? [v6parse(d.nic.v6).w] : [], v6pl: d.nic.v6pl, ll: eui64(d.mac), up: !!linkAt(d, 'Fa0') && st.up[linkAt(d, 'Fa0').id] }); }
    if (isRt(d)) for (const [n, c] of Object.entries(d.cfg.ifs)) {
      const phys = c.parent || n, lk = n.startsWith('Lo') ? null : linkAt(d, phys);
      const up = n.startsWith('Lo') ? !c.shutdown : !c.shutdown && !d.cfg.ifs[phys].shutdown && lk && st.up[lk.id];
      const k = n.startsWith('Lo') ? 'L' + d.id + n : 'R' + d.id + ':' + n;
      st.eps.push({ d, ifn: n, dom: dom(k), ip: c.ip, mask: c.mask, mac: d.pmac[phys] || d.mac, up, v6: c.v6.map(x => x.w), v6pl: c.v6.length ? c.v6[0].pl : 64, v6list: c.v6, ll: c.ll || (c.v6.length ? eui64(d.pmac[phys] || d.mac) : null) });
    }
    if (isSw(d)) for (const [n, s] of Object.entries(d.cfg.svis)) { const k = 'V' + d.id + ':' + n; st.eps.push({ d, ifn: n, dom: dom(k), ip: s.ip, mask: s.mask, mac: d.mac, up: st.svi[d.id + n] && st.svi[d.id + n].up, v6: [] }); }
  }
  st.find = find; st.par = par;

  /* ---- routing tables ---- */
  for (const d of devs.filter(isRt)) st.rtab[d.id] = connectedRoutes(st, d);
  ripCompute(st, devs.filter(isRt));
  ospfCompute(st, devs.filter(isRt));
  for (const d of devs.filter(isRt)) staticRoutes(st, d);
  for (const d of devs.filter(isRt)) ospfDefault(st, d);
  for (const d of devs.filter(isRt)) st.rtab6[d.id] = routes6(st, d);
  S = st; SVER = NET.ver; return st;
}

/* ---- routing helpers ---- */
function connectedRoutes(st, d) {
  const R = [];
  for (const e of st.eps.filter(e => e.d === d && e.up && e.ip && e.mask)) {
    const p = mask2pfx(e.mask);
    R.push({ code: 'C', net: netOf(e.ip, e.mask), pfx: p, ad: 0, metric: 0, ifn: e.ifn, nh: null });
    if (p < 32) R.push({ code: 'L', net: ip2n(e.ip), pfx: 32, ad: 0, metric: 0, ifn: e.ifn, nh: null });
  }
  return R;
}
function addRoute(st, d, r) {
  const T = st.rtab[d.id];
  const same = T.filter(x => x.net === r.net && x.pfx === r.pfx);
  if (same.some(x => x.ad < r.ad)) return;
  if (same.some(x => x.ad === r.ad && x.code === r.code && x.nh === r.nh)) return;
  st.rtab[d.id] = T.filter(x => !(x.net === r.net && x.pfx === r.pfx && x.ad > r.ad));
  st.rtab[d.id].push(r);
}
function lookup(st, d, dst) {
  const n = typeof dst === 'number' ? dst : ip2n(dst); let best = null;
  for (const r of st.rtab[d.id] || []) if (((n & pfx2mask(r.pfx)) >>> 0) === r.net && (!best || r.pfx > best.pfx)) best = r;
  return best;
}
function staticRoutes(st, d) {
  for (const r of d.cfg.routes) {
    let ifn = r.ifn || null, nh = r.nh != null ? ip2n(r.nh) : null;
    if (nh !== null) { const c = lookup(st, d, nh); if (!c || (c.code !== 'C' && c.code !== 'L' && c.code !== 'R' && c.code !== 'O')) continue; if (!ifn) ifn = c.ifn; }
    else if (ifn) { const e = st.eps.find(e => e.d === d && e.ifn === ifn); if (!e || !e.up) continue; }
    addRoute(st, d, { code: r.pfx === 0 ? 'S*' : 'S', net: ip2n(r.net), pfx: r.pfx, ad: r.ad || 1, metric: 0, ifn, nh });
  }
}
function ripCompute(st, rts) {
  const enabled = d => d.cfg.rip && d.cfg.rip.nets.length;
  const ifsOf = d => st.eps.filter(e => e.d === d && e.up && e.ip && d.cfg.rip.nets.includes(classfulNet(e.ip)));
  const adv = {};   // router → [{net,pfx}] originated
  for (const d of rts.filter(enabled)) adv[d.id] = ifsOf(d).map(e => ({ net: netOf(e.ip, e.mask), pfx: mask2pfx(e.mask), ifn: e.ifn }));
  const edges = [];  // from → to, learning side
  for (const a of rts.filter(enabled)) for (const ea of ifsOf(a)) {
    if (a.cfg.rip.passive.includes(ea.ifn)) continue;
    for (const b of rts.filter(enabled)) if (b !== a) for (const eb of ifsOf(b)) {
      if (eb.dom !== ea.dom || !sameNet(ea.ip, eb.ip, eb.mask)) continue;
      const vs = a.cfg.rip.version || 1, vr = b.cfg.rip.version;
      if (vr && vr !== vs) continue;
      edges.push({ from: a, to: b, via: ea.ip, ifn: eb.ifn });
    }
  }
  const dist = {};  // [router][netKey] = {m, nh, ifn}
  for (const d of rts.filter(enabled)) { dist[d.id] = {}; for (const n of adv[d.id]) dist[d.id][n.net + '/' + n.pfx] = { m: 0, nh: null, ifn: n.ifn, net: n.net, pfx: n.pfx }; }
  for (let it = 0; it < 16; it++) {
    let ch = false;
    for (const e of edges) for (const [k, v] of Object.entries(dist[e.from.id])) {
      const m = v.m + 1; if (m > 15) continue;
      const cur = dist[e.to.id][k];
      if (!cur || m < cur.m) { dist[e.to.id][k] = { m, nh: ip2n(e.via), ifn: e.ifn, net: v.net, pfx: v.pfx }; ch = true; }
    }
    if (!ch) break;
  }
  for (const d of rts.filter(enabled)) for (const v of Object.values(dist[d.id])) if (v.m > 0) addRoute(st, d, { code: 'R', net: v.net, pfx: v.pfx, ad: 120, metric: v.m, ifn: v.ifn, nh: v.nh });
  st.ripEdges = edges;
}
function ospfRid(st, d) {
  const o = d.cfg.ospf; if (o.rid) return o.rid;
  const lo = st.eps.filter(e => e.d === d && e.ifn.startsWith('Lo') && e.ip && e.up).map(e => ip2n(e.ip));
  const all = lo.length ? lo : st.eps.filter(e => e.d === d && e.ip && e.up).map(e => ip2n(e.ip));
  return all.length ? n2ip(Math.max(...all)) : '0.0.0.0';
}
function ospfIfs(st, d) {
  const o = d.cfg.ospf; const out = [];
  for (const e of st.eps.filter(e => e.d === d && e.ip && e.up)) {
    const nw = o.nets.find(n => wildMatch(e.ip, n.addr, n.wild)); if (!nw) continue;
    const passive = o.passiveDefault ? !o.noPassive.includes(e.ifn) : o.passive.includes(e.ifn);
    out.push({ e, area: nw.area, passive, cost: e.ifn.startsWith('Lo') ? 1 : 1 });
  }
  return out;
}
function ospfCompute(st, rts) {
  const on = rts.filter(d => d.cfg.ospf);
  const info = {};
  for (const d of on) info[d.id] = { rid: ospfRid(st, d), ifs: ospfIfs(st, d), nbrs: [] };
  // segments: group non-passive interfaces by broadcast domain + subnet
  const seg = {};
  for (const d of on) for (const i of info[d.id].ifs) if (!i.passive && !i.e.ifn.startsWith('Lo')) { const k = i.e.dom + '|' + n2ip(netOf(i.e.ip, i.e.mask)) + '/' + i.e.mask + '|' + i.area; (seg[k] = seg[k] || []).push({ d, i }); }
  for (const list of Object.values(seg)) {
    if (list.length < 2) { list.forEach(x => x.i.dr = x.i.e.ip); continue; }
    const sorted = [...list].sort((x, y) => ip2n(info[y.d.id].rid) - ip2n(info[x.d.id].rid));
    const dr = sorted[0], bdr = sorted[1];
    for (const x of list) { x.i.dr = dr.i.e.ip; x.i.bdr = bdr.i.e.ip; x.i.role = x === dr ? 'DR' : x === bdr ? 'BDR' : 'DROTHER'; }
    for (const x of list) for (const y of list) if (x !== y && info[x.d.id].rid !== info[y.d.id].rid) {
      const full = x.i.role !== 'DROTHER' || y.i.role !== 'DROTHER';
      info[x.d.id].nbrs.push({ rid: info[y.d.id].rid, d: y.d, addr: y.i.e.ip, ifn: x.i.e.ifn, state: full ? 'FULL' : '2WAY', role: y.i.role, cost: x.i.cost });
    }
  }
  // SPF per router
  for (const d of on) {
    const dist = {}; on.forEach(x => dist[x.id] = { c: Infinity }); dist[d.id] = { c: 0, first: null };
    const done = new Set();
    for (;;) {
      let u = null; for (const x of on) if (!done.has(x.id) && dist[x.id].c < Infinity && (!u || dist[x.id].c < dist[u.id].c)) u = x;
      if (!u) break; done.add(u.id);
      for (const nb of info[u.id].nbrs.filter(n => n.state === 'FULL')) {
        const c = dist[u.id].c + nb.cost;
        if (c < dist[nb.d.id].c) dist[nb.d.id] = { c, first: u === d ? { nh: nb.addr, ifn: nb.ifn } : dist[u.id].first };
      }
    }
    info[d.id].dist = dist;
    for (const x of on) if (x !== d && dist[x.id].c < Infinity && dist[x.id].first) for (const i of info[x.id].ifs) {
      const lo = i.e.ifn.startsWith('Lo'); const net = lo ? ip2n(i.e.ip) : netOf(i.e.ip, i.e.mask), pfx = lo ? 32 : mask2pfx(i.e.mask);
      addRoute(st, d, { code: 'O', net, pfx, ad: 110, metric: dist[x.id].c + i.cost, ifn: dist[x.id].first.ifn, nh: ip2n(dist[x.id].first.nh) });
    }
  }
  st.ospf = info;
}
function ospfDefault(st, d) {
  if (!d.cfg.ospf || !st.ospf[d.id]) return;
  for (const x of Object.values(NET.devs).filter(r => isRt(r) && r.cfg.ospf && r.cfg.ospf.defOrig && r !== d)) {
    const hasDef = (st.rtab[x.id] || []).some(r => r.pfx === 0 && r.code !== 'O*E2');
    const di = st.ospf[d.id].dist && st.ospf[d.id].dist[x.id];
    if ((hasDef || x.cfg.ospf.defAlways) && di && di.c < Infinity && di.first) addRoute(st, d, { code: 'O*E2', net: 0, pfx: 0, ad: 110, metric: 1, ifn: di.first.ifn, nh: ip2n(di.first.nh) });
  }
}
function routes6(st, d) {
  const R = [];
  if (!d.cfg.v6routing && false) return R;
  for (const e of st.eps.filter(e => e.d === d && e.up)) for (const a of e.v6list || []) {
    R.push({ code: 'C', net: v6net(a.w, a.pl), pfx: a.pl, ifn: e.ifn, nh: null, ad: 0 });
    R.push({ code: 'L', net: a.w, pfx: 128, ifn: e.ifn, nh: null, ad: 0 });
  }
  for (const r of d.cfg.v6routes) {
    let ifn = r.ifn, nh = r.nh;
    if (nh && !isLinkLocal(nh)) { const c = R.find(x => x.code === 'C' && v6inNet(nh, x.net, x.pfx)); if (!c) continue; ifn = ifn || c.ifn; }
    if (!ifn) continue;
    R.push({ code: 'S', net: r.net, pfx: r.pfx, ifn, nh, ad: 1 });
  }
  return R;
}
function lookup6(st, d, w) { let best = null; for (const r of st.rtab6[d.id] || []) if (v6inNet(w, r.net, r.pfx) && (!best || r.pfx > best.pfx)) best = r; return best; }
/* ---------- packets: L2 paths, forwarding, ACL, NAT, services ---------- */
const epKey = e => isHost(e.d) ? 'H' + e.d.id : isSw(e.d) ? 'V' + e.d.id + ':' + e.ifn : e.ifn.startsWith('Lo') ? 'L' + e.d.id + e.ifn : 'R' + e.d.id + ':' + e.ifn;

function l2adj(st) {
  if (st.adj) return st.adj;
  const A = {}; const add = (a, b, link, pa, pb) => { (A[a] = A[a] || []).push({ to: b, link, pa, pb }); };
  for (const L of st.logical) for (const x of st.linkVlans[L.key] || []) { add(x.ka, x.kb, L, L.a, L.b); add(x.kb, x.ka, L, L.b, L.a); }
  for (const e of st.eps) if (isSw(e.d) && e.up) { const v = e.ifn.slice(4); add('V' + e.d.id + ':' + e.ifn, 'S' + e.d.id + ':' + v, null); add('S' + e.d.id + ':' + v, 'V' + e.d.id + ':' + e.ifn, null); }
  return st.adj = A;
}
/* path of hops between two endpoints in the same broadcast domain */
function l2path(st, from, to) {
  const A = l2adj(st), s = epKey(from), t = epKey(to);
  if (s === t) return [];
  const prev = { [s]: null }, q = [s];
  while (q.length) { const k = q.shift(); if (k === t) break; for (const e of A[k] || []) if (!(e.to in prev)) { prev[e.to] = { k, e }; q.push(e.to); } }
  if (!(t in prev)) return null;
  const hops = []; let k = t; while (prev[k]) { const { k: pk, e } = prev[k]; if (e.link) hops.unshift({ L: e.link, from: e.pa, to: e.pb, node: k }); k = pk; }
  return hops;
}
const epOf = (st, d, ifn) => st.eps.find(e => e.d === d && e.ifn === ifn);
const domEps = (st, dom) => st.eps.filter(e => e.dom === dom && e.up);
/* who answers ARP for an IPv4 address on this segment (includes NAT static globals) */
function arpOwner(st, dom, ipn) {
  for (const e of domEps(st, dom)) {
    if (e.ip && ip2n(e.ip) === ipn) return e;
    if (isRt(e.d) && e.d.cfg.ifs[e.ifn] && e.d.cfg.ifs[e.ifn].natOut) for (const s of e.d.cfg.nat.static) if (ip2n(s.global) === ipn) return e;
  }
  return null;
}

/* walk across the switches: MAC learning, port security, animation hops */
function walkL2(st, from, to, pkt, ev, label) {
  const hops = l2path(st, from, to); if (!hops) return { ok: false, why: 'nopath' };
  for (const h of hops) {
    const into = h.to;  // {d, p}
    if (isSw(into.d)) {
      const vlan = h.node && h.node.startsWith('S') ? +h.node.split(':')[1] : null;
      // port security on access ports
      const c = into.p.startsWith('Po') ? null : into.d.cfg.ifs[into.p];
      if (c && c.ps && c.ps.on && swMode(into.d, into.p) === 'access') {
        const ps = c.ps; const known = ps.macs.map(m => m.mac);
        if (!known.includes(pkt.smac)) {
          if (known.length < (ps.max || 1)) { ps.macs.push({ mac: pkt.smac, sticky: !!ps.sticky, vlan: c.access }); NET.ver++; }
          else {
            ps.viol = (ps.viol || 0) + 1; ps.last = pkt.smac + ':' + c.access;
            ev.push({ L: h.L, from: h.from.d, to: into.d, label, drop: 'port-security' });
            if ((ps.violation || 'shutdown') === 'shutdown') { c.errdis = true; NET.ver++; ev.push({ note: `%PM-4-ERR_DISABLE: psecure-violation error detected on ${longIf(into.p)}, putting ${longIf(into.p)} in err-disable state`, dev: into.d }); }
            return { ok: false, why: 'port-security' };
          }
        }
      }
      if (vlan !== null) into.d.rt.mac[vlan + '|' + pkt.smac] = into.p;
    }
    ev.push({ L: h.L, from: h.from.d, to: into.d, label });
  }
  return { ok: true };
}

/* ---- ACL ---- */
function portOk(op, ports, p) { if (!op) return true; if (p == null) return false; switch (op) { case 'eq': return ports.includes(p); case 'neq': return !ports.includes(p); case 'gt': return p > ports[0]; case 'lt': return p < ports[0]; case 'range': return p >= ports[0] && p <= ports[1]; } return false; }
function addrOk(a, ip) { if (!a || a.any) return true; if (ip == null) return false; return a.host ? ip === a.host : wildMatch(ip, a.ip, a.wild); }
function aclCheck(d, name, pkt, count = true) {
  const acl = (d.cfg.acls || {})[name]; if (!acl || !acl.entries.length) return true;
  for (const e of acl.entries) {
    if (e.remark) continue;
    let m = addrOk(e.src, pkt.src);
    if (acl.type === 'ext') {
      m = m && addrOk(e.dst, pkt.dst);
      if (e.proto === 'tcp' || e.proto === 'udp') m = m && pkt.proto === e.proto && portOk(e.sop, e.sports, pkt.sport) && portOk(e.dop, e.dports, pkt.dport);
      else if (e.proto === 'icmp') m = m && pkt.proto === 'icmp' && (!e.icmp || e.icmp === pkt.icmp);
      if (e.established) m = m && pkt.proto === 'tcp' && pkt.ack;
    }
    if (m) { if (count) e.hits = (e.hits || 0) + 1; return e.action === 'permit'; }
  }
  return false;
}

/* ---- NAT ---- */
function natInsideToOutside(r, inIf, outIf, pkt) {
  const ci = r.cfg.ifs[inIf], co = r.cfg.ifs[outIf]; if (!ci || !co || !ci.natIn || !co.natOut) return;
  const st0 = r.cfg.nat.static.find(s => s.local === pkt.src);
  if (st0) { addXlate(r, pkt, st0.global, pkt.sport, true); pkt.src = st0.global; return; }
  for (const rule of r.cfg.nat.dyn) {
    if (!r.cfg.acls[rule.acl]) continue;
    if (!aclCheck(r, rule.acl, { src: pkt.src, dst: pkt.dst, proto: 'ip' })) continue;
    let g = null;
    if (rule.iface) { const e = r.cfg.ifs[rule.iface]; g = e && e.ip; }
    else if (rule.pool && r.cfg.nat.pools && r.cfg.nat.pools[rule.pool]) g = r.cfg.nat.pools[rule.pool].start;
    if (!g) return;
    pkt.sport = addXlate(r, pkt, g, pkt.sport, false); pkt.src = g; return;
  }
}
function addXlate(r, pkt, g, port, stat) {
  const ex = r.rt.nat.find(x => x.proto === pkt.proto && x.il === pkt.src && x.lport === port && x.og === pkt.dst && x.ig === g);
  if (ex) { ex.t = Date.now(); return ex.gport; }
  let gp = port;
  if (!stat) while (r.rt.nat.some(x => x.ig === g && x.gport === gp && x.proto === pkt.proto && x.og === pkt.dst && x.il !== pkt.src)) gp++;
  r.rt.nat.push({ proto: pkt.proto, ig: g, il: pkt.src, lport: port, gport: gp, ol: pkt.dst, og: pkt.dst, oport: pkt.dport, t: Date.now(), stat });
  return gp;
}
function natOutsideToInside(r, inIf, pkt) {
  const ci = r.cfg.ifs[inIf]; if (!ci || !ci.natOut) return;
  const x = r.rt.nat.find(x => x.ig === pkt.dst && x.proto === pkt.proto && x.gport === pkt.dport && x.og === pkt.src);
  if (x) { pkt.dst = x.il; pkt.dport = x.lport; return; }
  const s = r.cfg.nat.static.find(s => s.global === pkt.dst);
  if (s) { pkt.dst = s.local; addXlate(r, { proto: pkt.proto, src: s.local, dst: pkt.src, sport: pkt.dport, dport: pkt.sport }, s.global, pkt.dport, true); }
}

/* ---- IPv4 forwarding ---- */
const ownsIp = (st, d, ipn) => st.eps.some(e => e.d === d && e.up && e.ip && ip2n(e.ip) === ipn);
/* send pkt from device `d` (originated there). returns {ok, at, why, ev, arpMiss} */
function sendIp(st, d, pkt, ev) {
  ev = ev || []; let cur = d, inEp = null, origin = true, hops = 0, arpMiss = false;
  pkt.smac = null;
  while (hops++ < 40) {
    const dstn = ip2n(pkt.dst);
    // ----- choose egress -----
    let egress = null, nh = null;
    if (isHost(cur)) {
      const n = cur.nic; if (!n.ip || !n.mask) return { ok: false, why: 'noip', ev };
      if (dstn === ip2n(n.ip)) return { ok: true, at: cur, ev };
      egress = epOf(st, cur, 'Fa0'); if (!egress.up) return { ok: false, why: 'down', ev };
      if (dstn === 0xffffffff || sameNet(pkt.dst, n.ip, n.mask)) nh = dstn; else { if (!n.gw) return { ok: false, why: 'nogw', ev }; nh = ip2n(n.gw); if (!sameNet(n.gw, n.ip, n.mask)) return { ok: false, why: 'nogw', ev }; }
    } else if (isSw(cur)) {
      const own = st.eps.filter(e => e.d === cur && e.up && e.ip);
      if (own.some(e => ip2n(e.ip) === dstn)) return { ok: true, at: cur, ev };
      egress = own.find(e => sameNet(pkt.dst, e.ip, e.mask));
      if (egress) nh = dstn; else { egress = own.find(e => cur.cfg.defGw && sameNet(cur.cfg.defGw, e.ip, e.mask)); if (!egress) return { ok: false, why: 'noroute', ev }; nh = ip2n(cur.cfg.defGw); }
    } else {
      if (!origin && inEp) {
        const ci = cur.cfg.ifs[inEp.ifn];
        if (ci.aclIn && !aclCheck(cur, ci.aclIn, pkt)) { ev.push({ dev: cur, drop: 'acl', note: `ACL ${ci.aclIn} in` }); return { ok: false, why: 'acl', at: cur, ev, prohibited: true, by: inEp }; }
        natOutsideToInside(cur, inEp.ifn, pkt);
      }
      if (ownsIp(st, cur, ip2n(pkt.dst))) return { ok: true, at: cur, ev };
      if (!origin) { pkt.ttl--; if (pkt.ttl <= 0) return { ok: false, why: 'ttl', at: cur, by: inEp, ev }; }
      const r = lookup(st, cur, pkt.dst);
      if (!r) return { ok: false, why: 'unreach', at: cur, by: inEp, ev, origin };
      egress = epOf(st, cur, r.ifn); nh = r.nh !== null && r.code !== 'C' ? r.nh : ip2n(pkt.dst);
      if (!egress || !egress.up) return { ok: false, why: 'unreach', at: cur, by: inEp, ev };
      if (!origin && inEp) natInsideToOutside(cur, inEp.ifn, r.ifn, pkt);
      const co = cur.cfg.ifs[r.ifn];
      if (!origin && co.aclOut && !aclCheck(cur, co.aclOut, pkt)) { ev.push({ dev: cur, drop: 'acl', note: `ACL ${co.aclOut} out` }); return { ok: false, why: 'acl', at: cur, ev, prohibited: true, by: inEp }; }
    }
    // ----- ARP + L2 delivery -----
    const tgt = arpOwner(st, egress.dom, nh);
    if (!tgt) { ev.push({ dev: cur, note: 'ARP ' + n2ip(nh) + ' ?' }); return { ok: false, why: 'arp', at: cur, ev }; }
    const key = n2ip(nh);
    if (!cur.rt.arp[key]) { cur.rt.arp[key] = { mac: tgt.mac, ifn: egress.ifn, t: Date.now() }; const w0 = walkL2(st, egress, tgt, { smac: egress.mac }, ev, 'ARP'); if (!w0.ok) return { ok: false, why: w0.why, ev, at: cur }; if (!isHost(cur)) arpMiss = true; }
    if (isHost(tgt.d) || isRt(tgt.d) || isSw(tgt.d)) tgt.d.rt.arp[egress.ip || ''] = tgt.d.rt.arp[egress.ip || ''] || (egress.ip ? { mac: egress.mac, ifn: tgt.ifn, t: Date.now() } : undefined);
    pkt.smac = egress.mac;
    const w = walkL2(st, egress, tgt, pkt, ev, pkt.label);
    if (!w.ok) return { ok: false, why: w.why, ev, at: cur };
    if (arpMiss) return { ok: false, why: 'arpwait', ev, at: cur };
    cur = tgt.d; inEp = tgt; origin = false;
    if (isHost(cur) && ip2n(cur.nic.ip || '0.0.0.0') !== ip2n(pkt.dst)) return { ok: false, why: 'nothost', ev, at: cur };
    if (isHost(cur)) return { ok: true, at: cur, ev };
  }
  return { ok: false, why: 'loop', ev };
}

/* ---- ping / traceroute from any device ---- */
function echoOnce(src, dst, opts = {}) {
  const st = compute(); const ev = [];
  const srcIp = opts.srcIp || srcAddrFor(st, src, dst);
  const id = src.rt.icmpId = ((src.rt.icmpId || 0) % 60000) + 1;
  const pkt = { src: srcIp, dst, proto: 'icmp', icmp: 'echo', ttl: opts.ttl || (isHost(src) ? 128 : 255), label: 'ICMP', sport: id, dport: id };
  const r1 = sendIp(st, src, pkt, ev);
  if (!r1.ok) return { ok: false, r: r1, ev };
  // reply
  const at = r1.at; const rep = { src: pkt.dst, dst: pkt.src, proto: 'icmp', icmp: 'echo-reply', ttl: 255, label: 'ICMP', sport: pkt.dport, dport: pkt.sport };
  const st2 = compute();
  const r2 = sendIp(st2, at, rep, ev);
  if (!r2.ok) return { ok: false, r: r2, ev, replyLost: true };
  if (r2.at !== src) return { ok: false, r: r2, ev };
  return { ok: true, ev, from: rep.src, ttl: isHost(at) ? 128 - 0 : 255 };
}
function srcAddrFor(st, d, dst) {
  if (isHost(d)) return d.nic.ip;
  if (isSw(d)) { const e = st.eps.find(e => e.d === d && e.up && e.ip); return e ? e.ip : null; }
  const r = lookup(st, d, dst); if (!r) { const e = st.eps.find(e => e.d === d && e.up && e.ip); return e ? e.ip : null; }
  const e = epOf(st, d, r.ifn); return e ? e.ip : null;
}
/* run n echoes, collecting per-echo results (for PC and IOS ping) */
function pingRun(src, dst, n = 4, opts = {}) {
  const out = [];
  for (let i = 0; i < n; i++) out.push(echoOnce(src, dst, opts));
  return out;
}
function traceRun(src, dst, maxHops = 30) {
  const hops = [];
  for (let ttl = 1; ttl <= maxHops; ttl++) {
    const st = compute(); const ev = [];
    const srcIp = srcAddrFor(st, src, dst);
    const pkt = { src: srcIp, dst, proto: 'icmp', icmp: 'echo', ttl, label: 'ICMP' };
    let r = sendIp(st, src, pkt, ev);
    if (r.why === 'arpwait') r = sendIp(compute(), src, Object.assign(pkt, { src: srcIp, dst, ttl }), []);
    if (r.ok) { const back = echoOnce(src, dst); hops.push({ ttl, ip: dst, ok: back.ok }); break; }
    if (r.why === 'ttl') { const ip = r.by && r.by.ip; const back = ip ? sendIp(compute(), r.at, { src: ip, dst: srcIp, proto: 'icmp', icmp: 'time-exceeded', ttl: 255 }, []) : { ok: false }; hops.push({ ttl, ip: back.ok ? ip : null }); continue; }
    if (r.why === 'unreach' && r.at && r.by) { hops.push({ ttl, ip: r.by.ip, unreach: true }); break; }
    hops.push({ ttl, ip: null });
    if (hops.filter(h => !h.ip).length >= 4 && ttl > 6) break;
  }
  return hops;
}

/* ---- TCP/UDP reachability for services ---- */
function tcpUdp(src, dstIp, proto, dport) {
  const st = compute(); const ev = [];
  const srcIp = srcAddrFor(st, src, dstIp); const sport = 1025 + Math.floor(Math.random() * 3000);
  const pkt = { src: srcIp, dst: dstIp, proto, sport, dport, ttl: 128, label: proto === 'tcp' ? (dport === 80 ? 'HTTP' : dport === 22 ? 'SSH' : dport === 23 ? 'TELNET' : 'TCP') : dport === 53 ? 'DNS' : 'UDP' };
  let r = sendIp(st, src, pkt, ev);
  if (r.why === 'arpwait') { Object.assign(pkt, { src: srcIp, dst: dstIp, ttl: 128 }); r = sendIp(compute(), src, pkt, ev); }
  if (!r.ok) return { ok: false, r, ev };
  const back = { src: pkt.dst, dst: pkt.src, proto, sport: dport, dport: pkt.sport, ttl: 255, ack: true, label: pkt.label };
  let r2 = sendIp(compute(), r.at, back, ev);
  if (r2.why === 'arpwait') { Object.assign(back, { src: pkt.dst, dst: pkt.src, ttl: 255 }); r2 = sendIp(compute(), r.at, back, ev); }
  if (!r2.ok || r2.at !== src) return { ok: false, r: r2, ev, at: r.at };
  return { ok: true, at: r.at, ev };
}

/* ---- DHCP ---- */
function dhcpRequest(pc) {
  const st = compute(); const ev = [];
  const me = epOf(st, pc, 'Fa0'); if (!me || !me.up) return { ok: false, ev };
  const disc = { src: '0.0.0.0', dst: '255.255.255.255', proto: 'udp', sport: 68, dport: 67 };
  for (const e of domEps(st, me.dom)) {
    if (!isRt(e.d) || !e.ip) continue;
    const r = e.d, ci = r.cfg.ifs[e.ifn];
    if (ci.aclIn && !aclCheck(r, ci.aclIn, disc)) continue;
    let server = r, gi = e.ip, gmask = e.mask;
    let pool = poolFor(r, gi);
    if (!pool && ci.helper) {
      const rel = tcpUdp(r, ci.helper, 'udp', 67);
      if (!rel.ok || !isRt(rel.at)) continue; server = rel.at; pool = poolFor(server, gi);
    }
    if (!pool) continue;
    const ip = allocate(server, pool, pc.mac); if (!ip) continue;
    walkL2(st, me, e, { smac: pc.mac }, ev, 'DHCP');
    pc.nic.ip = ip; pc.nic.mask = pool.mask; pc.nic.gw = pool.router || null; pc.nic.dns = pool.dns || null; pc.nic.domain = pool.domain || null;
    NET.ver++;
    return { ok: true, ev, server: server.name };
  }
  return { ok: false, ev };
}
function poolFor(r, gi) { return Object.values(r.cfg.dhcp.pools).find(p => p.net && p.mask && sameNet(gi, p.net, p.mask)); }
function allocate(r, pool, mac) {
  const b = r.rt.leases; const exist = Object.entries(b).find(([ip, v]) => v.mac === mac && sameNet(ip, pool.net, pool.mask)); if (exist) return exist[0];
  const base = ip2n(pool.net), size = 2 ** (32 - mask2pfx(pool.mask));
  const used = new Set(Object.values(NET.devs).flatMap(d => isHost(d) ? [d.nic.ip] : isRt(d) ? Object.values(d.cfg.ifs).map(i => i.ip) : Object.values(d.cfg.svis).map(s => s.ip)).filter(Boolean));
  for (let i = 1; i < size - 1; i++) {
    const ip = n2ip(base + i); const n = base + i;
    if (r.cfg.dhcp.excl.some(([a, z]) => n >= ip2n(a) && n <= ip2n(z || a))) continue;
    if (b[ip] || used.has(ip)) continue;
    b[ip] = { mac, t: Date.now() }; return ip;
  }
  return null;
}

/* ---- DNS / HTTP ---- */
function dnsResolve(pc, name) {
  if (isIp(name)) return { ok: true, ip: name };
  const dns = pc.nic.dns; if (!dns) return { ok: false, why: 'nodns' };
  const q = tcpUdp(pc, dns, 'udp', 53);
  if (!q.ok) return { ok: false, why: 'unreach', ev: q.ev };
  const srv = q.at; if (srv.type !== 'server' || !srv.svc.dns.on) return { ok: false, why: 'nodnssvc', ev: q.ev };
  const rec = srv.svc.dns.recs.find(r => r.name.toLowerCase() === name.toLowerCase().replace(/\.$/, ''));
  if (!rec) return { ok: false, why: 'nxdomain', ev: q.ev };
  return { ok: true, ip: rec.ip || rec.addr, ev: q.ev, server: dns };
}
function httpGet(pc, url) {
  const m = /^(?:https?:\/\/)?([^/:]+)(?::(\d+))?(\/.*)?$/i.exec(url.trim()); if (!m) return { ok: false, why: 'bad' };
  const r = dnsResolve(pc, m[1]); if (!r.ok) return { ok: false, why: 'dns', d: r };
  const c = tcpUdp(pc, r.ip, 'tcp', +(m[2] || 80));
  if (!c.ok) return { ok: false, why: 'tcp', ev: c.ev, ip: r.ip };
  if (c.at.type !== 'server' || !c.at.svc.http.on) return { ok: false, why: 'refused', ip: r.ip };
  return { ok: true, srv: c.at, ip: r.ip, ev: [...(r.ev || []), ...c.ev] };
}

/* ---- IPv6 ---- */
function host6(d) { return d.nic.v6 ? v6parse(d.nic.v6) : null; }
function sendIp6(st, d, dstW, ev) {
  let cur = d, hops = 0, origin = true;
  while (hops++ < 30) {
    let egress, nh;
    if (isHost(cur)) {
      const me = epOf(st, cur, 'Fa0'); const a = host6(cur); if (!a || !me.up) return { ok: false, why: 'noip' };
      if (v6eq(a.w, dstW)) return { ok: true, at: cur };
      egress = me; if (v6inNet(dstW, a.w, cur.nic.v6pl || 64)) nh = dstW; else { const g = v6parse(cur.nic.gw6 || ''); if (!g) return { ok: false, why: 'nogw' }; nh = g.w; }
    } else if (isRt(cur)) {
      if (st.eps.some(e => e.d === cur && e.up && (e.v6.some(w => v6eq(w, dstW)) || (e.ll && v6eq(e.ll, dstW))))) return { ok: true, at: cur };
      if (!origin && !cur.cfg.v6routing) return { ok: false, why: 'norouting', at: cur };
      const r = lookup6(st, cur, dstW); if (!r) return { ok: false, why: 'unreach', at: cur };
      egress = epOf(st, cur, r.ifn); nh = r.nh || dstW;
    } else return { ok: false, why: 'x' };
    const tgt = domEps(st, egress.dom).find(e => e.v6.some(w => v6eq(w, nh)) || (e.ll && v6eq(e.ll, nh)));
    if (!tgt) return { ok: false, why: 'nd', at: cur };
    cur.rt.nd[v6str(nh)] = { mac: tgt.mac, ifn: egress.ifn };
    const w = walkL2(st, egress, tgt, { smac: egress.mac }, ev, 'ICMPv6'); if (!w.ok) return { ok: false, why: w.why };
    cur = tgt.d; origin = false;
    if (isHost(cur)) { const a = host6(cur); return a && v6eq(a.w, dstW) ? { ok: true, at: cur } : { ok: false, why: 'nothost' }; }
  }
  return { ok: false, why: 'loop' };
}
function ping6Once(src, dstStr) {
  const st = compute(); const ev = []; const dw = v6parse(dstStr); if (!dw) return { ok: false, why: 'bad' };
  const r = sendIp6(st, src, dw.w, ev); if (!r.ok) return { ok: false, r, ev };
  let back;
  if (isHost(src)) back = host6(src).w; else { const e = st.eps.find(e => e.d === src && e.up && e.v6.length); back = e && e.v6[0]; }
  if (!back) return { ok: false, ev };
  const r2 = sendIp6(compute(), r.at, back, ev);
  return { ok: r2.ok && r2.at === src, ev };
}
/* ---------- Cisco IOS command-line parser ---------- */
/* Patterns: space-separated tokens. Lower-case words are keywords (abbreviable);
   upper-case are parameters: WORD NUM IP MASK WILD IFACE RANGE LINE V6 V6P NUMS(list) MAC.
   A trailing "?" on a token makes the rest optional ("... [NUM]" is written as two patterns). */
const PDESC = { WORD: 'WORD', NUM: '<0-4294967295>', IP: 'A.B.C.D', MASK: 'A.B.C.D', WILD: 'A.B.C.D', IFACE: 'interface', RANGE: 'interface-range', LINE: 'LINE', V6: 'X:X:X:X::X', V6P: 'X:X:X:X::X/<0-128>', NUMS: 'VLAN_IDs', MAC: 'H.H.H' };
function ptype(t, s, next) {
  switch (t) {
    case 'WORD': return s && !/^\?/.test(s) ? 1 : 0;
    case 'NUM': return /^\d+$/.test(s) ? 1 : 0;
    case 'IP': case 'MASK': case 'WILD': return isIp(s) ? 1 : 0;
    case 'IFACE': if (ifParse(s)) return 1; if (next !== undefined && /^[a-z-]+$/i.test(s) && ifParse(s + next)) return 2; return 0;
    case 'V6': return v6parse(s) && !s.includes('/') ? 1 : 0;
    case 'V6P': { const v = v6parse(s); return v && v.pl !== null ? 1 : 0; }
    case 'NUMS': return /^[\d,\-]+$/.test(s) ? 1 : 0;
    case 'MAC': return /^[0-9a-f]{4}\.[0-9a-f]{4}\.[0-9a-f]{4}$/i.test(s) ? 1 : 0;
  }
  return 0;
}
function buildTrie(list) {
  const root = { kw: {}, pr: [] };
  for (const [pat, fn, desc] of list) {
    let n = root; const toks = pat.split(' ');
    toks.forEach((t, i) => {
      if (t === 'LINE' || t === 'RANGE') { const c = { type: t, kw: {}, pr: [], rest: true }; n.pr.push(c); n = c; return; }
      if (/^[A-Z][A-Z0-9]*$/.test(t)) { let c = n.pr.find(x => x.type === t); if (!c) { c = { type: t, kw: {}, pr: [] }; n.pr.push(c); } n = c; }
      else { const k = t.toLowerCase(); n.kw[k] = n.kw[k] || { kw: {}, pr: [], word: t }; n = n.kw[k]; if (desc && i === toks.length - 1) n.desc = desc; }
    });
    n.fn = fn; n.end = true;
  }
  return root;
}
function tokenize(line) { return line.trim().split(/\s+/).filter(Boolean); }
/* returns {ok, fn, args, err:'invalid'|'incomplete'|'ambiguous', pos(token index)} */
function matchTrie(root, toks) {
  let n = root, args = [], i = 0;
  while (i < toks.length) {
    const t = toks[i], tl = t.toLowerCase();
    const exact = n.kw[tl];
    let cand = exact ? [tl] : Object.keys(n.kw).filter(k => k.startsWith(tl));
    if (cand.length > 1) {
      // a parameter can still take it (e.g. a hostname that is also a keyword prefix)
      const pr = n.pr.find(p => ptype(p.type, t, toks[i + 1]));
      if (!pr) return { err: 'ambiguous', pos: i };
      cand = [];
    }
    if (cand.length === 1) { args.push(n.kw[cand[0]].word || cand[0]); n = n.kw[cand[0]]; i++; continue; }
    let took = false;
    for (const p of n.pr) {
      if (p.rest) { args.push(toks.slice(i).join(' ')); n = p; i = toks.length; took = true; break; }
      const k = ptype(p.type, t, toks[i + 1]);
      if (k) { const raw = k === 2 ? t + toks[i + 1] : t; args.push(p.type === 'IFACE' ? ifParse(raw) : raw); n = p; i += k; took = true; break; }
    }
    if (!took) return { err: 'invalid', pos: i };
  }
  if (!n.end) return { err: 'incomplete', node: n };
  return { ok: true, fn: n.fn, args };
}
function helpTrie(root, line) {
  const toks = tokenize(line), partial = !/\s$/.test(line) && toks.length ? toks.pop() : null;
  let n = root;
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i].toLowerCase(); const c = n.kw[t] ? [t] : Object.keys(n.kw).filter(k => k.startsWith(t));
    if (c.length === 1) { n = n.kw[c[0]]; continue; }
    const p = n.pr.find(p => p.rest || ptype(p.type, toks[i], toks[i + 1])); if (!p) return null;
    if (p.rest) return [['LINE', 'Text'], ['<cr>', '']];
    if (ptype(p.type, toks[i], toks[i + 1]) === 2) i++;
    n = p;
  }
  if (partial !== null) return Object.keys(n.kw).filter(k => k.startsWith(partial.toLowerCase())).sort().map(k => [n.kw[k].word || k, '']);
  const out = Object.keys(n.kw).sort().map(k => [n.kw[k].word || k, n.kw[k].desc || HELP[k] || '']);
  for (const p of n.pr) out.push([PDESC[p.type] || p.type, '']);
  if (n.end) out.push(['<cr>', '']);
  return out;
}
const HELP = { show: 'Show running system information', configure: 'Enter configuration mode', enable: 'Turn on privileged commands', ping: 'Send echo messages', traceroute: 'Trace route to destination', copy: 'Copy from one file to another', exit: 'Exit from the EXEC', interface: 'Select an interface to configure', hostname: 'Set system\'s network name', ip: 'Global IP configuration subcommands', ipv6: 'IPv6 configuration subcommands', no: 'Negate a command or set its defaults', router: 'Enable a routing process', vlan: 'Vlan commands', 'spanning-tree': 'Spanning Tree Subsystem', switchport: 'Set switching mode characteristics', shutdown: 'Shutdown the selected interface', line: 'Configure a terminal line', 'access-list': 'Add an access list entry', end: 'Exit from configure mode', do: 'To run exec commands in config mode', description: 'Interface specific description', 'channel-group': 'Etherchannel/port bundling configuration', network: 'Enable routing on an IP network', 'passive-interface': 'Suppress routing updates on an interface', 'router-id': 'router-id for this OSPF process', version: 'Set routing protocol version', 'auto-summary': 'Enable automatic network number summarization', encapsulation: 'Set encapsulation type for an interface', username: 'Establish User Name Authentication', crypto: 'Encryption module', login: 'Enable password checking', password: 'Set a password', 'transport': 'Define transport protocols for line', 'exec-timeout': 'Set the EXEC timeout', 'logging': 'Modify message logging facilities', 'banner': 'Define a login banner', 'write': 'Write running configuration to memory', 'reload': 'Halt and perform a cold restart', 'clear': 'Reset functions', 'disable': 'Turn off privileged commands', 'telnet': 'Open a telnet connection', 'ssh': 'Open a secure shell client connection', 'service': 'Modify use of network based services', 'default-router': 'Default routers', 'dns-server': 'DNS servers', 'domain-name': 'Domain name', 'permit': 'Specify packets to forward', 'deny': 'Specify packets to reject', 'remark': 'Access list entry comment', 'name': 'Ascii name of the VLAN', 'speed': 'Configure speed operation.', 'duplex': 'Configure duplex operation.', 'default-information': 'Control distribution of default information', 'enable': 'Modify enable password parameters', 'secret': 'Assign the privileged level secret', 'access-class': 'Filter connections based on an IP access list' };
/* ---------- IOS terminal session ---------- */
const MODEP = { user: '>', priv: '#', config: '(config)#', if: '(config-if)#', subif: '(config-subif)#', range: '(config-if-range)#', line: '(config-line)#', vlan: '(config-vlan)#', rip: '(config-router)#', ospf: '(config-router)#', dhcp: '(dhcp-config)#', std: '(config-std-nacl)#', ext: '(config-ext-nacl)#' };
const CFGMODES = ['config', 'if', 'subif', 'range', 'line', 'vlan', 'rip', 'ospf', 'dhcp', 'std', 'ext'];
const PORTS = { www: 80, http: 80, domain: 53, telnet: 23, ftp: 21, 'ftp-data': 20, smtp: 25, bootps: 67, bootpc: 68, snmp: 161, tftp: 69, pop3: 110, ssh: 22, https: 443, isakmp: 500, ntp: 123 };
const ICMPT = { echo: 'echo', 'echo-reply': 'echo-reply', unreachable: 'unreachable', 'time-exceeded': 'time-exceeded', 'host-unreachable': 'unreachable' };

class Term {
  constructor(dev, out, opts = {}) {
    this.d = dev; this.out = out; this.mode = 'user'; this.ctx = {}; this.hist = []; this.ask = null; this.opts = opts; this.closed = false;
    TERMS.add(this);
    this.start();
  }
  get name() { return this.d.cfg.hostname; }
  prompt() { return this.name + (MODEP[this.mode] || '>'); }
  print(s) { this.out(s); }
  start() {
    const d = this.d;
    if (this.opts.remote) { this.mode = 'user'; return; }
    if (!d.booted) {
      d.booted = true;
      this.print(bootText(d));
      if (!d.saved) {
        this.print('\n         --- System Configuration Dialog ---\n\nWould you like to enter the initial configuration dialog? [yes/no]: ');
        this.ask = { kind: 'dialog', fn: (a) => { this.ask = null; this.print('\n\nPress RETURN to get started!\n\n'); this.ask = { kind: 'ret', fn: () => { this.ask = null; this.login(); } }; } };
        return;
      }
    }
    this.login();
  }
  login() {
    const c = this.d.cfg.con;
    if (this.d.cfg.banner) this.print(this.d.cfg.banner + '\n');
    if (c.login && c.password) { this.print('\nUser Access Verification\n\nPassword: '); this.askPw(c.password, () => this.print('\n' + this.prompt()), () => this.print('% Bad passwords\n')); return; }
    this.print('\n' + this.prompt());
  }
  askPw(good, ok, bad, tries = 3) {
    this.ask = { kind: 'pw', hidden: true, fn: (a) => {
      this.ask = null;
      if (a === good) { ok(); return; }
      if (tries > 1) { this.print('\nPassword: '); this.askPw(good, ok, bad, tries - 1); }
      else { bad(); this.print('\n' + this.prompt()); }
    } };
  }
  input(line) {
    if (this.closed) return;
    if (this.sub) { this.sub.input(line); return; }
    if (this.ask) { const a = this.ask; this.print((a.hidden ? '' : line) + '\n'); a.fn(line.trim()); if (!this.ask && a.kind !== 'pw' && a.kind !== 'ret' && a.kind !== 'dialog') this.print(this.prompt()); return; }
    this.print(line + '\n');
    const l = line.replace(/\s+$/, '');
    if (!l.trim()) { this.print(this.prompt()); return; }
    if (!l.trim().startsWith('!')) this.hist.push(l.trim());
    if (/\?$/.test(l)) { this.help(l.slice(0, -1)); this.print(this.prompt()); this.prefill = l.slice(0, -1); return; }
    this.hint = null;
    try { this.exec(l.trim()); } catch (e) { console.error(e); this.print('% Internal simulator error: ' + e.message + '\n'); }
    if (!this.ask && !this.closed && !this.sub) this.print(this.prompt());
    afterCommand(this.d);
  }
  table() { return TABLES[this.mode + (isSw(this.d) ? '_sw' : isRt(this.d) ? '_rt' : '')] || TABLES[this.mode]; }
  exec(line) {
    let toks = tokenize(line);
    if (toks[0] && toks[0].startsWith('!')) return;
    if (CFGMODES.includes(this.mode) && toks[0] && 'do'.startsWith(toks[0].toLowerCase()) && toks[0].length >= 2 && toks.length > 1) {
      const m = this.mode; this.mode = 'priv'; this.exec(toks.slice(1).join(' ')); if (this.mode === 'priv') this.mode = m; return;
    }
    let tries = [this.mode];
    if (['if', 'subif', 'range', 'line', 'vlan', 'rip', 'ospf', 'dhcp', 'std', 'ext'].includes(this.mode)) tries.push('config');
    let first = null;
    for (const m of tries) {
      const T = TABLES[m + (isSw(this.d) ? '_sw' : '_rt')] || TABLES[m]; if (!T) continue;
      const r = matchTrie(T, toks);
      if (r.ok) { if (m !== this.mode) { this.mode = m; this.ctx = {}; } r.fn(this, r.args, toks); return; }
      if (!first || (first.err === 'invalid' && r.err !== 'invalid') || (r.err === 'invalid' && first.err === 'invalid' && r.pos > first.pos)) first = r;
    }
    this.err(first, toks, line);
  }
  err(r, toks, line) {
    this.hint = cmdHint(this, toks, r);
    if (r.err === 'incomplete') { this.print('% Incomplete command.\n\n'); return; }
    if (r.err === 'ambiguous') { this.print(`% Ambiguous command:  "${line}"\n`); return; }
    if ((this.mode === 'user' || this.mode === 'priv') && r.pos === 0 && toks.length === 1) {
      if (!this.d.cfg.noLookup) this.print(`Translating "${toks[0]}"...domain server (255.255.255.255)\n% Unknown command or computer name, or unable to find computer address\n`);
      else this.print(`% Unknown command or computer name, or unable to find computer address\n`);
      return;
    }
    let off = this.prompt().length; for (let i = 0; i < r.pos; i++) off += toks[i].length + 1;
    this.print(' '.repeat(off) + '^\n% Invalid input detected at \'^\' marker.\n\n');
  }
  help(line) {
    const sm = /^\s*(do\s+)?(sh|sho|show)\s+(.*)$/i.exec(line);
    const T = this.table(); const h = sm ? helpTrie(SHOW, sm[3]) : T && helpTrie(T, line);
    if (!h) { this.print('% Unrecognized command\n'); return; }
    const w = Math.max(12, ...h.map(x => x[0].length + 2));
    this.print(h.map(([k, d]) => '  ' + pad(k, w) + d).join('\n') + '\n');
  }
  complete(line) {
    const T = this.table(); if (!T) return line;
    const toks = tokenize(line); if (!toks.length || /\s$/.test(line)) return line;
    const sm = toks.length > 1 && /^(sh|sho|show)$/i.test(toks[0]);
    const h = sm ? helpTrie(SHOW, toks.slice(1).join(' ')) : helpTrie(T, line); if (!h || h.length !== 1 || h[0][0].startsWith('<')) return line;
    toks[toks.length - 1] = h[0][0]; return toks.join(' ') + ' ';
  }
  ifCfgs() { return (this.ctx.ifs || []).map(n => [n, this.icfg(n)]).filter(x => x[1]); }
  icfg(n) { const d = this.d; if (n.startsWith('Vlan')) return d.cfg.svis[n]; if (n.startsWith('Po')) return d.cfg.pcs[n]; return d.cfg.ifs[n]; }
  each(fn) { for (const [n, c] of this.ifCfgs()) fn(n, c); NET.ver++; }
}

Term.prototype.afterSub = function () { this.print(this.prompt()); };
const MODE_AR = { user: ['وضع المستخدم', 'user EXEC', '>'], priv: ['الوضع المميّز', 'privileged EXEC', '#'], config: ['وضع الإعداد العام', 'global configuration', '(config)#'], if: ['وضع إعداد الواجهة', 'interface configuration', '(config-if)#'], line: ['وضع إعداد الخط', 'line configuration', '(config-line)#'], vlan: ['وضع الـVLAN', 'VLAN configuration', '(config-vlan)#'], ospf: ['وضع إعداد OSPF', 'router configuration', '(config-router)#'], rip: ['وضع إعداد RIP', 'router configuration', '(config-router)#'], dhcp: ['وضع مجمع DHCP', 'DHCP pool', '(dhcp-config)#'] };
const MODE_HOW = { priv: ['اكتب enable', 'type enable'], config: ['اكتب configure terminal', 'type configure terminal'], if: ['اكتب interface ثم اسم المنفذ', 'type interface <name>'], line: ['اكتب line console 0 أو line vty 0 15', 'type line console 0 or line vty 0 15'], vlan: ['اكتب vlan ورقمها', 'type vlan <id>'], ospf: ['اكتب router ospf 1', 'type router ospf 1'], rip: ['اكتب router rip', 'type router rip'], dhcp: ['اكتب ip dhcp pool ثم الاسم', 'type ip dhcp pool <name>'] };
function cmdHint(t, toks, r) {
  if (r.err !== 'invalid' || !toks.length) return null;
  const sfx = isSw(t.d) ? '_sw' : '_rt';
  for (const m of ['priv', 'config', 'if', 'line', 'vlan', 'ospf', 'rip', 'dhcp']) {
    if (m === t.mode) continue; const T = TABLES[m + sfx] || TABLES[m]; if (!T) continue;
    const x = matchTrie(T, toks);
    if (x.ok || x.err === 'incomplete') { const a = MODE_AR[m], h = MODE_HOW[m]; return L(`هذا الأمر يُكتب في ${a[0]} ${a[2]} — أنت الآن في ${MODE_AR[t.mode] ? MODE_AR[t.mode][0] + ' ' + MODE_AR[t.mode][2] : t.mode}. للانتقال: ${h[0]}.`, `This command belongs to ${a[1]} mode ${a[2]} — you are in ${MODE_AR[t.mode] ? MODE_AR[t.mode][1] : t.mode} mode. To get there: ${h[1]}.`); }
  }
  if (t.mode === 'user' && /^(conf|configure|copy|write|reload|erase|clear|debug)/i.test(toks[0])) return L('هذا الأمر يحتاج الوضع المميّز #. اكتب enable أولاً.', 'This command needs privileged mode #. Type enable first.');
  return L('تحقّق من الإملاء، أو اكتب ? لعرض الأوامر المتاحة في هذا الوضع.', 'Check the spelling, or type ? to list the commands available in this mode.');
}
function bootText(d) {
  if (isRt(d)) return `System Bootstrap, Version 15.1(4)M4, RELEASE SOFTWARE (fc1)\nCopyright (c) 2010 by cisco Systems, Inc.\nCisco CISCO2911/K9 (revision 1.0) with 491520K/32768K bytes of memory.\nProcessor board ID FTX152400KS\n3 Gigabit Ethernet interfaces\nDRAM configuration is 64 bits wide with parity disabled.\n255K bytes of non-volatile configuration memory.\n249856K bytes of ATA System CompactFlash 0 (Read/Write)\n`;
  return `C2960 Boot Loader (C2960-HBOOT-M) Version 12.2(25r)FX, RELEASE SOFTWARE (fc4)\nCisco WS-C2960-24TT-L (PowerPC405) processor (revision B0) with 65536K bytes of memory.\n24 FastEthernet interfaces\n2 Gigabit Ethernet interfaces\n64K bytes of flash-simulated non-volatile configuration memory.\nBase ethernet MAC Address       : ${macColon(d.mac)}\n`;
}
const macColon = m => m.replace(/\./g, '').match(/../g).join(':').toUpperCase();

/* ---------- helpers used by handlers ---------- */
function setMode(t, m, ctx) { t.mode = m; t.ctx = ctx || {}; }
function linkMsgs(d, names, up) {
  const out = [];
  for (const n of names) {
    const phys = n.split('.')[0];
    if (n.startsWith('Vlan') || n.startsWith('Lo') || n.includes('.')) { if (n.startsWith('Lo')) out.push(`%LINK-5-CHANGED: Interface ${longIf(n)}, changed state to ${up ? 'up' : 'administratively down'}`, ...(up ? [`%LINEPROTO-5-UPDOWN: Line protocol on Interface ${longIf(n)}, changed state to up`] : [])); continue; }
    const l = linkAt(d, phys);
    if (!up) { out.push(`%LINK-5-CHANGED: Interface ${longIf(n)}, changed state to administratively down`); if (l) out.push(`%LINEPROTO-5-UPDOWN: Line protocol on Interface ${longIf(n)}, changed state to down`); }
    else if (l) { const pr = peerOf(d, phys); if (adminUp(pr.dev, pr.port)) out.push(`%LINK-5-CHANGED: Interface ${longIf(n)}, changed state to up`, `%LINEPROTO-5-UPDOWN: Line protocol on Interface ${longIf(n)}, changed state to up`); }
    else out.push(`%LINK-5-CHANGED: Interface ${longIf(n)}, changed state to down`);
  }
  return out;
}
function parseVlanList(s) { const out = []; for (const p of s.split(',')) { const m = /^(\d+)(?:-(\d+))?$/.exec(p.trim()); if (!m) return null; for (let v = +m[1]; v <= +(m[2] || m[1]); v++) out.push(v); } return out; }
function parseAce(toks, ext) {
  let i = 0; const e = {}; const T = () => (toks[i] || '').toLowerCase();
  if (!['permit', 'deny'].includes(T())) return null; e.action = T(); i++;
  const addr = () => {
    if (T() === 'any') { i++; return { any: true }; }
    if (T() === 'host') { i++; if (!isIp(toks[i])) return null; return { host: toks[i++] }; }
    if (!isIp(toks[i])) return null; const ip = toks[i++];
    if (isIp(toks[i])) return { ip, wild: toks[i++] };
    if (!ext) return { host: ip };
    return null;
  };
  const port = () => { const op = T(); if (!['eq', 'neq', 'gt', 'lt', 'range'].includes(op)) return {}; i++; const ps = []; const n = op === 'range' ? 2 : op === 'eq' || op === 'neq' ? 9 : 1; while (i < toks.length && ps.length < n) { const v = /^\d+$/.test(toks[i]) ? +toks[i] : PORTS[toks[i].toLowerCase()]; if (v === undefined) break; ps.push(v); i++; } return ps.length ? { op, ps } : null; };
  if (!ext) { const s = addr(); if (!s) return null; e.src = s; if (T() === 'log') i++; return i === toks.length ? e : null; }
  const pr = T(); if (!['ip', 'tcp', 'udp', 'icmp'].includes(pr) && !/^\d+$/.test(pr)) return null; e.proto = pr === '6' ? 'tcp' : pr === '17' ? 'udp' : pr === '1' ? 'icmp' : pr; i++;
  e.src = addr(); if (!e.src) return null;
  if (e.proto === 'tcp' || e.proto === 'udp') { const p = port(); if (p === null) return null; e.sop = p.op; e.sports = p.ps; }
  e.dst = addr(); if (!e.dst) return null;
  if (e.proto === 'tcp' || e.proto === 'udp') { const p = port(); if (p === null) return null; e.dop = p.op; e.dports = p.ps; }
  if (e.proto === 'icmp' && ICMPT[T()]) e.icmp = ICMPT[toks[i++].toLowerCase()];
  if (T() === 'established') { e.established = true; i++; }
  if (T() === 'log') i++;
  return i === toks.length ? e : null;
}
const aceText = (e, ext) => {
  if (e.remark) return 'remark ' + e.remark;
  const a = x => x.any ? 'any' : x.host ? 'host ' + x.host : x.ip + ' ' + x.wild;
  const p = (op, ps) => op ? ` ${op} ${ps.map(n => Object.keys(PORTS).find(k => PORTS[k] === n && ['www', 'domain', 'telnet', 'ftp', 'smtp', 'bootps', 'bootpc', 'snmp', 'tftp', 'pop3'].includes(k)) || n).join(' ')}` : '';
  if (!ext) return `${e.action} ${e.src.any ? 'any' : e.src.host ? (e.src.host) : e.src.ip + ', wildcard bits ' + e.src.wild}`;
  return `${e.action} ${e.proto} ${a(e.src)}${p(e.sop, e.sports)} ${a(e.dst)}${p(e.dop, e.dports)}${e.icmp ? ' ' + e.icmp : ''}${e.established ? ' established' : ''}`;
};
function aclAdd(d, name, type, e) {
  const acl = d.cfg.acls[name] = d.cfg.acls[name] || { type, entries: [] };
  if (acl.type !== type) return false;
  const last = acl.entries.length ? acl.entries[acl.entries.length - 1].seq : 0;
  e.seq = e.seq || last + 10; e.hits = 0; acl.entries.push(e); acl.entries.sort((a, b) => a.seq - b.seq); NET.ver++; return true;
}
const aclTypeOf = n => { if (!/^\d+$/.test(n)) return null; n = +n; return (n >= 1 && n <= 99) || (n >= 1300 && n <= 1999) ? 'std' : (n >= 100 && n <= 199) || (n >= 2000 && n <= 2699) ? 'ext' : null; };

/* syslog-style messages after a command: link and OSPF adjacency changes on every device */
const SNAP = {};
const TERMS = new Set();
function afterCommand() {
  const st = compute();
  for (const d of Object.values(NET.devs)) {
    if (!isRt(d) && !isSw(d)) continue;
    const prev = SNAP[d.id]; const cur = {};
    if (isRt(d) && d.cfg.ospf && st.ospf[d.id]) for (const n of st.ospf[d.id].nbrs) cur['ospf:' + n.rid + ':' + n.ifn] = n.state;
    for (const n of Object.keys(d.cfg.svis || {})) if (st.svi[d.id + n]) cur['svi:' + n] = st.svi[d.id + n].proto;
    if (prev) {
      const msgs = [];
      for (const [k, v] of Object.entries(cur)) if (prev[k] !== v) {
        const [kind, a, b] = k.split(':');
        if (kind === 'ospf' && v === 'FULL') msgs.push(`%OSPF-5-ADJCHG: Process ${d.cfg.ospf.pid}, Nbr ${a} on ${longIf(b)} from LOADING to FULL, Loading Done`);
        if (kind === 'svi') msgs.push(`%LINEPROTO-5-UPDOWN: Line protocol on Interface ${a}, changed state to ${v}`);
      }
      for (const k of Object.keys(prev)) if (!(k in cur) && k.startsWith('ospf')) { const [, a, b] = k.split(':'); msgs.push(`%OSPF-5-ADJCHG: Process ${d.cfg.ospf ? d.cfg.ospf.pid : 1}, Nbr ${a} on ${longIf(b)} from FULL to DOWN, Neighbor Down: Interface down or detached`); }
      if (msgs.length) for (const t of TERMS) if (t.d === d) t.print('\n' + msgs.join('\n') + '\n\n' + t.prompt());
    }
    SNAP[d.id] = cur;
  }
}
/* ---------- IOS command tables ---------- */
const INC = t => { t.print('% Incomplete command.\n\n'); };
const mk = list => buildTrie(list);
const pr = s => s;   // marker for readability

/* ===== EXEC ===== */
const EXEC_COMMON = [
  ['ping IP', (t, a) => iosPing(t, a[1])],
  ['ping V6', (t, a) => iosPing6(t, a[1])],
  ['ping ipv6 V6', (t, a) => iosPing6(t, a[2])],
  ['traceroute IP', (t, a) => iosTrace(t, a[1])],
  ['telnet IP', (t, a) => remoteOpen(t, t.d, a[1], 'telnet')],
  ['ssh -l WORD IP', (t, a) => remoteOpen(t, t.d, a[3], 'ssh', a[2])],
  ['exit', t => t.exitExec()], ['logout', t => t.exitExec()], ['quit', t => t.exitExec()],
  ['show LINE', (t, a) => showCmd(t, a[1])],
  ['terminal length NUM', () => {}], ['terminal no monitor', () => {}], ['terminal monitor', () => {}],
];
const TABLES = {};
TABLES.user = mk([...EXEC_COMMON,
  ['enable', t => doEnable(t)],
]);
TABLES.priv = mk([...EXEC_COMMON,
  ['enable', () => {}],
  ['disable', t => setMode(t, 'user')],
  ['configure terminal', t => { t.print('Enter configuration commands, one per line.  End with CNTL/Z.\n'); setMode(t, 'config'); }],
  ['configure', t => { t.ask = { kind: 'q', fn: () => { t.ask = null; t.print('Enter configuration commands, one per line.  End with CNTL/Z.\n'); setMode(t, 'config'); } }; t.print('Configuring from terminal, memory, or network [terminal]? '); }],
  ['copy running-config startup-config', t => { t.ask = { kind: 'q', fn: () => { t.ask = null; saveCfg(t); } }; t.print('Destination filename [startup-config]? '); }],
  ['copy startup-config running-config', t => { if (!t.d.saved) { t.print('%% Non-volatile configuration memory invalid or not present\n'); return; } Object.assign(t.d.cfg, clone(t.d.saved)); NET.ver++; t.print('Destination filename [running-config]? \n'); }],
  ['write memory', t => saveCfg(t)], ['write', t => saveCfg(t)],
  ['erase startup-config', t => { t.ask = { kind: 'q', fn: (a) => { t.ask = null; if (/^n/i.test(a)) return; t.d.saved = null; t.print('[OK]\nErase of nvram: complete\n%SYS-7-NV_BLOCK_INIT: Initialized the geometry of nvram\n'); } }; t.print('Erasing the nvram filesystem will remove all configuration files! Continue? [confirm]'); }],
  ['write erase', t => { t.d.saved = null; t.print('[OK]\nErase of nvram: complete\n'); }],
  ['delete flash:vlan.dat', t => { t.print('Delete filename [vlan.dat]?\nDelete flash:/vlan.dat? [confirm]\n'); t.d.vlanDatGone = true; }],
  ['reload', t => { t.ask = { kind: 'q', fn: (a) => { t.ask = null; if (/^n/i.test(a)) return; doReload(t); } }; if (JSON.stringify(t.d.cfg) !== JSON.stringify(t.d.saved)) t.print('System configuration has been modified. Save? [yes/no]:'); else t.print('Proceed with reload? [confirm]'); }],
  ['clear arp-cache', t => { t.d.rt.arp = {}; }],
  ['clear ip nat translation *', t => { t.d.rt.nat = t.d.rt.nat.filter(x => x.stat); }],
  ['clear mac address-table dynamic', t => { t.d.rt.mac = {}; }],
  ['clear mac-address-table dynamic', t => { t.d.rt.mac = {}; }],
  ['clear port-security all', t => { for (const c of Object.values(t.d.cfg.ifs || {})) if (c.ps) { c.ps.macs = c.ps.macs.filter(m => m.static); } NET.ver++; }],
  ['clear port-security sticky', t => { for (const c of Object.values(t.d.cfg.ifs || {})) if (c.ps) { c.ps.macs = c.ps.macs.filter(m => !m.sticky); } NET.ver++; }],
  ['clear ip ospf process', t => { t.ask = { kind: 'q', fn: () => { t.ask = null; NET.ver++; } }; t.print('Reset ALL OSPF processes? [no]: '); }],
  ['clear access-list counters', t => { for (const a of Object.values(t.d.cfg.acls || {})) a.entries.forEach(e => e.hits = 0); }],
  ['clear ip dhcp binding *', t => { t.d.rt.leases = {}; }],
  ['debug LINE', t => t.print('% Debugging is not available in the simulator\n')],
  ['undebug all', t => t.print('All possible debugging has been turned off\n')],
]);

function doEnable(t) {
  const c = t.d.cfg, pw = c.enableSecret || c.enablePassword;
  if (!pw) { if (t.opts.remote) { t.print('% No password set.\n'); return; } setMode(t, 'priv'); return; }
  t.print('Password: ');
  t.askPw(pw, () => { setMode(t, 'priv'); t.print(t.prompt()); }, () => t.print('% Bad secrets\n'));
}
Term.prototype.exitExec = function () {
  if (this.opts.remote) { this.closed = true; this.opts.onClose && this.opts.onClose(); return; }
  this.mode = 'user'; this.print('\n\n' + this.name + ' con0 is now available\n\n\n\n\n\nPress RETURN to get started.\n\n\n');
  this.ask = { kind: 'ret', fn: () => { this.ask = null; this.login(); } };
};
function saveCfg(t) { t.print('Building configuration...\n[OK]\n'); t.d.saved = clone(t.d.cfg); }
function doReload(t) {
  const d = t.d;
  d.cfg = d.saved ? clone(d.saved) : freshCfg(d);
  if (isSw(d) && !d.vlanDatGone) {/* vlan.dat keeps VLANs on real switches */}
  d.vlanDatGone = false;
  d.rt = { arp: {}, mac: {}, nat: [], nd: {}, leases: {}, history: [], cnt: {} };
  d.booted = false; NET.ver++; t.mode = 'user'; t.print('\n'); t.start();
}
function freshCfg(d) { const tmp = mkDevice(d.type, d.name, 0, 0); delete NET.devs[tmp.id]; const c = tmp.cfg; c.hostname = d.type === 'sw' ? 'Switch' : 'Router'; if (d.type === 'sw' && d.cfg.vlans && !d.vlanDatGone) c.vlans = clone(d.cfg.vlans); return c; }

function iosPing(t, ip) {
  t.print('Type escape sequence to abort.\nSending 5, 100-byte ICMP Echos to ' + ip + ', timeout is 2 seconds:\n');
  const res = pingRun(t.d, ip, 5); let s = '', ok = 0;
  for (const r of res) { if (r.ok) { s += '!'; ok++; } else s += r.r && r.r.prohibited ? 'U' : r.r && r.r.why === 'unreach' && r.r.at !== t.d ? 'U' : '.'; }
  t.print(s + '\nSuccess rate is ' + Math.round(ok * 20) + ' percent (' + ok + '/5)' + (ok ? ', round-trip min/avg/max = 0/' + (ok ? 1 : 0) + '/' + (ok ? 3 : 0) + ' ms' : '') + '\n');
  showFlow(res);
}
function iosPing6(t, ip) {
  t.print('Type escape sequence to abort.\nSending 5, 100-byte ICMP Echos to ' + ip + ', timeout is 2 seconds:\n');
  let s = '', ok = 0, last; for (let i = 0; i < 5; i++) { const r = ping6Once(t.d, ip); last = r; if (r.ok) { s += '!'; ok++; } else s += '.'; }
  t.print(s + '\nSuccess rate is ' + ok * 20 + ' percent (' + ok + '/5)' + (ok ? ', round-trip min/avg/max = 0/0/1 ms' : '') + '\n');
  showFlow([last]);
}
function iosTrace(t, ip) {
  t.print('Type escape sequence to abort.\nTracing the route to ' + ip + '\n\n');
  const hops = traceRun(t.d, ip, 30);
  for (const h of hops) t.print(padL(h.ttl, 2) + '   ' + (h.ip ? pd(h.ip, 16) + '0 msec     0 msec     0 msec' + (h.unreach ? ' !H' : '') : '*     *     *') + '\n');
}

/* ===== GLOBAL CONFIG ===== */
const toEnd = t => setMode(t, 'priv');
const CFG_COMMON = [
  ['end', toEnd],
  ['exit', t => { if (t.mode === 'config') setMode(t, 'priv'); else setMode(t, 'config'); }],
  ['hostname WORD', (t, a, n) => { if (n) a[1] = isRt(t.d) ? 'Router' : 'Switch'; t.d.cfg.hostname = a[1]; t.d.name = a[1]; NET.ver++; uiRefresh(); }],
  ['enable secret LINE', (t, a, n) => { t.d.cfg.enableSecret = n ? null : a[2].replace(/^[05]\s+/, ''); }],
  ['enable secret', (t, a, n) => { if (!n) return INC(t); t.d.cfg.enableSecret = null; }],
  ['enable password LINE', (t, a, n) => { t.d.cfg.enablePassword = n ? null : a[2].replace(/^[07]\s+/, ''); }],
  ['enable password', (t, a, n) => { if (!n) return INC(t); t.d.cfg.enablePassword = null; }],
  ['service password-encryption', (t, a, n) => { t.d.cfg.servicePE = !n; }],
  ['ip domain-lookup', (t, a, n) => { t.d.cfg.noLookup = !!n; }],
  ['ip domain lookup', (t, a, n) => { t.d.cfg.noLookup = !!n; }],
  ['ip domain-name WORD', (t, a, n) => { t.d.cfg.domain = n ? null : a[2]; }],
  ['ip domain name WORD', (t, a, n) => { t.d.cfg.domain = n ? null : a[3]; }],
  ['username WORD password LINE', (t, a, n) => { if (n) delete t.d.cfg.users[a[1]]; else t.d.cfg.users[a[1]] = { pw: a[3].replace(/^[07]\s+/, ''), secret: false, priv: 1 }; }],
  ['username WORD secret LINE', (t, a, n) => { if (n) delete t.d.cfg.users[a[1]]; else t.d.cfg.users[a[1]] = { pw: a[3].replace(/^[05]\s+/, ''), secret: true, priv: 1 }; }],
  ['username WORD privilege NUM secret LINE', (t, a, n) => { if (n) delete t.d.cfg.users[a[1]]; else t.d.cfg.users[a[1]] = { pw: a[5], secret: true, priv: +a[3] }; }],
  ['username WORD privilege NUM password LINE', (t, a, n) => { if (n) delete t.d.cfg.users[a[1]]; else t.d.cfg.users[a[1]] = { pw: a[5], secret: false, priv: +a[3] }; }],
  ['username WORD', (t, a, n) => { if (!n) return INC(t); delete t.d.cfg.users[a[1]]; }],
  ['crypto key generate rsa', t => cryptoGen(t, null)],
  ['crypto key generate rsa general-keys modulus NUM', (t, a) => cryptoGen(t, +a[6])],
  ['crypto key generate rsa modulus NUM', (t, a) => cryptoGen(t, +a[5])],
  ['crypto key zeroize rsa', t => { t.d.cfg.rsa = 0; t.print('% All keys will be removed.\n'); }],
  ['ip ssh version NUM', (t, a, n) => { if (n) { t.d.cfg.sshVer = 0; return; } if (!t.d.cfg.rsa) { t.print('Please create RSA keys to enable SSH (and of atleast 768 bits for SSH v2).\n'); return; } t.d.cfg.sshVer = +a[3]; }],
  ['ip ssh time-out NUM', () => {}], ['ip ssh authentication-retries NUM', () => {}],
  ['banner motd LINE', (t, a, n) => { if (n) { t.d.cfg.banner = null; return; } const s = a[2]; const dlm = s[0]; const i = s.indexOf(dlm, 1); t.d.cfg.banner = i > 0 ? s.slice(1, i) : s.slice(1); }],
  ['banner motd', (t, a, n) => { if (!n) return INC(t); t.d.cfg.banner = null; }],
  ['line console NUM', t => setMode(t, 'line', { line: 'con' })],
  ['line vty NUM NUM', t => setMode(t, 'line', { line: 'vty' })],
  ['line vty NUM', t => setMode(t, 'line', { line: 'vty' })],
  ['interface IFACE', (t, a, n) => ifEnter(t, a[1], n)],
  ['interface range RANGE', (t, a) => { const list = ifRange(a[2]); if (!list || !list.every(x => t.d.cfg.ifs[x])) { t.print('% Invalid input detected.\n'); return; } setMode(t, 'range', { ifs: list }); }],
  ['logging synchronous', () => {}], ['logging console', () => {}],
  ['cdp run', () => {}], ['lldp run', () => {}], ['clock timezone LINE', () => {}],
  ['security passwords min-length NUM', (t, a, n) => { t.d.cfg.minLen = n ? 0 : +a[3]; }],
  ['login block-for NUM attempts NUM within NUM', (t, a, n) => { t.d.cfg.loginBlock = n ? null : [+a[2], +a[4], +a[6]]; }],
];
function cryptoGen(t, bits) {
  const c = t.d.cfg;
  if (c.hostname === 'Switch' || c.hostname === 'Router') { t.print('% Please define a hostname other than ' + c.hostname + '.\n'); return; }
  if (!c.domain) { t.print('% Please define a domain-name first.\n'); return; }
  const go = b => {
    b = +b || 512;
    if (b < 360 || b > 2048) { t.print('% Modulus size must be between 360 and 2048\n'); return; }
    c.rsa = b; if (!c.sshVer) c.sshVer = b >= 768 ? 1.99 : 1;
    t.print(`% Generating ${b} bit RSA keys, keys will be non-exportable...[OK]\n*Mar 1 0:12:3.456: %SSH-5-ENABLED: SSH ${b >= 768 ? '1.99' : '1.5'} has been enabled\n`);
  };
  t.print(`The name for the keys will be: ${c.hostname}.${c.domain}\n`);
  if (bits) { go(bits); return; }
  t.print('Choose the size of the key modulus in the range of 360 to 2048 for your\n  General Purpose Keys. Choosing a key modulus greater than 512 may take\n  a few minutes.\n\nHow many bits in the modulus [512]: ');
  t.ask = { kind: 'q', fn: (x) => { t.ask = null; go(x); } };
}
function ifEnter(t, name, neg) {
  const d = t.d;
  if (neg) {
    if (isRt(d) && (name.includes('.') || name.startsWith('Lo'))) { delete d.cfg.ifs[name]; NET.ver++; return; }
    if (isSw(d) && name.startsWith('Vlan') && name !== 'Vlan1') { delete d.cfg.svis[name]; NET.ver++; return; }
    if (isSw(d) && name.startsWith('Po')) { for (const c of Object.values(d.cfg.ifs)) if (c.cg && 'Po' + c.cg.id === name) c.cg = null; NET.ver++; return; }
    t.print('% Invalid input detected.\n'); return;
  }
  if (isSw(d)) {
    if (name.startsWith('Vlan')) {
      if (!d.cfg.svis[name]) { d.cfg.svis[name] = { ip: null, mask: null, shutdown: false }; NET.ver++; t.print(`%LINK-5-CHANGED: Interface ${name}, changed state to up\n`); }
      setMode(t, 'if', { ifs: [name], svi: true }); return;
    }
    if (name.startsWith('Po')) { const id = +name.slice(2); const mem = d.ports.filter(p => d.cfg.ifs[p].cg && d.cfg.ifs[p].cg.id === id); d.cfg.pcs[name] = d.cfg.pcs[name] || {}; setMode(t, 'if', { ifs: mem, po: name }); return; }
    if (!d.cfg.ifs[name]) { t.print('%Invalid interface type and number\n'); return; }
    setMode(t, 'if', { ifs: [name] }); return;
  }
  if (isRt(d)) {
    if (name.startsWith('Vlan') || name.startsWith('Po') || name.startsWith('Fa')) { t.print('%Invalid interface type and number\n'); return; }
    if (name.startsWith('Lo')) { if (!d.cfg.ifs[name]) { d.cfg.ifs[name] = mkRtIf(name); d.cfg.ifs[name].shutdown = false; NET.ver++; t.print(`%LINK-5-CHANGED: Interface ${longIf(name)}, changed state to up\n%LINEPROTO-5-UPDOWN: Line protocol on Interface ${longIf(name)}, changed state to up\n`); } setMode(t, 'if', { ifs: [name] }); return; }
    if (name.includes('.')) { const ph = name.split('.')[0]; if (!d.cfg.ifs[ph]) { t.print('%Invalid interface type and number\n'); return; } if (!d.cfg.ifs[name]) { d.cfg.ifs[name] = mkRtIf(name); d.cfg.ifs[name].shutdown = false; NET.ver++; } setMode(t, 'subif', { ifs: [name] }); return; }
    if (!d.cfg.ifs[name]) { t.print('%Invalid interface type and number\n'); return; }
    setMode(t, 'if', { ifs: [name] });
  }
}

const CFG_SW_ACL = () => CFG_RT.filter(([p]) => /^(access-list|ip access-list standard)/.test(p));
const CFG_SW = [
  ['vlan NUMS', (t, a, n) => {
    const vs = parseVlanList(a[1]); if (!vs || vs.some(v => v < 1 || v > 4094)) { t.print('Command rejected: Bad VLAN list\n'); return; }
    if (n) { for (const v of vs) { if (v === 1 || v >= 1002 && v <= 1005) { t.print(`Default VLAN ${v} may not be deleted.\n`); continue; } delete t.d.cfg.vlans[v]; } NET.ver++; return; }
    for (const v of vs) if (!t.d.cfg.vlans[v]) t.d.cfg.vlans[v] = { name: 'VLAN' + String(v).padStart(4, '0') };
    NET.ver++; setMode(t, 'vlan', { vlans: vs });
  }],
  ['ip default-gateway IP', (t, a, n) => { t.d.cfg.defGw = n ? null : a[2]; NET.ver++; }],
  ['ip default-gateway', (t, a, n) => { if (!n) return INC(t); t.d.cfg.defGw = null; NET.ver++; }],
  ['spanning-tree vlan NUMS priority NUM', (t, a, n) => { const p = +a[4]; if (!n && p % 4096) { t.print('% Bridge Priority must be in increments of 4096.\n% Allowed values are:\n  0     4096  8192  12288 16384 20480 24576 28672\n  32768 36864 40960 45056 49152 53248 57344 61440\n'); return; } for (const v of parseVlanList(a[2])) { if (n) delete t.d.cfg.stp.prio[v]; else t.d.cfg.stp.prio[v] = p; } NET.ver++; }],
  ['spanning-tree vlan NUMS root primary', (t, a, n) => { for (const v of parseVlanList(a[2])) { if (n) delete t.d.cfg.stp.prio[v]; else t.d.cfg.stp.prio[v] = 24576; } NET.ver++; }],
  ['spanning-tree vlan NUMS root secondary', (t, a, n) => { for (const v of parseVlanList(a[2])) { if (n) delete t.d.cfg.stp.prio[v]; else t.d.cfg.stp.prio[v] = 28672; } NET.ver++; }],
  ['spanning-tree vlan NUMS', (t, a, n) => { const off = t.d.cfg.stp.off = t.d.cfg.stp.off || []; for (const v of parseVlanList(a[2])) { if (n) { if (!off.includes(v)) off.push(v); } else t.d.cfg.stp.off = off.filter(x => x !== v); } NET.ver++; }],
  ['spanning-tree mode pvst', t => { t.d.cfg.stp.mode = 'pvst'; }],
  ['spanning-tree mode rapid-pvst', t => { t.d.cfg.stp.mode = 'rapid-pvst'; }],
  ['spanning-tree portfast default', (t, a, n) => { t.d.cfg.stp.pfDefault = !n; }],
  ['spanning-tree portfast bpduguard default', (t, a, n) => { t.d.cfg.stp.bgDefault = !n; }],
  ['vtp mode WORD', () => {}], ['vtp domain WORD', () => {}],
  ['errdisable recovery cause psecure-violation', () => {}],
  ['mac address-table aging-time NUM', () => {}],
];

const CFG_RT = [
  ['ip routing', (t, a, n) => { t.d.cfg.ipRouting = !n; NET.ver++; }],
  ['ip route IP MASK IP', (t, a, n) => staticRoute(t, a[2], a[3], a[4], null, 1, n)],
  ['ip route IP MASK IP NUM', (t, a, n) => staticRoute(t, a[2], a[3], a[4], null, +a[5], n)],
  ['ip route IP MASK IFACE', (t, a, n) => staticRoute(t, a[2], a[3], null, a[4], 1, n)],
  ['ip route IP MASK IFACE NUM', (t, a, n) => staticRoute(t, a[2], a[3], null, a[4], +a[5], n)],
  ['ip route IP MASK IFACE IP', (t, a, n) => staticRoute(t, a[2], a[3], a[5], a[4], 1, n)],
  ['ip route IP MASK', (t, a, n) => { if (!n) return INC(t); t.d.cfg.routes = t.d.cfg.routes.filter(r => !(r.net === a[2] && r.mask === a[3])); NET.ver++; }],
  ['ipv6 unicast-routing', (t, a, n) => { t.d.cfg.v6routing = !n; NET.ver++; }],
  ['ipv6 route V6P V6', (t, a, n) => staticRoute6(t, a[2], a[3], null, n)],
  ['ipv6 route V6P IFACE', (t, a, n) => staticRoute6(t, a[2], null, a[3], n)],
  ['ipv6 route V6P IFACE V6', (t, a, n) => staticRoute6(t, a[2], a[4], a[3], n)],
  ['router rip', (t, a, n) => { if (n) { t.d.cfg.rip = null; NET.ver++; return; } t.d.cfg.rip = t.d.cfg.rip || { version: null, nets: [], passive: [], autoSum: true, defOrig: false }; NET.ver++; setMode(t, 'rip'); }],
  ['router ospf NUM', (t, a, n) => { if (n) { t.d.cfg.ospf = null; NET.ver++; return; } if (t.d.cfg.ospf && t.d.cfg.ospf.pid !== +a[2]) { t.print('% Only one OSPF process is supported in the simulator\n'); return; } t.d.cfg.ospf = t.d.cfg.ospf || { pid: +a[2], rid: null, nets: [], passive: [], noPassive: [], passiveDefault: false, defOrig: false, defAlways: false }; NET.ver++; setMode(t, 'ospf'); }],
  ['ip dhcp excluded-address IP', (t, a, n) => dhcpExcl(t, a[3], null, n)],
  ['ip dhcp excluded-address IP IP', (t, a, n) => dhcpExcl(t, a[3], a[4], n)],
  ['ip dhcp pool WORD', (t, a, n) => { const P = t.d.cfg.dhcp.pools; if (n) { delete P[a[3]]; return; } P[a[3]] = P[a[3]] || { name: a[3], net: null, mask: null, router: null, dns: null, domain: null }; setMode(t, 'dhcp', { pool: a[3] }); }],
  ['service dhcp', () => {}],
  ['ip nat inside source static IP IP', (t, a, n) => { const S = t.d.cfg.nat; S.static = S.static.filter(s => s.local !== a[5]); if (!n) S.static.push({ local: a[5], global: a[6] }); NET.ver++; }],
  ['ip nat inside source list WORD interface IFACE overload', (t, a, n) => natDyn(t, { acl: a[5], iface: a[7], overload: true }, n)],
  ['ip nat inside source list WORD interface IFACE', (t, a, n) => natDyn(t, { acl: a[5], iface: a[7], overload: true }, n)],
  ['ip nat inside source list WORD pool WORD overload', (t, a, n) => natDyn(t, { acl: a[5], pool: a[7], overload: true }, n)],
  ['ip nat inside source list WORD pool WORD', (t, a, n) => natDyn(t, { acl: a[5], pool: a[7], overload: false }, n)],
  ['ip nat pool WORD IP IP netmask MASK', (t, a, n) => { const P = t.d.cfg.nat.pools = t.d.cfg.nat.pools || {}; if (n) delete P[a[3]]; else P[a[3]] = { start: a[4], end: a[5], mask: a[7] }; NET.ver++; }],
  ['access-list NUM remark LINE', (t, a, n) => { const ty = aclTypeOf(a[1]); if (!ty) return t.print('% Invalid access list number\n'); aclAdd(t.d, a[1], ty, { remark: a[3] }); }],
  ['access-list NUM LINE', (t, a, n) => {
    const ty = aclTypeOf(a[1]); if (!ty) { t.print('% Invalid access list number\n'); return; }
    const e = parseAce(tokenize(a[2]), ty === 'ext'); if (!e) { t.print('% Invalid input detected.\n'); return; }
    if (n) { const A = t.d.cfg.acls[a[1]]; if (A) delete t.d.cfg.acls[a[1]]; NET.ver++; return; }
    aclAdd(t.d, a[1], ty, e);
  }],
  ['access-list NUM', (t, a, n) => { if (!n) return INC(t); delete t.d.cfg.acls[a[1]]; NET.ver++; }],
  ['ip access-list standard WORD', (t, a, n) => { if (n) { delete t.d.cfg.acls[a[3]]; NET.ver++; return; } t.d.cfg.acls[a[3]] = t.d.cfg.acls[a[3]] || { type: 'std', entries: [], named: true }; setMode(t, 'std', { acl: a[3] }); }],
  ['ip access-list extended WORD', (t, a, n) => { if (n) { delete t.d.cfg.acls[a[3]]; NET.ver++; return; } t.d.cfg.acls[a[3]] = t.d.cfg.acls[a[3]] || { type: 'ext', entries: [], named: true }; setMode(t, 'ext', { acl: a[3] }); }],
];
function staticRoute(t, net, mask, nh, ifn, ad, neg) {
  if (mask2pfx(mask) < 0) { t.print('%Inconsistent address and mask\n'); return; }
  if ((ip2n(net) & ip2n(mask)) >>> 0 !== ip2n(net)) { t.print('%Inconsistent address and mask\n'); return; }
  const R = t.d.cfg.routes; const same = r => r.net === net && r.mask === mask && (r.nh || null) === (nh || null) && (r.ifn || null) === (ifn || null);
  t.d.cfg.routes = R.filter(r => !same(r));
  if (!neg) t.d.cfg.routes.push({ net, mask, pfx: mask2pfx(mask), nh, ifn, ad });
  NET.ver++;
}
function staticRoute6(t, pfx, nh, ifn, neg) {
  const p = v6parse(pfx), h = nh ? v6parse(nh) : null;
  const R = t.d.cfg.v6routes; const key = r => v6str(r.net) + '/' + r.pfx + (r.nh ? v6str(r.nh) : '') + (r.ifn || '');
  const nr = { net: v6net(p.w, p.pl), pfx: p.pl, nh: h ? h.w : null, ifn };
  t.d.cfg.v6routes = R.filter(r => key(r) !== key(nr));
  if (!neg) t.d.cfg.v6routes.push(nr);
  NET.ver++;
}
function dhcpExcl(t, a, b, neg) { const E = t.d.cfg.dhcp; E.excl = E.excl.filter(x => !(x[0] === a && (x[1] || null) === (b || null))); if (!neg) E.excl.push([a, b]); }
function natDyn(t, rule, neg) { const D = t.d.cfg.nat; D.dyn = D.dyn.filter(r => r.acl !== rule.acl); if (!neg) D.dyn.push(rule); NET.ver++; }

/* ===== INTERFACE ===== */
const IF_COMMON = [
  ['shutdown', (t, a, n) => ifShut(t, !n)],
  ['description LINE', (t, a, n) => t.each((x, c) => c.desc = n ? '' : a[1])],
  ['description', (t, a, n) => { if (!n) return INC(t); t.each((x, c) => c.desc = ''); }],
  ['speed WORD', (t, a, n) => t.each((x, c) => c.speedCfg = n ? null : a[1])],
  ['duplex WORD', (t, a, n) => t.each((x, c) => c.duplex = n ? null : a[1])],
  ['interface IFACE', (t, a, n) => { setMode(t, 'config'); ifEnter(t, a[1], n); }],
  ['interface range RANGE', (t, a) => { const list = ifRange(a[2]); if (!list) { t.print('% Invalid input detected.\n'); return; } setMode(t, 'range', { ifs: list }); }],
  ['cdp enable', () => {}], ['bandwidth NUM', () => {}], ['mdix auto', () => {}],
];
function ifShut(t, down) {
  const d = t.d; const names = t.ctx.po ? [t.ctx.po] : t.ctx.ifs;
  const was = names.map(n => { const c = t.icfg(n) || {}; return !!c.shutdown; });
  t.each((n, c) => { c.shutdown = down; if (!down && c.errdis) c.errdis = false; });
  const changed = names.filter((n, i) => was[i] !== down);
  if (t.ctx.svi) { const n = names[0]; compute(); if (!down && was[0]) t.print(`%LINK-5-CHANGED: Interface ${n}, changed state to up\n`); else if (down && !was[0]) t.print(`%LINK-5-CHANGED: Interface ${n}, changed state to administratively down\n`); return; }
  const msgs = linkMsgs(d, changed, !down); if (msgs.length) t.print('\n' + msgs.join('\n\n') + '\n\n');
}
const IF_SW = [...IF_COMMON,
  ['switchport mode access', (t, a, n) => t.each((x, c) => c.mode = n ? 'dyn-auto' : 'access')],
  ['switchport mode trunk', (t, a, n) => t.each((x, c) => c.mode = n ? 'dyn-auto' : 'trunk')],
  ['switchport mode dynamic auto', (t, a, n) => t.each((x, c) => c.mode = 'dyn-auto')],
  ['switchport mode dynamic desirable', (t, a, n) => t.each((x, c) => c.mode = n ? 'dyn-auto' : 'dyn-desirable')],
  ['switchport mode', (t, a, n) => { if (!n) return INC(t); t.each((x, c) => c.mode = 'dyn-auto'); }],
  ['switchport access vlan NUM', (t, a, n) => {
    const v = +a[3]; if (!n && (v < 1 || v > 4094)) { t.print('% Invalid input detected.\n'); return; }
    if (!n && !t.d.cfg.vlans[v]) { t.d.cfg.vlans[v] = { name: 'VLAN' + String(v).padStart(4, '0') }; t.print(`% Access VLAN does not exist. Creating vlan ${v}\n`); }
    t.each((x, c) => c.access = n ? 1 : v);
  }],
  ['switchport access vlan', (t, a, n) => { if (!n) return INC(t); t.each((x, c) => c.access = 1); }],
  ['switchport trunk native vlan NUM', (t, a, n) => t.each((x, c) => c.native = n ? 1 : +a[4])],
  ['switchport trunk native vlan', (t, a, n) => { if (!n) return INC(t); t.each((x, c) => c.native = 1); }],
  ['switchport trunk allowed vlan LINE', (t, a, n) => {
    if (n) { t.each((x, c) => c.allowed = null); return; }
    const s = a[4].trim().toLowerCase(); const all = () => Array.from({ length: 4094 }, (_, i) => i + 1);
    let fn;
    if (s === 'all') fn = () => null;
    else if (s === 'none') fn = () => [];
    else if (/^add\s+/.test(s)) { const l = parseVlanList(s.slice(4)); if (!l) return t.print('Command rejected: Bad VLAN allowed list.\n'); fn = c => c.allowed ? [...new Set([...c.allowed, ...l])].sort((x, y) => x - y) : null; }
    else if (/^remove\s+/.test(s)) { const l = parseVlanList(s.slice(7)); if (!l) return t.print('Command rejected: Bad VLAN allowed list.\n'); fn = c => (c.allowed || all()).filter(v => !l.includes(v)); }
    else if (/^except\s+/.test(s)) { const l = parseVlanList(s.slice(7)); if (!l) return t.print('Command rejected: Bad VLAN allowed list.\n'); fn = () => all().filter(v => !l.includes(v)); }
    else { const l = parseVlanList(s.replace(/\s+/g, '')); if (!l) return t.print('Command rejected: Bad VLAN allowed list.\n'); fn = () => l; }
    t.each((x, c) => c.allowed = fn(c));
  }],
  ['switchport trunk encapsulation dot1q', () => {}],
  ['switchport nonegotiate', (t, a, n) => t.each((x, c) => c.noneg = !n)],
  ['switchport port-security', (t, a, n) => t.each((x, c) => {
    if (n) { c.ps = null; return; }
    if (c.mode !== 'access') { t.print(`Command rejected: ${longIf(x)} is a dynamic port.\n`); return; }
    c.ps = c.ps || { on: true, max: 1, macs: [], violation: 'shutdown', sticky: false, viol: 0 }; c.ps.on = true;
  })],
  ['switchport port-security maximum NUM', (t, a, n) => t.each((x, c) => { psObj(c).max = n ? 1 : +a[3]; })],
  ['switchport port-security mac-address sticky', (t, a, n) => t.each((x, c) => { const p = psObj(c); p.sticky = !n; p.macs.forEach(m => { if (!m.static) m.sticky = !n; }); if (n) p.macs = p.macs.filter(m => m.static); })],
  ['switchport port-security mac-address MAC', (t, a, n) => t.each((x, c) => { const p = psObj(c), m = a[3].toLowerCase(); p.macs = p.macs.filter(z => z.mac !== m); if (!n) p.macs.push({ mac: m, static: true, vlan: c.access }); })],
  ['switchport port-security violation shutdown', (t, a, n) => t.each((x, c) => { psObj(c).violation = 'shutdown'; })],
  ['switchport port-security violation restrict', (t, a, n) => t.each((x, c) => { psObj(c).violation = n ? 'shutdown' : 'restrict'; })],
  ['switchport port-security violation protect', (t, a, n) => t.each((x, c) => { psObj(c).violation = n ? 'shutdown' : 'protect'; })],
  ['switchport port-security aging time NUM', () => {}],
  ['spanning-tree portfast', (t, a, n) => { t.each((x, c) => c.portfast = !n); if (!n) t.print('%Warning: portfast should only be enabled on ports connected to a single\n host. Connecting hubs, concentrators, switches, bridges, etc... to this\n interface  when portfast is enabled, can cause temporary bridging loops.\n Use with CAUTION\n\n%Portfast has been configured on ' + longIf(t.ctx.ifs[0]) + ' but will only\n have effect when the interface is in a non-trunking mode.\n'); }],
  ['spanning-tree portfast trunk', (t, a, n) => t.each((x, c) => c.portfast = !n)],
  ['spanning-tree bpduguard enable', (t, a, n) => t.each((x, c) => c.bpduguard = !n)],
  ['spanning-tree bpduguard disable', (t, a, n) => t.each((x, c) => c.bpduguard = false)],
  ['spanning-tree cost NUM', (t, a, n) => t.each((x, c) => c.stpCost = n ? null : +a[2])],
  ['spanning-tree vlan NUMS port-priority NUM', () => {}],
  ['channel-group NUM mode active', (t, a, n) => chGroup(t, +a[1], 'active', n)],
  ['channel-group NUM mode passive', (t, a, n) => chGroup(t, +a[1], 'passive', n)],
  ['channel-group NUM mode on', (t, a, n) => chGroup(t, +a[1], 'on', n)],
  ['channel-group NUM mode desirable', (t, a, n) => chGroup(t, +a[1], 'desirable', n)],
  ['channel-group NUM mode auto', (t, a, n) => chGroup(t, +a[1], 'auto', n)],
  ['channel-group', (t, a, n) => { if (!n) return INC(t); t.each((x, c) => c.cg = null); }],
  ['channel-protocol lacp', () => {}], ['channel-protocol pagp', () => {}],
  ['ip address IP MASK', (t, a, n) => { if (!t.ctx.svi) { t.print('% Invalid input detected.\n'); return; } ipAddr(t, a[2], a[3], n); }],
  ['ip address', (t, a, n) => { if (!n) return INC(t); if (t.ctx.svi) ipAddr(t, null, null, true); }],
  ['ip address dhcp', (t) => { t.print('% DHCP client is not supported on SVIs in the simulator\n'); }],
];
function psObj(c) { return c.ps = c.ps || { on: false, max: 1, macs: [], violation: 'shutdown', sticky: false, viol: 0 }; }
function chGroup(t, id, mode, neg) {
  if (neg) { t.each((x, c) => c.cg = null); return; }
  const d = t.d; const po = 'Po' + id; const isNew = !d.ports.some(p => d.cfg.ifs[p].cg && d.cfg.ifs[p].cg.id === id);
  t.each((x, c) => { c.cg = { id, pmode: mode, mode: mode === 'desirable' || mode === 'auto' ? (mode === 'desirable' ? 'active' : 'passive') : mode }; });
  if (isNew) t.print(`Creating a port-channel interface Port-channel ${id}\n\n`);
  d.cfg.pcs[po] = d.cfg.pcs[po] || {};
}
function ipAddr(t, ip, mask, neg) {
  t.each((n, c) => {
    if (neg) { c.ip = null; c.mask = null; return; }
    if (mask2pfx(mask) < 0) { t.print('% Bad mask 0x' + (ip2n(mask) >>> 0).toString(16).toUpperCase() + ' for address ' + ip + '\n'); return; }
    if (!validHost(ip, mask)) { t.print('Bad mask /' + mask2pfx(mask) + ' for address ' + ip + '\n'); return; }
    // overlap with other interfaces of this device
    const others = isRt(t.d) ? Object.entries(t.d.cfg.ifs).filter(([k, x]) => k !== n && x.ip) : Object.entries(t.d.cfg.svis).filter(([k, x]) => k !== n && x.ip);
    const ov = others.find(([k, x]) => sameNet(ip, x.ip, x.mask) || sameNet(x.ip, ip, mask));
    if (ov && isRt(t.d)) { t.print(`% ${n.startsWith('Lo') ? n : n} overlaps with ${ov[0]}\n`); return; }
    c.ip = ip; c.mask = mask;
  });
}
const IF_RT = [...IF_COMMON,
  ['ip address IP MASK', (t, a, n) => ipAddr(t, a[2], a[3], n)],
  ['ip address IP MASK secondary', (t, a, n) => t.print('% Secondary addresses are not supported in the simulator\n')],
  ['ip address', (t, a, n) => { if (!n) return INC(t); ipAddr(t, null, null, true); }],
  ['ip nat inside', (t, a, n) => t.each((x, c) => { c.natIn = !n; })],
  ['ip nat outside', (t, a, n) => t.each((x, c) => { c.natOut = !n; })],
  ['ip access-group WORD in', (t, a, n) => t.each((x, c) => { c.aclIn = n ? null : a[2]; })],
  ['ip access-group WORD out', (t, a, n) => t.each((x, c) => { c.aclOut = n ? null : a[2]; })],
  ['ip helper-address IP', (t, a, n) => t.each((x, c) => { c.helper = n ? null : a[2]; })],
  ['ip ospf cost NUM', (t, a, n) => t.each((x, c) => { c.ospfCost = n ? null : +a[3]; })],
  ['ip ospf priority NUM', (t, a, n) => t.each((x, c) => { c.ospfPrio = n ? null : +a[3]; })],
  ['ipv6 address V6P', (t, a, n) => v6Addr(t, a[2], false, n)],
  ['ipv6 address V6P eui-64', (t, a, n) => v6Addr(t, a[2], true, n)],
  ['ipv6 address V6 link-local', (t, a, n) => t.each((x, c) => { const p = v6parse(a[2]); c.ll = n ? null : p.w; })],
  ['ipv6 address', (t, a, n) => { if (!n) return INC(t); t.each((x, c) => { c.v6 = []; c.ll = null; }); }],
  ['ipv6 enable', (t, a, n) => t.each((x, c) => { c.v6en = !n; })],
  ['encapsulation dot1Q NUM', (t, a, n) => { if (t.mode !== 'subif') { t.print('% Invalid input detected.\n'); return; } t.each((x, c) => { c.dot1q = n ? null : +a[2]; c.dot1qNative = false; }); }],
  ['encapsulation dot1Q NUM native', (t, a, n) => { if (t.mode !== 'subif') { t.print('% Invalid input detected.\n'); return; } t.each((x, c) => { c.dot1q = n ? null : +a[2]; c.dot1qNative = !n; }); }],
  ['clock rate NUM', t => t.print('% clock rate applies to serial interfaces only\n')],
];
function v6Addr(t, s, eui, neg) {
  const p = v6parse(s); if (p.pl === null) return;
  t.each((n, c) => {
    let w = p.w;
    if (eui) { const mac = t.d.pmac[c.parent || n] || t.d.mac; const e = eui64(mac); w = [...w.slice(0, 4), ...e.slice(4)]; }
    c.v6 = c.v6.filter(x => !(v6eq(x.w, w)));
    if (!neg) c.v6.push({ w, pl: p.pl, eui });
  });
}

/* ===== LINE ===== */
const LINE_T = [
  ['password LINE', (t, a, n) => lineCfg(t, l => l.password = n ? null : a[1].replace(/^[07]\s+/, ''))],
  ['password', (t, a, n) => { if (!n) return INC(t); lineCfg(t, l => l.password = null); }],
  ['login', (t, a, n) => lineCfg(t, l => l.login = n ? false : true)],
  ['login local', (t, a, n) => lineCfg(t, l => l.login = n ? false : 'local')],
  ['transport input LINE', (t, a, n) => lineCfg(t, l => l.transport = n ? 'all' : a[2].toLowerCase().split(/\s+/).sort().join(' '))],
  ['exec-timeout NUM NUM', (t, a, n) => lineCfg(t, l => l.execTimeout = n ? [10, 0] : [+a[1], +a[2]])],
  ['exec-timeout NUM', (t, a, n) => lineCfg(t, l => l.execTimeout = n ? [10, 0] : [+a[1], 0])],
  ['logging synchronous', (t, a, n) => lineCfg(t, l => l.logSync = !n)],
  ['access-class WORD in', (t, a, n) => { if (t.ctx.line !== 'vty') return t.print('% Invalid input detected.\n'); t.d.cfg.vty.accessClass = n ? null : a[1]; }],
  ['privilege level NUM', () => {}],
  ['history size NUM', () => {}],
  ['line console NUM', t => setMode(t, 'line', { line: 'con' })],
  ['line vty NUM NUM', t => setMode(t, 'line', { line: 'vty' })],
];
function lineCfg(t, fn) { fn(t.ctx.line === 'vty' ? t.d.cfg.vty : t.d.cfg.con); }

/* ===== VLAN ===== */
const VLAN_T = [
  ['name WORD', (t, a, n) => { for (const v of t.ctx.vlans) t.d.cfg.vlans[v].name = n ? 'VLAN' + String(v).padStart(4, '0') : a[1]; NET.ver++; }],
  ['vlan NUMS', (t, a, n) => { setMode(t, 'config'); TABLES.config_sw && t.exec((n ? 'no ' : '') + 'vlan ' + a[1]); }],
];

/* ===== ROUTER RIP / OSPF ===== */
const RIP_T = [
  ['version NUM', (t, a, n) => { t.d.cfg.rip.version = n ? null : +a[1]; NET.ver++; }],
  ['network IP', (t, a, n) => { const net = classfulNet(a[1]); const R = t.d.cfg.rip; R.nets = R.nets.filter(x => x !== net); if (!n) R.nets.push(net); NET.ver++; }],
  ['passive-interface IFACE', (t, a, n) => { const R = t.d.cfg.rip; R.passive = R.passive.filter(x => x !== a[1]); if (!n) R.passive.push(a[1]); NET.ver++; }],
  ['auto-summary', (t, a, n) => { t.d.cfg.rip.autoSum = !n; NET.ver++; }],
  ['default-information originate', (t, a, n) => { t.d.cfg.rip.defOrig = !n; NET.ver++; }],
];
const OSPF_T = [
  ['network IP WILD area NUM', (t, a, n) => { const O = t.d.cfg.ospf; O.nets = O.nets.filter(x => !(x.addr === a[1] && x.wild === a[2])); if (!n) O.nets.push({ addr: a[1], wild: a[2], area: +a[4] }); NET.ver++; }],
  ['network IP WILD area IP', (t, a, n) => { const O = t.d.cfg.ospf; O.nets = O.nets.filter(x => !(x.addr === a[1] && x.wild === a[2])); if (!n) O.nets.push({ addr: a[1], wild: a[2], area: ip2n(a[4]) }); NET.ver++; }],
  ['router-id IP', (t, a, n) => { const O = t.d.cfg.ospf; const had = O.rid || compute().ospf[t.d.id]; O.rid = n ? null : a[1]; NET.ver++; if (had) t.print('Reload or use "clear ip ospf process" command, for this to take effect\n'); }],
  ['router-id', (t, a, n) => { if (!n) return INC(t); t.d.cfg.ospf.rid = null; NET.ver++; }],
  ['passive-interface default', (t, a, n) => { const O = t.d.cfg.ospf; O.passiveDefault = !n; O.noPassive = []; NET.ver++; }],
  ['passive-interface IFACE', (t, a, n) => { const O = t.d.cfg.ospf; if (O.passiveDefault) { O.noPassive = O.noPassive.filter(x => x !== a[1]); if (n) O.noPassive.push(a[1]); } else { O.passive = O.passive.filter(x => x !== a[1]); if (!n) O.passive.push(a[1]); } NET.ver++; }],
  ['default-information originate', (t, a, n) => { const O = t.d.cfg.ospf; O.defOrig = !n; O.defAlways = false; NET.ver++; }],
  ['default-information originate always', (t, a, n) => { const O = t.d.cfg.ospf; O.defOrig = !n; O.defAlways = !n; NET.ver++; }],
  ['auto-cost reference-bandwidth NUM', (t, a, n) => { t.d.cfg.ospf.refBw = n ? null : +a[2]; NET.ver++; }],
  ['log-adjacency-changes', () => {}],
];
/* ===== DHCP POOL ===== */
const DHCP_T = [
  ['network IP MASK', (t, a, n) => { const P = t.d.cfg.dhcp.pools[t.ctx.pool]; P.net = n ? null : a[1]; P.mask = n ? null : a[2]; NET.ver++; }],
  ['network IP /NUM', () => {}],
  ['default-router IP', (t, a, n) => { t.d.cfg.dhcp.pools[t.ctx.pool].router = n ? null : a[1]; }],
  ['dns-server IP', (t, a, n) => { t.d.cfg.dhcp.pools[t.ctx.pool].dns = n ? null : a[1]; }],
  ['domain-name WORD', (t, a, n) => { t.d.cfg.dhcp.pools[t.ctx.pool].domain = n ? null : a[1]; }],
  ['lease NUM', () => {}],
];
/* ===== NAMED ACL ===== */
const nacl = ext => [
  ['permit LINE', (t, a, n) => naclEntry(t, 'permit ' + a[1], null, n, ext)],
  ['deny LINE', (t, a, n) => naclEntry(t, 'deny ' + a[1], null, n, ext)],
  ['NUM permit LINE', (t, a, n) => naclEntry(t, 'permit ' + a[2], +a[0], n, ext)],
  ['NUM deny LINE', (t, a, n) => naclEntry(t, 'deny ' + a[2], +a[0], n, ext)],
  ['NUM', (t, a, n) => { if (!n) return INC(t); const A = t.d.cfg.acls[t.ctx.acl]; A.entries = A.entries.filter(e => e.seq !== +a[0]); NET.ver++; }],
  ['remark LINE', (t, a) => aclAdd(t.d, t.ctx.acl, ext ? 'ext' : 'std', { remark: a[1] })],
];
function naclEntry(t, s, seq, neg, ext) {
  const e = parseAce(tokenize(s), ext); if (!e) { t.print('% Invalid input detected.\n'); return; }
  const A = t.d.cfg.acls[t.ctx.acl];
  if (neg) { A.entries = A.entries.filter(x => aceText(x, ext) !== aceText(e, ext)); NET.ver++; return; }
  if (seq) e.seq = seq; aclAdd(t.d, t.ctx.acl, ext ? 'ext' : 'std', e);
}

/* "no" is handled by stripping it and passing neg=true; wrap tables so handlers get (t,args,neg) */
function mkCfg(list) {
  const main = buildTrie(list.map(([p, f]) => [p, (t, a) => f(t, a, false)]));
  main.kw.no = { kw: {}, pr: [], word: 'no' };
  const neg = buildTrie(list.map(([p, f]) => [p, (t, a) => f(t, a.slice(1), true)]));
  main.kw.no.kw = neg.kw; main.kw.no.pr = neg.pr;
  // patterns starting with a parameter (named ACL "NUM ...") stay reachable under no
  return main;
}
// fix arg offsets: under "no", args[0] is "no" → slice(1) above restores original indexes
TABLES.config_sw = mkCfg([...CFG_COMMON, ...CFG_SW, ...CFG_SW_ACL()]);
TABLES.config_rt = mkCfg([...CFG_COMMON, ...CFG_RT]);
TABLES.if_sw = mkCfg(IF_SW); TABLES.range_sw = TABLES.if_sw;
TABLES.if_rt = mkCfg(IF_RT); TABLES.subif_rt = TABLES.if_rt; TABLES.range_rt = TABLES.if_rt;
TABLES.line = mkCfg(LINE_T);
TABLES.vlan = mkCfg(VLAN_T);
TABLES.rip = mkCfg(RIP_T); TABLES.ospf = mkCfg(OSPF_T); TABLES.dhcp = mkCfg(DHCP_T);
TABLES.std = mkCfg(nacl(false)); TABLES.ext = mkCfg(nacl(true));
for (const k of ['if_sw', 'if_rt', 'line', 'vlan', 'rip', 'ospf', 'dhcp', 'std', 'ext']) {
  const T = TABLES[k];
  T.kw.exit = { kw: {}, pr: [], word: 'exit', end: true, fn: t => setMode(t, 'config') };
  T.kw.end = { kw: {}, pr: [], word: 'end', end: true, fn: t => setMode(t, 'priv') };
}
/* ---------- show commands (IOS-formatted text) ---------- */
const fakeHash = (s, salt) => { let h = 2166136261; for (const c of salt + s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } const A = './0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'; let o = ''; for (let i = 0; i < 22; i++) { o += A[(h >>> 0) % 64]; h = Math.imul(h ^ (h >>> 13), 2246822519) + i; } return '$1$' + salt + '$' + o; };
const type7 = s => { const k = 'dsfd;kfoA,.iyewrkldJKDHSUBsgvca69834ncxv9873254k;fg87'; let o = '08'; for (let i = 0; i < s.length; i++) o += (s.charCodeAt(i) ^ k.charCodeAt((8 + i) % k.length)).toString(16).toUpperCase().padStart(2, '0'); return o; };
const pw = (c, s) => c.servicePE ? '7 ' + type7(s) : s;
const shortIf = n => n;
const portNum = (d, p) => p.startsWith('Po') ? 26 + +p.slice(2) : d.ports.indexOf(p) + 1;
const vrange = list => { if (!list) return '1-1005'; if (!list.length) return 'none'; const s = [...list].sort((a, b) => a - b); const out = []; let a = s[0], b = s[0]; for (const x of s.slice(1)) { if (x === b + 1) b = x; else { out.push(a === b ? a : a + '-' + b); a = b = x; } } out.push(a === b ? a : a + '-' + b); return out.join(','); };

function ifStatus(st, d, n) {
  if (isSw(d)) {
    if (n.startsWith('Vlan')) { const s = st.svi[d.id + n] || { status: 'down', proto: 'down' }; return [s.status, s.proto]; }
    const ps = st.portStatus[d.id + n];
    return ps === 'connected' ? ['up', 'up'] : ps === 'disabled' ? ['administratively down', 'down'] : ['down', 'down'];
  }
  const c = d.cfg.ifs[n]; if (!c) return ['down', 'down'];
  if (n.startsWith('Lo')) return c.shutdown ? ['administratively down', 'down'] : ['up', 'up'];
  const ph = c.parent || n, pc = d.cfg.ifs[ph];
  if (c.shutdown || pc.shutdown) return ['administratively down', 'down'];
  const l = linkAt(d, ph); return l && st.up[l.id] ? ['up', 'up'] : ['down', 'down'];
}

function runningConfig(d, cfg) {
  cfg = cfg || d.cfg; const c = cfg; const o = [];
  const sw = isSw(d);
  o.push('!', sw ? 'version 15.0' : 'version 15.1', 'no service timestamps log datetime msec', 'no service timestamps debug datetime msec', (c.servicePE ? '' : 'no ') + 'service password-encryption', '!', 'hostname ' + c.hostname, '!');
  if (c.loginBlock) o.push(`login block-for ${c.loginBlock[0]} attempts ${c.loginBlock[1]} within ${c.loginBlock[2]}`, '!');
  if (c.enableSecret) o.push('enable secret 5 ' + fakeHash(c.enableSecret, 'mERr'));
  if (c.enablePassword) o.push('enable password ' + pw(c, c.enablePassword));
  o.push('!', '!', '!');
  if (!sw) {
    for (const [a, b] of c.dhcp.excl) o.push('ip dhcp excluded-address ' + a + (b ? ' ' + b : ''));
    if (c.dhcp.excl.length) o.push('!');
    for (const p of Object.values(c.dhcp.pools)) { o.push('ip dhcp pool ' + p.name); if (p.net) o.push(' network ' + p.net + ' ' + p.mask); if (p.router) o.push(' default-router ' + p.router); if (p.dns) o.push(' dns-server ' + p.dns); if (p.domain) o.push(' domain-name ' + p.domain); o.push('!'); }
    o.push('!', '!');
  }
  if (c.noLookup) o.push('no ip domain-lookup');
  if (c.domain) o.push('ip domain-name ' + c.domain);
  if (!sw) o.push('no ip cef', c.v6routing ? 'ipv6 unicast-routing' : 'no ipv6 cef', '!', c.v6routing ? 'no ipv6 cef' : '!');
  if (c.minLen) o.push('security passwords min-length ' + c.minLen);
  for (const [u, x] of Object.entries(c.users)) o.push('username ' + u + (x.priv > 1 ? ' privilege ' + x.priv : '') + (x.secret ? ' secret 5 ' + fakeHash(x.pw, 'mERr') : ' password ' + pw(c, x.pw)));
  o.push('!');
  if (!sw) o.push('!', 'license udi pid CISCO2911/K9 sn FTX1524' + d.mac.slice(-4).toUpperCase(), '!', '!');
  if (c.sshVer === 2) o.push('ip ssh version 2');
  if (c.rsa) o.push('!');
  o.push('spanning-tree mode ' + (sw ? c.stp.mode : 'pvst'));
  if (sw) { o.push('spanning-tree extend system-id'); for (const [v, p] of Object.entries(c.stp.prio)) o.push(`spanning-tree vlan ${v} priority ${p}`); for (const v of c.stp.off || []) o.push('no spanning-tree vlan ' + v); }
  o.push('!');
  if (sw) {
    for (const [po] of Object.entries(c.pcs)) if (d.ports.some(p => c.ifs[p].cg && 'Po' + c.ifs[p].cg.id === po)) {
      const m = c.ifs[d.ports.find(p => c.ifs[p].cg && 'Po' + c.ifs[p].cg.id === po)];
      o.push('interface ' + longIf(po)); swPortLines(m, o, true); o.push('!');
    }
    for (const p of d.ports) { const x = c.ifs[p]; o.push('interface ' + longIf(p)); swPortLines(x, o); o.push('!'); }
    for (const [n, s] of Object.entries(c.svis).sort((a, b) => +a[0].slice(4) - +b[0].slice(4))) { o.push('interface ' + n); if (s.desc) o.push(' description ' + s.desc); o.push(s.ip ? ' ip address ' + s.ip + ' ' + s.mask : ' no ip address'); if (s.shutdown) o.push(' shutdown'); o.push('!'); }
    if (c.defGw) o.push('ip default-gateway ' + c.defGw);
  } else {
    const names = Object.keys(c.ifs).sort((a, b) => { const k = n => (n.startsWith('Lo') ? '0' : '1') + n.replace(/\d+/g, m => m.padStart(3, '0')); return k(a) < k(b) ? -1 : 1; });
    for (const n of names) {
      const x = c.ifs[n]; o.push('interface ' + longIf(n));
      if (x.desc) o.push(' description ' + x.desc);
      if (x.dot1q) o.push(' encapsulation dot1Q ' + x.dot1q + (x.dot1qNative ? ' native' : ''));
      o.push(x.ip ? ' ip address ' + x.ip + ' ' + x.mask : ' no ip address');
      if (x.helper) o.push(' ip helper-address ' + x.helper);
      if (x.aclIn) o.push(' ip access-group ' + x.aclIn + ' in');
      if (x.aclOut) o.push(' ip access-group ' + x.aclOut + ' out');
      if (x.natIn) o.push(' ip nat inside');
      if (x.natOut) o.push(' ip nat outside');
      if (x.ospfCost) o.push(' ip ospf cost ' + x.ospfCost);
      if (x.ll) o.push(' ipv6 address ' + v6str(x.ll) + ' link-local');
      for (const a of x.v6) o.push(' ipv6 address ' + (a.eui ? v6str(v6net(a.w, 64)) + '/' + a.pl + ' eui-64' : v6str(a.w) + '/' + a.pl));
      if (x.v6en) o.push(' ipv6 enable');
      if (!x.parent && !n.startsWith('Lo')) o.push(' duplex auto', ' speed auto');
      if (x.shutdown) o.push(' shutdown');
      o.push('!');
    }
    o.push('interface Vlan1', ' no ip address', ' shutdown', '!');
    if (c.ospf) { const O = c.ospf; o.push('router ospf ' + O.pid); if (O.rid) o.push(' router-id ' + O.rid); o.push(' log-adjacency-changes'); if (O.passiveDefault) { o.push(' passive-interface default'); for (const i of O.noPassive) o.push(' no passive-interface ' + longIf(i)); } for (const i of O.passive) o.push(' passive-interface ' + longIf(i)); for (const nw of O.nets) o.push(` network ${nw.addr} ${nw.wild} area ${nw.area}`); if (O.defOrig) o.push(' default-information originate' + (O.defAlways ? ' always' : '')); o.push('!'); }
    if (c.rip) { const R = c.rip; o.push('router rip'); if (R.version) o.push(' version ' + R.version); for (const i of R.passive) o.push(' passive-interface ' + longIf(i)); for (const nw of R.nets) o.push(' network ' + nw); if (R.defOrig) o.push(' default-information originate'); if (!R.autoSum) o.push(' no auto-summary'); o.push('!'); }
    for (const [k, p] of Object.entries(c.nat.pools || {})) o.push(`ip nat pool ${k} ${p.start} ${p.end} netmask ${p.mask}`);
    for (const r of c.nat.dyn) o.push(`ip nat inside source list ${r.acl} ${r.iface ? 'interface ' + longIf(r.iface) : 'pool ' + r.pool}${r.overload ? ' overload' : ''}`);
    for (const s of c.nat.static) o.push(`ip nat inside source static ${s.local} ${s.global}`);
    o.push('ip classless');
    for (const r of c.routes) o.push(`ip route ${r.net} ${r.mask} ${r.ifn ? longIf(r.ifn) + (r.nh ? ' ' + r.nh : '') : r.nh}${r.ad > 1 ? ' ' + r.ad : ''}`);
    o.push('!', 'ip flow-export version 9', '!');
    for (const r of c.v6routes) o.push(`ipv6 route ${v6str(r.net)}/${r.pfx} ${r.ifn ? longIf(r.ifn) + (r.nh ? ' ' + v6str(r.nh) : '') : v6str(r.nh)}`);
    const numAcl = Object.entries(c.acls).filter(([k, a]) => !a.named);
    for (const [k, a] of numAcl) for (const e of a.entries) o.push(`access-list ${k} ${aceText(e, a.type === 'ext').replace(', wildcard bits', '')}`);
    if (numAcl.length) o.push('!');
    for (const [k, a] of Object.entries(c.acls).filter(([k, a]) => a.named)) { o.push(`ip access-list ${a.type === 'ext' ? 'extended' : 'standard'} ${k}`); for (const e of a.entries) o.push(' ' + aceText(e, a.type === 'ext').replace(', wildcard bits', '')); o.push('!'); }
  }
  o.push('!');
  if (c.banner) o.push('banner motd ^C' + c.banner + '^C', '!');
  o.push('!', '!', 'line con 0');
  if (c.con.password) o.push(' password ' + pw(c, c.con.password));
  if (c.con.execTimeout && (c.con.execTimeout[0] !== 10 || c.con.execTimeout[1])) o.push(' exec-timeout ' + c.con.execTimeout.join(' '));
  if (c.con.logSync) o.push(' logging synchronous');
  if (c.con.login) o.push(c.con.login === 'local' ? ' login local' : ' login');
  o.push('!');
  if (!sw) o.push('line aux 0', '!');
  const v = c.vty;
  const vtyLines = () => { const L2 = []; if (v.accessClass) L2.push(' access-class ' + v.accessClass + ' in'); if (v.execTimeout && (v.execTimeout[0] !== 10 || v.execTimeout[1])) L2.push(' exec-timeout ' + v.execTimeout.join(' ')); if (v.password) L2.push(' password ' + pw(c, v.password)); if (v.logSync) L2.push(' logging synchronous'); L2.push(v.login === 'local' ? ' login local' : v.login === false || v.login === null && false ? '' : v.login ? ' login' : ' login'); if (v.transport && v.transport !== 'all') L2.push(' transport input ' + v.transport); return L2.filter(Boolean); };
  o.push('line vty 0 4', ...vtyLines());
  if (sw) o.push('line vty 5 15', ...vtyLines());
  o.push('!', '!', '!', 'end');
  return o.join('\n');
}
function swPortLines(x, o, po) {
  if (x.desc && !po) o.push(' description ' + x.desc);
  if (x.access !== 1) o.push(' switchport access vlan ' + x.access);
  if (x.native !== 1) o.push(' switchport trunk native vlan ' + x.native);
  if (x.allowed) o.push(' switchport trunk allowed vlan ' + vrange(x.allowed));
  if (x.mode === 'access') o.push(' switchport mode access'); else if (x.mode === 'trunk') o.push(' switchport mode trunk'); else if (x.mode === 'dyn-desirable') o.push(' switchport mode dynamic desirable');
  if (x.noneg) o.push(' switchport nonegotiate');
  if (po) return;
  if (x.ps) { if (x.ps.on) o.push(' switchport port-security'); if (x.ps.max !== 1) o.push(' switchport port-security maximum ' + x.ps.max); if (x.ps.sticky) o.push(' switchport port-security mac-address sticky'); for (const m of x.ps.macs) if (m.sticky) o.push(' switchport port-security mac-address sticky ' + m.mac); else if (m.static) o.push(' switchport port-security mac-address ' + m.mac); if (x.ps.violation !== 'shutdown') o.push(' switchport port-security violation ' + x.ps.violation); }
  if (x.cg) o.push(` channel-group ${x.cg.id} mode ${x.cg.pmode || x.cg.mode}`);
  if (x.portfast) o.push(' spanning-tree portfast');
  if (x.bpduguard) o.push(' spanning-tree bpduguard enable');
  if (x.shutdown) o.push(' shutdown');
}

const ROUTE_CODES = `Codes: L - local, C - connected, S - static, R - RIP, M - mobile, B - BGP
       D - EIGRP, EX - EIGRP external, O - OSPF, IA - OSPF inter area
       N1 - OSPF NSSA external type 1, N2 - OSPF NSSA external type 2
       E1 - OSPF external type 1, E2 - OSPF external type 2, E - EGP
       i - IS-IS, L1 - IS-IS level-1, L2 - IS-IS level-2, ia - IS-IS inter area
       * - candidate default, U - per-user static route, o - ODR
       P - periodic downloaded static route
`;
const age = () => { const s = 5 + Math.floor(Math.random() * 25); return '00:00:' + String(s).padStart(2, '0'); };
function showIpRoute(d, filter) {
  const st = compute(); let R = (st.rtab[d.id] || []).slice();
  if (filter) R = R.filter(r => r.code.startsWith(filter));
  const o = [ROUTE_CODES];
  const def = R.find(r => r.pfx === 0);
  o.push(def ? `Gateway of last resort is ${def.nh !== null ? n2ip(def.nh) : '0.0.0.0'} to network 0.0.0.0\n` : 'Gateway of last resort is not set\n');
  const groups = {};
  for (const r of R) { const cm = mask2pfx(classfulMask(n2ip(r.net))); const key = r.pfx === 0 ? 'z' : n2ip((r.net & pfx2mask(cm)) >>> 0) + '/' + cm; (groups[key] = groups[key] || []).push(r); }
  const line = (r, ind) => {
    const code = (r.code + (r.code === 'S' && r.pfx === 0 ? '*' : '')).replace('S**', 'S*');
    const head = ind ? pd(code, 9) : pd(code, 6);
    const dst = n2ip(r.net) + '/' + r.pfx;
    if (r.code === 'C' || r.code === 'L') return head + dst + ' is directly connected, ' + longIf(r.ifn);
    if ((r.code === 'S' || r.code === 'S*') && r.nh === null) return head + dst + ' is directly connected, ' + longIf(r.ifn);
    if (r.code === 'S' || r.code === 'S*') return head + dst + ` [${r.ad}/0] via ${n2ip(r.nh)}`;
    return head + dst + ` [${r.ad}/${r.metric}] via ${n2ip(r.nh)}, ${age()}, ${longIf(r.ifn)}`;
  };
  const keys = Object.keys(groups).sort((a, b) => a === 'z' ? 1 : b === 'z' ? -1 : ip2n(a.split('/')[0]) - ip2n(b.split('/')[0]));
  for (const k of keys) {
    const g = groups[k].sort((a, b) => a.net - b.net || a.pfx - b.pfx || (a.code === 'C' ? -1 : 1));
    if (k === 'z') { g.forEach(r => o.push(line(r, false))); continue; }
    const cm = +k.split('/')[1];
    if (g.length === 1 && g[0].pfx === cm) { o.push(line(g[0], false)); continue; }
    const masks = new Set(g.map(r => r.pfx));
    o.push(masks.size > 1 ? `      ${k} is variably subnetted, ${g.length} subnets, ${masks.size} masks` : `      ${k.split('/')[0]}/${[...masks][0]} is subnetted, ${g.length} subnets`);
    g.forEach(r => o.push(line(r, true)));
  }
  return o.join('\n');
}

function showSTP(d, vf) {
  const st = compute(); const o = [];
  const vlans = Object.keys(d.cfg.vlans).map(Number).filter(v => v < 1002 && (!vf || v === vf)).sort((a, b) => a - b);
  for (const v of vlans) {
    const S = st.stp[v]; if (!S || !S.nodes.includes(d.id)) continue;
    // active ports in this vlan on this switch
    const ports = [];
    for (const p of d.ports) {
      if (st.portStatus[d.id + p] !== 'connected') continue;
      const cg = d.cfg.ifs[p].cg; if (cg && st.ec[d.id]['Po' + cg.id] && st.ec[d.id]['Po' + cg.id].members[p] === 'P') { const po = 'Po' + cg.id; if (!ports.includes(po)) ports.push(po); continue; }
      const mode = st.mode[d.id + p] || swMode(d, p), c = d.cfg.ifs[p];
      if (mode === 'access' ? c.access === v : allowedHas(c, v)) ports.push(p);
    }
    if (!ports.length && !((S.rootOf && S.rootOf[d.id]) === d.id)) continue;
    const myRoot = (S.rootOf && S.rootOf[d.id]) || S.root; const me = S.bid[d.id], rt = S.bid[myRoot], rp = Object.entries(S.ports[d.id] || {}).find(([p, x]) => x.role === 'Root');
    o.push('VLAN' + String(v).padStart(4, '0'), '  Spanning tree enabled protocol ' + (d.cfg.stp.mode === 'rapid-pvst' ? 'rstp' : 'ieee'));
    o.push(`  Root ID    Priority    ${rt.prio}`, `             Address     ${rt.mac.toUpperCase()}`);
    if (myRoot === d.id || !rp) o.push('             This bridge is the root'); else o.push(`             Cost        ${S.cost[d.id]}`, `             Port        ${portNum(d, rp[0])}(${longIf(rp[0])})`);
    o.push('             Hello Time  2 sec  Max Age 20 sec  Forward Delay 15 sec', '');
    o.push(`  Bridge ID  Priority    ${me.prio}  (priority ${me.prio - v} sys-id-ext ${v})`, `             Address     ${d.mac.toUpperCase()}`, '             Hello Time  2 sec  Max Age 20 sec  Forward Delay 15 sec', '             Aging Time  20', '');
    o.push('Interface        Role Sts Cost      Prio.Nbr Type', '---------------- ---- --- --------- -------- --------------------------------');
    for (const p of ports) { const r = (S.ports[d.id] || {})[p] || { role: 'Desg', state: 'FWD', cost: pcCost(p) }; o.push(pd(p, 16) + ' ' + pd(r.role, 4) + ' ' + pd(r.state, 3) + ' ' + pd(r.cost, 9) + ' ' + pd('128.' + portNum(d, p), 8) + ' ' + (d.cfg.ifs[p] && d.cfg.ifs[p].portfast ? 'P2p Edge' : 'P2p')); }
    o.push('');
  }
  if (!o.length) return vf ? `Spanning tree instance(s) for vlan ${vf} does not exist.` : 'No spanning tree instance exists.';
  return o.join('\n');
}

function showVlan(d, brief) {
  const st = compute(); const o = [];
  o.push('', 'VLAN Name                             Status    Ports', '---- -------------------------------- --------- -------------------------------');
  const vl = { ...d.cfg.vlans, 1002: { name: 'fddi-default', st: 'act/unsup' }, 1003: { name: 'token-ring-default', st: 'act/unsup' }, 1004: { name: 'fddinet-default', st: 'act/unsup' }, 1005: { name: 'trnet-default', st: 'act/unsup' } };
  for (const v of Object.keys(vl).map(Number).sort((a, b) => a - b)) {
    const ports = d.ports.filter(p => { const c = d.cfg.ifs[p]; if (c.cg) return false; const m = st.mode[d.id + p] || (c.mode === 'trunk' ? 'trunk' : (c.mode === 'access' ? 'access' : swMode(d, p))); return m === 'access' && c.access === v; });
    const chunks = []; for (let i = 0; i < ports.length; i += 4) chunks.push(ports.slice(i, i + 4).join(', '));
    o.push(pd(v, 4) + ' ' + pd(vl[v].name, 32) + ' ' + pd(vl[v].st || 'active', 9) + ' ' + (chunks[0] || ''));
    for (const c of chunks.slice(1)) o.push(' '.repeat(48) + c);
  }
  if (!brief) { o.push('', 'VLAN Type  SAID       MTU   Parent RingNo BridgeNo Stp  BrdgMode Trans1 Trans2', '---- ----- ---------- ----- ------ ------ -------- ---- -------- ------ ------'); for (const v of Object.keys(vl).map(Number).sort((a, b) => a - b)) o.push(pd(v, 4) + ' ' + pd(v === 1003 ? 'tr' : v === 1002 || v === 1004 ? 'fddi' : 'enet', 5) + ' ' + pd(100000 + v, 10) + ' 1500  -      -      -        -    -        0      0'); }
  return o.join('\n');
}
function showTrunk(d) {
  const st = compute(); const tr = [];
  const seenPo = new Set();
  for (const p of d.ports) {
    if (st.portStatus[d.id + p] !== 'connected' || (st.mode[d.id + p] || swMode(d, p)) !== 'trunk') continue;
    const cg = d.cfg.ifs[p].cg; let name = p; if (cg) { const e = st.ec[d.id]['Po' + cg.id]; if (e && e.members[p] === 'P') { name = 'Po' + cg.id; if (seenPo.has(name)) continue; seenPo.add(name); } }
    tr.push([name, d.cfg.ifs[p]]);
  }
  if (!tr.length) return '';
  const o = ['Port        Mode         Encapsulation  Status        Native vlan'];
  for (const [p, c] of tr) o.push(pd(p, 11) + ' ' + pd(c.mode === 'trunk' ? 'on' : c.mode === 'dyn-desirable' ? 'desirable' : 'auto', 12) + ' ' + pd('802.1q', 14) + ' ' + pd('trunking', 13) + ' ' + c.native);
  o.push('', 'Port        Vlans allowed on trunk'); for (const [p, c] of tr) o.push(pd(p, 11) + ' ' + vrange(c.allowed));
  const act = c => Object.keys(d.cfg.vlans).map(Number).filter(v => v < 1002 && allowedHas(c, v));
  o.push('', 'Port        Vlans allowed and active in management domain'); for (const [p, c] of tr) o.push(pd(p, 11) + ' ' + vrange(act(c)));
  o.push('', 'Port        Vlans in spanning tree forwarding state and not pruned');
  for (const [p, c] of tr) o.push(pd(p, 11) + ' ' + (vrange(act(c).filter(v => { const s = st.stp[v]; const r = s && s.ports[d.id] && s.ports[d.id][p]; return !r || r.state === 'FWD'; })) || 'none'));
  return o.join('\n');
}
function showMac(d, ty, ifn) {
  const o = ['          Mac Address Table', '-------------------------------------------', '', 'Vlan    Mac Address       Type        Ports', '----    -----------       --------    -----', ''];
  const rows = [];
  for (const p of d.ports) { const c = d.cfg.ifs[p]; if (c.ps) for (const m of c.ps.macs) rows.push([m.vlan || c.access, m.mac, 'STATIC', p]); }
  for (const [k, p] of Object.entries(d.rt.mac)) { const [v, m] = k.split('|'); if (!rows.some(r => r[1] === m && r[0] == v)) rows.push([+v, m, 'DYNAMIC', p]); }
  rows.sort((a, b) => a[0] - b[0] || (a[1] < b[1] ? -1 : 1));
  for (const r of rows.filter(r => (!ty || r[2] === ty) && (!ifn || r[3] === ifn))) o.push(padL(r[0], 4) + '    ' + pd(r[1], 17) + ' ' + pd(r[2], 11) + ' ' + r[3]);
  return o.join('\n');
}
function showEC(d) {
  const st = compute(); const E = st.ec[d.id] || {};
  const o = ['Flags:  D - down        P - in port-channel', '        I - stand-alone s - suspended', '        H - Hot-standby (LACP only)', '        R - Layer3      S - Layer2', '        U - in use      f - failed to allocate aggregator', '        u - unsuitable for bundling', '        w - waiting to be aggregated', '        d - default port', '', '', `Number of channel-groups in use: ${Object.keys(E).length}`, `Number of aggregators:           ${Object.keys(E).length}`, '', 'Group  Port-channel  Protocol    Ports', '------+-------------+-----------+----------------------------------------------'];
  for (const [po, e] of Object.entries(E)) {
    const first = d.cfg.ifs[Object.keys(e.members)[0]].cg; const pm = first.pmode || first.mode;
    const proto = pm === 'on' ? '-' : pm === 'desirable' || pm === 'auto' ? 'PAgP' : 'LACP';
    o.push(pd(e.id, 6) + ' ' + pd(po + '(S' + (e.up ? 'U' : 'D') + ')', 13) + ' ' + padL(proto, 8) + '    ' + Object.entries(e.members).map(([p, f]) => p + '(' + f + ')').join(' ') + ' ');
  }
  return o.join('\n');
}
function showPS(d, ifn) {
  const ps = d.ports.filter(p => d.cfg.ifs[p].ps && d.cfg.ifs[p].ps.on);
  if (ifn) {
    const c = d.cfg.ifs[ifn]; if (!c) return '% Invalid interface';
    const p = c.ps || { on: false, max: 1, macs: [], violation: 'shutdown', viol: 0 };
    return [`Port Security              : ${p.on ? 'Enabled' : 'Disabled'}`, `Port Status                : ${!p.on ? 'Secure-down' : c.errdis ? 'Secure-shutdown' : compute().portStatus[d.id + ifn] === 'connected' ? 'Secure-up' : 'Secure-down'}`, `Violation Mode             : ${p.violation[0].toUpperCase() + p.violation.slice(1)}`, 'Aging Time                 : 0 mins', 'Aging Type                 : Absolute', 'SecureStatic Address Aging : Disabled', `Maximum MAC Addresses      : ${p.max}`, `Total MAC Addresses        : ${p.macs.length}`, `Configured MAC Addresses   : ${p.macs.filter(m => m.static).length}`, `Sticky MAC Addresses       : ${p.macs.filter(m => m.sticky).length}`, `Last Source Address:Vlan   : ${p.last || (p.macs.length ? p.macs[p.macs.length - 1].mac + ':' + c.access : '0000.0000.0000:0')}`, `Security Violation Count   : ${p.viol || 0}`].join('\n');
  }
  const o = ['Secure Port MaxSecureAddr CurrentAddr SecurityViolation Security Action', '               (Count)       (Count)        (Count)', '--------------------------------------------------------------------'];
  for (const p of ps) { const x = d.cfg.ifs[p].ps; o.push(padL(p, 13) + padL(x.max, 9) + padL(x.macs.length, 11) + padL(x.viol || 0, 18) + '         ' + x.violation[0].toUpperCase() + x.violation.slice(1)); }
  o.push('----------------------------------------------------------------------');
  return o.join('\n');
}
function showPSAddr(d) {
  const o = ['               Secure Mac Address Table', '-----------------------------------------------------------------------------', 'Vlan    Mac Address       Type                          Ports   Remaining Age', '                                                                   (mins)', '----    -----------       ----                          -----   -------------'];
  let n = 0;
  for (const p of d.ports) { const c = d.cfg.ifs[p]; if (c.ps) for (const m of c.ps.macs) { n++; o.push(padL(m.vlan || c.access, 4) + '    ' + pd(m.mac, 17) + ' ' + pd(m.sticky ? 'SecureSticky' : m.static ? 'SecureConfigured' : 'SecureDynamic', 29) + ' ' + pd(p, 7) + '     -'); } }
  o.push('-----------------------------------------------------------------------------', `Total Addresses in System (excluding one mac per port)     : ${Math.max(0, n - d.ports.filter(p => d.cfg.ifs[p].ps && d.cfg.ifs[p].ps.macs.length).length)}`, 'Max Addresses limit in System (excluding one mac per port) : 1024');
  return o.join('\n');
}
function showIpIntBrief(d) {
  const st = compute(); const o = ['Interface              IP-Address      OK? Method Status                Protocol '];
  const names = isSw(d) ? [...d.ports, ...Object.keys(d.cfg.svis).sort((a, b) => +a.slice(4) - +b.slice(4))] : Object.keys(d.cfg.ifs).sort((a, b) => (a.startsWith('Lo') - b.startsWith('Lo')) || (a < b ? -1 : 1));
  for (const n of names) {
    const c = isSw(d) ? (n.startsWith('Vlan') ? d.cfg.svis[n] : {}) : d.cfg.ifs[n];
    const [s, p] = ifStatus(st, d, n);
    o.push(pd(longIf(n), 22) + ' ' + pd(c.ip || 'unassigned', 15) + ' YES ' + pd(c.ip ? 'manual' : 'unset', 6) + ' ' + pd(s, 21) + ' ' + p + ' ');
  }
  if (isRt(d)) o.push(pd('Vlan1', 22) + ' ' + pd('unassigned', 15) + ' YES unset  administratively down down ');
  return o.join('\n');
}
function showIntStatus(d) {
  const st = compute(); const o = ['Port      Name               Status       Vlan       Duplex  Speed Type'];
  for (const p of d.ports) { const c = d.cfg.ifs[p]; const m = st.mode[d.id + p] || (c.mode === 'trunk' ? 'trunk' : 'access'); o.push(pd(p, 9) + ' ' + pd(c.desc.slice(0, 18), 18) + ' ' + pd(st.portStatus[d.id + p], 12) + ' ' + pd(m === 'trunk' ? 'trunk' : c.access, 10) + ' ' + pd('auto', 7) + ' ' + pd('auto', 5) + ' ' + (p.startsWith('Gi') ? '10/100/1000BaseTX' : '10/100BaseTX')); }
  return o.join('\n');
}
function showInterfaces(d, only) {
  const st = compute(); const o = [];
  const names = only ? [only] : isSw(d) ? [...d.ports, ...Object.keys(d.cfg.svis)] : Object.keys(d.cfg.ifs);
  for (const n of names) {
    const c = isSw(d) ? (n.startsWith('Vlan') ? d.cfg.svis[n] : d.cfg.ifs[n]) : d.cfg.ifs[n];
    if (!c) return '% Invalid input detected.';
    let [s, p] = ifStatus(st, d, n);
    const why = isSw(d) && !n.startsWith('Vlan') ? (st.portStatus[d.id + n] === 'err-disabled' ? ' (err-disabled)' : st.portStatus[d.id + n] === 'disabled' ? ' (disabled)' : st.portStatus[d.id + n] === 'connected' ? ' (connected)' : ' (notconnect)') : '';
    const mac = n.startsWith('Vlan') || n.startsWith('Lo') ? d.mac : d.pmac[c.parent || n] || d.mac;
    o.push(`${longIf(n)} is ${s}, line protocol is ${p}${why}`);
    o.push(`  Hardware is ${n.startsWith('Lo') ? 'Loopback' : n.startsWith('Vlan') ? 'CPU Interface' : n.startsWith('Gi') && isRt(d) ? 'CN Gigabit Ethernet' : 'Lance'}, address is ${mac} (bia ${mac})`);
    if (c.desc) o.push('  Description: ' + c.desc);
    if (c.ip) o.push(`  Internet address is ${c.ip}/${mask2pfx(c.mask)}`);
    const bw = n.startsWith('Gi') ? 1000000 : n.startsWith('Lo') ? 8000000 : 100000;
    o.push(`  MTU 1500 bytes, BW ${bw} Kbit, DLY ${n.startsWith('Gi') ? 10 : 100} usec,`, '     reliability 255/255, txload 1/255, rxload 1/255');
    if (c.dot1q) o.push(`  Encapsulation 802.1Q Virtual LAN, Vlan ID  ${c.dot1q}`); else o.push('  Encapsulation ARPA, loopback not set');
    if (!n.startsWith('Lo') && !n.startsWith('Vlan') && !c.parent) o.push('  Keepalive set (10 sec)', `  Full-duplex, ${n.startsWith('Gi') ? '1000Mb/s' : '100Mb/s'}, media type is RJ45`, '  ARP type: ARPA, ARP Timeout 04:00:00', '  Last input 00:00:08, output 00:00:05, output hang never', '  Last clearing of "show interface" counters never', '  Input queue: 0/75/0/0 (size/max/drops/flushes); Total output drops: 0', '  Queueing strategy: fifo', '  Output queue :0/40 (size/max)', '  5 minute input rate 0 bits/sec, 0 packets/sec', '  5 minute output rate 0 bits/sec, 0 packets/sec', `     ${(d.rt.cnt[n] || 0) + 31} packets input, ${((d.rt.cnt[n] || 0) + 31) * 64} bytes, 0 no buffer`, '     Received 0 broadcasts, 0 runts, 0 giants, 0 throttles', '     0 input errors, 0 CRC, 0 frame, 0 overrun, 0 ignored, 0 abort', `     ${(d.rt.cnt[n] || 0) + 27} packets output, ${((d.rt.cnt[n] || 0) + 27) * 64} bytes, 0 underruns`, '     0 output errors, 0 collisions, 1 interface resets');
    o.push('');
  }
  return o.join('\n');
}
function showSwitchport(d, n) {
  const st = compute(); const c = d.cfg.ifs[n]; if (!c) return '% Invalid input detected.';
  const adm = { access: 'static access', trunk: 'trunk', 'dyn-auto': 'dynamic auto', 'dyn-desirable': 'dynamic desirable' }[c.mode];
  const op = st.portStatus[d.id + n] !== 'connected' ? 'down' : (st.mode[d.id + n] || swMode(d, n)) === 'trunk' ? 'trunk' : 'static access';
  const vn = v => d.cfg.vlans[v] ? `${v} (${d.cfg.vlans[v].name})` : `${v} (Inactive)`;
  return [`Name: ${n}`, 'Switchport: Enabled', `Administrative Mode: ${adm}`, `Operational Mode: ${op}`, 'Administrative Trunking Encapsulation: dot1q', `Operational Trunking Encapsulation: ${op === 'trunk' ? 'dot1q' : 'native'}`, `Negotiation of Trunking: ${c.mode === 'access' || c.noneg ? 'Off' : 'On'}`, `Access Mode VLAN: ${vn(c.access)}`, `Trunking Native Mode VLAN: ${vn(c.native)}`, 'Voice VLAN: none', 'Administrative private-vlan host-association: none', 'Administrative private-vlan mapping: none', 'Operational private-vlan: none', `Trunking VLANs Enabled: ${c.allowed ? vrange(c.allowed) : 'All'}`, 'Pruning VLANs Enabled: 2-1001', 'Capture Mode Disabled', 'Capture VLANs Allowed: ALL', 'Protected: false', 'Appliance trust: none'].join('\n');
}
function showIpInt(d, only) {
  const st = compute(); const o = [];
  const names = only ? [only] : isSw(d) ? Object.keys(d.cfg.svis) : Object.keys(d.cfg.ifs);
  for (const n of names) {
    const c = isSw(d) ? d.cfg.svis[n] || d.cfg.ifs[n] : d.cfg.ifs[n]; if (!c) return '% Invalid input detected.';
    const [s, p] = ifStatus(st, d, n);
    o.push(`${longIf(n)} is ${s}, line protocol is ${p}${p === 'up' ? ' (connected)' : ''}`);
    if (!c.ip) { o.push('  Internet protocol processing disabled'); continue; }
    o.push(`  Internet address is ${c.ip}/${mask2pfx(c.mask)}`, '  Broadcast address is 255.255.255.255', '  Address determined by setup command', '  MTU is 1500 bytes', `  Helper address is ${c.helper || 'not set'}`, '  Directed broadcast forwarding is disabled', `  Outgoing access list is ${c.aclOut || 'not set'}`, `  Inbound  access list is ${c.aclIn || 'not set'}`, '  Proxy ARP is enabled', '  Local Proxy ARP is disabled', '  Security level is default', '  Split horizon is enabled', '  ICMP redirects are always sent', '  ICMP unreachables are always sent', '  ICMP mask replies are never sent', '  IP fast switching is disabled', '  IP fast switching on the same interface is disabled', '  IP Flow switching is disabled', '  IP CEF switching is disabled', '  IP Fast switching turbo vector', '  IP multicast fast switching is disabled', '  IP multicast distributed fast switching is disabled', '  Router Discovery is disabled', `  IP output packet accounting is disabled`, `  IP access violation accounting is disabled`, '  TCP/IP header compression is disabled', '  RTP/IP header compression is disabled', '  Probe proxy name replies are disabled', '  Policy routing is disabled', `  Network address translation is ${c.natIn ? 'enabled, interface in domain inside' : c.natOut ? 'enabled, interface in domain outside' : 'disabled'}`, '  BGP Policy Mapping is disabled', '  Input features: MCI Check', '  WCCP Redirect outbound is disabled', '  WCCP Redirect inbound is disabled', '  WCCP Redirect exclude is disabled');
  }
  return o.join('\n');
}
function showProtocols(d) {
  const st = compute(); const o = [];
  if (d.cfg.ospf) {
    const O = d.cfg.ospf, info = st.ospf[d.id];
    o.push(`Routing Protocol is "ospf ${O.pid}"`, '  Outgoing update filter list for all interfaces is not set', '  Incoming update filter list for all interfaces is not set', `  Router ID ${info ? info.rid : '0.0.0.0'}`, `  Number of areas in this router is ${new Set(O.nets.map(n => n.area)).size || 0}. ${new Set(O.nets.map(n => n.area)).size || 0} normal 0 stub 0 nssa`, '  Maximum path: 4', '  Routing for Networks:');
    for (const n of O.nets) o.push(`    ${n.addr} ${n.wild} area ${n.area}`);
    const pas = info ? info.ifs.filter(i => i.passive).map(i => i.e.ifn) : [];
    if (pas.length) { o.push('  Passive Interface(s): '); for (const i of pas) o.push('    ' + longIf(i)); }
    o.push('  Routing Information Sources:  ', '    Gateway         Distance      Last Update ');
    if (info) for (const nb of info.nbrs) o.push('    ' + pd(nb.rid, 15) + ' ' + pd('110', 13) + ' 00:01:12');
    o.push('  Distance: (default is 110)', '');
  }
  if (d.cfg.rip) {
    const R = d.cfg.rip; o.push('Routing Protocol is "rip"', 'Sending updates every 30 seconds, next due in 12 seconds', 'Invalid after 180 seconds, hold down 180, flushed after 240', 'Outgoing update filter list for all interfaces is not set', 'Incoming update filter list for all interfaces is not set', 'Redistributing: rip', `Default version control: send version ${R.version || 1}, receive ${R.version ? 'version ' + R.version : 'any version'}`, '  Interface             Send  Recv  Triggered RIP  Key-chain');
    for (const e of st.eps.filter(e => e.d === d && e.up && e.ip && R.nets.includes(classfulNet(e.ip)) && !R.passive.includes(e.ifn))) o.push('  ' + pd(longIf(e.ifn), 21) + ' ' + pd(R.version || 1, 5) + ' ' + pd(R.version || '2 1', 5));
    o.push(`Automatic network summarization is ${R.autoSum ? '' : 'not '}in effect`, 'Maximum path: 4', 'Routing for Networks:'); for (const n of R.nets) o.push('\t' + n);
    if (R.passive.length) { o.push('Passive Interface(s):'); for (const i of R.passive) o.push('\t' + longIf(i)); }
    o.push('Routing Information Sources:', '\tGateway         Distance      Last Update');
    for (const e of (st.ripEdges || []).filter(e => e.to === d)) o.push('\t' + pd(e.via, 15) + ' ' + pd('120', 13) + ' 00:00:0' + (Math.floor(Math.random() * 9)));
    o.push('Distance: (default is 120)');
  }
  return o.join('\n');
}
function showOspfNbr(d) {
  const st = compute(); const info = st.ospf[d.id]; const o = ['', 'Neighbor ID     Pri   State           Dead Time   Address         Interface'];
  if (info) for (const nb of info.nbrs) o.push(pd(nb.rid, 15) + ' ' + padL(1, 3) + '   ' + pd(nb.state + '/' + (nb.role === 'DROTHER' ? 'DROTHER' : nb.role) + (nb.role === 'DROTHER' && nb.state === 'FULL' ? '' : ''), 15) + ' ' + pd('00:00:3' + Math.floor(Math.random() * 9), 11) + ' ' + pd(nb.addr, 15) + ' ' + longIf(nb.ifn));
  return o.join('\n');
}
function showOspfInt(d, brief) {
  const st = compute(); const info = st.ospf[d.id]; if (!info) return '';
  const o = [];
  if (brief) { o.push('Interface    PID   Area            IP Address/Mask    Cost  State Nbrs F/C'); for (const i of info.ifs) o.push(pd(i.e.ifn, 12) + ' ' + pd(d.cfg.ospf.pid, 5) + ' ' + pd(i.area, 15) + ' ' + pd(i.e.ip + '/' + mask2pfx(i.e.mask), 18) + ' ' + pd(i.cost, 5) + ' ' + pd(i.e.ifn.startsWith('Lo') ? 'LOOP' : i.role || 'DR', 5) + ' ' + info.nbrs.filter(n => n.ifn === i.e.ifn).length + '/' + info.nbrs.filter(n => n.ifn === i.e.ifn && n.state === 'FULL').length); return o.join('\n'); }
  for (const i of info.ifs) {
    o.push(`${longIf(i.e.ifn)} is up, line protocol is up`, `  Internet address is ${i.e.ip}/${mask2pfx(i.e.mask)}, Area ${i.area}`, `  Process ID ${d.cfg.ospf.pid}, Router ID ${info.rid}, Network Type ${i.e.ifn.startsWith('Lo') ? 'LOOPBACK' : 'BROADCAST'}, Cost: ${i.cost}`);
    if (i.e.ifn.startsWith('Lo')) { o.push('  Loopback interface is treated as a stub Host', ''); continue; }
    o.push(`  Transmit Delay is 1 sec, State ${i.role || 'DR'}, Priority 1`, `  Designated Router (ID) ${i.dr ? (i.dr === i.e.ip ? info.rid : (info.nbrs.find(n => n.addr === i.dr) || {}).rid || i.dr) : info.rid}, Interface address ${i.dr || i.e.ip}`);
    if (i.bdr) o.push(`  Backup Designated Router (ID) ${i.bdr === i.e.ip ? info.rid : (info.nbrs.find(n => n.addr === i.bdr) || {}).rid}, Interface address ${i.bdr}`);
    o.push('  Timer intervals configured, Hello 10, Dead 40, Wait 40, Retransmit 5', i.passive ? '    No Hellos (Passive interface)' : '    Hello due in 00:00:05');
    const nb = info.nbrs.filter(n => n.ifn === i.e.ifn);
    o.push(`  Neighbor Count is ${nb.length}, Adjacent neighbor count is ${nb.filter(n => n.state === 'FULL').length}`);
    for (const n of nb.filter(n => n.state === 'FULL')) o.push(`    Adjacent with neighbor ${n.rid}${n.role === 'DR' ? '  (Designated Router)' : n.role === 'BDR' ? '  (Backup Designated Router)' : ''}`);
    o.push('  Suppress hello for 0 neighbor(s)', '');
  }
  return o.join('\n');
}
function showOspf(d) {
  const st = compute(); const info = st.ospf[d.id]; if (!info) return '%OSPF: Router process not running';
  return [` Routing Process "ospf ${d.cfg.ospf.pid}" with ID ${info.rid}`, ' Supports only single TOS(TOS0) routes', ' Supports opaque LSA', ' SPF schedule delay 5 secs, Hold time between two SPFs 10 secs', ' Number of external LSA 0. Checksum Sum 0x000000', ' Number of areas in this router is 1. 1 normal 0 stub 0 nssa', ' External flood list length 0', '    Area BACKBONE(0)', `        Number of interfaces in this area is ${info.ifs.length}`, '        Area has no authentication', '        SPF algorithm executed 3 times'].join('\n');
}
function showDhcpBinding(d) {
  const o = ['IP address       Client-ID/              Lease expiration        Type', '                 Hardware address'];
  for (const [ip, v] of Object.entries(d.rt.leases)) o.push(pd(ip, 16) + ' ' + pd(v.mac.toUpperCase(), 23) + ' ' + pd('--', 23) + ' Automatic');
  return o.join('\n');
}
function showDhcpPool(d) {
  const o = [];
  for (const p of Object.values(d.cfg.dhcp.pools)) {
    o.push('', `Pool ${p.name} :`, ' Utilization mark (high/low)    : 100 / 0', ' Subnet size (first/next)       : 0 / 0 ');
    if (!p.net) { o.push(' Total addresses                : 0'); continue; }
    const tot = 2 ** (32 - mask2pfx(p.mask)) - 2; const leased = Object.keys(d.rt.leases).filter(ip => sameNet(ip, p.net, p.mask)).length;
    let ex = 0; for (const [a, b] of d.cfg.dhcp.excl) if (sameNet(a, p.net, p.mask)) ex += ip2n(b || a) - ip2n(a) + 1;
    o.push(` Total addresses                : ${tot}`, ` Leased addresses               : ${leased}`, ` Excluded addresses             : ${ex}`, ' Pending event                  : none', '', ' 1 subnet is currently in the pool', ' Current index        IP address range                    Leased/Excluded/Total', ` ${pd(n2ip(netOf(p.net, p.mask) + 1), 20)} ${pd(n2ip(netOf(p.net, p.mask) + 1), 16)} - ${pd(n2ip(bcastOf(p.net, p.mask) - 1), 16)}  ${leased}    / ${ex}     / ${tot}`);
  }
  return o.join('\n');
}
function showNat(d) {
  const o = ['Pro  Inside global     Inside local       Outside local      Outside global'];
  const pp = (ip, port, x) => ip + (x.proto === 'icmp' || x.proto === 'tcp' || x.proto === 'udp' ? ':' + port : '');
  for (const x of d.rt.nat) o.push(pd(x.proto, 4) + ' ' + pd(pp(x.ig, x.gport, x), 17) + ' ' + pd(pp(x.il, x.lport, x), 18) + ' ' + pd(pp(x.ol, x.oport, x), 18) + ' ' + pp(x.og, x.oport, x));
  for (const s of d.cfg.nat.static) o.push(pd('---', 4) + ' ' + pd(s.global, 17) + ' ' + pd(s.local, 18) + ' ' + pd('---', 18) + ' ---');
  return o.join('\n');
}
function showNatStats(d) {
  const ins = Object.entries(d.cfg.ifs).filter(([k, c]) => c.natIn).map(([k]) => longIf(k)), out = Object.entries(d.cfg.ifs).filter(([k, c]) => c.natOut).map(([k]) => longIf(k));
  return [`Total translations: ${d.rt.nat.length + d.cfg.nat.static.length} (${d.cfg.nat.static.length} static, ${d.rt.nat.filter(x => !x.stat).length} dynamic, ${d.rt.nat.filter(x => !x.stat).length} extended)`, `Outside Interfaces: ${out.join(' , ')}`, `Inside Interfaces: ${ins.join(' , ')}`, `Hits: ${d.rt.natHits || d.rt.nat.length * 4}  Misses: 0`, 'Expired translations: 0', 'Dynamic mappings:', ...d.cfg.nat.dyn.map(r => `-- Inside Source\naccess-list ${r.acl} ${r.iface ? 'interface ' + longIf(r.iface) : 'pool ' + r.pool} refCount ${d.rt.nat.length}`)].join('\n');
}
function showAcl(d, only) {
  const o = [];
  for (const [k, a] of Object.entries(d.cfg.acls || {})) {
    if (only && k !== only) continue;
    o.push(`${a.type === 'ext' ? 'Extended' : 'Standard'} IP access list ${k}`);
    for (const e of a.entries) if (!e.remark) o.push(`    ${e.seq} ${aceText(e, a.type === 'ext')}${e.hits ? ` (${e.hits} match(es))` : ''}`);
  }
  return o.join('\n');
}
function showArp(d) {
  const st = compute(); const o = ['Protocol  Address          Age (min)  Hardware Addr   Type   Interface'];
  const rows = [];
  for (const e of st.eps.filter(e => e.d === d && e.ip && e.up)) rows.push([e.ip, '-', e.mac, e.ifn]);
  for (const [ip, v] of Object.entries(d.rt.arp)) if (v && ip && !rows.some(r => r[0] === ip)) rows.push([ip, String(Math.floor((Date.now() - v.t) / 60000)), v.mac, v.ifn]);
  rows.sort((a, b) => ip2n(a[0]) - ip2n(b[0]));
  for (const r of rows) o.push('Internet  ' + pd(r[0], 16) + ' ' + padL(r[1], 9) + '   ' + pd(r[2], 15) + ' ARPA   ' + longIf(r[3]));
  return o.join('\n');
}
function showSsh(d) { const c = d.cfg; if (!c.rsa) return 'SSH Disabled - version 1.99\n%Please create RSA keys to enable SSH (and of atleast 768 bits for SSH v2).\nAuthentication timeout: 120 secs; Authentication retries: 3'; return `SSH Enabled - version ${c.sshVer === 2 ? '2.0' : '1.99'}\nAuthentication timeout: 120 secs; Authentication retries: 3`; }
function showV6Brief(d) {
  const st = compute(); const o = [];
  for (const n of Object.keys(d.cfg.ifs)) { const c = d.cfg.ifs[n]; const [s, p] = ifStatus(st, d, n); o.push(pd(longIf(n), 26) + ' [' + (s === 'administratively down' ? 'administratively down' : s) + '/' + p + ']'); if (c.v6.length || c.ll || c.v6en) { o.push('    ' + v6str(c.ll || eui64(d.pmac[c.parent || n] || d.mac))); for (const a of c.v6) o.push('    ' + v6str(a.w)); } else o.push('    unassigned'); }
  o.push(pd('Vlan1', 26) + ' [administratively down/down]', '    unassigned');
  return o.join('\n');
}
function showV6Route(d) {
  const st = compute(); const R = st.rtab6[d.id] || [];
  const o = [`IPv6 Routing Table - ${R.length + 1} entries`, 'Codes: C - Connected, L - Local, S - Static, R - RIP, B - BGP', '       U - Per-user Static route, M - MIPv6', '       I1 - ISIS L1, I2 - ISIS L2, IA - ISIS interarea, IS - ISIS summary', '       ND - ND Default, NDp - ND Prefix, DCE - Destination, NDr - Redirect', '       O - OSPF intra, OI - OSPF inter, OE1 - OSPF ext 1, OE2 - OSPF ext 2', '       ON1 - OSPF NSSA ext 1, ON2 - OSPF NSSA ext 2', '       D - EIGRP, EX - EIGRP external'];
  for (const r of R) { o.push(pd(r.code, 3) + ' ' + v6str(r.net) + '/' + r.pfx + ` [${r.ad}/0]`); o.push('     via ' + (r.code === 'C' ? longIf(r.ifn) + ', directly connected' : r.code === 'L' ? longIf(r.ifn) + ', receive' : (r.nh ? v6str(r.nh) + (r.ifn && isLinkLocal(r.nh) ? ', ' + longIf(r.ifn) : '') : longIf(r.ifn) + ', directly connected'))); }
  o.push('L   FF00::/8 [0/0]', '     via Null0, receive');
  return o.join('\n');
}
function showV6Nbr(d) { const o = ['IPv6 Address                              Age Link-layer Addr State Interface']; for (const [ip, v] of Object.entries(d.rt.nd)) o.push(pd(ip, 41) + ' ' + padL(0, 3) + ' ' + pd(v.mac, 15) + ' ' + pd('REACH', 5) + ' ' + v.ifn); return o.join('\n'); }
function showCdp(d) {
  const o = ['Capability Codes: R - Router, T - Trans Bridge, B - Source Route Bridge', '                  S - Switch, H - Host, I - IGMP, r - Repeater, P - Phone', 'Device ID    Local Intrfce   Holdtme    Capability   Platform    Port ID'];
  for (const p of d.ports) { const pr = peerOf(d, p); if (!pr || isHost(pr.dev) || !compute().up[pr.link.id]) continue; o.push(pd(pr.dev.cfg.hostname, 12) + ' ' + pd(p.replace(/^(\w\w)/, '$1 '), 15) + ' ' + pd(160, 10) + ' ' + pd(isRt(pr.dev) ? 'R' : 'S', 12) + ' ' + pd(isRt(pr.dev) ? 'C2900' : '2960', 11) + ' ' + pr.port.replace(/^(\w\w)/, '$1 ')); }
  return o.join('\n');
}
function showVersion(d) {
  if (isRt(d)) return `Cisco IOS Software, C2900 Software (C2900-UNIVERSALK9-M), Version 15.1(4)M4, RELEASE SOFTWARE (fc2)\nTechnical Support: http://www.cisco.com/techsupport\nCopyright (c) 1986-2012 by Cisco Systems, Inc.\n\nROM: System Bootstrap, Version 15.1(4)M4, RELEASE SOFTWARE (fc1)\n\n${d.cfg.hostname} uptime is 12 minutes\nSystem image file is "flash0:c2900-universalk9-mz.SPA.151-1.M4.bin"\n\nCisco CISCO2911/K9 (revision 1.0) with 491520K/32768K bytes of memory.\n3 Gigabit Ethernet interfaces\n255K bytes of non-volatile configuration memory.\n249856K bytes of ATA System CompactFlash 0 (Read/Write)\n\nConfiguration register is 0x2102`;
  return `Cisco IOS Software, C2960 Software (C2960-LANBASEK9-M), Version 15.0(2)SE4, RELEASE SOFTWARE (fc1)\nTechnical Support: http://www.cisco.com/techsupport\nCopyright (c) 1986-2013 by Cisco Systems, Inc.\n\nROM: Bootstrap program is C2960 boot loader\n\n${d.cfg.hostname} uptime is 12 minutes\nSystem image file is "flash:c2960-lanbasek9-mz.150-2.SE4.bin"\n\ncisco WS-C2960-24TT-L (PowerPC405) processor (revision B0) with 65536K bytes of memory.\n24 FastEthernet interfaces\n2 Gigabit Ethernet interfaces\n64K bytes of flash-simulated non-volatile configuration memory.\nBase ethernet MAC Address       : ${macColon(d.mac)}\nModel number                    : WS-C2960-24TT-L\n\nConfiguration register is 0xF`;
}

const SHOW = buildTrie([
  ['running-config', t => 'Building configuration...\n\n' + (s => `Current configuration : ${s.length} bytes\n` + s)(runningConfig(t.d))],
  ['running-config interface IFACE', (t, a) => { const full = runningConfig(t.d).split('\n!\n').find(b => b.startsWith('interface ' + longIf(a[2]) + '\n') || b === 'interface ' + longIf(a[2])); return full ? 'Building configuration...\n\nCurrent configuration : ' + full.length + ' bytes\n!\n' + full + '\nend' : '% Invalid input detected.'; }],
  ['startup-config', t => t.d.saved ? `Using ${runningConfig(t.d, t.d.saved).length} bytes\n` + runningConfig(t.d, t.d.saved) : 'startup-config is not present'],
  ['version', t => showVersion(t.d)],
  ['ip interface brief', t => showIpIntBrief(t.d)],
  ['ip interface', t => showIpInt(t.d)],
  ['ip interface IFACE', (t, a) => showIpInt(t.d, a[2])],
  ['interfaces', t => showInterfaces(t.d)],
  ['interfaces IFACE', (t, a) => showInterfaces(t.d, a[1])],
  ['interfaces status', t => isSw(t.d) ? showIntStatus(t.d) : null],
  ['interfaces trunk', t => isSw(t.d) ? showTrunk(t.d) : null],
  ['interfaces IFACE switchport', (t, a) => isSw(t.d) ? showSwitchport(t.d, a[1]) : null],
  ['interfaces switchport', t => isSw(t.d) ? t.d.ports.map(p => showSwitchport(t.d, p)).join('\n\n') : null],
  ['vlan brief', t => isSw(t.d) ? showVlan(t.d, true) : null],
  ['vlan', t => isSw(t.d) ? showVlan(t.d, false) : null],
  ['vlan id NUM', (t, a) => isSw(t.d) ? showVlan(t.d, true).split('\n').filter((l, i) => i < 3 || l.startsWith(a[2] + ' ')).join('\n') : null],
  ['mac address-table', t => isSw(t.d) ? showMac(t.d) : null],
  ['mac-address-table', t => isSw(t.d) ? showMac(t.d) : null],
  ['mac address-table dynamic', t => isSw(t.d) ? showMac(t.d, 'DYNAMIC') : null],
  ['mac address-table interface IFACE', (t, a) => isSw(t.d) ? showMac(t.d, null, a[3]) : null],
  ['spanning-tree', t => isSw(t.d) ? showSTP(t.d) : null],
  ['spanning-tree vlan NUM', (t, a) => isSw(t.d) ? showSTP(t.d, +a[2]) : null],
  ['spanning-tree summary', t => isSw(t.d) ? `Switch is in ${t.d.cfg.stp.mode} mode\nRoot bridge for: ${Object.entries(compute().stp).filter(([v, s]) => (s.rootOf ? s.rootOf[t.d.id] : s.root) === t.d.id).map(([v]) => 'VLAN' + String(v).padStart(4, '0')).join(', ') || 'none'}\nExtended system ID           is enabled\nPortfast Default             is ${t.d.cfg.stp.pfDefault ? 'enabled' : 'disabled'}\nPortFast BPDU Guard Default  is ${t.d.cfg.stp.bgDefault ? 'enabled' : 'disabled'}\nPortfast BPDU Filter Default is disabled\nLoopguard Default            is disabled\nEtherChannel misconfig guard is disabled\nUplinkFast                   is disabled\nBackboneFast                 is disabled\nConfigured Pathcost method used is short` : null],
  ['etherchannel summary', t => isSw(t.d) ? showEC(t.d) : null],
  ['etherchannel port-channel', t => isSw(t.d) ? showEC(t.d) : null],
  ['port-security', t => isSw(t.d) ? showPS(t.d) : null],
  ['port-security interface IFACE', (t, a) => isSw(t.d) ? showPS(t.d, a[2]) : null],
  ['port-security address', t => isSw(t.d) ? showPSAddr(t.d) : null],
  ['ip route', t => isRt(t.d) ? showIpRoute(t.d) : null],
  ['ip route connected', t => isRt(t.d) ? showIpRoute(t.d, 'C') : null],
  ['ip route static', t => isRt(t.d) ? showIpRoute(t.d, 'S') : null],
  ['ip route ospf', t => isRt(t.d) ? showIpRoute(t.d, 'O') : null],
  ['ip route rip', t => isRt(t.d) ? showIpRoute(t.d, 'R') : null],
  ['ip protocols', t => isRt(t.d) ? showProtocols(t.d) : null],
  ['ip ospf', t => isRt(t.d) ? showOspf(t.d) : null],
  ['ip ospf neighbor', t => isRt(t.d) ? showOspfNbr(t.d) : null],
  ['ip ospf interface', t => isRt(t.d) ? showOspfInt(t.d) : null],
  ['ip ospf interface brief', t => isRt(t.d) ? showOspfInt(t.d, true) : null],
  ['ip rip database', t => isRt(t.d) ? (compute().rtab[t.d.id] || []).filter(r => r.code === 'R' || r.code === 'C').map(r => `${n2ip(r.net)}/${r.pfx}    ${r.code === 'C' ? 'directly connected, ' + longIf(r.ifn) : `[${r.metric}] via ${n2ip(r.nh)}, 00:00:12, ${longIf(r.ifn)}`}`).join('\n') : null],
  ['ip dhcp binding', t => isRt(t.d) ? showDhcpBinding(t.d) : null],
  ['ip dhcp pool', t => isRt(t.d) ? showDhcpPool(t.d) : null],
  ['ip nat translations', t => isRt(t.d) ? showNat(t.d) : null],
  ['ip nat statistics', t => isRt(t.d) ? showNatStats(t.d) : null],
  ['access-lists', t => showAcl(t.d)],
  ['access-lists WORD', (t, a) => showAcl(t.d, a[1])],
  ['ip access-lists', t => showAcl(t.d)],
  ['ip access-lists WORD', (t, a) => showAcl(t.d, a[2])],
  ['ip ssh', t => showSsh(t.d)],
  ['ssh', t => '%No SSHv2 server connections running.'],
  ['arp', t => showArp(t.d)],
  ['ip arp', t => showArp(t.d)],
  ['ipv6 interface brief', t => isRt(t.d) ? showV6Brief(t.d) : null],
  ['ipv6 route', t => isRt(t.d) ? showV6Route(t.d) : null],
  ['ipv6 neighbors', t => isRt(t.d) ? showV6Nbr(t.d) : null],
  ['cdp neighbors', t => showCdp(t.d)],
  ['history', t => t.hist.slice(-10).map(h => '  ' + h).join('\n')],
  ['clock', () => '*' + new Date().toUTCString().replace(/^(\w+), (\d+) (\w+) (\d+) ([\d:]+).*/, '$5.123 UTC $1 $3 $2 $4')],
  ['flash:', t => isRt(t.d) ? 'System flash directory:\nFile  Length   Name/status\n  3   33591768 c2900-universalk9-mz.SPA.151-4.M4.bin\n  2   28282    sigdef-category.xml\n  1   227537   sigdef-default.xml\n[33847587 bytes used, 221896413 available, 255744000 total]' : 'Directory of flash:/\n\n    1  -rw-     4670455          <no date>  2960-lanbasek9-mz.150-2.SE4.bin\n    2  -rw-        1062          <no date>  vlan.dat\n\n64016384 bytes total (59345929 bytes free)'],
  ['users', t => '    Line       User       Host(s)              Idle       Location\n*  0 con 0                idle                 00:00:00'],
  ['protocols', t => showIpIntBrief(t.d)],
  ['login', t => t.d.cfg.loginBlock ? `     A login delay of 1 seconds is applied.\n     Router enabled to watch for login Attacks.\n     If more than ${t.d.cfg.loginBlock[1]} login failures occur in ${t.d.cfg.loginBlock[2]} seconds or less,\n     logins will be disabled for ${t.d.cfg.loginBlock[0]} seconds.` : '     A default login delay of 1 seconds is applied.\n     No Quiet-Mode access list has been configured.\n\n     Router NOT enabled to watch for login Attacks'],
]);
function showCmd(t, rest) {
  const [main, ...pipes] = rest.split('|');
  const toks = tokenize(main);
  if (t.mode === 'user' && toks[0] && /^(r|ru|run|runn|running|running-config|st|sta|start|startup|startup-config)$/i.test(toks[0]) ) { t.print(' '.repeat(t.prompt().length + 5) + '^\n% Invalid input detected at \'^\' marker.\n\n'); return; }
  const r = matchTrie(SHOW, toks);
  if (!r.ok) {
    if (r.err === 'incomplete') { t.print('% Incomplete command.\n\n'); return; }
    if (r.err === 'ambiguous') { t.print(`% Ambiguous command:  "show ${main.trim()}"\n`); return; }
    let off = t.prompt().length + 5; for (let i = 0; i < r.pos; i++) off += toks[i].length + 1;
    t.print(' '.repeat(off) + '^\n% Invalid input detected at \'^\' marker.\n\n'); return;
  }
  let out = r.fn(t, r.args);
  if (out === null) { t.print(' '.repeat(t.prompt().length + 5) + '^\n% Invalid input detected at \'^\' marker.\n\n'); return; }
  for (const p of pipes) {
    const m = /^\s*(include|inc|i|begin|beg|b|exclude|exc|e|section|sec|s)\s+(.+?)\s*$/i.exec(p); if (!m) continue;
    const re = new RegExp(m[2].replace(/[.*+?^${}()[\]\\]/g, '\\$&'), 'i'); const lines = out.split('\n'); const k = m[1][0].toLowerCase();
    if (k === 'i') out = lines.filter(l => re.test(l)).join('\n');
    else if (k === 'e') out = lines.filter(l => !re.test(l)).join('\n');
    else if (k === 'b') { const i = lines.findIndex(l => re.test(l)); out = i < 0 ? '' : lines.slice(i).join('\n'); }
    else { const o = []; let on = false; for (const l of lines) { if (!/^\s/.test(l)) on = re.test(l); if (on) o.push(l); } out = o.join('\n'); }
  }
  if (out) t.print(out.replace(/\n?$/, '\n'));
  if (/^\s*(show )?(ip ospf nei|ip route|ip int)/.test(main)) {}
}
const SHOW_HELP = { 'running-config': 'Current operating configuration', 'startup-config': 'Contents of startup configuration', ip: 'IP information', interfaces: 'Interface status and configuration', vlan: 'VTP VLAN status', 'mac-address-table': 'MAC forwarding table', 'mac': 'MAC configuration', 'spanning-tree': 'Spanning tree topology', etherchannel: 'EtherChannel information', 'port-security': 'Show secure port information', 'access-lists': 'List access lists', arp: 'ARP table', version: 'System hardware and software status', ipv6: 'IPv6 information', cdp: 'CDP information', history: 'Display the session command history', clock: 'Display the system clock', 'flash:': 'display information about flash: file system', users: 'Display information about terminal lines', protocols: 'Active network routing protocols', ssh: 'Status of SSH server connections', login: 'Display Secure Login Configurations and State' };
Object.assign(SHOW_HELP, { dhcp: 'Show items in the DHCP database', nat: 'IP NAT information', ospf: 'OSPF information', rip: 'IP RIP show commands', route: 'IP routing table', interface: 'IP interface status and configuration', brief: 'Brief summary of IP status and configuration', binding: 'DHCP address bindings', pool: 'DHCP pools information', translations: 'Translation entries', statistics: 'Translation statistics', neighbor: 'Neighbor list', summary: 'Show summary information', trunk: 'Show interface trunk information', status: 'Show interface line status', switchport: 'Show interface switchport information', address: 'Show secure address', database: 'IPv4 RIP database' });
(function setDesc(n) { for (const [k, c] of Object.entries(n.kw)) { if (SHOW_HELP[k]) c.desc = SHOW_HELP[k]; setDesc(c); } })(SHOW);
/* ---------- PC / Server: command prompt, remote sessions ---------- */
function remoteOpen(t, from, ip, proto, user) {
  const port = proto === 'ssh' ? 22 : 23;
  if (proto === 'telnet') t.print('Trying ' + ip + ' ...');
  const c = tcpUdp(from, ip, 'tcp', port);
  showFlow([c]);
  if (!c.ok) { t.print((proto === 'telnet' ? '\n' : '') + '% Connection timed out; remote host not responding\n'); return; }
  const dev = c.at;
  const refused = () => t.print((proto === 'telnet' ? '\n' : '') + '% Connection refused by remote host\n');
  if (isHost(dev)) return refused();
  const v = dev.cfg.vty, tr = v.transport || 'all';
  if (tr === 'none' || (tr !== 'all' && !tr.split(' ').includes(proto))) return refused();
  if (v.accessClass) { const src = srcAddrFor(compute(), from, ip); if (!aclCheck(dev, v.accessClass, { src, dst: ip, proto: 'tcp' })) return refused(); }
  if (proto === 'ssh' && (!dev.cfg.rsa || v.login !== 'local')) return refused();
  if (proto === 'telnet') t.print('Open\n');
  const open = (priv) => {
    if (dev.cfg.banner) t.print(dev.cfg.banner + '\n');
    const sub = new Term(dev, s => t.print(s), { remote: true, onClose: () => { t.sub = null; TERMS.delete(sub); t.print('\n[Connection to ' + ip + ' closed by foreign host]\n'); if (t.afterSub) t.afterSub(); } });
    if (priv >= 15) sub.mode = 'priv';
    t.sub = sub; t.print('\n' + sub.prompt());
  };
  const holder = { input: null };
  const askLine = (prompt, hidden, fn) => { t.print(prompt); t.sub = { input: (line) => { t.print((hidden ? '' : line) + '\n'); t.sub = null; fn(line.trim()); } }; };
  let tries = 0;
  const fail = () => { tries++; if (tries >= 3) { t.print('\n[Connection to ' + ip + ' closed by foreign host]\n'); if (t.afterSub) t.afterSub(); return true; } return false; };
  if (v.login === 'local') {
    const askPass = u => askLine('Password: ', true, p => { const x = dev.cfg.users[u]; if (x && x.pw === p) open(x.priv || 1); else { t.print('% Login invalid\n\n'); if (!fail()) proto === 'ssh' ? askPass(u) : askUser(); } });
    const askUser = () => askLine('\nUser Access Verification\n\nUsername: ', false, u => askPass(u));
    if (proto === 'ssh') { if (!dev.cfg.users[user]) { /* still asks for the password */ } askPass(user); } else askUser();
    return;
  }
  if (v.login === false) { open(1); return; }
  if (!v.password) { t.print('\nPassword required, but none set\n\n[Connection to ' + ip + ' closed by foreign host]\n'); return; }
  const askPw = () => askLine('\nUser Access Verification\n\nPassword: ', true, p => { if (p === v.password) open(1); else { t.print('% Bad passwords\n'); if (!fail()) askPw(); } });
  askPw();
  void holder;
}

/* PC command prompt */
class PcPrompt {
  constructor(d, out) { this.d = d; this.out = out; this.sub = null; this.hist = []; this.afterSub = () => this.print('\nC:\\>'); this.print('\nCisco Packet Tracer PC Command Line 1.0\nC:\\>'); }
  print(s) { this.out(s); }
  prompt() { return 'C:\\>'; }
  input(line) {
    if (this.sub) { this.sub.input(line); return; }
    this.print(line + '\n'); const l = line.trim(); if (l) this.hist.push(l);
    try { this.run(l); } catch (e) { console.error(e); this.print('Error: ' + e.message + '\n'); }
    if (!this.sub) this.print('\nC:\\>');
    afterCommand();
  }
  run(l) {
    const d = this.d, a = l.split(/\s+/), c = (a[0] || '').toLowerCase();
    if (!c) return;
    if (c === 'ping') return this.ping(a.slice(1));
    if (c === 'tracert') return this.tracert(a[1]);
    if (c === 'ipconfig') return this.ipconfig(a[1]);
    if (c === 'arp' && /^-a$/i.test(a[1] || '')) { const rows = Object.entries(d.rt.arp).filter(([ip, v]) => v && ip); if (!rows.length) { this.print('No ARP Entries Found\n'); return; } this.print('  Internet Address      Physical Address      Type\n' + rows.map(([ip, v]) => '  ' + pd(ip, 21) + ' ' + pd(v.mac, 21) + ' dynamic').join('\n') + '\n'); return; }
    if (c === 'arp' && /^-d$/i.test(a[1] || '')) { d.rt.arp = {}; return; }
    if (c === 'nslookup') return this.nslookup(a[1]);
    if (c === 'telnet') { if (!a[1]) { this.print('Invalid Command.\n'); return; } return remoteOpen(this, d, a[1], 'telnet'); }
    if (c === 'ssh') { const i = a.indexOf('-l'); if (i < 0 || !a[i + 1] || !a[i + 2]) { this.print('Packet Tracer PC SSH\n\nUsage: SSH -l username target\n'); return; } return remoteOpen(this, d, a[i + 2], 'ssh', a[i + 1]); }
    if (c === 'help' || c === '?') { this.print('Available Commands:\n?         Display the list of available commands\narp       Display the arp table\nexit      Quits CLI window\nhelp      Display the list of available commands\nipconfig  IP configuration\nnslookup  DNS Lookup\nping      Send echo messages\nssh       Ssh client\ntelnet    Telnet client\ntracert   Trace route to destination\n'); return; }
    if (c === 'exit') return;
    if (c === 'cls') { this.out('\f'); return; }
    this.print('Invalid Command.\n');
  }
  ping(args) {
    let n = 4, host = null;
    for (let i = 0; i < args.length; i++) { if (/^-n$/i.test(args[i])) n = +args[++i] || 4; else if (/^-t$/i.test(args[i])) n = 8; else host = args[i]; }
    if (!host) { this.print('Invalid Command.\n'); return; }
    const d = this.d;
    if (v6parse(host) && host.includes(':')) {
      this.print(`\nPinging ${host} with 32 bytes of data:\n\n`); let ok = 0, last;
      for (let i = 0; i < n; i++) { const r = ping6Once(d, host); last = r; if (r.ok) { ok++; this.print(`Reply from ${v6str(v6parse(host).w)}: bytes=32 time<1ms TTL=${isHost(r.r && r.r.at) ? 128 : 255}\n`); } else this.print('Request timed out.\n'); }
      this.stats(host, n, ok); showFlow([last]); return;
    }
    let ip = host;
    if (!isIp(host)) { const r = dnsResolve(d, host); if (!r.ok) { this.print('Ping request could not find host ' + host + '. Please check the name and try again.\n'); return; } ip = r.ip; }
    this.print(`\nPinging ${ip} with 32 bytes of data:\n\n`);
    const res = []; let ok = 0;
    for (let i = 0; i < n; i++) {
      const r = echoOnce(d, ip); res.push(r);
      if (r.ok) { ok++; const rt = r.ev.filter(e => e.to && isRt(e.to) && e.label === 'ICMP').length; const base = r.ttl; this.print(`Reply from ${ip}: bytes=32 time${i === 0 && rt ? '=1ms' : '<1ms'} TTL=${Math.max(1, base - Math.floor(rt / 2))}\n`); }
      else if (r.r && (r.r.why === 'unreach' || r.r.prohibited) && r.r.at && r.r.at !== d && isRt(r.r.at)) { const by = r.r.by && r.r.by.ip || srcAddrFor(compute(), r.r.at, d.nic.ip); this.print(`Reply from ${by}: Destination host unreachable.\n`); }
      else this.print('Request timed out.\n');
    }
    this.stats(ip, n, ok); showFlow(res);
  }
  stats(ip, n, ok) {
    this.print(`\nPing statistics for ${ip}:\n    Packets: Sent = ${n}, Received = ${ok}, Lost = ${n - ok} (${Math.round((n - ok) * 100 / n)}% loss),\n`);
    if (ok) this.print('Approximate round trip times in milli-seconds:\n    Minimum = 0ms, Maximum = 1ms, Average = 0ms\n');
  }
  tracert(host) {
    if (!host) { this.print('Invalid Command.\n'); return; }
    let ip = host; if (!isIp(host)) { const r = dnsResolve(this.d, host); if (!r.ok) { this.print('Unable to resolve target system name ' + host + '.\n'); return; } ip = r.ip; }
    this.print(`\nTracing route to ${ip} over a maximum of 30 hops: \n\n`);
    const hops = traceRun(this.d, ip, 30);
    for (const h of hops) this.print(padL(h.ttl, 3) + '   ' + (h.ip ? pd('0 ms', 9) + ' ' + pd('0 ms', 9) + ' ' + pd('0 ms', 9) + ' ' + h.ip + (h.unreach ? '\n      Destination host unreachable.' : '') : pd('*', 9) + ' ' + pd('*', 9) + ' ' + pd('*', 9) + ' Request timed out.') + '\n');
    this.print('\nTrace complete.\n');
  }
  ipconfig(arg) {
    const d = this.d, n = d.nic;
    if (/^\/release$/i.test(arg || '')) { if (n.dhcp) { n.ip = null; n.mask = null; n.gw = null; n.dns = null; NET.ver++; } this.print('\n   IP Address......................: 0.0.0.0\n   Subnet Mask.....................: 0.0.0.0\n   Default Gateway.................: 0.0.0.0\n   DNS Server......................: 0.0.0.0\n'); return; }
    if (/^\/renew$/i.test(arg || '')) {
      if (!n.dhcp) { this.print('\nThe operation failed as no adapter is in the state permissible for\nthis operation.\n'); return; }
      const r = dhcpRequest(d); showFlow([r]);
      if (!r.ok) { this.print('DHCP request failed. \n'); return; }
      this.print(`\n   IP Address......................: ${n.ip}\n   Subnet Mask.....................: ${n.mask}\n   Default Gateway.................: ${n.gw || '0.0.0.0'}\n   DNS Server......................: ${n.dns || '0.0.0.0'}\n`); uiRefresh(); return;
    }
    const all = /^\/all$/i.test(arg || '');
    const ll = v6str(eui64(d.mac));
    const o = ['', 'FastEthernet0 Connection:(default port)', ''];
    if (all) o.push(`   Connection-specific DNS Suffix..: ${n.domain || ''}`, `   Physical Address................: ${d.mac.toUpperCase()}`);
    else o.push(`   Connection-specific DNS Suffix..: ${n.domain || ''}`);
    o.push(`   Link-local IPv6 Address.........: ${ll}`, `   IPv6 Address....................: ${n.v6 || '::'}`, `   IPv4 Address....................: ${n.ip || '0.0.0.0'}`, `   Subnet Mask.....................: ${n.mask || '0.0.0.0'}`, `   Default Gateway.................: ${n.gw6 || '::'}`, `                                     ${n.gw || '0.0.0.0'}`);
    if (all) o.push(`   DHCP Servers....................: ${n.dhcp && n.gw ? n.gw : '0.0.0.0'}`, '   DHCPv6 IAID.....................: ', '   DHCPv6 Client DUID..............: 00-01-00-01-' + d.mac.replace(/\./g, '').toUpperCase().match(/../g).join('-'), `   DNS Servers.....................: ::`, `                                     ${n.dns || '0.0.0.0'}`);
    o.push('', 'Bluetooth Connection:', '', '   Connection-specific DNS Suffix..: ', '   Link-local IPv6 Address.........: ::', '   IPv6 Address....................: ::', '   IPv4 Address....................: 0.0.0.0', '   Subnet Mask.....................: 0.0.0.0', '   Default Gateway.................: ::', '                                     0.0.0.0');
    this.print(o.join('\n') + '\n');
  }
  nslookup(name) {
    const n = this.d.nic;
    if (!name) { this.print(`Server: [${n.dns || '255.255.255.255'}]\nAddress: ${n.dns || '255.255.255.255'}\n`); return; }
    this.print(`\nServer: [${n.dns || '255.255.255.255'}]\nAddress: ${n.dns || '255.255.255.255'}\n\n`);
    const r = dnsResolve(this.d, name); showFlow([r]);
    if (r.ok) this.print(`Non-authoritative answer:\nName:\t${name}\nAddress:  ${r.ip}\n`);
    else if (r.why === 'unreach' || r.why === 'nodns' || r.why === 'nodnssvc') this.print('DNS request timed out.\n    timeout was 15000 milli seconds.\n');
    else this.print(`*** ${n.dns} can't find ${name}: Non-existent domain\n`);
  }
}

function showFlow(res) {
  for (const r of res || []) for (const e of (r && r.ev) || []) if (e.note && e.dev && e.note.startsWith('%') && !e.told) { e.told = true; for (const t of TERMS) if (t.d === e.dev && !t.closed) t.print('\n' + e.note + '\n\n' + t.prompt()); }
  if (typeof UIFLOW === 'function') UIFLOW(res);
}
function uiRefresh() { if (typeof UIREFRESH === 'function') UIREFRESH(); }
/* ---------- experiments of the Computer Networks lab manual ---------- */
const cli = (dev, ar, cmds, nAr) => ({ dev, ar, cli: cmds, nAr });
const nic = (dev, ip, mask, gw, more) => ({ dev, ar: `إعداد IP في ${dev}: ${ip || 'DHCP'}${gw ? ' · البوابة ' + gw : ''}`, en: `${dev} IP configuration: ${ip || 'DHCP'}${gw ? ' · gateway ' + gw : ''}`, nic: Object.assign({ ip, mask, gw }, more || {}) });
const cmd = (dev, c, ar) => ({ dev, ar: ar || `${dev}: موجّه الأوامر`, en: `${dev}: Command Prompt`, cmd: c });
const SAVE = ['copy running-config startup-config', ''];
const swOf = n => devByName(n);
const macCount = n => Object.keys(devByName(n).rt.mac).length;
const T2 = (r1, r2) => [['S1', 'sw', 230, 300], ['R1', 'rt', 400, 150], ['R2', 'rt', 600, 150], ['S2', 'sw', 770, 300], ['PC-A', 'pc', 150, 460], ['PC-B', 'pc', 850, 460]];
const L2 = [['PC-A', 'Fa0', 'S1', 'Fa0/1'], ['S1', 'Fa0/24', 'R1', 'Gi0/0'], ['R1', 'Gi0/1', 'R2', 'Gi0/1'], ['R2', 'Gi0/0', 'S2', 'Fa0/24'], ['S2', 'Fa0/1', 'PC-B', 'Fa0']];
const R12BASE = {
  R1: ['configure terminal', 'hostname R1', 'interface gigabitEthernet0/0', 'ip address 192.168.10.1 255.255.255.0', 'no shutdown', 'exit', 'interface gigabitEthernet0/1', 'ip address 10.0.12.1 255.255.255.252', 'no shutdown', 'end'],
  R2: ['configure terminal', 'hostname R2', 'interface gigabitEthernet0/0', 'ip address 192.168.20.1 255.255.255.0', 'no shutdown', 'exit', 'interface gigabitEthernet0/1', 'ip address 10.0.12.2 255.255.255.252', 'no shutdown', 'end'],
};
const ADDR2 = [['R1', 'G0/0; G0/1', '192.168.10.1/24; 10.0.12.1/30', '—'], ['R2', 'G0/0; G0/1', '192.168.20.1/24; 10.0.12.2/30', '—'], ['PC-A', 'Fa0', '192.168.10.10 /24', '192.168.10.1'], ['PC-B', 'Fa0', '192.168.20.20 /24', '192.168.20.1']];
const routeHas = (r, code, net) => (compute().rtab[devByName(r).id] || []).some(x => x.code.startsWith(code) && n2ip(x.net) === net);

const EXPS = [
{ id: '01', ar: 'برنامج Packet Tracer وشبكة Ethernet محلية', en: 'Packet Tracer & Ethernet LAN',
  goalAr: 'بناء شبكة محلية بحاسوبين، والتمييز بين عنوان MAC وعنوان IP، ومشاهدة ARP وICMP.', goalEn: 'Build a two-host LAN; distinguish MAC and IP addressing; observe ARP and ICMP.',
  thAr: 'المبدّل يتعلّم عناوين MAC المصدر ويمرّر الإطارات داخل الـVLAN. قبل أن يرسل الحاسوب حزمة IPv4 إلى جار محلي يحلّ عنوان IP إلى MAC ببروتوكول ARP، لذلك قد يتأخر أول رد. لا يحتاج المبدّل عنوان IP إدارياً ليمرّر إطارات المستخدمين.',
  devs: [['S1', 'sw', 500, 180], ['PC-A', 'pc', 300, 380], ['PC-B', 'pc', 700, 380]],
  links: [['S1', 'Fa0/1', 'PC-A', 'Fa0'], ['S1', 'Fa0/2', 'PC-B', 'Fa0']],
  addr: [['PC-A', 'Fa0', '192.168.10.10 /24', 'None'], ['PC-B', 'Fa0', '192.168.10.20 /24', 'None'], ['S1', 'Layer 2', 'No IP required', '—']],
  steps: [
    nic('PC-A', '192.168.10.10', '255.255.255.0'), nic('PC-B', '192.168.10.20', '255.255.255.0'),
    cli('S1', 'إعداد S1: الاسم ومنافذ الوصول', ['enable', 'configure terminal', 'hostname S1', 'interface range fastEthernet0/1 - 2', 'switchport mode access', 'no shutdown', 'end', 'show interfaces status', 'show mac address-table', ...SAVE]),
    cmd('PC-A', ['ipconfig', 'ping 192.168.10.20', 'arp -a'], 'PC-A: ipconfig ثم ping إلى PC-B ثم arp -a'),
    cli('S1', 'S1: جدول MAC بعد الـping', ['show mac address-table dynamic']),
  ],
  checks: [{ ar: 'PC-A يصل إلى PC-B بالـping', en: 'PC-A pings PC-B', ping: ['PC-A', '192.168.10.20'] }, { ar: 'جدول ARP في PC-A يحوي 192.168.10.20', en: 'PC-A ARP table has 192.168.10.20', fn: () => !!devByName('PC-A').rt.arp['192.168.10.20'] }, { ar: 'S1 تعلّم عنواني MAC للحاسوبين', en: 'S1 learned two host MACs', fn: () => macCount('S1') >= 2 }],
  qAr: ['لماذا لا نحتاج بوابة افتراضية في هذه الطوبولوجيا؟', 'ما عنوان MAC الهدف في طلب ARP ولماذا؟', 'هل يثبت نجاح ping أن DNS يعمل؟ وضّح.'] },

{ id: '02', ar: 'الإعداد الأساسي للمبدّل', en: 'Basic Switch Configuration',
  goalAr: 'ضبط هوية المبدّل ومدخل الـconsole وواجهة الإدارة SVI ثم حفظ الإعدادات.', goalEn: 'Configure switch identity, console access and a management SVI, then save.',
  thAr: 'واجهة الإدارة SVI تعطي المبدّل نفسه عنوان IP ولا توجّه حركة المستخدمين. تعمل الـSVI عندما يكون في الـVLAN منفذ نشط يمرّر. الدخول عبر الـconsole لا يحتاج عنوان IP. احفظ running-config إلى startup-config بعد التحقق.',
  devs: [['S1', 'sw', 500, 180], ['ADMIN', 'pc', 300, 380], ['PC-B', 'pc', 700, 380]],
  links: [['S1', 'Fa0/1', 'ADMIN', 'Fa0'], ['S1', 'Fa0/2', 'PC-B', 'Fa0']],
  addr: [['S1', 'VLAN 1', '192.168.10.2 /24', 'None'], ['ADMIN', 'S1 Fa0/1', '192.168.10.10 /24', 'None'], ['PC-B', 'S1 Fa0/2', '192.168.10.20 /24', 'None']],
  steps: [
    nic('ADMIN', '192.168.10.10', '255.255.255.0'), nic('PC-B', '192.168.10.20', '255.255.255.0'),
    cli('S1', 'إعداد S1: الاسم، كلمات السر، المنافذ وواجهة VLAN 1', ['enable', 'configure terminal', 'hostname S1', 'no ip domain-lookup', 'enable secret LabEnable2026', 'line console 0', 'password LabConsole2026', 'login', 'logging synchronous', 'exit', 'interface range fastEthernet0/1 - 2', 'switchport mode access', 'no shutdown', 'exit', 'interface vlan 1', 'ip address 192.168.10.2 255.255.255.0', 'no shutdown', 'end', 'show ip interface brief', 'show mac address-table', ...SAVE]),
    cmd('ADMIN', ['ping 192.168.10.2', 'ping 192.168.10.20']),
    cli('S1', 'S1: عرض إعدادات البدء المحفوظة', ['show startup-config']),
  ],
  checks: [{ ar: 'Vlan1 بحالة up/up على 192.168.10.2', en: 'Vlan1 up/up at 192.168.10.2', fn: () => { const d = swOf('S1'); return compute().svi[d.id + 'Vlan1'].up && d.cfg.svis.Vlan1.ip === '192.168.10.2'; } }, { ar: 'ADMIN يصل إلى إدارة المبدّل', en: 'ADMIN reaches switch management', ping: ['ADMIN', '192.168.10.2'] }, { ar: 'ADMIN يصل إلى PC-B', en: 'ADMIN reaches PC-B', ping: ['ADMIN', '192.168.10.20'] }, { ar: 'الإعدادات محفوظة في startup-config', en: 'Configuration saved to startup-config', fn: () => { const d = swOf('S1'); return d.saved && d.saved.hostname === 'S1' && d.saved.svis.Vlan1.ip === '192.168.10.2'; } }],
  qAr: ['لماذا يستطيع المبدّل تمرير الإطارات دون عنوان IP إداري؟', 'ما الذي يجعل الـSVI تعمل؟', 'ما الفرق بين الدخول بالـconsole والإدارة عبر IP؟'] },

{ id: '03', ar: 'الشبكات الافتراضية VLAN ووصلات 802.1Q', en: 'VLANs & IEEE 802.1Q Trunks',
  goalAr: 'تقسيم المستخدمين إلى VLANs ونقل الشبكتين بين المبدّلين على وصلة trunk.', goalEn: 'Segment users into VLANs and carry both VLANs between switches.',
  thAr: 'الـVLAN مجال بث مستقل في الطبقة الثانية. منفذ الوصول يحمل VLAN واحدة، ووصلة 802.1Q تحمل عدة VLANs بوسوم. الـnative VLAN تمر دون وسم لذا يجب أن تتطابق في الطرفين. أجهزة الـVLAN نفسها تتواصل عبر الـtrunk، أما VLANs المختلفة فتحتاج توجيهاً في الطبقة الثالثة.',
  devs: [['S1', 'sw', 330, 200], ['S2', 'sw', 670, 200], ['PC-A', 'pc', 190, 400], ['PC-B', 'pc', 420, 420], ['PC-C', 'pc', 580, 420], ['PC-D', 'pc', 810, 400]],
  links: [['S1', 'Fa0/1', 'PC-A', 'Fa0'], ['S1', 'Fa0/2', 'PC-B', 'Fa0'], ['S2', 'Fa0/1', 'PC-C', 'Fa0'], ['S2', 'Fa0/2', 'PC-D', 'Fa0'], ['S1', 'Gi0/1', 'S2', 'Gi0/1']],
  addr: [['PC-A / PC-C', 'VLAN 10', '.10 / .30 in 192.168.10.0/24', 'None'], ['PC-B / PC-D', 'VLAN 20', '.20 / .40 in 192.168.20.0/24', 'None'], ['S1 ↔ S2', 'G0/1', 'Trunk: 10,20,999', 'No IP']],
  steps: [
    nic('PC-A', '192.168.10.10', '255.255.255.0'), nic('PC-B', '192.168.20.20', '255.255.255.0'), nic('PC-C', '192.168.10.30', '255.255.255.0'), nic('PC-D', '192.168.20.40', '255.255.255.0'),
    ...['S1', 'S2'].map(s => cli(s, `${s}: إنشاء VLAN 10 و20 و999 وضبط المنافذ والـtrunk`, ['enable', 'configure terminal', 'hostname ' + s, 'vlan 10', 'name STUDENTS', 'exit', 'vlan 20', 'name STAFF', 'exit', 'vlan 999', 'name NATIVE_UNUSED', 'exit', 'interface fastEthernet 0/1', 'switchport mode access', 'switchport access vlan 10', 'exit', 'interface fastEthernet 0/2', 'switchport mode access', 'switchport access vlan 20', 'exit', 'interface gigabitEthernet0/1', 'switchport mode trunk', 'switchport trunk native vlan 999', 'switchport trunk allowed vlan 10,20,999', 'no shutdown', 'end', 'show vlan brief', 'show interfaces trunk', ...SAVE])),
    cmd('PC-A', ['ping 192.168.10.30', 'ping 192.168.20.20'], 'PC-A: ping داخل VLAN 10 ثم إلى VLAN 20 (يُتوقع الفشل)'),
    cmd('PC-B', ['ping 192.168.20.40']),
  ],
  checks: [{ ar: 'A ↔ C داخل VLAN 10', en: 'A ↔ C within VLAN 10', ping: ['PC-A', '192.168.10.30'] }, { ar: 'B ↔ D داخل VLAN 20', en: 'B ↔ D within VLAN 20', ping: ['PC-B', '192.168.20.40'] }, { ar: 'A لا يصل إلى B (لا يوجد موجّه بين الـVLANs)', en: 'A cannot reach B (no inter-VLAN router)', ping: ['PC-A', '192.168.20.20'], expect: false }, { ar: 'الـtrunk يعمل والـnative VLAN = 999 في الطرفين', en: 'Trunk operational, native 999 on both ends', fn: () => ['S1', 'S2'].every(s => { const d = swOf(s); return d.cfg.ifs['Gi0/1'].native === 999 && compute().mode[d.id + 'Gi0/1'] === 'trunk'; }) }],
  qAr: ['لماذا يفشل ping من A إلى B مع أن المبدّلين موصولان؟', 'هل تقلل وصلة الـtrunk عدد مجالات البث؟', 'ماذا يحدث إذا حُذفت VLAN 20 من قائمة allowed في طرف واحد؟'] },

{ id: '04', ar: 'بروتوكول الشجرة الممتدة STP', en: 'Spanning Tree Protocol',
  goalAr: 'مشاهدة منع الحلقات، واختيار الجسر الجذر، واختبار التحول عند فشل وصلة.', goalEn: 'Observe loop prevention, select a root bridge and test link failover.',
  thAr: 'المسارات المكررة في الطبقة الثانية تدوّر البث وتربك جداول MAC. ينتخب STP جسراً جذراً بأقل Bridge ID (الأولوية + MAC) ويضع المنافذ الزائدة في حالة حجب. Rapid-PVST+ يشغّل نسخة سريعة لكل VLAN. لا يُفعّل PortFast إلا على منافذ الأجهزة الطرفية.',
  devs: [['S1', 'sw', 500, 130], ['S2', 'sw', 300, 330], ['S3', 'sw', 700, 330], ['PC-A', 'pc', 760, 120], ['PC-B', 'pc', 860, 470]],
  links: [['S1', 'Gi0/1', 'S2', 'Gi0/1'], ['S1', 'Gi0/2', 'S3', 'Gi0/1'], ['S2', 'Gi0/2', 'S3', 'Gi0/2'], ['S1', 'Fa0/1', 'PC-A', 'Fa0'], ['S3', 'Fa0/1', 'PC-B', 'Fa0']],
  addr: [['PC-A', 'S1 Fa0/1', '192.168.10.10 /24', 'None'], ['PC-B', 'S3 Fa0/1', '192.168.10.20 /24', 'None'], ['S1 / S2 / S3', 'VLAN 1', 'No management IP', 'STP root: S1']],
  steps: [
    nic('PC-A', '192.168.10.10', '255.255.255.0'), nic('PC-B', '192.168.10.20', '255.255.255.0'),
    ...['S1', 'S2', 'S3'].map((s, i) => cli(s, `${s}: الكتلة المشتركة + الأولوية ${[4096, 8192, 12288][i]}`, ['enable', 'configure terminal', 'hostname ' + s, 'spanning-tree mode rapid-pvst', 'interface range gigabitEthernet0/1 - 2', 'switchport mode trunk', 'no shutdown', 'exit', 'interface fastEthernet 0/1', 'switchport mode access', 'spanning-tree portfast', 'exit', 'spanning-tree vlan 1 priority ' + [4096, 8192, 12288][i], 'end'])),
    ...['S1', 'S2', 'S3'].map(s => cli(s, `${s}: قراءة أدوار المنافذ`, ['show spanning-tree vlan 1'])),
    cmd('PC-A', ['ping 192.168.10.20']),
    cli('S1', 'حقن عطل: إطفاء S1 G0/2', ['configure terminal', 'interface gigabitEthernet0/2', 'shutdown', 'end']),
    cli('S3', 'S3: الدور الجديد للمنفذ G0/2', ['show spanning-tree vlan 1']),
    cmd('PC-A', ['ping 192.168.10.20'], 'PC-A: الاتصال يعود عبر S2–S3'),
    cli('S1', 'إرجاع S1 G0/2 وحفظ', ['configure terminal', 'interface gigabitEthernet0/2', 'no shutdown', 'end', ...SAVE]),
  ],
  checks: [{ ar: 'S1 هو الجسر الجذر لـVLAN 1', en: 'S1 is root for VLAN 1', fn: () => compute().stp[1].root === swOf('S1').id }, { ar: 'يوجد منفذ بديل محجوب (Altn BLK) بين S2 وS3', en: 'An alternate (BLK) port exists between S2 and S3', fn: () => Object.values(compute().stp[1].ports).some(m => Object.values(m).some(r => r.role === 'Altn')) || NET.links.some(l => !compute().up[l.id]) }, { ar: 'PC-A يصل إلى PC-B', en: 'PC-A reaches PC-B', ping: ['PC-A', '192.168.10.20'] }],
  qAr: ['لماذا يُعدّ المنفذ المحجوب نتيجة سليمة؟', 'هل للجسر الجذر منفذ جذر؟', 'لماذا يكون PortFast خطراً على وصلة بين مبدّلين؟'] },

{ id: '05', ar: 'تجميع الوصلات EtherChannel مع LACP', en: 'EtherChannel with LACP',
  goalAr: 'تجميع وصلتي trunk في وصلة منطقية واحدة والتحقق من استمرارها عند فشل أحد العضوين.', goalEn: 'Bundle two trunk links and verify member failure without losing the logical link.',
  thAr: 'يجمع EtherChannel الوصلات المتوافقة في Port-channel واحد. LACP active يبدأ التفاوض وpassive يستجيب، فلا تتكوّن حزمة passive/passive. يجب أن تتطابق إعدادات الأعضاء (trunk وallowed وnative). يعامل STP الحزمة كوصلة واحدة.',
  devs: [['S1', 'sw', 350, 220], ['S2', 'sw', 650, 220], ['PC-A', 'pc', 200, 420], ['PC-B', 'pc', 800, 420]],
  links: [['S1', 'Gi0/1', 'S2', 'Gi0/1'], ['S1', 'Gi0/2', 'S2', 'Gi0/2'], ['S1', 'Fa0/1', 'PC-A', 'Fa0'], ['S2', 'Fa0/1', 'PC-B', 'Fa0']],
  addr: [['PC-A', 'S1 Fa0/1 / VLAN 10', '192.168.10.10 /24', 'None'], ['PC-B', 'S2 Fa0/1 / VLAN 10', '192.168.10.20 /24', 'None'], ['S1 ↔ S2', 'Port-channel 1', 'Layer 2 trunk, VLAN 10', 'No IP']],
  steps: [
    nic('PC-A', '192.168.10.10', '255.255.255.0'), nic('PC-B', '192.168.10.20', '255.255.255.0'),
    ...['S1', 'S2'].map(s => cli(s, `${s}: VLAN 10 والحزمة LACP active`, ['enable', 'configure terminal', 'hostname ' + s, 'vlan 10', 'name USERS', 'exit', 'interface fastEthernet 0/1', 'switchport mode access', 'switchport access vlan 10', 'exit', 'interface range gigabitEthernet0/1 - 2', 'shutdown', 'switchport mode trunk', 'switchport trunk allowed vlan 10', 'channel-group 1 mode active', 'no shutdown', 'exit', 'interface port-channel 1', 'switchport mode trunk', 'switchport trunk allowed vlan 10', 'end', 'show etherchannel summary', 'show interfaces trunk'])),
    cmd('PC-A', ['ping 192.168.10.20']),
    cli('S1', 'إطفاء العضو G0/2 فقط', ['configure terminal', 'interface gigabitEthernet0/2', 'shutdown', 'end', 'show etherchannel summary']),
    cmd('PC-A', ['ping 192.168.10.20'], 'PC-A: الاتصال مستمر عبر العضو الباقي'),
    cli('S1', 'إرجاع العضو وحفظ', ['configure terminal', 'interface gigabitEthernet0/2', 'no shutdown', 'end', ...SAVE]),
  ],
  checks: [{ ar: 'Po1 بحالة (SU) في المبدّلين', en: 'Po1 (SU) on both switches', fn: () => ['S1', 'S2'].every(s => { const e = compute().ec[swOf(s).id]; return e && e.Po1 && e.Po1.up; }) }, { ar: 'PC-A يصل إلى PC-B عبر الحزمة', en: 'PC-A reaches PC-B across the bundle', ping: ['PC-A', '192.168.10.20'] }],
  qAr: ['لماذا لا يحجب STP أحد أعضاء الحزمة كمسار منفصل؟', 'هل يتضاعف بالضرورة معدل نقل ملف واحد؟', 'هل يمكن أن يختلف رقم channel-group بين الطرفين؟'] },

{ id: '06', ar: 'أمن المنافذ Port Security', en: 'Switch Port Security',
  goalAr: 'تعلّم عنوان MAC آمن واحد وكشف جهاز بديل غير مصرّح به.', goalEn: 'Learn one secure MAC address and detect an unauthorized replacement device.',
  thAr: 'أمن المنافذ يحدد عناوين MAC المسموح بها على منفذ الوصول. التعلّم اللاصق sticky يضيف العنوان إلى running-config ويجب حفظه. في وضع shutdown يدخل المنفذ حالة err-disabled عند ظهور مصدر غير مصرّح.',
  devs: [['S1', 'sw', 500, 180], ['PC-A', 'pc', 300, 400], ['PC-B', 'pc', 700, 400], ['PC-X', 'pc', 140, 230]],
  links: [['S1', 'Fa0/1', 'PC-A', 'Fa0'], ['S1', 'Fa0/2', 'PC-B', 'Fa0']],
  addr: [['PC-A', 'S1 Fa0/1', '192.168.10.10 /24', 'None'], ['PC-B', 'S1 Fa0/2', '192.168.10.20 /24', 'None'], ['PC-X', 'Replace A on Fa0/1', '192.168.10.30 /24', 'None']],
  steps: [
    nic('PC-A', '192.168.10.10', '255.255.255.0'), nic('PC-B', '192.168.10.20', '255.255.255.0'), nic('PC-X', '192.168.10.30', '255.255.255.0'),
    cli('S1', 'S1: أمن المنفذ Fa0/1 (max 1, sticky, shutdown)', ['enable', 'configure terminal', 'hostname S1', 'interface fastEthernet 0/1', 'switchport mode access', 'switchport port-security', 'switchport port-security maximum 1', 'switchport port-security mac-address sticky', 'switchport port-security violation shutdown', 'spanning-tree portfast', 'no shutdown', 'end']),
    cmd('PC-A', ['ping 192.168.10.20'], 'PC-A يولّد حركة ليتعلم المبدّل عنوانه'),
    cli('S1', 'S1: عرض العنوان الآمن وحفظ', ['show port-security interface fastEthernet0/1', 'show port-security address', ...SAVE]),
    { dev: 'PC-X', ar: 'استبدال PC-A بالجهاز PC-X على Fa0/1', en: 'Replace PC-A with PC-X on Fa0/1', unlink: ['S1', 'Fa0/1'], link: ['PC-X', 'Fa0', 'S1', 'Fa0/1'] },
    cmd('PC-X', ['ping 192.168.10.20'], 'PC-X: محاولة الاتصال (يُتوقع الانتهاك)'),
    cli('S1', 'S1: حالة المنفذ بعد الانتهاك', ['show port-security interface fastEthernet0/1', 'show interfaces status']),
    { dev: 'PC-A', ar: 'إرجاع PC-A إلى Fa0/1', en: 'Reconnect PC-A to Fa0/1', unlink: ['S1', 'Fa0/1'], link: ['PC-A', 'Fa0', 'S1', 'Fa0/1'] },
    cli('S1', 'استعادة المنفذ بـshutdown ثم no shutdown', ['configure terminal', 'interface fastEthernet 0/1', 'shutdown', 'no shutdown', 'end', 'show port-security interface fastEthernet0/1']),
    cmd('PC-A', ['ping 192.168.10.20']),
  ],
  checks: [{ ar: 'المنفذ Fa0/1 يحمل عنوان sticky واحداً', en: 'Fa0/1 holds one sticky MAC', fn: () => { const p = swOf('S1').cfg.ifs['Fa0/1'].ps; return p && p.macs.filter(m => m.sticky).length === 1; } }, { ar: 'سُجّل انتهاك واحد على الأقل', en: 'At least one violation was counted', fn: () => { const p = swOf('S1').cfg.ifs['Fa0/1'].ps; return p && p.viol >= 1; } }, { ar: 'PC-A يعود للاتصال بعد الاستعادة', en: 'PC-A works again after recovery', ping: ['PC-A', '192.168.10.20'] }],
  qAr: ['ما الفرق بين protect وrestrict وshutdown؟', 'لماذا يجب حفظ إعداد sticky؟', 'هل يغني أمن المنافذ عن مصادقة 802.1X؟'] },

{ id: '07', ar: 'الإدارة البعيدة الآمنة SSH', en: 'Secure Remote Management with SSH',
  goalAr: 'تفعيل SSHv2 مع مصادقة محلية وحصر دخول خطوط VTY على SSH.', goalEn: 'Enable SSHv2 with local authentication and restrict VTY transport.',
  thAr: 'يحمي SSH جلسة الطرفية البعيدة. يحتاج IOS اتصالاً بالـIP واسماً ونطاقاً ومفاتيح RSA وإعداد مصادقة. login local يستعمل قاعدة المستخدمين المحلية، وtransport input ssh يرفض Telnet.',
  devs: [['S1', 'sw', 560, 220], ['ADMIN', 'pc', 300, 360]],
  links: [['S1', 'Fa0/1', 'ADMIN', 'Fa0']],
  addr: [['S1', 'VLAN 1', '192.168.99.2 /24', 'None'], ['ADMIN', 'Fa0', '192.168.99.10 /24', 'None']],
  steps: [
    nic('ADMIN', '192.168.99.10', '255.255.255.0'),
    cli('S1', 'S1: الاسم والنطاق والمستخدم وواجهة الإدارة', ['enable', 'configure terminal', 'hostname S1', 'ip domain-name wasit.example.test', 'enable secret LabEnable2026', 'username admin privilege 15 secret LabAdmin2026', 'interface vlan 1', 'ip address 192.168.99.2 255.255.255.0', 'no shutdown', 'exit']),
    cli('S1', 'توليد مفاتيح RSA (2048) وتفعيل SSHv2', ['crypto key generate rsa', '2048', 'ip ssh version 2', 'line vty 0 15', 'login local', 'transport input ssh', 'exec-timeout 5 0', 'end', 'show ip ssh', ...SAVE]),
    cmd('ADMIN', ['ping 192.168.99.2', 'ssh -l admin 192.168.99.2', 'LabAdmin2026', 'show ip ssh', 'exit'], 'ADMIN: ping ثم دخول SSH'),
    cmd('ADMIN', ['telnet 192.168.99.2'], 'ADMIN: Telnet (يُتوقع الرفض)'),
  ],
  checks: [{ ar: 'ADMIN يصل إلى 192.168.99.2', en: 'ADMIN reaches 192.168.99.2', ping: ['ADMIN', '192.168.99.2'] }, { ar: 'SSH مفعّل بالإصدار 2', en: 'SSH version 2 enabled', fn: () => { const c = swOf('S1').cfg; return c.rsa >= 768 && c.sshVer === 2; } }, { ar: 'خطوط VTY: login local وtransport input ssh', en: 'VTY: login local and transport input ssh', fn: () => { const v = swOf('S1').cfg.vty; return v.login === 'local' && v.transport === 'ssh'; } }],
  qAr: ['لماذا لا يكفي نجاح ping دليلاً على عمل SSH؟', 'ماذا يضبط الأمر exec-timeout 5 0؟', 'لماذا لا يصلح Telnet لنقل بيانات الدخول الإدارية؟'] },

{ id: '08', ar: 'الإعداد الأساسي للموجّه', en: 'Basic Router Configuration',
  goalAr: 'إعداد واجهتين موجّهتين وبوابات الحواسيب وحفظ إعدادات IOS.', goalEn: 'Configure two routed interfaces, host gateways and persistent IOS settings.',
  thAr: 'الموجّه يصل بين شبكات IP مختلفة؛ كل واجهة في شبكة فرعية خاصة بها وتكون بوابة لحواسيبها. تظهر المسارات المتصلة مباشرة (C) عند عمل الواجهات، فلا حاجة لمسارات ساكنة أو بروتوكول توجيه في هذا التصميم. ينقص TTL عند كل قفزة موجّهة.',
  devs: [['R1', 'rt', 500, 150], ['S1', 'sw', 300, 300], ['S2', 'sw', 700, 300], ['PC-A', 'pc', 200, 460], ['PC-B', 'pc', 800, 460]],
  links: [['S1', 'Fa0/24', 'R1', 'Gi0/0'], ['S2', 'Fa0/24', 'R1', 'Gi0/1'], ['S1', 'Fa0/1', 'PC-A', 'Fa0'], ['S2', 'Fa0/1', 'PC-B', 'Fa0']],
  addr: [['R1', 'G0/0', '192.168.10.1 /24', '—'], ['R1', 'G0/1', '192.168.20.1 /24', '—'], ['PC-A', 'Fa0', '192.168.10.10 /24', '192.168.10.1'], ['PC-B', 'Fa0', '192.168.20.20 /24', '192.168.20.1']],
  steps: [
    nic('PC-A', '192.168.10.10', '255.255.255.0', '192.168.10.1'), nic('PC-B', '192.168.20.20', '255.255.255.0', '192.168.20.1'),
    cli('R1', 'R1: الاسم وكلمات السر والواجهتان', ['enable', 'configure terminal', 'hostname R1', 'no ip domain-lookup', 'enable secret LabEnable2026', 'line console 0', 'password LabConsole2026', 'login', 'logging synchronous', 'exit', 'interface gigabitEthernet0/0', 'description LAN_A_to_S1', 'ip address 192.168.10.1 255.255.255.0', 'no shutdown', 'exit', 'interface gigabitEthernet0/1', 'description LAN_B_to_S2', 'ip address 192.168.20.1 255.255.255.0', 'no shutdown', 'end', 'show ip interface brief', 'show ip route', 'show arp', ...SAVE]),
    cmd('PC-A', ['ping 192.168.10.1', 'ping 192.168.20.20', 'tracert 192.168.20.20']),
  ],
  checks: [{ ar: 'PC-A يصل إلى بوابته', en: 'PC-A reaches its gateway', ping: ['PC-A', '192.168.10.1'] }, { ar: 'PC-A يصل إلى PC-B عبر R1', en: 'PC-A reaches PC-B through R1', ping: ['PC-A', '192.168.20.20'] }, { ar: 'جدول التوجيه يحوي الشبكتين المتصلتين', en: 'Routing table has both connected networks', fn: () => routeHas('R1', 'C', '192.168.10.0') && routeHas('R1', 'C', '192.168.20.0') }],
  qAr: ['لماذا يحتاج الحاسوب بوابة افتراضية للوصول إلى الشبكة الأخرى؟', 'ماذا تعني الأسطر L في جدول التوجيه؟', 'ما الفرق بين ip default-gateway في المبدّل ومسار افتراضي في الموجّه؟'] },

{ id: '09', ar: 'عنونة IPv4 والتقسيم إلى شبكات فرعية', en: 'IPv4 Addressing & Subnetting',
  goalAr: 'حساب عنوان الشبكة ومدى الأجهزة وعنوان البث، وتنفيذ شبكتين فرعيتين /26.', goalEn: 'Calculate network, host range and broadcast; implement two /26 LANs.',
  thAr: 'IPv4 من 32 بتاً؛ طول البادئة يحدد بتات الشبكة. عدد الأجهزة = 2^h − 2. الشبكة /26 فيها 64 عنواناً و62 جهازاً. المدى الأول .0–.63 (البث .63) والثاني .64–.127 (البث .127). في VLSM خصّص الأكبر أولاً وعلى حدود كتلته.',
  devs: [['R1', 'rt', 500, 150], ['S1', 'sw', 300, 300], ['S2', 'sw', 700, 300], ['PC-A', 'pc', 200, 460], ['PC-B', 'pc', 800, 460]],
  links: [['S1', 'Fa0/24', 'R1', 'Gi0/0'], ['S2', 'Fa0/24', 'R1', 'Gi0/1'], ['S1', 'Fa0/1', 'PC-A', 'Fa0'], ['S2', 'Fa0/1', 'PC-B', 'Fa0']],
  addr: [['R1', 'G0/0', '192.168.50.1 /26', '—'], ['R1', 'G0/1', '192.168.50.65 /26', '—'], ['PC-A', 'Fa0', '192.168.50.10 /26', '192.168.50.1'], ['PC-B', 'Fa0', '192.168.50.70 /26', '192.168.50.65']],
  steps: [
    cli('R1', 'R1: الواجهتان بقناع 255.255.255.192', ['enable', 'configure terminal', 'hostname R1', 'interface gigabitEthernet0/0', 'description LAN_A_62_hosts', 'ip address 192.168.50.1 255.255.255.192', 'no shutdown', 'exit', 'interface gigabitEthernet0/1', 'description LAN_B_62_hosts', 'ip address 192.168.50.65 255.255.255.192', 'no shutdown', 'end', 'show ip interface brief', 'show ip route', ...SAVE]),
    nic('PC-A', '192.168.50.10', '255.255.255.192', '192.168.50.1'), nic('PC-B', '192.168.50.70', '255.255.255.192', '192.168.50.65'),
    cmd('PC-A', ['ping 192.168.50.1', 'ping 192.168.50.70', 'tracert 192.168.50.70']),
  ],
  checks: [{ ar: 'PC-A يصل إلى PC-B', en: 'PC-A reaches PC-B', ping: ['PC-A', '192.168.50.70'] }, { ar: 'الشبكتان 192.168.50.0/26 و192.168.50.64/26 في جدول R1', en: 'R1 has 192.168.50.0/26 and 192.168.50.64/26', fn: () => routeHas('R1', 'C', '192.168.50.0') && routeHas('R1', 'C', '192.168.50.64') }],
  qAr: ['لماذا لا يُستعمل عنوانا الشبكة والبث للأجهزة في /26؟', 'لو احتجنا 60 و28 و12 جهازاً ووصلة /30 من 172.16.40.0/24، كيف توزّع العناوين؟', 'كم شبكة /26 في /24؟'] },

{ id: '10', ar: 'التوجيه بين شبكات VLAN بطريقة Router-on-a-Stick', en: 'Inter-VLAN Routing: Router-on-a-Stick',
  goalAr: 'إعداد واجهات فرعية في الموجّه كبوابات للـVLANs والتحقق من الحركة الموجّهة.', goalEn: 'Configure router subinterfaces as VLAN gateways and verify routed traffic.',
  thAr: 'يستعمل Router-on-a-Stick وصلة فيزيائية واحدة تحمل trunk 802.1Q. كل واجهة فرعية تربط رقم VLAN ببوابة IP، والواجهة الفيزيائية مفعّلة دون عنوان. الحزمة بين VLANين تصعد إلى الموجّه وتعود على الوصلة نفسها بترويسة طبقة ثانية جديدة.',
  devs: [['R1', 'rt', 500, 120], ['S1', 'sw', 500, 290], ['PC-A', 'pc', 320, 450], ['PC-B', 'pc', 680, 450]],
  links: [['S1', 'Gi0/1', 'R1', 'Gi0/0'], ['S1', 'Fa0/1', 'PC-A', 'Fa0'], ['S1', 'Fa0/2', 'PC-B', 'Fa0']],
  addr: [['R1', 'G0/0.10', '192.168.10.1 /24', 'VLAN 10'], ['R1', 'G0/0.20', '192.168.20.1 /24', 'VLAN 20'], ['PC-A', 'S1 Fa0/1', '192.168.10.10 /24', '192.168.10.1'], ['PC-B', 'S1 Fa0/2', '192.168.20.20 /24', '192.168.20.1']],
  steps: [
    cli('S1', 'S1: VLAN 10 و20 والـtrunk نحو R1', ['enable', 'configure terminal', 'hostname S1', 'vlan 10', 'exit', 'vlan 20', 'exit', 'interface fastEthernet 0/1', 'switchport mode access', 'switchport access vlan 10', 'exit', 'interface fastEthernet 0/2', 'switchport mode access', 'switchport access vlan 20', 'exit', 'interface gigabitEthernet0/1', 'switchport mode trunk', 'switchport trunk allowed vlan 10,20', 'end', ...SAVE]),
    cli('R1', 'R1: الواجهات الفرعية G0/0.10 وG0/0.20', ['enable', 'configure terminal', 'hostname R1', 'interface gigabitEthernet0/0', 'no ip address', 'no shutdown', 'exit', 'interface gigabitEthernet0/0.10', 'encapsulation dot1Q 10', 'ip address 192.168.10.1 255.255.255.0', 'exit', 'interface gigabitEthernet0/0.20', 'encapsulation dot1Q 20', 'ip address 192.168.20.1 255.255.255.0', 'end', 'show ip interface brief', 'show ip route', ...SAVE]),
    nic('PC-A', '192.168.10.10', '255.255.255.0', '192.168.10.1'), nic('PC-B', '192.168.20.20', '255.255.255.0', '192.168.20.1'),
    cmd('PC-A', ['ping 192.168.10.1', 'ping 192.168.20.20', 'tracert 192.168.20.20']),
  ],
  checks: [{ ar: 'PC-A يصل إلى بوابة VLAN 10', en: 'PC-A reaches the VLAN 10 gateway', ping: ['PC-A', '192.168.10.1'] }, { ar: 'PC-A يصل إلى PC-B في VLAN 20', en: 'PC-A reaches PC-B in VLAN 20', ping: ['PC-A', '192.168.20.20'] }],
  qAr: ['لماذا لا تحمل الواجهة الفيزيائية G0/0 عنوان IP هنا؟', 'هل الرقم .10 في اسم الواجهة هو ما يربطها بالـVLAN؟', 'ما الذي يتغير في ترويسة الطبقة الثانية عندما تعود الحزمة من الموجّه؟'] },

{ id: '11', ar: 'التوجيه الساكن والافتراضي', en: 'Static & Default Routing',
  goalAr: 'إضافة مسارات ساكنة ومسار افتراضي وإثبات الحاجة إلى مسار عودة.', goalEn: 'Install explicit and default routes; prove the need for a return path.',
  thAr: 'يختار الموجّه المسار الأطول تطابقاً. المسار الساكن يحدد شبكة الهدف وقفزة تالية قابلة للوصول. المسار الافتراضي 0.0.0.0/0 يُستعمل حين لا يوجد مسار أدق. التوجيه يجب أن يعمل في الاتجاهين.',
  devs: T2(), links: L2, addr: ADDR2,
  steps: [
    cli('R1', 'R1: عنونة الواجهتين', ['enable', ...R12BASE.R1]), cli('R2', 'R2: عنونة الواجهتين', ['enable', ...R12BASE.R2]),
    nic('PC-A', '192.168.10.10', '255.255.255.0', '192.168.10.1'), nic('PC-B', '192.168.20.20', '255.255.255.0', '192.168.20.1'),
    cmd('PC-A', ['ping 192.168.20.20'], 'PC-A: ping قبل المسارات (يُتوقع الفشل)'),
    cli('R1', 'R1: مسار ساكن إلى 192.168.20.0/24', ['configure terminal', 'ip route 192.168.20.0 255.255.255.0 10.0.12.2', 'end']),
    cmd('PC-A', ['ping 192.168.20.20'], 'PC-A: ما زال يفشل (لا يوجد مسار عودة)'),
    cli('R2', 'R2: مسار العودة إلى 192.168.10.0/24', ['configure terminal', 'ip route 192.168.10.0 255.255.255.0 10.0.12.1', 'end', 'show ip route']),
    cmd('PC-A', ['ping 192.168.20.20', 'tracert 192.168.20.20']),
    cli('R1', 'المرحلة B: استبدال مسار R1 بمسار افتراضي', ['configure terminal', 'no ip route 192.168.20.0 255.255.255.0 10.0.12.2', 'ip route 0.0.0.0 0.0.0.0 10.0.12.2', 'end', 'show ip route', ...SAVE]),
    cmd('PC-A', ['ping 192.168.20.20']),
  ],
  checks: [{ ar: 'PC-A يصل إلى PC-B', en: 'PC-A reaches PC-B', ping: ['PC-A', '192.168.20.20'] }, { ar: 'R1 يملك مساراً افتراضياً S*', en: 'R1 has a default route S*', fn: () => (compute().rtab[devByName('R1').id] || []).some(r => r.pfx === 0 && r.code.startsWith('S')) }, { ar: 'R2 يملك مسار العودة إلى 192.168.10.0/24', en: 'R2 has the return route to 192.168.10.0/24', fn: () => routeHas('R2', 'S', '192.168.10.0') }],
  qAr: ['لماذا فشل ping بعد إضافة المسار في R1 وحده؟', 'متى يُستعمل المسار الافتراضي؟', 'ما معنى [1/0] في سطر المسار الساكن؟'] },

{ id: '12', ar: 'بروتوكول RIP الإصدار 2', en: 'RIP Version 2',
  goalAr: 'تبادل المسارات ديناميكياً بـRIPv2 وتفسير عدد القفزات.', goalEn: 'Exchange routes dynamically with RIPv2 and interpret hop count.',
  thAr: 'RIPv2 بروتوكول متجه-مسافة يحمل أقنعة الشبكات ويقيس بعدد القفزات (أقصاه 15). المسافة الإدارية 120. الأمر network يختار الواجهات حسب الشبكة الرئيسية (classful)، وpassive-interface يمنع إرسال التحديثات نحو شبكة الحواسيب.',
  devs: T2(), links: L2, addr: ADDR2,
  steps: [
    cli('R1', 'R1: عنونة الواجهتين', ['enable', ...R12BASE.R1]), cli('R2', 'R2: عنونة الواجهتين', ['enable', ...R12BASE.R2]),
    nic('PC-A', '192.168.10.10', '255.255.255.0', '192.168.10.1'), nic('PC-B', '192.168.20.20', '255.255.255.0', '192.168.20.1'),
    cli('R1', 'R1: تفعيل RIPv2', ['configure terminal', 'router rip', 'version 2', 'no auto-summary', 'network 192.168.10.0', 'network 10.0.0.0', 'passive-interface gigabitEthernet0/0', 'end']),
    cli('R2', 'R2: تفعيل RIPv2', ['configure terminal', 'router rip', 'version 2', 'no auto-summary', 'network 192.168.20.0', 'network 10.0.0.0', 'passive-interface gigabitEthernet0/0', 'end', 'show ip route', 'show ip protocols', ...SAVE]),
    cmd('PC-A', ['ping 192.168.20.20', 'tracert 192.168.20.20']),
  ],
  checks: [{ ar: 'R1 تعلّم 192.168.20.0/24 بـRIP [120/1]', en: 'R1 learned 192.168.20.0/24 via RIP [120/1]', fn: () => routeHas('R1', 'R', '192.168.20.0') }, { ar: 'PC-A يصل إلى PC-B', en: 'PC-A reaches PC-B', ping: ['PC-A', '192.168.20.20'] }],
  qAr: ['لماذا يشمل network 10.0.0.0 الشبكة 10.0.12.0/30؟', 'ما معنى [120/1]؟', 'لماذا نجعل G0/0 واجهة passive؟'] },

{ id: '13', ar: 'بروتوكول OSPFv2 في منطقة واحدة', en: 'Single-Area OSPFv2',
  goalAr: 'تكوين جوار OSPF في المنطقة 0 والتحقق من المسارات المتعلَّمة.', goalEn: 'Form an OSPF adjacency in area 0 and verify learned routes.',
  thAr: 'OSPF بروتوكول حالة-وصلة؛ تتبادل الموجّهات معلومات الطوبولوجيا داخل المنطقة ويحسب كل منها أقصر مسار. أوامر network تطابق عناوين الواجهات بقناع عكسي. على شبكة Ethernet يُنتخب DR وBDR ويصل الجوار إلى FULL. المسافة الإدارية 110.',
  devs: T2(), links: L2, addr: ADDR2,
  steps: [
    cli('R1', 'R1: عنونة الواجهتين', ['enable', ...R12BASE.R1]), cli('R2', 'R2: عنونة الواجهتين', ['enable', ...R12BASE.R2]),
    nic('PC-A', '192.168.10.10', '255.255.255.0', '192.168.10.1'), nic('PC-B', '192.168.20.20', '255.255.255.0', '192.168.20.1'),
    cli('R1', 'R1: OSPF 1، router-id 1.1.1.1', ['configure terminal', 'router ospf 1', 'router-id 1.1.1.1', 'network 192.168.10.0 0.0.0.255 area 0', 'network 10.0.12.0 0.0.0.3 area 0', 'passive-interface gigabitEthernet0/0', 'end']),
    cli('R2', 'R2: OSPF 1، router-id 2.2.2.2', ['configure terminal', 'router ospf 1', 'router-id 2.2.2.2', 'network 192.168.20.0 0.0.0.255 area 0', 'network 10.0.12.0 0.0.0.3 area 0', 'passive-interface gigabitEthernet0/0', 'end', 'show ip ospf neighbor', 'show ip route ospf', ...SAVE]),
    cli('R1', 'R1: الجوار والمسارات', ['show ip ospf neighbor', 'show ip route', 'show ip protocols', ...SAVE]),
    cmd('PC-A', ['ping 192.168.20.20', 'tracert 192.168.20.20']),
  ],
  checks: [{ ar: 'جوار OSPF بحالة FULL بين R1 وR2', en: 'OSPF neighbor FULL between R1 and R2', fn: () => (compute().ospf[devByName('R1').id] || { nbrs: [] }).nbrs.some(n => n.state === 'FULL') }, { ar: 'R1 تعلّم 192.168.20.0/24 بـOSPF', en: 'R1 learned 192.168.20.0/24 via OSPF', fn: () => routeHas('R1', 'O', '192.168.20.0') }, { ar: 'PC-A يصل إلى PC-B', en: 'PC-A reaches PC-B', ping: ['PC-A', '192.168.20.20'] }],
  qAr: ['هل يضيف أمر network مسارات بعيدة مباشرة؟', 'كيف يُختار router-id إذا لم يُضبط؟', 'لماذا نضع واجهة الحواسيب passive؟'] },

{ id: '14', ar: 'خدمتا DHCP وDNS', en: 'DHCP & DNS Services',
  goalAr: 'توزيع إعدادات الحواسيب تلقائياً، وحلّ اسم موقع ويب محلي.', goalEn: 'Allocate client settings automatically and resolve a local web name.',
  thAr: 'يؤجّر DHCP عنواناً ويعطي القناع والبوابة وخادم DNS. العناوين المستثناة تحمي عناوين الموجّه والخادم. أمر dns-server يخبر الحاسوب أين يسأل ولا ينشئ سجلات DNS؛ السجلات تُضاف في خدمة DNS على الخادم.',
  devs: [['R1', 'rt', 500, 110], ['S1', 'sw', 500, 270], ['PC-A', 'pc', 300, 450], ['PC-B', 'pc', 500, 470], ['SRV1', 'server', 720, 440]],
  links: [['S1', 'Fa0/24', 'R1', 'Gi0/0'], ['S1', 'Fa0/1', 'PC-A', 'Fa0'], ['S1', 'Fa0/2', 'PC-B', 'Fa0'], ['S1', 'Fa0/3', 'SRV1', 'Fa0']],
  addr: [['R1', 'G0/0', '192.168.10.1 /24', '—'], ['SRV1', 'Fa0', '192.168.10.5 /24', '192.168.10.1'], ['PC-A / PC-B', 'Fa0', 'DHCP: .21–.254 /24', 'DHCP option'], ['DNS record', 'lab.example.test', '192.168.10.5', 'A record']],
  steps: [
    nic('SRV1', '192.168.10.5', '255.255.255.0', '192.168.10.1', { dns: '192.168.10.5' }),
    { dev: 'SRV1', ar: 'SRV1: تشغيل DNS وإضافة lab.example.test وتشغيل HTTP', en: 'SRV1: DNS on with lab.example.test, HTTP on', svc: { dns: [['lab.example.test', '192.168.10.5']], http: true } },
    cli('R1', 'R1: الواجهة ومجمع DHCP باسم STUDENTS', ['enable', 'configure terminal', 'hostname R1', 'interface gigabitEthernet0/0', 'ip address 192.168.10.1 255.255.255.0', 'no shutdown', 'exit', 'ip dhcp excluded-address 192.168.10.1 192.168.10.20', 'ip dhcp pool STUDENTS', 'network 192.168.10.0 255.255.255.0', 'default-router 192.168.10.1', 'dns-server 192.168.10.5', 'domain-name example.test', 'end']),
    nic('PC-A', null, null, null, { dhcp: true }), nic('PC-B', null, null, null, { dhcp: true }),
    cli('R1', 'R1: عرض المجمع والإيجارات', ['show ip dhcp pool', 'show ip dhcp binding', ...SAVE]),
    cmd('PC-A', ['ipconfig /all', 'ping 192.168.10.5', 'ping lab.example.test', 'nslookup lab.example.test']),
    { dev: 'PC-A', ar: 'PC-A: فتح http://lab.example.test في المتصفح', en: 'PC-A: browse http://lab.example.test', web: 'http://lab.example.test' },
  ],
  checks: [{ ar: 'PC-A وPC-B حصلا على عنوانين ضمن .21–.254', en: 'PC-A and PC-B leased addresses in .21–.254', fn: () => ['PC-A', 'PC-B'].every(n => { const ip = devByName(n).nic.ip; return ip && sameNet(ip, '192.168.10.0', '255.255.255.0') && +ip.split('.')[3] >= 21; }) }, { ar: 'PC-A يحلّ lab.example.test', en: 'PC-A resolves lab.example.test', fn: () => dnsResolve(devByName('PC-A'), 'lab.example.test').ok }, { ar: 'صفحة الويب تفتح من PC-A', en: 'Web page opens on PC-A', fn: () => httpGet(devByName('PC-A'), 'http://lab.example.test').ok }],
  qAr: ['لماذا نستثني العناوين .1–.20؟', 'هل ينشئ أمر dns-server سجلات DNS؟', 'متى نحتاج ip helper-address؟'] },

{ id: '15', ar: 'ترجمة العناوين NAT وPAT', en: 'NAT & Port Address Translation',
  goalAr: 'تطبيق PAT لعدة حواسيب ومقارنته بالـNAT الساكن.', goalEn: 'Implement PAT for multiple clients and compare it with static NAT.',
  thAr: 'يغيّر NAT العناوين عند حدود الشبكة. NAT الساكن يربط عنواناً داخلياً بعنوان خارجي ثابت، وPAT (overload) يشارك عنواناً خارجياً واحداً بين عدة أجهزة بتمييز المنافذ. لا يحتاج الـISP مساراً للشبكة الخاصة لأن الردود تعود إلى العنوان المترجم.',
  devs: [['S1', 'sw', 250, 260], ['R1', 'rt', 440, 260], ['ISP', 'rt', 640, 260], ['WEB', 'server', 840, 260], ['PC-A', 'pc', 130, 440], ['PC-B', 'pc', 330, 450]],
  links: [['S1', 'Fa0/1', 'PC-A', 'Fa0'], ['S1', 'Fa0/2', 'PC-B', 'Fa0'], ['S1', 'Fa0/24', 'R1', 'Gi0/0'], ['R1', 'Gi0/1', 'ISP', 'Gi0/0'], ['ISP', 'Gi0/1', 'WEB', 'Fa0']],
  addr: [['R1', 'G0/0; G0/1', '192.168.10.1/24; 203.0.113.2/29', '203.0.113.1'], ['ISP', 'G0/0; G0/1', '203.0.113.1/29; 198.51.100.1/24', '—'], ['PC-A / PC-B', 'Fa0', '192.168.10.10 / .20; /24', '192.168.10.1'], ['WEB', 'Fa0', '198.51.100.10 /24', '198.51.100.1']],
  steps: [
    nic('WEB', '198.51.100.10', '255.255.255.0', '198.51.100.1'), { dev: 'WEB', ar: 'WEB: تشغيل HTTP', en: 'WEB: HTTP on', svc: { http: true } },
    cli('R1', 'R1: inside/outside وقائمة ACL 1 وPAT', ['enable', 'configure terminal', 'hostname R1', 'interface gigabitEthernet0/0', 'ip address 192.168.10.1 255.255.255.0', 'ip nat inside', 'no shutdown', 'exit', 'interface gigabitEthernet0/1', 'ip address 203.0.113.2 255.255.255.248', 'ip nat outside', 'no shutdown', 'exit', 'access-list 1 permit 192.168.10.0 0.0.0.255', 'ip nat inside source list 1 interface g0/1 overload', 'ip route 0.0.0.0 0.0.0.0 203.0.113.1', 'end']),
    cli('ISP', 'ISP: الواجهتان', ['enable', 'configure terminal', 'hostname ISP', 'interface gigabitEthernet0/0', 'ip address 203.0.113.1 255.255.255.248', 'no shutdown', 'exit', 'interface gigabitEthernet0/1', 'ip address 198.51.100.1 255.255.255.0', 'no shutdown', 'end']),
    nic('PC-A', '192.168.10.10', '255.255.255.0', '192.168.10.1'), nic('PC-B', '192.168.10.20', '255.255.255.0', '192.168.10.1'),
    cmd('PC-A', ['ping 198.51.100.10']), cmd('PC-B', ['ping 198.51.100.10']),
    cli('R1', 'R1: جدول الترجمات', ['show ip nat translations', 'show ip nat statistics']),
    cli('R1', 'مرحلة NAT الساكن لـPC-A', ['configure terminal', 'ip nat inside source static 192.168.10.10 203.0.113.3', 'end', 'show ip nat translations', ...SAVE]),
    cli('ISP', 'ISP: ping إلى العنوان الساكن 203.0.113.3', ['ping 203.0.113.3']),
  ],
  checks: [{ ar: 'PC-A يصل إلى WEB', en: 'PC-A reaches WEB', ping: ['PC-A', '198.51.100.10'] }, { ar: 'PC-B يصل إلى WEB', en: 'PC-B reaches WEB', ping: ['PC-B', '198.51.100.10'] }, { ar: 'جدول ترجمات R1 فيه مدخلات', en: 'R1 has translation entries', fn: () => devByName('R1').rt.nat.length > 0 }, { ar: 'ISP لا يملك مساراً إلى 192.168.10.0/24', en: 'ISP has no route to 192.168.10.0/24', fn: () => !routeHas('ISP', '', '192.168.10.0') }],
  qAr: ['ما الفرق بين NAT الساكن وPAT؟', 'لماذا لا يحتاج ISP مساراً إلى الشبكة الخاصة؟', 'ماذا يحدث لمدخلات PAT بعد انتهاء الحركة؟'] },

{ id: '16', ar: 'قوائم التحكم بالوصول ACL القياسية والموسّعة', en: 'Standard & Extended IPv4 ACLs',
  goalAr: 'الترشيح حسب المصدر بقائمة قياسية، ثم حسب البروتوكول والهدف بقائمة موسّعة.', goalEn: 'Filter by source with a standard ACL, then by protocol and destination with an extended ACL.',
  thAr: 'تُفحص مداخل الـACL من الأعلى إلى الأسفل، وفي نهايتها رفض ضمني. القائمة القياسية تفحص المصدر فقط فتوضع قرب الهدف، والموسّعة تفحص المصدر والهدف والبروتوكول والمنفذ فتوضع قرب المصدر.',
  devs: [['R1', 'rt', 500, 140], ['S1', 'sw', 300, 290], ['S2', 'sw', 700, 290], ['PC-A', 'pc', 190, 450], ['PC-B', 'pc', 400, 460], ['WEB', 'server', 800, 450]],
  links: [['S1', 'Fa0/24', 'R1', 'Gi0/0'], ['S2', 'Fa0/24', 'R1', 'Gi0/1'], ['S1', 'Fa0/1', 'PC-A', 'Fa0'], ['S1', 'Fa0/2', 'PC-B', 'Fa0'], ['S2', 'Fa0/1', 'WEB', 'Fa0']],
  addr: [['R1', 'G0/0; G0/1', '192.168.10.1/24; 192.168.20.1/24', '—'], ['PC-A', 'Fa0', '192.168.10.10 /24', '192.168.10.1'], ['PC-B', 'Fa0', '192.168.10.20 /24', '192.168.10.1'], ['WEB', 'Fa0', '192.168.20.10 /24', '192.168.20.1']],
  steps: [
    nic('PC-A', '192.168.10.10', '255.255.255.0', '192.168.10.1'), nic('PC-B', '192.168.10.20', '255.255.255.0', '192.168.10.1'), nic('WEB', '192.168.20.10', '255.255.255.0', '192.168.20.1'), { dev: 'WEB', ar: 'WEB: تشغيل HTTP', en: 'WEB: HTTP on', svc: { http: true } },
    cli('R1', 'R1: الواجهتان', ['enable', 'configure terminal', 'hostname R1', 'interface gigabitEthernet0/0', 'ip address 192.168.10.1 255.255.255.0', 'no shutdown', 'exit', 'interface gigabitEthernet0/1', 'ip address 192.168.20.1 255.255.255.0', 'no shutdown', 'end']),
    cmd('PC-A', ['ping 192.168.20.10'], 'PC-A: الاتصال قبل القوائم'),
    cli('R1', 'المرحلة A: قائمة قياسية 10 خارجة على G0/1', ['configure terminal', 'access-list 10 deny host 192.168.10.10', 'access-list 10 permit any', 'interface gigabitEthernet0/1', 'ip access-group 10 out', 'end']),
    cmd('PC-A', ['ping 192.168.20.10'], 'PC-A: محجوب'), cmd('PC-B', ['ping 192.168.20.10'], 'PC-B: مسموح'),
    cli('R1', 'المرحلة B: إزالة القائمة 10 وتطبيق WEB_POLICY داخلة على G0/0', ['configure terminal', 'interface gigabitEthernet0/1', 'no ip access-group 10 out', 'exit', 'ip access-list extended WEB_POLICY', 'permit tcp host 192.168.10.10 host 192.168.20.10 eq 80', 'deny ip host 192.168.10.10 host 192.168.20.10', 'permit ip any any', 'exit', 'interface gigabitEthernet0/0', 'ip access-group WEB_POLICY in', 'end']),
    cmd('PC-A', ['ping 192.168.20.10'], 'PC-A: ping محجوب'),
    { dev: 'PC-A', ar: 'PC-A: HTTP إلى WEB مسموح', en: 'PC-A: HTTP to WEB permitted', web: 'http://192.168.20.10' },
    cli('R1', 'R1: العدّادات', ['show access-lists', 'show ip interface gigabitEthernet0/0', ...SAVE]),
  ],
  checks: [{ ar: 'PC-A لا يستطيع ping إلى WEB', en: 'PC-A cannot ping WEB', ping: ['PC-A', '192.168.20.10'], expect: false }, { ar: 'PC-A يفتح صفحة WEB (HTTP)', en: 'PC-A opens the WEB page (HTTP)', fn: () => httpGet(devByName('PC-A'), 'http://192.168.20.10').ok }, { ar: 'PC-B يصل إلى WEB', en: 'PC-B reaches WEB', ping: ['PC-B', '192.168.20.10'] }],
  qAr: ['لماذا يجب أن يسبق سطر HTTP المسموح سطرَ الرفض؟', 'أين توضع القائمة القياسية ولماذا؟', 'ما دور السطر الأخير permit ip any any؟'] },

{ id: '17', ar: 'عنونة IPv6 والتوجيه الساكن', en: 'IPv6 Addressing & Static Routing',
  goalAr: 'إعداد شبكات /64 وبوابات link-local ومسارات IPv6 ساكنة في الاتجاهين.', goalEn: 'Configure /64 LANs, link-local gateways and bidirectional IPv6 static routes.',
  thAr: 'عنوان IPv6 من 128 بتاً بالست عشري، وتُختصر الأصفار بـ::. لكل واجهة عنوان link-local يبدأ بـFE80. يجب تفعيل ipv6 unicast-routing ليوجّه الموجّه حزم IPv6. بوابة الحاسوب هنا FE80::1.',
  devs: T2(), links: L2,
  addr: [['R1', 'G0/0; G0/1', '2001:db8:10::1/64; 2001:db8:12::1/64', 'LAN LL: FE80::1'], ['R2', 'G0/0; G0/1', '2001:db8:20::1/64; 2001:db8:12::2/64', 'LAN LL: FE80::1'], ['PC-A', 'Fa0', '2001:db8:10::10 /64', 'FE80::1'], ['PC-B', 'Fa0', '2001:db8:20::20 /64', 'FE80::1']],
  steps: [
    cli('R1', 'R1: عناوين IPv6 والمسار الساكن', ['enable', 'configure terminal', 'hostname R1', 'ipv6 unicast-routing', 'interface gigabitEthernet0/0', 'ipv6 address 2001:db8:10::1/64', 'ipv6 address FE80::1 link-local', 'no shutdown', 'exit', 'interface gigabitEthernet0/1', 'ipv6 address 2001:db8:12::1/64', 'no shutdown', 'exit', 'ipv6 route 2001:db8:20::/64 2001:db8:12::2', 'end']),
    cli('R2', 'R2: عناوين IPv6 والمسار الساكن', ['enable', 'configure terminal', 'hostname R2', 'ipv6 unicast-routing', 'interface gigabitEthernet0/0', 'ipv6 address 2001:db8:20::1/64', 'ipv6 address FE80::1 link-local', 'no shutdown', 'exit', 'interface gigabitEthernet0/1', 'ipv6 address 2001:db8:12::2/64', 'no shutdown', 'exit', 'ipv6 route 2001:db8:10::/64 2001:db8:12::1', 'end', 'show ipv6 interface brief', 'show ipv6 route', ...SAVE]),
    { dev: 'PC-A', ar: 'PC-A: IPv6 2001:db8:10::10/64 والبوابة FE80::1', en: 'PC-A: IPv6 2001:db8:10::10/64, gateway FE80::1', nic: { v6: '2001:db8:10::10', v6pl: 64, gw6: 'FE80::1' } },
    { dev: 'PC-B', ar: 'PC-B: IPv6 2001:db8:20::20/64 والبوابة FE80::1', en: 'PC-B: IPv6 2001:db8:20::20/64, gateway FE80::1', nic: { v6: '2001:db8:20::20', v6pl: 64, gw6: 'FE80::1' } },
    cmd('PC-A', ['ping FE80::1', 'ping 2001:db8:20::20']),
    cli('R1', 'R1: جدول الجيران', ['show ipv6 neighbors', ...SAVE]),
  ],
  checks: [{ ar: 'PC-A يصل إلى PC-B بـIPv6', en: 'PC-A reaches PC-B over IPv6', ping6: ['PC-A', '2001:db8:20::20'] }, { ar: 'R1 يحوي مساراً ساكناً إلى 2001:DB8:20::/64', en: 'R1 has a static route to 2001:DB8:20::/64', fn: () => (compute().rtab6[devByName('R1').id] || []).some(r => r.code === 'S') }],
  qAr: ['اكتب الصيغة الكاملة والمختصرة لعنوان واحد.', 'لماذا يمكن أن تكون البوابة FE80::1 في شبكتين مختلفتين؟', 'ماذا يحتاج المسار إذا كانت القفزة التالية link-local؟'] },

{ id: '18', ar: 'استكشاف أعطال الشبكة بمنهجية', en: 'Structured Network Troubleshooting',
  goalAr: 'تشخيص أعطال محقونة بالأدلة وتغيير متغير واحد في كل مرة.', goalEn: 'Diagnose injected faults using evidence and change one variable at a time.',
  thAr: 'افصل العَرَض عن السبب: اجمع الأدلة بأوامر show وping وtracert، حدّد الطبقة المشتبه بها، أصلح شيئاً واحداً ثم أعد الاختبار. سجّل لكل عطل: العَرَض، الطبقة، الدليل، السبب، الإصلاح، نتيجة الاختبار.',
  devs: [['R1', 'rt', 500, 120], ['S1', 'sw', 500, 290], ['PC-A', 'pc', 320, 450], ['PC-B', 'pc', 680, 450]],
  links: [['S1', 'Gi0/1', 'R1', 'Gi0/0'], ['S1', 'Fa0/1', 'PC-A', 'Fa0'], ['S1', 'Fa0/2', 'PC-B', 'Fa0']],
  addr: [['R1', 'G0/0.10; G0/0.20', '192.168.10.1/24; 192.168.20.1/24', '—'], ['PC-A', 'Fa0', '192.168.10.10 /24', '192.168.10.1'], ['PC-B', 'Fa0', '192.168.20.20 /24', '192.168.20.1']],
  steps: [
    cli('S1', 'خط الأساس: إعداد S1 (تجربة 10)', ['enable', 'configure terminal', 'hostname S1', 'vlan 10', 'exit', 'vlan 20', 'exit', 'interface fastEthernet 0/1', 'switchport mode access', 'switchport access vlan 10', 'exit', 'interface fastEthernet 0/2', 'switchport mode access', 'switchport access vlan 20', 'exit', 'interface gigabitEthernet0/1', 'switchport mode trunk', 'switchport trunk allowed vlan 10,20', 'end']),
    cli('R1', 'خط الأساس: إعداد R1 (تجربة 10)', ['enable', 'configure terminal', 'hostname R1', 'interface gigabitEthernet0/0', 'no shutdown', 'exit', 'interface gigabitEthernet0/0.10', 'encapsulation dot1Q 10', 'ip address 192.168.10.1 255.255.255.0', 'exit', 'interface gigabitEthernet0/0.20', 'encapsulation dot1Q 20', 'ip address 192.168.20.1 255.255.255.0', 'end']),
    nic('PC-A', '192.168.10.10', '255.255.255.0', '192.168.10.1'), nic('PC-B', '192.168.20.20', '255.255.255.0', '192.168.20.1'),
    cmd('PC-A', ['ping 192.168.20.20'], 'إثبات خط الأساس'),
    cli('S1', 'العطل A: حذف VLAN 20 من الـtrunk', ['configure terminal', 'interface gigabitEthernet0/1', 'switchport trunk allowed vlan 10', 'end']),
    cmd('PC-A', ['ping 192.168.10.1', 'ping 192.168.20.20'], 'العَرَض: البوابة تعمل لكن PC-B لا'),
    cli('S1', 'التشخيص والإصلاح A', ['show interfaces trunk', 'configure terminal', 'interface gigabitEthernet0/1', 'switchport trunk allowed vlan 10,20', 'end']),
    cli('R1', 'العطل B: إطفاء الواجهة الفيزيائية G0/0', ['configure terminal', 'interface gigabitEthernet0/0', 'shutdown', 'end', 'show ip interface brief']),
    cli('R1', 'الإصلاح B', ['configure terminal', 'interface gigabitEthernet0/0', 'no shutdown', 'end']),
    nic('PC-B', '192.168.20.20', '255.255.255.0', '192.168.20.254'),
    cmd('PC-A', ['ping 192.168.20.20'], 'العطل C: بوابة PC-B خاطئة (192.168.20.254)'),
    nic('PC-B', '192.168.20.20', '255.255.255.0', '192.168.20.1'),
    cmd('PC-A', ['ping 192.168.20.20'], 'الإصلاح C وإعادة الاختبار'),
  ],
  checks: [{ ar: 'بعد الإصلاحات: PC-A يصل إلى PC-B', en: 'After repairs: PC-A reaches PC-B', ping: ['PC-A', '192.168.20.20'] }, { ar: 'الـtrunk يسمح بـ10 و20', en: 'Trunk allows 10 and 20', fn: () => { const a = swOf('S1').cfg.ifs['Gi0/1'].allowed; return !a || (a.includes(10) && a.includes(20)); } }, { ar: 'R1 G0/0 مفعّلة', en: 'R1 G0/0 is up', fn: () => !devByName('R1').cfg.ifs['Gi0/0'].shutdown }],
  qAr: ['في العطل C لماذا قد ينجح ping داخل الشبكة ويفشل خارجها؟', 'أي أمر كشف العطل A مباشرة؟', 'لماذا نغيّر متغيراً واحداً في كل مرة؟'] },

{ id: 'P', ar: 'شبكة قسم متكاملة', en: 'Departmental network',
  goalAr: 'دمج VLANs وLACP وRouter-on-a-Stick وOSPF وDHCP/DNS وPAT وACL وSSH في شبكة قسم صغيرة، وإثبات الحركة المسموحة والممنوعة.', goalEn: 'Integrate VLANs, LACP, Router-on-a-Stick, OSPF, DHCP/DNS, PAT, ACLs and SSH in a small departmental network.',
  thAr: 'يوجّه CAMPUS بين VLANs المستخدمين والخوادم ويعلن الشبكات الداخلية إلى EDGE بـOSPF. يعلن EDGE مساراً افتراضياً ويترجم المصادر الداخلية نحو ISP. قائمة STUDENT_IN تحمي الموظفين وتسمح بـDNS وHTTP إلى الخادم الداخلي. حزمة LACP بين المبدّلين توفّر المرونة.',
  devs: [['S1', 'sw', 300, 250], ['S2', 'sw', 120, 250], ['CAMPUS', 'rt', 470, 120], ['EDGE', 'rt', 680, 120], ['ISP', 'rt', 880, 120], ['WEB', 'server', 880, 300], ['STUDENT-A', 'pc', 300, 460], ['SRV', 'server', 470, 400], ['STUDENT-B', 'pc', 60, 450], ['ADMIN', 'pc', 190, 470]],
  links: [['S1', 'Gi0/1', 'S2', 'Gi0/1'], ['S1', 'Gi0/2', 'S2', 'Gi0/2'], ['S1', 'Fa0/24', 'CAMPUS', 'Gi0/0'], ['S1', 'Fa0/1', 'STUDENT-A', 'Fa0'], ['S2', 'Fa0/1', 'STUDENT-B', 'Fa0'], ['S2', 'Fa0/2', 'ADMIN', 'Fa0'], ['S1', 'Fa0/3', 'SRV', 'Fa0'], ['CAMPUS', 'Gi0/1', 'EDGE', 'Gi0/0'], ['EDGE', 'Gi0/1', 'ISP', 'Gi0/0'], ['ISP', 'Gi0/1', 'WEB', 'Fa0']],
  addr: [['CAMPUS G0/0.10/.20/.30/.99', '', '192.168.10/20/30/99.1 /24', 'gateways'], ['CAMPUS G0/1', '', '10.0.0.1/30', 'To EDGE'], ['EDGE G0/0; G0/1', '', '10.0.0.2/30; 203.0.113.2/30', ''], ['ISP G0/0; G0/1', '', '203.0.113.1/30; 198.51.100.1/24', ''], ['S1 / S2 VLAN 99', '', '192.168.99.2 / .3', '192.168.99.1'], ['SRV', 'Fa0', '192.168.30.10/24', '192.168.30.1'], ['WEB', 'Fa0', '198.51.100.10/24', '198.51.100.1'], ['STUDENT-A / B', 'Fa0', 'DHCP 192.168.10.0/24', '192.168.10.1'], ['ADMIN', 'Fa0', '192.168.20.10/24', '192.168.20.1']],
  steps: [
    ...['S1', 'S2'].map(s => cli(s, `${s}: VLANs والحزمة وأمن المنفذ وSSH`, ['enable', 'configure terminal', 'hostname ' + s, 'vlan 10', 'exit', 'vlan 20', 'exit', 'vlan 30', 'exit', 'vlan 99', 'exit', 'interface range gigabitEthernet0/1 - 2', 'switchport mode trunk', 'switchport trunk allowed vlan 10,20,30,99', 'channel-group 1 mode active', 'exit', 'interface port-channel 1', 'switchport mode trunk', 'switchport trunk allowed vlan 10,20,30,99', 'exit', 'interface fastEthernet 0/1', 'switchport mode access', 'switchport access vlan 10', 'spanning-tree portfast', 'switchport port-security', 'switchport port-security mac-address sticky', 'exit', 'interface vlan 99', 'ip address 192.168.99.' + (s === 'S1' ? 2 : 3) + ' 255.255.255.0', 'no shutdown', 'exit', 'ip default-gateway 192.168.99.1', 'ip domain-name wasit.example.test', 'username admin privilege 15 secret LabAdmin2026', 'enable secret LabEnable2026', 'crypto key generate rsa', '2048', 'ip ssh version 2', 'line vty 0 15', 'login local', 'transport input ssh', 'end'])),
    cli('S1', 'S1 فقط: trunk نحو CAMPUS ومنفذ SRV', ['configure terminal', 'interface fastEthernet 0/24', 'switchport mode trunk', 'switchport trunk allowed vlan 10,20,30,99', 'exit', 'interface fastEthernet 0/3', 'switchport mode access', 'switchport access vlan 30', 'end', ...SAVE]),
    cli('S2', 'S2 فقط: منفذ ADMIN في VLAN 20', ['configure terminal', 'interface fastEthernet 0/2', 'switchport mode access', 'switchport access vlan 20', 'end', ...SAVE]),
    cli('CAMPUS', 'CAMPUS: الواجهات الفرعية وOSPF وDHCP', ['enable', 'configure terminal', 'hostname CAMPUS', 'interface gigabitEthernet0/0', 'no shutdown', 'exit', 'interface gigabitEthernet0/0.10', 'encapsulation dot1Q 10', 'ip address 192.168.10.1 255.255.255.0', 'exit', 'interface gigabitEthernet0/0.20', 'encapsulation dot1Q 20', 'ip address 192.168.20.1 255.255.255.0', 'exit', 'interface gigabitEthernet0/0.30', 'encapsulation dot1Q 30', 'ip address 192.168.30.1 255.255.255.0', 'exit', 'interface gigabitEthernet0/0.99', 'encapsulation dot1Q 99', 'ip address 192.168.99.1 255.255.255.0', 'exit', 'interface gigabitEthernet0/1', 'ip address 10.0.0.1 255.255.255.252', 'no shutdown', 'exit', 'router ospf 1', 'router-id 1.1.1.1', 'passive-interface default', 'no passive-interface gigabitEthernet0/1', 'network 10.0.0.0 0.0.0.3 area 0', 'network 192.168.10.0 0.0.0.255 area 0', 'network 192.168.20.0 0.0.0.255 area 0', 'network 192.168.30.0 0.0.0.255 area 0', 'network 192.168.99.0 0.0.0.255 area 0', 'exit', 'ip dhcp excluded-address 192.168.10.1 192.168.10.20', 'ip dhcp pool STUDENTS', 'network 192.168.10.0 255.255.255.0', 'default-router 192.168.10.1', 'dns-server 192.168.30.10', 'end']),
    cli('EDGE', 'EDGE: NAT/PAT والمسار الافتراضي وOSPF', ['enable', 'configure terminal', 'hostname EDGE', 'interface gigabitEthernet0/0', 'ip address 10.0.0.2 255.255.255.252', 'ip nat inside', 'no shutdown', 'exit', 'interface gigabitEthernet0/1', 'ip address 203.0.113.2 255.255.255.252', 'ip nat outside', 'no shutdown', 'exit', 'ip route 0.0.0.0 0.0.0.0 203.0.113.1', 'access-list 1 permit 192.168.10.0 0.0.0.255', 'access-list 1 permit 192.168.20.0 0.0.0.255', 'access-list 1 permit 192.168.30.0 0.0.0.255', 'access-list 1 permit 192.168.99.0 0.0.0.255', 'ip nat inside source list 1 interface g0/1 overload', 'router ospf 1', 'router-id 2.2.2.2', 'network 10.0.0.0 0.0.0.3 area 0', 'default-information originate', 'end']),
    cli('ISP', 'ISP: الواجهتان', ['enable', 'configure terminal', 'hostname ISP', 'interface gigabitEthernet0/0', 'ip address 203.0.113.1 255.255.255.252', 'no shutdown', 'exit', 'interface gigabitEthernet0/1', 'ip address 198.51.100.1 255.255.255.0', 'no shutdown', 'end']),
    nic('SRV', '192.168.30.10', '255.255.255.0', '192.168.30.1', { dns: '192.168.30.10' }),
    { dev: 'SRV', ar: 'SRV: DNS (portal وoutside) وHTTP', en: 'SRV: DNS (portal, outside) and HTTP', svc: { dns: [['portal.example.test', '192.168.30.10'], ['outside.example.test', '198.51.100.10']], http: true } },
    nic('WEB', '198.51.100.10', '255.255.255.0', '198.51.100.1'), { dev: 'WEB', ar: 'WEB: تشغيل HTTP', en: 'WEB: HTTP on', svc: { http: true } },
    nic('ADMIN', '192.168.20.10', '255.255.255.0', '192.168.20.1', { dns: '192.168.30.10' }),
    nic('STUDENT-A', null, null, null, { dhcp: true }), nic('STUDENT-B', null, null, null, { dhcp: true }),
    cli('CAMPUS', 'CAMPUS: قائمة STUDENT_IN بعد نجاح خط الأساس', ['configure terminal', 'ip access-list extended STUDENT_IN', 'permit udp any eq 68 any eq 67', 'permit udp 192.168.10.0 0.0.0.255 host 192.168.30.10 eq 53', 'permit tcp 192.168.10.0 0.0.0.255 host 192.168.30.10 eq 53', 'permit tcp 192.168.10.0 0.0.0.255 host 192.168.30.10 eq 80', 'deny ip 192.168.10.0 0.0.0.255 192.168.20.0 0.0.0.255', 'deny ip 192.168.10.0 0.0.0.255 192.168.30.0 0.0.0.255', 'deny ip 192.168.10.0 0.0.0.255 192.168.99.0 0.0.0.255', 'permit ip 192.168.10.0 0.0.0.255 any', 'exit', 'interface gigabitEthernet0/0.10', 'ip access-group STUDENT_IN in', 'end', 'show ip ospf neighbor', 'show ip route', ...SAVE]),
    cmd('STUDENT-A', ['ipconfig /all', 'ping 192.168.20.10', 'ping 192.168.30.10']),
    { dev: 'STUDENT-A', ar: 'STUDENT-A: http://portal.example.test', en: 'STUDENT-A: http://portal.example.test', web: 'http://portal.example.test' },
    { dev: 'STUDENT-B', ar: 'STUDENT-B: http://outside.example.test', en: 'STUDENT-B: http://outside.example.test', web: 'http://outside.example.test' },
    cmd('ADMIN', ['ssh -l admin 192.168.99.2', 'LabAdmin2026', 'show etherchannel summary', 'exit']),
    cli('EDGE', 'EDGE: المسارات والترجمات', ['show ip route', 'show ip nat translations', ...SAVE]),
  ],
  checks: [
    { ar: 'الطلاب حصلوا على عناوين DHCP', en: 'Students leased DHCP addresses', fn: () => ['STUDENT-A', 'STUDENT-B'].every(n => { const ip = devByName(n).nic.ip; return ip && ip.startsWith('192.168.10.'); }) },
    { ar: 'CAMPUS ↔ EDGE جوار FULL', en: 'CAMPUS ↔ EDGE neighbor FULL', fn: () => (compute().ospf[devByName('CAMPUS').id] || { nbrs: [] }).nbrs.some(n => n.state === 'FULL') },
    { ar: 'CAMPUS لديه مسار افتراضي O*E2', en: 'CAMPUS has default O*E2', fn: () => (compute().rtab[devByName('CAMPUS').id] || []).some(r => r.code === 'O*E2') },
    { ar: 'Po1 قيد العمل في S1 وS2', en: 'Po1 in use on S1 and S2', fn: () => ['S1', 'S2'].every(s => { const e = compute().ec[swOf(s).id]; return e && e.Po1 && e.Po1.up; }) },
    { ar: 'الطالب يفتح portal.example.test', en: 'Student opens portal.example.test', fn: () => httpGet(devByName('STUDENT-A'), 'http://portal.example.test').ok },
    { ar: 'الطالب لا يصل إلى ADMIN (192.168.20.10)', en: 'Student cannot reach ADMIN', ping: ['STUDENT-A', '192.168.20.10'], expect: false },
    { ar: 'الطالب لا يستطيع ping إلى SRV', en: 'Student cannot ping SRV', ping: ['STUDENT-A', '192.168.30.10'], expect: false },
    { ar: 'الطالب يفتح outside.example.test عبر PAT', en: 'Student opens outside.example.test through PAT', fn: () => httpGet(devByName('STUDENT-B'), 'http://outside.example.test').ok },
    { ar: 'ADMIN يصل إلى S1 (192.168.99.2)', en: 'ADMIN reaches S1 (192.168.99.2)', ping: ['ADMIN', '192.168.99.2'] },
  ],
  qAr: ['لماذا قد يكون نجاح HTTP مع فشل ping نتيجة صحيحة؟', 'لماذا لا يحتاج ISP مساراً للشبكات الخاصة؟', 'أطفئ عضواً في حزمة LACP وأثبت استمرار الاتصال.'] },
];
/* ---------- workspace UI ---------- */
const UI = { tool: 'select', cableA: null, sim: false, queue: [], evlog: [], t0: 0, playing: false, wins: {}, exp: null, busy: false, z: 10, filt: { ARP: 1, ICMP: 1, DHCP: 1, DNS: 1, HTTP: 1, TCP: 1, TELNET: 1, SSH: 1, UDP: 1, ICMPv6: 1 } };
const NS = 'http://www.w3.org/2000/svg';
const $ = (s, r = document) => r.querySelector(s);
const h = (tag, attrs = {}, html) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) { if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v); } if (html != null) e.innerHTML = html; return e; };
const PCOL = { ARP: '#2e9e44', ICMP: '#d4a017', DHCP: '#8e44ad', DNS: '#2980b9', HTTP: '#16a085', TCP: '#7f8c8d', TELNET: '#c0392b', SSH: '#34495e', UDP: '#95a5a6', ICMPv6: '#e67e22' };

function icon(type) {
  if (type === 'rt') return `<g class="ic"><ellipse cx="0" cy="10" rx="30" ry="10" fill="#1b5f93"/><rect x="-30" y="-4" width="60" height="14" fill="#2a7fc0"/><ellipse cx="0" cy="-4" rx="30" ry="10" fill="#4aa3e0" stroke="#1b5f93"/><path d="M-14 -8 l8 3 M-14 -8 l3 -3 M14 0 l-8 -3 M14 0 l-3 3 M-4 2 l-8 3 M-4 2 l-3 -3 M4 -10 l8 -3 M4 -10 l3 3" stroke="#fff" stroke-width="2.2" fill="none" stroke-linecap="round"/></g>`;
  if (type === 'sw') return `<g class="ic"><path d="M-30 -6 l8 -8 h52 l-8 8 z" fill="#4aa3e0" stroke="#1b5f93"/><rect x="-30" y="-6" width="52" height="18" fill="#2a7fc0" stroke="#1b5f93"/><path d="M22 -6 l8 -8 v18 l-8 8 z" fill="#1b5f93"/><path d="M-22 -11 h14 m-3 -2 l3 2 l-3 2 M10 -9 h-14 m3 -2 l-3 2 l3 2" stroke="#fff" stroke-width="2" fill="none"/></g>`;
  if (type === 'server') return `<g class="ic"><rect x="-14" y="-24" width="28" height="44" rx="3" fill="#dfe6ec" stroke="#5d6d7e"/><rect x="-10" y="-19" width="20" height="5" fill="#5d6d7e"/><rect x="-10" y="-11" width="20" height="5" fill="#5d6d7e"/><rect x="-10" y="-3" width="20" height="5" fill="#5d6d7e"/><circle cx="6" cy="12" r="2.4" fill="#2ecc71"/></g>`;
  return `<g class="ic"><rect x="-22" y="-22" width="44" height="30" rx="3" fill="#dfe6ec" stroke="#5d6d7e"/><rect x="-18" y="-18" width="36" height="22" fill="#2c3e50"/><path d="M-18 -18 l36 22" stroke="#34495e"/><rect x="-5" y="8" width="10" height="7" fill="#aab7c4"/><rect x="-16" y="15" width="32" height="4" rx="2" fill="#aab7c4"/></g>`;
}
const MODEL = { rt: '2911', sw: '2960-24TT', pc: 'PC-PT', server: 'Server-PT' };

function nlabInit(root) {
  setTimeout(nAdapter, 0);
  root.innerHTML = `
  <div class="nl-top">
    <button class="nl-b" id="nlSeries">📚 ${L('سلسلة التجارب', 'Experiments')}</button>
    <label class="nl-exp">${L('التجربة', 'Experiment')}: <select id="nlExp"></select></label>
    <button class="nl-b" id="nlReset" title="${L('إعادة التجربة من البداية', 'Restart the experiment')}">↺ ${L('من جديد', 'Restart')}</button>
    <span class="nl-sep"></span>
    <button class="nl-b on" id="nlRT">⏱ ${L('الوقت الحقيقي', 'Realtime')}</button>
    <button class="nl-b" id="nlSIM">🔬 ${L('المحاكاة', 'Simulation')}</button>
    <span class="nl-sep"></span>
    <button class="nl-b" id="nlSave">💾 ${L('حفظ', 'Save')}</button>
    <button class="nl-b" id="nlLoad">📂 ${L('استرجاع', 'Load')}</button>
    <button class="nl-b" id="nlExport">⬇ ${L('تصدير', 'Export')}</button>
    <button class="nl-b" id="nlImport">⬆ ${L('استيراد', 'Import')}</button>
    <button class="nl-b" id="nlFull">⛶</button>
  </div>
  <div class="nl-main">
    <aside class="nl-side" id="nlSide"></aside>
    <div class="nl-stagewrap">
      <div class="nl-pal" id="nlPal">
        <button class="nl-pb on" data-tool="select" title="${L('تحديد وتحريك', 'Select / move')}">🖱<small>${L('تحديد', 'Select')}</small></button>
        <button class="nl-pb" data-tool="add:rt" title="Router 2911"><svg viewBox="-34 -22 68 44">${icon('rt')}</svg><small>${L('موجّه', 'Router')}</small></button>
        <button class="nl-pb" data-tool="add:sw" title="Switch 2960"><svg viewBox="-34 -22 68 44">${icon('sw')}</svg><small>${L('مبدّل', 'Switch')}</small></button>
        <button class="nl-pb" data-tool="add:pc" title="PC"><svg viewBox="-34 -26 68 50">${icon('pc')}</svg><small>PC</small></button>
        <button class="nl-pb" data-tool="add:server" title="Server"><svg viewBox="-34 -26 68 50">${icon('server')}</svg><small>${L('خادم', 'Server')}</small></button>
        <button class="nl-pb" data-tool="cable" title="${L('كابل نحاسي (اختيار تلقائي للنوع)', 'Copper cable (automatic type)')}">〰<small>${L('كابل', 'Cable')}</small></button>
        <button class="nl-pb" data-tool="delete" title="${L('حذف جهاز أو كابل', 'Delete a device or cable')}">✖<small>${L('حذف', 'Delete')}</small></button>
        <span class="nl-zoom"><button class="nl-pb sm" id="nlZin" title="${L('تكبير', 'Zoom in')}">＋</button><button class="nl-pb sm" id="nlZout" title="${L('تصغير', 'Zoom out')}">－</button><button class="nl-pb sm" id="nlZfit" title="${L('ملاءمة الطوبولوجيا', 'Fit topology')}">⤢</button></span>
        <label class="nl-chk"><input type="checkbox" id="nlLbl" checked> ${L('أسماء المنافذ', 'Port labels')}</label>
        <span class="nl-hint" id="nlHint"></span>
      </div>
      <div class="nl-stage" id="nlStage">
        <svg id="nlSvg" viewBox="0 0 1000 560" preserveAspectRatio="xMidYMid meet"><g id="nlLinks"></g><g id="nlDevs"></g><g id="nlPk"></g></svg>
        <div class="nl-pop" id="nlPop" hidden></div>
      </div>
      <div class="nl-simp" id="nlSimP" hidden>
        <div class="nl-simc"><b>${L('قائمة الأحداث', 'Event list')}</b>
          <button class="nl-b" id="nlPlay">▶ ${L('تشغيل', 'Play')}</button><button class="nl-b" id="nlStep">⏭ ${L('خطوة', 'Capture / Forward')}</button><button class="nl-b" id="nlClr">🗑 ${L('مسح', 'Reset')}</button>
          <span class="nl-filt" id="nlFilt"></span></div>
        <div class="nl-evw"><table class="nl-ev"><thead><tr><th>${L('الزمن', 'Time')} (s)</th><th>${L('آخر جهاز', 'Last device')}</th><th>${L('عند الجهاز', 'At device')}</th><th>${L('النوع', 'Type')}</th></tr></thead><tbody id="nlEvB"></tbody></table></div>
      </div>
    </div>
  </div>
  <div id="nlWins"></div>
  <div class="nl-series" id="nlSer" hidden></div>
  <input type="file" id="nlFile" accept=".json,.nlab" hidden>`;
  UI.root = root; UI.svg = $('#nlSvg', root);
  const sel = $('#nlExp', root);
  sel.innerHTML = `<option value="free">${L('مساحة عمل حرّة', 'Free workspace')}</option>` + EXPS.map(e => `<option value="${e.id}">${e.id === 'P' ? L('المشروع النهائي', 'Final project') : L('التجربة', 'Exp') + ' ' + e.id} · ${L(e.ar, e.en)}</option>`).join('');
  sel.onchange = () => loadExp(sel.value, UI.build);
  $('#nlReset', root).onclick = () => loadExp(sel.value, UI.build);
  $('#nlSeries', root).onclick = () => seriesView(true);
  $('#nlRT', root).onclick = () => setSim(false); $('#nlSIM', root).onclick = () => setSim(true);
  $('#nlSave', root).onclick = () => { try { localStorage.setItem('nlab.save', serialize()); flash(L('حُفظت مساحة العمل في هذا المتصفح', 'Workspace saved in this browser')); } catch (e) { flash('localStorage ✗'); } };
  $('#nlLoad', root).onclick = () => { try { const s = localStorage.getItem('nlab.save'); if (s) { deserialize(s); flash(L('استُرجعت مساحة العمل', 'Workspace restored')); } else flash(L('لا يوجد حفظ سابق', 'Nothing saved yet')); } catch (e) { flash('✗'); } };
  $('#nlExport', root).onclick = () => { const b = new Blob([serialize()], { type: 'application/json' }); const a = h('a', { href: URL.createObjectURL(b), download: 'network-lab.nlab' }); document.body.appendChild(a); a.click(); a.remove(); };
  $('#nlImport', root).onclick = () => $('#nlFile', root).click();
  $('#nlFile', root).onchange = e => { const f = e.target.files[0]; if (!f) return; f.text().then(t => { try { deserialize(t); flash(L('تم الاستيراد', 'Imported')); } catch (x) { flash('✗ ' + x.message); } }); };
  $('#nlFull', root).onclick = () => { const el = root; if (document.fullscreenElement) document.exitFullscreen(); else if (el.requestFullscreen) el.requestFullscreen(); };
  $('#nlLbl', root).onchange = () => render();
  root.querySelectorAll('.nl-pb').forEach(b => b.onclick = () => setTool(b.dataset.tool));
  $('#nlPlay', root).onclick = () => { UI.playing = !UI.playing; $('#nlPlay', root).textContent = UI.playing ? '⏸ ' + L('إيقاف', 'Pause') : '▶ ' + L('تشغيل', 'Play'); if (UI.playing) pump(); };
  $('#nlStep', root).onclick = () => stepOnce();
  $('#nlClr', root).onclick = () => { UI.queue = []; UI.evlog = []; $('#nlEvB', root).innerHTML = ''; $('#nlPk', root).innerHTML = ''; };
  $('#nlFilt', root).innerHTML = Object.keys(UI.filt).map(k => `<label style="color:${PCOL[k]}"><input type="checkbox" data-f="${k}" checked>${k}</label>`).join(' ');
  $('#nlFilt', root).onchange = e => { const k = e.target.dataset.f; if (k) UI.filt[k] = e.target.checked ? 1 : 0; };
  stageEvents();
  $('#nlZin', root).onclick = () => zoomBy(0.8); $('#nlZout', root).onclick = () => zoomBy(1.25); $('#nlZfit', root).onclick = () => fitView();
  UI.svg.addEventListener('wheel', e => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); const p = svgPt(e); zoomBy(e.deltaY > 0 ? 1.12 : 0.89, p); }, { passive: false });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && UI.root.contains(document.activeElement) === false) { if (UI.tool !== 'select') setTool('select'); $('#nlPop', root).hidden = true; } });
  UIREFRESH = () => { render(); refreshWins(); };
  UIFLOW = res => flow(res);
  const qs = new URLSearchParams(location.search), q = qs.get('e');
  const start = q && (EXPS.find(e => e.id === q) || q === 'free') ? q : EXPS[0].id;
  sel.value = start; loadExp(start, qs.get('b') === '1');
  if (!q) seriesView(true);
  setInterval(() => { const v = NET.ver; if (v !== UI.lastVer) { UI.lastVer = v; render(); } if (UI.build && UI.exp) { const b = $('#nlBuild', root), k = JSON.stringify(topoState(UI.exp)); if (b && k !== UI.lastTopo) { UI.lastTopo = k; const n = document.createElement('div'); n.innerHTML = buildBlock(UI.exp); b.replaceWith(n.firstChild); const ab = $('#nlAutoBuild', root); if (ab) ab.onclick = () => { buildTopo(UI.exp); render(); fitView(); sideView(); }; } } }, 600);
}
let UIREFRESH = null, UIFLOW = null;
UI.vb = { x: 0, y: 0, w: 1000, h: 560 };
function applyVB() { const v = UI.vb; UI.svg.setAttribute('viewBox', `${v.x} ${v.y} ${v.w} ${v.h}`); }
function zoomBy(k, p) { const v = UI.vb; const cx = p ? p.x : v.x + v.w / 2, cy = p ? p.y : v.y + v.h / 2; const w = Math.max(300, Math.min(3000, v.w * k)), h = w * 0.56; UI.vb = { x: cx - (cx - v.x) * w / v.w, y: cy - (cy - v.y) * h / v.h, w, h }; applyVB(); }
function fitView() { const ds = Object.values(NET.devs); if (!ds.length) { UI.vb = { x: 0, y: 0, w: 1000, h: 560 }; applyVB(); return; } const xs = ds.map(d => d.x), ys = ds.map(d => d.y); let x0 = Math.min(...xs) - 80, x1 = Math.max(...xs) + 80, y0 = Math.min(...ys) - 60, y1 = Math.max(...ys) + 70; let w = Math.max(x1 - x0, (y1 - y0) / 0.56, 600), h = w * 0.56; const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; UI.vb = { x: cx - w / 2, y: cy - h / 2, w, h }; applyVB(); }
function flash(s) { const n = $('#nlHint', UI.root); n.textContent = s; n.classList.add('show'); clearTimeout(flash.t); flash.t = setTimeout(() => { n.textContent = UI.tool === 'cable' ? cableHint() : ''; n.classList.remove('show'); }, 2600); }
function setTool(t) { UI.tool = t; UI.cableA = null; UI.root.querySelectorAll('.nl-pb').forEach(b => b.classList.toggle('on', b.dataset.tool === t)); $('#nlPop', UI.root).hidden = true; $('#nlHint', UI.root).textContent = t === 'cable' ? cableHint() : t.startsWith('add:') ? L('انقر في مساحة العمل لإضافة الجهاز', 'Click in the workspace to place the device') : t === 'delete' ? L('انقر على جهاز أو كابل لحذفه', 'Click a device or cable to delete it') : ''; UI.svg.classList.toggle('cable', t === 'cable'); render(); }
const cableHint = () => UI.cableA ? L('اختر الجهاز الثاني', 'Pick the second device') : L('اختر الجهاز الأول ثم المنفذ', 'Pick the first device, then its port');
function setSim(on) { UI.sim = on; $('#nlRT', UI.root).classList.toggle('on', !on); $('#nlSIM', UI.root).classList.toggle('on', on); $('#nlSimP', UI.root).hidden = !on; if (!on) { UI.playing = false; while (UI.queue.length) UI.queue.shift(); } }

/* ---------- drawing ---------- */
function portLight(d, p) {
  const st = compute(); const ps = st.portStatus[d.id + p];
  if (ps !== 'connected') return '#e74c3c';
  if (isSw(d)) {
    const cg = d.cfg.ifs[p].cg; let name = p;
    if (cg) { const e = st.ec[d.id] && st.ec[d.id]['Po' + cg.id]; if (!e || e.members[p] !== 'P') return '#f39c12'; name = 'Po' + cg.id; }
    let any = false, fwd = false;
    for (const s of Object.values(st.stp)) { const r = s.ports[d.id] && s.ports[d.id][name]; if (r) { any = true; if (r.state === 'FWD') fwd = true; } }
    if (any && !fwd) return '#f39c12';
  }
  return '#2ecc71';
}
function render() {
  const gL = $('#nlLinks', UI.root), gD = $('#nlDevs', UI.root); if (!gL) return;
  const lbl = $('#nlLbl', UI.root).checked;
  let sL = '';
  for (const l of NET.links) {
    const A = NET.devs[l.a.d], B = NET.devs[l.b.d]; if (!A || !B) continue;
    const dx = B.x - A.x, dy = B.y - A.y, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len;
    const par = NET.links.filter(m => (m.a.d === l.a.d && m.b.d === l.b.d) || (m.a.d === l.b.d && m.b.d === l.a.d)); const k = par.indexOf(l) - (par.length - 1) / 2, off = k * 10;
    const ox = -uy * off, oy = ux * off;
    const x1 = A.x + ox + ux * 26, y1 = A.y + oy + uy * 26, x2 = B.x + ox - ux * 26, y2 = B.y + oy - uy * 26;
    const auto = (isHost(A) || isRt(A)) === (isHost(B) || isRt(B)) || (isSw(A) && isSw(B));
    sL += `<g class="nl-link" data-l="${l.id}"><line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="hit"/><line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="ln${auto ? ' xo' : ''}"/>`;
    const e1 = [x1 + ux * 22, y1 + uy * 22], e2 = [x2 - ux * 22, y2 - uy * 22];
    sL += `<circle cx="${e1[0]}" cy="${e1[1]}" r="5" fill="${portLight(A, l.a.p)}" class="lt"/><circle cx="${e2[0]}" cy="${e2[1]}" r="5" fill="${portLight(B, l.b.p)}" class="lt"/>`;
    if (lbl) { const t1 = [x1 + ux * 44 - uy * 12, y1 + uy * 44 + ux * 12 + 4], t2 = [x2 - ux * 44 - uy * 12, y2 - uy * 44 + ux * 12 + 4]; sL += `<text x="${t1[0]}" y="${t1[1]}" class="pl">${l.a.p}</text><text x="${t2[0]}" y="${t2[1]}" class="pl">${l.b.p}</text>`; }
    sL += '</g>';
  }
  gL.innerHTML = sL;
  let sD = '';
  for (const d of Object.values(NET.devs)) {
    const sel = UI.cableA && UI.cableA.d === d;
    sD += `<g class="nl-dev${sel ? ' sel' : ''}${d.off ? ' off' : ''}" data-d="${d.id}" transform="translate(${d.x},${d.y})"><rect x="-36" y="-30" width="72" height="56" rx="8" class="bx"/>${icon(d.type)}<text y="${isHost(d) ? 34 : 30}" class="dn">${esc(d.name)}</text><text y="${isHost(d) ? 46 : 42}" class="dm">${MODEL[d.type]}</text></g>`;
  }
  gD.innerHTML = sD;
}
function svgPt(e) { const p = UI.svg.createSVGPoint(); const t = e.touches ? e.touches[0] : e; p.x = t.clientX; p.y = t.clientY; return p.matrixTransform(UI.svg.getScreenCTM().inverse()); }
function stageEvents() {
  const svg = UI.svg; let drag = null;
  svg.addEventListener('pointerdown', e => {
    const g = e.target.closest('.nl-dev'), lk = e.target.closest('.nl-link');
    const pt = svgPt(e);
    if (UI.tool.startsWith('add:')) { const ty = UI.tool.slice(4); const cnt = Object.values(NET.devs).filter(d => d.type === ty).length; const want = UI.exp && UI.build ? UI.exp.devs.find(([n, t]) => t === ty && !devByName(n)) : null; const nm = want ? want[0] : { rt: 'Router', sw: 'Switch', pc: 'PC', server: 'Server' }[ty] + cnt; const d = mkDevice(ty, nm, Math.round(pt.x), Math.round(pt.y)); d.cfg && (d.cfg.hostname = ty === 'rt' ? 'Router' : ty === 'sw' ? 'Switch' : nm); render(); setTool('select'); return; }
    if (UI.tool === 'delete') { if (g) { const d = NET.devs[g.dataset.d]; closeWin(d.id); delDevice(d); } else if (lk) delLink(NET.links.find(l => l.id === lk.dataset.l)); render(); return; }
    if (UI.tool === 'cable') { if (g) portMenu(NET.devs[g.dataset.d], e); return; }
    if (g) { const d = NET.devs[g.dataset.d]; drag = { d, dx: pt.x - d.x, dy: pt.y - d.y, moved: false }; svg.setPointerCapture(e.pointerId); }
    else if (!lk) { drag = { pan: true, sx: e.clientX, sy: e.clientY, vb: Object.assign({}, UI.vb), moved: false }; svg.setPointerCapture(e.pointerId); }
  });
  svg.addEventListener('dblclick', e => { const g = e.target.closest('.nl-dev'); if (!g || UI.tool !== 'select') return; renameDev(NET.devs[g.dataset.d]); });
  svg.addEventListener('pointermove', e => { if (!drag) return;
    if (drag.pan) { const r = svg.getBoundingClientRect(), k = UI.vb.w / r.width; UI.vb.x = drag.vb.x - (e.clientX - drag.sx) * k; UI.vb.y = drag.vb.y - (e.clientY - drag.sy) * k; if (Math.abs(e.clientX - drag.sx) + Math.abs(e.clientY - drag.sy) > 3) drag.moved = true; applyVB(); return; }
    const pt = svgPt(e); const nx = pt.x - drag.dx, ny = pt.y - drag.dy; if (Math.abs(nx - drag.d.x) + Math.abs(ny - drag.d.y) > 2) drag.moved = true; drag.d.x = Math.round(nx); drag.d.y = Math.round(ny); render(); });
  svg.addEventListener('pointerup', () => { if (drag && !drag.pan && !drag.moved) { const d = drag.d; clearTimeout(UI.ot); UI.ot = setTimeout(() => { if (!UI.renaming) openWin(d); }, 230); } drag = null; });
}
function renameDev(d) {
  clearTimeout(UI.ot); UI.renaming = true;
  const r = UI.svg.getBoundingClientRect(), st = $('#nlStage', UI.root).getBoundingClientRect(), k = r.width / UI.vb.w;
  const inp = h('input', { class: 'nl-ren', value: d.name, dir: 'ltr' });
  inp.style.left = (r.left - st.left + (d.x - UI.vb.x) * k - 60) + 'px'; inp.style.top = (r.top - st.top + (d.y - UI.vb.y + 26) * k) + 'px';
  $('#nlStage', UI.root).appendChild(inp); inp.focus(); inp.select();
  const done = ok => { if (ok && inp.value.trim()) { d.name = inp.value.trim().slice(0, 24); if (isHost(d)) d.cfg && (d.cfg.hostname = d.name); render(); refreshWins(); } inp.remove(); UI.renaming = false; };
  inp.onkeydown = e => { if (e.key === 'Enter') done(true); else if (e.key === 'Escape') done(false); };
  inp.onblur = () => done(true);
}
function portMenu(d, e) {
  const pop = $('#nlPop', UI.root); const free = d.ports;
  pop.innerHTML = `<b>${esc(d.name)}</b>` + free.map(p => `<button ${linkAt(d, p) ? 'disabled' : ''} data-p="${p}">${longIf(p)}</button>`).join('');
  const st = UI.root.querySelector('#nlStage'), r = st.getBoundingClientRect(), t = e.touches ? e.touches[0] : e, k = r.width / (st.offsetWidth || r.width) || 1;
  pop.hidden = false; const W = st.offsetWidth, H = st.offsetHeight, pw = pop.offsetWidth || 190, ph = pop.offsetHeight || 120;
  pop.style.left = Math.max(0, Math.min(W - pw - 4, (t.clientX - r.left) / k)) + 'px'; pop.style.top = Math.max(0, Math.min(H - ph - 4, (t.clientY - r.top) / k)) + 'px';
  pop.onclick = ev => {
    const p = ev.target.dataset && ev.target.dataset.p; if (!p) return; pop.hidden = true;
    if (!UI.cableA) { UI.cableA = { d, p }; render(); $('#nlHint', UI.root).textContent = cableHint(); return; }
    const A = UI.cableA; UI.cableA = null;
    if (A.d === d) { flash(L('لا يمكن وصل الجهاز بنفسه', 'Cannot connect a device to itself')); render(); return; }
    addLink(A.d, A.p, d, p); render(); refreshWins(); $('#nlHint', UI.root).textContent = cableHint();
  };
}

/* ---------- device windows ---------- */
function closeWin(id) { const w = UI.wins[id]; if (w) { w.el.remove(); delete UI.wins[id]; } }
function refreshWins() { for (const w of Object.values(UI.wins)) { const d = NET.devs[w.id]; if (!d) continue; $('.nl-wt', w.el).textContent = d.name; if (w.tab === 'ports' || w.tab === 'ipcfg' || w.tab === 'svc') w.show(w.tab); } }
function openWin(d, tab) {
  let w = UI.wins[d.id];
  if (!w) {
    const el = h('div', { class: 'nl-win' });
    const tabs = isHost(d) ? [['desk', L('سطح المكتب', 'Desktop')], ...(d.type === 'server' ? [['svc', L('الخدمات', 'Services')]] : [])] : [['cli', 'CLI'], ['ports', L('المنافذ', 'Ports')]];
    el.innerHTML = `<div class="nl-wh"><span class="nl-wt">${esc(d.name)}</span><span class="nl-wtabs">${tabs.map(([k, n]) => `<button data-t="${k}">${n}</button>`).join('')}</span><button class="nl-wx" title="${L('إغلاق', 'Close')}">✕</button></div><div class="nl-wb"></div>`;
    $('#nlWins', UI.root).appendChild(el);
    const n = Object.keys(UI.wins).length; el.style.left = (20 + n * 26) + 'px'; el.style.top = (60 + n * 22) + 'px';
    w = UI.wins[d.id] = { id: d.id, el, tab: null };
    $('.nl-wx', el).onclick = () => closeWin(d.id);
    el.querySelectorAll('.nl-wtabs button').forEach(b => b.onclick = () => w.show(b.dataset.t));
    el.addEventListener('pointerdown', () => { el.style.zIndex = ++UI.z; });
    // drag by header
    const hd = $('.nl-wh', el); let dr = null;
    hd.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; dr = { x: e.clientX - el.offsetLeft, y: e.clientY - el.offsetTop }; hd.setPointerCapture(e.pointerId); });
    hd.addEventListener('pointermove', e => { if (!dr) return; el.style.left = Math.max(0, e.clientX - dr.x) + 'px'; el.style.top = Math.max(0, e.clientY - dr.y) + 'px'; });
    hd.addEventListener('pointerup', () => dr = null);
    w.show = t => {
      w.tab = t; el.querySelectorAll('.nl-wtabs button').forEach(b => b.classList.toggle('on', b.dataset.t === t || (t !== 'svc' && b.dataset.t === 'desk' && ['ipcfg', 'cmd', 'web', 'desk'].includes(t))));
      const body = $('.nl-wb', el); body.innerHTML = '';
      if (t === 'cli') cliView(d, body); else if (t === 'ports') portsView(d, body); else if (t === 'desk') deskView(d, body, w); else if (t === 'ipcfg') ipcfgView(d, body, w); else if (t === 'cmd') cmdView(d, body, w); else if (t === 'web') webView(d, body, w); else if (t === 'svc') svcView(d, body);
    };
  }
  w.el.style.zIndex = ++UI.z;
  w.show(tab || w.tab || (isHost(d) ? 'desk' : 'cli'));
  return w;
}
/* terminal widget shared by IOS CLI and PC command prompt */
function termView(body, sess, bufKey, holder) {
  const out = h('pre', { class: 'nl-term' }); const inp = h('input', { class: 'nl-in', spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off', dir: 'ltr' });
  const wrap = h('div', { class: 'nl-tw' }); wrap.append(out, inp); body.appendChild(wrap);
  const paint = () => { const b = holder[bufKey] || ''; out.textContent = b; out.scrollTop = out.scrollHeight; };
  holder.paint = paint; paint();
  let hi = -1;
  const hb = h('div', { class: 'nl-hintbar', hidden: '' }); wrap.insertBefore(hb, inp);
  const tools = h('div', { class: 'nl-fs' }, `<button data-k="-1" title="${L('تصغير الخط', 'Smaller text')}">A−</button><button data-k="1" title="${L('تكبير الخط', 'Larger text')}">A+</button><button data-k="c" title="${L('نسخ نص الشاشة', 'Copy screen text')}">📋</button>`); wrap.prepend(tools);
  tools.onclick = e => { const k = e.target.dataset.k; if (!k) return; if (k === 'c') { try { navigator.clipboard.writeText(out.textContent); } catch (x) {} return; } UI.tfs = Math.max(10, Math.min(24, (UI.tfs || 13) + +k)); UI.root.style.setProperty('--tfs', UI.tfs + 'px'); };
  const send = line => { sess.input(line); if (sess.prefill != null) { inp.value = sess.prefill; sess.prefill = null; } if (sess.hint) { hb.textContent = '💡 ' + sess.hint; hb.hidden = false; } else hb.hidden = true; };
  inp.addEventListener('keydown', e => {
    if (e.key === 'Enter') { const v = inp.value; inp.value = ''; hi = -1; send(v); e.preventDefault(); }
    else if (e.key === 'Tab') { e.preventDefault(); if (sess.complete) inp.value = sess.complete(inp.value); }
    else if (e.key === '?' && sess.help) { e.preventDefault(); const v = inp.value; inp.value = ''; send(v + '?'); }
    else if (e.key === 'ArrowUp') { const H = sess.hist || []; if (!H.length) return; hi = hi < 0 ? H.length - 1 : Math.max(0, hi - 1); inp.value = H[hi]; e.preventDefault(); }
    else if (e.key === 'ArrowDown') { const H = sess.hist || []; if (hi < 0) return; hi = Math.min(H.length, hi + 1); inp.value = H[hi] || ''; if (hi >= H.length) hi = -1; e.preventDefault(); }
    else if (e.key.toLowerCase() === 'z' && e.ctrlKey) { e.preventDefault(); inp.value = ''; send('end'); }
    else if (e.key.toLowerCase() === 'c' && e.ctrlKey && sess.sub) { e.preventDefault(); }
  });
  inp.addEventListener('paste', e => { const t = (e.clipboardData || window.clipboardData).getData('text'); if (!/\n/.test(t)) return; e.preventDefault(); const lines = t.replace(/\r/g, '').split('\n'); lines.forEach((l, i) => { if (i < lines.length - 1 || l) send(inp.value + l); inp.value = ''; }); });
  out.addEventListener('click', () => inp.focus());
  setTimeout(() => inp.focus(), 30);
  return { out, inp, send };
}
function devConsole(d) {
  if (!d.con) {
    d.cbuf = '';
    d.con = new Term(d, s => { if (s === '\f') d.cbuf = ''; else d.cbuf += s; if (d.cbuf.length > 60000) d.cbuf = d.cbuf.slice(-50000); if (d.paint) d.paint(); });
  }
  return d.con;
}
function cliView(d, body) { if (d.off) { body.innerHTML = `<p class="nl-note">${L('الجهاز مطفأ. شغّله من تبويب المنافذ.', 'The device is off. Power it on from the Ports tab.')}</p>`; return; } const t = devConsole(d); body.appendChild(h('div', { class: 'nl-note' }, L('واجهة IOS — اكتب الأوامر كما في الجهاز الحقيقي (تدعم الاختصارات، ? للمساعدة، Tab للإكمال، ↑ للسجل، Ctrl+Z للخروج إلى #).', 'IOS command line — type commands as on the real device (abbreviations, ? help, Tab completion, ↑ history, Ctrl+Z to exit to #).'))); d.term = termView(body, t, 'cbuf', d); }
function portsView(d, body) {
  const st = compute(); setTimeout(() => { const b = $('#nlPow', body); if (b) b.onclick = () => { powerToggle(d); portsView(d, body); }; });
  const rows = d.ports.map(p => { const pr = peerOf(d, p); const col = linkAt(d, p) ? portLight(d, p) : '#999'; return `<tr><td><span class="dot" style="background:${col}"></span>${longIf(p)}</td><td>${st.portStatus[d.id + p]}</td><td>${pr ? esc(pr.dev.name) + ' ' + pr.port : '—'}</td><td dir="ltr">${d.pmac[p] || ''}</td></tr>`; }).join('');
  body.innerHTML = `<div class="nl-pw"><button class="nl-b${d.off ? '' : ' on'}" id="nlPow">⏻ ${d.off ? L('الجهاز مطفأ — تشغيل', 'Device is off — power on') : L('الجهاز يعمل — إطفاء', 'Device is on — power off')}</button><small>${L('عند الإطفاء تضيع الإعدادات غير المحفوظة (running-config) ويعود الجهاز إلى startup-config.', 'Powering off loses the unsaved running-config; the device restarts from startup-config.')}</small></div><div class="nl-tbl"><table><thead><tr><th>${L('المنفذ', 'Port')}</th><th>${L('الحالة', 'Status')}</th><th>${L('موصول بـ', 'Connected to')}</th><th>MAC</th></tr></thead><tbody>${rows}</tbody></table></div><p class="nl-note" style="margin-top:6px">${L('الأخضر: يمرر · البرتقالي: محجوب بـ STP أو غير منضم للحزمة · الأحمر: مطفأ أو غير موصول', 'Green: forwarding · Amber: STP-blocked or not bundled · Red: down or unplugged')}</p>`;
}
function powerToggle(d) {
  if (!d.off) { d.off = true; if (d.con) d.con.print('\n'); }
  else { d.off = false; d.cfg = d.saved ? clone(d.saved) : freshCfg(d); d.rt = { arp: {}, mac: {}, nat: [], nd: {}, leases: {}, history: [], cnt: {} }; d.booted = false; if (d.con) { TERMS.delete(d.con); d.con = null; d.cbuf = ''; } }
  NET.ver++; render(); refreshWins();
}
function deskView(d, body, w) {
  body.innerHTML = `<div class="nl-desk"><button data-a="ipcfg">🌐<span>${L('إعداد IP', 'IP Configuration')}</span></button><button data-a="cmd">⌨<span>${L('موجّه الأوامر', 'Command Prompt')}</span></button><button data-a="web">🧭<span>${L('متصفح الويب', 'Web Browser')}</span></button></div>`;
  body.querySelectorAll('button').forEach(b => b.onclick = () => w.show(b.dataset.a));
}
function ipcfgView(d, body, w) {
  const n = d.nic;
  body.innerHTML = `<div class="nl-form"><button class="nl-back">← ${L('سطح المكتب', 'Desktop')}</button><h4>${L('إعداد IP', 'IP Configuration')} · FastEthernet0</h4>
  <label><input type="radio" name="m" value="dhcp" ${n.dhcp ? 'checked' : ''}> DHCP</label> <label><input type="radio" name="m" value="st" ${n.dhcp ? '' : 'checked'}> Static</label> <span class="nl-dh"></span>
  <div class="g"><label>IPv4 Address</label><input data-k="ip" value="${n.ip || ''}" dir="ltr"><label>Subnet Mask</label><input data-k="mask" value="${n.mask || ''}" dir="ltr"><label>Default Gateway</label><input data-k="gw" value="${n.gw || ''}" dir="ltr"><label>DNS Server</label><input data-k="dns" value="${n.dns || ''}" dir="ltr"></div>
  <h4>IPv6</h4><div class="g"><label>IPv6 Address</label><input data-k="v6" value="${n.v6 || ''}" dir="ltr"><label>Prefix length</label><input data-k="v6pl" value="${n.v6pl || 64}" dir="ltr"><label>Link Local</label><input value="${v6str(eui64(d.mac))}" disabled dir="ltr"><label>IPv6 Gateway</label><input data-k="gw6" value="${n.gw6 || ''}" dir="ltr"></div>
  <p class="nl-note">MAC: <span dir="ltr">${d.mac.toUpperCase()}</span> · ${L('تُطبَّق القيم فور الكتابة كما في Packet Tracer.', 'Values apply as you type, as in Packet Tracer.')}</p></div>`;
  $('.nl-back', body).onclick = () => w.show('desk');
  const msg = $('.nl-dh', body);
  body.querySelectorAll('input[name=m]').forEach(r => r.onchange = () => {
    n.dhcp = r.value === 'dhcp' && r.checked ? true : r.value === 'st' && r.checked ? false : n.dhcp;
    if (n.dhcp) { msg.textContent = L('جارٍ طلب DHCP…', 'Requesting DHCP…'); n.ip = n.mask = n.gw = n.dns = null; setTimeout(() => { const r2 = dhcpRequest(d); showFlow([r2]); if (r2.ok) msg.textContent = L('نجح طلب DHCP', 'DHCP request successful'); else { msg.textContent = L('فشل طلب DHCP', 'DHCP failed. APIPA is being used.'); n.ip = '169.254.' + (d.mac.charCodeAt(12) % 250 + 1) + '.' + (d.mac.charCodeAt(13) % 250 + 1); n.mask = '255.255.0.0'; NET.ver++; } w.show('ipcfg'); $('.nl-dh', w.el).textContent = r2.ok ? L('نجح طلب DHCP', 'DHCP request successful.') : L('فشل طلب DHCP. يُستخدم عنوان APIPA.', 'DHCP failed. APIPA is being used.'); }, 500); }
    else { NET.ver++; }
    body.querySelectorAll('.g input[data-k]').forEach(i => i.disabled = n.dhcp && ['ip', 'mask', 'gw', 'dns'].includes(i.dataset.k));
  });
  body.querySelectorAll('.g input[data-k]').forEach(i => { i.disabled = n.dhcp && ['ip', 'mask', 'gw', 'dns'].includes(i.dataset.k); i.oninput = () => {
    const k = i.dataset.k, v = i.value.trim();
    if (k === 'v6pl') n.v6pl = +v || 64; else if (k === 'ip') { n.ip = isIp(v) ? v : null; if (n.ip && !n.mask) { n.mask = classfulMask(v); const m = body.querySelector('[data-k=mask]'); m.value = n.mask; } }
    else if (k === 'mask') n.mask = mask2pfx(v) >= 0 ? v : null; else if (k === 'v6' || k === 'gw6') n[k] = v6parse(v) ? v : null; else n[k] = isIp(v) ? v : null;
    i.classList.toggle('bad', !!v && (k === 'v6' || k === 'gw6' ? !v6parse(v) : k === 'v6pl' ? false : !isIp(v)));
    NET.ver++; d.rt.arp = {};
  }; });
}
function cmdView(d, body, w) {
  if (!d.pcp) { d.pbuf = ''; d.pcp = new PcPrompt(d, s => { if (s === '\f') d.pbuf = ''; else d.pbuf += s; if (d.ppaint) d.ppaint(); }); }
  const back = h('button', { class: 'nl-back' }, '← ' + L('سطح المكتب', 'Desktop')); back.onclick = () => w.show('desk'); body.appendChild(back);
  const holder = { get pbuf() { return d.pbuf; } }; const tv = termView(body, d.pcp, 'pbuf', holder); d.ppaint = holder.paint; d.pterm = tv;
}
function webView(d, body, w) {
  body.innerHTML = `<div class="nl-web"><button class="nl-back">← ${L('سطح المكتب', 'Desktop')}</button><div class="bar"><span>URL</span><input dir="ltr" value="${d.lastUrl || 'http://'}"><button>Go</button></div><div class="pg"></div></div>`;
  $('.nl-back', body).onclick = () => w.show('desk');
  const inp = $('.bar input', body), pg = $('.pg', body);
  const go = () => { d.lastUrl = inp.value; pg.innerHTML = '<p>' + L('جارٍ الطلب…', 'Requesting…') + '</p>'; setTimeout(() => { const r = httpGet(d, inp.value); showFlow([r, r.d, { ev: r.ev }]); if (r.ok) { const p = r.srv.svc.http.page; pg.innerHTML = p ? p : `<h2>Cisco Packet Tracer</h2><p>Welcome to Cisco Packet Tracer. Opening doors to new opportunities. Mind Wide Open.</p><p>${L('الخادم', 'Server')}: <b>${esc(r.srv.name)}</b> (${r.ip})</p>`; } else pg.innerHTML = r.why === 'dns' ? '<p>Host Name Unresolved</p>' : '<p>Request Timeout</p>'; d.web = { ok: r.ok, url: inp.value }; }, 300); };
  $('.bar button', body).onclick = go; inp.onkeydown = e => { if (e.key === 'Enter') go(); };
  w.go = (u) => { inp.value = u; go(); };
}
function svcView(d, body) {
  const s = d.svc;
  const recs = () => s.dns.recs.map((r, i) => `<tr><td>${esc(r.name)}</td><td>A Record</td><td dir="ltr">${r.ip}</td><td><button data-del="${i}">✕</button></td></tr>`).join('');
  body.innerHTML = `<div class="nl-form"><h4>HTTP</h4><label><input type="checkbox" id="hOn" ${s.http.on ? 'checked' : ''}> On</label>
   <h4>DNS</h4><label><input type="checkbox" id="dOn" ${s.dns.on ? 'checked' : ''}> DNS Service On</label>
   <div class="g"><label>Name</label><input id="dN" dir="ltr" placeholder="lab.example.test"><label>Address</label><input id="dA" dir="ltr" placeholder="192.168.10.5"></div><button class="nl-b" id="dAdd">Add</button>
   <div class="nl-tbl"><table><thead><tr><th>Name</th><th>Type</th><th>Detail</th><th></th></tr></thead><tbody id="dT">${recs()}</tbody></table></div></div>`;
  $('#hOn', body).onchange = e => { s.http.on = e.target.checked; };
  $('#dOn', body).onchange = e => { s.dns.on = e.target.checked; };
  $('#dAdd', body).onclick = () => { const n = $('#dN', body).value.trim(), a = $('#dA', body).value.trim(); if (!n || !isIp(a)) return; s.dns.recs = s.dns.recs.filter(r => r.name !== n); s.dns.recs.push({ name: n, ip: a }); $('#dT', body).innerHTML = recs(); };
  $('#dT', body).onclick = e => { const i = e.target.dataset.del; if (i == null) return; s.dns.recs.splice(+i, 1); $('#dT', body).innerHTML = recs(); };
}

/* ---------- packet animation & simulation list ---------- */
function flow(res) {
  const evs = [];
  for (const r of res || []) if (r && r.ev) for (const e of r.ev) if (e.L && !evs.includes(e)) evs.push(e);
  for (const e of evs) UI.queue.push(e);
  if (!UI.sim) pump(true);
}
function hopOf(e) { const ph = e.L.members ? e.L.members[0] : e.L; return { A: e.from.d, B: e.to.d, l: ph }; }
let pumping = false;
function pump(fast) {
  if (pumping) return; pumping = true;
  const next = () => {
    if (!UI.queue.length || (UI.sim && !UI.playing)) { pumping = false; return; }
    const e = UI.queue.shift();
    if (UI.sim && !UI.filt[e.label || 'ICMP']) { next(); return; }
    animHop(e, UI.sim ? 520 : (fast ? 90 : 160), next);
  };
  next();
}
function stepOnce() { if (!UI.queue.length) return; let e = UI.queue.shift(); while (e && !UI.filt[e.label || 'ICMP']) e = UI.queue.shift(); if (e) animHop(e, 520, () => {}); }
function animHop(e, ms, done) {
  const g = $('#nlPk', UI.root); if (!g) { done(); return; }
  const A = e.from.d || e.from, B = e.to.d || e.to; if (!A || !B || !NET.devs[A.id] || !NET.devs[B.id]) { done(); return; }
  const col = PCOL[e.label] || '#d4a017';
  const el = document.createElementNS(NS, 'g'); el.innerHTML = `<rect x="-9" y="-6" width="18" height="12" rx="2" fill="${col}" stroke="#222" stroke-width="1"/><path d="M-9 -6 L0 1 L9 -6" fill="none" stroke="#222" stroke-width="1"/>${e.drop ? '' : ''}`;
  g.appendChild(el);
  if (UI.sim) logEv(e);
  const t0 = performance.now();
  const tick = now => {
    const k = Math.min(1, (now - t0) / ms); el.setAttribute('transform', `translate(${A.x + (B.x - A.x) * k},${A.y + (B.y - A.y) * k - 14})`);
    if (k < 1) requestAnimationFrame(tick); else { el.remove(); if (e.drop) markDrop(B); done(); }
  };
  requestAnimationFrame(tick);
}
function markDrop(d) { const g = $('#nlPk', UI.root); const x = document.createElementNS(NS, 'text'); x.setAttribute('x', d.x + 26); x.setAttribute('y', d.y - 26); x.setAttribute('class', 'drop'); x.textContent = '✖'; g.appendChild(x); setTimeout(() => x.remove(), 1500); }
function logEv(e) {
  if (!UI.t0) UI.t0 = performance.now();
  const tb = $('#nlEvB', UI.root); const tr = h('tr', {}, `<td>${((performance.now() - UI.t0) / 1000).toFixed(3)}</td><td>${esc((e.from.d || e.from).name)}</td><td>${esc((e.to.d || e.to).name)}</td><td><span class="ty" style="background:${PCOL[e.label] || '#d4a017'}">${e.label || 'ICMP'}</span>${e.drop ? ' ✖ ' + e.drop : ''}</td>`);
  tb.appendChild(tr); tb.parentNode.parentNode.scrollTop = 1e9;
}

/* ---------- save / load ---------- */
function serialize() {
  return JSON.stringify({ v: 1, exp: UI.exp && UI.exp.id, seq: NET.seq, devs: Object.values(NET.devs).map(d => ({ id: d.id, type: d.type, name: d.name, x: d.x, y: d.y, mac: d.mac, pmac: d.pmac, ports: d.ports, model: d.model, cfg: d.cfg, nic: d.nic, svc: d.svc, saved: d.saved, rt: { leases: d.rt.leases } })), links: NET.links });
}
function deserialize(s) {
  const o = JSON.parse(s); if (!o.devs) throw new Error('bad file');
  for (const id of Object.keys(UI.wins)) closeWin(id);
  TERMS.clear();
  NET.devs = {}; NET.links = o.links; NET.seq = o.seq;
  for (const x of o.devs) { const d = Object.assign({}, x); d.rt = { arp: {}, mac: {}, nat: [], nd: {}, leases: (x.rt && x.rt.leases) || {}, history: [], cnt: {} }; d.booted = true; NET.devs[d.id] = d; }
  NET.ver++; render(); fitView();
}

/* ---------- experiments ---------- */
function clearNet() { for (const id of Object.keys(UI.wins)) closeWin(id); TERMS.clear(); NET.devs = {}; NET.links = []; NET.seq = 1; NET.ver++; UI.queue = []; for (const k in SNAP) delete SNAP[k]; }
function buildTopo(e) {
  for (const [n, t, x, y] of e.devs) if (!devByName(n)) { const d = mkDevice(t, n, x, y); if (d.cfg) d.cfg.hostname = t === 'rt' ? 'Router' : 'Switch'; if (d.type === 'server') d.svc.http.on = false; }
  for (const [a, ap, b, bp] of e.links) { const A = devByName(a), B = devByName(b); if (!linkAt(A, ap) && !linkAt(B, bp)) addLink(A, ap, B, bp); }
}
function topoState(e) {
  const devs = e.devs.map(([n, t]) => { const d = devByName(n); return [n, !!d && d.type === t]; });
  const links = e.links.map(([a, ap, b, bp]) => { const A = devByName(a), B = devByName(b); const p = A && B && peerOf(A, ap); return [a + ' ' + ap + ' ↔ ' + b + ' ' + bp, !!(p && p.dev === B && p.port === bp)]; });
  return { devs, links, ok: devs.every(x => x[1]) && links.every(x => x[1]) };
}
function loadExp(id, build) {
  clearNet();
  const e = EXPS.find(x => x.id === id); UI.exp = e || null; UI.build = !!(e && build); UI.chk = null; if (window.XLABR) setTimeout(() => window.XLABR.onExp(), 0);
  if (e) {
    if (!UI.build) { buildTopo(e); if (e.init) e.init(); }
    for (const st of e.steps) st.done = false;
  }
  render(); if (UI.build) { UI.vb = { x: 0, y: 0, w: 1000, h: 560 }; applyVB(); } else fitView(); sideView(); try { history.replaceState(null, '', '?e=' + id + (UI.build ? '&b=1' : '')); } catch (x) {}
  const se = $('#nlExp', UI.root); if (se) se.value = id;
}
function seriesView(show) {
  const o = $('#nlSer', UI.root); if (!show) { o.hidden = true; return; }
  o.innerHTML = `<div class="nl-sbox"><div class="nl-sh"><h3>📚 ${L('سلسلة تجارب مختبر شبكات الحاسوب', 'Computer networks lab experiments')}</h3><button class="nl-wx" id="nlSerX">✕</button></div>
  <p class="nl-note">${L('اختر التجربة. «ابنِ بنفسك» تبدأ بمساحة عمل فارغة تضع فيها الأجهزة وتوصل الكابلات، و«شبكة جاهزة» تفتح الطوبولوجيا مبنية.', 'Pick an experiment. “Build it” starts with an empty workspace where you place devices and cables; “Ready topology” opens it pre-built.')}</p>
  <div class="nl-sgrid">${EXPS.map(e => `<div class="nl-sc" data-id="${e.id}"><span class="nl-en">${e.id === 'P' ? L('المشروع', 'Project') : e.id}</span><b>${L(e.ar, e.en)}</b><small>${L(e.goalAr, e.goalEn || e.goalAr)}</small><div class="nl-sca"><button class="nl-go" data-b="1">🧱 ${L('ابنِ بنفسك', 'Build it')}</button><button class="nl-b" data-b="0">⚡ ${L('شبكة جاهزة', 'Ready topology')}</button></div></div>`).join('')}</div></div>`;
  o.hidden = false;
  $('#nlSerX', o).onclick = () => seriesView(false);
  o.onclick = ev => { if (ev.target === o) { seriesView(false); return; } const b = ev.target.closest('button[data-b]'); if (!b) return; const id = b.closest('.nl-sc').dataset.id; seriesView(false); loadExp(id, b.dataset.b === '1'); };
}
function miniTopo(e) {
  const xs = e.devs.map(d => d[2]), ys = e.devs.map(d => d[3]); const x0 = Math.min(...xs) - 60, y0 = Math.min(...ys) - 45, w = Math.max(...xs) - x0 + 60, hh = Math.max(...ys) - y0 + 50;
  const P = n => e.devs.find(d => d[0] === n);
  return `<svg class="nl-mini" viewBox="${x0} ${y0} ${w} ${hh}" dir="ltr">${e.links.map(([a, ap, b, bp]) => { const A = P(a), B = P(b); return `<line x1="${A[2]}" y1="${A[3]}" x2="${B[2]}" y2="${B[3]}" stroke="#345" stroke-width="3"/><text x="${A[2] + (B[2] - A[2]) * .28}" y="${A[3] + (B[3] - A[3]) * .28 - 6}" class="mp">${ap}</text><text x="${A[2] + (B[2] - A[2]) * .72}" y="${A[3] + (B[3] - A[3]) * .72 - 6}" class="mp">${bp}</text>`; }).join('')}${e.devs.map(([n, t, x, y]) => `<g transform="translate(${x},${y}) scale(.8)">${icon(t)}</g><text x="${x}" y="${y + 36}" class="mn">${esc(n)}</text>`).join('')}</svg>`;
}
function topoCircuit(e) {
  if (!e || !e.devs || !e.devs.length) return null;
  const m = /viewBox="([-\d.]+) ([-\d.]+) ([\d.]+) ([\d.]+)"/.exec(miniTopo(e)); if (!m) return null;
  const w = +m[3] * 1.6, h = +m[4] * 1.6;
  const raw = miniTopo(e).replace('<svg class="nl-mini"', `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"`).replace(/dir="ltr">/, `dir="ltr"><style>.mn{font:700 26px Tahoma,Arial,sans-serif;text-anchor:middle;fill:#102a3a}.mp{font:19px Tahoma,Arial,sans-serif;text-anchor:middle;fill:#34495e}</style><rect x="${m[1]}" y="${m[2]}" width="${m[3]}" height="${m[4]}" fill="#f4f7fa"/>`);
  return {raw, w, h};
}
function buildBlock(e) {
  const t = topoState(e);
  return `<div class="nl-build${t.ok ? ' ok' : ''}" id="nlBuild"><b>🧱 ${L('ابنِ الطوبولوجيا', 'Build the topology')}</b>${miniTopo(e)}
  <ol class="nl-bl"><li>${L('اختر الجهاز من الشريط ثم انقر في مساحة العمل (يأخذ الاسم المطلوب تلقائياً):', 'Pick a device in the bar, then click the workspace (it gets the required name):')}<ul>${t.devs.map(([n, ok]) => `<li class="${ok ? 'ok' : ''}">${ok ? '✔' : '○'} <span dir="ltr">${esc(n)}</span> · ${MODEL[e.devs.find(d => d[0] === n)[1]]}</li>`).join('')}</ul></li>
  <li>${L('اختر «كابل» ثم الجهاز فالمنفذ، ثم الجهاز الآخر فالمنفذ:', 'Pick Cable, then a device and its port, then the other device and its port:')}<ul>${t.links.map(([n, ok]) => `<li class="${ok ? 'ok' : ''}">${ok ? '✔' : '○'} <span dir="ltr">${esc(n)}</span></li>`).join('')}</ul></li></ol>
  ${t.ok ? `<p class="nl-okm">✔ ${L('الطوبولوجيا مطابقة — انتقل إلى الخطوات.', 'Topology matches — go on to the steps.')}</p>` : `<button class="nl-b" id="nlAutoBuild">⚡ ${L('ابنِها تلقائياً', 'Build it for me')}</button>`}</div>`;
}
function sideView() {
  const s = $('#nlSide', UI.root); const e = UI.exp;
  if (!e) { s.innerHTML = `<h3>${L('مساحة عمل حرّة', 'Free workspace')}</h3><p>${L('أضف الأجهزة من الشريط، صِلها بالكابل، ثم افتح أي جهاز بالنقر عليه لإعداده بواجهة الأوامر أو سطح المكتب.', 'Add devices from the bar, connect them with the cable tool, then click any device to configure it through its CLI or desktop.')}</p>`; return; }
  const tbl = e.addr ? `<div class="nl-tbl"><table><thead><tr><th>${L('الجهاز', 'Device')}</th><th>${L('المنفذ', 'Interface')}</th><th>IP / Prefix</th><th>${L('البوابة', 'Gateway')}</th></tr></thead><tbody>${e.addr.map(r => `<tr>${r.map(c => `<td dir="ltr">${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : '';
  s.innerHTML = `<div class="nl-eh"><span class="nl-en">${e.id === 'P' ? L('المشروع النهائي', 'Final project') : L('التجربة', 'Experiment') + ' ' + e.id}</span><h3>${L(e.ar, e.en)}</h3><p class="nl-goal">${L(e.goalAr, e.goalEn || e.goalAr)}</p></div>
  ${UI.build ? buildBlock(e) : `<p class="nl-mode">⚡ ${L('الشبكة مبنية جاهزة.', 'The topology is pre-built.')} <a href="#" id="nlToBuild">🧱 ${L('أريد بناءها بنفسي', 'I want to build it myself')}</a></p>`}
  <details class="nl-th"><summary>${L('الفكرة النظرية باختصار', 'Theory in brief')}</summary><p>${L(e.thAr, e.thEn || e.thAr)}</p></details>
  <details class="nl-th" open><summary>${L('جدول العناوين', 'Addressing table')}</summary>${tbl}</details>
  <div class="nl-acts"><button class="nl-b" id="nlAll">⚡ ${L('تطبيق كل الخطوات', 'Apply all steps')}</button><button class="nl-b" id="nlChk">✔ ${L('تحقّق من النتائج', 'Check results')}</button><button class="nl-b" data-xr="snap">📸 ${L('لقطة', 'Snapshot')} <small class="xshotn"></small></button><button class="nl-b" data-xr="xls">📊 Excel</button><button class="nl-b" data-xr="rep" style="background:#1f7a4d;color:#fff">📄 ${L('تقرير التجربة', 'Experiment report')}</button></div>
  <ol class="nl-steps">${e.steps.map((st, i) => `<li data-i="${i}" class="${st.done ? 'done' : ''}"><div class="st"><b>${L(st.ar, st.en || st.ar)}</b>${st.cli || st.cmd ? `<details class="nl-cmds"><summary dir="ltr">${esc(st.dev)}: ${esc([].concat(st.cli || st.cmd).filter(c => c !== '').slice(0, 3).join(' · '))}${[].concat(st.cli || st.cmd).length > 3 ? ' …' : ''}</summary><pre dir="ltr">${esc([].concat(st.cli || st.cmd).map(c => c === '' ? '(Enter)' : c).join('\n'))}</pre><button class="nl-cp" data-i="${i}">📋 ${L('نسخ الأوامر', 'Copy commands')}</button><small>${L('اكتبها بنفسك في نافذة الجهاز، أو الصقها كلها مرة واحدة.', 'Type them yourself in the device window, or paste them all at once.')}</small></details>` : ''}${st.nAr ? `<small>${L(st.nAr, st.nEn || st.nAr)}</small>` : ''}</div><button class="nl-go">▶ ${L('تطبيق', 'Apply')}</button></li>`).join('')}</ol>
  <h4>${L('التحقق', 'Verification')}</h4><ul class="nl-ver">${(e.checks || []).map((c, i) => `<li data-c="${i}"><span class="mk">○</span> ${L(c.ar, c.en || c.ar)}</li>`).join('')}</ul>
  ${e.qAr ? `<details class="nl-th"><summary>${L('أسئلة المناقشة', 'Discussion questions')}</summary><ol>${e.qAr.map(q => `<li>${q}</li>`).join('')}</ol></details>` : ''}`;
  s.querySelectorAll('.nl-steps li').forEach(li => $('.nl-go', li).onclick = () => runStep(+li.dataset.i));
  const tb = $('#nlToBuild', s); if (tb) tb.onclick = ev => { ev.preventDefault(); loadExp(e.id, true); };
  const ab = $('#nlAutoBuild', s); if (ab) ab.onclick = () => { buildTopo(e); render(); fitView(); sideView(); };
  s.querySelectorAll('.nl-cp').forEach(b => b.onclick = () => { const st = e.steps[+b.dataset.i]; try { navigator.clipboard.writeText([].concat(st.cli || st.cmd).join('\n')); flash(L('نُسخت الأوامر', 'Commands copied')); } catch (x) {} if (st.dev) openWin(devByName(st.dev), st.cli ? 'cli' : 'cmd'); });
  $('#nlAll', s).onclick = async () => { if (UI.build && !topoState(e).ok) { buildTopo(e); render(); fitView(); sideView(); } for (let i = 0; i < e.steps.length; i++) { if (e.steps[i].done) continue; if (e.steps[i].manualOnly) continue; await runStep(i); } runChecks(); };
  $('#nlChk', s).onclick = () => runChecks();
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function typeInto(inp, text, cps) { inp.value = ''; for (const ch of text) { inp.value += ch; await sleep(1000 / cps); } }
async function runStep(i) {
  if (UI.busy) return;
  if (UI.build && UI.exp && !topoState(UI.exp).ok) { flash(L('ابنِ الطوبولوجيا أولاً، أو اضغط «ابنِها تلقائياً».', 'Build the topology first, or press “Build it for me”.')); return; }
  UI.busy = true;
  const e = UI.exp, st = e.steps[i]; const li = UI.root.querySelector(`.nl-steps li[data-i="${i}"]`); li && li.classList.add('cur');
  try {
    const d = st.dev ? devByName(st.dev) : null;
    if (d) for (const id of Object.keys(UI.wins)) if (id !== d.id) closeWin(id);
    if (st.cli) {
      const w = openWin(d, 'cli'); const t = devConsole(d);
      if (t.ask && t.ask.kind === 'dialog') { t.input('no'); await sleep(150); }
      if (t.ask && t.ask.kind === 'ret') { t.input(''); await sleep(150); }
      if (t.mode === 'user' && st.cli[0] !== 'enable' && !st.keepMode) { t.input('enable'); }
      for (const c of st.cli) { await typeInto(d.term.inp, c, UI.fast ? 400 : 70); await sleep(UI.fast ? 10 : 120); d.term.inp.value = ''; t.input(c); await sleep(UI.fast ? 10 : 160); }
      void w;
    }
    if (st.nic) { Object.assign(d.nic, { ip: null, mask: null, gw: null, dns: null, dhcp: false }, st.nic); d.rt.arp = {}; NET.ver++; const w = openWin(d, 'ipcfg'); if (st.nic.dhcp) { const r = dhcpRequest(d); showFlow([r]); w.show('ipcfg'); } await sleep(UI.fast ? 20 : 700); }
    if (st.svc) { if (st.svc.dns) { d.svc.dns.on = true; for (const [n, a] of st.svc.dns) { d.svc.dns.recs = d.svc.dns.recs.filter(r => r.name !== n); d.svc.dns.recs.push({ name: n, ip: a }); } } if (st.svc.http != null) d.svc.http.on = st.svc.http; openWin(d, 'svc'); await sleep(UI.fast ? 20 : 700); }
    if (st.cmd) { const w = openWin(d, 'cmd'); for (const c of [].concat(st.cmd)) { await typeInto(d.pterm.inp, c, UI.fast ? 400 : 60); await sleep(80); d.pterm.inp.value = ''; d.pcp.input(c); await sleep(UI.fast ? 20 : 500); } void w; }
    if (st.web) { const w = openWin(d, 'web'); w.go(st.web); await sleep(UI.fast ? 30 : 900); }
    if (st.unlink) { const l = linkAt(devByName(st.unlink[0]), st.unlink[1]); if (l) delLink(l); render(); await sleep(300); }
    if (st.link) { const [a, ap, b, bp] = st.link; addLink(devByName(a), ap, devByName(b), bp); render(); await sleep(300); }
    if (st.fn) st.fn();
    st.done = true; li && li.classList.add('done');
  } catch (err) { console.error(err); }
  li && li.classList.remove('cur'); UI.busy = false; render();
}

/* ----- experiment report (assets/xlab-report.js) ----- */
UI.chk = null;
function nAdapter() {
  if (!window.XLABR) return;
  window.XLABR.use({
    id: 'net', eid: () => UI.exp ? 'e' + UI.exp.id : 'free', idx: () => UI.exp ? EXPS.indexOf(UI.exp) + 1 : 0, urlq: () => '',
    title: () => UI.exp ? [UI.exp.ar, UI.exp.en] : ['مساحة عمل حرّة', 'Free workspace'],
    circuit: () => UI.exp ? topoCircuit(UI.exp) : null,
    aim: () => UI.exp ? [UI.exp.goalAr, UI.exp.goalEn || UI.exp.goalAr] : '', theory: () => UI.exp ? [UI.exp.thAr, UI.exp.thEn || UI.exp.thAr] : '',
    steps: () => UI.exp ? UI.exp.steps.map(st => { const c = [].concat(st.cli || st.cmd || []).filter(Boolean), tail = c.length ? ` [${st.dev}: ${c.join(' ; ')}]` : ''; return [(st.ar || '') + tail, (st.en || st.ar || '') + tail]; }) : [],
    conn: () => UI.exp && UI.exp.links ? UI.exp.links.map(([a, ap, b, bp]) => `${a} ${ap} ↔ ${b} ${bp}`) : [],
    cols: () => [{h: ['التحقق', 'Check']}, {h: ['النتيجة', 'Result'], th: true}],
    rows: () => UI.exp && UI.chk ? (UI.exp.checks || []).map((c, i) => [[[c.ar, c.en || c.ar], null], [UI.chk[i] ? ['✔ ناجح', '✔ pass'] : ['✖ فاشل', '✖ fail'], ['✔ ناجح', '✔ pass']]]) : [],
    extra: () => UI.exp && UI.exp.addr ? [{h: ['جدول العناوين', 'Addressing table'], head: [['الجهاز', 'Device'], ['المنفذ', 'Interface'], 'IP / Prefix', ['البوابة', 'Gateway']], rows: UI.exp.addr}] : [],
    tasks: () => UI.exp ? UI.exp.steps.map(st => ({ok: !!st.done, t: [st.ar || '', st.en || st.ar || '']})) : [],
    q: () => UI.exp && UI.exp.qAr ? UI.exp.qAr.map((q, i) => [q, (UI.exp.qEn || [])[i] || q]) : null,
    parts: () => [$('#nlSvg', UI.root)]
  });
}
function runChecks() {
  const e = UI.exp; if (!e) return;
  UI.chk = [];
  (e.checks || []).forEach((c, i) => {
    let ok = false;
    try {
      if (c.ping) { const [a, ip] = c.ping; const d = devByName(a); let r = echoOnce(d, ip); if (!r.ok) r = echoOnce(d, ip); ok = r.ok === (c.expect !== false); }
      else if (c.ping6) { const [a, ip] = c.ping6; ok = ping6Once(devByName(a), ip).ok === (c.expect !== false); }
      else if (c.fn) ok = !!c.fn();
    } catch (x) { console.error(x); }
    (UI.chk = UI.chk || [])[i] = ok;
    const li = UI.root.querySelector(`.nl-ver li[data-c="${i}"]`); li.classList.toggle('ok', ok); li.classList.toggle('bad', !ok); $('.mk', li).textContent = ok ? '✔' : '✖';
  });
  if (window.XLABR) window.XLABR.snapAs(['نتيجة التحقق من الشبكة', 'Network verification']);
}
window.nlabInit = nlabInit;
if(window.NLAB_DEBUG)window.__nlab={NET,UI,compute,devByName,EXPS,runStep,runChecks,openWin,loadExp,TERMS,delLink,addLink,linkAt,render};})();

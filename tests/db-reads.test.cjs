// assets/db.js on a small stand-in for the Firestore SDK that counts the documents the server sends. Run: node tests/db-reads.test.cjs
const fs = require("fs"), path = require("path"), assert = require("assert"), vm = require("vm");
const src = fs.readFileSync(path.join(__dirname, "../assets/db.js"), "utf8"), tick = (ms = 5) => new Promise(r => setTimeout(r, ms));
const store = o => Object.create({getItem(k) { return k in this ? this[k] : null; }, setItem(k, v) { this[k] = String(v); }, removeItem(k) { delete this[k]; }}, Object.getOwnPropertyDescriptors(o || {}));
// one page load: DATA is the server, L/S the device's storages, c the counters
function pageLoad({DATA, L, S, path: pn = "/", uid = "u1"}) {
  const c = {reads: 0, listens: 0, persist: 0}, H = {};
  class Timestamp { constructor(s, n) { this.seconds = s; this.nanoseconds = n; } toMillis() { return this.seconds * 1000; } }
  class Query { constructor(f, col, w) { this.firestore = f; this.col = col; this.w = w || []; }
    where(k, op, v) { return new Query(this.firestore, this.col, [...this.w, [k, op, v]]); } orderBy() { return new Query(this.firestore, this.col, this.w); } limit() { return new Query(this.firestore, this.col, this.w); }
    rows() { const p = this.col + "/"; return Object.keys(DATA).filter(k => k.startsWith(p) && !k.slice(p.length).includes("/") && this.w.every(([a, , v]) => DATA[k][a] === v)); }
    snap() { const docs = this.rows().map(k => new DocumentReference(this.firestore, k).snap()); return {docs, size: docs.length, empty: !docs.length, forEach: f => docs.forEach(f), docChanges: () => docs.map(doc => ({type: "added", doc})), metadata: {fromCache: false, hasPendingWrites: false}}; }
    async get() { const s = this.snap(); c.reads += Math.max(1, s.size); return s; }
    onSnapshot(o, n) { if (typeof o === "function") n = o; c.listens++; let on = true; setTimeout(() => { if (!on) return; const s = this.snap(); c.reads += Math.max(1, s.size); n(s); }); return () => { on = false; }; } }
  class CollectionReference extends Query { constructor(f, p) { super(f, p); this.path = p; } doc(id) { return new DocumentReference(this.firestore, this.path + "/" + id); } }
  class DocumentReference { constructor(f, p) { this.firestore = f; this.path = p; this.id = p.split("/").pop(); }
    snap() { const v = DATA[this.path]; return {id: this.id, ref: this, exists: !!v, data: () => v, metadata: {fromCache: false, hasPendingWrites: false}}; }
    async get() { c.reads++; return this.snap(); } async set(v) { DATA[this.path] = v; } async update(v) { DATA[this.path] = {...DATA[this.path], ...v}; } async delete() { delete DATA[this.path]; }
    onSnapshot(n) { c.listens++; let on = true; setTimeout(() => { if (on) { c.reads++; n(this.snap()); } }); return () => { on = false; }; } }
  class WriteBatch { constructor() { this.q = []; } set(r, v) { this.q.push(() => DATA[r.path] = v); return this; } update() { return this; } delete() { return this; } async commit() { this.q.forEach(f => f()); } }
  class Firestore { constructor(app) { this.app = app; } collection(p) { return new CollectionReference(this, p); } doc(p) { return new DocumentReference(this, p); } batch() { return new WriteBatch(); } async runTransaction(f) { return f({}); } async enablePersistence() { c.persist++; } }
  const app = n => { const a = {name: n, auth: () => ({currentUser: uid ? {uid} : null, onAuthStateChanged: f => setTimeout(() => f(uid ? {uid} : null))})}; a.db = new Firestore(a); return a; };
  const w = {location: {pathname: pn}, localStorage: L, sessionStorage: S, navigator: {onLine: true}, indexedDB: {deleteDatabase: n => { c.wiped = (c.wiped || 0) + 1; const r = {}; setTimeout(() => r.onsuccess()); return r; }}, setTimeout, clearTimeout, Date, JSON, console,
    addEventListener: (k, f) => (H[k] = H[k] || []).push(f), firebase: {firestore: Object.assign(() => 0, {Query, CollectionReference, DocumentReference, Firestore, WriteBatch, Timestamp})}};
  w.window = w; vm.runInNewContext(src, w); const go = k => (H[k] || []).forEach(f => f());
  return {c, exam: app("exam").db, site: app("[DEFAULT]").db, leave: () => go("pagehide"), bell: () => go("mhk-live-now"), w};
}
const DATA = () => ({"approved/a": {name: "A", at: {toMillis: () => 5000, seconds: 5, nanoseconds: 0}}, "chats/1": {m: "u1", t: "hi"}, "chats/2": {m: "u1", t: "yo"}, "chats/3": {m: "x"}});
(async () => {
  const D = DATA(), L = store(), S = store(), open = async (o = {}) => { const p = pageLoad({DATA: D, L, S, ...o}), got = []; p.stop = p.exam.collection("chats").where("m", "==", "u1").orderBy("t").live(s => got.push(s.docs.map(d => d.data().t).join())); p.got = got; await p.exam.collection("approved").doc("a").get(); await tick(20); return p; };
  let p = await open(); assert.equal(p.c.reads, 3); p.leave();
  p = await open(); assert.equal(p.c.reads, 0, "the next page within a minute reads nothing"); assert.deepEqual(p.got, ["hi,yo"]); console.log("ok  second page: 0 reads, same content");
  D["chats/1"] = {m: "u1", t: "new"}; p.bell(); await tick(20); assert.equal(p.got.pop(), "new,yo"); console.log("ok  opening the bell asks the server at once"); p.leave();
  const d = await p.exam.collection("approved").doc("a").get(); assert.equal(d.data().at.toMillis(), 5000); assert.equal(d.exists, true);
  await p.exam.collection("approved").doc("a").update({name: "B"}); assert.equal((await p.exam.collection("approved").doc("a").get()).data().name, "B"); console.log("ok  a write is seen immediately");
  { const b = p.exam.batch(); b.set(p.exam.collection("approved").doc("a"), {name: "C"}); await b.commit(); assert.equal((await p.exam.collection("approved").doc("a").get()).data().name, "C"); console.log("ok  so is a batch"); }
  { const r = p.c.reads; await p.exam.collection("approved").doc("none").get(); D["approved/none"] = {name: "N"}; assert.equal((await p.exam.collection("approved").doc("none").get()).exists, true); assert.equal(p.c.reads, r + 2); console.log("ok  «not approved» is never remembered"); }
  { const r = p.c.reads; await p.exam.collection("approved").doc("a").get({source: "server"}); assert.equal(p.c.reads, r + 1); console.log("ok  source: server always goes to the server"); }
  p = await open({uid: "u2"}); assert(p.c.reads >= 3); console.log("ok  another account starts from nothing");
  assert.equal(p.c.persist, 0); console.log("ok  shared computer: nothing kept on the device");
  { const L2 = store(), q = pageLoad({DATA: D, L: L2, S: store()}); L2.setItem("mhk-trusted-device", "1"); L2.setItem("mhk-db-clean", "1"); let x = pageLoad({DATA: D, L: L2, S: store()}); x.exam.collection("a"); await tick(20); assert.equal(x.c.persist, 1); assert.equal(L2.getItem("mhk-db-has"), "1");
    x = pageLoad({DATA: D, L: L2, S: store(), uid: ""}); x.exam.collection("a"); await tick(20); assert.equal(L2.getItem("mhk-db-wipe"), "1"); x = pageLoad({DATA: D, L: L2, S: store()}); x.exam.collection("a"); await tick(20); assert.equal(x.c.wiped, 3); assert.equal(x.c.persist, 0); assert.equal(L2.getItem("mhk-db-has"), null); console.log("ok  personal device: kept, and deleted after signing out"); }
  { const x = pageLoad({DATA: D, L: store(), S: store(), path: "/exam/"}); await x.exam.collection("approved").doc("a").get(); await x.exam.collection("approved").doc("a").get(); assert.equal(x.c.reads, 2); console.log("ok  a running exam is untouched"); }
  process.exit(0);
})().catch(e => { console.error("FAIL", e.message); process.exit(1); });

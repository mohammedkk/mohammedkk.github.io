// Who may open a simulator (assets/account.js simAccess): the email-confirmation cases. Run: node tests/sim-access.test.cjs
const fs = require("fs"), assert = require("assert"), path = require("path");
const src = fs.readFileSync(path.join(__dirname, "../assets/account.js"), "utf8");
const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); assert(i >= 0 && j > i, a); return src.slice(i, j); };
const code = cut("const simId =", "// the email is not confirmed yet: send the link again");
const EM = "s@x.com", denied = () => { throw Object.assign(new Error("denied"), {code: "permission-denied"}); };
// a sign-in: conf = confirmed on the server, seen = this device already knows, claim = the token already says so
const user = ({conf = false, seen = conf, claim = seen}) => ({uid: "u", email: EM, emailVerified: seen, providerData: [], claim,
  async reload() { this.emailVerified = conf; }, async getIdTokenResult() { return {claims: {email_verified: this.claim, firebase: {}}}; }, async getIdToken() { this.claim = this.emailVerified; }});
const store = (u, docs, open) => ({collection: c => ({doc: id => ({collection: () => ({doc: () => ({get: async () => ({exists: false})})}),
  get: async () => { if (!open.includes(c) && !(u && u.claim)) denied(); const v = (docs[c] || {})[id]; return {exists: !!v, data: () => v}; }})})});
async function run({site, exam, siteDocs = {}, examDocs = {}, key = "vlab/fund", cr = {}}) {
  const su = user(site), eu = exam && user(exam), CFG = {config: {sims: {all: true, open: ["fund", "del003"]}}};
  const db = store(su, {...CFG, ...siteDocs}, ["config", "blocked", "users"]), ed = store(eu, examDocs, ["blocked"]);
  const app = {auth: () => ({onAuthStateChanged: f => { setTimeout(() => f(eu || null)); return () => {}; }}), firestore: () => ed};
  const siteRole = async em => { const d = await db.collection("roles").doc(em).get(); return d.exists ? d.data().r : ""; };
  const f = new Function("db", "navigator", "OWNERS", "SIM_KEY", "examApp", "siteRole", "roleLinked", "firebase", "usedSec", "canWrite", "credit", code.replace(/^function lockPaid[\s\S]*/m, "") + "\nreturn simAccess;")
    (db, {onLine: true}, ["o@x.com"], key, () => app, siteRole, false, {firestore: () => db}, async () => 0,
      u => u.emailVerified, async () => ({bought: 0, left: 0, sims: [], open: false, req: null, ...cr}));
  return f(su, key);
}
const stu = {approved: {[EM]: {at: 1}}}, role = {roles: {[EM]: {r: "stu"}}};
(async () => {
  const t = async (name, o, want) => { const r = await run(o); assert.deepStrictEqual({ok: r.ok, need: r.need}, want, name + " → " + JSON.stringify(r)); console.log("ok  " + name); };
  const YES = {ok: true, need: undefined}, no = n => ({ok: false, need: n});
  await t("verified student, email confirmed", {site: {conf: true}, exam: {conf: true}, siteDocs: role, examDocs: stu}, YES);
  await t("confirmed in the exam project only", {site: {}, exam: {conf: true}, siteDocs: role, examDocs: stu}, YES);
  await t("same, digital techniques", {site: {}, exam: {conf: true}, siteDocs: role, examDocs: stu, key: "vlab/del003"}, YES);
  await t("confirmed in the site only", {site: {conf: true}, exam: {}, siteDocs: role, examDocs: stu}, YES);
  await t("confirmed elsewhere a moment ago, old token", {site: {conf: true, seen: false}, exam: null, siteDocs: role}, YES);
  await t("device knows, token is old", {site: {conf: true, seen: true, claim: false}, exam: null, siteDocs: role}, YES);
  await t("confirmed nowhere", {site: {}, exam: {}, siteDocs: role, examDocs: stu}, no("mail"));
  await t("not a student, confirmed", {site: {conf: true}, exam: {conf: true}}, no("sub"));
  await t("not a student, confirmed in exam only", {site: {}, exam: {conf: true}}, no("mail"));
  await t("student, locked simulator", {site: {conf: true}, exam: {conf: true}, siteDocs: role, examDocs: stu, key: "vlab/net"}, no("tgrp"));
  await t("student, locked simulator, exam only", {site: {}, exam: {conf: true}, siteDocs: role, examDocs: stu, key: "vlab/net"}, no("mail"));
  const L = {site: {conf: true}, exam: {conf: true}, siteDocs: role, examDocs: stu, key: "vlab/net"};
  await t("credit, simulator not approved yet", {...L, cr: {bought: 60, left: 60}}, no("tgrp"));
  await t("credit, approved for another simulator", {...L, cr: {bought: 60, left: 60, sims: ["comm"]}}, no("tgrp"));
  await t("credit and approval", {...L, cr: {bought: 60, left: 60, sims: ["net"]}}, YES);
  await t("approval, credit used up", {...L, cr: {bought: 60, left: 0, sims: ["net"]}}, no("tgrp"));
  await t("credit, approval lifted by the developer", {...L, cr: {bought: 60, left: 60, open: true}}, YES);
  await t("free simulator with zero credit", {...L, key: "vlab/fund"}, YES);
  await t("user with approved credit", {site: {conf: true}, exam: {conf: true}, key: "vlab/net", cr: {bought: 60, left: 60, sims: ["net"]}}, YES);
  await t("banned, with credit", {site: {}, exam: {conf: true}, siteDocs: {...role, blocked: {[EM]: {at: 1}}}, examDocs: stu, cr: {bought: 60, left: 60, open: true}}, no("ban"));
  await t("banned", {site: {}, exam: {conf: true}, siteDocs: {...role, blocked: {[EM]: {at: 1}}}, examDocs: stu}, no("ban"));
})().catch(e => { console.error("FAIL", e.message); process.exit(1); });

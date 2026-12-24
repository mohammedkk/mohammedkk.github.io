// assets/helper.js: when the assistant speaks. Run: node tests/helper.test.cjs
const assert = require("assert"), fs = require("fs"), path = require("path"), {TOPICS, codeOf, count} = require("../assets/helper.js");
for (const [k, T] of Object.entries(TOPICS)) { assert(T.n >= 1 && T.t.length === 2 && T.why.length === 2 && T.do.length && T.fix, k);
  const d = `${T.t[0]} | المحاولات: 20 | الحل المعروض عليه: ${T.do[0][0]} | ما يمكنك فعله: ${T.fix}`; assert(d.length <= 300, k + " " + d.length);
  T.go.forEach(g => { const f = g[1].split("#")[0]; assert(fs.existsSync(path.join(__dirname, "..", f.endsWith("/") ? f + "index.html" : f)), g[1]); }); }
assert.equal(codeOf("err:auth/wrong-password"), "login"); assert.equal(codeOf("gate:verify"), "exam-mail"); assert.equal(codeOf("sim-"), "sim-paid"); assert.equal(codeOf("gate:blocked"), ""); assert.equal(codeOf("err:auth/weak-password"), "");
const S = {}, m = 60e3; assert(!count(S, "sim-mail", 1e9)); assert(!count(S, "sim-mail", 1e9 + 500)); assert(count(S, "sim-mail", 1e9 + m)); assert(!count(S, "sim-mail", 1e9 + 2 * m), "not again within half an hour");
const R = {}; assert(!count(R, "login", 1e9)); assert(!count(R, "login", 1e9 + 40 * m), "tries far apart are not a struggle");
console.log("ok  assistant: " + Object.keys(TOPICS).length + " obstacles");

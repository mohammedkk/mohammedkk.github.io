// A role is given to a person, never to every account at once (24 Dec 2026: one press verified 223 accounts and erased their details).
const {test} = require("node:test"), assert = require("node:assert"), fs = require("node:fs"), path = require("node:path"), src = f => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
test("no button verifies every account", () => { for (const f of ["exam/teacher.html", "exam/teacher.js"]) assert.ok(!/ap-sync/.test(src(f)), f); });
test("verifying by email leaves verified people as they are", () => { const s = src("exam/teacher.js"), a = s.slice(s.indexOf("const approve = async list"), s.indexOf('$("ap-add").onclick')); assert.match(a, /"approved", "teachers"/); assert.match(a, /filter\(\(e, i\) => !R\[i\]\.some/); });

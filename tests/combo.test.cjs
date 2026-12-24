// The fixed rule «choose, don't type»: search lists with «غير ذلك» last, and role requests on a page of their own.
const {test} = require("node:test"), assert = require("node:assert"), fs = require("node:fs"), path = require("node:path"), src = f => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
test("every page that draws a search list loads the lists and the search", () => { for (const p of ["exam/role-request.html", "exam/teacher.html", "account.html"]) { const h = src(p); assert.match(h, /assets\/combo\.js/, p); assert.match(h, /exam\/profile-lists\.js/, p); } });
test("every list a field asks for exists", () => { global.window = {}; eval(src("exam/profile-lists.js")); const P = global.window.PROFILE_LISTS;
  for (const f of ["exam/roles-admin.js", "exam/me.js"]) for (const m of src(f).matchAll(/data-combo="([a-z]+)"/g)) assert.ok(P[m[1]], f + " " + m[1]);
  for (const k of ["univ", "college", "dept", "spec", "gen", "stage", "title"]) { const L = P[k].flatMap(g => g[1]); assert.equal(new Set(L).size, L.length, k + " has a repeated name"); }
  const U = P.univ.flatMap(g => g[1]); for (const u of Object.values(P.mail)) assert.ok(U.includes(u), u); });
test("a role is not asked for on the exam dashboard", () => { assert.ok(!/id="rq-f"/.test(src("exam/teacher.js"))); assert.match(src("exam/me.js"), /role-request\.html#as=/); });

// Every role the developer's dashboard knows has its permissions written, level by level (exam/role-perms.js).
const {test} = require("node:test"), assert = require("node:assert"), fs = require("node:fs"), vm = require("node:vm");
const src = f => fs.readFileSync(require("node:path").join(__dirname, "..", f), "utf8");
test("every role has permissions at every level", () => {
  const nav = src("assets/sitenav.js"), cut = nav.slice(nav.indexOf("const LEVEL_MIN"), nav.indexOf("const perksUpTo"));
  const w = {}; vm.runInNewContext(cut + "\nwindow.SiteNav = {LEVELS, LEVEL_MIN, PERKS, levelMins};\n" + src("exam/crd-core.js") + "\n" + src("exam/role-perms.js"), {window: w});
  const roles = Object.keys(vm.runInNewContext("(" + src("exam/roles-admin.js").match(/const R = (\{[^;]+\});/)[1] + ")")).filter(r => r !== "ban"); assert.ok(roles.includes("head"));
  for (const r of [...roles, "dep"]) { const p = w.ROLE_PERMS.of(r); assert.ok(p, r + " has no permissions");
    for (const l of p.levels) assert.ok(p.perms.some(x => x[0] === l.n), `${r}: level ${l.n} is empty`);
    for (const x of p.perms) assert.ok(w.ROLE_PERMS.CAT[x[1]] && x[2] && x[3] && x[0] <= p.levels.length, `${r}: ${x}`); }
  // My page offers every role, so a new one can be asked for (or says how it is obtained)
  for (const r of [...roles.filter(r => r !== "own"), "dep"]) assert.ok(w.ROLE_ASK.some(x => x.k === r && x.ar && x.en && x.dar && x.den), r + " is missing from ROLE_ASK");
  assert.equal(w.ROLE_PERMS.of("stu").levels.length, 5); assert.equal(w.ROLE_PERMS.of("tch").levels.length, 4); assert.equal(w.ROLE_PERMS.of("crd").levels.length, 4);
});

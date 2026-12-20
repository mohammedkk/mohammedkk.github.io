// Build an exam question pack from a PRIVATE bank file (with answers), which must never be committed.
//   node scripts/build_exam_pack.mjs path/to/bank.src.json [path/to/out-dir-for-teacher-file]
// Writes:
//   exam/banks/<id>.pack.json      public, encrypted, questions WITHOUT answers (for students; cached for offline)
//   <out>/<id>.teacher.json        private, with answers and the key (the teacher imports it into /exam/teacher.html)
// A key already present in the source (field "key") is kept, so re-building does not break running exams.
import {readFileSync, writeFileSync, mkdirSync} from "node:fs";
import {webcrypto as C} from "node:crypto";
import {dirname, join, resolve} from "node:path";
const [src, out = dirname(resolve(src))] = process.argv.slice(2);
const b64u = b => Buffer.from(b).toString("base64url");
const bank = JSON.parse(readFileSync(src, "utf8"));
const key = bank.key || b64u(C.getRandomValues(new Uint8Array(32)));
let n = 0;
const qs = bank.questions.map(q => ({...q, id: q.id || `${bank.id}-${String(++n).padStart(4, "0")}`}));
const ids = new Set(); for (const q of qs) { if (ids.has(q.id)) throw new Error("duplicate id " + q.id); ids.add(q.id);
  if (!["mcq", "tf", "num", "txt"].includes(q.ty)) throw new Error("bad type " + q.id); if (q.ty === "mcq" && !(q.o && q.o.length >= 2 && q.a >= 0 && q.a < q.o.length)) throw new Error("bad mcq " + q.id); }
// options shown as drawn resistors (orc) travel without their colour names
const pub = qs.map(({a, tol, why, ...rest}) => rest.orc ? {...rest, o: rest.o.map((_, i) => String(i + 1))} : rest);
const iv = C.getRandomValues(new Uint8Array(12));
const k = await C.subtle.importKey("raw", Buffer.from(key, "base64url"), "AES-GCM", false, ["encrypt"]);
const ct = new Uint8Array(await C.subtle.encrypt({name: "AES-GCM", iv}, k, new TextEncoder().encode(JSON.stringify(pub))));
const root = resolve(dirname(new URL(import.meta.url).pathname), "..");
mkdirSync(join(root, "exam", "banks"), {recursive: true});
writeFileSync(join(root, "exam", "banks", bank.id + ".pack.json"), JSON.stringify({id: bank.id, lab: bank.lab, title: bank.title, experiments: bank.experiments, count: qs.length, iv: b64u(iv), ct: b64u(ct)}));
writeFileSync(join(out, bank.id + ".teacher.json"), JSON.stringify({...bank, key, questions: qs}, null, 1));
console.log(`${bank.id}: ${qs.length} questions -> exam/banks/${bank.id}.pack.json and ${join(out, bank.id + ".teacher.json")}`);

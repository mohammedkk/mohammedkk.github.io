// "ملفي" (part two): the public profile card and private messages, on the exam project (exam-test2026).
//   profiles/{uid}  : name, @handle, bio, photo (a small JPEG kept in the document), role, joined, lastSeen
//   handles/{handle}: {uid} – one owner per handle, so "@ali_k" always means one person
//   chats/{a_b}     : a private conversation between two users (uids sorted), with the last line and unread counts
//   chats/{a_b}/m/* : its messages
// Verified students, teachers and the owner may start a conversation; anyone may answer one opened with them.
(() => {
  const X = window.EXAM, $ = id => document.getElementById(id), bi = X.bi, esc = X.esc;
  if (typeof EXA === "undefined") return;
  const db = EXA.firestore(), auth = EXA.auth(), FV = firebase.firestore.FieldValue;
  const low = s => (s || "").trim().toLowerCase();
  const ROLE = {own: ["المطور", "Developer", "#7a2fb8"], tch: ["أستاذ موثّق", "Verified teacher", "#1f57c8"], stu: ["طالب موثّق", "Verified student", "#1f7a5a"], sub: ["مسجّل", "Registered", "#5f6b73"], crd: ["مقرر القسم", "Coordinator", "#9a5b00"]};
  const VCHECK = '<svg viewBox="0 0 24 24" width="1.05em" height="1.05em" aria-label="verified" style="vertical-align:-.16em;margin-inline-end:3px"><path fill="#1d9bf0" d="M22.25 12c0-1.43-.88-2.67-2.19-3.34.46-1.39.2-2.9-.81-3.91s-2.52-1.27-3.91-.81c-.66-1.31-1.91-2.19-3.34-2.19s-2.67.88-3.33 2.19c-1.4-.46-2.91-.2-3.92.81s-1.26 2.52-.8 3.91C2.63 9.33 1.75 10.57 1.75 12s.88 2.67 2.19 3.34c-.46 1.39-.2 2.9.81 3.91s2.52 1.26 3.91.81c.66 1.31 1.91 2.19 3.34 2.19s2.68-.88 3.34-2.19c1.39.46 2.9.2 3.91-.81s1.27-2.52.81-3.91c1.31-.67 2.19-1.91 2.19-3.34z"/><path fill="#fff" d="M10.54 16.2 6.8 12.46l1.41-1.41 2.26 2.26 4.83-5.3 1.48 1.35z"/></svg>';
  const badge = r => { const x = ROLE[r] || ROLE.sub; return (/^(own|crd|tch|stu)$/.test(r) ? VCHECK : "") + `<span style="display:inline-block;padding:1px 9px;border-radius:999px;font-size:.78em;font-weight:700;color:#fff;background:${x[2]}">${bi(x[0], x[1])}</span>`; };
  const L = () => document.documentElement.dataset.lang === "en" ? "en-GB" : "ar-IQ";
  const toD = t => !t ? null : t.toDate ? t.toDate() : new Date(t);
  const fmtDay = t => { const d = toD(t); return d ? new Intl.DateTimeFormat(L(), {dateStyle: "medium", timeZone: "Asia/Baghdad"}).format(d) : "—"; };
  const fmtTime = t => { const d = toD(t); return d ? new Intl.DateTimeFormat(L(), {dateStyle: "short", timeStyle: "short", timeZone: "Asia/Baghdad"}).format(d) : ""; };
  const ago = t => { const d = toD(t); if (!d) return "—"; const s = (Date.now() - d) / 1000;
    if (s < 180) return bi("متصل الآن", "online now"); if (s < 3600) return bi(`قبل ${Math.round(s / 60)} دقيقة`, `${Math.round(s / 60)} min ago`);
    if (s < 86400) return bi(`قبل ${Math.round(s / 3600)} ساعة`, `${Math.round(s / 3600)} h ago`); return fmtTime(d); };
  const okPhoto = p => typeof p === "string" && /^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+$/.test(p) ? p : "";
  // no photo of one's own: the email account's (Google) photo stands as the profile photo
  const gUrl = u => { const x = u && (u.photoURL || (u.providerData || []).map(d => d.photoURL).find(Boolean)) || ""; return /^https:\/\/[\w.-]+\.googleusercontent\.com\//.test(x) ? x.replace(/=s\d+-c$/, "=s256-c") : ""; };
  const fromUrl = url => new Promise((res, rej) => { const im = new Image(); im.crossOrigin = "anonymous"; im.referrerPolicy = "no-referrer"; im.onerror = rej;
    im.onload = () => { try { const s = Math.min(im.width, im.height), c = document.createElement("canvas"); c.width = c.height = 256;
      c.getContext("2d").drawImage(im, (im.width - s) / 2, (im.height - s) / 2, s, s, 0, 0, 256, 256); res(c.toDataURL("image/jpeg", .85)); } catch (e) { rej(e); } };
    im.src = url; });
  const avatar = (p, size = 84) => { const src = okPhoto(p && p.photo) || (p && /^https:\/\//.test(p.gphoto || "") ? esc(p.gphoto) : ""), n = (p && p.name || "?").trim();
    return src ? `<img src="${src}" alt="" referrerpolicy="no-referrer" style="width:${size}px;height:${size}px;border-radius:50%;object-fit:cover;flex:none;border:2px solid rgba(127,127,127,.35)">`
      : `<span style="width:${size}px;height:${size}px;border-radius:50%;flex:none;display:inline-flex;align-items:center;justify-content:center;background:#0b4f6c;color:#fff;font-weight:700;font-size:${Math.round(size / 2.4)}px">${esc(n.slice(0, 1))}</span>`; };
  const HANDLE = /^[a-z0-9_.]{3,20}$/;
  const chatId = (a, b) => a < b ? a + "_" + b : b + "_" + a;
  const qp = new URLSearchParams(location.search);

  // places on the page: profile card first, then the page's own sections, then messages and teams
  const box = id => { let e = $(id); if (!e) { e = document.createElement("div"); e.id = id; } return e; };
  const prof = box("me-prof"), chat = box("me-chat"), team = box("me-team");
  const body = $("me-body"); if (body) { body.before(prof); prof.after(team); body.after(chat); }
  const style = document.createElement("style");
  style.textContent = `.pf-head{display:flex;gap:16px;align-items:center;flex-wrap:wrap}.pf-meta{display:flex;flex-wrap:wrap;gap:6px 18px;font-size:.92em;opacity:.85;margin-top:8px}
.pf-bio{white-space:pre-wrap;margin:10px 0 0}.pf-sh{margin-top:12px;padding-top:12px;border-top:1px solid rgba(127,127,127,.22)}.pf-sh .lbl{font-size:.9em;opacity:.8;margin-bottom:8px}.pf-shb{display:flex;flex-wrap:wrap;gap:8px}.pf-shb a,.pf-shb button,.pf-qrdl{display:inline-flex;align-items:center;gap:6px;padding:7px 13px;border-radius:999px;border:1.5px solid rgba(127,127,127,.35);background:transparent;color:inherit;font:inherit;font-size:.92em;font-weight:600;cursor:pointer;text-decoration:none}.pf-shb a:hover,.pf-shb button:hover,.pf-qrdl:hover{border-color:#0b4f6c;background:rgba(11,79,108,.08)}.pf-qr{margin-top:14px;display:flex;align-items:center;gap:14px;flex-wrap:wrap}.pf-qr[hidden]{display:none}.pf-qr .q{width:150px;min-height:150px;background:#fff;border:1px solid rgba(127,127,127,.35);border-radius:12px;padding:0;overflow:hidden;cursor:zoom-in;flex:none}.pf-qr .q svg,.pf-big .q svg{display:block;width:100%;height:auto}.pf-qrt{flex:1 1 220px;min-width:0}.pf-big{border:0;border-radius:20px;background:#fff;color:#14202b;text-align:center;padding:14px 14px 18px;width:min(420px,92vw)}.pf-big::backdrop{background:rgba(0,0,0,.8)}.pf-big b{font-size:1.25em}.pf-big button{font:inherit;font-weight:700;min-height:44px;padding:0 22px;margin-top:12px;border-radius:22px;border:1.5px solid #0b4f6c;background:transparent;color:#0b4f6c;cursor:pointer}.pf-h{direction:ltr;unicode-bidi:isolate;opacity:.8}
.ch-wrap{display:grid;grid-template-columns:minmax(200px,260px) 1fr;gap:12px;min-height:360px}@media(max-width:700px){.ch-wrap{grid-template-columns:1fr}}
.ch-list{border:1px solid rgba(127,127,127,.3);border-radius:12px;overflow:auto;max-height:460px}.ch-it{display:flex;gap:10px;align-items:center;padding:10px;cursor:pointer;border-bottom:1px solid rgba(127,127,127,.18)}
.ch-it:hover,.ch-it.on{background:rgba(11,79,108,.10)}.ch-it .t{flex:1;min-width:0}.ch-it .t div{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ch-n{background:#d9692e;color:#fff;border-radius:999px;font-size:12px;font-weight:700;padding:1px 7px}
.ch-pane{border:1px solid rgba(127,127,127,.3);border-radius:12px;display:flex;flex-direction:column;min-height:360px;max-height:520px}
.ch-top{display:flex;gap:10px;align-items:center;padding:10px;border-bottom:1px solid rgba(127,127,127,.2)}.ch-msgs{flex:1;overflow:auto;padding:10px;display:flex;flex-direction:column;gap:6px}
.ch-b{max-width:78%;padding:8px 12px;border-radius:14px;white-space:pre-wrap;word-wrap:break-word;line-height:1.5}.ch-b small{display:block;opacity:.65;font-size:11px;margin-top:2px}
.ch-b .mst{cursor:pointer;margin-inline-start:6px;font-weight:700}.ch-b .mst.seen{color:#7dd3fc}.ch-b .mdt{display:block;font-size:11px;opacity:.85;margin-top:4px;border-top:1px dashed rgba(127,127,127,.5);padding-top:3px}
.ch-b.me{align-self:flex-end;background:#0b4f6c;color:#fff;border-end-end-radius:4px}.ch-b.them{align-self:flex-start;background:rgba(127,127,127,.16);border-end-start-radius:4px}
.ch-send{display:flex;gap:8px;padding:10px;border-top:1px solid rgba(127,127,127,.2)}.ch-send textarea{flex:1;font:inherit;font-size:16px;padding:8px 10px;border-radius:10px;border:1px solid rgba(127,127,127,.4);resize:none;background:transparent;color:inherit}
.pf-dlg textarea,.pf-dlg input[type=text]{font:inherit;font-size:16px;padding:9px 11px;border-radius:10px;border:1px solid rgba(127,127,127,.4);background:transparent;color:inherit;width:100%;box-sizing:border-box}`;
  style.textContent += `.pf-tch .me-tch{display:none}.pf-g{display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:10px 0;border-bottom:1px solid rgba(127,127,127,.22)}.pf-g>div{flex:1 1 200px;overflow-wrap:anywhere}.lg-btn{font:inherit;font-size:.9em;font-weight:700;cursor:pointer;background:transparent;margin-inline-start:4px}
#me-chat{display:none}.lg-conv{padding:0 16px 16px;overflow:auto}.lg-conv[hidden],.lg-list[hidden]{display:none}.lg-conv .ch-wrap{min-height:min(520px,70vh)}
.ch-back{display:none;font:inherit;font-size:20px;background:transparent;border:0;color:inherit;cursor:pointer;padding:4px 8px}
@media(max-width:700px){.lg-conv .ch-wrap.conv .ch-list{display:none}.lg-conv .ch-wrap:not(.conv) .ch-pane{display:none}.lg-conv .ch-back{display:inline-block}}
.lg-all{border:1px solid rgba(127,127,127,.3);border-radius:10px;margin-top:8px}.lg-all[hidden]{display:none}.lg-rows{max-height:260px;overflow:auto;border-top:1px solid rgba(127,127,127,.25)}
.lg-row{display:flex!important;gap:8px;align-items:center;padding:6px 10px;margin:0!important;border-bottom:1px solid rgba(127,127,127,.15);cursor:pointer}.lg-row input{width:auto!important}.lg-chk{display:inline-flex!important;gap:6px;align-items:center;margin:0!important}.lg-chk input{width:auto!important}
.lg-new{padding:0 16px 12px}.lg-new[hidden]{display:none}.lg-new label{display:block;font-size:.9em;margin:6px 0 4px}.lg-new input,.lg-new textarea{width:100%;box-sizing:border-box;font:inherit;font-size:16px;padding:8px 10px;border-radius:10px;border:1px solid rgba(127,127,127,.45);background:transparent;color:inherit}
.lg-sug{display:flex;flex-direction:column;border:1px solid rgba(127,127,127,.3);border-radius:10px;margin-top:4px;max-height:220px;overflow:auto}.lg-sug:empty{display:none}.lg-sug button{display:flex;gap:8px;align-items:center;text-align:start;font:inherit;color:inherit;background:transparent;border:0;border-bottom:1px solid rgba(127,127,127,.2);padding:6px 10px;cursor:pointer}.lg-sug button:hover{background:rgba(127,127,127,.12)}
.lg-to{display:flex;gap:6px;flex-wrap:wrap;margin-top:6px}.lg-to span{display:inline-flex;gap:6px;align-items:center;background:#0b4f6c;color:#fff;border-radius:999px;padding:3px 6px 3px 12px;font-size:.9em}.lg-to button{font:inherit;background:transparent;border:0;color:#fff;cursor:pointer;padding:0 4px}
.lg-dlg{width:min(1000px,96vw);max-height:92vh;padding:0;border:1px solid rgba(127,127,127,.35);border-radius:16px;background:var(--card,var(--bg,#fff));color:inherit}.lg-dlg::backdrop{background:rgba(0,0,0,.55)}
.lg-in{display:flex;flex-direction:column;max-height:92vh}.lg-top{display:flex;gap:10px;align-items:center;padding:14px 16px 8px}.lg-top h2{margin:0;flex:1;border:0;padding:0;font-size:1.15em}
.lg-x{font:inherit;font-size:20px;line-height:1;background:transparent;border:0;color:inherit;cursor:pointer;padding:8px}.lg-tabs{display:flex;gap:8px;padding:0 16px 10px;flex-wrap:wrap}
.lg-tabs button{font:inherit;font-size:.92em;padding:6px 14px;border-radius:999px;border:1px solid rgba(127,127,127,.4);background:transparent;color:inherit;cursor:pointer}.lg-tabs button.on{background:#0b4f6c;border-color:#0b4f6c;color:#fff}
.lg-list{overflow:auto;border-top:1px solid rgba(127,127,127,.25);min-height:120px}.lg-it{display:flex;gap:10px;align-items:flex-start;width:100%;text-align:start;font:inherit;color:inherit;background:transparent;border:0;border-bottom:1px solid rgba(127,127,127,.18);padding:11px 16px;cursor:pointer}
.lg-it:hover{background:rgba(127,127,127,.12)}.lg-it .t{flex:1;min-width:0}.lg-it .x{white-space:pre-wrap;overflow-wrap:anywhere;margin-top:3px}.lg-d{font-size:.8em;font-weight:700;border-radius:999px;padding:1px 8px;color:#fff;white-space:nowrap}.lg-d.in{background:#1f7a5a}.lg-d.out{background:#1f57c8}`;
  document.head.appendChild(style);

  let TOT = 0, CHATS = [], ME = null, MYP = null, unsubChats = null, unsubMsgs = null, seenT = null, openId = "";

  // ---------- my role, worked out from the lists the rules check ----------
  async function myRole(u) {
    if (X.isAdmin(u)) return "own";
    const em = low(u.email), g = c => db.collection(c).doc(em).get().then(x => x.exists).catch(() => null);
    const [t, a] = await Promise.all([g("teachers"), g("approved")]);
    return t ? "tch" : a ? "stu" : t === null || a === null ? null : "sub";   // null: could not be read. Never taken as "not verified"
  }
  // The server may give no answer (weak connection, the free daily quota used up): Firestore then keeps a write waiting with no
  // error, and the button looked dead. After 12 seconds the person is told.
  const inTime = p => Promise.race([p, new Promise((_, no) => setTimeout(() => no(Object.assign(new Error("slow"), {code: "slow"})), 12000))]);
  const why = e => { const c = String((e && e.code) || (e && e.message) || e);
    return /resource-exhausted/.test(c) ? bi("بلغ الموقع حدّه اليومي من الاستخدام. أعد المحاولة لاحقاً، ومعلوماتك المحفوظة سليمة.", "The site has reached its daily usage limit. Try again later; what you saved is safe.")
      : /slow|unavailable|deadline|network|offline/.test(c) ? bi("الخادم لا يستجيب الآن. تحقق من الإنترنت ثم أعد المحاولة بعد قليل.", "The server is not answering. Check your connection and try again shortly.")
      : /permission-denied/.test(c) ? bi("رفض الخادم العملية. حدّث الصفحة ثم أعد المحاولة، وإن تكرر ذلك فأبلغ المطور من «الدعم التقني».", "The server refused this. Reload and try again; if it repeats, tell the developer from “Support”.") : esc(c); };
  async function claimHandle(uid, want) {
    for (let i = 0; i < 6; i++) {
      const h = i ? (want.slice(0, 15) + Math.floor(Math.random() * 9000 + 1000)).slice(0, 20) : want;
      const ref = db.collection("handles").doc(h);
      try { const ok = await db.runTransaction(async tx => { const d = await tx.get(ref); if (d.exists) return d.data().uid === uid; tx.set(ref, {uid}); return true; }); if (ok) return h; } catch (e) {}
    }
    return "";
  }
  // make or refresh my profile: role, name, joined (from the app account), last seen
  // the last copy of my profile kept on this device, for when there is no connection
  const KP = uid => "mhk-prof:" + uid;
  const trusted = () => { try { return localStorage.getItem("mhk-trusted-device") === "1"; } catch (_) { return false; } };
  const profileStore = () => trusted() ? localStorage : sessionStorage;
  const privateRef = uid => db.collection("profilePrivate").doc(uid);
  // Move a legacy number in one transaction: if any write fails, the original remains.
  async function moveNumber(uid, seed = "") {
    const ref = db.collection("profiles").doc(uid), priv = privateRef(uid);
    return db.runTransaction(async tx => {
      const [d, q] = await Promise.all([tx.get(ref),tx.get(priv)]);
      const old = d.exists ? d.data() : {}, has = Object.prototype.hasOwnProperty.call(old,"sno");
      const stored = q.exists ? q.data().sno : undefined;
      if (has && (typeof old.sno !== "string" || old.sno.length > 100 || (q.exists && stored !== old.sno))) throw new Error("number-conflict");
      if (has) {
        if (!q.exists) tx.set(priv,{sno:old.sno,at:FV.serverTimestamp()});
        tx.update(ref,{sno:FV.delete()});
        return {moved:true,number:old.sno};
      }
      if (q.exists) return {moved:false,number:stored || ""};
      if (seed) tx.set(priv,{sno:String(seed).slice(0,100),at:FV.serverTimestamp()});
      return {moved:false,number:String(seed || "").slice(0,100)};
    });
  }
  // Owner-only, paginated, resumable migration. No numbers are displayed or exported.
  function privacyPanel(p) {
    if (!ME || !X.isAdmin(ME) || p.role !== "own" || document.getElementById("pf-privacy")) return;
    const box=document.createElement("section");box.id="pf-privacy";box.className="card";
    box.innerHTML = `<h3>${bi("حماية بيانات الطلبة","Student data protection")}</h3><p>${bi("نقل الأرقام الجامعية القديمة من الملفات العامة إلى سجلات خاصة. لا تُعرض الأرقام ولا تُحذف قبل نسخها بنجاح.","Move legacy student numbers to private records. No numbers are shown or removed before a successful copy.")}</p><button class="btn" id="pf-migrate" type="button">${bi("ترحيل الأرقام الجامعية","Migrate student numbers")}</button><p id="pf-migrate-status" role="status"></p>`;
    prof.appendChild(box);
    box.querySelector("#pf-migrate").onclick=async()=>{
      const b=box.querySelector("#pf-migrate"),out=box.querySelector("#pf-migrate-status");
      if(!confirm("ترحيل الأرقام القديمة إلى سجلات خاصة دون فقد البيانات؟ / Move legacy numbers to private records?"))return;
      b.disabled=true; let moved=0,skipped=0,scanned=0,last=null;
      try {
        while (true) {
          if(!ME || !X.isAdmin(ME))throw new Error("signed-out");
          let query=db.collection("profiles").orderBy(firebase.firestore.FieldPath.documentId()).limit(100);
          if(last) query=query.startAfter(last);
          const page=await query.get({source:"server"});
          if(page.empty)break;
          for(const d of page.docs) {
            scanned++;
            if(Object.prototype.hasOwnProperty.call(d.data(),"sno")) {
              try { const result=await moveNumber(d.id); if(result.moved)moved++; }
              catch (_) { skipped++; }
            }
          }
          last=page.docs[page.docs.length-1];
          out.textContent="Scanned "+scanned+" | Moved "+moved+" | Needs review "+skipped;
          if(page.size<100)break;
        }
        await db.collection("securityAudit").add({action:"profile-number-migration",uid:ME.uid,at:FV.serverTimestamp(),moved,skipped});
        out.textContent="تم الفحص / Scanned: "+scanned+" | نُقل / Moved: "+moved+" | مراجعة / Needs review: "+skipped;
      } catch(_){out.textContent="توقف / Stopped. Moved: "+moved+" | Needs review: "+skipped+" — أعد المحاولة / Retry";}
      finally{b.disabled=false;}
    };
  }
  const keptProf = u => { let c = null; try { c = JSON.parse(profileStore().getItem(KP(u.uid)) || "null"); } catch (e) {}
    if (c) { c.joined = c.joined ? new Date(c.joined) : null; c.lastSeen = new Date(); c.offline = true; return c; }
    return {email: low(u.email), name: u.displayName || low(u.email).split("@")[0], handle: "", bio: "", role: "sub", unk: true, offline: true}; };   // unk: the role is not known, not "unverified"
  const keepProf = (uid, p) => { const c = Object.assign({}, p, {joined: (toD(p.joined) || new Date()).getTime(), lastSeen: Date.now()});
    delete c.sno; try { if(!trusted()) localStorage.removeItem(KP(uid)); profileStore().setItem(KP(uid), JSON.stringify(c)); } catch (e) { try { delete c.photo; profileStore().setItem(KP(uid), JSON.stringify(c)); } catch (x) {} } };
  // the name on the profile is THE name: the app account (users/{uid}.name, read by the owner's lists and dashboards) follows it
  const syncName = async (u, name) => { name = String(name || "").trim().slice(0, 60); if (!name) return;
    try { localStorage.setItem("mhk-pname:" + low(u.email), name); } catch (e) {}
    try { const su = await X.siteUser; if (su && low(su.email) === low(u.email)) await firebase.firestore().collection("users").doc(su.uid).set({name}, {merge: true}); } catch (e) {} };
  async function ensureMine(u) {
    const ref = db.collection("profiles").doc(u.uid), d = await ref.get().catch(() => "x");
    // unreadable (offline): writing now would replace the saved profile (bio, @username, photo) with an empty one once back online
    if (d === "x") return keptProf(u);
    const old = d && d.exists ? d.data() : null;
    const role = await myRole(u) || (old && old.role) || (keptProf(u).unk ? "" : keptProf(u).role), su = await X.siteUser.catch(() => null);
    if (!role) return keptProf(u);
    let name = (old && old.name) || "";
    if (!name) { const em = low(u.email);
      const src = role === "tch" ? await db.collection("teachers").doc(em).get().catch(() => null) : role === "stu" ? await db.collection("approved").doc(em).get().catch(() => null) : null;
      name = (src && src.exists && src.data().name) || (su && su.displayName) || u.displayName || em.split("@")[0]; }
    let handle = old && old.handle;
    if (!handle) { const base = low(u.email).split("@")[0].replace(/[^a-z0-9_.]/g, "").slice(0, 16).padEnd(3, "0"); handle = await claimHandle(u.uid, base); }
    const joined = (su && su.metadata && su.metadata.creationTime) ? new Date(su.metadata.creationTime) : (old && old.joined) || new Date();
    const p = {email: low(u.email), name: String(name).slice(0, 80), handle: handle || "", bio: (old && old.bio) || "", role, joined: old && old.joined ? old.joined : joined, lastSeen: FV.serverTimestamp()};
    // academic details: kept from before, else taken from the approval record (student) or the teacher record
    let src = null; if (role === "stu" || role === "tch") { const r = await db.collection(role === "tch" ? "teachers" : "approved").doc(low(u.email)).get().catch(() => null); src = r && r.exists ? r.data() : null; }
    const MAP = {univ: ["univ", "inst", "institution"], college: ["college"], dept: ["dept"], spec: ["spec"], stage: ["stage"], section: ["section"], shift: ["shift"], title: ["title"]};
    Object.keys(MAP).forEach(k => { const v = (old && old[k]) || (src && MAP[k].map(x => src[x]).find(Boolean)) || ""; if (v) p[k] = String(v).slice(0, 100); });
    let score = null;
    try { const sd = su && await firebase.firestore().collection("users").doc(su.uid).get(); const sc = window.MHKLab ? await window.MHKLab.score(su.uid, su.email).catch(() => null) : null, m = sc ? sc.points : (sd && sd.data() || {}).usageMin || 0, SN = window.SiteNav;
      p.hrs = Math.floor(m / 60); p.lv = SN && (role === "stu" || role === "tch") ? SN.level(role, m).n : 0; p._min = m; score = sc; } catch (e) {}
    const min = p._min || 0; delete p._min;
    if (old && okPhoto(old.photo)) p.photo = old.photo;
    const g = gUrl(su) || gUrl(u);
    if (!p.photo && g) p.photo = await fromUrl(g).catch(() => "");   // saved, so others see it too
    if (!p.photo) delete p.photo;
    // Preserve all legacy fields and never write the number to the public directory.
    let ownNumber = (old && old.sno) || (src && src.sno) || "";
    try { ownNumber = (await moveNumber(u.uid, ownNumber)).number; }
    catch (_) { /* older rules, conflict, or offline: leave original record intact */ }
    keepProf(u.uid, p); syncName(u, p.name);
    const safeWrite = {...p};
    if (old && old.photo && !okPhoto(old.photo) && !p.photo) safeWrite.photo = FV.delete();
    ref.set(safeWrite,{merge:true}).catch(e => console.warn("profile", e.code || e));
    return Object.assign({}, p, {sno:ownNumber,lastSeen: new Date(), min, score}, old && old.crd ? {crd: old.crd} : {}, !p.photo && g ? {gphoto: g} : {});
  }

  // ---------- academic details, completeness, strength and visits ----------
  const acad = p => [p.title, p.univ, p.college, p.dept, p.spec, p.stage && ((L() === "en-GB" ? "Year " : "المرحلة ") + p.stage), p.section && ((L() === "en-GB" ? "Group " : "شعبة ") + p.section), p.shift && ((L() === "en-GB" ? "Study " : "الدراسة ") + p.shift)].filter(Boolean).join(" · ").replace(/<[^>]+>/g, "");
  const autoH = em => low(em).split("@")[0].replace(/[^a-z0-9_.]/g, "").slice(0, 16).padEnd(3, "0");
  let PHONE_OK = null;
  const phDue = () => !!(window.SiteNav && SiteNav.phoneDue && SiteNav.phoneDue());   // asked for from level 3 only
  function missing(p) {
    const m = [], need = (ok, ar, en) => { if (!ok) m.push([ar, en]); };
    need(String(p.name || "").trim().split(/\s+/).length >= 3, "الاسم الثلاثي", "Full name (three parts)");
    need(p.handle && p.handle !== autoH(p.email) && !new RegExp("^" + autoH(p.email).slice(0, 15).replace(/\./g, "\\.") + "\\d{4}$").test(p.handle), "اسم المستخدم (يوزر) من اختيارك", "A username of your choice");
    need(p.univ, p.role === "tch" ? "الجامعة أو المؤسسة" : "الجامعة", "University");
    need(p.dept, "القسم", "Department"); need(p.spec, "التخصص", "Specialisation");
    if (p.role === "stu") { need(p.stage, "المرحلة", "Year"); need(p.section, "الشعبة", "Group"); need(p.shift, "الدراسة (صباحي/مسائي)", "Study (morning/evening)"); }
    if (p.role === "tch") need(p.title, "اللقب العلمي", "Academic title");
    if (PHONE_OK === false && phDue()) m.push(["رقم الهاتف (توثيق)", "Phone number (verify)"]);
    return m;
  }
  // «عرض متطلبات الترقية»: a bar for the way to the next level, and one for each thing that adds to it, with what to do next
  function reqs(p, S, min, cur, nx) {
    const SN = window.SiteNav, E = SN.levelMins(p.role), from = E[cur.n - 1], to = E[cur.n], need = to - from, got = Math.max(0, min - from), pc = Math.min(100, Math.round(got / need * 100));
    const bar = (w, c) => `<div style="height:12px;border-radius:99px;background:rgba(127,127,127,.22);overflow:hidden;margin:4px 0 2px"><div style="height:100%;width:${Math.max(0, Math.min(100, w))}%;background:${c}"></div></div>`;
    const parts = [["📱", "الوقت في التطبيق", "Time in the app", S.app || 0, "#0284c7", "يُحتسب وأنت تتصفح الملازم والمحاكيات وصفحات البوابة.", "Counts while you use the manuals, simulators and pages."],
      ["🧪", "الوقت في المختبرات", "Time in the labs", S.lab || 0, "#7c3aed", "يُحتسب في صفحات المختبرات والمحاكيات، إضافةً إلى وقت التطبيق.", "Counts on lab and simulator pages, on top of the app time."],
      ["📚", "وقت القراءة في المكتبة", "Reading time in the library", S.read || 0, "#16a34a", "يُحتسب لكل كتاب ومصدر تفتحه في قارئ المكتبة، ويظهر في «مكتبتي».", "Counts for each book you open in the library reader; shown under “My library”."],
      ["✅", "التجارب المنجزة", "Experiments done", (S.done || 0) * 30, "#c2410c", "كل تجربة تؤشّر عليها «أنجزت» تضيف نصف ساعة.", "Each experiment you tick “Done” adds half an hour."],
      ["💬", "المشاركة ومساعدة الزملاء", "Taking part and helping classmates", S.talk || 0, "#db2777", "في أسئلة التجارب بصفحات المختبرات: كل سؤال أو إجابة تضيف 5 دقائق (حتى 6 يومياً)، وكل إجابة عُدّت مفيدة تضيف نصف ساعة (حتى 3 يومياً).", "On the lab pages: each question or answer adds 5 minutes (up to 6 a day), each answer found helpful adds half an hour (up to 3 a day)."],
      ...(p.role === "stu" ? [["⭐", "نقاط التقييم من الأساتذة", "Evaluation points from teachers", (S.plus || 0) * 60 + (S.boost || 0), "#c58a00", "كل نقطة يمنحها لك أستاذك تضيف ساعة، ومعها ما أضافته الترقية إن وُجدت.", "Each point from a teacher adds an hour, plus what a promotion added, if any."]] : [])];
    const tot = Math.max(1, parts.reduce((a, x) => a + x[3], 0));
    return `<details style="margin-top:10px"><summary class="btn ghost" style="display:inline-flex;cursor:pointer;list-style:none">📈 ${bi("عرض متطلبات الترقية", "Show what the next level needs")}</summary>
      <div style="margin-top:10px;padding:12px;border-radius:12px;border:1px solid rgba(127,127,127,.3)">
        <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><b>⬆️ ${bi(`الطريق إلى المستوى ${cur.n + 1} «${nx[1]}»`, `The way to level ${cur.n + 1}, “${nx[2]}”`)}</b><b>${pc}%</b></div>
        ${bar(pc, "#0b4f6c")}<small style="opacity:.8">${bi(`أنجزت ${SN.usageText(got)} من ${SN.usageText(need)} المطلوبة لهذا المستوى، وبقي ${SN.usageText(Math.max(0, to - min))}.`, `${SN.usageText(got)} of the ${SN.usageText(need)} this level needs; ${SN.usageText(Math.max(0, to - min))} left.`)}</small>
        <p style="margin:12px 0 4px"><b>${bi("ما الذي يرفع رصيدك:", "What raises your total:")}</b></p>
        ${parts.map(x => `<div style="margin:8px 0"><div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><span>${x[0]} ${bi(x[1], x[2])}</span><b>${x[0] === "✅" ? bi(`${S.done || 0} تجربة = ${SN.usageText(x[3])}`, `${S.done || 0} = ${SN.usageText(x[3])}`) : SN.usageText(x[3])}</b></div>
          ${bar(x[3] / tot * 100, x[4])}<small style="opacity:.75">${bi(x[5], x[6])}</small></div>`).join("")}
        ${cur.n + 1 >= (SN.PHONE_FROM || 3) && !(window.SiteNav.phoneOk && SiteNav.phoneOk()) ? `<p style="margin:10px 0 0">📞 ${bi("من المستوى 3 تُفتح المزايا الإضافية بعد توثيق رقم هاتفك من «صفحتي».", "From level 3 the extra permissions open once your phone number is confirmed on “My page”.")}</p>` : ""}
      </div></details>`;
  }
  // one box: how complete the profile is, the level by score, and what is left to reach the next one
  function strength(p, mine) {
    const SN = window.SiteNav, lv = SN && (p.role === "stu" || p.role === "tch"), m = mine ? missing(p) : [];
    if (mine) try { localStorage.setItem("mhk-miss:" + low(p.email), String(m.length)); } catch (e) {}
    if (!lv && !mine) return "";
    const total = 6 + (p.role === "stu" ? 3 : p.role === "tch" ? 1 : 0) - (PHONE_OK === null || !phDue() ? 1 : 0), pct = Math.round((total - m.length) / total * 100);
    let h = "", col = "#0b4f6c", bdg = "";
    if (lv) {
      const L = SN.LEVELS[p.role], min = mine && p.min != null ? p.min : (p.hrs || 0) * 60, cur = mine ? SN.level(p.role, min) : Object.assign({}, SN.level(p.role, min), p.lv ? {n: Math.min(p.lv, L.length)} : {});
      const E = SN.levelMins(p.role), seg = i => i === L.length - 1 ? 1 : Math.min(1, Math.max(0, (min - E[i]) / (E[i + 1] - E[i]))), nx = L[cur.n], left = nx ? E[cur.n] - min : 0, S = p.score || {};
      col = L[cur.n - 1][3]; bdg = SN.levelBadge(p.role, E[cur.n - 1]);
      h = `<div style="display:grid;grid-template-columns:repeat(${L.length},1fr);gap:4px;margin-top:12px">${L.map((x, i) => `<div><div style="height:10px;border-radius:99px;background:rgba(127,127,127,.22);overflow:hidden"><div style="height:100%;width:${Math.round((i < cur.n - 1 ? 1 : i === cur.n - 1 ? (mine ? seg(i) : .5) : 0) * 100)}%;background:${x[3]}"></div></div>
        <div style="font-size:.78em;margin-top:3px;text-align:center;line-height:1.35;${i === cur.n - 1 ? "font-weight:700;color:" + x[3] : "opacity:.7"}">${x[0]} ${bi(x[1], x[2])}</div></div>`).join("")}</div>`
        + (mine ? `<p style="margin:12px 0 0">${nx ? `⬆️ ${bi(`للانتقال إلى المستوى ${cur.n + 1} «${nx[1]}» تحتاج`, `To reach level ${cur.n + 1}, “${nx[2]}”, you need`)} <b>${SN.usageText(Math.max(1, left))}</b> ${bi("إضافية.", "more.")}` : `🏆 ${bi("وصلت أعلى مستوى. أحسنت!", "You reached the top level.")}`}</p>
          <div class="pf-meta" style="margin-top:6px"><span>⏱️ ${bi("رصيدك الآن:", "Your total now:")} <b>${SN.usageText(min)}</b></span>${S.app != null ? `<span>📱 ${bi("التطبيق:", "App:")} <b>${SN.usageText(S.app)}</b></span><span>🧪 ${bi("المختبرات:", "Labs:")} <b>${SN.usageText(S.lab)}</b></span><span>📚 ${bi("المكتبة:", "Library:")} <b>${SN.usageText(S.read || 0)}</b></span><span>✅ ${bi("التجارب المنجزة:", "Experiments done:")} <b>${S.done || 0}</b></span>${S.talk ? `<span>💬 ${bi("المشاركة ومساعدة الزملاء:", "Helping classmates:")} <b>${SN.usageText(S.talk)}</b></span>` : ""}${S.plus ? `<span>⭐ ${bi("نقاط التقييم:", "Points:")} <b>${S.plus}</b></span>` : ""}${S.boost ? `<span>⬆️ ${bi("ترقية:", "Promotion:")} <b>${SN.usageText(S.boost)}</b></span>` : ""}` : ""}</div>
          ${nx ? `<small style="opacity:.8;display:block;margin-top:4px">${bi("يُحسب الرصيد من وقتك في التطبيق، ووقتك في المختبرات، ووقت القراءة في المكتبة، ومن كل تجربة تنجزها (نصف ساعة)، ومن أسئلتك وإجاباتك لزملائك" + (p.role === "stu" ? "، ومن كل نقطة تقييم يمنحها لك أستاذك (ساعة)." : "."), "The total counts your time in the app, in the labs, reading in the library, and each experiment you finish (half an hour each).")}</small>${reqs(p, S, min, cur, nx)}` : ""}`
          : `<div class="pf-meta" style="margin-top:8px"><span>⏱️ ${bi("ساعات الاستخدام:", "Hours in the app:")} <b>${p.hrs || 0}</b></span></div>`);
    }
    const mb = !mine ? "" : `<div style="margin-top:12px;padding-top:12px;border-top:1px solid rgba(127,127,127,.25)"><div style="display:flex;justify-content:space-between;gap:8px"><b>📋 ${bi("اكتمال الملف", "Profile completeness")}</b><b>${pct}%</b></div>
      <div style="height:10px;border-radius:99px;background:rgba(127,127,127,.22);overflow:hidden;margin-top:6px"><div style="height:100%;width:${pct}%;background:${m.length ? "#d32f2f" : "#16a34a"}"></div></div>
      ${m.length ? `<p style="margin:8px 0">🔴 <b>${bi("ينقصك:", "Missing:")}</b> ${m.map(x => bi(x[0], x[1])).join(bi("، ", ", "))}</p><div style="display:flex;flex-wrap:wrap;gap:8px"><button class="btn" type="button" id="pf-fix">✏️ ${bi("إكمال الملف", "Complete my profile")}</button>${m.some(x => /هاتف/.test(x[0])) ? ` <a class="btn ghost" href="#a-phone">📱 ${bi("توثيق الرقم", "Verify phone")}</a>` : ""}</div>`
        : `<p style="margin:8px 0 0;color:#16a34a;font-weight:700">✅ ${bi("ملفك مكتمل.", "Your profile is complete.")}</p>`}</div>`;
    return `<div id="pf-str" style="margin-top:14px;padding:14px;border-radius:14px;border:1.5px solid ${col}66;background:${col}12">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px"><b>💪 ${lv ? bi("قوة الملف والمستوى", "Profile strength and level") : bi("قوة الملف", "Profile strength")}</b>${bdg}</div>${h}${mb}</div>`;
  }
  // profile visits: each visitor counts once a day
  async function showVisits(p, mine) {
    const uid = mine ? ME.uid : p.uid; if (!uid) return;
    const ref = db.collection("profileViews").doc(uid);
    if (!mine) { const k = "mhk-pv:" + uid + ":" + new Date().toISOString().slice(0, 10);
      try { if (!localStorage.getItem(k)) { await db.runTransaction(async tx => { const d = await tx.get(ref); tx.set(ref, {n: d.exists ? (d.data().n || 0) + 1 : 1}); }); localStorage.setItem(k, "1"); } } catch (e) {} }
    const n = await ref.get().then(d => d.exists ? d.data().n || 0 : 0).catch(() => null);
    const el = $("pf-visits"); if (el && n !== null) el.innerHTML = `👁️ ${bi("زيارات الملف:", "Profile visits:")} <b>${n}</b>`;
  }
  // the simulators' experiment reports take the name, number/group and year from here
  function cacheMe(p) {
    try { const o={name:p.name||"",id:p.section||"",stage:p.stage||"",univ:p.univ||"",dept:p.dept||"",email:p.email||"",at:Date.now()}; if(trusted()) localStorage.setItem("mhk-prof",JSON.stringify(o)); else {localStorage.removeItem("mhk-prof");sessionStorage.setItem("mhk-prof",JSON.stringify(o));} } catch (e) {}
  }
  // read an ID card photo on this device (nothing is uploaded or kept) and fill what can be found
  const loadOCR = () => window.Tesseract ? Promise.resolve() : new Promise((ok, no) => { const sc = document.createElement("script"); sc.src = "https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js"; sc.onload = ok; sc.onerror = no; document.head.appendChild(sc); });
  function parseID(text) {
    const lines = text.split(/\n+/).map(x => x.replace(/[|:؛;]+/g, " ").replace(/\s+/g, " ").trim()).filter(Boolean), o = {};
    const after = (re) => { for (const l of lines) { const m = l.match(re); if (m && m[1] && m[1].trim().length > 1) return m[1].trim(); } return ""; };
    const n1 = after(/(?:^|\s)(?:الاسم|اسم الطالب|الإسم)\s*(.+)$/), fa = after(/(?:^|\s)(?:الأب|الاب|اسم الأب)\s*(.+)$/), gr = after(/(?:^|\s)(?:الجد|اسم الجد)\s*(.+)$/), la = after(/(?:^|\s)اللقب\s*(.+)$/);
    const full = [n1, fa, gr].filter(Boolean).join(" "); if (full) o.name = (full + (la && !full.includes(la) ? " " + la : "")).trim();
    o.univ = after(/(جامعة\s+[^\d]+)/); o.college = after(/(?:^|\s)(كلية\s+[^\d]+)/); o.dept = after(/(?:^|\s)(?:القسم|قسم)\s*([^\d]+)/);
    o.stage = after(/(?:^|\s)المرحلة\s*(\S+)/); o.sno = after(/(?:الرقم الجامعي|رقم الطالب|الرقم)\s*([\d\/-]{3,})/);
    Object.keys(o).forEach(k => { if (!o[k]) delete o[k]; else o[k] = o[k].slice(0, 100); });
    return {found: o, lines};
  }

  // ---------- sharing the profile: copy the link, WhatsApp, QR code (nothing else, by the owner's choice) ----------
  const pLink = p => location.origin + "/account.html?u=" + encodeURIComponent(p.handle || "");
  function shareBox(p, mine) {
    const link = pLink(p), u = encodeURIComponent(link), t = encodeURIComponent((p.name || "") + " · " + document.title);
    const ic = (d, c) => `<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path fill="${c}" d="${d}"/></svg>`;
    const WA = "M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm5.8 14.1c-.2.7-1.4 1.3-2 1.4-.5.1-1.2.1-1.9-.1-.4-.1-1-.3-1.7-.6-3-1.3-4.9-4.3-5.1-4.5-.1-.2-1.2-1.6-1.2-3.1s.8-2.2 1-2.5c.3-.3.6-.4.8-.4h.6c.2 0 .4 0 .6.5l.9 2.1c.1.2.1.4 0 .5l-.3.5-.4.5c-.1.1-.3.3-.1.6.1.3.6 1.1 1.4 1.8 1 .9 1.8 1.1 2.1 1.3.3.1.4.1.6-.1l.8-1c.2-.3.4-.2.6-.1l2 .9c.3.1.5.2.5.3.1.1.1.6-.1 1.3z";
    const href = {wa: "https://wa.me/?text=" + t + "%0A" + u};
    const a = (k, d, c, ar, en) => `<a href="${href[k]}" target="_blank" rel="noopener">${ic(d, c)}${bi(ar, en)}</a>`;
    return `<div class="pf-sh"><div class="lbl">${mine ? bi("شارك صفحتك", "Share your page") : bi("شارك هذه الصفحة", "Share this page")}</div>
      <div class="pf-shb">${p.handle ? `<button type="button" class="pf-copy">🔗 ${bi("نسخ الرابط", "Copy link")}</button>` : ""}
      ${!p.handle ? "" : a("wa", WA, "#25d366", "واتساب", "WhatsApp")}
      </div>
      <div class="pf-qr"><button type="button" class="q" title="QR"></button><div class="pf-qrt"><b>${mine ? bi("باركودي", "My QR code") : bi("باركود", "QR code of") + " " + esc(p.name || "")}</b>
        <div style="opacity:.8;font-size:.92em;margin:2px 0 8px">${mine ? bi("اعرضه لزميلك أو أستاذك ليضيفك إلى مجموعة أو يفتح معك محادثة. يبقى نفسه حتى لو غيّرت اسم المستخدم.", "Show it to a classmate or teacher to be added to a group or start a chat. It stays the same if you change your username.") : bi("امسحه من داخل التطبيق لإضافته إلى مجموعة أو مراسلته.", "Scan it in the app to add them to a group or message them.")}</div>
        <div class="pf-shb"><button type="button" class="pf-qrbig">🔍 ${bi("تكبير", "Enlarge")}</button><button type="button" class="pf-qrdl">⬇️ ${bi("تنزيل", "Download")}</button>${mine ? `<button type="button" class="pf-scan">📷 ${bi("مسح باركود شخص", "Scan someone's QR")}</button>` : ""}</div></div></div></div>`;
  }
  function wireShare(root, p) {
    const sh = root.querySelector(".pf-sh"); if (!sh) return; const link = pLink(p);
    const cp = sh.querySelector(".pf-copy");
    if (cp) cp.onclick = async () => { let ok = false; try { await navigator.clipboard.writeText(link); ok = true; } catch (e) {
        try { const ta = document.createElement("textarea"); ta.value = link; document.body.appendChild(ta); ta.select(); ok = document.execCommand("copy"); ta.remove(); } catch (x) {} }
      cp.innerHTML = ok ? "✅ " + bi("تم نسخ الرابط", "Link copied") : "🔗 " + esc(link); setTimeout(() => { cp.innerHTML = "🔗 " + bi("نسخ الرابط", "Copy link"); }, 2500); };
    const uid = p.uid || (ME && ME.uid), q = sh.querySelector(".pf-qr .q"), S = window.MHKScan; if (!uid || !S) { sh.querySelector(".pf-qr").hidden = true; return; }
    const code = S.svg(S.personLink(uid)); code.then(h => { q.innerHTML = h; }).catch(() => { sh.querySelector(".pf-qr").hidden = true; });
    q.onclick = sh.querySelector(".pf-qrbig").onclick = async () => { const d = document.createElement("dialog"); d.className = "pf-big";
      d.innerHTML = `<div class="q">${await code}</div><b>${esc(p.name || "")}</b><div class="pf-h">${p.handle ? "@" + esc(p.handle) : ""}</div><button type="button">${bi("إغلاق", "Close")}</button>`;
      document.body.appendChild(d); d.showModal(); d.onclick = () => d.close(); d.onclose = () => d.remove(); };
    sh.querySelector(".pf-qrdl").onclick = async () => { const svg = q.querySelector("svg"); if (!svg) return; const img = new Image();
      img.onload = () => { const c = document.createElement("canvas"); c.width = 600; c.height = 720; const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, 600, 720); g.imageSmoothingEnabled = false; g.drawImage(img, 0, 0, 600, 600);
        g.fillStyle = "#14202b"; g.textAlign = "center"; g.font = "700 34px 'IBM Plex Sans Arabic',sans-serif"; g.fillText(p.name || "", 300, 640, 560); g.font = "26px 'IBM Plex Sans',sans-serif"; g.direction = "ltr"; if (p.handle) g.fillText("@" + p.handle, 300, 685, 560);
        const a = document.createElement("a"); a.href = c.toDataURL("image/png"); a.download = "qr-" + (p.handle || "profile") + ".png"; a.click(); };
      img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(new XMLSerializer().serializeToString(svg)); };
    const sc = sh.querySelector(".pf-scan"); if (sc) sc.onclick = scanAny;
  }
  // ---------- scanning someone's QR ----------
  const mayChat = async uid => canStart() || await db.collection("chats").doc(chatId(ME.uid, uid)).get().then(d => d.exists).catch(() => false);
  const toChat = p => showChat(p.uid, p);
  const gone = ui => ui.say(bi("لا يوجد حساب بهذا الباركود.", "No account for this QR."));
  // any code of the hub: a person → message, add to a group or open the page; a group → join; a sign-up code → sign up
  function scanAny() {
    const S = window.MHKScan;
    S.open({title: `📷 ${bi("مسح باركود", "Scan a QR")}`, hint: bi("وجّه الكاميرا إلى باركود شخص أو مجموعة.", "Point the camera at a person's or a group's QR."), onHit: async (hit, ui) => {
      if (hit.k === "group") { location.href = `/team/?g=${encodeURIComponent(hit.g)}&c=${encodeURIComponent(hit.c)}`; return; }
      if (hit.k === "class") { location.href = "/account.html?class=" + encodeURIComponent(hit.code); return; }
      if (hit.k === "join") { location.href = "/account.html?join=" + encodeURIComponent(hit.code); return; }
      const p = await S.person(db, hit); if (!p) return gone(ui);
      if (p.uid === ME.uid) return ui.say(bi("هذا باركودك أنت 🙂", "This is your own QR 🙂"));
      const can = await mayChat(p.uid);
      const el = ui.show(S.row(p) + `<div class="sc-a">${can ? `<button type="button" class="go" data-a="chat">💬 ${bi("مراسلة", "Message")}</button>` : ""}<button type="button" class="${can ? "" : "go"}" data-a="grp">➕ ${bi("إضافة إلى مجموعة", "Add to a group")}</button><a href="/account.html?id=${encodeURIComponent(p.uid)}">👤 ${bi("فتح صفحته", "Open page")}</a><button type="button" data-a="again">📷 ${bi("مسح آخر", "Scan another")}</button></div>${can ? "" : `<p style="margin-top:10px;opacity:.8">${bi("تستطيع بدء المراسلة بعد توثيق حسابك.", "You can start chats once your account is approved.")}</p>`}<div class="sc-m"></div>`);
      el.querySelectorAll("[data-a]").forEach(b => b.onclick = () => { const a = b.dataset.a; if (a === "again") return ui.again(); if (a === "grp") return S.pickGroup(el.querySelector(".sc-m"), p, MYP.name); ui.close(); toChat(p); }); }});
  }
  // from the messages box: straight to the conversation
  function scanChat() {
    const S = window.MHKScan;
    S.open({title: `📷 ${bi("محادثة بالباركود", "Chat by QR")}`, hint: bi("امسح باركود الشخص فتُفتح المحادثة معه.", "Scan the person's QR to open a chat with them."), onHit: async (hit, ui) => {
      if (hit.k !== "person") return ui.say(bi("هذا ليس باركود شخص.", "This is not a person's QR."));
      const p = await S.person(db, hit); if (!p) return gone(ui);
      if (p.uid === ME.uid) return ui.say(bi("هذا باركودك أنت 🙂", "This is your own QR 🙂"));
      ui.close(); toChat(p); }});
  }

  // a list to pick from, with «غير ذلك» to type a value that is not on it
  const OTHER = "__other";
  const inList = (k, v) => ((window.PROFILE_LISTS || {})[k] || []).some(g => g[1].includes(v));
  function pickField(k, a, e, v) {
    const L = (window.PROFILE_LISTS || {})[k]; if (!L) return `<label>${bi(a, e)}<input type="text" data-ac="${k}" maxlength="100" value="${esc(v)}"></label>`;
    const other = v && !inList(k, v);
    return `<label>${bi(a, e)}<select data-pick="${k}"><option value="">${document.documentElement.dataset.lang === "en" ? "— choose —" : "— اختر —"}</option>
      ${L.map(([g, items]) => `<optgroup label="${esc(g)}">${items.map(x => `<option${x === v ? " selected" : ""}>${esc(x)}</option>`).join("")}</optgroup>`).join("")}
      <option value="${OTHER}"${other ? " selected" : ""}>✏️ ${document.documentElement.dataset.lang === "en" ? "Other (type it)" : "غير ذلك (اكتبه)"}</option></select>
      <input type="text" data-ac="${k}" maxlength="100" value="${esc(v)}" placeholder="${document.documentElement.dataset.lang === "en" ? "Type it" : "اكتبه هنا"}" style="margin-top:4px${other ? "" : ";display:none"}"></label>`;
  }
  function wirePicks(root) {
    root.querySelectorAll("select[data-pick]").forEach(sel => { const inp = root.querySelector(`input[data-ac="${sel.dataset.pick}"]`);
      sel.onchange = () => { if (sel.value === OTHER) { inp.style.display = ""; inp.value = ""; inp.focus(); } else { inp.style.display = "none"; inp.value = sel.value; } }; });
  }
  // after the ID photo fills a field: choose it on the list, or show it under «غير ذلك»
  function syncPick(k, v) {
    const sel = document.querySelector(`#pf-dlg select[data-pick="${k}"]`), inp = document.querySelector(`#pf-dlg input[data-ac="${k}"]`); if (!inp) return; inp.value = v;
    if (!sel) return; if (inList(k, v)) { sel.value = v; inp.style.display = "none"; } else { sel.value = OTHER; inp.style.display = ""; }
  }

  // ---------- the profile card ----------
  // the head of the department, or the coordinator's deputy (kept by assets/bell.js)
  const deptPost = p => { try { return JSON.parse(localStorage.getItem("mhk-post:" + low(p.email)) || "{}").k || ""; } catch (e) { return ""; } };
  function drawCard(el, p, mine) {
    // my own card carries my name and photo: the account card above keeps only email, badges and sign-out
    if (mine) { const h = document.querySelector(".ahead"); if (h) h.classList.add("ahead-slim"); if ($("a-edit")) $("a-edit").hidden = true; document.body.classList.toggle("pf-tch", p.role === "tch"); }
    el.innerHTML = `<div class="card"><div class="pf-head">${avatar(p, 92)}<div style="flex:1;min-width:200px">
      <h2 style="margin:0">${lvName(p)} ${badge(p.crd ? "crd" : p.role, p.email)}${p.crd ? ` <small>${bi("المستوى", "Level")} ${+p.crd}</small>` : ""}</h2>
      <div class="pf-h">@${esc(p.handle || "—")}</div>
      <div class="pf-meta"><span>🗓️ ${bi("سجّل في التطبيق:", "Joined:")} <b>${fmtDay(p.joined)}</b></span><span>🟢 ${bi("آخر ظهور:", "Last seen:")} <b>${ago(p.lastSeen)}</b></span><span id="pf-visits"></span></div>
      ${acad(p) ? `<div class="pf-meta" style="margin-top:4px">🎓 ${esc(acad(p))}</div>` : ""}${mine && p.role === "tch" ? `<div class="pf-meta" style="margin-top:4px" id="pf-subj">${window.MHKSubj ? `${bi("المادة:", "Subject:")} <b>${esc(window.MHKSubj)}</b>` : ""}</div>` : ""}</div>
      <div class="row" style="gap:8px">${mine ? `${p.role === "tch" ? `<a class="btn" href="/exam/teacher.html">👨‍🏫 ${bi("لوحة الأستاذ", "Teacher dashboard")}</a><a class="btn ghost" href="/exam/teacher.html#requests">📥 ${bi("طلبات الطلاب", "Student requests")}</a>` : ""}${p.crd || window.MHKV === "crd" || window.MHKV === "head" || deptPost(p) ? `<a class="btn" href="/exam/coordinator.html">🗂️ ${deptPost(p) === "head" || window.MHKV === "head" ? bi("لوحة رئيس القسم", "Head of department's dashboard") : bi("لوحة المقرر", "Coordinator dashboard")}</a>` : ""}${p.role === "tch" || p.role === "stu" ? `<a class="btn ghost" href="/exam/dept.html">🏛️ ${bi("خدمات القسم: الجداول والامتحانات والطلبات", "Department services")}</a>` : ""}<button class="btn ghost" type="button" id="pf-edit">✏️ ${bi("تعديل الملف", "Edit profile")}</button>`
        : `<button class="btn" type="button" id="pf-msg">💬 ${bi("مراسلة", "Message")}</button><button class="btn ghost" type="button" id="pf-grp">➕ ${bi("إضافة إلى مجموعة", "Add to a group")}</button>`}</div></div>
      ${p.bio ? `<p class="pf-bio">${esc(p.bio)}</p>` : mine ? `<p class="pf-bio" style="opacity:.6">${bi("أضف نبذة عنك من «تعديل الملف».", "Add a short bio from “Edit profile”.")}</p>` : ""}
      ${strength(p, mine)}${shareBox(p, mine)}
      <div id="pf-dlg"></div></div>${p.role === "tch" ? `<div id="pf-sch"></div>` : ""}`;
    showVisits(p, mine); wireShare(el, p);
    if (p.role === "tch" && window.MHKScholar && !p.offline) MHKScholar.show($("pf-sch"), Object.assign({}, p, {uid: p.uid || ME.uid}), mine).catch(e => console.warn("scholar", e));
    if (mine) { cacheMe(p);
      // shown from a kept copy: read the saved profile first, so an edit never starts from missing details
      const edit = async () => { if (!p.offline) return editDlg(p);
        const o = $("pf-dlg"), me = ME; o.innerHTML = `<p class="msg">⏳ ${bi("جارٍ فتح ملفك…", "Opening your profile…")}</p>`;
        const q = await inTime(ensureMine(me)).catch(() => null); if (ME !== me) return;
        if (q && !q.offline) { MYP = q; drawCard(prof, MYP, true); return editDlg(MYP); }
        o.innerHTML = `<p class="msg err">${why({code: "slow"})}</p>`; };
      const fx = $("pf-fix"); if (fx) fx.onclick = edit;
      $("pf-edit").onclick = edit;
      privacyPanel(p);
    } else { $("pf-msg").onclick = () => toChat(p); $("pf-grp").onclick = () => window.MHKScan.groupDialog(p, MYP && MYP.name); }
  }
  // photo: cut to a square, shrink to 256 px JPEG, keep it under 80 KB in the profile document
  const shrink = f => new Promise((res, rej) => { const r = new FileReader(); r.onerror = rej; r.onload = () => { const im = new Image(); im.onerror = rej; im.onload = () => {
    const s = Math.min(im.width, im.height), c = document.createElement("canvas"); c.width = c.height = 256;
    c.getContext("2d").drawImage(im, (im.width - s) / 2, (im.height - s) / 2, s, s, 0, 0, 256, 256);
    let q = .85, out = c.toDataURL("image/jpeg", q); while (out.length > 80000 && q > .3) { q -= .1; out = c.toDataURL("image/jpeg", q); } res(out); }; im.src = r.result; }; r.readAsDataURL(f); });
  function editDlg(p) {
    let photo = p.photo || "";
    $("pf-dlg").innerHTML = `<div class="pf-dlg" style="margin-top:14px;border-top:1px solid rgba(127,127,127,.25);padding-top:14px">
      <div class="row" style="align-items:center"><span id="pf-av">${avatar({photo, name: p.name}, 72)}</span>
        <label class="btn ghost" style="flex:none;flex-direction:row;cursor:pointer">📷 ${bi("اختيار صورة", "Choose photo")}<input type="file" accept="image/*" id="pf-file" hidden></label>
        <button class="btn ghost" type="button" id="pf-nophoto">${bi("إزالة الصورة", "Remove photo")}</button></div>
      <div id="pf-from" class="row" style="margin-top:8px;flex-wrap:wrap;gap:6px;align-items:center"></div>
      <label style="margin-top:12px">${bi("الاسم الثلاثي (يظهر في الملف والتقارير)", "Full name, three parts (shown on your profile and reports)")}<input type="text" id="pf-name" maxlength="80" value="${esc(p.name || "")}"></label>
      <label style="margin-top:10px">${bi("اسم المستخدم (يوزر): أحرف إنجليزية صغيرة وأرقام و _ و .", "Username: a–z, 0–9, _ and .")}<input type="text" id="pf-handle" dir="ltr" maxlength="20" value="${esc(p.handle || "")}"></label>
      <div class="row" style="margin-top:14px;align-items:center;flex-wrap:wrap;gap:8px"><b style="flex:1">🎓 ${bi("معلوماتك الدراسية", "Your academic details")}</b>
        <label class="btn" style="flex:none;flex-direction:row;cursor:pointer">🪪 ${bi("املأ من صورة الهوية", "Fill from an ID photo")}<input type="file" accept="image/*" capture="environment" id="pf-id" hidden></label></div>
      <p class="note" style="margin:4px 0 0">${bi("صوّر هويتك الجامعية أو الوطنية فتُقرأ على جهازك وتُملأ الحقول تلقائياً، ثم راجعها. الصورة لا تُرفع ولا تُحفظ.", "Photograph your university or national ID: it is read on this device and fills the fields; check them. The photo is not uploaded or kept.")}</p>
      <p class="msg" id="pf-idm" hidden></p>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:8px;margin-top:6px">
        ${[["univ", p.role === "tch" ? "الجامعة أو المؤسسة" : "الجامعة", "University"], ["college", "الكلية", "College"], ["dept", "القسم", "Department"], ["spec", "التخصص", "Specialisation"]]
          .concat(p.role === "tch" ? [["title", "اللقب العلمي", "Academic title"]] : [["stage", "المرحلة", "Year"], ["section", "الشعبة", "Group"], ["shift", "الدراسة (صباحي / مسائي)", "Study (morning / evening)"], ["sno", "الرقم الجامعي", "Student number"]])
          .map(([k, a, e]) => pickField(k, a, e, p[k] || "")).join("")}</div>
      <label style="margin-top:10px">${bi("النبذة (بايو)", "Bio")}<textarea id="pf-bio" rows="3" maxlength="300">${esc(p.bio || "")}</textarea></label>
      <div id="pf-phone"></div>
      <div class="row" style="margin-top:10px"><button class="btn" type="button" id="pf-save">${bi("حفظ", "Save")}</button><button class="btn ghost" type="button" id="pf-cancel">${bi("إلغاء", "Cancel")}</button></div>
      <p class="msg" id="pf-m" hidden></p></div>`;
    wirePicks($("pf-dlg"));
    if (window.MHKPhone) window.MHKPhone.row($("pf-phone"));
    const say = (h, ok) => { const m = $("pf-m"); m.hidden = false; m.className = ok ? "msg ok" : "msg err"; m.innerHTML = h; };
    $("pf-file").onchange = async e => { const f = e.target.files[0]; if (!f) return; try { photo = await shrink(f); $("pf-av").innerHTML = avatar({photo, name: p.name}, 72); } catch (x) { say(bi("تعذّرت قراءة الصورة.", "Could not read the image.")); } };
    $("pf-nophoto").onclick = () => { photo = ""; $("pf-av").innerHTML = avatar({name: p.name}, 72); };
    // name and photo from the accounts linked on "My page" (Google, Facebook, Microsoft…)
    X.siteUser.then(su => { const PN = {"google.com": "Google", "facebook.com": "Facebook", "microsoft.com": "Microsoft", "github.com": "GitHub", "apple.com": "Apple", "twitter.com": "X"};
      const ds = (su && su.providerData || []).filter(d => PN[d.providerId] && (d.photoURL || d.displayName)), el = $("pf-from"); if (!el || !ds.length) return;
      el.innerHTML = `<small style="opacity:.75">📥 ${bi("من حساباتك المرتبطة:", "From your linked accounts:")}</small>` + ds.map((d, i) =>
        (d.photoURL ? `<button class="btn ghost" type="button" data-fp="${i}" style="flex:none;padding:4px 10px">${bi("صورة", "Photo")} ${PN[d.providerId]}</button>` : "") +
        (d.displayName ? `<button class="btn ghost" type="button" data-fn="${i}" style="flex:none;padding:4px 10px">${bi("اسم", "Name")} ${PN[d.providerId]}</button>` : "")).join("");
      el.querySelectorAll("[data-fp]").forEach(b => b.onclick = async () => { const d = ds[+b.dataset.fp]; let url = d.photoURL;
        if (d.providerId === "google.com") url = url.replace(/=s\d+-c$/, "=s256-c"); if (d.providerId === "facebook.com" && !/[?&]type=/.test(url)) url += (url.includes("?") ? "&" : "?") + "type=large";
        try { photo = await fromUrl(url); $("pf-av").innerHTML = avatar({photo, name: p.name}, 72); }
        catch (x) { say(bi("تعذّر جلب الصورة من " + PN[d.providerId] + ". نزّلها واخترها من «اختيار صورة».", "Could not fetch the photo from " + PN[d.providerId] + ". Save it and use “Choose photo”.")); } });
      el.querySelectorAll("[data-fn]").forEach(b => b.onclick = () => { $("pf-name").value = ds[+b.dataset.fn].displayName.slice(0, 80); });
    }).catch(() => {});
    $("pf-id").onchange = async e => { const f = e.target.files[0]; if (!f) return; const m = $("pf-idm"); m.hidden = false; m.className = "msg"; m.innerHTML = "⏳ " + bi("جارٍ قراءة الهوية… (أول مرة قد تأخذ دقيقة)", "Reading the ID… (the first time may take a minute)");
      try { await loadOCR(); const r = await Tesseract.recognize(f, "ara+eng"); const {found, lines} = parseID(r.data.text || ""); const ks = Object.keys(found);
        ks.forEach(k => { if (k === "name") $("pf-name").value = found.name; else syncPick(k, found[k]); });
        m.className = ks.length ? "msg ok" : "msg err";
        m.innerHTML = (ks.length ? "✅ " + bi(`مُلئ ${ks.length} حقل. راجعها قبل الحفظ.`, `${ks.length} fields filled. Check them before saving.`) : bi("لم أتعرّف على الحقول. هذا ما قرأته، انسخ منه:", "Could not find the fields. This is what was read; copy from it:"))
          + `<details style="margin-top:6px"${ks.length ? "" : " open"}><summary>${bi("النص المقروء", "Text read")}</summary><div style="white-space:pre-wrap;font-size:.9em;max-height:180px;overflow:auto">${esc(lines.join("\n"))}</div></details>`;
      } catch (x) { m.className = "msg err"; m.innerHTML = bi("تعذّرت قراءة الصورة. جرّب صورة أوضح بإضاءة جيدة، أو اكتب الحقول بيدك.", "Could not read the photo. Try a clearer, well-lit photo, or type the fields."); }
      e.target.value = ""; };
    $("pf-cancel").onclick = () => { $("pf-dlg").innerHTML = ""; };
    $("pf-save").onclick = async () => {
      const name = $("pf-name").value.trim().slice(0, 80), h = low($("pf-handle").value), bio = $("pf-bio").value.trim().slice(0, 300);
      if (!name) return say(bi("اكتب اسمك.", "Type your name."));
      if (h !== low(p.handle) && !HANDLE.test(h)) return say(bi("اسم المستخدم من 3 إلى 20: أحرف إنجليزية صغيرة وأرقام و _ و . فقط.", "Username: 3–20 of a–z, 0–9, _ and ."));
      const sb = $("pf-save"), sl = sb.innerHTML; sb.disabled = true; sb.innerHTML = `⏳ ${bi("جارٍ الحفظ…", "Saving…")}`;
      try {
        if (h !== low(p.handle)) {
          const nref = db.collection("handles").doc(h);
          await inTime(db.runTransaction(async tx => { const d = await tx.get(nref); if (d.exists) { if (d.data().uid !== ME.uid) throw new Error("taken"); return; } tx.set(nref, {uid: ME.uid}); }));
          if (p.handle) db.collection("handles").doc(p.handle).delete().catch(() => {});
        }
        const upd = {name, handle: h, bio, lastSeen: FV.serverTimestamp()}, ac = {};
        document.querySelectorAll("#pf-dlg [data-ac]").forEach(i => { const v = i.value.trim().slice(0, 100); ac[i.dataset.ac] = v; upd[i.dataset.ac] = v || FV.delete(); });
        upd.photo = photo ? photo : FV.delete();
        const ref = db.collection("profiles").doc(ME.uid); let numNote = "";
        // The student number lives in a private record. It is saved on its own: a problem with it never stops the other details.
        if (Object.prototype.hasOwnProperty.call(ac, "sno")) { delete upd.sno;
          if (ac.sno !== String(p.sno || "")) try {
            await inTime(db.runTransaction(async tx => { const d = await tx.get(ref), o = d.exists ? d.data() : {};
              if (typeof o.sno === "string") { tx.set(privateRef(ME.uid), {sno: o.sno, at: FV.serverTimestamp()}); tx.update(ref, {sno: FV.delete()}); } }));
            await inTime(privateRef(ME.uid).set({sno: ac.sno, at: FV.serverTimestamp()}));
          } catch (x) { console.warn("number", x.code || x); ac.sno = p.sno || ""; numNote = " " + bi("لكن تعذّر حفظ الرقم الجامعي، أعد كتابته لاحقاً.", "The student number could not be saved; enter it again later."); } }
        await inTime(ref.update(upd)).catch(async x => { if (!/permission-denied|not-found/.test(x.code || "")) throw x;
          // an old record with a leftover field or an outdated role is refused as a whole: put those right and save once more
          const OK = ["email", "name", "handle", "bio", "photo", "role", "joined", "lastSeen", "univ", "college", "dept", "spec", "stage", "section", "shift", "sno", "title", "lv", "hrs", "crd"];
          const d = await inTime(ref.get({source: "server"})), o = d.exists ? d.data() : {}, fix = {email: low(ME.email), role: await myRole(ME) || o.role || p.role};
          Object.keys(o).forEach(k => { if (!OK.includes(k)) fix[k] = FV.delete(); });
          if ("lv" in o && !(Number.isInteger(o.lv) && o.lv >= 0 && o.lv <= 5)) fix.lv = FV.delete();
          if ("hrs" in o && !Number.isInteger(o.hrs)) fix.hrs = FV.delete();
          ["univ", "college", "dept", "spec", "stage", "section", "shift", "title"].forEach(k => { if (k in o && !(k in upd) && (typeof o[k] !== "string" || o[k].length > 100)) fix[k] = FV.delete(); });
          await inTime(ref.set({...upd, ...fix, ...(d.exists ? {} : {joined: new Date()})}, {merge: true})); });
        syncName(ME, name);
        Object.assign(MYP, {name, handle: h, bio, photo}, ac); Object.keys(ac).forEach(k => { if (!ac[k]) delete MYP[k]; });
        if (!photo) delete MYP.photo;
        try { localStorage.removeItem("mhk-cfc:" + ME.uid); } catch (e) {}   // the bell compares new sections with these details
        keepProf(ME.uid, MYP); drawCard(prof, MYP, true);
        const o = $("pf-dlg"); if (o) o.innerHTML = `<p class="msg ${numNote ? "err" : "ok"}" id="pf-saved">✅ ${bi("حُفظت معلومات ملفك.", "Your profile was saved.")}${numNote}</p>`;
      } catch (e) { sb.disabled = false; sb.innerHTML = sl; say(e.message === "taken" ? bi("اسم المستخدم هذا مأخوذ. جرّب غيره.", "That username is taken.") : why(e)); }
    };
  }

  // ---------- private messages ----------
  const canStart = () => MYP && (MYP.role !== "sub" || !!MYP.unk);
  const PCACHE = {};
  const profOf = async uid => PCACHE[uid] || (PCACHE[uid] = db.collection("profiles").doc(uid).get().then(d => d.exists ? Object.assign({uid}, d.data()) : {uid, name: "?"}).catch(() => ({uid, name: "?"})));
  function drawChatShell() {
    chat.innerHTML = `<div class="card"><h2 style="margin-top:0">💬 ${bi("الرسائل الخاصة", "Private messages")} <span id="ch-tot"></span></h2>
      ${canStart() ? `<div class="row" style="margin-bottom:10px"><label style="flex:1 1 240px">${bi("مراسلة شخص باسم المستخدم (@يوزر)", "Message someone by username (@handle)")}<input type="text" id="ch-to" dir="ltr" placeholder="@username" maxlength="21"></label>
        <button class="btn" type="button" id="ch-go">${bi("فتح المحادثة", "Open chat")}</button><button class="btn ghost" type="button" id="ch-scan">📷 ${bi("مسح باركود", "Scan QR")}</button></div><p class="msg err" id="ch-err" hidden></p>`
      : `<p class="msg" style="margin-top:0">${bi("تستطيع بدء المراسلة بعد توثيق حسابك طالباً أو أستاذاً. يمكنك الآن الرد على من يراسلك.", "You can start chats once your account is approved as a student or teacher. You can already answer anyone who writes to you.")}</p>`}
      <div class="ch-wrap"><div class="ch-list" id="ch-list"><p style="padding:10px;opacity:.7;margin:0">${bi("لا توجد محادثات بعد.", "No chats yet.")}</p></div>
      <div class="ch-pane" id="ch-pane"><div style="margin:auto;opacity:.6;padding:20px;text-align:center">${bi("اختر محادثة أو ابدأ واحدة.", "Pick a chat or start one.")}</div></div></div></div>`;
    if (canStart()) { const go = async () => { const e = $("ch-err"); e.hidden = true;
        const h = low($("ch-to").value).replace(/^@/, "");
        if (!HANDLE.test(h)) { e.hidden = false; e.innerHTML = bi("اكتب اسم مستخدم صحيحاً.", "Type a valid username."); return; }
        const d = await db.collection("handles").doc(h).get().catch(() => null);
        if (!d || !d.exists) { e.hidden = false; e.innerHTML = bi("لا يوجد مستخدم بهذا الاسم.", "No user with that username."); return; }
        if (d.data().uid === ME.uid) { e.hidden = false; e.innerHTML = bi("هذا أنت 🙂", "That is you 🙂"); return; }
        $("ch-to").value = ""; openChatWith(d.data().uid); };
      $("ch-go").onclick = go; $("ch-scan").onclick = scanChat; $("ch-to").onkeydown = e => { if (e.key === "Enter") go(); }; }
  }
  function listenChats() {
    if (unsubChats) unsubChats();
    unsubChats = db.collection("chats").where("members", "array-contains", ME.uid).onSnapshot(async q => {
      const docs = q.docs.map(d => Object.assign({id: d.id}, d.data())).sort((a, b) => (toD(b.at) || 0) - (toD(a.at) || 0));
      let tot = 0; CHATS = docs;
      const IGN = ignGet();
      const items = await Promise.all(docs.map(async c => { const other = c.members.find(x => x !== ME.uid), p = await profOf(other), n = (c.unread && c.unread[ME.uid]) || 0; tot += n;
        const wait = !n && c.by && c.by !== ME.uid && c.last && !(IGN[c.id] >= (toD(c.at) || 0));
        return `<div class="ch-it${c.id === openId ? " on" : ""}" data-u="${esc(other)}">${avatar(p, 40)}<div class="t"><div><b>${lvName(p)}</b></div>
          <div style="opacity:.7;font-size:.88em">${c.by === ME.uid ? bi("أنت: ", "You: ") : ""}${esc((c.last || "").slice(0, 60))}</div>${wait ? `<div style="color:#b45309;font-weight:700;font-size:.82em">⏳ ${bi("بانتظار ردك", "Awaiting your reply")}</div>` : ""}</div>${n ? `<span class="ch-n">${n}</span>` : ""}</div>`; }));
      const list = $("ch-list"); if (!list) return;
      if (items.length) list.innerHTML = items.join("");
      list.querySelectorAll(".ch-it").forEach(it => it.onclick = () => openChatWith(it.dataset.u));
      TOT = tot; logBtn(tot);
      $("ch-tot").innerHTML = tot ? `<span class="ch-n">${tot}</span>` : "";
      try { document.title = (tot ? `(${tot}) ` : "") + document.title.replace(/^\(\d+\) /, ""); } catch (e) {}
    }, e => console.warn("chats", e.code || e));
  }
  // ---------- unanswered messages and suggested replies ----------
  let CHIPS = null;
  const ignGet = () => { try { return JSON.parse(localStorage.getItem("mhk-ign:" + ME.uid) || "{}"); } catch (e) { return {}; } };
  const ignSet = (cid, at) => { const g = ignGet(); g[cid] = at || Date.now(); try { localStorage.setItem("mhk-ign:" + ME.uid, JSON.stringify(g)); } catch (e) {} };
  // replies that fit the last message: a profile reminder, a question, or anything else
  function suggest(t) {
    t = String(t || "");
    if (/ملفك الشخصي|نواقص|نقص|إكمال|الاسم الثلاثي/.test(t)) return ["سأكمل جميع المتطلبات قريباً، شكراً لكم.", "أكملت ملفي الآن، يُرجى المراجعة.", "أحتاج مساعدة في إكمال ملفي الشخصي."];
    if (/امتحان|درجة|درجات/.test(t)) return ["شكراً، اطّلعت على التفاصيل.", "لدي استفسار عن الامتحان.", "سأكون حاضراً في الموعد."];
    if (/[؟?]\s*$/.test(t)) return ["نعم.", "لا.", "سأتحقق وأعود إليك."];
    return ["شكراً، وصلت الرسالة.", "تم، سأقوم بذلك.", "لدي سؤال بخصوص ذلك."];
  }
  // a name in the colour and sign of its owner's level (levels 2 to 5)
  function lvName(p) { const SN = window.SiteNav, e = esc(p.name || ""); return SN && SN.nameHTML && (p.role === "stu" || p.role === "tch") && p.lv >= 2 ? SN.nameHTML(p.name || "", p.role, Math.min(+p.lv, 5), e) : e; }
  async function openChatWith(other, known) {
    const id = chatId(ME.uid, other), ref = db.collection("chats").doc(id), p = known || await profOf(other);
    openId = id; PEER = p; if (window.MHKMedia && MHKMedia.dropReply) MHKMedia.dropReply(); document.querySelectorAll(".ch-it").forEach(x => x.classList.toggle("on", x.dataset.u === other));
    let exists = false; try { exists = (await ref.get()).exists; } catch (e) {}
    const pane = $("ch-pane"); if (!pane) return;
    pane.innerHTML = `<div class="ch-top">${avatar(p, 40)}<div style="flex:1;min-width:0"><b>${lvName(p)}</b> ${badge(p.crd ? "crd" : p.role)}
        <div style="font-size:.85em;opacity:.75"><a href="?u=${encodeURIComponent(p.handle || "")}" class="pf-h">@${esc(p.handle || "")}</a> · ${ago(p.lastSeen)}</div></div></div>
      <div class="ch-msgs" id="ch-msgs">${exists ? "" : `<p style="opacity:.6;text-align:center;margin:auto">${canStart() ? bi("اكتب أول رسالة.", "Write the first message.") : bi("تبدأ المحادثات بعد توثيق حسابك: انضم إلى شعبتك برمز أستاذك من «صفحتي» وانتظر موافقته. وتستطيع الآن الرد على من يراسلك.", "You can start chats once your account is verified: join your section with your teacher's code on “My page”. You can already answer anyone who writes to you.")}</p>`}</div>
      <div class="ch-send"><textarea id="ch-txt" rows="2" maxlength="2000" placeholder="${document.documentElement.dataset.lang === "en" ? "Message…" : "اكتب رسالتك…"}"${!exists && !canStart() ? " disabled" : ""}></textarea>
        <button class="btn" type="button" id="ch-snd"${!exists && !canStart() ? " disabled" : ""}>${bi("إرسال", "Send")}</button></div>`;
    const wrap = pane.closest(".ch-wrap"); if (wrap) wrap.classList.add("conv");
    const top = pane.querySelector(".ch-top"); if (top) { top.insertAdjacentHTML("afterbegin", `<button type="button" class="ch-back" aria-label="back">→</button>`); top.querySelector(".ch-back").onclick = () => wrap && wrap.classList.remove("conv"); }
    if (unsubMsgs) unsubMsgs(); if (unsubChat) { unsubChat(); unsubChat = null; }
    if (exists) { listenMsgs(ref); ref.update({["unread." + ME.uid]: 0}).catch(() => {}); }
    const send = async () => {
      const t = $("ch-txt").value.trim().slice(0, 2000); if (!t) return;
      $("ch-snd").disabled = true; const old = $("ch-why"); if (old) old.remove();
      const tell = h => { const o = document.createElement("p"); o.id = "ch-why"; o.className = "msg err"; o.style.margin = "6px 10px"; o.innerHTML = h; const b = $("ch-snd"); if (b) b.parentElement.before(o); }; let kept = false;
      try {
        if (!exists) { const m = [ME.uid, other].sort(); await inTime(ref.set({members: m, last: "", at: FV.serverTimestamp(), by: ME.uid, unread: {[m[0]]: 0, [m[1]]: 0}})); exists = true; listenMsgs(ref); }
        const rp = window.MHKMedia && MHKMedia.takeReply ? MHKMedia.takeReply() : null;
        const w = ref.collection("m").add(Object.assign({from: ME.uid, text: t, at: FV.serverTimestamp()}, rp ? {rp} : {}));
        const w2 = w.then(() => ref.update({last: t.slice(0, 120), at: FV.serverTimestamp(), by: ME.uid, ["unread." + other]: FV.increment(1)})); w2.catch(() => {});
        kept = true; await inTime(w); $("ch-txt").value = ""; kept = false; await inTime(w2).catch(() => {});
      } catch (e) {
        // the message waits in this page and goes by itself: the box is emptied so it is not sent twice
        if (kept && e.code === "slow") { if ($("ch-txt")) $("ch-txt").value = ""; tell(bi("الخادم لا يستجيب الآن. رسالتك محفوظة في هذه الصفحة وتُرسل وحدها حين يستجيب، فأبقِ الصفحة مفتوحة ولا تعد إرسالها.", "The server is not answering. Your message is kept in this page and will go by itself: leave the page open and don't send it again.")); }
        else tell(why(e)); }
      if ($("ch-snd")) { $("ch-snd").disabled = false; $("ch-txt").focus(); }
    };
    $("ch-snd").onclick = send;
    // suggested replies when the other person wrote last and nothing was answered yet (tap to send; «تجاهل» sets it aside)
    const chips = async () => { const old = $("ch-sug"); if (old) old.remove(); if (!exists) return;
      let c = null; try { c = (await ref.get()).data(); } catch (e) {}
      if (!c || !c.by || c.by === ME.uid || !c.last || (ignGet()[id] >= (toD(c.at) || 0))) return;
      const box = document.createElement("div"); box.id = "ch-sug";
      box.style.cssText = "display:flex;gap:6px;flex-wrap:wrap;padding:8px 10px;border-top:1px solid rgba(127,127,127,.25);align-items:center";
      box.innerHTML = `<small style="width:100%;opacity:.75">⏳ ${bi("رسالة بانتظار ردك. اختر رداً جاهزاً أو اكتب ردك:", "Awaiting your reply. Pick a ready reply or write your own:")}</small>`
        + suggest(c.last).map(s => `<button type="button" class="btn ghost" data-s="${esc(s)}" style="min-height:32px;padding:0 12px;font-size:.9em">${esc(s)}</button>`).join("")
        + `<button type="button" class="btn ghost" data-ign style="min-height:32px;padding:0 12px;font-size:.9em;opacity:.8">🙈 ${bi("تجاهل الرسالة", "Dismiss")}</button>`;
      $("ch-snd").parentElement.before(box);
      box.querySelectorAll("[data-s]").forEach(b => b.onclick = () => { const s = b.dataset.s;
        if (/سؤال|استفسار|مساعدة/.test(s)) { $("ch-txt").value = s + " "; $("ch-txt").focus(); box.remove(); return; }
        $("ch-txt").value = s; send().then(() => box.remove()); });
      box.querySelector("[data-ign]").onclick = () => { ignSet(id, toD(c.at) || Date.now()); box.remove(); };
    };
    chips(); CHIPS = chips;
    // 📎 picture or file, 🎤 voice note (the chat is made first if it is new)
    if (window.MHKMedia && window.MHKMedia.emoji && (exists || canStart())) $("ch-txt").before(MHKMedia.emoji($("ch-txt")));
    if (window.MHKMedia && (exists || canStart())) $("ch-snd").before(MHKMedia.tools({files: ref.collection("f"), uid: ME.uid, send: async att => {
      if (!exists) { const m = [ME.uid, other].sort(); await inTime(ref.set({members: m, last: "", at: FV.serverTimestamp(), by: ME.uid, unread: {[m[0]]: 0, [m[1]]: 0}})); exists = true; listenMsgs(ref); }
      await ref.collection("m").add({from: ME.uid, text: "", att, at: FV.serverTimestamp()});
      await ref.update({last: MHKMedia.label(att).slice(0, 120), at: FV.serverTimestamp(), by: ME.uid, ["unread." + other]: FV.increment(1)}); }}));
    $("ch-txt").onkeydown = e => { if (e.key === "Enter" && !e.shiftKey && matchMedia("(pointer:fine)").matches) { e.preventDefault(); send(); } };
  }
  // ---------- message status: sent ✓ · delivered ✓✓ · seen ✓✓ (blue), with the time of each, for both sides ----------
  // chats/{cid}.dlv.<uid> = when that member's app last received the chat; .seen.<uid> = when they last had it open on screen
  let CHAT = {}, MSGS = [], PEER = null;
  const tx = (a, e) => document.documentElement.dataset.lang === "en" ? e : a;
  const ms = t => { const d = toD(t); return d ? d.getTime() : 0; };
  function stampChat(ref) {
    const box = $("ch-msgs"); if (!box) return;
    const other = (CHAT.members || ref.id.split("_")).find(x => x !== ME.uid) || "";
    const dl = CHAT.dlv || {}, sn = CHAT.seen || {}, oldRead = CHAT.unread && CHAT.unread[other] === 0;
    box.querySelectorAll(".ch-b[data-i]").forEach(b => { const m = MSGS[+b.dataset.i]; if (!m) return; const at = ms(m.at), mine = m.from === ME.uid;
      const who = mine ? other : ME.uid, d = ms(dl[who]), s = ms(sn[who]);
      // the sender raises the other's unread count with every message and only the reader sets it back to 0,
      // so 0 means every message I sent was read (for older ones the time of reading was not recorded)
      const st = !at ? "wait" : s >= at || (mine && oldRead) ? "seen" : d >= at ? "dlv" : "sent";
      let e = b.querySelector(".mst"); if (!e) { e = document.createElement("span"); e.className = "mst"; b.querySelector("small").append(e); }
      e.className = "mst" + (st === "seen" ? " seen" : "");
      e.textContent = mine ? (st === "wait" ? "🕓" : st === "sent" ? "✓" : "✓✓") : "ⓘ";
      e.title = mine ? ({wait: tx("جارٍ الإرسال", "Sending"), sent: tx("أُرسلت", "Sent"), dlv: tx("استُلمت", "Delivered"), seen: tx("شوهدت", "Seen")})[st] : tx("حالة الرسالة", "Message status");
      const lines = [`📤 ${tx(mine ? "أُرسلت" : "أُرسلت إليك", mine ? "Sent" : "Sent to you")}: ${fmtTime(m.at) || "…"}`,
        `📥 ${tx(mine ? "استلمها" : "استلمتها", mine ? "Delivered" : "You received it")}: ${d >= at && at ? fmtTime(dl[who]) : st === "seen" ? tx("نعم", "yes") : tx("لم تُستلم بعد", "not yet")}`,
        `👁️ ${tx(mine ? "شاهدها" : "شاهدتها", mine ? "Seen" : "You saw it")}: ${s >= at && at ? fmtTime(sn[who]) : st === "seen" ? tx("نعم، دون تسجيل الوقت", "yes, time not recorded") : tx("لم تُشاهد بعد", "not yet")}`];
      const dt = b.querySelector(".mdt"); if (dt) dt.innerHTML = lines.map(esc).join("<br>");
      e.onclick = () => { let x = b.querySelector(".mdt"); if (x) { x.remove(); return; } x = document.createElement("span"); x.className = "mdt"; x.innerHTML = lines.map(esc).join("<br>"); b.append(x); }; });
  }
  // I have this chat on screen: record delivered and seen once for each new message from the other side
  let SEEN_AT = 0;
  function markSeen(ref) {
    if (document.hidden || openId !== ref.id) return;
    const last = MSGS.filter(m => m.from !== ME.uid).reduce((a, m) => Math.max(a, ms(m.at)), 0);
    if (!last || last <= SEEN_AT || ms((CHAT.seen || {})[ME.uid]) >= last) return;
    SEEN_AT = last; ref.update({["seen." + ME.uid]: FV.serverTimestamp(), ["dlv." + ME.uid]: FV.serverTimestamp()}).catch(() => { SEEN_AT = 0; });
  }
  let unsubChat = null;
  document.addEventListener("visibilitychange", () => { const r = openId && db.collection("chats").doc(openId); if (r && !document.hidden) markSeen(r); });
  function listenMsgs(ref) {
    if (unsubMsgs) unsubMsgs(); if (unsubChat) unsubChat(); CHAT = {}; MSGS = []; SEEN_AT = 0;
    unsubChat = ref.onSnapshot(s => { CHAT = s.data() || {}; stampChat(ref); markSeen(ref); }, () => {});
    unsubMsgs = ref.collection("m").orderBy("at", "asc").limitToLast(200).onSnapshot(q => {
      const box = $("ch-msgs"); if (!box) return;
      MSGS = q.docs.map(d => d.data({serverTimestamps: "none"})); const MH = window.MHKMedia;
      box.innerHTML = MSGS.map((m, i) => { const me = m.from === ME.uid, my = (m.r || {})[ME.uid] || "";
        return `<div class="ch-b ${me ? "me" : "them"}" data-i="${i}" data-mid="${esc(q.docs[i].id)}" data-myrx="${esc(my)}">${m.rp && MH && MH.quote ? MH.quote(m.rp) : ""}${m.att && MH ? MH.view(m.att) : ""}${esc(m.text || "")}<small>${fmtTime(m.at)}</small>${MH && MH.rxHTML ? MH.rxHTML(m.r, ME.uid) : ""}</div>`; }).join("");
      if (MH && MH.rxWire) MH.rxWire(box, mid => ref.collection("m").doc(mid), ME.uid, {
        msg: mid => { const i = q.docs.findIndex(d => d.id === mid), m = MSGS[i]; if (!m) return null;
          return {text: m.text || "", att: m.att && MH.label ? MH.label(m.att) : "", name: m.from === ME.uid ? (MYP && MYP.name) || bi("أنت", "You") : (PEER && PEER.name) || ""}; },
        reply: rp => { const s = $("ch-txt"); if (s && MH.replyTo) MH.replyTo(s.closest(".ch-send") || s, s, rp); }});
      stampChat(ref); markSeen(ref);
      if (window.MHKMedia) MHKMedia.hydrate(box, ref.collection("f"));
      box.scrollTop = box.scrollHeight;
      if (q.docChanges().some(c => c.type === "added" && c.doc.data().from !== ME.uid)) ref.update({["unread." + ME.uid]: 0}).catch(() => {});
      if (CHIPS && q.docChanges().some(c => c.type === "added")) setTimeout(() => CHIPS && CHIPS(), 600);
    }, e => console.warn("msgs", e.code || e));
  }

  // ---------- message log: the icon beside «البريد مؤكَّد / الهاتف موثَّق» lists every message, received and sent ----------
  const LOG_CHATS = 120, LOG_EACH = 5;   // newest chats, and the newest messages of each: every message read counts against the daily free quota
  function logBtn(n) {
    const v = $("a-ver"); if (!v) return;
    let b = $("lg-btn");
    if (!b) { b = document.createElement("button"); b.type = "button"; b.id = "lg-btn"; b.className = "chip lg-btn"; b.onclick = openLog; v.style.display = "inline"; v.after(" ", b); }
    b.innerHTML = `✉️ ${bi("الرسائل", "Messages")}${n ? ` <span class="ch-n">${n}</span>` : ""}`;
    const t = $("lg-tot"); if (t) t.innerHTML = n ? `<span class="ch-n">${n}</span>` : "";
  }
  // ---------- «الرسائل»: one window for conversations, the received / sent log and a new message ----------
  // The conversation box of the page (#me-chat) is kept hidden; its list and pane are moved into this window while it is open.
  async function findPeople(q) {
    q = String(q || "").trim(); const out = new Map(), add = (uid, p) => { if (uid && uid !== ME.uid && !out.has(uid)) out.set(uid, Object.assign({}, p, {uid})); };
    if (q.length < 2) return [];
    const lq = low(q).replace(/^@/, "");
    for (const c of CHATS) { const o = c.members.find(x => x !== ME.uid), p = PCACHE[o] && await PCACHE[o];   // people I already talk to come first
      if (p && (low(p.name).includes(lq) || low(p.handle).startsWith(lq) || low(p.email) === lq)) add(o, p); }
    try {
      if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(lq)) (await db.collection("profiles").where("email", "==", lq).limit(5).get()).forEach(x => add(x.id, x.data()));
      else {
        if (HANDLE.test(lq)) { const h = await db.collection("handles").doc(lq).get().catch(() => null); if (h && h.exists) add(h.data().uid, await profOf(h.data().uid)); }
        const n = q.replace(/^@/, "");
        (await db.collection("profiles").orderBy("name").startAt(n).endAt(n + "\uf8ff").limit(8).get()).forEach(x => add(x.id, x.data()));
      }
    } catch (e) {}
    return [...out.values()].slice(0, 10);
  }
  // everyone, for the developer and teachers (the rules let staff list profiles); others get the people they already talk to
  let ALLP = null;
  async function allPeople() {
    if (ALLP) return ALLP;
    if (MYP && (MYP.role === "own" || MYP.role === "tch")) {
      try { const q = await db.collection("profiles").limit(2000).get(), list = q.docs.filter(d => d.id !== ME.uid).map(d => Object.assign({}, d.data(), {uid: d.id}));
        // «online» comes from the site record (users/{uid}.lastSeen, kept fresh on every page), matched by email; the developer can read it
        try { const su = await firebase.firestore().collection("users").get(), seen = {};
          su.forEach(x => { const u = x.data(), e = low(u.email), t = toD(u.lastSeen); if (e && t && (!seen[e] || t > seen[e])) seen[e] = t; });
          list.forEach(p => { const t = seen[low(p.email)], o = toD(p.lastSeen); if (t && (!o || t > o)) p.lastSeen = t; }); } catch (e) {}
        return ALLP = {all: true, list}; } catch (e) {}
    }
    const list = await Promise.all(CHATS.map(c => c.members.find(x => x !== ME.uid)).map(async o => Object.assign({}, await profOf(o), {uid: o})));
    return ALLP = {all: false, list};
  }
  const ONLINE_MS = 5 * 60e3, isOn = p => Date.now() - ((toD(p.lastSeen) || new Date(0)).getTime()) < ONLINE_MS;
  async function sendTo(other, t) {
    const id = chatId(ME.uid, other), ref = db.collection("chats").doc(id);
    let exists = CHATS.some(c => c.id === id);
    if (!exists) { try { exists = (await ref.get()).exists; } catch (e) { if (e.code !== "permission-denied") throw e; } }   // a chat that does not exist yet cannot be read
    if (!exists) { const m = [ME.uid, other].sort(); await inTime(ref.set({members: m, last: "", at: FV.serverTimestamp(), by: ME.uid, unread: {[m[0]]: 0, [m[1]]: 0}})); }
    await inTime(ref.collection("m").add({from: ME.uid, text: t, at: FV.serverTimestamp()}));
    await ref.update({last: t.slice(0, 120), at: FV.serverTimestamp(), by: ME.uid, ["unread." + other]: FV.increment(1)});
  }
  function compose(d) {
    const box = d.querySelector("#lg-new"), q = d.querySelector("#lg-q"), sug = d.querySelector("#lg-sug"), to = d.querySelector("#lg-to"), st = d.querySelector("#lg-st"), PICK = new Map();
    const lst = d.querySelector("#lg-all"), rowsEl = d.querySelector("#lg-rows"), flt = d.querySelector("#lg-flt"), onl = d.querySelector("#lg-onl"), cnt = d.querySelector("#lg-cnt");
    let PEOPLE = [], shown = [];
    const nm = p => p.name || (p.handle ? "@" + p.handle : "") || p.email || "?";
    const drawTo = () => { const a = [...PICK.values()];
      to.innerHTML = a.length ? `<b style="width:100%">${bi(`المستلمون (${a.length}):`, `Recipients (${a.length}):`)}</b>` + a.slice(0, 14).map(p => `<span>${esc(nm(p))}<button type="button" data-x="${esc(p.uid)}" aria-label="remove">✕</button></span>`).join("")
        + (a.length > 14 ? `<span style="background:#64748b">${bi(`و${a.length - 14} آخرين`, `and ${a.length - 14} more`)}</span>` : "") + `<button type="button" class="btn ghost" id="lg-clr" style="min-height:28px;padding:0 10px">${bi("مسح الكل", "Clear all")}</button>` : "";
      to.querySelectorAll("[data-x]").forEach(b => b.onclick = () => { PICK.delete(b.dataset.x); drawTo(); drawRows(); });
      const c = to.querySelector("#lg-clr"); if (c) c.onclick = () => { PICK.clear(); drawTo(); drawRows(); }; };
    const add = p => { if (p && p.uid && p.uid !== ME.uid && PICK.size < 1000) PICK.set(p.uid, p); };
    // the list of users: filter by text, online only, select all shown
    const drawRows = () => { if (lst.hidden) return; const f = low(flt.value);
      shown = PEOPLE.filter(p => (!onl.checked || isOn(p)) && (!f || low(p.name).includes(f) || low(p.handle).includes(f) || low(p.email).includes(f)))
        .sort((a, b) => (isOn(b) - isOn(a)) || String(a.name || "").localeCompare(String(b.name || ""), "ar"));
      cnt.textContent = (document.documentElement.dataset.lang === "en" ? `${shown.length} shown · ${PEOPLE.filter(isOn).length} online now` : `${shown.length} معروض · ${PEOPLE.filter(isOn).length} متصل الآن`);
      rowsEl.innerHTML = shown.slice(0, 400).map(p => `<label class="lg-row"><input type="checkbox" data-u="${esc(p.uid)}"${PICK.has(p.uid) ? " checked" : ""}>${avatar(p, 28)}<span style="flex:1;min-width:0"><b>${esc(nm(p))}</b> ${badge(p.role)}<br><small style="opacity:.75" dir="ltr">@${esc(p.handle || "")}</small></span><small style="white-space:nowrap">${isOn(p) ? "🟢 " + bi("متصل", "online") : ""}</small></label>`).join("")
        || `<p style="margin:0;padding:10px;opacity:.7">${bi("لا يوجد أحد بهذا الشرط.", "Nobody matches.")}</p>`;
      rowsEl.querySelectorAll("[data-u]").forEach(c => c.onchange = () => { const p = PEOPLE.find(x => x.uid === c.dataset.u); if (c.checked) add(p); else PICK.delete(c.dataset.u); drawTo(); }); };
    d.querySelector("#lg-newb").onclick = () => { box.hidden = !box.hidden; if (!box.hidden) q.focus(); };
    d.querySelector("#lg-cancel").onclick = () => { box.hidden = true; };
    d.querySelector("#lg-list-b").onclick = async () => { lst.hidden = !lst.hidden; if (lst.hidden) return; rowsEl.innerHTML = "<p style='padding:10px;margin:0'>⏳</p>";
      const r = await allPeople(); PEOPLE = r.list; d.querySelector("#lg-scope").innerHTML = r.all ? bi("كل مستخدمي البوابة", "All users of the hub") : bi("الأشخاص الذين في محادثاتك (قائمة كل المستخدمين للمطور والأساتذة)", "People in your chats (the full list is for the developer and teachers)"); drawRows(); };
    flt.oninput = drawRows; onl.onchange = drawRows;
    d.querySelector("#lg-selall").onclick = () => { shown.forEach(add); drawTo(); drawRows(); };
    d.querySelector("#lg-selnone").onclick = () => { shown.forEach(p => PICK.delete(p.uid)); drawTo(); drawRows(); };
    d.querySelector("#lg-qr").onclick = () => { const S = window.MHKScan; if (!S) return;
      S.open({title: `📷 ${bi("إضافة مستلمين بالباركود", "Add recipients by QR")}`, hint: bi("امسح باركود كل شخص تريد مراسلته، ثم أغلق النافذة.", "Scan the QR of each person you want to message, then close."), many: true, onHit: async (hit, ui) => {
        if (hit.k !== "person") return ui.say(bi("هذا ليس باركود شخص.", "This is not a person's QR."));
        const p = await S.person(db, hit); if (!p) return gone(ui);
        if (p.uid === ME.uid) return ui.say(bi("هذا باركودك أنت 🙂", "This is your own QR 🙂"));
        add(p); drawTo(); drawRows(); ui.log(`✅ ${esc(nm(p))}`); }}); };
    let tmr = 0, seq = 0;
    q.oninput = () => { clearTimeout(tmr); const v = q.value, my = ++seq; if (v.trim().length < 2) { sug.innerHTML = ""; return; }
      tmr = setTimeout(async () => { const ps = await findPeople(v); if (my !== seq) return;
        sug.innerHTML = ps.map(p => `<button type="button" data-u="${esc(p.uid)}">${avatar(p, 30)}<span><b>${esc(nm(p))}</b> ${badge(p.role)}<br><small style="opacity:.75" dir="ltr">@${esc(p.handle || "")}</small></span></button>`).join("")
          || `<p style="margin:0;padding:8px 10px;opacity:.7">${bi("لا توجد نتائج. جرّب الاسم كما هو مسجّل، أو اسم المستخدم كاملاً، أو البريد كاملاً.", "No results. Try the name as registered, the full username or the full email.")}</p>`;
        sug.querySelectorAll("[data-u]").forEach(b => b.onclick = () => { add(ps.find(x => x.uid === b.dataset.u)); drawTo(); drawRows(); q.value = ""; sug.innerHTML = ""; q.focus(); }); }, 300); };
    d.querySelector("#lg-send").onclick = async () => {
      const t = d.querySelector("#lg-txt").value.trim().slice(0, 2000), b = d.querySelector("#lg-send"), list = [...PICK.values()];
      if (!list.length) { st.innerHTML = `<span class="msg err">${bi("اختر شخصاً واحداً على الأقل.", "Pick at least one person.")}</span>`; return; }
      if (!t) { st.innerHTML = `<span class="msg err">${bi("اكتب نص الرسالة.", "Write the message.")}</span>`; return; }
      if (list.length > 5 && !confirm(document.documentElement.dataset.lang === "en" ? `Send this message to ${list.length} people, each in a private chat?` : `ستُرسل الرسالة إلى ${list.length} شخصاً، كلٌّ في محادثة خاصة. متابعة؟`)) return;
      b.disabled = true; let ok = 0; const bad = [];
      for (const p of list) { st.textContent = `⏳ ${ok + bad.length + 1}/${list.length}`;
        try { await sendTo(p.uid, t); ok++; PICK.delete(p.uid); } catch (e) { bad.push(nm(p)); } }
      drawTo(); drawRows(); b.disabled = false;
      st.innerHTML = (ok ? `✅ ${bi(`أُرسلت إلى ${ok}`, `Sent to ${ok}`)}` : "") + (bad.length ? ` <span class="msg err">${bi("لم تُرسل إلى: ", "Not sent to: ")}${bad.map(esc).join("، ")}</span>` : "");
      if (ok && !bad.length) { d.querySelector("#lg-txt").value = ""; ROWS = null;
        if (list.length === 1) setTimeout(() => { box.hidden = true; st.innerHTML = ""; setView(d, "conv"); openChatWith(list[0].uid, list[0]); }, 700); }
    };
  }
  let ROWS = null, ROWS_FAILED = 0;
  async function loadRows() {
    if (ROWS) return ROWS; const me = ME.uid; ROWS_FAILED = 0;
    ROWS = (await Promise.all(CHATS.slice(0, LOG_CHATS).map(async c => { const other = c.members.find(x => x !== me), p = await profOf(other);
      try { const q = await db.collection("chats").doc(c.id).collection("m").orderBy("at", "desc").limit(LOG_EACH).get();
        return q.docs.map(x => Object.assign({other, p, out: x.data().from === me}, x.data())); } catch (e) { ROWS_FAILED++; return []; } }))).flat().sort((a, b) => (toD(b.at) || 0) - (toD(a.at) || 0));
    return ROWS;
  }
  async function setView(d, k) {
    d.querySelectorAll(".lg-tabs button").forEach(x => x.classList.toggle("on", x.dataset.k === k));
    const conv = d.querySelector("#lg-conv"), list = d.querySelector("#lg-list"); conv.hidden = k !== "conv"; list.hidden = k === "conv";
    if (k === "conv") return;
    list.innerHTML = `<p style="padding:16px;margin:0;opacity:.7">…</p>`;
    const rows = await loadRows(); if (d.querySelector(".lg-tabs .on").dataset.k !== k) return;
    const rs = rows.filter(r => k === "all" || (k === "out") === r.out);
    list.innerHTML = (ROWS_FAILED ? `<p class="msg err" style="margin:10px 16px">${bi("تعذّر تحميل بعض المحادثات. تحقق من الاتصال ثم أعد الفتح.", "Some chats could not be loaded. Check your connection and open this again.")}</p>` : "")
      + (rs.map(r => `<button class="lg-it" type="button" data-u="${esc(r.other)}">${avatar(r.p, 38)}<span class="t"><span style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span class="lg-d ${r.out ? "out" : "in"}">${r.out ? bi("صادرة", "Sent") : bi("واردة", "Received")}</span>
        <b>${r.out ? bi("إلى", "To") : bi("من", "From")} ${esc(r.p.name || "")}</b><small style="opacity:.65;margin-inline-start:auto">${fmtTime(r.at)}</small></span><span class="x" style="display:block">${esc((r.text || "").slice(0, 400))}</span></span></button>`).join("")
      || (ROWS_FAILED ? "" : `<p style="padding:22px 16px;margin:0;opacity:.7;text-align:center">${bi("لا توجد رسائل بعد.", "No messages yet.")}</p>`));
    list.querySelectorAll(".lg-it").forEach(b => b.onclick = () => { setView(d, "conv"); openChatWith(b.dataset.u); });
  }
  function openLog(view) {
    view = typeof view === "string" ? view : "conv";
    let d = $("lg-dlg"); if (d && d.open) { setView(d, view); return d; } if (d) d.remove();
    d = document.createElement("dialog"); d.id = "lg-dlg"; d.className = "lg-dlg"; ROWS = null;
    d.innerHTML = `<div class="lg-in"><div class="lg-top"><h2>✉️ ${bi("الرسائل", "Messages")}</h2>${canStart() ? `<button class="btn" type="button" id="lg-newb" style="min-height:36px">✏️ ${bi("رسالة جديدة", "New message")}</button>` : ""}<button class="lg-x" type="button" aria-label="Close">✕</button></div>
      ${canStart() ? `<div class="lg-new" id="lg-new" hidden>
        <label for="lg-q">${bi("إلى: ابحث بالاسم أو اسم المستخدم (@يوزر) أو البريد الإلكتروني، أو اختر من القائمة أو بالباركود. يمكن اختيار أكثر من شخص.", "To: search by name, @username or email, or pick from the list or by QR. You can pick more than one person.")}</label>
        <div style="display:flex;gap:6px;flex-wrap:wrap"><input type="text" id="lg-q" autocomplete="off" maxlength="80" style="flex:1 1 220px"><button class="btn ghost" type="button" id="lg-list-b" style="min-height:38px">📋 ${bi("قائمة المستخدمين", "Users list")}</button><button class="btn ghost" type="button" id="lg-qr" style="min-height:38px">📷 ${bi("بالباركود", "By QR")}</button></div>
        <div class="lg-sug" id="lg-sug"></div>
        <div class="lg-all" id="lg-all" hidden><div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;padding:8px"><small id="lg-scope" style="width:100%;opacity:.8"></small>
          <input type="text" id="lg-flt" placeholder="${document.documentElement.dataset.lang === "en" ? "Filter…" : "تصفية بالاسم أو اليوزر…"}" style="flex:1 1 160px">
          <label class="lg-chk"><input type="checkbox" id="lg-onl"> 🟢 ${bi("المتصلون الآن فقط", "Online now only")}</label>
          <button class="btn ghost" type="button" id="lg-selall" style="min-height:32px;padding:0 10px">☑️ ${bi("تحديد كل المعروضين", "Select all shown")}</button><button class="btn ghost" type="button" id="lg-selnone" style="min-height:32px;padding:0 10px">${bi("إلغاء تحديد المعروضين", "Unselect shown")}</button>
          <small id="lg-cnt" style="width:100%;opacity:.75"></small></div><div id="lg-rows" class="lg-rows"></div></div>
        <div class="lg-to" id="lg-to"></div>
        <label for="lg-txt">${bi("نص الرسالة", "Message")}</label><textarea id="lg-txt" rows="4" maxlength="2000"></textarea>
        <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap;align-items:center"><button class="btn" type="button" id="lg-send">📤 ${bi("إرسال", "Send")}</button><button class="btn ghost" type="button" id="lg-cancel">${bi("إغلاق", "Close")}</button><span id="lg-st" style="font-size:.9em"></span></div></div>` : ""}
      <div class="lg-tabs"><button type="button" data-k="conv" class="on">💬 ${bi("المحادثات", "Chats")} <span id="lg-tot"></span></button><button type="button" data-k="in">📥 ${bi("الواردة", "Received")}</button><button type="button" data-k="out">📤 ${bi("الصادرة", "Sent")}</button><button type="button" data-k="all">🗂️ ${bi("الكل", "All")}</button></div>
      <div class="lg-conv" id="lg-conv"></div><div class="lg-list" id="lg-list" hidden></div></div>`;
    document.body.appendChild(d); d.showModal();
    const w = chat.querySelector(".ch-wrap"); if (w) d.querySelector("#lg-conv").append(w);
    d.querySelector(".lg-x").onclick = () => d.close(); d.onclick = e => { if (e.target === d) d.close(); };
    d.onclose = () => { const c = chat.querySelector(".card"), x = d.querySelector(".ch-wrap"); if (c && x) { x.classList.remove("conv"); c.append(x); } d.remove(); };
    d.querySelectorAll(".lg-tabs button").forEach(b => b.onclick = () => setView(d, b.dataset.k));
    if (canStart()) compose(d);
    logBtn(TOT);
    setView(d, view);
    return d;
  }
  const showChat = (uid, p) => { openLog("conv"); return openChatWith(uid, p); };
  // ---------- my work groups, opened from here; creating another one is below them ----------
  async function drawTeam() {
    const mk = `<a class="btn" href="/team/#new">➕ ${bi("إنشاء مجموعة جديدة", "Create a new group")}</a>`, me = ME;
    const put = h => { team.innerHTML = `<div class="card"><h2 style="margin-top:0">👥 ${bi("مجاميع العمل المشتركة", "Work groups")}</h2>${h}<div style="margin-top:12px">${mk}</div></div>`; };
    put("<p>⏳</p>");
    try {
      const su = await X.siteUser, fs = firebase.firestore(), ids = (((await fs.collection("users").doc(su.uid).get()).data() || {}).groups || []).slice(0, 20);
      const gs = (await Promise.all(ids.map(id => fs.collection("groups").doc(id).get().then(d => d.exists ? {id, ...d.data()} : null).catch(e => e.code === "permission-denied" ? null : {id, off: 1})))).filter(Boolean);
      if (ME !== me) return; const off = gs.length && gs.every(g => g.off); if (off) throw 0;
      put(gs.filter(g => !g.off).map(g => { const u = "/team/?open=" + encodeURIComponent(g.id); return `<div class="pf-g"><div><b>${esc(g.name)}</b><br><small style="opacity:.8">${g.by === su.uid ? bi("أنت منشئها", "You made it") : bi("أنشأها", "by") + " " + esc(g.byName || "")}</small></div><a class="btn" href="${u}">${bi("دخول", "Open")}</a><a class="btn ghost" href="${u}&tab=sched">🗓️ ${bi("جدول المحاضرات", "Timetable")}</a></div>`; }).join("")
        || `<p style="margin:0;opacity:.8">${bi("لست في أي مجموعة بعد.", "You are not in any group yet.")}</p>`);
    } catch (e) { if (ME === me) put(`<p style="margin:0">${bi("تعذّر تحميل مجاميعك. تحقق من الاتصال ثم حدّث الصفحة.", "Could not load your groups. Check your connection and reload.")}</p>`); }
  }

  // ---------- someone else's profile: ?u=handle, or ?id=uid from their QR ----------
  async function showOther(h, id) {
    const p = await window.MHKScan.person(db, id ? {uid: id} : {handle: low(h)}).catch(() => null);
    if (!p) { prof.innerHTML = `<div class="card"><p class="msg err" style="margin:0">${id ? bi("لا يوجد حساب بهذا الباركود.", "No account for this QR.") : bi("لا يوجد مستخدم بهذا الاسم.", "No user with that username.")}</p></div>`; return; }
    drawCard(prof, p, false);
    ["me-body", "me-sub", "me-qrjoin", "me-level", "team-root"].forEach(id => { const e = $(id); if (e) e.hidden = true; });
    document.querySelectorAll(".own-only,#a-phone").forEach(e => e.hidden = true);
    team.innerHTML = "";
    prof.insertAdjacentHTML("beforeend", `<p><a class="btn ghost" href="/account.html">← ${bi("صفحتي", "My page")}</a></p>`);
  }

  async function start() {
    MYP = await ensureMine(ME);
    try { const su = await X.siteUser; const x = su && (window.MHKPhoneRec ? await window.MHKPhoneRec(su) : (await firebase.firestore().collection("phones").doc(su.uid).get()).data()); PHONE_OK = !!(su && (su.phoneNumber || (x && x.status === "ok"))); } catch (e) { PHONE_OK = null; }
    const h = qp.get("u"), id = /^[A-Za-z0-9]{10,128}$/.test(qp.get("id") || "") ? qp.get("id") : "";
    drawChatShell(); listenChats();
    if (id && id !== ME.uid) return showOther("", id);
    if (h && low(h) !== MYP.handle) return showOther(h);
    drawCard(prof, MYP, true); drawTeam();
    if (location.hash === "#scan") { history.replaceState(null, "", location.pathname + location.search); scanAny(); }
    if (location.hash === "#edit") { history.replaceState(null, "", location.pathname + location.search); openEdit(); }   // from the header, the account card or the reminder (assets/bell.js)
    const w = qp.get("chat"); if (w) { const d = await db.collection("handles").doc(low(w)).get().catch(() => null); if (d && d.exists) showChat(d.data().uid); else openLog("conv"); }
    else if (location.hash === "#me-chat") openLog("conv");
  }
  // «تعديل الملف» from anywhere: opens the form; while the profile is not open yet it opens the account first and then the form
  function openEdit() {
    const see = id => { const e = $(id); if (e) e.scrollIntoView({block: "start", behavior: "smooth"}); };
    if (ME && MYP) { if (!$("pf-edit")) return; $("pf-edit").click(); setTimeout(() => see("pf-dlg"), 150); return; }
    if (location.hash !== "#edit") history.replaceState(null, "", location.pathname + location.search + "#edit");   // start() opens the form
    const g = document.querySelector('#me-auth [data-a="g"]'); see(document.querySelector("#a-send") ? "a-ver" : "me-wrap");
    if (g) g.click(); else { const pw = document.querySelector('#me-auth [data-a="pw"]'); if (pw) pw.focus({preventScroll: true}); }
  }
  document.addEventListener("click", e => { const a = e.target.closest && e.target.closest('a[href="/account.html#edit"]'); if (!a || !/^\/account(\.html)?$/.test(location.pathname) || qp.get("u") || qp.get("id")) return; e.preventDefault(); openEdit(); });
  addEventListener("hashchange", () => { if (location.hash === "#edit" && ME && MYP) { history.replaceState(null, "", location.pathname + location.search); openEdit(); return; }
    if (location.hash === "#me-chat" && ME && MYP) { history.replaceState(null, "", location.pathname + location.search); openLog("conv"); return; }
    if (location.hash === "#scan" && ME && MYP) { history.replaceState(null, "", location.pathname + location.search); scanAny(); } });
  auth.onAuthStateChanged(async u => {
    if (unsubChats) unsubChats(); if (unsubMsgs) unsubMsgs(); if (unsubChat) unsubChat(); unsubChat = null; clearInterval(seenT); unsubChats = unsubMsgs = null;
    prof.innerHTML = chat.innerHTML = team.innerHTML = ""; ME = MYP = null; CHATS = []; if ($("lg-btn")) $("lg-btn").remove(); if ($("lg-dlg")) $("lg-dlg").close();
    if (!u) return;
    const ver = u.emailVerified || (u.providerData || []).some(p => p.providerId === "google.com"); if (!ver) return;
    const su = await X.siteUser.catch(() => null); if (!su || low(su.email) !== low(u.email)) return;
    ME = u; await start().catch(e => console.warn("profile", e));
    seenT = setInterval(() => { if (!document.hidden && ME) db.collection("profiles").doc(ME.uid).update({lastSeen: FV.serverTimestamp()}).catch(() => {}); }, 120000);
  });
})();

/* EE Hub library: keeps books and private notes on this device, so reading and writing go on with no internet.
   Notes and pen marks are saved here first, then sent to the reader's own account (users/{uid}/notes, readable by that person only).
   The device copy belongs to one account: it is shown only while that account is signed in and removed after sign-out. */
(()=>{
'use strict';
const CACHE="eelib-books-v1";   // not an "eehub-" name: an app update must not delete saved books
let dbp=null;
const open=()=>dbp||(dbp=new Promise((ok,no)=>{const r=indexedDB.open("eelib",1);
  r.onupgradeneeded=()=>{for(const s of ["docs","out"]){const o=r.result.createObjectStore(s,{keyPath:"k"});o.createIndex("uid","uid")}};
  r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)}));
const tx=async(store,mode,fn)=>{const db=await open();return new Promise((ok,no)=>{const t=db.transaction(store,mode);let v;const q=fn(t.objectStore(store));if(q)q.onsuccess=()=>{v=q.result};t.oncomplete=()=>ok(v);t.onerror=t.onabort=()=>no(t.error)})};
const all=(store,uid)=>tx(store,"readonly",s=>s.index("uid").getAll(uid));
const subs=new Set();let S=null,seq=Date.now(),state={pending:0,error:false};
const tell=()=>{state.pending=S?S.out.size:0;subs.forEach(f=>{try{f(state)}catch(_){}})};
const plain=d=>{const o={...d};if(o.updated&&typeof o.updated.seconds==="number")o.updated={seconds:o.updated.seconds};else if(o.updated)o.updated={seconds:Date.now()/1000};return o};

function session(uid,col){
  if(S&&S.uid===uid){S.col=col;return S}
  const s=S={uid,col,docs:new Map(),out:new Map(),lis:new Set(),flushing:false};
  s.ready=(async()=>{try{for(const r of await all("docs",uid))s.docs.set(r.id,r.data);for(const r of await all("out",uid))s.out.set(r.id,r)}catch(_){}tell();flush()})();
  return s;
}
const emit=s=>s.lis.forEach(l=>l.fire());
async function write(s,id,op,data){
  await s.ready;const n=++seq,rec={k:s.uid+"|"+id,uid:s.uid,id,op,data:data?plain(data):null,seq:n};
  s.out.set(id,rec);if(op==="set")s.docs.set(id,rec.data);else s.docs.delete(id);
  await tx("out","readwrite",o=>o.put(rec));
  if(op==="set")await tx("docs","readwrite",o=>o.put({k:rec.k,uid:s.uid,id,data:rec.data}));else await tx("docs","readwrite",o=>o.delete(rec.k));
  emit(s);tell();flush();
}
async function flush(){
  const s=S;if(!s||s.flushing||!navigator.onLine||!s.out.size)return;s.flushing=true;let ok=true;
  try{
    for(const rec of [...s.out.values()].sort((a,b)=>a.seq-b.seq)){
      if(s!==S||window.firebase?.auth().currentUser?.uid!==s.uid){ok=false;break}
      try{
        const ref=s.col.doc(rec.id);
        const job=rec.op==="set"?ref.set({...rec.data,updated:firebase.firestore.FieldValue.serverTimestamp()}):ref.delete();
        await Promise.race([job,new Promise((_,no)=>setTimeout(()=>no(Error("slow")),20000))]);
        const cur=s.out.get(rec.id);
        if(cur&&cur.seq===rec.seq){s.out.delete(rec.id);await tx("out","readwrite",o=>o.delete(rec.k))}
        state.error=false;
      }catch(e){ok=false;state.error=e?.code==="permission-denied";break}   // kept on the device, sent again later
    }
  }finally{s.flushing=false;tell()}
  if(ok&&s===S&&s.out.size)flush();
}
addEventListener("online",()=>flush());setInterval(()=>flush(),30000);

// The same few calls the reader makes on a Firestore collection, answered from the device and kept in step with the account.
function notes(uid,col){
  const s=session(uid,col);
  return {
    doc:id=>({set:d=>write(s,id,"set",d),delete:()=>write(s,id,"del")}),
    where:(field,_op,val)=>({onSnapshot(_o,cb,err){
      let off=null,dead=false;
      const fire=()=>{if(dead)return;const docs=[...s.docs].filter(([,d])=>d&&d[field]===val).map(([id,d])=>({id,data:()=>d}));cb({docs,empty:!docs.length,metadata:{fromCache:false}})};
      const l={fire};s.lis.add(l);
      s.ready.then(()=>{if(dead)return;fire();
        try{off=col.where(field,"==",val).onSnapshot({includeMetadataChanges:true},snap=>{
          if(dead||snap.metadata.fromCache||snap.metadata.hasPendingWrites)return;const live=new Set(),put=[],del=[];
          for(const d of snap.docs){live.add(d.id);if(s.out.has(d.id))continue;const v=plain(d.data());s.docs.set(d.id,v);put.push({k:uid+"|"+d.id,uid,id:d.id,data:v})}
          for(const [id,d] of s.docs)if(d&&d[field]===val&&!live.has(id)&&!s.out.has(id)){s.docs.delete(id);del.push(uid+"|"+id)}
          tx("docs","readwrite",o=>{put.forEach(r=>o.put(r));del.forEach(k=>o.delete(k))}).catch(()=>{});fire();
        },e=>{if(!dead&&e?.code==="permission-denied"&&err)err(e)})}catch(e){if(err)err(e)}
      });
      return()=>{dead=true;s.lis.delete(l);if(off)off()};
    }})
  };
}
// Signed out (or another account): forget the previous account's copy, except what has not reached the account yet.
async function leave(keep){
  if(S&&S.uid!==keep)S=null;tell();
  try{const rows=await tx("docs","readonly",o=>o.getAll()),wait=new Set((await tx("out","readonly",o=>o.getAll())).map(r=>r.uid));
    const gone=rows.filter(r=>r.uid!==keep&&!wait.has(r.uid)).map(r=>r.k);if(gone.length)await tx("docs","readwrite",o=>{gone.forEach(k=>o.delete(k))})}catch(_){}
}

// ---- books saved for reading with no internet
const canSave=()=>"caches"in window;
async function bookGet(url){if(!canSave())return null;try{const r=await (await caches.open(CACHE)).match(url);return r?await r.arrayBuffer():null}catch(_){return null}}
async function bookHas(url){if(!canSave())return false;try{return!!await (await caches.open(CACHE)).match(url)}catch(_){return false}}
async function bookSave(url,progress){
  const r=await fetch(url,{cache:"no-store"});if(!r.ok||!r.body)throw Error("fetch");
  const total=+r.headers.get("content-length")||0,rd=r.body.getReader(),parts=[];let n=0;
  for(;;){const {done,value}=await rd.read();if(done)break;parts.push(value);n+=value.length;if(progress)progress(total?Math.min(99,Math.round(n/total*100)):null)}
  const b=new Blob(parts,{type:"application/pdf"});if(await b.slice(0,5).text()!=="%PDF-")throw Error("not a pdf");
  await (await caches.open(CACHE)).put(url,new Response(b,{headers:{"content-type":"application/pdf","content-length":String(b.size)}}));
  try{navigator.storage?.persist?.()}catch(_){}
}
const bookDrop=async url=>{await (await caches.open(CACHE)).delete(url)};
window.LIBSTORE={notes,leave,flush,onState:f=>{subs.add(f);f(state)},state:()=>state,canSave,bookGet,bookHas,bookSave,bookDrop};
})();

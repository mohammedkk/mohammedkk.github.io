/* EE Hub: in-page PDF reader and private notebook. No download action. */
(()=>{
'use strict';
const books=[{"id":"b001","title":"Lessons in Electric Circuits, Vol. IV – Digital","pdf":"https://www.ibiblio.org/kuphaldt/electricCircuits/Digital/DIGI.pdf","status":"verified"},{"id":"b002","title":"Digital Electronics 1 – Laboratory Manual","pdf":"https://www2.mvcc.edu/users/faculty/jfiore/Resources/DigitalElectronics1LaboratoryManual.pdf","status":"verified"},{"id":"b003","title":"Lessons in Electric Circuits, Vol. I – DC","pdf":"https://www.ibiblio.org/kuphaldt/electricCircuits/DC/DC.pdf","status":"verified"},{"id":"b004","title":"Lessons in Electric Circuits, Vol. II – AC","pdf":"https://www.ibiblio.org/kuphaldt/electricCircuits/AC/AC.pdf","status":"verified"},{"id":"b005","title":"DC Electrical Circuit Analysis: A Practical Approach","pdf":"https://www2.mvcc.edu/users/faculty/jfiore/books/DCElectricalCircuitAnalysis.pdf","status":"verified"},{"id":"b006","title":"AC Electrical Circuit Analysis: A Practical Approach","pdf":"https://www.jimfiore.org/books/ACElectricalCircuitAnalysis.pdf","status":"verified"},{"id":"b007","title":"Laboratory Manual for DC Electrical Circuit Analysis","pdf":"https://www2.mvcc.edu/users/faculty/jfiore/books/LaboratoryManualForDCElectricalCircuits.pdf","status":"verified"},{"id":"b008","title":"Laboratory Manual for AC Electrical Circuit Analysis","pdf":"https://www2.mvcc.edu/users/faculty/jfiore/books/LaboratoryManualForACElectricalCircuits.pdf","status":"verified"},{"id":"b009","title":"University Physics, Volume 2 (electricity and magnetism)","pdf":"https://assets.openstax.org/oscms-prodcms/media/documents/university-physics-volume-2_-_WEB.pdf","status":"candidate"},{"id":"b010","title":"University Physics, Volume 3 (modern physics, solids and semiconductors)","pdf":"","status":"pending"},{"id":"b011","title":"Lessons in Electric Circuits, Vol. III – Semiconductors","pdf":"https://www.ibiblio.org/kuphaldt/electricCircuits/Semi/SEMI.pdf","status":"verified"},{"id":"b012","title":"Think Python (2nd ed.)","pdf":"https://greenteapress.com/thinkpython2/thinkpython2.pdf","status":"verified"},{"id":"b013","title":"Laboratory Manual for Computer Programming with Python, Multisim & TINA","pdf":"https://www.jimfiore.org/books/LaboratoryManualForComputerProgramming.pdf","status":"verified"},{"id":"b014","title":"Calculus, Volume 1","pdf":"https://assets.openstax.org/oscms-prodcms/media/documents/CalculusVolume1-OP.pdf","status":"candidate"},{"id":"b015","title":"Calculus, Volume 2","pdf":"https://assets.openstax.org/oscms-prodcms/media/documents/Calculus_Volume_2_-_WEB.pdf","status":"candidate"},{"id":"b016","title":"Calculus, Volume 3 (multivariable and vector calculus)","pdf":"","status":"pending"},{"id":"b017","title":"Notes on Diffy Qs: Differential Equations for Engineers","pdf":"https://www.jirka.org/diffyqs/diffyqs.pdf","status":"verified"},{"id":"b018","title":"Linear Algebra","pdf":"","status":"pending"},{"id":"b019","title":"Electromagnetics, Vol. 1","pdf":"https://vtechworks.lib.vt.edu/server/api/core/bitstreams/d275ff31-6bf9-48a8-8145-14cd9197f853/content","status":"verified"},{"id":"b020","title":"Electromagnetics, Vol. 2","pdf":"https://vtechworks.lib.vt.edu/server/api/core/bitstreams/0a2690e9-be2c-4b50-802d-c74d6e77560f/content","status":"verified"},{"id":"b021","title":"Circuits and Electronics (MIT 6.002, lecture notes and problems)","pdf":"","status":"pending"},{"id":"b022","title":"Semiconductor Devices: Theory and Application","pdf":"https://www2.mvcc.edu/users/faculty/jfiore/books/SemiconductorDevices.pdf","status":"verified"},{"id":"b023","title":"Operational Amplifiers & Linear Integrated Circuits (3rd ed.)","pdf":"","status":"pending"},{"id":"b024","title":"Introduction to Electric Power Systems (power systems and electric machines)","pdf":"https://ocw.mit.edu/courses/6-061-introduction-to-electric-power-systems-spring-2011/6_061_s11_textbook.pdf","status":"verified"},{"id":"b025","title":"Computer Organization with MIPS","pdf":"","status":"pending"},{"id":"b026","title":"Dive into Systems","pdf":"","status":"pending"},{"id":"b027","title":"Embedded Controllers Using C and Arduino (2nd ed.)","pdf":"https://www2.mvcc.edu/users/faculty/jfiore/books/EmbeddedControllers.pdf","status":"verified"},{"id":"b028","title":"Lessons in Industrial Instrumentation (includes PLC programming)","pdf":"https://www.ibiblio.org/kuphaldt/socratic/sinst/book/liii_2v26.pdf","status":"candidate"},{"id":"b029","title":"Introduction to Communication Systems","pdf":"","status":"pending"},{"id":"b030","title":"Electromagnetic Waves and Antennas","pdf":"https://eceweb1.rutgers.edu/~orfanidi/ewa/ewa-2up.pdf","status":"candidate"},{"id":"b031","title":"Power Electronics: Devices, Drivers, Applications, and Passive Components","pdf":"","status":"pending"},{"id":"b032","title":"Computer Networks: A Systems Approach","pdf":"","status":"pending"},{"id":"b033","title":"Feedback Systems: An Introduction for Scientists and Engineers (2nd ed.)","pdf":"https://www.cds.caltech.edu/~murray/books/AM08/pdf/fbs-public_24Jul2020.pdf","status":"candidate"}];

const byId=new Map(books.map(b=>[b.id,b])), root=document.documentElement, L=(ar,en)=>root.dataset.lang==="en"?en:ar;
const D=document.createElement("dialog");D.id="lib-dialog";D.setAttribute("aria-labelledby","lib-title");
D.innerHTML='<div class="lib-header"><h2 id="lib-title"></h2><button id="lr-mode" type="button">📝</button><button id="lr-close" type="button">✕</button></div><div class="lib-body" id="lr-body"><section class="lib-pane" id="lr-reader"><div class="lib-tools" id="lr-tools"><button id="lr-prev" type="button" aria-label="Previous page">◀</button><input id="lr-page" class="lib-page" type="number" min="1" value="1" aria-label="PDF page"><span id="lr-count"></span><button id="lr-next" type="button" aria-label="Next page">▶</button><button id="lr-minus" type="button" aria-label="Zoom out">−</button><button id="lr-plus" type="button" aria-label="Zoom in">+</button><button id="lr-retry" type="button"></button></div><div class="lib-msg" id="lr-state" role="status" aria-live="polite"></div><div class="lib-view" id="lr-view"><canvas id="lr-canvas" hidden></canvas></div><p class="note" id="lr-caption"></p></section><section class="lib-pane" id="lr-notes"><h3 id="ln-head"></h3><p class="note" id="ln-account"></p><div id="ln-login"></div><form id="ln-form" hidden><label class="lib-field"><span id="ln-book-label"></span><select id="ln-book" required></select></label><div class="lib-tools"><label class="lib-field"><span id="ln-page-label"></span><input id="ln-page" type="number" class="lib-page" min="1" max="99999" required value="1"></label><button type="button" id="ln-current"></button></div><label class="lib-field"><span id="ln-text-label"></span><textarea id="ln-text" maxlength="5000" required></textarea></label><div class="lib-tools"><button class="lib-primary" id="ln-save" type="submit"></button><button id="ln-new" type="button"></button></div></form><div id="ln-status" class="lib-msg" role="status" aria-live="polite"></div><div id="ln-list-wrap" hidden><div class="lib-note-list-head"><input id="ln-search" type="search"><button id="ln-filter" type="button" aria-pressed="false"></button></div><div class="lib-nlist" id="ln-list"></div></div></section></div>';
document.body.append(D);
const $=id=>document.getElementById(id), set=(id,t)=>{$(id).textContent=t}, btn=(label,fn)=>{let b=document.createElement("button");b.type="button";b.textContent=label;b.addEventListener("click",fn);return b};
for(const b of books){let o=document.createElement("option");o.value=b.id;o.textContent=b.title;$("ln-book").append(o)}
let mode="notes",book=null,pdf=null,loading=null,renderTask=null,token=0,renderSerial=0,page=1,zoom=1,readerState="",uid=null,user=null,authGeneration=0,unsubscribe=null,records=[],editing=null,dirty=false,filterBook=false,busy=false,loaded=false,listFailed=false,authStarted=false;
const ui=(id,ar,en)=>set(id,L(ar,en));
function labels(){
  ui("lib-title",mode==="reader"?(book?.title||"قارئ الكتب"):"سجل ملاحظاتك",mode==="reader"?(book?.title||"Book reader"):"My reading notebook");
  ui("lr-mode",mode==="reader"?"📝 كل ملاحظاتي":"📖 العودة إلى الكتاب",mode==="reader"?"📝 All my notes":"📖 Back to book");
  $("lr-mode").hidden=mode==="notes"&&!book;
  $("lr-close").title=L("إغلاق","Close");
  ui("lr-retry","إعادة المحاولة","Retry");ui("lr-caption","عرض داخل البوابة · أزرار التنزيل والطباعة غير متاحة في هذا القارئ.","In-portal reading · no download or print controls.");
  ui("ln-head","سجل ملاحظاتك","My reading notebook");ui("ln-book-label","المرجع","Reference");ui("ln-page-label","رقم صفحة PDF","PDF page");
  ui("ln-current","الصفحة الحالية","Current page");$("ln-current").hidden=mode!=="reader";ui("ln-text-label","الملاحظة الخاصة","Private note");
  ui("ln-save",editing?"حفظ التعديل":"حفظ الملاحظة",editing?"Save changes":"Save note");ui("ln-new","ملاحظة جديدة","New note");
  $("ln-search").placeholder=L("ابحث في ملاحظاتك…","Search your notes…");
  ui("ln-filter",filterBook?"كل المراجع":"هذا المرجع فقط",filterBook?"All references":"This reference only");$("ln-filter").setAttribute("aria-pressed",String(filterBook));$("ln-filter").hidden=!book;
  $("ln-text").placeholder=L("اكتب شرحك أو الفكرة التي تريد تذكرها…","Write the idea you want to remember…");
}
function setMode(m){mode=m;$("lr-body").classList.toggle("notes-only",m==="notes");$("lr-reader").hidden=m==="notes";labels();drawNotes()}
function openDialog(){if(!D.open){D.showModal()}if(!authStarted)startAuth();accountView();subscribeNotes();labels();drawNotes()}
function safeChange(){return !dirty||confirm(L("لديك ملاحظة غير محفوظة. هل تريد تركها؟","You have an unsaved note. Discard it?"))}
function resetForm(b=book?.id||$("ln-book").value,p=1){editing=null;dirty=false;$("ln-book").value=byId.has(b)?b:books[0].id;$("ln-page").value=p;$("ln-text").value="";labels()}
function readerControls(){let ok=!!pdf;$("lr-prev").disabled=!ok||page<=1;$("lr-next").disabled=!ok||page>=pdf.numPages;$("lr-page").disabled=!ok;$("lr-minus").disabled=!ok||zoom<=.65;$("lr-plus").disabled=!ok||zoom>=2.4;$("lr-page").value=page;set("lr-count",ok?"/ "+pdf.numPages:"");$("lr-retry").hidden=readerState!=="error"}
function clearPdf(){token++;renderSerial++;if(renderTask){try{renderTask.cancel()}catch(_){}renderTask=null}if(loading){try{Promise.resolve(loading.destroy()).catch(()=>{})}catch(_){}loading=null}pdf=null;let c=$("lr-canvas");c.hidden=true;c.width=c.height=1;readerControls()}
let pdfLib=null;
async function startReader(){
  if(!book?.pdf)return;clearPdf();let t=token;page=Math.max(1,page);readerState="loading";ui("lr-state","جارٍ فتح PDF من المصدر الرسمي…","Opening PDF from the official source…");readerControls();
  try{
    pdfLib=pdfLib||import("https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/legacy/build/pdf.mjs");
    const lib=await pdfLib;if(t!==token)return;
    lib.GlobalWorkerOptions.workerSrc="https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/legacy/build/pdf.worker.mjs";
    loading=lib.getDocument({url:book.pdf,withCredentials:false,isEvalSupported:false,enableXfa:false,stopAtErrors:true});
    const doc=await loading.promise;if(t!==token)return;pdf=doc;page=Math.min(page,doc.numPages);readerState="ready";await drawPage();
    document.querySelectorAll('[data-book-status="'+book.id+'"]').forEach(e=>{e.dataset.ready="yes";e.textContent=L("تم فتح PDF","PDF opened")});
  }catch(e){if(t!==token)return;pdf=null;readerState="error";ui("lr-state","تعذر عرض PDF داخل البوابة الآن. قد يكون الرابط متوقفاً أو يمنع خادم الناشر القراءة داخل الموقع. لم يتم تحويلك إلى موقع آخر.","The PDF could not be displayed in the portal. The publisher may block cross-origin reading, or the link may be unavailable. You were not redirected.");readerControls()}
}
async function drawPage(){
  if(!pdf)return;const t=token,serial=++renderSerial;const doc=pdf,p=page;
  if(renderTask){try{renderTask.cancel();await renderTask.promise.catch(()=>{})}catch(_){}renderTask=null}
  if(t!==token||serial!==renderSerial)return;
  try{
    const pg=await doc.getPage(p);if(t!==token||serial!==renderSerial)return;
    const c=$("lr-canvas"),base=pg.getViewport({scale:1}),width=Math.max(220,$("lr-view").clientWidth-18),scale=Math.min(2.5,width/base.width)*zoom;
    const v=pg.getViewport({scale:scale*Math.min(devicePixelRatio||1,2)});c.width=Math.round(v.width);c.height=Math.round(v.height);c.style.width=Math.round(v.width/Math.min(devicePixelRatio||1,2))+"px";c.style.height="auto";c.hidden=false;
    renderTask=pg.render({canvasContext:c.getContext("2d",{alpha:false}),viewport:v});await renderTask.promise;if(t!==token||serial!==renderSerial)return;
    ui("lr-state","الصفحة "+p+" من "+doc.numPages,"Page "+p+" of "+doc.numPages);readerControls();
  }catch(e){if(t!==token||serial!==renderSerial||e.name==="RenderingCancelledException")return;readerState="error";ui("lr-state","تعذر رسم الصفحة. أعد المحاولة.","Unable to render the page. Retry.");readerControls()}
}
function openBook(id,p=1){
  let b=byId.get(id);if(!b||!b.pdf)return;if(!safeChange())return;book=b;page=Math.max(1,Number(p)||1);zoom=1;resetForm(id,page);filterBook=true;setMode("reader");openDialog();startReader()
}
function openNotes(){if(!safeChange())return;filterBook=false;setMode("notes");openDialog()}
function close(){if(busy){noteStatus("انتظر تأكيد الحفظ أولاً.","Wait for save confirmation.");return}if(!safeChange())return;D.close()}
D.addEventListener("cancel",e=>{e.preventDefault();close()});D.addEventListener("close",()=>{clearPdf();resetForm();records=[];loaded=false;drawNotes();if(unsubscribe){unsubscribe();unsubscribe=null}if(location.hash==="#notebook")history.replaceState(null,"",location.pathname+location.search)});
$("lr-close").onclick=close;$("lr-mode").onclick=()=>{if(mode==="reader"){filterBook=false;setMode("notes")}else{setMode("reader");if(!pdf)startReader();else drawPage()}};
$("lr-prev").onclick=()=>{if(page>1){page--;drawPage();readerControls()}};$("lr-next").onclick=()=>{if(pdf&&page<pdf.numPages){page++;drawPage();readerControls()}};
$("lr-page").onchange=()=>{if(pdf){page=Math.min(pdf.numPages,Math.max(1,parseInt($("lr-page").value)||1));drawPage();readerControls()}};
$("lr-minus").onclick=()=>{zoom=Math.max(.65,zoom-.15);drawPage();readerControls()};$("lr-plus").onclick=()=>{zoom=Math.min(2.4,zoom+.15);drawPage();readerControls()};$("lr-retry").onclick=startReader;
$("lr-view").addEventListener("contextmenu",e=>e.preventDefault());
D.addEventListener("keydown",e=>{if(mode==="reader"&&(e.ctrlKey||e.metaKey)&&["s","p"].includes(e.key.toLowerCase()))e.preventDefault()});
$("lib-notes").onclick=openNotes;document.querySelectorAll("button.lib-read[data-book]").forEach(b=>b.onclick=()=>openBook(b.dataset.book));
function eligible(u){return !!u&&!window.MHKV&&!!u.email&&(u.emailVerified||u.providerData.some(p=>p.providerId==="google.com"))}
function noteCollection(){if(!uid||!user||firebase.auth().currentUser?.uid!==uid||window.MHKV)throw Error("account changed");return firebase.firestore().collection("users").doc(uid).collection("notes")}
function noteStatus(ar,en){ui("ln-status",ar,en)}
function accountView(){
  $("ln-login").replaceChildren();$("ln-form").hidden=!uid;$("ln-list-wrap").hidden=!uid;
  if(window.MHKV){ui("ln-account","وضع معاينة المطوّر: الملاحظات الخاصة مخفية، ولا يمكن الحفظ.", "Developer preview: private notes hidden; saving disabled.");return}
  if(!user){ui("ln-account",L("سجّل الدخول لحفظ ملاحظاتك في حسابك.","Sign in to save notes to your account."),"Sign in to save notes to your account.");let a=document.createElement("a");a.href="/login.html?next="+encodeURIComponent("/library.html#notebook");a.className="tbtn";a.textContent=L("تسجيل الدخول","Sign in");$("ln-login").append(a);return}
  if(!uid){ui("ln-account","أكّد بريدك الإلكتروني من صفحة حسابك أولاً.","Verify your email on your profile first.");let a=document.createElement("a");a.href="/account.html";a.textContent=L("فتح حسابي","My account");$("ln-login").append(a);return}
  set("ln-account",L("🔒 خاصة بحسابك: ","🔒 Private to your account: ")+user.email);
}
function subscribeNotes(){
  if(!uid||!D.open||unsubscribe)return;let g=authGeneration;
  noteStatus("جارٍ جلب ملاحظاتك…","Loading your notes…");
  try{unsubscribe=noteCollection().where("kind","==","library").onSnapshot({includeMetadataChanges:true},s=>{
    if(g!==authGeneration||!uid)return;if(s.metadata.fromCache&&!loaded){noteStatus("بانتظار الاتصال لتأكيد الملاحظات.","Waiting for connection to confirm notes.");return}
    records=s.docs.map(d=>({id:d.id,...d.data()})).filter(n=>/^bk-[a-f0-9]{16}$/.test(n.id)&&byId.has(n.book)&&Number.isInteger(n.page)&&typeof n.text==="string");records.sort((a,b)=>(b.updated?.seconds||0)-(a.updated?.seconds||0));loaded=true;listFailed=false;drawNotes();if(!busy&&!dirty)noteStatus(s.metadata.fromCache?"آخر عرض في الذاكرة؛ اتصل للمزامنة.":"ملاحظاتك متزامنة مع الحساب.",s.metadata.fromCache?"Last in-memory view; reconnect to sync.":"Your notes are synced to the account.");
  },()=>{if(g!==authGeneration)return;records=[];loaded=false;listFailed=true;drawNotes();noteStatus("تعذر جلب الملاحظات؛ تحقق من الاتصال وصلاحية الحساب.","Could not load notes; check connection and account permission.")})}catch(_){noteStatus("تعذر ربط سجل الملاحظات.","Could not connect the notebook.")}
}
function clearAccount(u){
  authGeneration++;if(unsubscribe){unsubscribe();unsubscribe=null}user=u;uid=eligible(u)?u.uid:null;records=[];loaded=false;listFailed=false;busy=false;$("ln-search").value="";resetForm(book?.id||books[0].id,page);$("ln-save").disabled=false;accountView();drawNotes();noteStatus("","");subscribeNotes()
}
function startAuth(){authStarted=true;if(!window.firebase||!firebase.auth||!firebase.firestore){accountView();noteStatus("خدمة الحساب غير متاحة.","Account service is unavailable.");return}
  firebase.auth().onAuthStateChanged(u=>clearAccount(u),()=>clearAccount(null));}
function drawNotes(){
  if(!D.open)return;labels();let el=$("ln-list");el.replaceChildren();if(!uid||!loaded)return;
  const q=$("ln-search").value.trim().toLowerCase();let items=records.filter(n=>(!filterBook||!book||n.book===book.id)&&(!q||((byId.get(n.book)?.title||"")+" "+n.page+" "+n.text).toLowerCase().includes(q)));
  if(!items.length){let p=document.createElement("p");p.className="note";p.textContent=L("لا توجد ملاحظات مطابقة.","No matching notes.");el.append(p);return}
  items.forEach(n=>{const row=document.createElement("article");row.className="lib-note";let h=document.createElement("b");h.textContent=byId.get(n.book).title+" — "+L("صفحة ","Page ")+n.page;let p=document.createElement("p");p.textContent=n.text;row.append(h,p);
    if(byId.get(n.book).pdf)row.append(btn(L("افتح الصفحة","Open page"),()=>openBook(n.book,n.page)));
    row.append(btn(L("تعديل","Edit"),()=>{if(!safeChange())return;editing=n.id;dirty=false;$("ln-book").value=n.book;$("ln-page").value=n.page;$("ln-text").value=n.text;labels();$("ln-text").focus()}),btn(L("حذف","Delete"),async()=>{if(!confirm(L("حذف هذه الملاحظة؟","Delete this note?")))return;let g=authGeneration;try{await noteCollection().doc(n.id).delete();if(g===authGeneration){if(editing===n.id)resetForm();noteStatus("حذفت الملاحظة.","Note deleted.")}}catch(_){if(g===authGeneration)noteStatus("لم تُحذف. تحقق من الاتصال.","Not deleted. Check connection.")}}));el.append(row)
  })
}
$("ln-current").onclick=()=>{if(book){$("ln-book").value=book.id;$("ln-page").value=page;dirty=true}};
$("ln-new").onclick=()=>{if(safeChange())resetForm(book?.id||$("ln-book").value,page)};
$("ln-search").oninput=drawNotes;$("ln-filter").onclick=()=>{filterBook=!filterBook;drawNotes()};
["ln-text","ln-page","ln-book"].forEach(id=>$(id).addEventListener("input",()=>{dirty=true;noteStatus("لم تحفظ بعد.","Not saved yet.")}));
$("ln-form").onsubmit=async e=>{
  e.preventDefault();if(!uid||busy)return;const text=$("ln-text").value.trim(),bid=$("ln-book").value,p=Number($("ln-page").value);if(!text||text.length>5000||!byId.has(bid)||!Number.isInteger(p)||p<1||p>99999)return;
  if(!navigator.onLine){noteStatus("لا يوجد اتصال؛ لم تُحفظ الملاحظة. أعد المحاولة عند الاتصال.","Offline; note not saved. Retry when connected.");return}
  const g=authGeneration,id=editing||"bk-"+Array.from(crypto.getRandomValues(new Uint8Array(8)),x=>x.toString(16).padStart(2,"0")).join("");busy=true;$("ln-save").disabled=true;noteStatus("جارٍ الحفظ…","Saving…");
  try{const ref=noteCollection().doc(id);await ref.set({kind:"library",book:bid,page:p,text,updated:firebase.firestore.FieldValue.serverTimestamp()});if(g!==authGeneration)return;resetForm(bid,p);noteStatus("✓ حُفظت الملاحظة في حسابك.","✓ Note saved to your account.")}
  catch(_){if(g===authGeneration)noteStatus("لم يُؤكد الحفظ. أعد المحاولة.","Save not confirmed. Please retry.")}
  finally{if(g===authGeneration){busy=false;$("ln-save").disabled=false}}
};
new MutationObserver(()=>{if(D.open){labels();accountView();drawNotes()}}).observe(root,{attributes:true,attributeFilter:["data-lang"]});
const hash=()=>{if(location.hash==="#notebook"){openNotes()}else if(/^#book-b[0-9]{3}$/.test(location.hash)){openBook(location.hash.slice(6))}};
window.addEventListener("hashchange",hash);hash();
})();

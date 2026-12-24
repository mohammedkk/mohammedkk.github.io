/* EE Hub: in-page PDF reader and private notebook. Hosted open books and notes also work with no internet (library-store.js). */
(()=>{
'use strict';
const books=[{"id":"b001","title":"Lessons in Electric Circuits, Vol. IV – Digital","pdf":"https://www.ibiblio.org/kuphaldt/electricCircuits/Digital/DIGI.pdf","status":"verified"},{"id":"b002","title":"Digital Electronics 1 – Laboratory Manual","pdf":"https://www2.mvcc.edu/users/faculty/jfiore/Resources/DigitalElectronics1LaboratoryManual.pdf","status":"verified"},{"id":"b003","title":"Lessons in Electric Circuits, Vol. I – DC","pdf":"https://www.ibiblio.org/kuphaldt/electricCircuits/DC/DC.pdf","status":"verified"},{"id":"b004","title":"Lessons in Electric Circuits, Vol. II – AC","pdf":"https://www.ibiblio.org/kuphaldt/electricCircuits/AC/AC.pdf","status":"verified"},{"id":"b005","title":"DC Electrical Circuit Analysis: A Practical Approach","pdf":"https://www2.mvcc.edu/users/faculty/jfiore/books/DCElectricalCircuitAnalysis.pdf","status":"verified"},{"id":"b006","title":"AC Electrical Circuit Analysis: A Practical Approach","pdf":"https://www.jimfiore.org/books/ACElectricalCircuitAnalysis.pdf","status":"verified"},{"id":"b007","title":"Laboratory Manual for DC Electrical Circuit Analysis","pdf":"https://www2.mvcc.edu/users/faculty/jfiore/books/LaboratoryManualForDCElectricalCircuits.pdf","status":"verified"},{"id":"b008","title":"Laboratory Manual for AC Electrical Circuit Analysis","pdf":"https://www2.mvcc.edu/users/faculty/jfiore/books/LaboratoryManualForACElectricalCircuits.pdf","status":"verified"},{"id":"b009","title":"University Physics, Volume 2 (electricity and magnetism)","pdf":"https://assets.openstax.org/oscms-prodcms/media/documents/university-physics-volume-2_-_WEB.pdf","status":"candidate"},{"id":"b010","title":"University Physics, Volume 3 (modern physics, solids and semiconductors)","pdf":"","status":"pending"},{"id":"b011","title":"Lessons in Electric Circuits, Vol. III – Semiconductors","pdf":"https://www.ibiblio.org/kuphaldt/electricCircuits/Semi/SEMI.pdf","status":"verified"},{"id":"b012","title":"Think Python (2nd ed.)","pdf":"https://greenteapress.com/thinkpython2/thinkpython2.pdf","status":"verified"},{"id":"b013","title":"Laboratory Manual for Computer Programming with Python, Multisim & TINA","pdf":"https://www.jimfiore.org/books/LaboratoryManualForComputerProgramming.pdf","status":"verified"},{"id":"b014","title":"Calculus, Volume 1","pdf":"https://assets.openstax.org/oscms-prodcms/media/documents/CalculusVolume1-OP.pdf","status":"candidate"},{"id":"b015","title":"Calculus, Volume 2","pdf":"https://assets.openstax.org/oscms-prodcms/media/documents/Calculus_Volume_2_-_WEB.pdf","status":"candidate"},{"id":"b016","title":"Calculus, Volume 3 (multivariable and vector calculus)","pdf":"","status":"pending"},{"id":"b017","title":"Notes on Diffy Qs: Differential Equations for Engineers","pdf":"https://www.jirka.org/diffyqs/diffyqs.pdf","status":"verified"},{"id":"b018","title":"Linear Algebra","pdf":"","status":"pending"},{"id":"b019","title":"Electromagnetics, Vol. 1","pdf":"https://vtechworks.lib.vt.edu/server/api/core/bitstreams/d275ff31-6bf9-48a8-8145-14cd9197f853/content","status":"verified"},{"id":"b020","title":"Electromagnetics, Vol. 2","pdf":"https://vtechworks.lib.vt.edu/server/api/core/bitstreams/0a2690e9-be2c-4b50-802d-c74d6e77560f/content","status":"verified"},{"id":"b021","title":"Circuits and Electronics (MIT 6.002, lecture notes and problems)","pdf":"","status":"pending"},{"id":"b022","title":"Semiconductor Devices: Theory and Application","pdf":"https://www2.mvcc.edu/users/faculty/jfiore/books/SemiconductorDevices.pdf","status":"verified"},{"id":"b023","title":"Operational Amplifiers & Linear Integrated Circuits (3rd ed.)","pdf":"","status":"pending"},{"id":"b024","title":"Introduction to Electric Power Systems (power systems and electric machines)","pdf":"https://ocw.mit.edu/courses/6-061-introduction-to-electric-power-systems-spring-2011/6_061_s11_textbook.pdf","status":"verified"},{"id":"b025","title":"Computer Organization with MIPS","pdf":"","status":"pending"},{"id":"b026","title":"Dive into Systems","pdf":"","status":"pending"},{"id":"b027","title":"Embedded Controllers Using C and Arduino (2nd ed.)","pdf":"https://www2.mvcc.edu/users/faculty/jfiore/books/EmbeddedControllers.pdf","status":"verified"},{"id":"b028","title":"Lessons in Industrial Instrumentation (includes PLC programming)","pdf":"https://www.ibiblio.org/kuphaldt/socratic/sinst/book/liii_2v26.pdf","status":"candidate"},{"id":"b029","title":"Introduction to Communication Systems","pdf":"","status":"pending"},{"id":"b030","title":"Electromagnetic Waves and Antennas","pdf":"https://eceweb1.rutgers.edu/~orfanidi/ewa/ewa-2up.pdf","status":"candidate"},{"id":"b031","title":"Power Electronics: Devices, Drivers, Applications, and Passive Components","pdf":"","status":"pending"},{"id":"b032","title":"Computer Networks: A Systems Approach","pdf":"","status":"pending"},{"id":"b033","title":"Feedback Systems: An Introduction for Scientists and Engineers (2nd ed.)","pdf":"https://www.cds.caltech.edu/~murray/books/AM08/pdf/fbs-public_24Jul2020.pdf","status":"candidate"}];

// Books kept on this site (window.LIB_HOSTED, written by scripts/build_pages.py): same id when the title is already listed
for(const h of window.LIB_HOSTED||[]){const b=books.find(x=>x.title===h.title);if(b)Object.assign(b,{pdf:h.pdf,bytes:h.bytes,hosted:true});else books.push({id:h.id,title:h.title,pdf:h.pdf,bytes:h.bytes,hosted:true})}
books.unshift({id:"general",title:document.documentElement.dataset.lang==="en"?"General notebook (no book)":"دفتر عام (بلا مرجع)",pdf:""});
const TYPES={note:["📝 ملاحظة","📝 Note"],summary:["📋 ملخص","📋 Summary"],formula:["∑ قانون","∑ Formula"],question:["❓ سؤال للمراجعة","❓ Question to review"],todo:["✅ واجب","✅ To do"]};
const byId=new Map(books.map(b=>[b.id,b]));for(const h of window.LIB_HOSTED||[]){const b=books.find(x=>x.pdf===h.pdf);if(b&&!byId.has(h.id))byId.set(h.id,b)}const root=document.documentElement, L=(ar,en)=>root.dataset.lang==="en"?en:ar;
const D=document.createElement("dialog");D.id="lib-dialog";D.setAttribute("aria-labelledby","lib-title");
D.innerHTML='<div class="lib-header"><h2 id="lib-title"></h2><button id="lr-mode" type="button">📝</button><button id="lr-close" type="button">✕</button></div><div class="lib-body" id="lr-body"><section class="lib-pane" id="lr-reader"><div class="lib-tools" id="lr-tools"><button id="lr-prev" type="button" aria-label="Previous page">◀</button><input id="lr-page" class="lib-page" type="number" min="1" value="1" aria-label="PDF page"><span id="lr-count"></span><button id="lr-next" type="button" aria-label="Next page">▶</button><button id="lr-minus" type="button" aria-label="Zoom out">−</button><button id="lr-plus" type="button" aria-label="Zoom in">+</button><select id="lr-toc" hidden></select><button id="lr-save" type="button" hidden></button><button id="lr-retry" type="button"></button></div><div id="lr-inktools" class="lib-inktools" hidden><button id="ink-hand" type="button" aria-pressed="true">✋</button><button id="ink-pen" type="button" aria-pressed="false">✎</button><button id="ink-highlight" type="button" aria-pressed="false">▰</button><button id="ink-underline" type="button" aria-pressed="false">_</button><button id="ink-eraser" type="button" aria-pressed="false">⌫</button><input id="lr-ink-color" aria-label="Ink color" type="color" value="#1976d2"><input id="lr-width" aria-label="Pen thickness" type="range" min="1" max="12" value="3"><button id="ink-undo" type="button">↶</button><button id="ink-redo" type="button">↷</button><button id="ink-bookmark" type="button" aria-pressed="false">☆</button></div><div id="lr-ink-status" role="status" aria-live="polite"></div><div class="lib-msg" id="lr-state" role="status" aria-live="polite"></div><div class="lib-view" id="lr-view"><div class="lib-sheet" id="lr-sheet"><canvas id="lr-canvas" hidden></canvas><canvas id="lr-ink" hidden aria-label="Annotation layer"></canvas></div></div><p class="note" id="lr-caption"></p></section><section class="lib-pane" id="lr-notes"><h3 id="ln-head"></h3><p class="note" id="ln-account"></p><div id="ln-login"></div><form id="ln-form" hidden><label class="lib-field"><span id="ln-book-label"></span><select id="ln-book" required></select></label><div class="lib-tools"><label class="lib-field"><span id="ln-page-label"></span><input id="ln-page" type="number" class="lib-page" min="1" max="99999" required value="1"></label><button type="button" id="ln-current"></button><label class="lib-field"><span id="ln-type-label"></span><select id="ln-type"></select></label></div><label class="lib-field"><span id="ln-text-label"></span><textarea id="ln-text" maxlength="5000" required></textarea></label><div class="lib-tools"><button class="lib-primary" id="ln-save" type="submit"></button><button id="ln-new" type="button"></button></div></form><div id="ln-sync" class="lib-msg" role="status" aria-live="polite"></div><div id="ln-status" class="lib-msg" role="status" aria-live="polite"></div><div id="ln-list-wrap" hidden><div class="lib-note-list-head"><input id="ln-search" type="search"><select id="ln-tfilter"></select><button id="ln-filter" type="button" aria-pressed="false"></button><button id="ln-export" type="button"></button></div><div class="lib-nlist" id="ln-list"></div></div></section></div>';
document.body.append(D);
const $=id=>document.getElementById(id), set=(id,t)=>{$(id).textContent=t}, btn=(label,fn)=>{let b=document.createElement("button");b.type="button";b.textContent=label;b.addEventListener("click",fn);return b};
for(const b of books){let o=document.createElement("option");o.value=b.id;o.textContent=b.title;$("ln-book").append(o)}
for(const id of ["ln-type","ln-tfilter"]){if(id==="ln-tfilter")$(id).append(new Option("",""));for(const k in TYPES)$(id).append(new Option("",k))}
const mb=b=>Math.max(1,Math.round((b||0)/1048576))+" MB";
const lastPage={get(id){try{return +JSON.parse(localStorage.getItem("eelib-pages")||"{}")[id]||1}catch(_){return 1}},set(id,p){try{const o=JSON.parse(localStorage.getItem("eelib-pages")||"{}");o[id]=p;localStorage.setItem("eelib-pages",JSON.stringify(o))}catch(_){}}};
let mode="notes",book=null,pdf=null,loading=null,renderTask=null,token=0,renderSerial=0,page=1,zoom=1,readerState="",uid=null,user=null,authGeneration=0,unsubscribe=null,records=[],editing=null,dirty=false,filterBook=false,busy=false,loaded=false,listFailed=false,authStarted=false;
const ui=(id,ar,en)=>set(id,L(ar,en));
function labels(){
  inkLabels();
  ui("lib-title",mode==="reader"?(book?.title||"قارئ الكتب"):"سجل ملاحظاتك",mode==="reader"?(book?.title||"Book reader"):"My reading notebook");
  ui("lr-mode",mode==="reader"?"📝 كل ملاحظاتي":"📖 العودة إلى الكتاب",mode==="reader"?"📝 All my notes":"📖 Back to book");
  $("lr-mode").hidden=mode==="notes"&&!book;
  $("lr-close").title=L("إغلاق","Close");
  ui("lr-retry","إعادة المحاولة","Retry");if(book?.hosted)ui("lr-caption","كتاب مفتوح الترخيص محفوظ داخل البوابة. احفظه على جهازك لتقرأه وتكتب عليه بلا إنترنت.","Openly licensed book kept on this site. Save it on your device to read and annotate offline.");else ui("lr-caption","عرض داخل البوابة · أزرار التنزيل والطباعة غير متاحة في هذا القارئ.","In-portal reading · no download or print controls.");
  ui("ln-head","سجل ملاحظاتك","My reading notebook");ui("ln-book-label","المرجع","Reference");ui("ln-page-label","رقم صفحة PDF","PDF page");
  ui("ln-current","الصفحة الحالية","Current page");$("ln-current").hidden=mode!=="reader";ui("ln-text-label","النص (خاص بك وحدك)","Text (private to you)");ui("ln-type-label","النوع","Type");for(const id of ["ln-type","ln-tfilter"])for(const o of $(id).options)o.textContent=o.value?L(...TYPES[o.value]):L("كل الأنواع","All types");$("ln-tfilter").setAttribute("aria-label",L("تصفية حسب النوع","Filter by type"));ui("ln-export","⬇ تصدير","⬇ Export");$("lr-toc").setAttribute("aria-label",L("فهرس الكتاب","Contents"));if($("lr-toc").options[0])$("lr-toc").options[0].textContent=L("📑 الفهرس","📑 Contents");syncView(LIBSTORE.state());saveView();
  ui("ln-save",editing?"حفظ التعديل":"حفظ الملاحظة",editing?"Save changes":"Save note");ui("ln-new","ملاحظة جديدة","New note");
  $("ln-search").placeholder=L("ابحث في ملاحظاتك…","Search your notes…");
  ui("ln-filter",filterBook?"كل المراجع":"هذا المرجع فقط",filterBook?"All references":"This reference only");$("ln-filter").setAttribute("aria-pressed",String(filterBook));$("ln-filter").hidden=!book;
  $("ln-text").placeholder=L("اكتب شرحك أو الفكرة التي تريد تذكرها…","Write the idea you want to remember…");
}
function setMode(m){mode=m;$("lr-body").classList.toggle("notes-only",m==="notes");$("lr-reader").hidden=m==="notes";labels();drawNotes()}
function openDialog(){if(!D.open){D.showModal()}if(!authStarted)startAuth();accountView();subscribeNotes();bookmarkStart();labels();drawNotes()}
function safeChange(){return !dirty||confirm(L("لديك ملاحظة غير محفوظة. هل تريد تركها؟","You have an unsaved note. Discard it?"))}
function resetForm(b=book?.id||$("ln-book").value,p=1){editing=null;dirty=false;$("ln-book").value=byId.has(b)?b:"general";$("ln-page").value=p;$("ln-text").value="";$("ln-type").value="note";labels()}
function readerControls(){let ok=!!pdf;$("lr-prev").disabled=!ok||page<=1;$("lr-next").disabled=!ok||page>=pdf.numPages;$("lr-page").disabled=!ok;$("lr-minus").disabled=!ok||zoom<=.65;$("lr-plus").disabled=!ok||zoom>=3.5;$("lr-page").value=page;set("lr-count",ok?"/ "+pdf.numPages:"");$("lr-retry").hidden=readerState!=="error"}
function clearPdf(){inkReset();token++;renderSerial++;if(renderTask){try{renderTask.cancel()}catch(_){}renderTask=null}if(loading){try{Promise.resolve(loading.destroy()).catch(()=>{})}catch(_){}loading=null}pdf=null;$("lr-toc").hidden=true;$("lr-toc").replaceChildren();let c=$("lr-canvas");c.hidden=true;c.width=c.height=1;readerControls()}
let pdfLib=null;
async function startReader(){
  if(inkPending||(!book?.pdf&&!book?.protected))return;clearPdf();let t=token;page=Math.max(1,page);readerState="loading";book.hosted||book.protected?ui("lr-state","جارٍ فتح الكتاب…","Opening the book…"):ui("lr-state","جارٍ فتح PDF من المصدر الرسمي…","Opening PDF from the official source…");readerControls();
  try{
    if(book.protected){await loadProtected(t);return}
    pdfLib=pdfLib||import("/assets/pdfjs/pdf.min.mjs").catch(e=>{pdfLib=null;throw e});
    const lib=await pdfLib;if(t!==token)return;
    lib.GlobalWorkerOptions.workerSrc="/assets/pdfjs/pdf.worker.min.mjs";
    const saved=book.hosted?await LIBSTORE.bookGet(book.pdf):null;if(t!==token)return;if(book.hosted&&!saved&&!navigator.onLine)throw Error("offline");
    let bytes=saved;if(book.hosted&&book.aad){if(!bytes){const r=await fetch(book.pdf,{cache:"no-cache"});if(!r.ok)throw Error("fetch");bytes=await r.arrayBuffer()}if(t!==token)return;
      const key=await libKey();if(t!==token)return;const b=new Uint8Array(bytes);bytes=await crypto.subtle.decrypt({name:"AES-GCM",iv:b.slice(0,12),additionalData:new TextEncoder().encode(book.aad)},key,b.slice(12));if(t!==token)return}
    loading=lib.getDocument({...(bytes?{data:bytes}:{url:book.pdf}),standardFontDataUrl:"/assets/pdfjs/standard_fonts/",withCredentials:false,isEvalSupported:false,enableXfa:false,stopAtErrors:true});
    const doc=await loading.promise;if(t!==token)return;pdf=doc;page=Math.min(page,doc.numPages);readerState="ready";await drawPage();readToc(doc,t);
    document.querySelectorAll('[data-book-status="'+book.id+'"]').forEach(e=>{e.dataset.ready="yes";e.textContent=L("تم فتح PDF","PDF opened")});
  }catch(e){if(t!==token)return;pdf=null;readerState="error";if(book?.hosted&&e?.code==="lib-signin"){ui("lr-state","كتب المكتبة تُقرأ داخل البوابة فقط: سجّل الدخول بحسابك المعتمد (طالب أو أستاذ) في البوابة ولوحة الامتحانات بنفس البريد، ثم أعد المحاولة.","Library books are read inside the portal only: sign in with your approved account (student or teacher), then retry.");readerControls();return}
  if(book?.hosted&&e?.code==="lib-denied"){ui("lr-state","كتب المكتبة متاحة للطلاب والأساتذة المعتمدين فقط. اطلب الانضمام من «صفحتي».","Library books are for approved students and teachers only. Ask to join from My page.");readerControls();return}
  if(book?.hosted){navigator.onLine?ui("lr-state","تعذّر فتح الكتاب. أعد المحاولة.","Could not open the book. Retry."):ui("lr-state","لا يوجد إنترنت، وهذا الكتاب غير محفوظ على جهازك. افتحه مرة مع الإنترنت واضغط «احفظ على الجهاز».","No internet, and this book is not saved on your device. Open it once online and press “Save on device”.");readerControls();return}document.querySelectorAll('[data-book-status="'+book.id+'"]').forEach(e=>{e.dataset.ready="no";e.textContent=L("تعذّر الفتح داخل المكتبة","In-library opening failed")});if(book?.protected){ui("lr-state","المرجع المحمي يحتاج حساباً معتمداً ومفتاحاً مفعّلاً. سجّل الدخول إلى حساب الامتحانات بنفس البريد من صفحتي ثم أعد المحاولة.","Protected reference requires an approved account and activated key. Sign into the exam account from My page with the same email, then retry.");readerControls();return}ui("lr-state","تعذر عرض PDF داخل البوابة الآن. قد يكون الرابط متوقفاً أو يمنع خادم الناشر القراءة داخل الموقع. لم يتم تحويلك إلى موقع آخر.","The PDF could not be displayed in the portal. The publisher may block cross-origin reading, or the link may be unavailable. You were not redirected.");readerControls()}
}
async function drawPage(){
  if(!pdf)return;inkReset();const t=token,serial=++renderSerial;const doc=pdf,p=page;
  if(renderTask){try{renderTask.cancel();await renderTask.promise.catch(()=>{})}catch(_){}renderTask=null}
  if(t!==token||serial!==renderSerial)return;
  try{
    if(doc.protected){await renderProtected(t,serial,doc,p);return}
    const pg=await doc.getPage(p);if(t!==token||serial!==renderSerial)return;
    const c=$("lr-canvas"),base=pg.getViewport({scale:1}),vw=$("lr-view").clientWidth,width=D.classList.contains("lr-full")?Math.max(220,Math.min(vw-(vw<700?8:76),($("lr-view").clientHeight-6)*base.width/base.height,1100)):Math.max(220,vw-18),scale=Math.min(2.5,width/base.width)*zoom;
    const v=pg.getViewport({scale:scale*Math.min(devicePixelRatio||1,2)});c.width=Math.round(v.width);c.height=Math.round(v.height);c.style.width=Math.round(v.width/Math.min(devicePixelRatio||1,2))+"px";c.style.height="auto";c.hidden=false;
    renderTask=pg.render({canvasContext:c.getContext("2d",{alpha:false}),viewport:v});await renderTask.promise;if(t!==token||serial!==renderSerial)return;
    ui("lr-state","الصفحة "+p+" من "+doc.numPages,"Page "+p+" of "+doc.numPages);readerControls();inkOpen();lastPage.set(book.id,p);dispatchEvent(new CustomEvent("mhk-reading",{detail:{book:book.id,title:book.title,page:p,pages:doc.numPages}}));if(!editing&&!dirty&&!$("ln-text").value){$("ln-book").value=book.id;$("ln-page").value=p}
  }catch(e){if(t!==token||serial!==renderSerial||e.name==="RenderingCancelledException")return;readerState="error";ui("lr-state","تعذر رسم الصفحة. أعد المحاولة.","Unable to render the page. Retry.");readerControls()}
}
function openBook(id,p=0){p=p||lastPage.get(id);
  let b=byId.get(id);if(!b||(!b.pdf&&!b.protected))return;if(inkPending||!safeChange())return;book=b;page=Math.max(1,Number(p)||1);zoom=1;resetForm(id,page);filterBook=true;setMode("reader");openDialog();startReader()
}
function openNotes(){if(!safeChange())return;filterBook=false;setMode("notes");openDialog()}
function close(){if(inkPending){inkMessage("انتظر تأكيد حفظ التأشيرات.","Wait for annotations to sync.");return}if(busy){noteStatus("انتظر تأكيد الحفظ أولاً.","Wait for save confirmation.");return}if(!safeChange())return;D.close()}
D.addEventListener("cancel",e=>{e.preventDefault();close()});D.addEventListener("close",()=>{clearPdf();resetForm();records=[];loaded=false;drawNotes();if(unsubscribe){unsubscribe();unsubscribe=null}if(location.hash==="#notebook")history.replaceState(null,"",location.pathname+location.search)});
$("lr-close").onclick=close;$("lr-mode").onclick=()=>{if(mode==="reader"){filterBook=false;setMode("notes")}else{setMode("reader");if(!pdf)startReader();else drawPage()}};
$("lr-prev").onclick=()=>{if(!inkPending&&page>1){page--;drawPage();readerControls()}};$("lr-next").onclick=()=>{if(!inkPending&&pdf&&page<pdf.numPages){page++;drawPage();readerControls()}};
$("lr-page").onchange=()=>{if(pdf&&!inkPending){page=Math.min(pdf.numPages,Math.max(1,parseInt($("lr-page").value)||1));drawPage();readerControls()}};
$("lr-minus").onclick=()=>{if(inkPending)return;zoom=Math.max(.65,zoom-.15);drawPage();readerControls()};$("lr-plus").onclick=()=>{if(inkPending)return;zoom=Math.min(3.5,zoom+.25);drawPage();readerControls()};$("lr-retry").onclick=startReader;
$("lr-view").addEventListener("contextmenu",e=>e.preventDefault());
D.addEventListener("keydown",e=>{if(mode==="reader"&&(e.ctrlKey||e.metaKey)&&["s","p"].includes(e.key.toLowerCase()))e.preventDefault()});
$("lib-notes").onclick=openNotes;document.querySelectorAll("button.lib-read[data-title]").forEach(el=>{
  const b=books.find(x=>x.title===el.dataset.title);
  const status=document.createElement("span");status.className="lib-status";status.setAttribute("role","status");el.after(status);
  if(!b||!b.pdf){el.disabled=true;el.title=L("نسخة PDF غير متاحة بعد داخل المكتبة","In-portal PDF not available yet");status.textContent=el.title;return}
  el.dataset.book=b.id;status.dataset.bookStatus=b.id;status.textContent=L("فتح داخل المكتبة","Read inside library");el.onclick=()=>openBook(b.id);if(b.hosted)hostedRow(b,status);
});

// a hosted book's row: its size, and keep / remove the copy on this device
async function hostedRow(b,status){
  const paint=async()=>{const has=await LIBSTORE.bookHas(b.pdf);const tx=has?L("✅ محفوظ على جهازك، يعمل بلا إنترنت","✅ On your device, works offline"):L("📥 PDF داخل الموقع · ","📥 PDF on this site · ")+mb(b.bytes);document.querySelectorAll('[data-book-status="'+b.id+'"]').forEach(e=>{e.textContent=tx})};
  if(b.paint)return;b.paint=paint;clearTimeout(hostedRow.t);(hostedRow.q=hostedRow.q||[]).push(paint);hostedRow.t=setTimeout(async()=>{for(const f of hostedRow.q)await f()},0);
}
async function saveView(){const b=$("lr-save");if(!book?.hosted||!LIBSTORE.canSave()){b.hidden=true;return}const id=book.id,has=await LIBSTORE.bookHas(book.pdf);if(book?.id!==id||b.dataset.busy)return;b.hidden=false;b.dataset.has=has?"1":"";b.textContent=has?L("🗑 احذفه من الجهاز","🗑 Remove from device"):L("💾 احفظ على الجهاز","💾 Save on device")+" ("+mb(book.bytes)+")"}
$("lr-save").onclick=async()=>{const b=$("lr-save"),k=book;if(!k?.hosted||b.dataset.busy)return;b.dataset.busy="1";b.disabled=true;
  try{if(b.dataset.has)await LIBSTORE.bookDrop(k.pdf);else await LIBSTORE.bookSave(k.pdf,p=>{b.textContent="💾 "+(p==null?"…":p+"%")})}
  catch(_){ui("lr-state","لم يكتمل الحفظ على الجهاز. تحقق من الإنترنت ومساحة الجهاز.","Not saved on the device. Check the connection and free space.")}
  finally{delete b.dataset.busy;b.disabled=false;saveView();if(k.paint)k.paint()}};
// contents list from the PDF's own outline (two levels)
async function readToc(doc,t){
  try{const o=await doc.getOutline();if(t!==token||!o?.length)return;const sel=$("lr-toc");sel.replaceChildren(new Option(L("📑 الفهرس","📑 Contents"),""));
    for(const a of o)for(const [x,lv] of [[a,0],...(a.items||[]).map(y=>[y,1])]){let d=x.dest;if(typeof d==="string")d=await doc.getDestination(d);if(t!==token)return;if(!Array.isArray(d))continue;let n;try{n=typeof d[0]==="number"?d[0]:await doc.getPageIndex(d[0])}catch(_){continue}if(t!==token)return;sel.append(new Option("\u00a0\u00a0".repeat(lv*2)+x.title+" · "+(n+1),n+1))}
    sel.hidden=sel.options.length<2;
  }catch(_){}
}
$("lr-toc").onchange=e=>{const n=+e.target.value;e.target.value="";if(n&&pdf&&!inkPending){page=n;drawPage();readerControls()}};
function syncView(s){const e=$("ln-sync");if(!uid){e.textContent="";return}
  e.textContent=s.error?L("⚠️ رفض الحساب آخر مزامنة. كتابتك محفوظة على هذا الجهاز.","⚠️ The account refused the last sync. Your work is kept on this device."):s.pending?(navigator.onLine?L("🔄 جارٍ الإرسال إلى حسابك: ","🔄 Sending to your account: "):L("📴 محفوظ على هذا الجهاز، ويُرسل إلى حسابك عند عودة الإنترنت: ","📴 Kept on this device; sent to your account when the internet returns: "))+s.pending:navigator.onLine?L("☁️ كل كتابتك محفوظة في حسابك.","☁️ Everything is saved in your account."):L("📴 بلا إنترنت: اكتب كالمعتاد.","📴 Offline: write as usual.")}
LIBSTORE.onState(syncView);for(const ev of ["online","offline"])addEventListener(ev,()=>syncView(LIBSTORE.state()));
addEventListener("beforeunload",e=>{if(dirty&&D.open){e.preventDefault();e.returnValue=""}});
$("ln-export").onclick=()=>{if(!records.length)return;
  const out=[L("ملاحظاتي – بوابة الهندسة الكهربائية","My notes – Electrical Engineering Hub"),new Date().toLocaleDateString("en-GB"),""];
  const by=new Map();for(const n of records)(by.get(n.book)||by.set(n.book,[]).get(n.book)).push(n);
  for(const [b,ns] of by){out.push("== "+byId.get(b).title+" ==","");for(const n of ns.sort((a,c)=>a.page-c.page))out.push("["+L(...(TYPES[n.ntype]||TYPES.note)).replace(/^\S+\s/,"")+(b==="general"?"":" · "+L("صفحة ","Page ")+n.page)+"]",n.text,"")}
  const a=document.createElement("a");a.href=URL.createObjectURL(new Blob(["\ufeff"+out.join("\r\n")],{type:"text/plain;charset=utf-8"}));a.download="my-notes.txt";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)};

function eligible(u){return !!u&&!window.MHKV&&!!u.email&&(u.emailVerified||u.providerData.some(p=>p.providerId==="google.com"))}
function noteCollection(){if(!uid||!user||firebase.auth().currentUser?.uid!==uid||window.MHKV)throw Error("account changed");return LIBSTORE.notes(uid,firebase.firestore().collection("users").doc(uid).collection("notes"))}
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
    records=s.docs.map(d=>({id:d.id,...d.data()})).filter(n=>/^bk-[a-f0-9]{16}$/.test(n.id)&&byId.has(n.book)&&Number.isInteger(n.page)&&typeof n.text==="string");records.sort((a,b)=>(b.updated?.seconds||0)-(a.updated?.seconds||0));loaded=true;listFailed=false;drawNotes();if(!busy&&!dirty)noteStatus(s.metadata.fromCache?"آخر عرض في الذاكرة؛ اتصل للمزامنة.":"",s.metadata.fromCache?"Last in-memory view; reconnect to sync.":"");
  },()=>{if(g!==authGeneration)return;records=[];loaded=false;listFailed=true;drawNotes();noteStatus("تعذر جلب الملاحظات؛ تحقق من الاتصال وصلاحية الحساب.","Could not load notes; check connection and account permission.")})}catch(_){noteStatus("تعذر ربط سجل الملاحظات.","Could not connect the notebook.")}
}
function clearAccount(u){
  bookmarkStop();inkReset();if(book?.protected&&pdf&&user?.uid!==u?.uid)clearPdf();
  authGeneration++;if(unsubscribe){unsubscribe();unsubscribe=null}user=u;uid=eligible(u)?u.uid:null;if(!window.MHKV)LIBSTORE.leave(uid);records=[];loaded=false;listFailed=false;busy=false;$("ln-search").value="";resetForm(book?.id||"general",page);$("ln-save").disabled=false;accountView();drawNotes();noteStatus("","");subscribeNotes();bookmarkStart();if(pdf&&D.open)inkOpen()
}
function startAuth(){authStarted=true;if(!window.firebase||!firebase.auth||!firebase.firestore){accountView();noteStatus("خدمة الحساب غير متاحة.","Account service is unavailable.");return}
  firebase.auth().onAuthStateChanged(u=>clearAccount(u),()=>clearAccount(null));}
function drawNotes(){
  if(!D.open)return;labels();let el=$("ln-list");el.replaceChildren();if(!uid||!loaded)return;
  const q=$("ln-search").value.trim().toLowerCase();const tf=$("ln-tfilter").value;let items=records.filter(n=>(!tf||(n.ntype||"note")===tf)&&(!filterBook||!book||n.book===book.id)&&(!q||((byId.get(n.book)?.title||"")+" "+n.page+" "+n.text).toLowerCase().includes(q)));
  if(!items.length){let p=document.createElement("p");p.className="note";p.textContent=L("لا توجد ملاحظات مطابقة.","No matching notes.");el.append(p);return}
  items.forEach(n=>{const row=document.createElement("article");row.className="lib-note";let h=document.createElement("b");h.textContent=L(...(TYPES[n.ntype]||TYPES.note))+" · "+byId.get(n.book).title+(n.book==="general"?"":" — "+L("صفحة ","Page ")+n.page);let p=document.createElement("p");p.textContent=n.text;row.append(h,p);
    if(byId.get(n.book).pdf||byId.get(n.book).protected)row.append(btn(L("افتح الصفحة","Open page"),()=>openBook(n.book,n.page)));
    row.append(btn(L("تعديل","Edit"),()=>{if(!safeChange())return;editing=n.id;dirty=false;$("ln-book").value=n.book;$("ln-page").value=n.page;$("ln-text").value=n.text;$("ln-type").value=TYPES[n.ntype]?n.ntype:"note";labels();$("ln-text").focus()}),btn(L("حذف","Delete"),async()=>{if(!confirm(L("حذف هذه الملاحظة؟","Delete this note?")))return;let g=authGeneration;try{await noteCollection().doc(n.id).delete();if(g===authGeneration){if(editing===n.id)resetForm();noteStatus("حذفت الملاحظة.","Note deleted.")}}catch(_){if(g===authGeneration)noteStatus("لم تُحذف. تحقق من الاتصال.","Not deleted. Check connection.")}}));el.append(row)
  })
}
$("ln-current").onclick=()=>{if(book){$("ln-book").value=book.id;$("ln-page").value=page;dirty=true}};
$("ln-new").onclick=()=>{if(safeChange())resetForm(book?.id||$("ln-book").value,page)};
$("ln-search").oninput=drawNotes;$("ln-tfilter").onchange=drawNotes;$("ln-filter").onclick=()=>{filterBook=!filterBook;drawNotes()};
["ln-text","ln-page","ln-book","ln-type"].forEach(id=>$(id).addEventListener("input",()=>{dirty=true;noteStatus("لم تحفظ بعد.","Not saved yet.")}));
$("ln-form").onsubmit=async e=>{
  e.preventDefault();if(!uid||busy)return;const text=$("ln-text").value.trim(),bid=$("ln-book").value,p=Number($("ln-page").value);if(!text||text.length>5000||!byId.has(bid)||!Number.isInteger(p)||p<1||p>99999)return;
  const g=authGeneration,id=editing||"bk-"+Array.from(crypto.getRandomValues(new Uint8Array(8)),x=>x.toString(16).padStart(2,"0")).join("");busy=true;$("ln-save").disabled=true;noteStatus("جارٍ الحفظ…","Saving…");
  try{const ref=noteCollection().doc(id);await ref.set({kind:"library",book:bid,page:p,text,ntype:TYPES[$("ln-type").value]?$("ln-type").value:"note",updated:firebase.firestore.FieldValue.serverTimestamp()});if(g!==authGeneration)return;resetForm(bid,p);noteStatus("✓ حُفظت الملاحظة.","✓ Note saved.")}
  catch(_){if(g===authGeneration)noteStatus("لم يُؤكد الحفظ. أعد المحاولة.","Save not confirmed. Please retry.")}
  finally{if(g===authGeneration){busy=false;$("ln-save").disabled=false}}
};
new MutationObserver(()=>{if(D.open){labels();accountView();drawNotes()}}).observe(root,{attributes:true,attributeFilter:["data-lang"]});
// Per-account, per-page layer. The original document is never modified.
// Each stroke is its own bounded document; a second device can add strokes without overwriting a page.
let inkMode="hand",inkOff=null,inkReady=false,inkState=new Map(),inkStroke=null,inkEpoch=0,inkPending=0,inkUndo=[],inkRedo=[],inkBookmark=null,bookmarkOff=null;
const inkCanvas=$("lr-ink"), inkCtx=inkCanvas.getContext("2d"), inkTools=$("lr-inktools");
const rid=()=>Array.from(crypto.getRandomValues(new Uint8Array(8)),x=>x.toString(16).padStart(2,"0")).join("");
const inkMessage=(ar,en)=>ui("lr-ink-status",ar,en);
function inkLabels(){
 const labels={hand:["✋ تمرير","✋ Pan"],pen:["✎ قلم","✎ Pen"],highlight:["▰ تظليل","▰ Highlight"],underline:["＿ تسطير","＿ Underline"],eraser:["⌫ ممحاة","⌫ Eraser"],undo:["↶ تراجع","↶ Undo"],redo:["↷ إعادة","↷ Redo"],bookmark:[inkBookmark?"★ محفوظة":"☆ علامة",inkBookmark?"★ Bookmarked":"☆ Bookmark"]};
 for(const [k,v] of Object.entries(labels)){const e=$("ink-"+k);if(!e)continue;e.textContent=L(...v);if(["hand","pen","highlight","underline","eraser"].includes(k))e.setAttribute("aria-pressed",String(inkMode===k));}
 $("ink-bookmark").setAttribute("aria-pressed",String(!!inkBookmark));
}
function inkControls(){
 inkTools.hidden=!pdf||$("lr-canvas").hidden;
 const writable=!!uid&&inkReady&&!!pdf;
 for(const k of ["pen","highlight","underline","eraser","bookmark"])$("ink-"+k).disabled=!writable;
 $("ink-undo").disabled=!writable||!inkUndo.length;$("ink-redo").disabled=!writable||!inkRedo.length;
 inkCanvas.classList.toggle("drawing",!!uid&&inkReady&&inkMode!=="hand");inkLabels();
}
function inkReset(){
 inkEpoch++;if(inkOff){inkOff();inkOff=null}inkReady=false;inkState.clear();inkStroke=null;inkUndo=[];inkRedo=[];inkBookmark=null;inkCanvas.hidden=true;inkCanvas.width=inkCanvas.height=1;inkTools.hidden=true;inkMessage("","");
}
function inkOpen(){
 inkReset();if(!pdf||!D.open||$("lr-canvas").hidden)return;
 const c=$("lr-canvas");inkCanvas.width=c.width;inkCanvas.height=c.height;inkCanvas.hidden=false;inkTools.hidden=false;inkControls();
 if(!uid){inkMessage("سجّل دخولك ببريد مؤكد لاستخدام أدوات التأشير الخاصة وحفظها.","Sign in with a verified email for private annotations.");return}
 const g=inkEpoch, key=book.id+":"+page;
 inkMessage("جارٍ جلب تأشيراتك الخاصة…","Loading your private annotations…");
 try{inkOff=noteCollection().where("inkPage","==",key).onSnapshot({includeMetadataChanges:true},snap=>{
   if(g!==inkEpoch)return;if(snap.metadata.fromCache&&!inkReady){inkMessage("بانتظار اتصال آمن بالحساب…","Waiting for account connection…");return}
   inkState=new Map();inkBookmark=null;
   for(const d of snap.docs){const n=d.data();if(n.book!==book.id||n.page!==page)continue;
    if(n.kind==="libraryBookmark"&&/^bm-[a-f0-9]{16}$/.test(d.id)){inkBookmark=d.id;continue}
    if(n.kind!=="libraryInk"||!/^bi-[a-f0-9]{16}$/.test(d.id))continue;
    try{const s=JSON.parse(n.text);if(validInk(s))inkState.set(d.id,{s,n})}catch(_){}
   }
   inkReady=true;inkPaint();inkControls();
   if(!inkPending)inkMessage("✓ تأشيراتك محفوظة.","✓ Your annotations are saved.");
 },()=>{if(g!==inkEpoch)return;inkReady=false;inkState.clear();inkPaint();inkControls();inkMessage("تعذّر جلب التأشيرات. أعد فتح الصفحة.","Annotations unavailable. Reopen the page.")});}
 catch(_){inkMessage("تعذّر الاتصال بالحساب.","Account connection unavailable.")}
}
function validInk(s){return s&&["pen","highlight","underline"].includes(s.m)&&/^#[0-9a-f]{6}$/i.test(s.c)&&Number.isFinite(s.w)&&s.w>=1&&s.w<=12&&Array.isArray(s.p)&&s.p.length>0&&s.p.length<=220&&s.p.every(p=>Array.isArray(p)&&p.length===2&&p.every(v=>Number.isInteger(v)&&v>=0&&v<=10000))}
function paintStroke(s){
 const w=inkCanvas.width,h=inkCanvas.height,pts=s.p,ctx=inkCtx;
 if(!pts.length)return;
 ctx.save();ctx.lineCap="round";ctx.lineJoin="round";ctx.strokeStyle=s.c;ctx.fillStyle=s.c;ctx.globalAlpha=s.m==="highlight"?.28:1;ctx.lineWidth=Math.max(1,w*(s.m==="highlight"?.005:.0015)*s.w);
 const px=p=>p[0]*w/10000,py=p=>p[1]*h/10000;
 ctx.beginPath();ctx.moveTo(px(pts[0]),py(pts[0]));
 if(s.m==="underline"){const last=pts[pts.length-1];ctx.lineTo(px(last),py(pts[0]))}
 else for(const p of pts.slice(1))ctx.lineTo(px(p),py(p));
 if(pts.length===1){ctx.arc(px(pts[0]),py(pts[0]),ctx.lineWidth/2,0,Math.PI*2);ctx.fill()}else ctx.stroke();ctx.restore();
}
function inkPaint(){inkCtx.clearRect(0,0,inkCanvas.width,inkCanvas.height);for(const v of inkState.values())paintStroke(v.s);if(inkStroke&&inkStroke.s)paintStroke(inkStroke.s)}
function pt(e){const r=inkCanvas.getBoundingClientRect();return [Math.round(Math.max(0,Math.min(1,(e.clientX-r.left)/r.width))*10000),Math.round(Math.max(0,Math.min(1,(e.clientY-r.top)/r.height))*10000)]}
function nearSegment(p,a,b){const dx=b[0]-a[0],dy=b[1]-a[1],v=dx*dx+dy*dy;const t=v?Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/v)):0;return Math.hypot(p[0]-a[0]-dx*t,p[1]-a[1]-dy*t)}
function eraseNear(p){let hit=null,min=Infinity;for(const [id,v] of inkState){const ps=v.s.p;const points=v.s.m==="underline"?[ps[0],[ps.at(-1)[0],ps[0][1]]]:ps;for(let i=0;i<points.length;i++){const d=nearSegment(p,points[i],points[Math.max(0,i-1)]);if(d<min){min=d;hit={id,...v}}}}return min<300?hit:null}
async function inkWrite(op,history=true){
 if(!uid||!inkReady)return false;
 const g=inkEpoch, ag=authGeneration;inkPending++;inkControls();
 try{
   const ref=noteCollection().doc(op.id);
   if(op.action==="add")await ref.set({...op.n,updated:firebase.firestore.FieldValue.serverTimestamp()});else await ref.delete();
   if(g===inkEpoch&&ag===authGeneration){if(history){inkUndo.push(op);inkRedo=[]}inkMessage("✓ حُفظت.","✓ Saved.")}
   return g===inkEpoch&&ag===authGeneration;
 }catch(_){if(g===inkEpoch)inkMessage("لم يُؤكد الحفظ. أعد المحاولة.","Save not confirmed. Retry.");return false}
 finally{inkPending--;if(g===inkEpoch)inkControls()}
}
for(const k of ["hand","pen","highlight","underline","eraser"])$("ink-"+k).onclick=()=>{inkMode=k;inkControls()};
let penSeen=false;   // once a stylus is used, a resting palm or finger no longer draws
inkCanvas.addEventListener("pointerdown",e=>{
 if(e.pointerType==="pen")penSeen=true;else if(penSeen&&e.pointerType==="touch")return;
 if(!uid||!inkReady||inkMode==="hand"||!e.isPrimary||e.button!==0)return;e.preventDefault();
 const p=pt(e);if(inkMode==="eraser"){const hit=eraseNear(p);if(hit)inkWrite({id:hit.id,n:hit.n,action:"remove"});return}
 const color=inkMode==="highlight"&&$("lr-ink-color").value==="#1976d2"?"#ffda27":$("lr-ink-color").value;
 inkStroke={pointer:e.pointerId,s:{m:inkMode,c:color,w:Number($("lr-width").value),p:[p]}};inkCanvas.setPointerCapture(e.pointerId);inkPaint()
});
inkCanvas.addEventListener("pointermove",e=>{if(!inkStroke||e.pointerId!==inkStroke.pointer)return;e.preventDefault();const p=pt(e),ps=inkStroke.s.p,last=ps.at(-1);if(Math.hypot(p[0]-last[0],p[1]-last[1])<12)return;if(ps.length<220)ps.push(p);else ps[ps.length-1]=p;inkPaint()});
inkCanvas.addEventListener("pointerup",e=>{if(!inkStroke||e.pointerId!==inkStroke.pointer)return;const s=inkStroke.s;inkStroke=null;inkPaint();const n={kind:"libraryInk",book:book.id,page,inkPage:book.id+":"+page,text:JSON.stringify(s)};if(validInk(s)&&n.text.length<=5000)inkWrite({id:"bi-"+rid(),n,action:"add"})});
inkCanvas.addEventListener("pointercancel",()=>{inkStroke=null;inkPaint()});
const inverse=op=>({...op,action:op.action==="add"?"remove":"add"});
$("ink-undo").onclick=async()=>{const op=inkUndo.at(-1);if(op&&await inkWrite(inverse(op),false)){inkUndo.pop();inkRedo.push(op);inkControls()}};
$("ink-redo").onclick=async()=>{const op=inkRedo.at(-1);if(op&&await inkWrite(op,false)){inkRedo.pop();inkUndo.push(op);inkControls()}};
$("ink-bookmark").onclick=async()=>{const n={kind:"libraryBookmark",book:book.id,page,inkPage:book.id+":"+page,text:"Bookmark"};await inkWrite({id:inkBookmark||"bm-"+rid(),n,action:inkBookmark?"remove":"add"},false)};
const bookmarkList=document.createElement("div");bookmarkList.id="ln-bookmarks";$("ln-list-wrap").prepend(bookmarkList);
function bookmarkStop(){if(bookmarkOff){bookmarkOff();bookmarkOff=null}bookmarkList.replaceChildren()}
function bookmarkStart(){
 bookmarkStop();if(!uid||!D.open)return;const g=authGeneration;
 try{bookmarkOff=noteCollection().where("kind","==","libraryBookmark").onSnapshot({includeMetadataChanges:true},snap=>{
  if(g!==authGeneration||snap.metadata.fromCache)return;bookmarkList.replaceChildren();if(snap.empty)return;
  const h=document.createElement("h4");h.textContent=L("صفحات المراجعة المحفوظة","Bookmarked review pages");bookmarkList.append(h);
  for(const d of snap.docs){const n=d.data(),b=byId.get(n.book);if(b&&Number.isInteger(n.page))bookmarkList.append(btn(b.title+" · "+n.page,()=>openBook(n.book,n.page)))}
 },()=>bookmarkList.replaceChildren())}catch(_){}
}
D.addEventListener("close",bookmarkStop);
// Encrypted manuals: existing exam-project keys and existing authorization rules are reused.
const ub64=s=>Uint8Array.from(atob(s.replace(/-/g,"+").replace(/_/g,"/")+"=".repeat((4-s.length%4)%4)),c=>c.charCodeAt(0));
// The library's books are kept encrypted (mohammedkk.github.io/books/*.bin). Their key is in the exam project's Firestore
// (manualKeys/library), readable only by approved students, teachers and the owner; once read it is kept on this device
// as a key that cannot be exported, so a saved book still opens with no internet.
let libKeyP=null;
const kdb=()=>new Promise((ok,no)=>{const r=indexedDB.open("eelib-key",1);r.onupgradeneeded=()=>r.result.createObjectStore("k");r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
async function kGet(){try{const d=await kdb();return await new Promise(ok=>{const q=d.transaction("k").objectStore("k").get("library");q.onsuccess=()=>ok(q.result||null);q.onerror=()=>ok(null)})}catch(_){return null}}
async function kPut(v){try{const d=await kdb();d.transaction("k","readwrite").objectStore("k").put(v,"library")}catch(_){}}
function libKey(){return libKeyP=libKeyP||(async()=>{
  const ea=window.EXA,u=ea?.auth().currentUser,su=firebase.auth().currentUser,c=await kGet();
  if(c&&(!navigator.onLine||(u&&c.uid===u.uid)))return c.key;
  if(!u||!su||!eligible(su)||u.email.toLowerCase()!==su.email.toLowerCase()){const e=Error("signin");e.code="lib-signin";throw e}
  const d=await ea.firestore().collection("manualKeys").doc("library").get({source:"server"}).catch(()=>null),k=d&&d.data();
  if(!k||!k.k){const e=Error("denied");e.code="lib-denied";throw e}
  const key=await crypto.subtle.importKey("raw",ub64(k.k),"AES-GCM",false,["decrypt"]);kPut({key,uid:u.uid,v:k.v});return key})().catch(e=>{libKeyP=null;throw e})}
if(window.EXA)window.EXA.auth().onAuthStateChanged(u=>{libKeyP=null;if(!u)kPut(null)});
async function loadProtected(t){
 const mid=book.manual, ea=window.EXA, u=ea?.auth().currentUser, su=firebase.auth().currentUser;
 if(!u||!su||!eligible(su)||u.email.toLowerCase()!==su.email.toLowerCase()||window.MHKV)throw Error("Sign in to the approved account");
 const gate=await window.EXAM.examGate(u);if(!gate.ok&&gate.why!=="notapproved")throw Error("Access denied");
 const [meta,kd]=await Promise.all([fetch("/manuals/"+encodeURIComponent(mid)+"/meta.json",{cache:"no-store"}).then(r=>{if(!r.ok)throw Error("not found");return r.json()}),ea.firestore().collection("manualKeys").doc(mid).get({source:"server"})]);
 if(t!==token)return;const k=kd.data();if(!k||k.v!==meta.v||!Array.isArray(meta.pages))throw Error("Not activated");
 const key=await crypto.subtle.importKey("raw",ub64(k.k),"AES-GCM",false,["decrypt"]);
 if(t!==token)return;pdf={protected:true,numPages:meta.pages.length,meta,key,mid,examUid:u.uid,siteUid:su.uid};page=Math.min(page,pdf.numPages);readerState="ready";await drawPage()
}
async function renderProtected(t,serial,doc,p){
 if(window.EXA?.auth().currentUser?.uid!==doc.examUid||firebase.auth().currentUser?.uid!==doc.siteUid){clearPdf();throw Error("Account changed")}
 const url="/manuals/"+encodeURIComponent(doc.mid)+"/p"+String(p).padStart(3,"0")+".bin?v="+encodeURIComponent(doc.meta.v);
 const enc=await fetch(url,{cache:"no-store"}).then(r=>{if(!r.ok)throw Error("Page unavailable");return r.arrayBuffer()});
 const plain=await crypto.subtle.decrypt({name:"AES-GCM",iv:ub64(doc.meta.pages[p-1].iv),additionalData:new TextEncoder().encode(doc.mid)},doc.key,enc);
 const blob=new Blob([plain],{type:"image/webp"});let bmp;try{bmp=await createImageBitmap(blob)}catch(_){const obj=URL.createObjectURL(blob);try{bmp=await new Promise((ok,fail)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=fail;i.src=obj})}finally{URL.revokeObjectURL(obj)}}
 if(t!==token||serial!==renderSerial){bmp.close?.();return}
 const vw=$("lr-view").clientWidth,c=$("lr-canvas"),w=(D.classList.contains("lr-full")?Math.max(220,Math.min(vw-(vw<700?8:76),($("lr-view").clientHeight-6)*bmp.width/bmp.height,1100)):Math.max(220,vw-18))*zoom, h=w*(bmp.height/bmp.width),dpr=Math.min(devicePixelRatio||1,2);c.width=Math.round(w*dpr);c.height=Math.round(h*dpr);c.style.width=Math.round(w)+"px";c.style.height="auto";c.hidden=false;
 const x=c.getContext("2d",{alpha:false});x.drawImage(bmp,0,0,c.width,c.height);bmp.close?.();
 const mark=firebase.auth().currentUser.email+" · "+new Intl.DateTimeFormat("en-GB",{dateStyle:"medium",timeZone:"Asia/Baghdad"}).format(new Date());
 x.save();x.globalAlpha=.16;x.fillStyle="#164d70";x.font="600 "+Math.max(13,Math.round(c.width/38))+"px sans-serif";x.translate(c.width/2,c.height/2);x.rotate(-Math.PI/6);for(let y=-c.height;y<c.height;y+=c.width/4)for(let a=-c.width*2;a<c.width*2;a+=x.measureText(mark).width+c.width/7)x.fillText(mark,a,y);x.restore();
 ui("lr-state","صفحة محمية "+p+" من "+doc.numPages,"Protected page "+p+" of "+doc.numPages);readerControls();inkOpen();dispatchEvent(new CustomEvent("mhk-reading",{detail:{book:book.id,title:book.title,page:p,pages:doc.numPages}}))
}
async function protectedCatalog(){
 const host=$("lib-protected");if(!host)return;
 try{const list=await fetch("/manuals/index.json",{cache:"no-cache"}).then(r=>r.json());for(const m of list){if(!/^[a-zA-Z0-9-]+$/.test(m.id))continue;const b={id:"m-"+m.id,title:L(m.title.ar,m.title.en),protected:true,manual:m.id};byId.set(b.id,b);books.push(b);const o=document.createElement("option");o.value=b.id;o.textContent=b.title;$("ln-book").append(o);let e=btn("🔒 "+b.title,()=>openBook(b.id));e.className="lib-read";host.append(e)}if(D.open){drawNotes();bookmarkStart()}}
 catch(_){host.append(document.createTextNode(L("تعذر تحميل قائمة المراجع المحمية.","Protected catalog unavailable.")))}
}
protectedCatalog();
if(window.EXA)window.EXA.auth().onAuthStateChanged(u=>{if(pdf?.protected&&u?.uid!==pdf.examUid){clearPdf();ui("lr-state","انتهت جلسة القراءة المحمية.","Protected reading session ended.")}});


// ===== Full-screen reading: the page fills the screen, the tools sit in a thin rail that can be dragged to either side,
// folded to a small tab, pinch or ctrl+wheel zooms, a swipe turns the page, and another source opens from the rail.
const RAIL=document.createElement("div");RAIL.id="lr-rail";RAIL.hidden=true;
RAIL.innerHTML='<div class="rl-grip" id="rl-grip" title="⇄"><span></span></div><button id="rl-fold" type="button">⟨</button><div class="rl-body" id="rl-body"><select id="rl-src" aria-label="Source"></select><div class="rl-pg"><button id="rl-prev" type="button">▲</button><b id="rl-num">1</b><button id="rl-next" type="button">▼</button></div><button id="rl-zin" type="button">＋</button><button id="rl-zfit" type="button">⤢</button><button id="rl-zout" type="button">－</button><span class="rl-sep"></span><div id="rl-ink"></div><span class="rl-sep"></span><button id="rl-exit" type="button">⛶</button></div>';
D.append(RAIL);
const FSB=document.createElement("button");FSB.type="button";FSB.id="lr-fs";FSB.textContent="⛶";$("lr-tools").prepend(FSB);
let fs=false,inkHome=null,railSide="right";
const tip=()=>{FSB.title=L("ملء الشاشة","Full screen");$("rl-exit").title=L("الخروج من ملء الشاشة","Exit full screen");$("rl-fold").title=L("طيّ الشريط","Fold the bar");$("rl-prev").title=L("الصفحة السابقة","Previous page");$("rl-next").title=L("الصفحة التالية","Next page");$("rl-zin").title=L("تكبير","Zoom in");$("rl-zout").title=L("تصغير","Zoom out");$("rl-zfit").title=L("على عرض الشاشة","Fit width");$("rl-grip").title=L("اسحب الشريط إلى الجهة الأخرى","Drag the bar to the other side")};
function railSync(){if(!fs)return;$("rl-num").textContent=pdf?page+"/"+pdf.numPages:"…";$("rl-prev").disabled=!pdf||page<=1;$("rl-next").disabled=!pdf||page>=pdf.numPages;
 const sel=$("rl-src");if(sel.options.length!==books.length-1){sel.replaceChildren();for(const b of books){if(!b.pdf&&!b.protected)continue;sel.append(new Option((b.protected?"🔒 ":"")+b.title,b.id))}}sel.value=book?.id||""}
function railPlace(){RAIL.classList.toggle("rl-left",railSide==="left");try{localStorage.setItem("eelib-rail",railSide)}catch(_){}}
try{railSide=localStorage.getItem("eelib-rail")==="left"?"left":"right"}catch(_){}
function fsEnter(){if(fs||mode!=="reader")return;fs=true;D.classList.add("lr-full");RAIL.hidden=false;inkHome=inkTools.parentNode;$("rl-ink").append(inkTools);
 RAIL.classList.toggle("rl-folded",matchMedia("(max-width:600px)").matches&&false);railPlace();tip();railSync();
 try{if(D.requestFullscreen&&!document.fullscreenElement)D.requestFullscreen({navigationUI:"hide"}).catch(()=>{})}catch(_){}
 zoom=1;drawPage()}
function fsExit(){if(!fs)return;fs=false;D.classList.remove("lr-full");RAIL.hidden=true;if(inkHome)inkHome.insertBefore(inkTools,$("lr-ink-status"));
 try{if(document.fullscreenElement)document.exitFullscreen().catch(()=>{})}catch(_){}zoom=1;if(pdf)drawPage()}
FSB.onclick=fsEnter;$("rl-exit").onclick=fsExit;
document.addEventListener("fullscreenchange",()=>{if(!document.fullscreenElement&&fs)fsExit()});
$("rl-fold").onclick=()=>{RAIL.classList.toggle("rl-folded");$("rl-fold").textContent=RAIL.classList.contains("rl-folded")?"⟩":"⟨"};
$("rl-prev").onclick=()=>$("lr-prev").click();$("rl-next").onclick=()=>$("lr-next").click();
$("rl-zin").onclick=()=>$("lr-plus").click();$("rl-zout").onclick=()=>$("lr-minus").click();$("rl-zfit").onclick=()=>{if(!inkPending&&pdf){zoom=1;drawPage();readerControls()}};
$("rl-src").onchange=e=>{const id=e.target.value;if(id&&id!==book?.id){openBook(id);setTimeout(railSync,50)}};
addEventListener("mhk-reading",railSync);
// drag the rail by its grip: it follows the finger, then settles on the nearer side; its height stays where it was left
(()=>{const g=$("rl-grip");let sx=0,sy=0,top0=0,drag=false;
 g.addEventListener("pointerdown",e=>{drag=true;sx=e.clientX;sy=e.clientY;top0=RAIL.offsetTop;g.setPointerCapture(e.pointerId);RAIL.classList.add("rl-drag")});
 g.addEventListener("pointermove",e=>{if(!drag)return;RAIL.style.left=Math.max(0,Math.min(innerWidth-RAIL.offsetWidth,e.clientX-RAIL.offsetWidth/2))+"px";RAIL.style.right="auto";RAIL.style.top=Math.max(4,Math.min(innerHeight-60,top0+e.clientY-sy))+"px"});
 const end=e=>{if(!drag)return;drag=false;RAIL.classList.remove("rl-drag");RAIL.style.left="";RAIL.style.right="";const moved=Math.abs(e.clientX-sx)>8||Math.abs(e.clientY-sy)>8;if(!moved){RAIL.classList.toggle("rl-folded");return}railSide=e.clientX<innerWidth/2?"left":"right";railPlace()};
 g.addEventListener("pointerup",end);g.addEventListener("pointercancel",end)})();
// pinch to zoom (two fingers), ctrl + wheel on a computer, and a sideways swipe to turn the page when the page fits the screen
(()=>{const v=$("lr-view"),sh=$("lr-sheet"),P=new Map();let d0=0,z0=1,sw=null;
 const handOn=()=>!$("ink-hand")||$("ink-hand").getAttribute("aria-pressed")!=="false";
 v.addEventListener("pointerdown",e=>{if(e.pointerType!=="touch")return;P.set(e.pointerId,e);if(P.size===2){const[a,b]=[...P.values()];d0=Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);z0=zoom;sw=null}else if(P.size===1&&handOn())sw={x:e.clientX,y:e.clientY,t:Date.now(),sx:v.scrollLeft}});
 v.addEventListener("pointermove",e=>{if(!P.has(e.pointerId))return;P.set(e.pointerId,e);if(P.size===2&&d0){const[a,b]=[...P.values()];const f=Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)/d0;sh.style.transformOrigin="center top";sh.style.transform="scale("+Math.max(.65/z0,Math.min(3.5/z0,f))+")"}});
 const up=e=>{if(!P.has(e.pointerId))return;const was=P.size;P.delete(e.pointerId);
  if(was===2&&d0){const m=/scale\(([\d.]+)\)/.exec(sh.style.transform);sh.style.transform="";d0=0;if(m&&!inkPending&&pdf){zoom=Math.max(.65,Math.min(3.5,z0*+m[1]));drawPage();readerControls()}return}
  if(sw&&P.size===0&&pdf&&!inkPending){const dx=e.clientX-sw.x,dy=e.clientY-sw.y;if(Date.now()-sw.t<600&&Math.abs(dx)>70&&Math.abs(dx)>2*Math.abs(dy)&&v.scrollWidth<=v.clientWidth+4){(dx<0?$("lr-next"):$("lr-prev")).click()}}sw=null};
 v.addEventListener("pointerup",up);v.addEventListener("pointercancel",up);
 v.addEventListener("wheel",e=>{if(!(e.ctrlKey||e.metaKey)||!pdf||inkPending)return;e.preventDefault();zoom=Math.max(.65,Math.min(3.5,zoom*(e.deltaY<0?1.12:1/1.12)));clearTimeout(v._wz);v._wz=setTimeout(()=>{drawPage();readerControls()},120)},{passive:false});
 D.addEventListener("keydown",e=>{if(mode!=="reader"||!pdf||/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))return;
  if(e.key==="ArrowRight"||e.key==="PageDown"){e.preventDefault();$(root.dir==="rtl"&&e.key==="ArrowRight"?"lr-prev":"lr-next").click()}
  else if(e.key==="ArrowLeft"||e.key==="PageUp"){e.preventDefault();$(root.dir==="rtl"&&e.key==="ArrowLeft"?"lr-next":"lr-prev").click()}
  else if(e.key==="f"&&!e.ctrlKey&&!e.metaKey){fs?fsExit():fsEnter()}})})();
D.addEventListener("close",fsExit);
const hash=()=>{if(location.hash==="#notebook"){openNotes()}else{const m=/^#book-(b[0-9]{3}|h-[a-z0-9-]+)(?:@([0-9]{1,5}))?$/.exec(location.hash);if(m)openBook(m[1],+m[2]||0)}};
window.addEventListener("hashchange",hash);hash();
})();

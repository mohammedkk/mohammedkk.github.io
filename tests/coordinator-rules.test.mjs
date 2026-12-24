// The department coordinator (المقرر) on the real rules: what each level opens, and what stays closed.
import {readFileSync} from 'node:fs';
import {test,before,beforeEach,after} from 'node:test';
import {initializeTestEnvironment,assertSucceeds as yes,assertFails as no} from '@firebase/rules-unit-testing';
import {doc,getDoc,setDoc,updateDoc,deleteDoc,writeBatch,serverTimestamp as now,Timestamp,collection,query,where,getDocs,orderBy,limit} from 'firebase/firestore';
let env; const mail=u=>u+'@example.test',own='mhmdhmazahkut@gmail.com';
const as=e=>env.authenticatedContext(e.split('@')[0],{email:e,email_verified:true,firebase:{sign_in_provider:'password'}}).firestore(),db=u=>as(mail(u));
const U={univ:'جامعة واسط',college:'كلية الهندسة',dept:'قسم الهندسة الكهربائية'},D='depts/w~ee',ROLL={stage:'الأولى',section:'أ',shift:'صباحي',ay:'2026-2027'},RA=D+'/rolls/الأولى_أ_صباحي',RB=D+'/rolls/الأولى_ب_صباحي',RE=D+'/rolls/الأولى_أ_مسائي';
const s=(n,e='')=>({n,e,no:'',s:'on',w:0}),st=(u,o)=>({...o,by:mail(u),at:now()}),h=n=>Timestamp.fromMillis(Date.now()+n*36e5);
let N=0;const lg=(b,d,u,k='k')=>{const id='l'+(++N);b.set(doc(d,D,'log',id),{k,t:'x',by:mail(u),byName:u,at:now()});return id};   // the line of the register each change must carry
const put=(u,path,o,opt)=>{const d=db(u),b=writeBatch(d);b.set(doc(d,path),{...o,lg:lg(b,d,u)},opt||{});return b.commit()},upd=(u,path,o)=>{const d=db(u),b=writeBatch(d);b.update(doc(d,path),{...o,lg:lg(b,d,u)});return b.commit()};
before(async()=>{env=await initializeTestEnvironment({projectId:'demo-crd-rules',firestore:{rules:readFileSync('firestore.exam.rules','utf8')}})});
after(()=>env?.cleanup());
beforeEach(async()=>{await env.clearFirestore();await env.withSecurityRulesDisabled(async x=>{const d=x.firestore();
  for(const n of [1,2,3,4]){await setDoc(doc(d,'coordinators',mail('c'+n)),{...U,did:'w~ee',name:'c'+n,level:n});await setDoc(doc(d,'teachers',mail('c'+n)),{banks:[]})}
  await setDoc(doc(d,'coordinators',mail('far')),{univ:'x',college:'x',dept:'x',did:'x~x',name:'far',level:4});await setDoc(doc(d,'teachers',mail('far')),{banks:[]});await setDoc(doc(d,'teachers',mail('tch')),{banks:[]});
  for(const u of ['ali','sara']){await setDoc(doc(d,'approved',mail(u)),{...U,name:u});await setDoc(doc(d,'profiles',u),{email:mail(u),name:u,role:'stu',bio:'',handle:u})}
  await setDoc(doc(d,RA),{...ROLL,st:{a:s('ali',mail('ali')),b:s('b')},mv:''});await setDoc(doc(d,RB),{...ROLL,section:'ب',st:{},mv:''});await setDoc(doc(d,RE),{...ROLL,shift:'مسائي',st:{},mv:''});
  await setDoc(doc(d,D+'/tt/pub'),{pub:true,cells:[]});await setDoc(doc(d,D+'/tt/draft'),{pub:false,cells:[]});
  await setDoc(doc(d,D+'/people',mail('ali')),{name:'ali',msg:[]});await setDoc(doc(d,'studentRequests',mail('new')),{...U,name:'new',status:'pending',to:'',email:mail('new')});
  await setDoc(doc(d,'studentRequests',mail('other')),{univ:'x',dept:'x',name:'o',status:'pending',to:'',email:mail('other')})})});

test('nobody appoints or promotes themself; a coordinator only asks for the next level',async()=>{
  await no(setDoc(doc(db('tch'),'coordinators',mail('tch')),{...U,did:'w~ee',level:4}));await no(updateDoc(doc(db('c1'),'coordinators',mail('c1')),{level:4}));
  await no(updateDoc(doc(db('c1'),'coordinators',mail('c1')),{ask:4,askAt:now()}));await yes(updateDoc(doc(db('c1'),'coordinators',mail('c1')),{ask:2,askAt:now()}));await no(getDoc(doc(db('tch'),'coordinators',mail('c1'))));
  await yes(updateDoc(doc(as(own),'coordinators',mail('c1')),{level:2}));await no(updateDoc(doc(db('ali'),'profiles/ali'),{crd:4}));await yes(updateDoc(doc(as(own),'profiles/ali'),{crd:1}));await yes(updateDoc(doc(db('ali'),'profiles/ali'),{bio:'x'}))});
test('lists: the coordinator of the department only',async()=>{
  for(const u of ['ali','tch','far'])await no(getDoc(doc(db(u),RA)));await yes(getDocs(collection(db('c1'),D,'rolls')));
  await yes(put('c1',RA,st('c1',{...ROLL,st:{a:s('ali'),b:s('b'),c:s('c')},mv:''})));await no(put('far',RA,st('far',{...ROLL,st:{},mv:''})));
  await no(setDoc(doc(db('c1'),RA),st('c1',{...ROLL,st:{a:s('ali'),b:s('b')},mv:''})));await no(put('c1',RA,st('c1',{...ROLL,st:{a:s('ali')},mv:''})));await yes(put('c4',RA,st('c4',{...ROLL,st:{a:s('ali')},mv:''})))});
const move=(u,to,R,kind,keep={b:s('b')},got={a:s('ali')})=>{const d=db(u),b=writeBatch(d),m='m'+Math.random().toString(36).slice(2);const L=lg(b,d,u);b.set(doc(d,D,'moves',m),st(u,{sid:'a',n:'ali',from:'الأولى_أ_صباحي',to,kind,why:''}));b.set(doc(d,RA),st(u,{...ROLL,st:keep,mv:m,lg:L}));if(R)b.set(doc(d,D,'rolls',to),st(u,{...ROLL,...R,st:got,mv:'',lg:L}));return b.commit()};
test('transfers: between sections from level 2, morning to evening from level 3, and the name must arrive',async()=>{
  await no(move('c1','الأولى_ب_صباحي',{section:'ب'},'sec'));await no(move('c2','الأولى_أ_مسائي',{shift:'مسائي'},'shift'));await no(move('c2','الأولى_أ_مسائي',{shift:'مسائي'},'sec'));
  await no(move('c2','الأولى_ب_صباحي',{section:'ب'},'sec',{},{a:s('ali')}));await no(move('c2','الأولى_ب_صباحي',{section:'ب'},'sec',{b:s('b')},{}));await yes(move('c2','الأولى_ب_صباحي',{section:'ب'},'sec'))});
test('morning to evening at level 3',async()=>{await yes(move('c3','الأولى_أ_مسائي',{shift:'مسائي'},'shift'))});
test('timetables: published ones for verified people, drafts for the coordinator',async()=>{
  await yes(getDocs(query(collection(db('ali'),D,'tt'),where('pub','==',true))));await yes(getDocs(query(collection(db('tch'),D,'tt'),where('pub','==',true))));await no(getDoc(doc(db('ali'),D,'tt','draft')));await no(getDocs(collection(db('ali'),D,'tt')));await yes(getDocs(collection(db('c1'),D,'tt')));
  await yes(put('c1',D+'/tt/n',st('c1',{...ROLL,cells:[],pub:true})));await no(put('tch',D+'/tt/n',st('tch',{...ROLL,cells:[],pub:true})));
  const x={title:'t',type:'m1',ay:'y',rows:[],pub:true};await no(put('c1',D+'/exams/x',st('c1',x)));await yes(put('c2',D+'/exams/x',st('c2',x)))});
test('a person sees only their own record; seats need level 2 and results level 4',async()=>{
  const P=u=>doc(db(u),D,'people',mail('ali'));await yes(getDoc(P('ali')));await no(getDoc(P('sara')));await no(getDoc(P('tch')));await no(getDoc(doc(db('ali'),D,'seats','x')));
  const w=(u,o)=>setDoc(P(u),st(u,o),{merge:true});await yes(w('c1',{msg:[{t:'x'}]}));await no(w('c1',{seats:{x:{s:1}}}));await yes(w('c2',{seats:{x:{s:1}}}));await no(w('c3',{res:{y:{r:'z'}}}));await yes(w('c4',{res:{y:{r:'z'}}}));await no(w('ali',{res:{y:{r:'z'}}}));await yes(w('c1',{msg:[]}));
  await no(getDocs(collection(db('c2'),D,'results')));await yes(getDocs(collection(db('c3'),D,'results')))});
const C=(u,k,o={})=>({uid:u,em:mail(u),n:u,stage:'',section:'',shift:'',kind:k,text:'x',status:'new',at:now(),...o});
test('requests: sent by the student as themself, granted within the level, reason hidden from teachers',async()=>{
  const c=(u,id)=>doc(db(u),D,'cases',id);await yes(setDoc(c('ali','1'),C('ali','sick',{from:h(0),to:h(48)})));await yes(setDoc(c('ali','2'),C('ali','sick',{from:h(0),to:h(240)})));await yes(setDoc(c('ali','3'),C('ali','hour',{from:h(0),to:h(3)})));
  await no(setDoc(c('ali','4'),C('sara','prob')));await no(setDoc(c('ali','5'),C('ali','prob',{status:'ok'})));await yes(getDocs(query(collection(db('ali'),D,'cases'),where('em','==',mail('ali')))));await no(getDocs(query(collection(db('sara'),D,'cases'),where('em','==',mail('ali')))));await no(getDoc(c('tch','1')));await yes(getDocs(query(collection(db('c1'),D,'cases'),orderBy('at','desc'),limit(150))));
  const ok=(u,id)=>upd(u,D+'/cases/'+id,{status:'ok',reply:'',by:mail(u),doneAt:now()});await no(ok('c1','1'));await yes(ok('c1','3'));await no(ok('c2','2'));await yes(ok('c3','2'));await no(ok('ali','1'));
  const f=h(0),t=h(48),d=db('c2'),b=writeBatch(d);b.set(doc(d,D,'cases','9'),{...C('ali','sick',{from:f,to:t}),uid:'',status:'ok',reply:'',by:mail('c2'),doneAt:now(),lg:lg(b,d,'c2')});b.set(doc(d,D,'excused','9'),st('c2',{n:'ali',em:'',stage:'',section:'',shift:'',from:f,to:t}));await yes(b.commit());
  await yes(getDocs(query(collection(db('tch'),D,'excused'),where('to','>=',h(-24)))));await no(getDocs(collection(db('ali'),D,'excused')));await no(setDoc(doc(db('c1'),D,'excused','1'),st('c1',{n:'ali',from:f,to:t})))});
test('teachers: proposed at level 1, added at level 3 with no banks, in the same department',async()=>{
  const em=mail('nt'),T={name:'New T',title:'م.م',inst:U.univ,college:U.college,dept:U.dept,examSubj:''},add=(u,o={})=>{const d=db(u),b=writeBatch(d);b.set(doc(d,'teachers',em),{...T,banks:[],by:mail(u),via:'crd',at:now(),...o});b.set(doc(d,'teacherDir',em),T);return b.commit()};
  await yes(setDoc(doc(db('c1'),'crdProps',em),{...T,by:mail('c1'),byName:'c1',status:'pending',at:now()}));await yes(getDocs(query(collection(db('c1'),'crdProps'),where('by','==',mail('c1')))));
  await no(add('c1'));await no(add('c2'));await no(add('c3',{banks:['fund-v1']}));await no(add('c3',{dept:'x'}));await no(add('tch'));await yes(add('c3'));await no(deleteDoc(doc(db('c4'),'teachers',em)));
  await no(setDoc(doc(db('c4'),'teachers',mail('tch')),{...T,banks:[],by:mail('c4'),via:'crd',at:now()}));await no(setDoc(doc(db('c4'),'teachers',mail('ali')),{...T,banks:[],by:mail('c4'),via:'crd',at:now()}))});
test('new students: requests of the department are listed and accepted by its coordinator',async()=>{
  const q=u=>getDocs(query(collection(db(u),'studentRequests'),where('status','==','pending'),where('univ','==',U.univ),where('dept','==',U.dept)));await yes(q('c1'));await no(q('far'));await no(q('tch'));
  const acc=(u,e,o=U)=>{const d=db(u),b=writeBatch(d);b.set(doc(d,'approved',e),{...o,name:'new',by:mail(u),via:'crd',at:now()});b.update(doc(d,'studentRequests',e),{status:'approved'});return b.commit()};await no(acc('far',mail('new')));await no(acc('c1',mail('other')));await no(acc('c1',mail('none')));await yes(acc('c1',mail('new')))});
test('announcements and minutes',async()=>{const a={title:'t',text:'x',to:'all',stage:'',section:'',shift:'',url:'',byName:'c'};await yes(setDoc(doc(db('c1'),D,'ann','1'),st('c1',a)));await no(setDoc(doc(db('c1'),D,'ann','2'),st('c1',{...a,url:'https://x.test'})));await no(setDoc(doc(db('ali'),D,'ann','3'),st('ali',a)));
  await yes(getDocs(query(collection(db('ali'),D,'ann'),orderBy('at','desc'),limit(6))));await yes(setDoc(doc(db('c1'),D,'mins','1'),st('c1',{title:'t',date:'2026-12-24',text:'x'})));await no(getDocs(collection(db('tch'),D,'mins')));await yes(getDocs(collection(as(own),D,'mins')))});

const post=async()=>env.withSecurityRulesDisabled(async x=>{const d=x.firestore();await setDoc(doc(d,'heads',mail('hod')),{...U,did:'w~ee',name:'h'});await setDoc(doc(d,'teachers',mail('hod')),{banks:[]});await setDoc(doc(d,'teachers',mail('dp')),{banks:[]});await setDoc(doc(d,'teachers',mail('old')),{banks:[]});
  for(const [u,n] of [['dp',240],['old',-1]])await setDoc(doc(d,'deputies',mail(u)),{...U,did:'w~ee',name:u,by:mail('c2'),until:h(n)});await setDoc(doc(d,D,'log','z'),{k:'k',t:'x',by:mail('c1'),byName:'c1',at:now()})});
test('the register of operations: read by the developer alone, and no line is changed',async()=>{await post();
  await yes(getDocs(collection(as(own),D,'log')));for(const u of ['c1','c4','hod','dp','tch','ali'])await no(getDocs(collection(db(u),D,'log')));for(const u of ['c4']){await no(updateDoc(doc(db(u),D,'log','z'),{t:'y'}));await no(deleteDoc(doc(db(u),D,'log','z')))}
  await no(updateDoc(doc(as(own),D,'log','z'),{t:'y'}));await no(setDoc(doc(db('c1'),D,'log','q'),{k:'k',t:'x',by:mail('c2'),byName:'c2',at:now()}));await no(setDoc(doc(db('tch'),D,'log','q'),{k:'k',t:'x',by:mail('tch'),byName:'t',at:now()}))});
test('an operation cannot reuse an earlier line of the register',async()=>{await post();await no(setDoc(doc(db('c1'),RA),st('c1',{...ROLL,st:{a:s('ali'),b:s('b')},mv:'',lg:'z'})))});
test('the deputy: level 1, until the date, while the coordinator holds the post',async()=>{await post();const x={title:'t',type:'m1',ay:'y',rows:[],pub:true};
  await yes(getDocs(collection(db('dp'),D,'rolls')));await yes(put('dp',D+'/tt/n',st('dp',{...ROLL,cells:[],pub:true})));await no(put('dp',D+'/exams/x',st('dp',x)));await no(getDocs(collection(db('dp'),D,'results')));await no(getDocs(collection(db('old'),D,'rolls')));
  const n=(u,o={},e='tch')=>setDoc(doc(db(u),'deputies',mail(e)),{...U,title:'',did:'w~ee',name:'t',by:mail(u),byName:u,until:h(24*10),at:now(),...o});await yes(n('c1'));await no(n('c1',{until:h(24*40)}));await no(n('c1',{did:'x~x'}));await no(n('far',{did:'w~ee'}));await no(n('tch',{},'sara'));await no(n('c1',{},'ali'));await no(n('c1',{},'c2'));await no(n('dp',{},'tch'));await yes(getDoc(doc(db('dp'),'deputies',mail('dp'))));await no(getDoc(doc(db('ali'),'deputies',mail('dp'))));
  await env.withSecurityRulesDisabled(c=>deleteDoc(doc(c.firestore(),'coordinators',mail('c2'))));await no(getDocs(collection(db('dp'),D,'rolls')))});
test('the head of the department reads and never writes',async()=>{await post();
  for(const k of ['rolls','results','abs','tt','exams','excused'])await yes(getDocs(collection(db('hod'),D,k)));await no(getDocs(collection(db('hod'),D,'cases')));await no(getDocs(collection(db('hod'),D,'mins')));
  await no(put('hod',RA,st('hod',{...ROLL,st:{a:s('ali'),b:s('b')},mv:''})));await no(put('hod',D+'/tt/n',st('hod',{...ROLL,cells:[],pub:true})));await no(setDoc(doc(db('tch'),'heads',mail('tch')),{did:'w~ee'}));await no(setDoc(doc(db('c4'),'heads',mail('tch')),{did:'w~ee'}));await yes(setDoc(doc(as(own),'heads',mail('tch')),{did:'w~ee'}))});
test('the door: the hall\'s own invigilators, and no student',async()=>{await env.withSecurityRulesDisabled(c=>setDoc(doc(c.firestore(),D,'door','x'),{inv:[mail('tch')],sts:[]}));
  const I=(u,o={})=>setDoc(doc(db(u),D,'door','x','in','a'),{sid:'a',x:'x',by:mail(u),byName:u,at:now(),...o});await yes(getDoc(doc(db('tch'),D,'door','x')));await yes(I('tch'));await yes(getDocs(collection(db('tch'),D,'door/x/in')));await no(I('tch',{by:mail('c1')}));await no(getDoc(doc(db('ali'),D,'door','x')));await no(I('ali'));await no(I('c1'));await yes(I('c2'));
  await yes(getDocs(query(collection(db('tch'),D,'door'),where('inv','array-contains',mail('tch')))));await no(getDocs(collection(db('tch'),D,'door')))});
test('final marks and absences: the class\'s own teacher; closed marks stay closed',async()=>{await post();await env.withSecurityRulesDisabled(c=>setDoc(doc(c.firestore(),'classes','k'),{ownerEmail:mail('tch')}));
  const cl={subject:'s',teacher:'t',te:mail('tch'),stage:'',section:'',shift:'',rows:{a:{n:'ali',m:70}},at:now()},M=(u,o={})=>setDoc(doc(db(u),D,'marks','k'),{...cl,ay:'y',st:'sent',te:mail(u),...o}),A=u=>setDoc(doc(db(u),D,'abs','k'),{...cl,n:3,te:mail(u)});
  await yes(M('tch'));await yes(M('tch'));await no(M('c4'));await no(M('hod'));await no(getDoc(doc(db('ali'),D,'marks','k')));await no(getDoc(doc(db('c2'),D,'marks','k')));await yes(getDocs(collection(db('c3'),D,'marks')));await no(updateDoc(doc(db('c3'),D,'marks','k'),{rows:{}}));await yes(updateDoc(doc(db('c3'),D,'marks','k'),{st:'lock'}));await no(M('tch'));
  await yes(A('tch'));await no(A('c4'));await no(A('ali'));await yes(getDocs(collection(db('c1'),D,'abs')));await yes(getDocs(collection(db('hod'),D,'abs')));await no(getDoc(doc(db('ali'),D,'abs','k')))});
test('objections: to one\'s own released result, in time, decided from level 3',async()=>{const set=n=>env.withSecurityRulesDisabled(c=>setDoc(doc(c.firestore(),D,'people',mail('ali')),{name:'ali',res:{y:{r:'z',until:h(n)}}})),ask=(u,id,o={})=>setDoc(doc(db(u),D,'cases',id),C(u,'appeal',{ay:'y',c:'رياضيات',...o}));
  await no(ask('sara','a0'));await set(-1);await no(ask('ali','a1'));await set(24);await yes(ask('ali','a1'));await no(ask('ali','a2',{ay:'other'}));const ok=u=>upd(u,D+'/cases/a1',{status:'ok',reply:'',by:mail(u),doneAt:now()});await no(ok('c2'));await yes(ok('c3'))});

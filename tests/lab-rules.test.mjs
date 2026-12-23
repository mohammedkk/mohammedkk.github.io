// The lab sections on the real rules: attendance, preparation task, safety test, equipment, board booking.
import {readFileSync} from 'node:fs';
import {test,before,beforeEach,after} from 'node:test';
import {initializeTestEnvironment,assertSucceeds as yes,assertFails as no} from '@firebase/rules-unit-testing';
import {doc,getDoc,setDoc,updateDoc,deleteDoc,writeBatch,serverTimestamp as now,Timestamp,collection,query,where,getDocs,arrayUnion} from 'firebase/firestore';
let env; const mail=u=>u+'@example.test';
const db=u=>env.authenticatedContext(u,{email:mail(u),email_verified:true,firebase:{sign_in_provider:'password'}}).firestore();
const C='classes/c1',L=C+'/lectures/l1',R=C+'/rounds/r1';
before(async()=>{env=await initializeTestEnvironment({projectId:'demo-lab-rules',firestore:{rules:readFileSync('firestore.exam.rules','utf8')}})});
after(()=>env?.cleanup());
beforeEach(async()=>{await env.clearFirestore();await env.withSecurityRulesDisabled(async x=>{const d=x.firestore(),h=n=>Timestamp.fromMillis(Date.now()+n*36e5);
  for(const t of ['tch','tch2'])await setDoc(doc(d,'teachers',mail(t)),{banks:[]});
  await setDoc(doc(d,C),{name:'A',ownerEmail:mail('tch'),code:'X'});
  for(const [u,s] of [['ali','approved'],['sara','approved'],['zed','pending']]){await setDoc(doc(d,'approved',mail(u)),{name:u});await setDoc(doc(d,C,'members',u),{uid:u,email:mail(u),name:u,status:s})}
  await setDoc(doc(d,L),{date:'2026-12-22',exps:[{lab:'fund',i:3}],late:0,boards:5,status:'open',ownerEmail:mail('tch')});
  await setDoc(doc(d,L+'/gate/g'),{t:['111111','222222']});
  await setDoc(doc(d,'devices/d1'),{name:'M',ownerEmail:mail('tch')});
  await setDoc(doc(d,R),{title:'t',boards:3,open:true,ownerEmail:mail('tch'),slots:{'0':{s:h(5),e:h(6)},'1':{s:h(-1),e:h(1)}}});
})});
const setDocs=async(path,data)=>env.withSecurityRulesDisabled(x=>updateDoc(doc(x.firestore(),path),data));
const inn=(u,tk)=>({uid:u,email:mail(u),name:u,at:now(),tk,by:'qr'});
test('Attendance: a member with the current code only',async()=>{
  await no(setDoc(doc(db('ali'),L+'/in/ali'),inn('ali','999999')));
  await yes(setDoc(doc(db('ali'),L+'/in/ali'),inn('ali','222222')));
  await no(setDoc(doc(db('zed'),L+'/in/zed'),inn('zed','222222')));
  await no(setDoc(doc(db('ali'),L+'/in/sara'),inn('sara','222222')));
  await yes(updateDoc(doc(db('ali'),L+'/in/ali'),{board:'4'}));
  await no(updateDoc(doc(db('ali'),L+'/in/ali'),{st:'p'}));
  await no(getDoc(doc(db('ali'),L+'/gate/g')));
  await no(getDocs(collection(db('ali'),L+'/in')));
  await yes(getDocs(collection(db('tch'),L+'/in')));
  await no(getDocs(collection(db('tch2'),L+'/in')));
  await yes(setDoc(doc(db('tch'),L+'/in/sara'),{uid:'sara',email:mail('sara'),name:'s',at:now(),by:'teacher',st:'x'}));
});
test('Lectures: the class teacher writes, members read, a coming lecture is allowed',async()=>{
  const v={date:'2026-12-29',exps:[{lab:'fund',i:2}],late:15,boards:0,status:'plan',ownerEmail:mail('tch'),startAt:now()};
  await yes(setDoc(doc(db('tch'),C+'/lectures/l2'),v)); await no(setDoc(doc(db('tch2'),C+'/lectures/l3'),v)); await no(setDoc(doc(db('ali'),C+'/lectures/l3'),v));
  await yes(getDocs(query(collection(db('ali'),C+'/lectures'),where('status','==','plan')))); await no(getDocs(collection(db('zed'),C+'/lectures')));
});
test('Preparation task: own record, until the lecture is closed',async()=>{
  const v=u=>({uid:u,email:mail(u),done:{fund_3:true},at:now()});
  await yes(getDoc(doc(db('ali'),L+'/prep/ali'))); await yes(setDoc(doc(db('ali'),L+'/prep/ali'),v('ali'))); await yes(setDoc(doc(db('ali'),L+'/prep/ali'),{...v('ali'),done:{fund_3:true,dig_4:true}}));
  await no(setDoc(doc(db('ali'),L+'/prep/sara'),v('sara'))); await no(setDoc(doc(db('zed'),L+'/prep/zed'),v('zed')));
  await yes(getDocs(collection(db('tch'),L+'/prep'))); await no(getDoc(doc(db('sara'),L+'/prep/ali')));
  await setDocs(L,{status:'closed'}); await no(setDoc(doc(db('sara'),L+'/prep/sara'),v('sara')));
});
test('Safety test: one pass a term, own only, read by teachers',async()=>{
  const v=(u,s=11)=>({uid:u,email:mail(u),name:u,term:'2026-1',score:s,at:now()});
  await yes(getDoc(doc(db('ali'),'safety/ali_2026-1'))); await no(setDoc(doc(db('ali'),'safety/ali_2026-1'),v('ali',9))); await yes(setDoc(doc(db('ali'),'safety/ali_2026-1'),v('ali')));
  await no(setDoc(doc(db('ali'),'safety/ali_2026-1'),v('ali',12))); await no(setDoc(doc(db('ali'),'safety/sara_2026-1'),v('sara'))); await no(setDoc(doc(db('sara'),'safety/sara_2026-2'),v('sara')));
  await yes(getDoc(doc(db('tch'),'safety/ali_2026-1'))); await yes(getDoc(doc(db('tch'),'safety/sara_2026-1'))); await no(getDoc(doc(db('sara'),'safety/ali_2026-1')));
});
test('Equipment: guide open to all, reports to the right teacher',async()=>{
  const f=u=>({dev:'d1',devName:'M',lab:'',ownerEmail:mail('tch'),uid:u,email:mail(u),name:u,kind:'dead',text:'',st:'new',at:now()});
  await yes(getDoc(doc(env.unauthenticatedContext().firestore(),'devices/d1')));
  await yes(getDoc(doc(db('ali'),'faults/d1_ali'))); await yes(setDoc(doc(db('ali'),'faults/d1_ali'),f('ali'))); await no(setDoc(doc(db('sara'),'faults/d1_sara'),{...f('sara'),ownerEmail:mail('tch2')}));
  await yes(getDocs(query(collection(db('tch'),'faults'),where('ownerEmail','==',mail('tch'))))); await yes(getDocs(query(collection(db('ali'),'faults'),where('uid','==','ali')))); await no(getDoc(doc(db('sara'),'faults/d1_ali')));
  await yes(updateDoc(doc(db('tch'),'faults/d1_ali'),{st:'done',reply:'ok',upd:now()})); await no(updateDoc(doc(db('tch2'),'faults/d1_ali'),{st:'new',reply:'',upd:now()}));
  const d={name:'N',unit:1,lab:'',how:'',safe:'',video:'',link:'',st:'ok',ownerEmail:mail('tch'),at:now()}; await yes(setDoc(doc(db('tch'),'devices/d2'),d)); await no(setDoc(doc(db('ali'),'devices/d3'),{...d,ownerEmail:mail('ali')}));
  await yes(getDocs(query(collection(db('tch'),'devices'),where('ownerEmail','==',mail('tch')))));
});
const book=(u,k,b,by={k,b,at:now()})=>{const d=db(u),w=writeBatch(d);w.set(doc(d,R+'/seats/'+k+'_'+b),{uid:u,k,b,at:now()});if(by)w.set(doc(d,R+'/by/'+u),by);return w.commit()};
const drop=(u,k,b,both=true)=>{const d=db(u),w=writeBatch(d);w.delete(doc(d,R+'/seats/'+k+'_'+b));if(both)w.delete(doc(d,R+'/by/'+u));return w.commit()};
test('Booking: one board per student, one student per board, before the slot starts',async()=>{
  await yes(getDoc(doc(db('ali'),R+'/by/ali'))); await no(book('ali','0',1,null)); await no(book('ali','0',1,{k:'0',b:2,at:now()})); await no(setDoc(doc(db('ali'),R+'/by/ali'),{k:'0',b:1,at:now()}));
  await no(book('ali','0',4)); await no(book('ali','1',1)); await no(book('ali','9',1)); await no(book('zed','0',1));
  await yes(book('ali','0',1)); await no(book('sara','0',1)); await no(book('ali','0',2)); await yes(book('sara','0',2));
  await no(drop('ali','0',2)); await no(drop('ali','0',1,false)); await no(deleteDoc(doc(db('ali'),R+'/by/ali'))); await yes(drop('ali','0',1)); await yes(book('ali','0',3));
  await yes(getDocs(collection(db('ali'),R+'/seats'))); await no(getDoc(doc(db('ali'),R+'/by/sara'))); await no(getDocs(collection(db('zed'),R+'/seats')));
  await setDocs(R,{open:false}); await no(drop('ali','0',3)); await no(book('ali','0',1));
  const d=db('tch'),w=writeBatch(d); w.delete(doc(d,R+'/seats/0_3')); w.delete(doc(d,R+'/by/ali')); await yes(w.commit());
});
test('Booking: two students race for one board, one wins',async()=>{
  const r=await Promise.allSettled([book('ali','0',1),book('sara','0',1)]); if(r.filter(x=>x.status==='fulfilled').length!==1) throw new Error('expected one winner');
});
test('Booking rounds: the class teacher only',async()=>{
  const v={title:'x',boards:5,open:true,ownerEmail:mail('tch'),at:now(),slots:{'0':{s:Timestamp.now(),e:Timestamp.now()}}};
  await yes(setDoc(doc(db('tch'),C+'/rounds/r2'),v)); await no(setDoc(doc(db('tch2'),C+'/rounds/r3'),v)); await no(setDoc(doc(db('ali'),C+'/rounds/r3'),v)); await no(updateDoc(doc(db('ali'),R),{boards:30}));
  await yes(getDocs(query(collection(db('ali'),C+'/rounds'),where('open','==',true)))); await yes(updateDoc(doc(db('tch'),R),{open:false})); await yes(deleteDoc(doc(db('tch'),R)));
});
test('Joining QR of an exam being prepared: placeholder, admission, then the real exam under the same code',async()=>{
  await env.withSecurityRulesDisabled(async x=>{const d=x.firestore();await setDoc(doc(d,'teachers',mail('tch')),{banks:['b1']});});
  const ex={bank:'b1',classId:'',groupId:'lobby',emails:[mail('tch')],owner:'tch',ownerEmail:mail('tch'),status:'open',lobby:1},E='exams/LOB1',join=c=>({email:mail('ali'),name:'ali',code:c,at:now()});
  await no(setDoc(doc(db('ali'),E),{...ex,owner:'ali',ownerEmail:mail('ali')}));
  await yes(setDoc(doc(db('tch'),E),ex)); await yes(setDoc(doc(db('tch'),E+'/priv/a'),{code:'abcdefghjkmn'}));
  await no(getDoc(doc(db('ali'),E))); await no(getDoc(doc(db('ali'),E+'/priv/a')));
  await no(setDoc(doc(db('ali'),E+'/in/ali'),join('wrongwrong11'))); await yes(setDoc(doc(db('ali'),E+'/in/ali'),join('abcdefghjkmn')));
  await no(setDoc(doc(db('nobody'),E+'/in/nobody'),{...join('abcdefghjkmn'),email:mail('nobody')}));
  await yes(getDoc(doc(db('ali'),E))); await yes(getDocs(collection(db('tch'),E+'/in')));
  await yes(deleteDoc(doc(db('tch'),E))); const {lobby,...real}={...ex,groupId:'pick-1',emails:[mail('ali')],only:1,n:5,dur:10,weight:5}; await yes(setDoc(doc(db('tch'),E),real));
  await yes(getDoc(doc(db('ali'),E))); await yes(getDocs(collection(db('tch'),E+'/in')));
  await yes(deleteDoc(doc(db('tch'),E+'/in/ali')));
});
test('The class teacher adds a verified student directly, nobody else',async()=>{
  await env.withSecurityRulesDisabled(async x=>{const d=x.firestore();await setDoc(doc(d,'approved',mail('omar')),{name:'omar'});for(const u of ['omar','guest'])await setDoc(doc(d,'profiles',u),{email:mail(u),name:u});});
  const m=u=>({uid:u,email:mail(u),name:u,status:'approved',at:now()}),P=u=>C+'/members/'+u;
  await no(setDoc(doc(db('omar'),P('omar')),m('omar'))); await no(setDoc(doc(db('tch2'),P('omar')),m('omar')));
  await no(setDoc(doc(db('tch'),P('guest')),m('guest'))); await no(setDoc(doc(db('tch'),P('omar')),{...m('omar'),email:mail('ali')}));
  await yes(getDoc(doc(db('tch'),P('omar')))); await yes(setDoc(doc(db('tch'),P('omar')),m('omar')));
});
test('The name list of a section: its teacher only',async()=>{
  const N=C+'/lectures/_roster/gate/names',v={names:['ali hasan omar'],at:now()};
  await yes(setDoc(doc(db('tch'),N),v)); await yes(getDoc(doc(db('tch'),N)));
  await no(getDoc(doc(db('ali'),N))); await no(getDoc(doc(db('tch2'),N))); await no(setDoc(doc(db('ali'),N),v));
  await yes(deleteDoc(doc(db('tch'),N)));
});
test('Joining a section: the profile must match; a verified match is in at once',async()=>{
  const S='classes/s1',P=u=>S+'/members/'+u,m=(u,x)=>({uid:u,email:mail(u),name:u,at:now(),...x}),IN={status:'approved',auto:true},ASK={status:'pending'};
  const prof=(u,stage,section,shift)=>env.withSecurityRulesDisabled(x=>setDoc(doc(x.firestore(),'profiles',u),{email:mail(u),name:u,stage,section,shift}));
  await env.withSecurityRulesDisabled(x=>setDoc(doc(x.firestore(),S),{name:'S',ownerEmail:mail('tch'),code:'Y',stage:'الأولى',section:'A',shift:'am'}));
  await no(setDoc(doc(db('ali'),P('ali')),m('ali',IN)));                     // no profile
  for(const w of [['الأولى','B','am'],['الأولى','A','pm'],['الثانية','A','am'],['الأولى','','am']]){await prof('ali',...w);await no(setDoc(doc(db('ali'),P('ali')),m('ali',IN)));await no(setDoc(doc(db('ali'),P('ali')),m('ali',ASK)))}
  await prof('ali','الأولى','A','am');await no(setDoc(doc(db('ali'),P('ali')),m('ali',{status:'approved'})));   // must be marked as automatic
  await no(setDoc(doc(db('ali'),P('sara')),m('sara',IN)));await yes(setDoc(doc(db('ali'),P('ali')),m('ali',IN)));
  await prof('new','الأولى','A','am');await no(setDoc(doc(db('new'),P('new')),m('new',IN)));await yes(setDoc(doc(db('new'),P('new')),m('new',ASK)));   // not verified yet: the teacher accepts
  await no(updateDoc(doc(db('new'),P('new')),{status:'approved'}));
  // removed by the teacher: can't delete the record and walk back in, only ask
  await yes(updateDoc(doc(db('tch'),P('ali')),{status:'rejected'}));await no(deleteDoc(doc(db('ali'),P('ali'))));await no(setDoc(doc(db('ali'),P('ali')),m('ali',IN)));
  await yes(updateDoc(doc(db('ali'),P('ali')),{status:'pending'}));await yes(deleteDoc(doc(db('ali'),P('ali'))));
  // a section open to everyone (no letter) is never automatic
  await env.withSecurityRulesDisabled(x=>setDoc(doc(x.firestore(),S),{name:'S',ownerEmail:mail('tch'),code:'Y',stage:'الأولى',section:'',shift:''}));
  await no(setDoc(doc(db('ali'),P('ali')),m('ali',IN)));await yes(setDoc(doc(db('ali'),P('ali')),m('ali',ASK)));
});
const E='exams/e1',A=E+'/att/ali';
const exam=async(x={})=>env.withSecurityRulesDisabled(async c=>{const d=c.firestore();
  await setDoc(doc(d,E),{ownerEmail:mail('tch'),owner:'tch',status:'open',dur:10,bank:'b',classId:'c1',groupId:'',lk:2,...x}); await setDoc(doc(d,E+'/key/k'),{k:'secret'});
  await setDoc(doc(d,A),{uid:'ali',name:'a b c',stage:'1',ans:{},exits:0,done:false})});
test('Phone security: the paper opens only after the teacher approves the phone',async()=>{
  await exam(); const me=db('ali');
  await yes(updateDoc(doc(me,A),{ph:'ios:abc123'})); await no(updateDoc(doc(me,A),{ph:'<b>'})); await no(updateDoc(doc(me,A),{lk:'abc123'})); await no(updateDoc(doc(me,A),{ph:'ios:abc123x',lk:'x'})); await no(updateDoc(doc(db('sara'),A),{ph:'ios:abc123y'}));
  await setDocs(E,{status:'running',startAt:Timestamp.now()});
  await no(getDoc(doc(me,E+'/key/k'))); await no(updateDoc(doc(me,A),{lk:'abc123'})); await no(updateDoc(doc(db('tch2'),A),{lk:'abc123'}));
  await yes(updateDoc(doc(db('tch'),A),{lk:'abc123'})); await yes(getDoc(doc(me,E+'/key/k')));
});
test('Phone security: guidance only, or none, leaves the exam as it was',async()=>{
  await exam({lk:1,status:'running',startAt:Timestamp.now()}); await yes(getDoc(doc(db('ali'),E+'/key/k')));
  await env.withSecurityRulesDisabled(c=>setDoc(doc(c.firestore(),E),{ownerEmail:mail('tch'),owner:'tch',status:'running',startAt:Timestamp.now(),dur:10,bank:'b',classId:'c1',groupId:''})); await yes(getDoc(doc(db('ali'),E+'/key/k')));
});
test('Device log: only ever added to, by its own student',async()=>{
  await exam({lk:0,status:'running',startAt:Timestamp.now()}); const r=doc(db('ali'),A);
  await yes(updateDoc(r,{ev:arrayUnion('1|start|abc')})); await yes(updateDoc(r,{ev:arrayUnion('2|out|')})); await yes(updateDoc(r,{exits:1,ans:{q1:'a'}}));
  await no(updateDoc(r,{ev:[]})); await no(updateDoc(r,{ev:['1|start|abc']})); await no(updateDoc(r,{ev:['1|start|abc','9|out|']})); await no(updateDoc(r,{ev:'x'})); await no(updateDoc(doc(db('sara'),A),{ev:arrayUnion('3|out|')}));
  await no(updateDoc(r,{ev:arrayUnion(...Array.from({length:200},(_,i)=>'z'+i))}));
});
test('Section dashboard: report grades by the class teacher, the student reads only their own; roster on the class',async()=>{
  const r=u=>C+'/reports/'+u, v={exps:{'fund:3':{s:'g',m:8,w:10}},at:now()};
  await yes(setDoc(doc(db('tch'),r('ali')),v)); await no(setDoc(doc(db('tch2'),r('ali')),v)); await no(setDoc(doc(db('ali'),r('ali')),v));
  await no(setDoc(doc(db('tch'),r('sara')),{...v,extra:1}));
  await yes(getDoc(doc(db('ali'),r('ali')))); await no(getDoc(doc(db('sara'),r('ali')))); await no(getDoc(doc(db('tch2'),r('ali'))));
  await setDocs(C,{subjectId:'s1'}); await yes(updateDoc(doc(db('tch'),C),{labGroups:{ali:1,sara:1},boards:4,roster:[{u:'ali',n:'ali',g:1,lv:0},{u:'sara',n:'sara',g:1,lv:0}],rosterAt:now()}));
  await no(updateDoc(doc(db('ali'),C),{roster:[]}));
  await yes(getDoc(doc(db('sara'),C)));
});

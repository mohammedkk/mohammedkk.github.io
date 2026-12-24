import {readFileSync} from 'node:fs';
import {test,before,after} from 'node:test';
import {initializeTestEnvironment,assertSucceeds,assertFails} from '@firebase/rules-unit-testing';
import {doc,getDoc,setDoc,updateDoc,deleteDoc,writeBatch,serverTimestamp,deleteField,Timestamp,collection,query,where,limit,getDocs} from 'firebase/firestore';

const examRules=readFileSync('firestore.exam.rules','utf8');
const siteRules=readFileSync('firestore.rules','utf8');
const ownerEmail=examRules.match(/function ownerEmail\(em\) \{ return em in \['([^']+)'\]/)[1];
const identity=(uid,email=uid+'@example.test')=>({email,email_verified:true,firebase:{sign_in_provider:'password'}});
let exam,site;
const dbFor=(env,uid,email)=>env.authenticatedContext(uid,identity(uid,email)).firestore();
const profile=(email,sno)=>({email,name:'Synthetic Test',handle:'synthe',bio:'',role:'sub',...(sno===undefined?{}:{sno})});
before(async()=>{
  exam=await initializeTestEnvironment({projectId:'demo-exam-security',firestore:{rules:examRules}});
  site=await initializeTestEnvironment({projectId:'demo-site-security',firestore:{rules:siteRules}});
});
after(async()=>{await exam?.cleanup();await site?.cleanup()});
test('Site: guests and other users denied, owner of record allowed',async()=>{
  await site.withSecurityRulesDisabled(async c=>{await setDoc(doc(c.firestore(),'users/a'),{name:'Synthetic',email:'a@example.test'});});
  await assertFails(getDoc(doc(site.unauthenticatedContext().firestore(),'users/a')));
  await assertFails(getDoc(doc(dbFor(site,'b'),'users/a')));
  await assertSucceeds(getDoc(doc(dbFor(site,'a'),'users/a')));
});
test('Exam: private numbers restricted to self and developer; blocked accounts denied',async()=>{
  await exam.withSecurityRulesDisabled(async c=>{
    const db=c.firestore();await setDoc(doc(db,'profilePrivate/a'),{sno:'SYNTHETIC-1'});
    await setDoc(doc(db,'blocked/blocked@example.test'),{reason:'test'});
  });
  await assertFails(getDoc(doc(exam.unauthenticatedContext().firestore(),'profilePrivate/a')));
  await assertFails(getDoc(doc(dbFor(exam,'b'),'profilePrivate/a')));
  await assertSucceeds(getDoc(doc(dbFor(exam,'a'),'profilePrivate/a')));
  await assertSucceeds(getDoc(doc(dbFor(exam,'developer',ownerEmail),'profilePrivate/a')));
  await assertFails(getDoc(doc(dbFor(exam,'blocked'),'profilePrivate/blocked')));
  await assertFails(setDoc(doc(dbFor(exam,'b'),'profilePrivate/a'),{sno:'SYNTHETIC-2',at:serverTimestamp()}));
});
test('No new student number in public profile; self can write private number',async()=>{
  const db=dbFor(exam,'new');
  await assertFails(setDoc(doc(db,'profiles/new'),profile('new@example.test','SYNTHETIC-3')));
  await assertSucceeds(setDoc(doc(db,'profiles/new'),profile('new@example.test')));
  await assertSucceeds(setDoc(doc(db,'profilePrivate/new'),{sno:'SYNTHETIC-3',at:serverTimestamp()}));
  await assertFails(updateDoc(doc(db,'profiles/new'),{sno:'SYNTHETIC-3'}));
});
test('Legacy migration: unpreserved removal denied, atomic copy and delete allowed, reintroduction denied',async()=>{
  await exam.withSecurityRulesDisabled(c=>setDoc(doc(c.firestore(),'profiles/legacy'),profile('legacy@example.test','SYNTHETIC-4')));
  const db=dbFor(exam,'legacy');
  await assertFails(updateDoc(doc(db,'profiles/legacy'),{sno:deleteField()}));
  const b=writeBatch(db);
  b.set(doc(db,'profilePrivate/legacy'),{sno:'SYNTHETIC-4',at:serverTimestamp()});
  b.update(doc(db,'profiles/legacy'),{sno:deleteField()});
  await assertSucceeds(b.commit());
  await assertFails(updateDoc(doc(db,'profiles/legacy'),{sno:'SYNTHETIC-4'}));
});
test('Developer migration cannot remove number without preserving the exact value',async()=>{
  await exam.withSecurityRulesDisabled(c=>setDoc(doc(c.firestore(),'profiles/legacy2'),profile('legacy2@example.test','SYNTHETIC-5')));
  const db=dbFor(exam,'developer',ownerEmail);
  const wrong=writeBatch(db);
  wrong.set(doc(db,'profilePrivate/legacy2'),{sno:'WRONG',at:serverTimestamp()});
  wrong.update(doc(db,'profiles/legacy2'),{sno:deleteField()});
  await assertFails(wrong.commit());
  const good=writeBatch(db);
  good.set(doc(db,'profilePrivate/legacy2'),{sno:'SYNTHETIC-5',at:serverTimestamp()});
  good.update(doc(db,'profiles/legacy2'),{sno:deleteField()});
  await assertSucceeds(good.commit());
});
test('Audit is owner-only and append-only',async()=>{
  const db=dbFor(exam,'developer',ownerEmail),bad=dbFor(exam,'b');
  const event={action:'profile-number-migration',uid:'developer',at:serverTimestamp(),moved:1,skipped:0};
  await assertFails(setDoc(doc(bad,'securityAudit/no'),event));
  await assertSucceeds(setDoc(doc(db,'securityAudit/yes'),event));
  await assertFails(getDoc(doc(bad,'securityAudit/yes')));
  await assertFails(updateDoc(doc(db,'securityAudit/yes'),{moved:2}));
  await assertFails(deleteDoc(doc(db,'securityAudit/yes')));
});

test('Site: blocked and unverified users cannot read lab activity, verified owner can',async()=>{
  await site.withSecurityRulesDisabled(async c=>{
    const db=c.firestore();
    await setDoc(doc(db,'labtime/locked@example.test'),{app:10});
    await setDoc(doc(db,'labtime/locked@example.test/labs/demo'),{total:10});
    await setDoc(doc(db,'blocked/locked@example.test'),{reason:'synthetic'});
    await setDoc(doc(db,'labtime/valid@example.test'),{app:10});
  });
  const locked=dbFor(site,'locked');
  await assertFails(getDoc(doc(locked,'labtime/locked@example.test')));
  await assertFails(getDoc(doc(locked,'labtime/locked@example.test/labs/demo')));
  const u=site.authenticatedContext('valid',{email:'valid@example.test',email_verified:false,firebase:{sign_in_provider:'password'}}).firestore();
  await assertFails(getDoc(doc(u,'labtime/valid@example.test')));
  await assertSucceeds(getDoc(doc(dbFor(site,'valid'),'labtime/valid@example.test')));
});

function unverified(env,uid,email=uid+'@example.test') {
  return env.authenticatedContext(uid,{email,email_verified:false,firebase:{sign_in_provider:'password'}}).firestore();
}
test('Site: verified invitee only, including unread invitation deletion',async()=>{
  await site.withSecurityRulesDisabled(c=>setDoc(doc(c.firestore(),'invites/invitee@example.test/g/groupA'),{name:'Synthetic',code:'TESTCODE00'}));
  const path='invites/invitee@example.test/g/groupA';
  await assertFails(getDoc(doc(unverified(site,'invitee'),path)));
  await assertFails(deleteDoc(doc(unverified(site,'invitee'),path)));
  await assertFails(getDoc(doc(dbFor(site,'other'),path)));
  const db=dbFor(site,'invitee');
  await assertSucceeds(getDoc(doc(db,path)));
  await assertSucceeds(deleteDoc(doc(db,path)));
});
test('Site: group contents require a verified current member and a live parent group',async()=>{
  await site.withSecurityRulesDisabled(async c=>{
    const db=c.firestore();
    await setDoc(doc(db,'groups/liveA'),{by:'maker',name:'Synthetic',code:'TESTCODE00'});
    for (const g of ['liveA','deletedA']) {
      await setDoc(doc(db,'groups/'+g+'/members/memberA'),{name:'Synthetic'});
      await setDoc(doc(db,'groups/'+g+'/msgs/msgA'),{uid:'maker',text:'Synthetic'});
      await setDoc(doc(db,'groups/'+g+'/files/fileA'),{u:'maker',d:'Synthetic'});
    }
  });
  const good=dbFor(site,'memberA'),bad=dbFor(site,'outsider'),un=unverified(site,'memberA');
  for(const sub of ['msgs/msgA','files/fileA','members/memberA']){
    await assertSucceeds(getDoc(doc(good,'groups/liveA/'+sub)));
    await assertFails(getDoc(doc(bad,'groups/liveA/'+sub)));
    await assertFails(getDoc(doc(un,'groups/liveA/'+sub)));
    await assertFails(getDoc(doc(good,'groups/deletedA/'+sub)));
  }
  await assertFails(setDoc(doc(good,'groups/deletedA/msgs/newA'),{uid:'memberA',name:'Synthetic',text:'Synthetic',at:serverTimestamp()}));
  await assertSucceeds(setDoc(doc(good,'groups/liveA/msgs/newA'),{uid:'memberA',name:'Synthetic',text:'Synthetic',at:serverTimestamp()}));
});
test('Site: unverified accounts cannot write email-keyed activity',async()=>{
  const em='timer@example.test';
  await site.withSecurityRulesDisabled(c=>setDoc(doc(c.firestore(),'users/timer'),{usageMin:2}));
  const good=dbFor(site,'timer'),bad=unverified(site,'timer');
  const score={uid:'timer',app:2,lab:1,done:0,points:3,at:serverTimestamp()};
  const activity={title:'Synthetic',kind:'lab',total:25,exps:{},at:serverTimestamp()};
  await assertFails(setDoc(doc(bad,'labtime/'+em),score));
  await assertFails(setDoc(doc(bad,'labtime/'+em+'/labs/demo'),activity));
  await assertSucceeds(setDoc(doc(good,'labtime/'+em),score));
  await assertSucceeds(setDoc(doc(good,'labtime/'+em+'/labs/demo'),activity));
});
test('Site: subscription activation needs a verified email and the matching atomic voucher',async()=>{
  const em='subscriber@example.test',code='SYNTHETIC123',sp='subs/'+em,vp='vouchers/'+code;
  await site.withSecurityRulesDisabled(c=>setDoc(doc(c.firestore(),vp),{months:1,usedBy:null}));
  const good=dbFor(site,'subscriber'),bad=unverified(site,'subscriber');
  const sub={until:Timestamp.fromMillis(Date.now()+29*864e5),code,by:'code',at:serverTimestamp()};
  const use={usedBy:em,usedAt:serverTimestamp()};
  const redeem=db=>{const b=writeBatch(db);b.set(doc(db,sp),sub);b.update(doc(db,vp),use);return b.commit()};
  await assertFails(getDoc(doc(bad,vp)));
  await assertFails(redeem(bad));
  await assertFails(setDoc(doc(good,sp),sub));
  await assertFails(updateDoc(doc(good,vp),use));
  await assertSucceeds(redeem(good));
  await assertFails(redeem(good));
  await assertFails(getDoc(doc(bad,sp)));
  await assertFails(getDoc(doc(dbFor(site,'outsider'),vp)));
  await assertSucceeds(getDoc(doc(good,sp)));
});
test('Site: WhatsApp approval is developer-only and submitted email matches auth',async()=>{
  const em='phoneuser@example.test',p='phones/phoneuser',good=dbFor(site,'phoneuser'),admin=dbFor(site,'developer',ownerEmail);
  const pending={phone:'+15555550100',via:'wa',status:'pending',code:'123456',name:'Synthetic',email:em,at:serverTimestamp()};
  await assertFails(setDoc(doc(good,p),{...pending,email:'wrong@example.test'}));
  await assertFails(setDoc(doc(good,p),{...pending,status:'ok'}));
  await assertSucceeds(setDoc(doc(good,p),pending));
  await assertFails(updateDoc(doc(good,p),{status:'ok',okAt:serverTimestamp()}));
  await assertFails(getDoc(doc(dbFor(site,'outsider'),p)));
  await assertSucceeds(updateDoc(doc(admin,p),{status:'ok',okAt:serverTimestamp()}));
  await assertSucceeds(getDoc(doc(good,p)));
});
test('Exam: students cannot grant teacher status, read answer bank, or write their own marks',async()=>{
  const st=dbFor(exam,'learner'),t=dbFor(exam,'lecturer');
  await exam.withSecurityRulesDisabled(async c=>{
    const db=c.firestore();
    await setDoc(doc(db,'teachers/lecturer@example.test'),{banks:['bankA']});
    await setDoc(doc(db,'approved/learner@example.test'),{by:'lecturer@example.test'});
    await setDoc(doc(db,'examBanks/bankA'),{ownerEmail:'lecturer@example.test',questions:[]});
    await setDoc(doc(db,'examBanks/bankB'),{ownerEmail:'someone@example.test',questions:[]});
    await setDoc(doc(db,'examResults/learner/r/testA'),{sid:'testA',mark:4,weight:10});
  });
  await assertFails(setDoc(doc(st,'teachers/learner@example.test'),{banks:['bankA']}));
  await assertFails(getDoc(doc(st,'examBanks/bankA')));
  await assertSucceeds(getDoc(doc(t,'examBanks/bankA')));
  await assertFails(getDoc(doc(t,'examBanks/bankB')));
  await assertSucceeds(getDoc(doc(st,'examResults/learner/r/testA')));
  await assertFails(updateDoc(doc(st,'examResults/learner/r/testA'),{mark:10}));
  await assertFails(getDoc(doc(dbFor(exam,'other'),'examResults/learner/r/testA')));
});

test('Site: an accepted phone check follows the confirmed email to an account made again, and nobody else',async()=>{
  const em='again@example.test',ok={phone:'+9647800000001',via:'wa',status:'ok',code:'123456',name:'S',email:em,at:Timestamp.now(),okAt:Timestamp.now()};
  await site.withSecurityRulesDisabled(c=>setDoc(doc(c.firestore(),'phones/oldid'),ok));
  const mine=(db,e)=>getDocs(query(collection(db,'phones'),where('email','==',e),limit(5)));
  const back=dbFor(site,'newid',em);
  const got=await assertSucceeds(mine(back,em));
  if(got.size!==1)throw new Error('record not found by email');
  await assertSucceeds(getDoc(doc(back,'phones/newid')));
  await assertFails(mine(dbFor(site,'stranger'),em));
  await assertFails(getDoc(doc(dbFor(site,'stranger'),'phones/oldid')));
  await assertFails(getDocs(collection(back,'phones')));
  await assertFails(updateDoc(doc(back,'phones/oldid'),{phone:'+9647800000002'}));
  const unconfirmed=site.authenticatedContext('fake',{...identity('fake',em),email_verified:false}).firestore();
  await assertFails(mine(unconfirmed,em));
});

test('Exam: attempts validate server timestamps, unique paper IDs, and safe photos',async()=>{
  const sid='syntheticRunning',uid='examlearner',em=uid+'@example.test';
  await exam.withSecurityRulesDisabled(async c=>{
    const db=c.firestore();
    await setDoc(doc(db,'approved/'+em),{by:ownerEmail});
    await setDoc(doc(db,'exams/'+sid),{ownerEmail,owner:'developer',status:'running',startAt:Timestamp.fromMillis(Date.now()-30000),dur:10,bank:'synthetic',classId:'',groupId:''});
  });
  const db=dbFor(exam,uid),path='exams/'+sid+'/att/'+uid;
  const attempt={uid,name:'Synthetic Student',stage:'1',joined:serverTimestamp(),ans:{},exits:0,done:false};
  await assertFails(setDoc(doc(db,path),{...attempt,joined:Timestamp.fromMillis(0)}));
  await assertFails(setDoc(doc(db,path),{...attempt,ans:[]}));
  await assertSucceeds(setDoc(doc(db,path),attempt));
  await assertFails(updateDoc(doc(db,path),{ids:['q1','q1']}));
  await assertFails(updateDoc(doc(db,path),{ids:{q1:1}}));
  await assertFails(updateDoc(doc(db,path),{forced:'untrusted'}));
  await assertFails(updateDoc(doc(db,path),{photo:'not boolean'}));
  await assertSucceeds(updateDoc(doc(db,path),{ids:['q1','q2'],started:serverTimestamp()}));
  const photoPath='exams/'+sid+'/photo/'+uid;
  await assertFails(setDoc(doc(db,photoPath),{img:'not an image',at:serverTimestamp()}));
  await assertFails(setDoc(doc(db,photoPath),{img:'data:image/jpeg;base64,AAA" invalid',at:serverTimestamp()}));
  await assertSucceeds(setDoc(doc(db,photoPath),{img:'data:image/jpeg;base64,AQID',at:serverTimestamp()}));
  await assertSucceeds(updateDoc(doc(db,path),{done:true,doneAt:serverTimestamp(),ans:{q1:1},ids:['q1','q2']}));
  await assertFails(updateDoc(doc(db,path),{ans:{q1:2}}));
});
test('Exam: hybrid submissions cannot be replaced or sent as another account',async()=>{
  const sid='syntheticHybrid',uid='hybridlearner',em=uid+'@example.test';
  await exam.withSecurityRulesDisabled(async c=>{
    const db=c.firestore();
    await setDoc(doc(db,'approved/'+em),{by:ownerEmail});
    await setDoc(doc(db,'exams/'+sid),{ownerEmail,owner:'developer',status:'hybrid',classId:'',groupId:'',bank:'synthetic'});
  });
  const db=dbFor(exam,uid),p='exams/'+sid+'/sub/'+uid;
  await assertFails(setDoc(doc(db,p),{p:'not a result',at:serverTimestamp()}));
  await assertFails(setDoc(doc(db,'exams/'+sid+'/sub/other'),{p:'EXR1:ABC',at:serverTimestamp()}));
  await assertSucceeds(setDoc(doc(db,p),{p:'EXR1:ABC',at:serverTimestamp()}));
  await assertSucceeds(setDoc(doc(db,p),{p:'EXR1:ABC',at:serverTimestamp()}));
  await assertFails(setDoc(doc(db,p),{p:'EXR1:DEF',at:serverTimestamp()}));
});
test('Exam: profile photos accept only raster data, not injected HTML or remote URLs',async()=>{
  const db=dbFor(exam,'photoeligible'),p='profiles/photoeligible',base=profile('photoeligible@example.test');
  await assertFails(setDoc(doc(db,p),{...base,photo:'data:image/jpeg;base64,AAA" invalid'}));
  await assertFails(setDoc(doc(db,p),{...base,photo:'https://example.test/avatar'}));
  await assertSucceeds(setDoc(doc(db,p),{...base,photo:'data:image/jpeg;base64,AQID'}));
});
test('Verification requests: open to a plain user, closed to a verified student or teacher',async()=>{
  await exam.withSecurityRulesDisabled(async c=>{const db=c.firestore();
    await setDoc(doc(db,'approved/vstu@example.test'),{name:'Synthetic'});await setDoc(doc(db,'teachers/vtch@example.test'),{name:'Synthetic',banks:[]});
    await setDoc(doc(db,'studentRequests/vstu@example.test'),{email:'vstu@example.test',status:'pending',to:''});});
  const s=em=>({email:em,status:'pending',to:''}),t=em=>({email:em,status:'pending'});
  await assertSucceeds(setDoc(doc(dbFor(exam,'plain'),'studentRequests/plain@example.test'),s('plain@example.test')));
  await assertSucceeds(setDoc(doc(dbFor(exam,'plain'),'teacherRequests/plain@example.test'),t('plain@example.test')));
  for(const u of ['vstu','vtch']){const em=u+'@example.test',db=dbFor(exam,u);
    await assertFails(setDoc(doc(db,'studentRequests/'+em),s(em)));
    await assertFails(setDoc(doc(db,'teacherRequests/'+em),t(em)));}
  await assertSucceeds(updateDoc(doc(dbFor(exam,'developer',ownerEmail),'studentRequests/vstu@example.test'),{status:'approved'}));
});

test('Automatic student verification respects settings; teachers must be manually approved',async()=>{
  const set=(stu,tch,ms=864e5)=>exam.withSecurityRulesDisabled(c=>setDoc(doc(c.firestore(),'settings/verify'),{stu:{on:stu,until:Timestamp.fromMillis(Date.now()+ms)},tch:{on:tch,until:Timestamp.fromMillis(Date.now()+ms)}}));
  const S={name:'علي حسن كاظم',univ:'جامعة واسط',college:'الهندسة',dept:'الكهرباء',spec:'قدرة',stage:'الثانية',section:'أ',shift:'صباحي'};
  const D={name:'علي حسن كاظم',title:'مدرس',inst:'جامعة واسط',college:'الهندسة',dept:'الكهرباء',spec:'قدرة',examSubj:'القياسات'};
  const stu=(u,x={})=>{const em=u+'@example.test',db=dbFor(exam,u),b=writeBatch(db),r={...S,...x};b.set(doc(db,'studentRequests/'+em),{...r,email:em,status:'auto',to:'',at:serverTimestamp()});b.set(doc(db,'approved/'+em),{...r,by:'auto',via:'auto',at:serverTimestamp()});return b.commit();};
  const tch=(u,em,x={},banks=[])=>{const db=dbFor(exam,u,em),b=writeBatch(db),r={...D,...x};b.set(doc(db,'teacherRequests/'+em),{...r,email:em,status:'auto',at:serverTimestamp()});b.set(doc(db,'teachers/'+em),{...r,banks,by:'auto',via:'auto',at:serverTimestamp()});b.set(doc(db,'teacherDir/'+em),r);return b.commit();};
  await assertFails(stu('au0'));
  await set(false,false);await assertFails(stu('au1'));await assertFails(tch('at1','at1@uni.edu.iq'));
  await set(true,true,-1000);await assertFails(stu('au2'));
  await set(true,true);
  await assertFails(stu('au3',{name:'علي'}));await assertFails(stu('au3',{stage:'x'}));await assertFails(stu('au3',{dept:''}));
  await assertSucceeds(stu('au3'));
  await assertFails(setDoc(doc(dbFor(exam,'au4'),'approved/au4@example.test'),{...S,by:'auto',via:'auto',at:serverTimestamp()}));
  await assertFails(tch('at2','at2@gmail.com'));await assertFails(tch('at3','at3@std.uni.edu.iq'));await assertFails(tch('at4','at4@uni.edu.iq',{},['bank1']));
  await assertFails(tch('at5','at5@uni.edu.iq'));
  await assertSucceeds(setDoc(doc(dbFor(exam,'at5','at5@uni.edu.iq'),'teacherRequests/at5@uni.edu.iq'),{...D,email:'at5@uni.edu.iq',status:'pending'}));
  await assertSucceeds(setDoc(doc(dbFor(exam,'developer',ownerEmail),'teachers/at5@uni.edu.iq'),{...D,banks:[],by:ownerEmail,at:serverTimestamp()}));
  await assertFails(tch('au3','au3@example.test'));
  await assertFails(setDoc(doc(dbFor(exam,'au5'),'settings/verify'),{stu:{on:true}}));
  await assertSucceeds(setDoc(doc(dbFor(exam,'developer',ownerEmail),'settings/verify'),{stu:{on:false,until:Timestamp.now()}},{merge:true}));
});

test('Exam: ordinary directory searches capped; teacher/admin can list; guests denied',async()=>{
  await exam.withSecurityRulesDisabled(c=>setDoc(doc(c.firestore(),'profiles/directory-test'),profile('directory@example.test')));
  const db=dbFor(exam,'directory-reader');
  await assertFails(getDocs(collection(db,'profiles')));
  await assertFails(getDocs(query(collection(db,'profiles'),limit(9))));
  await assertSucceeds(getDocs(query(collection(db,'profiles'),limit(8))));
  await assertSucceeds(getDoc(doc(db,'profiles/directory-test')));
  await assertSucceeds(getDocs(collection(dbFor(exam,'developer',ownerEmail),'profiles')));
});
test('Site: alert writes require atomic quota and cannot flood or impersonate; webhook config private',async()=>{
  const db=dbFor(site,'alert-user'), payload={kind:'deny',detail:'Synthetic test',page:'/',name:'Test',email:'alert-user@example.test',uid:'alert-user',ua:'test',seen:false,at:serverTimestamp()};
  const first=doc(collection(db,'alerts')), second=doc(collection(db,'alerts')), quota=doc(db,'alertQuota/alert-user/kinds/deny');
  await assertFails(setDoc(first,payload));
  const batch=writeBatch(db);batch.set(first,payload);batch.set(quota,{at:serverTimestamp(),alertId:first.id});await assertSucceeds(batch.commit());
  const again=writeBatch(db);again.set(second,payload);again.set(quota,{at:serverTimestamp(),alertId:second.id});await assertFails(again.commit());
  await assertFails(getDoc(first));
  await assertSucceeds(getDoc(doc(dbFor(site,'developer',ownerEmail),first.path)));
  await assertFails(getDoc(doc(db,'config/alerts')));
  await assertSucceeds(getDoc(doc(dbFor(site,'developer',ownerEmail),'config/alerts')));
});

test('Teacher academic page: only the verified teacher writes it; every verified user reads it; guests do not',async()=>{
  await exam.withSecurityRulesDisabled(c=>setDoc(doc(c.firestore(),'teachers/prof@example.test'),{name:'Synthetic',banks:[]}));
  const T=dbFor(exam,'prof'),S=dbFor(exam,'reader'),card=(x={})=>({email:'prof@example.test',name:'Synthetic',links:{orcid:'0000-0002-1825-0097',scholar:''},kw:['x'],st:{w:1,c:2,h:1,i:0},sync:Timestamp.now(),at:serverTimestamp(),...x});
  const works=(x={})=>({name:'',about:'',kw:[],emp:[],edu:[],pubs:[{t:'A',k:'art',s:'ORCID'}],man:[],books:[{t:'B'}],hide:[],at:Timestamp.now(),...x});
  const b=writeBatch(T);b.set(doc(T,'teacherPages/prof'),card());b.set(doc(T,'teacherPages/prof/data/works'),works());await assertSucceeds(b.commit());
  await assertSucceeds(getDocs(collection(S,'teacherPages')));
  await assertSucceeds(getDoc(doc(S,'teacherPages/prof/data/works')));
  await assertFails(getDoc(doc(exam.unauthenticatedContext().firestore(),'teacherPages/prof')));
  await assertFails(setDoc(doc(S,'teacherPages/prof'),card()));
  await assertFails(setDoc(doc(S,'teacherPages/prof/data/works'),works()));
  await assertFails(setDoc(doc(S,'teacherPages/reader'),card({email:'reader@example.test'})));
  await assertFails(setDoc(doc(T,'teacherPages/prof'),card({email:'other@example.test'})));
  await assertFails(setDoc(doc(T,'teacherPages/prof'),card({links:{orcid:'javascript:alert(1)'}})));
  await assertFails(setDoc(doc(T,'teacherPages/prof'),card({links:{site:'x'}})));
  await assertSucceeds(setDoc(doc(T,'teacherPages/prof'),card({links:{baheth:'staff.uowasit.edu.iq/some.one'}})));
  await assertFails(setDoc(doc(T,'teacherPages/prof'),card({links:{baheth:'evilauiqplatform.com/x'}})));
  await assertFails(setDoc(doc(T,'teacherPages/prof'),card({links:{baheth:'staff.edu.iq.evil.com/x'}})));
  await assertSucceeds(setDoc(doc(T,'teacherPages/prof/data/works'),works({rp:{title:'T',courses:['c'],at:Timestamp.now()}})));
  await assertFails(setDoc(doc(T,'teacherPages/prof/data/works'),works({rp:{phone:'0'}})));
  await assertFails(setDoc(doc(T,'teacherPages/prof/data/works'),works({pubs:Array(151).fill({t:'x'})})));
  await assertFails(deleteDoc(doc(S,'teacherPages/prof')));
});
test('Teachers list: a student reads the directory and looks profiles up by email, eight at most',async()=>{
  const S=dbFor(exam,'reader');
  await assertSucceeds(getDocs(collection(S,'teacherDir')));
  await assertSucceeds(getDocs(query(collection(S,'profiles'),where('email','in',['prof@example.test','x@example.test']),limit(8))));
  await assertFails(getDocs(query(collection(S,'profiles'),where('email','in',['prof@example.test']))));
});
test('the assistant\'s notes: a signed-in person files one about themself; only the developer reads it', async()=>{
  for (const kind of ['help','helpask','helpok']) {
    const db=dbFor(site,'help-user','help@example.test'), ref=doc(collection(db,'alerts')), b=writeBatch(db);
    b.set(ref,{kind,detail:'x',page:'/vlab/fund/',name:'n',email:'help@example.test',uid:'help-user',ua:'t',seen:false,at:serverTimestamp()});
    b.set(doc(db,`alertQuota/help-user/kinds/${kind}`),{at:serverTimestamp(),alertId:ref.id});
    await assertSucceeds(b.commit()); await assertFails(getDoc(ref));
  }
});

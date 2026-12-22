import {readFileSync} from 'node:fs';
import {test,before,after} from 'node:test';
import {initializeTestEnvironment,assertSucceeds,assertFails} from '@firebase/rules-unit-testing';
import {doc,getDoc,setDoc,updateDoc,deleteDoc,writeBatch,serverTimestamp,deleteField} from 'firebase/firestore';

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

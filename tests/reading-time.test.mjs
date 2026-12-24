// Reading time in the library (labtime/{email}/read/{book}) and the level card that counts it (labtime/{email}.read).
import {readFileSync} from 'node:fs';
import {test,before,beforeEach,after} from 'node:test';
import {initializeTestEnvironment,assertSucceeds as yes,assertFails as no} from '@firebase/rules-unit-testing';
import {doc,setDoc,updateDoc,getDoc,serverTimestamp as now,increment,Timestamp} from 'firebase/firestore';
let env; const mail=u=>u+'@example.test';
const who=u=>({email:mail(u),email_verified:true,firebase:{sign_in_provider:'password'}});
const db=u=>env.authenticatedContext(u,who(u)).firestore();
const R=u=>'labtime/'+mail(u)+'/read/bs-0011223344556677';
before(async()=>{env=await initializeTestEnvironment({projectId:'demo-reading-time',firestore:{rules:readFileSync('firestore.rules','utf8')}});});
after(async()=>{await env?.cleanup();});
beforeEach(async()=>{await env.clearFirestore(); await env.withSecurityRulesDisabled(async x=>{await setDoc(doc(x.firestore(),'users/ali'),{email:mail('ali'),usageMin:120});});});
test('Reading time: a person starts their own record with at most 75 s',async()=>{
  await yes(setDoc(doc(db('ali'),R('ali')),{book:'b001',title:'Circuits',total:60,start:now(),at:now()}));
  await no(setDoc(doc(db('sara'),R('ali')),{book:'b001',title:'Circuits',total:60,start:now(),at:now()}));
  await no(setDoc(doc(db('ali'),R('ali')+'x'),{book:'b001',title:'Circuits',total:600,start:now(),at:now()}));
  await no(setDoc(doc(db('ali'),R('ali')+'y'),{book:'b001',title:'Circuits',total:10,start:now(),at:now(),extra:1}));
  await yes(getDoc(doc(db('ali'),R('ali'))));
  await no(getDoc(doc(db('sara'),R('ali'))));
});
test('Reading time: adds at most 75 s, once in 50 s, and keeps the start date',async()=>{
  const old=Timestamp.fromMillis(Date.now()-120000);
  await env.withSecurityRulesDisabled(async x=>{await setDoc(doc(x.firestore(),R('ali')),{book:'b001',title:'Circuits',total:60,start:old,at:old});});
  await no(updateDoc(doc(db('ali'),R('ali')),{total:increment(200),at:now()}));
  await no(updateDoc(doc(db('ali'),R('ali')),{total:increment(30),at:now(),start:now()}));
  await no(updateDoc(doc(db('ali'),R('ali')),{total:increment(-30),at:now()}));
  await yes(updateDoc(doc(db('ali'),R('ali')),{title:'Circuits',total:increment(70),at:now()}));
  await no(updateDoc(doc(db('ali'),R('ali')),{total:increment(10),at:now()}));   // again within 50 s
});
test('Level card: points = app + lab + read + 30 × done, and read within the app time',async()=>{
  const C='labtime/'+mail('ali');
  await yes(setDoc(doc(db('ali'),C),{uid:'ali',app:120,lab:30,read:40,done:1,points:220,at:now()}));
  await no(setDoc(doc(db('ali'),C),{uid:'ali',app:120,lab:30,read:40,done:1,points:180,at:now()}));
  await no(setDoc(doc(db('ali'),C),{uid:'ali',app:120,lab:30,read:500,done:0,points:650,at:now()}));
  await yes(setDoc(doc(db('ali'),C),{uid:'ali',app:120,lab:30,done:1,points:180,at:now()}));   // older pages, without read
});

// Message status (sent / delivered / seen) on the real rules: private chats (exam project) and work-group members (site project).
// Each member records only their own delivered/seen time, and only as a time; sending and reading keep working.
import {readFileSync} from 'node:fs';
import {test,before,beforeEach,after} from 'node:test';
import {initializeTestEnvironment,assertSucceeds as yes,assertFails as no} from '@firebase/rules-unit-testing';
import {doc,setDoc,updateDoc,getDoc,serverTimestamp as now,increment,deleteField} from 'firebase/firestore';
let exam,site; const mail=u=>u+'@example.test';
const who=u=>({email:mail(u),email_verified:true,firebase:{sign_in_provider:'password'}});
const xdb=u=>exam.authenticatedContext(u,who(u)).firestore(), sdb=u=>site.authenticatedContext(u,who(u)).firestore();
const CH='chats/ali_sara', GM='groups/g1/members/';
before(async()=>{
  exam=await initializeTestEnvironment({projectId:'demo-msg-status-exam',firestore:{rules:readFileSync('firestore.exam.rules','utf8')}});
  site=await initializeTestEnvironment({projectId:'demo-msg-status-site',firestore:{rules:readFileSync('firestore.rules','utf8')}});
});
after(async()=>{await exam?.cleanup();await site?.cleanup();});
beforeEach(async()=>{
  await exam.clearFirestore(); await site.clearFirestore();
  await exam.withSecurityRulesDisabled(async x=>{await setDoc(doc(x.firestore(),CH),{members:['ali','sara'],last:'hi',at:now(),by:'ali',unread:{sara:1}});});
  await site.withSecurityRulesDisabled(async x=>{const d=x.firestore();
    await setDoc(doc(d,'groups/g1'),{name:'G',by:'ali',byName:'ali',code:'ABCDEFGHIJ',at:now()});
    for(const u of ['ali','sara'])await setDoc(doc(d,GM+u),{name:u,email:mail(u),code:'ABCDEFGHIJ',lastSeen:now(),at:now()});});
});
test('Private chat: a member records their own delivered and seen times',async()=>{
  await yes(updateDoc(doc(xdb('sara'),CH),{'dlv.sara':now()}));
  await yes(updateDoc(doc(xdb('sara'),CH),{'seen.sara':now(),'dlv.sara':now(),'unread.sara':0}));
  const c=(await getDoc(doc(xdb('ali'),CH))).data(); if(!c.seen?.sara||!c.dlv?.sara) throw new Error('the sender cannot read the status');
});
test('Private chat: nobody records status for the other member, or a value that is not a time',async()=>{
  await no(updateDoc(doc(xdb('ali'),CH),{'seen.sara':now()}));
  await no(updateDoc(doc(xdb('ali'),CH),{'dlv.sara':now()}));
  await no(updateDoc(doc(xdb('sara'),CH),{'seen.sara':'yesterday'}));
  await no(updateDoc(doc(xdb('sara'),CH),{'dlv.sara':12345}));
  await no(updateDoc(doc(xdb('zed'),CH),{'dlv.zed':now()}));
  await no(updateDoc(doc(xdb('sara'),CH),{dlv:{sara:now(),ali:now()}}));
});
test('Private chat: sending a reply still works next to the status fields',async()=>{
  await yes(updateDoc(doc(xdb('sara'),CH),{'seen.sara':now()}));
  await yes(updateDoc(doc(xdb('sara'),CH),{last:'thanks',at:now(),by:'sara','unread.ali':increment(1)}));
  await no(updateDoc(doc(xdb('sara'),CH),{members:['sara','zed']}));
});
test('Group: a member records their own delivered and seen times only',async()=>{
  await yes(updateDoc(doc(sdb('sara'),GM+'sara'),{dlv:now()}));
  await yes(updateDoc(doc(sdb('sara'),GM+'sara'),{seen:now(),dlv:now()}));
  await no(updateDoc(doc(sdb('sara'),GM+'ali'),{seen:now()}));
  await no(updateDoc(doc(sdb('sara'),GM+'sara'),{seen:'now'}));
  await yes(getDoc(doc(sdb('ali'),GM+'sara')));
  await no(getDoc(doc(sdb('zed'),GM+'sara')));
});
// Reactions: one emoji per member on a message, from the fixed set; only the member's own key; nothing else on the message changes.
test('Reactions: private chat message',async()=>{
  const M=CH+'/m/m1'; await exam.withSecurityRulesDisabled(async x=>{await setDoc(doc(x.firestore(),M),{from:'ali',text:'hi',at:now()});});
  await yes(updateDoc(doc(xdb('sara'),M),{'r.sara':'👍'}));
  await yes(updateDoc(doc(xdb('ali'),M),{'r.ali':'❤️'}));
  await yes(updateDoc(doc(xdb('sara'),M),{'r.sara':deleteField()}));
  await no(updateDoc(doc(xdb('sara'),M),{'r.ali':'😂'}));
  await no(updateDoc(doc(xdb('sara'),M),{'r.sara':'💩'}));
  await no(updateDoc(doc(xdb('sara'),M),{text:'changed'}));
  await no(updateDoc(doc(xdb('zed'),M),{'r.zed':'👍'}));
});
test('Reactions: group message',async()=>{
  const M='groups/g1/msgs/m1'; await site.withSecurityRulesDisabled(async x=>{await setDoc(doc(x.firestore(),M),{uid:'ali',name:'ali',text:'hi',at:now()});});
  await yes(updateDoc(doc(sdb('sara'),M),{'r.sara':'✅'}));
  await yes(updateDoc(doc(sdb('sara'),M),{'r.sara':deleteField()}));
  await no(updateDoc(doc(sdb('sara'),M),{'r.ali':'👍'}));
  await no(updateDoc(doc(sdb('sara'),M),{'r.sara':'hello'}));
  await no(updateDoc(doc(sdb('sara'),M),{text:'changed'}));
  await no(updateDoc(doc(sdb('zed'),M),{'r.zed':'👍'}));
});
// Replies: a message may quote the one it answers ({id, t ≤140, n ≤60}); nothing else may ride along.
test('Replies: private chat and group',async()=>{
  const rp={id:'m1',t:'السلام عليكم',n:'علي'};
  await yes(setDoc(doc(xdb('sara'),CH+'/m/r1'),{from:'sara',text:'وعليكم السلام',at:now(),rp}));
  await no(setDoc(doc(xdb('sara'),CH+'/m/r2'),{from:'sara',text:'x',at:now(),rp:{id:'m1',t:'a'.repeat(141)}}));
  await no(setDoc(doc(xdb('sara'),CH+'/m/r3'),{from:'sara',text:'x',at:now(),rp:{id:'m1',extra:1}}));
  await no(setDoc(doc(xdb('sara'),CH+'/m/r4'),{from:'sara',text:'x',at:now(),rp:'m1'}));
  await yes(setDoc(doc(sdb('sara'),'groups/g1/msgs/r1'),{uid:'sara',name:'sara',text:'تمام',at:now(),rp}));
  await no(setDoc(doc(sdb('sara'),'groups/g1/msgs/r2'),{uid:'sara',name:'sara',text:'x',at:now(),rp:{id:''}}));
});

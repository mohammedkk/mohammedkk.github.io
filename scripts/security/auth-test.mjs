import {performance} from 'node:perf_hooks';
const host='http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:';
const call=async(action,body)=>{const r=await fetch(host+action+'?key=fake-emulator-only',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});if(!r.ok)throw new Error(action+' '+r.status+' '+await r.text());return r.json()};
const accounts=Array.from({length:100},(_,i)=>({email:'audit-'+i+'@example.test',password:'TestOnly-Password-2026!',returnSecureToken:true}));
let t=performance.now();const created=await Promise.all(accounts.map(a=>call('signUp',a)));if(new Set(created.map(x=>x.localId)).size!==100)throw new Error('Duplicate account ID');console.log('PASS 100 signups',Math.round(performance.now()-t),'ms');
t=performance.now();const signed=await Promise.all(accounts.map(a=>call('signInWithPassword',a)));if(signed.some((x,i)=>x.localId!==created[i].localId||!x.idToken))throw new Error('Wrong login');console.log('PASS 100 sign-ins',Math.round(performance.now()-t),'ms');
let refused=false;try{await call('signUp',accounts[0])}catch(e){refused=true}if(!refused)throw new Error('Duplicate email accepted');console.log('PASS duplicate email denied');

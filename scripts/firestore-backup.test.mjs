import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm,readdir,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {documents,encryptBackup,verifyBackup} from './firestore-backup.mjs';
const project='ee-hub-59690',readTime='2026-12-22T18:00:00Z',passphrase='synthetic-passphrase-only';
const prefix=`projects/${project}/databases/(default)/documents/`;
const doc=(path)=>({name:prefix+path,createTime:readTime,updateTime:readTime,fields:{name:{stringValue:'SYNTHETIC-PRIVATE'},byte:{bytesValue:'AQID'},num:{integerValue:'9007199254740993'}}});
test('recursive read preserves typed values and pins time across pages',async()=>{
 const pages=[{documents:[doc('a/b')],nextPageToken:'next'},{documents:[doc('a/missing/x/y')]}];let n=0;
 const fetchImpl=async(url,opts)=>{assert.equal(url.hostname,'firestore.googleapis.com');assert.equal(url.searchParams.get('recursive'),'true');assert.equal(url.searchParams.get('readTime'),readTime);assert.equal(url.searchParams.get('pageToken'),n?'next':null);assert.equal(opts.headers.Authorization,'Bearer fake');assert.equal(opts.method,undefined);return {ok:true,json:async()=>pages[n++]}};
 const found=[];for await(const x of documents({project,readTime,token:'fake',fetchImpl}))found.push(x);
 assert.deepEqual(found,[doc('a/b'),doc('a/missing/x/y')]);
});
test('read limit refuses a partial export',async()=>{
 const fetchImpl=async()=>({ok:true,json:async()=>({documents:[doc('a/b'),doc('a/c')]})});
 await assert.rejects(async()=>{for await(const _ of documents({project,readTime,token:'fake',maxDocs:1,fetchImpl})){}},/Document limit/);
});
test('encrypted file verifies; wrong password or tampering is rejected; no plaintext',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'eehub-test-'));const root=join(dir,'repo');await mkdir(root);
 try{
  const out=join(dir,'synthetic.eehub.enc'),records=[doc('a/b'),doc('a/missing/x/y')];
  assert.equal((await encryptBackup({out,project,passphrase,readTime,records,root})).documents,2);
  const bytes=await readFile(out);assert.equal(bytes.includes(Buffer.from('SYNTHETIC-PRIVATE')),false);
  assert.deepEqual(await verifyBackup(out,passphrase),{project,readTime,documents:2});
  await assert.rejects(verifyBackup(out,'wrong-passphrase'),/Verification failed/);
  await assert.rejects(encryptBackup({out,project,passphrase,readTime,records,root}));
  assert.deepEqual(await verifyBackup(out,passphrase),{project,readTime,documents:2});
  bytes[50]^=1;await writeFile(out,bytes);await assert.rejects(verifyBackup(out,passphrase),/Verification failed/);
  await assert.rejects(encryptBackup({out:join(root,'bad.eehub.enc'),project,passphrase,readTime,records,root}),/outside/);
  await assert.rejects(encryptBackup({out:join(dir,'small.eehub.enc'),project,passphrase,readTime,records,root,maxBytes:100}),/size limit/);
  assert.equal((await readdir(dir)).some(x=>x.endsWith('.part')),false);
 }finally{await rm(dir,{recursive:true,force:true})}
});

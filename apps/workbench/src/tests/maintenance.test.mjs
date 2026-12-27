import {test} from 'node:test';import assert from 'node:assert/strict';import {mkdtempSync,rmSync,statSync} from 'node:fs';import {join} from 'node:path';import {tmpdir} from 'node:os';import {openStore,provisionUser,login,saveBrand} from '../core.mjs';import {copyDatabase} from '../maintenance.mjs';
test('SQLite backup and restore into new file preserve data and invalidate sessions; no overwrite',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'geo-backup-TEST-'));const paths=['db','backup','restored'].map(n=>join(dir,n+'.sqlite'));
 try{const s=openStore(paths[0]);const u=provisionUser(s,{username:'TEST-admin',password:'TEST-password-123'});saveBrand(s,u,{name:'TEST brand'});login(s,u.username,'TEST-password-123');s.close();
  assert.equal((await copyDatabase(paths[0],paths[1])).integrity,'ok');assert.equal(statSync(paths[1]).mode&0o777,0o600);
  await assert.rejects(copyDatabase(paths[0],paths[1]),/拒绝覆盖/);
  await copyDatabase(paths[1],paths[2],{clearSessions:true});const recovered=openStore(paths[2]);assert.equal(recovered.get('SELECT COUNT(*) n FROM brands').n,1);assert.equal(recovered.get('SELECT COUNT(*) n FROM sessions').n,0);recovered.close();
 }finally{rmSync(dir,{recursive:true,force:true})}
});

test('unified maintenance restores evidence bytes and removes preview/session state',async()=>{
 const {install,upload}=await import('../evidence/service.mjs'),{saveQuestion}=await import('../core.mjs'),{createBatch}=await import('../monitor.mjs');
 const dir=mkdtempSync(join(tmpdir(),'geo-evidence-maintenance-')),paths=['db','backup','restored'].map(n=>join(dir,n+'.sqlite'));
 try{const s=openStore(paths[0]);install(s);const u=provisionUser(s,{username:'TEST-admin',password:'TEST-password-123'});const brand=saveBrand(s,u,{name:'TEST brand'}),q=saveQuestion(s,u,{brand_id:brand.id,text:'TEST how to choose?',status:'active'}),b=createBatch(s,u,{brand_id:brand.id,title:'TEST',questions:[q.id],sources:[{platform:'TEST'}]});
 const task=s.get('SELECT id FROM tasks WHERE business_ref=?',b.id);const f=upload(s,u,{task_id:task.id,name:'test.txt',mime:'text/plain',base64:Buffer.from('TEST FILE').toString('base64'),source:'TEST',observed_at:'2026-12-01T00:00:00Z'});login(s,u.username,'TEST-password-123');s.close();
 const a=await copyDatabase(paths[0],paths[1]);assert.equal(a.evidence_files,1);const restored=await copyDatabase(paths[1],paths[2],{clearSessions:true});assert.equal(restored.evidence_files,1);const r=openStore(paths[2]);assert.equal(r.get('SELECT sha256 FROM ei_files').sha256,f.sha256);assert.equal(r.get('SELECT COUNT(*) n FROM sessions').n,0);assert.equal(r.get('SELECT COUNT(*) n FROM ei_previews').n,0);r.close();
 }finally{rmSync(dir,{recursive:true,force:true})}
});

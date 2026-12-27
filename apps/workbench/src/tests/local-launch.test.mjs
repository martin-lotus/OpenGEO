import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {fork,execFile,spawn} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdtempSync,rmSync,existsSync,cpSync,appendFileSync,readFileSync,statSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {basename,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {openStore,provisionUser,saveBrand,saveQuestion} from '../core.mjs';
import {createBatch} from '../monitor.mjs';
import {localIdentity,localRevision,probeLocal,restartKeyPath} from '../local-start/health.mjs';
const execute=promisify(execFile),serverPath=fileURLToPath(new URL('../server.mjs',import.meta.url)),launcher=fileURLToPath(new URL('../local-start/launch.mjs',import.meta.url));
const envFor=(db,port)=>({...process.env,GEO_DB_PATH:db,GEO_PORT:String(port),GEO_LOCAL_NO_OPEN:'1',GEO_NO_EXTERNAL_MODELS:'1',GEO_ENABLE_WORKBUDDY:'0',GEO_ENABLE_WEB_MONITOR:'0'});
async function listen(server){await new Promise((done,fail)=>{server.once('error',fail);server.listen(0,'127.0.0.1',done);});return server.address().port;}
async function freePort(){const s=createServer(),port=await listen(s);await new Promise(done=>s.close(done));return port;}
async function stop(child){if(child.exitCode!==null||child.signalCode!==null)return;const ended=new Promise(done=>child.once('exit',done));child.kill('SIGTERM');await ended;}
async function liveServer(db,port,entry=serverPath){
 const child=fork(entry,[],{env:envFor(db,port),stdio:['ignore','pipe','pipe','ipc']});
 await new Promise((done,fail)=>{const timer=setTimeout(()=>fail(Error('TEST server timeout')),5000);child.once('error',fail);child.once('exit',code=>{clearTimeout(timer);fail(Error('TEST server exit '+code));});child.on('message',m=>{if(m.type==='ready'){clearTimeout(timer);done();}});});return child;
}
test('launcher health rejects unrelated service, wrong database, redirect and not-ready responses without exposing paths',async()=>{
 const db=join(tmpdir(),'TEST-identity.sqlite'),expected=localIdentity(db),response=body=>async()=>Response.json(body);
 const ready={...expected,ready:true,setup_required:false};
 assert.deepEqual(await probeLocal('http://127.0.0.1:9999',{databasePath:db,fetchImpl:response(ready)}),ready);
 for(const patch of [{app:'other'},{protocol:2},{workspace_id:'other'},{database_id:'other'},{ready:false}])assert.equal(await probeLocal('http://127.0.0.1:9999',{databasePath:db,fetchImpl:response({...ready,...patch})}),null);
 assert.equal(await probeLocal('http://127.0.0.1:9999',{databasePath:db,fetchImpl:async()=>{throw Error('refused')}}),null);
 assert.equal(await probeLocal('http://127.0.0.1:9999',{databasePath:db,fetchImpl:async()=>new Response('',{status:302})}),null);
 assert.ok(!JSON.stringify(expected).includes(tmpdir()));assert.match(expected.database_id,/^[a-f0-9]{64}$/);
});
test('repeat launcher reuses same live workspace/database and exits successfully without stopping it',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'geo-repeat-start-')),db=join(dir,'data.sqlite');let child;
 try{
  const s=openStore(db);provisionUser(s,{username:'TEST-admin',password:'TEST-password-123'});s.close();
  const port=await freePort();child=await liveServer(db,port);const origin='http://127.0.0.1:'+port;
  const health=await (await fetch(origin+'/api/local/health')).json();assert.deepEqual(health,{...localIdentity(db),revision:localRevision(),restarting:false,ready:true,setup_required:false});
  assert.ok(!JSON.stringify(health).includes('setup='));
  for(let i=0;i<2;i++){
   const r=await execute(process.execPath,[launcher],{env:envFor(db,port),timeout:6000});
   assert.match(r.stdout,/已在运行，复用现有服务/);
   assert.ok(r.stdout.includes('Open in your browser: '+origin+'/'));
   assert.doesNotMatch(r.stderr,/EADDRINUSE/);
   assert.equal(child.exitCode,null);
   assert.equal((await fetch(origin+'/')).status,200);
  }
  const different=join(dir,'different.sqlite');await assert.rejects(execute(process.execPath,[launcher],{env:envFor(different,port),timeout:6000}),e=>e.code===1&&/其他数据库/.test(e.stderr));assert.equal(existsSync(different),false);assert.equal(child.exitCode,null);
 }finally{if(child)await stop(child);rmSync(dir,{recursive:true,force:true});}
});
test('cold launcher still starts first-run setup and shuts down only its own server',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'geo-cold-start-')),db=join(dir,'data.sqlite'),port=await freePort();let child;
 try{
  child=spawn(process.execPath,[launcher],{env:envFor(db,port),stdio:['ignore','pipe','pipe']});
  const setupUrl=await new Promise((done,fail)=>{
   let output='';
   const timer=setTimeout(()=>fail(Error('launcher timeout')),6000);
   child.once('error',fail);
   child.once('exit',code=>{clearTimeout(timer);fail(Error('early exit '+code));});
   child.stdout.on('data',chunk=>{
    output+=chunk;
    const match=output.match(/Open in your browser: (http:\/\/127\.0\.0\.1:\d+\/#setup=[a-f0-9]{64})/);
    if(match){clearTimeout(timer);done(new URL(match[1]));}
   });
  });
  assert.equal(setupUrl.origin,'http://127.0.0.1:'+port);
  const health=await (await fetch('http://127.0.0.1:'+port+'/api/local/health')).json();assert.equal(health.ready,true);assert.equal(health.setup_required,true);assert.equal((await fetch('http://127.0.0.1:'+port+'/api/local/setup')).status,200);
  const response=await fetch(setupUrl.origin+'/api/local/setup',{
   method:'POST',headers:{Origin:setupUrl.origin,'Content-Type':'application/json','X-GEO-Setup-Token':setupUrl.hash.slice('#setup='.length)},
   body:JSON.stringify({username:'TEST-admin',password:'TEST-password-123',confirm_password:'TEST-password-123',seed_history:false})
  });
  assert.equal(response.status,201);
  assert.equal((await (await fetch(setupUrl.origin+'/api/local/health')).json()).setup_required,false);
  await stop(child);assert.equal(child.exitCode,0);
  await assert.rejects(fetch('http://127.0.0.1:'+port+'/api/local/health',{signal:AbortSignal.timeout(1000)}));
 }finally{if(child)await stop(child);rmSync(dir,{recursive:true,force:true});}
});

test('updated launcher replaces its idle older service and preserves the database',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'geo-update-start-')),db=join(dir,'data.sqlite'),src=join(dir,'src');
 const port=await freePort(),origin='http://127.0.0.1:'+port,env=envFor(db,port);
 const health=async()=>await (await fetch(origin+'/api/local/health')).json();
 let old,updated;
 try{
  cpSync(new URL('../',import.meta.url),src,{recursive:true,filter:path=>!['node_modules','tests'].includes(basename(path))});
  const s=openStore(db);provisionUser(s,{username:'TEST-admin',password:'TEST-password-123'});s.close();
  old=await liveServer(db,port,join(src,'server.mjs'));
  const before=await health(),keyPath=restartKeyPath(port,db),restartURL=origin+'/api/local/restart';
  assert.equal(before.revision,localRevision(src));
  assert.equal(statSync(keyPath).mode&0o777,0o600);
  assert.equal((await fetch(restartURL,{method:'POST'})).status,403);
  const headers={Authorization:'Bearer '+readFileSync(keyPath,'utf8'),'If-Match':'"'+before.revision+'"'};
  assert.equal((await fetch(restartURL,{method:'POST',headers:{...headers,Origin:origin}})).status,403);
  assert.equal((await fetch(restartURL,{method:'POST',headers:{...headers,'If-Match':'"other"'}})).status,412);

  // Simulate a checkout while the old server is still running.
  const icon=join(src,'public','platform-icons','deepseek.svg'),marker='<!-- updated icon -->';
  appendFileSync(icon,marker);
  assert.equal((await health()).revision,before.revision);
  const queue=openStore(db);
  try{
   const actor=queue.get('SELECT * FROM users LIMIT 1'),brand=saveBrand(queue,actor,{name:'TEST brand'});
   const question=saveQuestion(queue,actor,{brand_id:brand.id,text:'TEST question?',status:'active'});
   const batch=createBatch(queue,actor,{brand_id:brand.id,title:'TEST batch',questions:[question.id],sources:[{platform:'豆包'}]});
   const task=queue.get('SELECT id FROM tasks WHERE business_ref=?',batch.id);
   queue.run("INSERT INTO web_monitor_runs (id,idem_key,plan_hash,config_json,created_by,created_at) VALUES ('run','run','hash','{}',?,?)",actor.id,new Date().toISOString());
   queue.run("INSERT INTO web_monitor_units (id,run_id,task_id,platform,state,output_dir) VALUES ('unit','run',?,'doubao','queued',?)",task.id,dir);
   await assert.rejects(execute(process.execPath,[join(src,'local-start','launch.mjs')],{env,timeout:6000}),e=>e.code===1&&/网页采集正在执行或排队/.test(e.stderr));
   assert.equal((await health()).revision,before.revision);
   assert.equal(queue.get("SELECT state FROM web_monitor_units WHERE id='unit'").state,'queued');
   queue.run("UPDATE web_monitor_units SET state='canceled' WHERE id='unit'");
  }finally{queue.close();}
  updated=spawn(process.execPath,[join(src,'local-start','launch.mjs')],{env,stdio:['ignore','pipe','pipe']});
  await new Promise((done,fail)=>{
   let output='';
   const timer=setTimeout(()=>fail(Error('updated launcher timeout: '+output)),8000);
   updated.once('exit',code=>{clearTimeout(timer);fail(Error('updated launcher exited '+code+': '+output));});
   const collect=chunk=>{output+=chunk;if(output.includes('GEO V3 已就绪')){clearTimeout(timer);done();}};
   updated.stdout.on('data',collect);updated.stderr.on('data',collect);
  });
  assert.equal(old.exitCode,0);
  const after=await health();
  assert.equal(after.revision,localRevision(src));
  assert.notEqual(after.revision,before.revision);
  assert.equal(after.database_id,before.database_id);
  assert.equal(after.setup_required,false);
  assert.ok((await (await fetch(origin+'/platform-icons/deepseek.svg')).text()).endsWith(marker));
 }finally{
  if(updated)await stop(updated);
  if(old)await stop(old);
  rmSync(dir,{recursive:true,force:true});
 }
});

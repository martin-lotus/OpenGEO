import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,readFileSync,writeFileSync,rmSync,cpSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve,isAbsolute} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';
import * as C from '../core.mjs';
import {prepareCreation} from '../creation.mjs';
import {createWorkBuddy} from '../workbuddy.mjs';
import {executorClients,executorPrompt,localExecutorOptions,workbenchRoot,relocateEnvelope} from '../local-executor.mjs';
import {loadModelEnvironment} from '../model-config.mjs';

const source=fileURLToPath(new URL('../',import.meta.url));
const parsed=p=>JSON.parse(readFileSync(p,'utf8'));
const result={status:'succeeded',output:{title:'TEST跨客户端文章',body:'TEST使用本地完整模板生成的草稿',fact_ids:[],source_ids:[]}};
function fixture(root){
 const directory=join(root,'apps/workbench/.local/workbuddy'),dbPath=join(root,'apps/workbench/.local/v3.sqlite'),s=C.openStore(dbPath);
 const u=C.provisionUser(s,{username:'TEST-admin',password:'TEST-password-123'}),brand=C.saveBrand(s,u,{name:'TEST品牌'}).id;
 let n=0;
 const brief=()=>{const q=C.saveQuestion(s,u,{brand_id:brand,text:'如何核验跨客户端写作 '+(++n)+'？'});return prepareCreation(s,u,{question_id:q.id,question_version:1,genre:'comparison',idem_key:C.id()});};
 return {s,u,directory,dbPath,brief};
}
function run(directory,...args){
 return spawnSync(process.execPath,['./geo-executor.cjs',...args],{cwd:directory,encoding:'utf8',env:{...process.env,GEO_ENABLE_LOCAL_EXECUTOR:'1',GEO_EXECUTOR_CLIENT:'generic'}});
}

test('executor configuration loads from the canonical env file, new names win and relative paths ignore shell cwd',()=>{
 const root=mkdtempSync(join(tmpdir(),'geo-executor-config-'));
 try{
  const path=join(root,'.env');writeFileSync(path,'GEO_EXECUTOR_CLIENT=kimi\nGEO_EXECUTOR_DIR=.local/custom-queue\nGEO_ENABLE_LOCAL_EXECUTOR=0\nGEO_EXECUTOR_TIMEOUT_MINUTES=12\n');
  const options=localExecutorOptions(loadModelEnvironment({path,env:{}}));
  assert.equal(options.executor,'kimi');assert.equal(options.enabled,false);assert.equal(options.timeoutMinutes,'12');
  assert.equal(options.directory,resolve(workbenchRoot,'.local/custom-queue'));
  const old=localExecutorOptions({GEO_WORKBUDDY_DIR:root,GEO_ENABLE_WORKBUDDY:'0',GEO_WORKBUDDY_TIMEOUT_MINUTES:'9'});
  assert.equal(old.directory,root);assert.equal(old.enabled,false);assert.equal(old.timeoutMinutes,'9');
  assert.equal(localExecutorOptions({GEO_ENABLE_WORKBUDDY:'0',GEO_ENABLE_LOCAL_EXECUTOR:'1'}).enabled,true);
  assert.equal(localExecutorOptions().executor,'generic');assert.throws(()=>executorPrompt('unknown'),/客户端/);
 }finally{rmSync(root,{recursive:true,force:true});}
});

test('Windows queue references relocate without rewriting content or allowing files outside the old queue',()=>{
 const previous='C:\\Users\\TEST\\geo\\queue',root=resolve('/tmp/new-geo-queue');
 const envelope={input:{question:'C:\\Users\\TEST\\unchanged prose',writing_template:{knowledge:[{path:previous+'\\assets\\job\\knowledge.md'}]}},local_files:{instructions:{path:previous+'\\assets\\job\\instructions.md',hash:'same'},data:{path:previous+'\\assets\\job\\data.json',hash:'same'},knowledge:[],skills:[]}};
 const moved=relocateEnvelope(envelope,previous,root);
 assert.equal(moved.local_files.instructions.path,resolve(root,'assets/job/instructions.md'));
 assert.equal(moved.input.writing_template.knowledge[0].path,resolve(root,'assets/job/knowledge.md'));
 assert.equal(moved.input.question,envelope.input.question);assert.equal(moved.local_files.instructions.hash,'same');
 assert.throws(()=>relocateEnvelope({...envelope,local_files:{...envelope.local_files,data:{path:'C:\\Users\\TEST\\outside.json'}}},previous,root),/必须位于本队列/);
});

test('all client profiles use the same working-directory launcher for real claim, completion and article collection',()=>{
 const root=mkdtempSync(join(tmpdir(),'geo-executor profiles 空格-')),f=fixture(root);
 try{
  for(const executor of Object.keys(executorClients)){
   const bridge=createWorkBuddy(f.s,{directory:f.directory,dbPath:f.dbPath,executor});
   const scan=readFileSync(join(f.directory,'EXECUTOR-SCAN.txt'),'utf8');
   assert.equal(scan,readFileSync(join(f.directory,'WORKBUDDY-SCAN.txt'),'utf8'));assert.equal(bridge.status().executor,executor);
   assert.match(scan,/node .\/geo-executor.cjs claim/);assert.ok(!scan.includes(root));assert.ok(!scan.includes(process.execPath));
   assert.match(scan,/due_at/);assert.match(scan,/人的明确审核/);assert.match(scan,/浏览器执行能力/);
   assert.match(scan,/所有 kind=draft 的撰稿任务.*3 个.*标签.*实际生成 2 张.*3:4（竖版）和 4:3（横版）/);
   const b=f.brief(),job=bridge.dispatch(f.u,b.task_id,{authorized:true});
   const claimed=run(f.directory,'claim',job.id);assert.equal(claimed.status,0,claimed.stderr);assert.equal(JSON.parse(claimed.stdout).claimed,true);
   const envelope=JSON.parse(claimed.stdout),prompt=readFileSync(envelope.local_files.instructions.path,'utf8');
   assert.equal(envelope.workflow,'result_return');
   assert.match(prompt,/【文章标签与封面】.*3 个.*tags\.txt.*实际生成 2 张.*cover-3x4 和 cover-4x3/);
   assert.match(envelope.constraints,/普通撰稿任务.*先保存正文 article\.md 和素材文件.*回传/);
   assert.doesNotMatch(envelope.constraints,/人工审核通过后，发布到/);
   assert.equal(run(f.directory,'claim',job.id).status,1);
   writeFileSync(join(f.directory,'test-result.json'),JSON.stringify(result));
   const completed=run(f.directory,'complete',job.id,'test-result.json');assert.equal(completed.status,0,completed.stderr);
   assert.deepEqual(bridge.collect(),{imported:1,rejected:0});
  }
  assert.equal(f.s.get('SELECT COUNT(*) n FROM articles').n,Object.keys(executorClients).length);
 }finally{f.s.close();rmSync(root,{recursive:true,force:true});}
});

test('old unclaimed return-draft tasks receive current delivery requirements without rewriting prompt snapshots',()=>{
 const root=mkdtempSync(join(tmpdir(),'geo-executor-old-draft-')),f=fixture(root);
 try{
  const bridge=createWorkBuddy(f.s,{directory:f.directory,dbPath:f.dbPath});
  const job=bridge.dispatch(f.u,f.brief().task_id,{authorized:true});
  const stored=C.dec(C.row(f.s,'workbuddy_jobs',job.id).envelope_json);
  const marker='【文章标签与封面】',oldPrompt=readFileSync(stored.local_files.instructions.path,'utf8').split(marker)[0];
  const path=join(f.directory,'old-instructions.md');writeFileSync(path,oldPrompt);
  stored.local_files.instructions={path,hash:C.hash(oldPrompt)};
  stored.constraints=stored.constraints.split(marker)[0];
  f.s.run('UPDATE workbuddy_jobs SET envelope_json=? WHERE id=?',C.enc(stored),job.id);
  const claimed=bridge.claim(job.id);
  assert.match(claimed.constraints,/3 个.*标签.*tags\.txt/);
  assert.equal(readFileSync(claimed.local_files.instructions.path,'utf8'),oldPrompt);
  createWorkBuddy(f.s,{directory:f.directory,dbPath:f.dbPath});
  assert.equal(parsed(join(f.directory,'processing',job.id+'.json')).constraints,claimed.constraints);
 }finally{f.s.close();rmSync(root,{recursive:true,force:true});}
});

test('a moved installation repairs paths, preserves claim tokens and completes drafts without reading the old installation',async()=>{
 const root=mkdtempSync(join(tmpdir(),'geo-executor-move-')),original=join(root,'original'),moved=join(root,'different depth','安装 路径');
 const originalSrc=join(original,'apps/workbench/src');
 cpSync(source,originalSrc,{recursive:true,filter:p=>!p.includes('/node_modules')&&!p.includes('/tests')&&!p.includes('/public')});
 const {createWorkBuddy:originalBridge}=await import(pathToFileURL(join(originalSrc,'workbuddy.mjs')));
 const f=fixture(original);let closed=false,movedStore;
 try{
  const bridge=originalBridge(f.s,{directory:f.directory,dbPath:f.dbPath});
  const first=bridge.dispatch(f.u,f.brief().task_id,{authorized:true}),second=bridge.dispatch(f.u,f.brief().task_id,{authorized:true});
  const claim=bridge.claim(second.id),digest=C.row(f.s,'workbuddy_jobs',first.id).input_hash;
  const weeklyBrief=f.brief(),input=C.dec(C.row(f.s,'tasks',weeklyBrief.task_id).input_json);
  f.s.run('UPDATE tasks SET input_json=? WHERE id=?',C.enc({...input,workbuddy_workflow:'review_then_publish',publish_targets:[]}),weeklyBrief.task_id);
  const third=bridge.dispatch(f.u,weeklyBrief.task_id,{authorized:true}),handedOff=bridge.claim(third.id);
  const binding=parsed(join(f.directory,'bridge.json'));assert.equal(binding.schema_version,2);assert.equal(isAbsolute(binding.db_relative),false);
  f.s.close();closed=true;cpSync(original,moved,{recursive:true});rmSync(original,{recursive:true,force:true});
  const directory=join(moved,'apps/workbench/.local/workbuddy'),dbPath=join(moved,'apps/workbench/.local/v3.sqlite');
  const {createWorkBuddy:movedBridge}=await import(pathToFileURL(join(moved,'apps/workbench/src/workbuddy.mjs')));
  movedStore=C.openStore(dbPath);const reopened=movedBridge(movedStore,{directory,dbPath,executor:'claude'});
  const updated=parsed(join(directory,'inbox',first.id+'.json'));
  assert.ok(updated.local_files.instructions.path.startsWith(directory));assert.ok(existsSync(updated.local_files.instructions.path));
  assert.equal(C.row(movedStore,'workbuddy_jobs',first.id).input_hash,digest);
  assert.equal(C.row(movedStore,'workbuddy_jobs',second.id).claim_token,claim.claim_token);
  assert.equal(C.row(movedStore,'workbuddy_jobs',second.id).state,'running');assert.equal(C.row(movedStore,'workbuddy_jobs',third.id).state,'handed_off');
  assert.equal(C.row(movedStore,'workbuddy_jobs',third.id).claim_token,handedOff.claim_token);
  assert.equal(run(directory,'claim',second.id).status,1);assert.equal(run(directory,'claim',third.id).status,1);
  const next=run(directory,'claim',first.id);assert.equal(next.status,0,next.stderr);
  for(const id of [first.id,second.id]){writeFileSync(join(directory,'result.json'),JSON.stringify(result));const completed=run(directory,'complete',id,'result.json');assert.equal(completed.status,0,completed.stderr);}
  assert.deepEqual(reopened.collect(),{imported:2,rejected:0});assert.equal(movedStore.get('SELECT COUNT(*) n FROM articles').n,2);
  assert.deepEqual(movedStore.all('PRAGMA foreign_key_check'),[]);
 }finally{if(!closed)f.s.close();movedStore?.close();rmSync(root,{recursive:true,force:true});}
});

test('legacy bindings upgrade in place, different database identities and queue-only copies are rejected',()=>{
 const root=mkdtempSync(join(tmpdir(),'geo-executor-binding-')),f=fixture(root);let other;
 try{
  const bridge=createWorkBuddy(f.s,{directory:f.directory,dbPath:f.dbPath});
  const bindingPath=join(f.directory,'bridge.json'),binding=parsed(bindingPath);
  writeFileSync(bindingPath,JSON.stringify({schema_version:1,db_path:f.dbPath,directory:f.directory}));
  const upgraded=createWorkBuddy(f.s,{directory:f.directory,dbPath:f.dbPath});assert.equal(parsed(bindingPath).queue_id,binding.queue_id);
  const job=upgraded.dispatch(f.u,f.brief().task_id,{authorized:true});
  const otherDir=join(root,'other'),otherQueue=join(otherDir,'workbuddy');mkdirSync(otherDir,{recursive:true});cpSync(f.directory,otherQueue,{recursive:true});
  const stale=run(otherQueue,'claim',job.id);assert.equal(stale.status,1);assert.match(stale.stderr,/start GEO/);
  assert.equal(C.row(f.s,'workbuddy_jobs',job.id).state,'ready');
  const otherDb=resolve(otherQueue,binding.db_relative);other=C.openStore(otherDb);
  assert.throws(()=>createWorkBuddy(other,{directory:otherQueue,dbPath:otherDb}),/身份不匹配/);
  assert.equal(upgraded.status().jobs.length,bridge.status().jobs.length);
  assert.throws(()=>createWorkBuddy(f.s,{directory:f.directory,dbPath:join(root,'unrelated.sqlite')}),/绑定/);
 }finally{other?.close();f.s.close();rmSync(root,{recursive:true,force:true});}
});

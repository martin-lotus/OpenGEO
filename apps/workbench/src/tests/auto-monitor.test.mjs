import {test} from 'node:test';import assert from 'node:assert/strict';import {mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';import {openStore,provisionUser} from '../core.mjs';import {createEvidenceApp} from '../evidence/app.mjs';import {createAutoMonitor} from './legacy-auto-monitor.mjs';
const base='http://127.0.0.1:8787',pw='TEST-only-password-123';
function client(app){let cookie;return async(path,method='GET',body)=>{const r=await app(new Request(base+'/api'+path,{method,headers:{origin:base,'content-type':'application/json',...(cookie?{cookie}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{})}));if(r.headers.get('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0];return {status:r.status,data:await r.json()}}}
test('real queue includes every active version across brands, stale plan denied, duplicate and cancel persistent, no answer or external model request',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'geo-auto-TEST-')),db=join(dir,'db.sqlite');let s=openStore(db),auto=createAutoMonitor(s);
 try{const user=provisionUser(s,{username:'TEST-admin',password:pw});provisionUser(s,{username:'TEST-reviewer',password:pw,role:'reviewer'},user);
 let app=createEvidenceApp(s,{autoMonitor:auto,modelClient:{generate(){throw Error('model must not run')}}}),c=client(app),r=client(app);
 const post=async(p,b)=>{const v=await c(p,'POST',b);assert.ok(v.status<300,p+' '+JSON.stringify(v));return v.data};
 await post('/login',{username:user.username,password:pw});await r('/login','POST',{username:'TEST-reviewer',password:pw});
 const b1=await post('/brands',{name:'TEST brand 1'}),b2=await post('/brands',{name:'TEST brand 2'});
 const q1=await post('/questions',{brand_id:b1.id,text:'TEST choice question 1?',status:'active',kind:'natural'});
 await post('/questions',{brand_id:b2.id,text:'TEST product identity?',status:'active',kind:'brand'});
 await post('/questions',{brand_id:b1.id,text:'TEST disabled',status:'disabled'});
 const preview=(await c('/auto-monitor/preview')).data;assert.equal(preview.count,2);assert.equal(preview.estimated_external_cost,null);assert.equal(preview.platforms[0].state,'blocked_authorization');
 assert.equal((await r('/auto-monitor/runs','POST',{snapshot_hash:preview.hash})).status,403);
 await post('/questions',{id:q1.id,brand_id:b1.id,text:'TEST current new version?',status:'active',kind:'natural',expected_version:1});
 assert.equal((await c('/auto-monitor/runs','POST',{snapshot_hash:preview.hash})).status,409);
 const fresh=(await c('/auto-monitor/preview')).data,run=await post('/auto-monitor/runs',{snapshot_hash:fresh.hash});assert.equal((await post('/auto-monitor/runs',{snapshot_hash:fresh.hash})).id,run.id);
 for(let i=0;i<15;i++)auto.tick();
 let detail=(await c('/auto-monitor/runs/'+run.id)).data;assert.equal(detail.total,2);assert.equal(detail.counts.blocked_authorization,2);assert.equal(detail.units.find(x=>x.question_id===q1.id).question_version,2);assert.equal(detail.external_requests,0);assert.equal(detail.metrics.recommend_rate,null);assert.equal(s.get('SELECT COUNT(*) n FROM answers').n,0);
 auto.close();s.close();s=openStore(db);auto=createAutoMonitor(s);app=createEvidenceApp(s,{autoMonitor:auto});c=client(app);await c('/login','POST',{username:user.username,password:pw});detail=(await c('/auto-monitor/runs/'+run.id)).data;assert.equal(detail.counts.blocked_authorization,2);
 const canceled=(await c('/auto-monitor/runs/'+run.id+'/cancel','POST',{})).data;assert.equal(canceled.counts.canceled,2);assert.equal(canceled.metrics.valid_n,0);assert.equal(s.get('SELECT COUNT(*) n FROM auto_monitor_events').n,2);
 }finally{auto.close();s.close();rmSync(dir,{recursive:true,force:true})}
});
test('TEST auto execution through same local routes and tick is isolated from real stats, records failure, review and cancellation',async()=>{
 const s=openStore(),auto=createAutoMonitor(s);try{
 const user=provisionUser(s,{username:'TEST-admin',password:pw});provisionUser(s,{username:'TEST-operator',password:pw,role:'operator'},user);
 const app=createEvidenceApp(s,{autoMonitor:auto}),a=client(app),o=client(app);await a('/login','POST',{username:user.username,password:pw});await o('/login','POST',{username:'TEST-operator',password:pw});
 const d=(await a('/auto-monitor/demo','POST',{})).data;assert.equal(d.environment,'TEST');assert.equal(d.total,5);assert.equal(d.counts.queued,5);
 auto.tick();assert.equal((await a('/auto-monitor/demo/'+d.id)).data.counts.running,1);
 for(let i=0;i<9;i++)auto.tick();
 let run=(await a('/auto-monitor/demo/'+d.id)).data;assert.equal(run.counts.review_required,4);assert.equal(run.counts.failed,1);assert.equal(run.metrics.valid_n,0);assert.equal(run.metrics.recommend_rate,null);
 assert.equal((await o('/auto-monitor/demo/'+d.id+'/review','POST',{})).status,403);
 auto.tick();run=(await a('/auto-monitor/demo/'+d.id)).data;assert.equal(run.metrics.valid_n,4);assert.equal(run.metrics.mention_rate,75);assert.equal(run.metrics.recommend_rate,50);assert.equal(run.metrics.first_rate,50);assert.equal(run.metrics.rank_n,2);assert.equal(run.completed,5);
 assert.equal((await a('/auto-monitor/runs')).data.length,0);assert.equal((await a('/metrics')).data.length,0);assert.equal(s.get('SELECT COUNT(*) n FROM auto_monitor_units').n,0);assert.equal(s.get('SELECT COUNT(*) n FROM answers').n,0);
 const next=(await a('/auto-monitor/demo','POST',{})).data;auto.tick();const cancel=(await a('/auto-monitor/demo/'+next.id+'/cancel','POST',{})).data;assert.equal(cancel.counts.canceled,5);for(let i=0;i<10;i++)auto.tick();assert.equal((await a('/auto-monitor/demo/'+next.id)).data.counts.canceled,5);
 }finally{auto.close();s.close()}
});

test('normal V3 UI uses web monitoring without legacy demo or pilot creation',async()=>{
 const vm=await import('node:vm');const s=openStore();try{
 const user=provisionUser(s,{username:'TEST-admin',password:pw});const app=createEvidenceApp(s,{environment:'TEST'});
 const auth=await app(new Request(base+'/api/login',{method:'POST',headers:{origin:base,'content-type':'application/json'},body:JSON.stringify({username:user.username,password:pw})})),cookie=auth.headers.get('set-cookie').split(';')[0];
 const dispatch=(p,opt={})=>app(new Request(base+p,{...opt,headers:{...opt.headers,origin:base,cookie}}));
 const brand=await (await dispatch('/api/brands',{method:'POST',body:JSON.stringify({name:'TEST brand'})})).json();
 await dispatch('/api/questions',{method:'POST',body:JSON.stringify({brand_id:brand.id,text:'TEST how to choose?',status:'active'})});
 const nodes=new Map();function element(k){if(!nodes.has(k))nodes.set(k,{innerHTML:'',textContent:'',hidden:false,value:'',open:false,classList:{add(){},remove(){}},addEventListener(){},showModal(){this.open=true},close(){this.open=false}});return nodes.get(k);}
 const context=vm.createContext({document:{querySelector:element,addEventListener(){}},fetch:dispatch,location:{hash:''},setTimeout,clearTimeout,URL,URLSearchParams,Blob,console});
 const source=await (await dispatch('/app.js')).text();vm.runInContext(source,context);await new Promise(r=>setImmediate(r));
 await vm.runInContext("user={id:'TEST',username:'TEST-admin',role:'admin'};route='monitor';section='answers';render()",context);
 assert.match(element('#root').innerHTML,/开始监测/);assert.match(element('#root').innerHTML,/1 个已启用问题/);assert.doesNotMatch(source,/auto-monitor|doubao-start|auto-demo/);
 await vm.runInContext("handlers['web-start']()",context);assert.equal(element('#dialog').open,true);assert.match(element('#dialog-body').innerHTML,/选择 AI 平台/);element('#dialog').close();
 assert.equal(s.get('SELECT COUNT(*) n FROM auto_monitor_units').n,0);assert.equal(s.get('SELECT COUNT(*) n FROM answers').n,0);
 assert.equal((await dispatch('/api/auto-monitor/demo')).status,404);
 assert.equal((await dispatch('/api/doubao/pilot',{method:'POST',headers:{'content-type':'application/json'},body:'{}'})).status,410);
 }finally{s.close()}
});

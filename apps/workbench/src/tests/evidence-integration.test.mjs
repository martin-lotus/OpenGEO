import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {deflateSync} from 'node:zlib';
import * as C from '../core.mjs';
import * as M from '../monitor.mjs';
import * as E from '../evidence/service.mjs';
import {createEvidenceApp} from '../evidence/app.mjs';
import {copyBundle,verify} from '../evidence/backup.mjs';
const TS='2026-12-01T00:00:00.000Z';
function fixture(path=':memory:'){
 const s=C.openStore(path);E.install(s);
 const users=Object.fromEntries(['admin','operator','other','reviewer'].map(k=>[k,C.provisionUser(s,{username:'TEST_'+k,password:'TEST-password-9247',role:k==='other'?'operator':k})]));
 const brand=C.saveBrand(s,users.admin,{name:'TEST合成品牌'}),q=C.saveQuestion(s,users.admin,{brand_id:brand.id,text:'测试采购者如何选择培训软件？',status:'active'});
 const batch=M.createBatch(s,users.admin,{brand_id:brand.id,title:'TEST synthetic only',questions:[q.id],sources:[{platform:'TEST客户端',source_type:'client'}],rounds:3}),tasks=s.all('SELECT * FROM tasks WHERE business_ref=? ORDER BY id',batch.id);
 const upload=(t=tasks[0],b={})=>E.upload(s,users.operator,{task_id:t.id,name:'TEST-original.txt',mime:'text/plain',base64:Buffer.from('TEST 合成原文，仅验证工程').toString('base64'),source:'TEST generated fixture',observed_at:TS,...b});
 const receipt=(t=tasks[0],refs=[],b={})=>({schema_version:1,task_id:t.id,attempt_id:'TEST-attempt-'+t.id,executor_ref:'TEST人工执行者',started_at:TS,finished_at:TS,status:'success',error_code:'',message:'',execution_mode:'manual',input_hash:C.hash(t.input_json),output:{answer_text:'TEST 完整合成回答，不是真实业务数据',observed_at:TS,model:'unknown',search_requested:'unknown',search_observed:'unknown',evidence_url:'',evidence_note:'TEST',citations:[]},evidence_refs:refs,...b});
 const preview=receipts=>E.preview(s,users.operator,{schema_version:1,receipts}),commit=p=>E.commit(s,users.operator,p.preview_id,{digest:p.digest,confirmed:true});
 return {s,...users,tasks,upload,receipt,preview,commit,q,brand};
}
const throws=(fn,code)=>assert.throws(fn,e=>e.code===code);
function png(){const chunk=(type,data)=>{const out=Buffer.alloc(data.length+12);out.writeUInt32BE(data.length);out.write(type,4);data.copy(out,8);let crc=0xffffffff;for(const b of out.subarray(4,-4)){crc^=b;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}out.writeUInt32BE((crc^0xffffffff)>>>0,out.length-4);return out;};const h=Buffer.alloc(13);h.writeUInt32BE(1);h.writeUInt32BE(1,4);h[8]=8;h[9]=6;return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',h),chunk('IDAT',deflateSync(Buffer.from([0,255,0,0,255]))),chunk('IEND',Buffer.alloc(0))]);}
async function client(app,username='TEST_operator'){
 const base='http://127.0.0.1:8791';let cookie;
 const c=async(path,method='GET',body,extra={})=>{const r=await app(new Request(base+path,{method,headers:{origin:base,'content-type':'application/json',...(cookie?{cookie}:{}),...extra},...(body===undefined?{}:{body:JSON.stringify(body)})}));if(r.headers.has('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0];return {status:r.status,headers:r.headers,data:r.headers.get('content-type')?.includes('json')?await r.json():Buffer.from(await r.arrayBuffer())};};
 if(username)assert.equal((await c('/api/login','POST',{username,password:'TEST-password-9247'})).status,200);return c;
}
test('格式、大小、文件名与编码校验；SHA256 去重及字节不可修改',()=>{const f=fixture();try{
 const x=f.upload();assert.equal(x.state,'pending');assert.equal(f.upload().duplicate,true);assert.equal(E.files(f.s,f.operator,f.tasks[0].id).total,1);assert.equal(C.hash(E.download(f.s,f.reviewer,x.id).bytes),x.sha256);
 for(const [b,code] of [[{name:'../../secret.txt'},'FILE_NAME'],[{name:'x.svg',mime:'image/svg+xml'},'FILE_TYPE'],[{base64:'not base64'},'FILE_ENCODING'],[{base64:Buffer.from([0,255]).toString('base64')},'FILE_FORMAT'],[{base64:Buffer.alloc(E.LIMITS.file_bytes+1,65).toString('base64')},'FILE_SIZE'],[{name:'x.png',mime:'image/png'},'FILE_FORMAT']])throws(()=>f.upload(f.tasks[0],b),code);
 const bytes=png();assert.equal(f.upload(f.tasks[0],{name:'x.png',mime:'image/png',base64:bytes.toString('base64')}).mime,'image/png');bytes[bytes.length-1]^=1;throws(()=>f.upload(f.tasks[0],{name:'bad.png',mime:'image/png',base64:bytes.toString('base64')}),'FILE_FORMAT');
 assert.throws(()=>f.s.run('UPDATE ei_files SET bytes=? WHERE id=?',Buffer.from('forged'),x.id),/Immutable evidence/);throws(()=>E.files(f.s,f.operator,f.tasks[0].id,{page:0}),'PAGE');assert.equal(E.files(f.s,f.operator,f.tasks[0].id,{search:'missing'}).total,0);
}finally{f.s.close();}});
test('数据库角色重查、受派权限、停用账号与自审拦截',()=>{const f=fixture();try{
 f.s.run('UPDATE tasks SET assignee_id=? WHERE id=?',f.operator.id,f.tasks[0].id);const x=f.upload();throws(()=>E.download(f.s,f.other,x.id),'TASK_SCOPE');throws(()=>E.upload(f.s,{id:f.reviewer.id,role:'admin'},{task_id:f.tasks[0].id}),'FORBIDDEN');throws(()=>E.reviewFile(f.s,f.operator,x.id,{state:'accepted',note:'fake'}),'FORBIDDEN');
 const own=E.upload(f.s,f.admin,{task_id:f.tasks[1].id,name:'admin.txt',mime:'text/plain',base64:Buffer.from('TEST own').toString('base64'),source:'TEST',observed_at:TS});throws(()=>E.reviewFile(f.s,f.admin,own.id,{state:'accepted',note:'self'}),'SELF_REVIEW');f.s.run('UPDATE users SET active=0 WHERE id=?',f.operator.id);throws(()=>f.upload(),'FORBIDDEN');throws(()=>E.download(f.s,f.operator,x.id),'FORBIDDEN');
}finally{f.s.close();}});
test('批量 dry-run 无业务写入；部分导入、逐项结果、幂等与原文保护',()=>{const f=fixture();try{
 const x=f.upload(),r=f.receipt(f.tasks[0],[x.id]),p=f.preview([r,{...r,input_hash:'wrong'},r,f.receipt(f.tasks[1],[]),{...r,output:{...r.output,answer_text:'覆盖'}}]);assert.deepEqual(p.items.map(x=>x.status),['ready','invalid','duplicate','needs_evidence','invalid']);assert.equal(f.s.get('SELECT COUNT(*) n FROM answers').n,0);assert.equal(f.s.get('SELECT COUNT(*) n FROM attempts').n,0);assert.equal(f.s.get("SELECT COUNT(*) n FROM audit WHERE action='import' AND entity='receipt'").n,0);
 throws(()=>E.commit(f.s,f.operator,p.preview_id,{digest:p.digest}),'CONFIRM_REQUIRED');throws(()=>E.commit(f.s,f.operator,p.preview_id,{digest:'wrong',confirmed:true}),'PREVIEW_CHANGED');throws(()=>E.commit(f.s,f.admin,p.preview_id,{digest:p.digest,confirmed:true}),'PREVIEW_OWNER');assert.deepEqual(f.commit(p).counts,{imported:1,duplicate:1,skipped:3,conflict:0});assert.equal(f.s.get('SELECT COUNT(*) n FROM answers').n,1);assert.equal(f.s.get('SELECT COUNT(*) n FROM ei_links').n,1);assert.equal(f.commit(p).replayed,true);assert.equal(f.commit(f.preview([r])).counts.duplicate,1);assert.equal(f.preview([Object.fromEntries(Object.entries(r).reverse())]).items[0].status,'duplicate');assert.equal(f.preview([{...r,output:{...r.output,answer_text:'different'}}]).items[0].code,'RECEIPT_CONFLICT');assert.equal(f.s.get('SELECT answer_text FROM answers').answer_text,r.output.answer_text);
}finally{f.s.close();}});
test('拒绝跨任务附件、伪造附件 ID、退回和撤回的附件',()=>{const f=fixture();try{
 const x=f.upload();assert.equal(f.preview([f.receipt(f.tasks[1],[x.id])]).items[0].code,'EVIDENCE_TASK');assert.equal(f.preview([f.receipt(f.tasks[0],['fake'])]).items[0].code,'NOT_FOUND');E.reviewFile(f.s,f.reviewer,x.id,{state:'rejected',note:'TEST 无法核对'});assert.equal(f.preview([f.receipt(f.tasks[0],[x.id])]).items[0].code,'EVIDENCE_REJECTED');E.withdraw(f.s,f.operator,x.id,{note:'TEST 回滚'});assert.equal(f.preview([f.receipt(f.tasks[0],[x.id])]).items[0].code,'EVIDENCE_REJECTED');throws(()=>E.reviewFile(f.s,f.reviewer,x.id,{state:'accepted',note:'TEST'}),'WITHDRAWN');
}finally{f.s.close();}});
test('确认时重查快照、附件状态、分配、预览过期和取消；失败不残留',()=>{
 for(const change of ['input','withdraw','assign','expire','cancel']){const f=fixture();try{const x=f.upload(),p=f.preview([f.receipt(f.tasks[0],[x.id])]);if(change==='input')f.s.run('UPDATE tasks SET input_json=? WHERE id=?','{}',f.tasks[0].id);if(change==='withdraw')E.withdraw(f.s,f.operator,x.id,{note:'TEST rollback'});if(change==='assign')f.s.run('UPDATE tasks SET assignee_id=? WHERE id=?',f.other.id,f.tasks[0].id);if(change==='cancel')f.s.run("UPDATE tasks SET state='canceled' WHERE id=?",f.tasks[0].id);if(change==='expire'){f.s.run('UPDATE ei_previews SET expires_at=? WHERE id=?',TS,p.preview_id);throws(()=>f.commit(p),'PREVIEW_EXPIRED');}else assert.equal(f.commit(p).counts.conflict,1);for(const table of ['answers','ei_receipts','attempts'])assert.equal(f.s.get('SELECT COUNT(*) n FROM '+table).n,0);
 }finally{f.s.close();}}
});
test('旧采样同回执只跳过，不擅自挂证据；旧原文冲突拒绝覆盖',()=>{const f=fixture();try{
 const x=f.upload(),r=f.receipt(f.tasks[0],[x.id]),a=M.submitSample(f.s,f.operator,f.tasks[0].id,r.output),p=f.preview([r]);assert.equal(p.items[0].status,'duplicate');assert.equal(f.commit(p).counts.duplicate,1);assert.equal(f.s.get('SELECT COUNT(*) n FROM ei_links').n,0);assert.equal(f.preview([{...r,output:{...r.output,answer_text:'different'}}]).items[0].code,'ORIGINAL_CONFLICT');assert.equal(f.s.get('SELECT id FROM answers').id,a.id);
}finally{f.s.close();}});
test('失败和待人工回执不产生伪造回答，重复跳过，拒绝冒充 API/runner',()=>{const f=fixture();try{
 const r=f.receipt(f.tasks[0],[],{status:'failed',error_code:'TEST_LOGIN',message:'TEST 人工登录',output:{}}),p=f.preview([r]);assert.equal(p.items[0].status,'ready');f.commit(p);assert.equal(f.s.get('SELECT state FROM tasks WHERE id=?',f.tasks[0].id).state,'failed');assert.equal(f.s.get('SELECT COUNT(*) n FROM answers').n,0);assert.equal(f.commit(f.preview([r])).counts.duplicate,1);assert.equal(f.preview([f.receipt(f.tasks[1],[],{execution_mode:'official_api'})]).items[0].code,'EXECUTION_MODE');const human=f.receipt(f.tasks[1],[],{status:'waiting_human',error_code:'TEST_CAPTCHA',message:'TEST 人工接管',output:{}});f.commit(f.preview([human]));assert.equal(f.s.get('SELECT state FROM tasks WHERE id=?',f.tasks[1].id).state,'waiting_human');
}finally{f.s.close();}});
test('ISO时间、必填信息、附件引用类型、字段白名单和每批上限',()=>{const f=fixture();try{
 const x=f.upload(),r=f.receipt(f.tasks[0],[x.id]);for(const v of [{...r,schema_version:99},{...r,started_at:'yesterday'},{...r,finished_at:'2100-01-01T00:00:00Z'},{...r,output:{...r.output,model:undefined}},{...r,output:{...r.output,observed_at:'2020-01-01T00:00:00Z'}},{...r,evidence_refs:[x.id,x.id]},{...r,evidence_refs:[{id:x.id}]}])assert.equal(f.preview([v]).items[0].status,'invalid');throws(()=>E.preview(f.s,f.operator,{schema_version:1,receipts:Array(101).fill(r)}),'ROW_LIMIT');throws(()=>E.preview(f.s,f.operator,{schema_version:1,receipts:[r],bypass:true}),'UNKNOWN_FIELDS');
}finally{f.s.close();}});
test('HTTP鉴权/CSRF/受控下载；审核前不可计入有效样本、撤回后退回待复核',async()=>{const f=fixture();try{
 const app=createEvidenceApp(f.s),op=await client(app),rv=await client(app,'TEST_reviewer'),none=await client(app,null);assert.equal((await none('/api/evidence?task_id='+f.tasks[0].id)).status,401);assert.equal((await op('/api/evidence','POST',{}, {origin:'https://evil.invalid'})).status,403);
 const x=f.upload(),r=f.receipt(f.tasks[0],[x.id]),p=(await op('/api/receipt-imports/preview','POST',{schema_version:1,receipts:[r]})).data,c=(await op('/api/receipt-imports/'+p.preview_id+'/commit','POST',{digest:p.digest,confirmed:true})).data,answer=c.items[0].answer_id,ev={classification:'positive',rank_applicable:false,evidence:'TEST 人工检查完整原文'};
 assert.equal((await rv('/api/answers/'+answer+'/evaluate','POST',ev)).status,409);assert.equal((await rv('/api/evidence/'+x.id+'/review','POST',{state:'accepted',note:'TEST reviewer compared fixture'})).status,200);assert.equal((await rv('/api/answers/'+answer+'/evaluate','POST',ev)).status,200);assert.equal(M.metrics(f.s)[0].valid,1);const d=await op('/api/evidence/'+x.id+'/download');assert.equal(d.status,200);assert.equal(d.headers.get('content-type'),'application/octet-stream');assert.match(d.headers.get('content-disposition'),/^attachment;/);assert.equal(d.headers.get('x-content-type-options'),'nosniff');assert.equal((await op('/api/evidence/'+x.id+'/withdraw','POST',{note:'TEST 撤回'})).status,200);assert.equal(M.metrics(f.s)[0].valid,0);assert.equal((await rv('/api/answers/'+answer+'/evaluate','POST',ev)).status,409);for(const table of ['answers','evaluations','ei_files'])assert.equal(f.s.get('SELECT COUNT(*) n FROM '+table).n,1);
}finally{f.s.close();}});
test('重启后确认预览；完整备份/新路径恢复含附件，清理会话/预览，拒绝覆盖',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'geo-evidence-'));try{const path=join(dir,'test.sqlite'),f=fixture(path),x=f.upload(),r=f.receipt(f.tasks[0],[x.id]),p=f.preview([r]),u=f.operator;f.s.close();let s=C.openStore(path);E.install(s);assert.equal(E.commit(s,u,p.preview_id,{digest:p.digest,confirmed:true}).counts.imported,1);assert.equal(E.download(s,u,x.id).sha256,x.sha256);C.login(s,'TEST_operator','TEST-password-9247');s.close();assert.equal((await copyBundle(path,join(dir,'backup.sqlite'))).evidence_files,1);await assert.rejects(copyBundle(path,join(dir,'backup.sqlite')),/refuse overwrite/);assert.equal((await copyBundle(join(dir,'backup.sqlite'),join(dir,'restored.sqlite'),{restore:true})).evidence_files,1);s=C.openStore(join(dir,'restored.sqlite'));E.install(s);for(const table of ['sessions','ei_previews'])assert.equal(s.get('SELECT COUNT(*) n FROM '+table).n,0);for(const table of ['answers','ei_links'])assert.equal(s.get('SELECT COUNT(*) n FROM '+table).n,1);assert.equal(E.download(s,u,x.id).sha256,x.sha256);assert.equal(verify(s.db).integrity,'ok');s.close();
 }finally{rmSync(dir,{recursive:true,force:true});}
});
test('两个数据库连接竞争提交，后确认者发现冲突，原始回执不变',()=>{
 const dir=mkdtempSync(join(tmpdir(),'geo-evidence-race-')),path=join(dir,'race.sqlite'),f=fixture(path);let s2;try{const x=f.upload(),r=f.receipt(f.tasks[0],[x.id]),a=f.preview([r]);s2=C.openStore(path);E.install(s2);const b=E.preview(s2,f.operator,{schema_version:1,receipts:[{...r,output:{...r.output,answer_text:'TEST different original'}}]});f.commit(a);assert.equal(E.commit(s2,f.operator,b.preview_id,{digest:b.digest,confirmed:true}).counts.conflict,1);assert.equal(s2.get('SELECT answer_text FROM answers').answer_text,r.output.answer_text);assert.equal(s2.get('SELECT COUNT(*) n FROM attempts').n,1);
 }finally{s2?.close();f.s.close();rmSync(dir,{recursive:true,force:true});}
});
test('每任务附件数量上限与撤回未达保留期不可删除',()=>{const f=fixture();try{
 const x=f.upload();E.withdraw(f.s,f.operator,x.id,{note:'TEST rollback'});throws(()=>E.purgeUnlinked(f.s,f.admin,x.id,{note:'TEST backup'}),'RETENTION');for(let i=1;i<20;i++)f.upload(f.tasks[0],{base64:Buffer.from('TEST '+i).toString('base64')});throws(()=>f.upload(f.tasks[0],{base64:Buffer.from('TEST 21').toString('base64')}),'FILE_COUNT');assert.equal(E.LIMITS.total_bytes,104857600);assert.equal(E.LIMITS.retention_days,365);
}finally{f.s.close();}});
test('静态入口、CSP、空状态与文本安全渲染',async()=>{const f=fixture();try{
 const app=createEvidenceApp(f.s),page=await app(new Request('http://127.0.0.1:8791/evidence'));assert.equal(page.status,200);const home=await app(new Request('http://127.0.0.1:8791/'));assert.equal(home.status,200);assert.match(await home.text(),/GEO 工作台/);assert.match(page.headers.get('content-security-policy'),/script-src 'self'/);assert.match(await page.text(),/校验并预览/);const js=readFileSync(new URL('../evidence/public/app.js',import.meta.url),'utf8');assert.doesNotMatch(js,/innerHTML|eval\(|new Function/);assert.match(js,/textContent/);assert.match(js,/确认时重新校验/);
}finally{f.s.close();}});
test('实际上传达到 100 MiB 总量后拦截新增；5 MiB 边界文件成功',()=>{const f=fixture();try{
 const bytes=Buffer.alloc(E.LIMITS.file_bytes,65);for(let i=0;i<20;i++){bytes[0]=65+i;const x=f.upload(f.tasks[0],{name:'TEST-capacity-'+i+'.txt',base64:bytes.toString('base64')});assert.equal(x.size,E.LIMITS.file_bytes);}
 assert.equal(f.s.get('SELECT SUM(size) n FROM ei_files').n,E.LIMITS.total_bytes);throws(()=>f.upload(f.tasks[1]),'TOTAL_SIZE');assert.equal(f.s.get('SELECT COUNT(*) n FROM ei_files').n,20);
}finally{f.s.close();}});
test('清理仅限已撤回超过 30 天的未关联文件；关联历史证据禁止清理',()=>{const f=fixture();try{
 const insertOld=task=>{const key=C.id(),bytes=Buffer.from('TEST old '+task.id);f.s.run('INSERT INTO ei_files(id,task_id,name,mime,size,sha256,bytes,source,observed_at,uploaded_by,created_at,state) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)',key,task.id,'TEST-old.txt','text/plain',bytes.length,C.hash(bytes),bytes,'TEST old fixture',TS,f.operator.id,'2025-01-01T00:00:00.000Z','withdrawn');return key;};
 const linked=insertOld(f.tasks[0]),rid=C.id();f.s.run('INSERT INTO ei_receipts VALUES(?,?,?,?,?,?,?,?)',rid,f.tasks[0].id,'TEST-old',C.hash('TEST'),'{}',null,f.operator.id,TS);f.s.run('INSERT INTO ei_links VALUES(?,?)',rid,linked);throws(()=>E.purgeUnlinked(f.s,f.admin,linked,{note:'TEST backup reference'}),'LINKED');const unlinked=insertOld(f.tasks[1]);assert.equal(E.purgeUnlinked(f.s,f.admin,unlinked,{note:'TEST backup verified'}).purged,true);assert.equal(f.s.get('SELECT COUNT(*) n FROM ei_files').n,1);
}finally{f.s.close();}});
test('JPEG 结构验证与未知请求字段、非法 JSON/类型和上传体积限制',async()=>{const f=fixture();try{
 // Deliberately tiny structural fixture, not claimed to be an actual photograph or decoder test.
 const bytes=Buffer.from('ffd8ffc0000b080001000101011100ffda0008010100003f0000ffd9','hex');assert.equal(f.upload(f.tasks[0],{name:'TEST.jpg',mime:'image/jpeg',base64:bytes.toString('base64')}).mime,'image/jpeg');throws(()=>f.upload(f.tasks[0],{name:'bad.jpg',mime:'image/jpeg',base64:Buffer.from('not jpeg').toString('base64')}),'FILE_FORMAT');
 const app=createEvidenceApp(f.s),op=await client(app);assert.equal((await op('/api/evidence','POST',{}, {'content-type':'text/plain'})).status,415);assert.equal((await op('/api/evidence','POST',{forged:true})).data.code,'UNKNOWN_FIELDS');
 const token=C.login(f.s,'TEST_operator','TEST-password-9247').token,headers={origin:'http://127.0.0.1:8791','content-type':'application/json',cookie:'geo_session='+token};const r=await app(new Request('http://127.0.0.1:8791/api/receipt-imports/preview',{method:'POST',headers,body:'{broken'}));assert.equal(r.status,400);assert.equal((await r.json()).code,'INVALID_JSON');const huge=await app(new Request('http://127.0.0.1:8791/api/evidence',{method:'POST',headers,body:' '.repeat(7500001)}));assert.equal(huge.status,413);
}finally{f.s.close();}});
test('失败后明确重试可追加新 attempt，保留失败原回执和原始尝试记录',()=>{const f=fixture();try{
 const t=f.tasks[0],failed=f.receipt(t,[],{status:'failed',error_code:'TEST_TIMEOUT',message:'TEST timeout',output:{}});f.commit(f.preview([failed]));C.taskAction(f.s,f.operator,t.id,{action:'retry'});const x=f.upload(),ok=f.receipt(t,[x.id],{attempt_id:'TEST-second-attempt'});assert.equal(f.commit(f.preview([ok])).counts.imported,1);assert.equal(f.s.get('SELECT COUNT(*) n FROM ei_receipts').n,2);assert.equal(f.s.get('SELECT COUNT(*) n FROM answers').n,1);assert.equal(f.commit(f.preview([failed])).counts.duplicate,1);assert.equal(f.s.get('SELECT COUNT(*) n FROM ei_receipts').n,2);
}finally{f.s.close();}});

test('未关联附件的核验/撤回不会改变旧单条采样的有效状态',async()=>{const f=fixture();try{
 const app=createEvidenceApp(f.s),rv=await client(app,'TEST_reviewer'),r=f.receipt(f.tasks[0],[]),a=M.submitSample(f.s,f.operator,f.tasks[0].id,r.output);
 assert.equal((await rv('/api/answers/'+a.id+'/evaluate','POST',{classification:'positive',rank_applicable:false,evidence:'TEST original review'})).status,200);
 const x=f.upload();E.reviewFile(f.s,f.reviewer,x.id,{state:'accepted',note:'TEST unrelated evidence'});assert.equal(f.s.get('SELECT state FROM tasks WHERE id=?',f.tasks[0].id).state,'succeeded');
 E.withdraw(f.s,f.operator,x.id,{note:'TEST unrelated withdrawal'});assert.equal(f.s.get('SELECT state FROM tasks WHERE id=?',f.tasks[0].id).state,'succeeded');
 assert.equal(f.s.get('SELECT COUNT(*) n FROM ei_links').n,0);
}finally{f.s.close();}});

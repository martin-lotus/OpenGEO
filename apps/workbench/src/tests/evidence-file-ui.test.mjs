import {test} from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import {randomBytes} from 'node:crypto';
import {openStore,provisionUser,saveBrand,saveQuestion} from '../core.mjs';import {createBatch} from '../monitor.mjs';import {createEvidenceApp} from '../evidence/app.mjs';
test('evidence UI file-input handlers upload actual File bytes, read selected JSON, preview and commit (DOM stub not real file picker)',async()=>{
 const s=openStore();try{
 const pw=randomBytes(24).toString('hex'),u=provisionUser(s,{username:'TEST-evidence',password:pw}),brand=saveBrand(s,u,{name:'TEST 合成品牌'}),q=saveQuestion(s,u,{brand_id:brand.id,text:'TEST 如何选择工具？',status:'active'});
 const b=createBatch(s,u,{title:'TEST UI',brand_id:brand.id,questions:[q.id],sources:[{platform:'TEST'}]});const t=s.get('SELECT * FROM tasks WHERE business_ref=?',b.id),app=createEvidenceApp(s,{environment:'TEST'}),origin='http://127.0.0.1:8795';
 const login=await app(new Request(origin+'/api/login',{method:'POST',headers:{origin},body:JSON.stringify({username:u.username,password:pw})}));assert.equal(login.status,200);const cookie=login.headers.get('set-cookie').split(';')[0];
 const nodes=new Map();class Element{constructor(){this.hidden=false;this.disabled=false;this.value='';this.textContent='';this.children=[];this.listeners={};this.files=[];}append(x){this.children.push(x);}replaceChildren(...x){this.children=x;}add(x){this.children.push(x);}addEventListener(k,fn){this.listeners[k]=fn;}setAttribute(k,v){this[k]=v;}reset(){}click(){}}
 const node=k=>{if(!nodes.has(k))nodes.set(k,new Element());return nodes.get(k)};
 const bytes='TEST 合成原文，仅用于文件上传测试';const file=new File([bytes],'test.txt',{type:'text/plain'}),observed='2026-12-01T00:00:00Z',values=new Map([['file',file],['source','TEST synthetic'],['observed_at',observed]]);
 const context=vm.createContext({document:{body:{dataset:{}},querySelector:node,createElement:()=>new Element()},Option:class{constructor(label,value){this.label=label;this.value=value}},FormData:class{get(k){return values.get(k)}},fetch:async(p,o={})=>app(new Request(origin+p,{...o,headers:{...o.headers,origin,cookie}})),URL,Blob,File,btoa,setTimeout,console});
 vm.runInContext(await (await app(new Request(origin+'/evidence.js'))).text(),context);await new Promise(r=>setImmediate(r));node('#task').value=t.id;node('#search').value='';
 await node('#upload').listeners.submit({preventDefault(){},target:node('#upload')});
 assert.equal(node('#error').textContent,'');const f=s.get('SELECT * FROM ei_files');assert.equal(Buffer.from(f.bytes).toString(),bytes);assert.equal(f.state,'pending');
 const receipt={schema_version:1,task_id:t.id,attempt_id:'TEST-UI-1',executor_ref:'TEST人工',started_at:observed,finished_at:observed,status:'success',error_code:'',message:'',execution_mode:'manual',input_hash:(await (await app(new Request(origin+'/api/tasks/'+t.id+'/evidence-package',{headers:{cookie}}))).json()).input_hash,output:{answer_text:'TEST 合成回答',observed_at:observed,model:'unknown',search_requested:'unknown',search_observed:'unknown',evidence_url:'',evidence_note:'TEST',citations:[]},evidence_refs:[f.id]};
 node('#receipt-file').files=[new File([JSON.stringify({schema_version:1,receipts:[receipt]})],'test.json',{type:'application/json'})];
 await node('#receipt-file').onchange({preventDefault(){}});assert.match(node('#receipts').value,/TEST-UI-1/);
 await node('#preview').onclick({preventDefault(){}});assert.equal(node('#error').textContent,'');assert.equal(node('#commit').disabled,false);assert.equal(s.get('SELECT COUNT(*) n FROM answers').n,0);
 await node('#commit').onclick({preventDefault(){}});assert.equal(node('#error').textContent,'');assert.equal(s.get('SELECT COUNT(*) n FROM answers').n,1);assert.equal(s.get('SELECT state FROM tasks WHERE id=?',t.id).state,'review_required');
 }finally{s.close()}
});

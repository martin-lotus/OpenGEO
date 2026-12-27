import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../app.mjs';
import {openStore,provisionUser,saveBrand,saveQuestion} from '../core.mjs';

test('batch creation prepares one writing task per question atomically and can be retried',async()=>{
 const s=openStore();
 try{
  const username='TEST-batch',password='TEST-password-123',origin='http://127.0.0.1:8787';
  const user=provisionUser(s,{username,password}),brand=saveBrand(s,user,{name:'测试品牌'});
  const questions=[['团队如何评估工具？','comparison'],['采购时怎么核对费用？','faq']].map(([text,genre])=>{
   const q=saveQuestion(s,user,{brand_id:brand.id,text,genre});
   return {question_id:q.id,question_version:q.version};
  });
  const app=createApp(s,{environment:'TEST'});
  const login=await app(new Request(origin+'/api/login',{method:'POST',headers:{origin},body:JSON.stringify({username,password})}));
  assert.equal(login.status,200);
  const cookie=login.headers.get('set-cookie').split(';')[0];
  const submit=questions=>app(new Request(origin+'/api/creation/batch',{method:'POST',headers:{origin,cookie},
   body:JSON.stringify({questions,genre:'faq',idem_key:'TEST-batch'})}));
  const taskCount=()=>s.get("SELECT COUNT(*) n FROM tasks WHERE kind='draft'").n;

  assert.equal((await submit([questions[0],{...questions[1],question_version:999}])).status,409);
  assert.equal(taskCount(),0);
  assert.equal(s.get('SELECT COUNT(*) n FROM content_briefs').n,0);
  assert.equal((await submit([questions[0],questions[0]])).status,400);

  const response=await submit(questions);
  assert.equal(response.status,200);
  const briefs=await response.json();
  assert.deepEqual(briefs.map(b=>b.question_id),questions.map(q=>q.question_id));
  assert.ok(briefs.every(b=>b.research_id&&b.task_id&&!b.article_id));
  assert.deepEqual(briefs.map(b=>b.genre),['comparison','faq']);
  assert.deepEqual(briefs.map(b=>JSON.parse(s.get('SELECT input_json FROM tasks WHERE id=?',b.task_id).input_json).writing_template.genre.id),['comparison','faq']);
  const retry=await (await submit(questions)).json();
  assert.ok(retry.every(b=>b.duplicate));
  assert.deepEqual(retry.map(b=>b.task_id),briefs.map(b=>b.task_id));
  assert.equal(taskCount(),2);
 }finally{s.close();}
});

test('multi-select creation shows each stored group without a genre or rewrite control',async()=>{
 const {appScript}=await import('../assets.mjs'),vm=await import('node:vm');
 const s=openStore();
 try{
  const username='TEST-batch-ui',password='TEST-password-123',origin='http://127.0.0.1:8787';
  const user=provisionUser(s,{username,password}),brand=saveBrand(s,user,{name:'测试品牌'});
  const questions=[['团队如何评估工具？','comparison'],['培训场景怎么设计？','scenario']].map(([text,genre])=>{
   const q=saveQuestion(s,user,{brand_id:brand.id,text,genre});
   return {id:q.id,current_version:q.version,text,brand_id:brand.id,genre,answers:[]};
  });
  const app=createApp(s,{environment:'TEST'}),login=await app(new Request(origin+'/api/login',{method:'POST',headers:{origin},body:JSON.stringify({username,password})})),cookie=login.headers.get('set-cookie').split(';')[0];
  const requests=[];
  const fetch=(path,options={})=>{
   if(path==='/api/creation/batch')requests.push(JSON.parse(options.body));
   return app(new Request(origin+path,{...options,headers:{...options.headers,origin,cookie}}));
  };
  const nodes=new Map(),el=key=>{if(!nodes.has(key))nodes.set(key,{innerHTML:'',textContent:'',value:'',classList:{add(){},remove(){}},addEventListener(){},showModal(){this.open=true;}});return nodes.get(key);};
  const context=vm.createContext({fetch,document:{querySelector:el,addEventListener(){}},location:{hash:''},setTimeout,clearTimeout,console,URL,URLSearchParams,Blob,crypto:{randomUUID:()=> 'TEST-ui-batch'},FormData:class{get(){return ''}has(){return false}}});
  vm.default.runInContext(appScript,context);await new Promise(resolve=>setImmediate(resolve));
  await vm.default.runInContext('questionCreationForm('+JSON.stringify(questions)+',true)',context);
  const html=el('#dialog-body').innerHTML;
  assert.match(html,/产品对比/);assert.match(html,/场景方案/);
  assert.doesNotMatch(html,/name="genre"|force_rewrite|本周已有稿件/);
  await vm.default.runInContext("formHandler({execution:'manual',genre:'faq'})",context);
  assert.equal(requests.length,1);assert.equal(requests[0].genre,undefined);
  assert.deepEqual(s.all('SELECT genre FROM content_briefs ORDER BY created_at,id').map(b=>b.genre).sort(),['comparison','scenario']);
 }finally{s.close()}
});

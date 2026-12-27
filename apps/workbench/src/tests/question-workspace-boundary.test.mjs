import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';
import {openStore,provisionUser} from '../core.mjs';
import {createApp} from '../app.mjs';
const origin='http://127.0.0.1:8787';

test('question library stays primary; expansion has no creation path or fictitious industry datasets, and explicit import refreshes one library',async()=>{
 const s=openStore();try{
  let wordGate=null;const modelClient={status:()=>({enabled:true}),generate:async messages=>{if(wordGate)await wordGate;const input=JSON.parse(messages[1].content);return {model:'TEST-scenes',content:JSON.stringify(messages[0].content.includes('不输出问题候选')?{groups:{category:[],role:['咨询主管'],scenario:['新人培训']}}:{candidates:[{text:'团队如何挑选适合新人培训的工具？',terms:{category:input.groups.category[0]}}]})};}};
  const admin=provisionUser(s,{username:'TEST-boundary',password:'TEST-password-123'}),app=createApp(s,{environment:'TEST',modelClient});
  const login=await app(new Request(origin+'/api/login',{method:'POST',headers:{origin},body:JSON.stringify({username:'TEST-boundary',password:'TEST-password-123'})}));const cookie=login.headers.get('set-cookie').split(';')[0],requests=[];let creationAvailable=false;
  const dispatch=async(path,opts={})=>{const p=String(path);requests.push({path:p,method:opts.method||'GET',body:opts.body?JSON.parse(opts.body):null});if(p.startsWith('/api/creation')&&!creationAvailable)return Response.json({error:'TEST writing service unavailable'},{status:503});return app(new Request(origin+p,{...opts,headers:{...opts.headers,origin,cookie}}));};
  const post=async(path,body)=>{const r=await dispatch('/api'+path,{method:'POST',body:JSON.stringify(body)});assert.ok(r.ok,path+' '+r.status);return r.json();};
  await post('/legacy/default',{});
  const catalog=await (await dispatch('/api/intent/catalog')).json();assert.deepEqual(catalog.presets,[]);assert.equal(s.get('SELECT COUNT(*) n FROM brands').n,2);assert.equal(s.get('SELECT COUNT(*) n FROM questions').n,10);
  const nodes=new Map();function element(key){if(!nodes.has(key))nodes.set(key,{innerHTML:'',textContent:'',hidden:false,value:'',open:false,classList:{add(){},remove(){}},addEventListener(){},showModal(){this.open=true;},close(){this.open=false;}});return nodes.get(key);}
  const formFields={brand_id:'jelly',category:'培训工具',auto_rules:'on',count:'30'};
  const context=vm.createContext({FormData:class{get(k){return formFields[k]??null}has(k){return k in formFields}getAll(k){return k==='selected_rules'?['C']:[]}},fetch:dispatch,document:{querySelector:element,addEventListener(){}},location:{hash:''},setTimeout,clearTimeout,console,URL,URLSearchParams,Blob,crypto:webcrypto});
  vm.runInContext(await (await dispatch('/app.js')).text(),context);
  await new Promise(resolve=>setImmediate(resolve));
  await vm.runInContext(`user=${JSON.stringify(admin)};route='questions';render()`,context);
  const html=element('#root').innerHTML;assert.ok(!html.includes('class="panel error"'));
  assert.ok(html.includes('aria-label="客户问题库"')&&html.indexOf('aria-label="客户问题库"')<html.indexOf('aria-label="拓词工具"'),html.slice(0,300));
  assert.match(html,/<details id="question-tools"[^>]* open>/,'拓词区默认展开');
  const expansion=vm.runInContext('sceneWorkspace()',context),library=vm.runInContext('questionLibrary()',context);
  assert.equal(html.match(/data-act="question-new"/g)?.length,1);
  assert.match(html.split('class="question-workspace"')[0],/data-act="question-new"[^>]*>新增问题<\/button>/);
  assert.doesNotMatch(library,/data-act="scene-expand"/);
  assert.match(expansion,/data-act="question-edit"[^>]*>手动新增问题<\/button>/);
  const entryDialog=element('#dialog-title').textContent,entryRuns=requests.filter(r=>r.path==='/api/intent/runs'&&r.method==='POST').length;
  const category=element('#scene-form [name="category"]');category.value='保留已填写的业务';category.focus=()=>{category.focused=true;};
  const scenePane=element('#question-tools .scene-words');scenePane.scrollIntoView=()=>{scenePane.scrolled=true;};
  element('#question-tools').open=false;category.focused=false;scenePane.scrolled=false;
  await vm.runInContext("handlers['question-new']()",context);
  assert.equal(element('#question-tools').open,true);assert.equal(category.focused,true);assert.equal(scenePane.scrolled,true);
  assert.equal(category.value,'保留已填写的业务');assert.equal(element('#dialog-title').textContent,entryDialog,'新增入口直接进入AI拓词，不打开手动表单');
  assert.equal(requests.filter(r=>r.path==='/api/intent/runs'&&r.method==='POST').length,entryRuns,'定位拓词区不会直接请求模型');
  assert.match(library,/历史|候选/);assert.match(library,/data-act="question-create"/);
  assert.doesNotMatch(expansion,/生成文章|开始创作|scene-create|question-create|加载行业词库|name="preset"|通用 B2B 采购/);
  assert.equal(vm.runInContext('sceneResults()',context),'');assert.ok(!requests.some(r=>r.path.startsWith('/api/creation')),'question browsing must not depend on writing APIs');

  const run=await post('/intent/runs',{brand_id:'jelly',groups:{category:['TEST受控工具']},auto_rules:true});
  await vm.runInContext(`sceneRun=${JSON.stringify(run)};sceneState={...getSceneState(),brand_id:'jelly',dirty:false};render()`,context);
  const before=vm.runInContext('sceneResults()',context);assert.match(before,/编辑候选/);assert.match(before,/加入问题库/);assert.doesNotMatch(before,/生成文章|scene-create|question-create/);
  const cid=run.candidates[0].id;
  assert.match(before,/加入问题库并启用/);
  element('#scene-picks').querySelectorAll=()=>[{value:cid}];
  await vm.runInContext("handlers['intent-import']()",context);
  assert.equal(s.get('SELECT status FROM questions WHERE id=(SELECT imported_question_id FROM intent_candidates WHERE id=?)',cid).status,'active');
  assert.equal(s.get('SELECT COUNT(*) n FROM questions').n,11);assert.equal(s.get('SELECT COUNT(*) n FROM content_briefs').n,0);assert.equal(s.get('SELECT COUNT(*) n FROM articles').n,0);
  const after=vm.runInContext('sceneResults()',context);assert.equal(after,'');assert.ok(!after.includes(run.candidates[0].text),'imported question must not have a second editor in the expansion pane');
  assert.match(vm.runInContext('questionLibrary()',context),/TEST受控工具/);
  await vm.runInContext(`handlers['scene-save'](${JSON.stringify(cid)})`,context);assert.equal(s.get('SELECT COUNT(*) n FROM questions').n,11);
  assert.ok(!requests.some(r=>r.path.startsWith('/api/creation')),'expansion and import must not request or prepare writing');

  assert.match(expansion,/data-act="scene-clear"/);assert.match(expansion,/AI 生成问题/);
  const modalBefore=element('#dialog-title').textContent;
  await vm.runInContext('suggestSceneWords()',context);
  assert.equal(element('#dialog-title').textContent,modalBefore,'AI补词不弹窗');
  assert.equal(vm.runInContext('getSceneState().groups.role[0]',context),'咨询主管');
  assert.match(vm.runInContext('sceneWorkspace()',context),/咨询主管/);
  assert.equal(vm.runInContext('getSceneState().groups.category[0]',context),'培训工具');
  assert.equal(requests.filter(r=>r.path==='/api/intent/suggestions').length,1);
  await vm.runInContext("handlers['scene-clear']()",context);
  assert.equal(vm.runInContext('Object.values(getSceneState().groups).flat().length',context),0);
  assert.equal(vm.runInContext('getSceneState().stage',context),'');assert.equal(vm.runInContext('sceneRun',context),null);
  let release;wordGate=new Promise(resolve=>release=resolve);
  const pending=vm.runInContext('suggestSceneWords()',context);await new Promise(resolve=>setImmediate(resolve));
  await vm.runInContext('clearScene()',context);release();await pending;wordGate=null;
  assert.equal(vm.runInContext('Object.values(getSceneState().groups).flat().length',context),0,'清空后迟到的AI返回不能恢复预填');
  const listeners={};element('#scene-form').elements={};element('#scene-form').addEventListener=(name,fn)=>listeners[name]=fn;
  await vm.runInContext('bindScene()',context);await listeners.submit({preventDefault(){}});
  const generation=requests.filter(r=>r.path==='/api/intent/runs'&&r.method==='POST').at(-1);
  assert.equal(generation.body.mode,'ai');assert.equal(generation.body.grounded,true);
  assert.equal(vm.runInContext('sceneRun.model',context),'TEST-scenes');
  wordGate=new Promise(resolve=>release=resolve);const pendingGeneration=listeners.submit({preventDefault(){}});await new Promise(resolve=>setImmediate(resolve));
  await vm.runInContext('clearScene()',context);release();await pendingGeneration;wordGate=null;
  assert.equal(vm.runInContext('sceneRun',context),null,'清空后迟到的问题生成不能恢复候选');
  element('#scene-form').elements=null;

  creationAvailable=true;const stored=s.get('SELECT imported_question_id id FROM intent_candidates WHERE id=?',cid).id;
  await vm.runInContext(`handlers['question-create'](${JSON.stringify(stored)})`,context);
  assert.equal(element('#dialog-title').textContent,'选择文章种类');assert.ok(requests.some(r=>r.path==='/api/creation/genres'));assert.equal(s.get('SELECT COUNT(*) n FROM content_briefs').n,0,'opening genre picker does not create a draft task');
  await vm.runInContext("user={id:'TEST-reviewer',role:'reviewer'};route='questions';render()",context);
  assert.match(element('#root').innerHTML,/aria-label="客户问题库"/);assert.doesNotMatch(element('#root').innerHTML,/aria-label="拓词工具"|data-act="question-create"/);
 }finally{s.close();}
});

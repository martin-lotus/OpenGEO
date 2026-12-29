import {test} from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import {openStore,provisionUser} from '../core.mjs';import {createApp} from '../app.mjs';
const origin='http://127.0.0.1:8787';
test('V3 static entry and actual UI script render eight work areas and subordinate settings with real in-process API data (DOM stub, not browser)',async()=>{
 const s=openStore();try{
 provisionUser(s,{username:'TEST-admin',password:'TEST-password-123'});const app=createApp(s,{environment:'TEST'});
 const login=await app(new Request(origin+'/api/login',{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify({username:'TEST-admin',password:'TEST-password-123'})}));const cookie=login.headers.get('set-cookie').split(';')[0];
 const dispatch=(path,opts={})=>app(new Request(origin+path,{...opts,headers:{...opts.headers,origin,cookie}}));
 const root=await dispatch('/');assert.equal(root.status,200);const html=await root.text();assert.match(html,/<div class="brandmark"><strong translate="no"><span aria-hidden="true">🐙<\/span> OpenGEO<\/strong>/);assert.doesNotMatch(html,/果冻科技/);
 const css=await dispatch('/style.css');assert.equal(css.status,200);assert.match(await css.text(),/\.layout/);
 const script=await (await dispatch('/app.js')).text();assert.match(script,/采样回执/);
 const migrated=await dispatch('/api/legacy/default',{method:'POST',body:'{}'});assert.equal(migrated.status,200);assert.equal((await migrated.json()).questions,10);
 const nodes=new Map();function element(key){if(!nodes.has(key))nodes.set(key,{innerHTML:'',textContent:'',hidden:false,value:'',classList:{add(){},remove(){}},addEventListener(){}});return nodes.get(key)}
 const context=vm.createContext({fetch:dispatch,document:{querySelector:element,addEventListener(){}},location:{hash:''},setTimeout,clearTimeout,console,URL,URLSearchParams,Blob});
 vm.runInContext(script,context); // /api/me initially renders overview asynchronously
 await new Promise(resolve=>setImmediate(resolve));
 await vm.runInContext("user={id:'TEST',username:'TEST-admin',role:'admin'};render()",context);
 assert.deepEqual(Array.from(element('#nav').innerHTML.matchAll(/data-page="([^"]+)"/g),m=>m[1]),['overview','brand','website','questions','monitor','content','publishing','tasks']);
 assert.match(element('#root').innerHTML,/开始使用 GEO 工作台/);
 assert.equal(vm.runInContext("applyPage('settings/brand');route",context),'brand');
 await vm.runInContext("navigate('settings/resources')",context);
 assert.match(element('#root').innerHTML,/data-id="system" aria-pressed="false".*data-id="resources" aria-pressed="true"/);
 assert.match(element('#root').innerHTML,/账号资源/);
 await vm.runInContext("navigate('settings')",context);
 assert.equal(vm.runInContext('location.hash',context),'settings/system');
 assert.match(element('#root').innerHTML,/data-id="system" aria-pressed="true".*data-id="resources" aria-pressed="false"/);
 assert.match(element('#root').innerHTML,/模型配置/);
 assert.equal(vm.runInContext("data={brands:[{id:'a',website:'example.org'}],articles:[{brand_id:'a'}],report:{onboarding:{activeBrands:['a'],monitoredBrands:['a']}}};onboardingGuide()",context),'');
 assert.match(vm.runInContext("data.report.onboarding.monitoredBrands=['b'];onboardingGuide()",context),/data-id="monitor\/answers"/);
 for(const r of ['overview','brand','questions','website','content','content/topics','monitor','monitor/answers','monitor/results','publishing','publishing/publications','publishing/channels','publishing/inquiries','tasks','settings/brand','settings/resources','settings/system']){
  await vm.runInContext("route='"+r+"';render()",context);
  const html=element('#root').innerHTML;assert.ok(html.includes('panel')||html.includes('publishing-page'),r+': '+html.slice(0,200));assert.ok(!html.includes('class="panel error"'),r);
 }
 const report=await (await dispatch('/api/report')).json();assert.equal(report.counts.questions,10);assert.equal(report.counts.valid_answers,0);assert.equal(report.metrics.length,0);
 }finally{s.close()}
});

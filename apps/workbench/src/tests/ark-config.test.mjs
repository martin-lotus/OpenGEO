import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync,writeFileSync,statSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import vm from 'node:vm';
import {createModelSettings,providers} from '../model-settings.mjs';

const saved={default_id:'deepseek',configs:[{id:'deepseek',provider:'deepseek',name:'DeepSeek',base_url:'https://api.deepseek.com',model:'deepseek-flash',api_key:'TEST-existing'}]};
const env={ARK_API_KEY:'TEST-env-key',ARK_MODEL:'doubao-seed-2-2-turbo-261215'};

test('Ark environment config is imported once, editable and deletable like any saved model',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'geo-ark-config-'));
 try{
  const path=join(dir,'models.json');writeFileSync(path,JSON.stringify(saved));
  const calls=[];
  const fetchImpl=async(url,options)=>{calls.push({url,auth:options.headers.Authorization,body:JSON.parse(options.body)});return Response.json({choices:[{finish_reason:'stop',message:{content:'OK'}}]});};
  const options={path,env,fetchImpl};
  const ms=createModelSettings(options);
  assert.equal(ms.list().default_id,'deepseek');
  const visible=ms.list().configs.find(c=>c.provider==='doubao');
  assert.deepEqual(visible,{id:'doubao-env',provider:'doubao',name:'豆包 · 火山方舟',base_url:providers.find(p=>p.id==='doubao').base_url,model:env.ARK_MODEL,has_key:true});
  assert.ok(!JSON.stringify(ms.list()).includes(env.ARK_API_KEY));
  assert.ok(!JSON.stringify(ms.configuredProviders()).includes(env.ARK_API_KEY));
  assert.equal(statSync(path).mode&0o777,0o600);
  assert.deepEqual(JSON.parse(readFileSync(path,'utf8')).configs[0],saved.configs[0]);
  assert.equal(ms.resolveMonitorProvider('doubao').api_key,env.ARK_API_KEY);
  // The blank key in the normal edit form keeps the current credential.
  ms.update({...visible,model:'doubao-seed-2-2-turbo-edited',api_key:''});
  assert.equal(ms.resolveProvider('doubao').api_key,env.ARK_API_KEY);
  await ms.testConnection({...visible,api_key:''});
  assert.equal(calls.at(-1).auth,'Bearer TEST-env-key');
  ms.update({...visible,api_key:'TEST-new-key'});
  ms.update({action:'default',id:visible.id});
  assert.throws(()=>ms.update({action:'delete',id:visible.id}),/请先将其他模型设为默认/);
  const restarted=createModelSettings(options);
  assert.equal(restarted.list().default_id,visible.id);
  assert.equal(restarted.list().configs.filter(c=>c.provider==='doubao').length,1);
  assert.equal(restarted.resolveMonitorProvider('doubao').api_key,'TEST-new-key');
  await restarted.generate([{role:'user',content:'test'}]);
  assert.equal(calls.at(-1).url,'https://ark.cn-beijing.volces.com/api/v3/chat/completions');
  assert.equal(calls.at(-1).auth,'Bearer TEST-new-key');
  assert.deepEqual(calls.at(-1).body.thinking,{type:'disabled'});
  assert.equal(calls.at(-1).body.tools,undefined);
  assert.equal(createModelSettings({...options,env:{}}).resolveProvider('doubao').api_key,'TEST-new-key');
  assert.equal(createModelSettings({...options,env:{...env,GEO_NO_EXTERNAL_MODELS:'1'}}).resolveMonitorProvider('doubao'),null);
  restarted.update({action:'default',id:'deepseek'});
  restarted.update({action:'delete',id:visible.id});
  const deleted=createModelSettings(options);
  assert.equal(deleted.list().default_id,'deepseek');
  assert.deepEqual(deleted.list().configs.map(c=>c.id),['deepseek']);
  assert.equal(deleted.resolveProvider('doubao'),null);
  assert.equal(deleted.resolveMonitorProvider('doubao'),null);
  assert.ok(!deleted.configuredProviders().some(c=>c.provider==='doubao'));
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test('Ark import never overwrites saved credentials and migrates a previously selected environment default',()=>{
 const dir=mkdtempSync(join(tmpdir(),'geo-ark-migrate-'));
 try{
  const path=join(dir,'models.json');
  const existing={id:'saved-ark',provider:'doubao',name:'My Doubao',base_url:providers.find(p=>p.id==='doubao').base_url,model:'TEST-model',api_key:'TEST-saved-key'};
  writeFileSync(path,JSON.stringify({...saved,configs:[...saved.configs,existing]}));
  const ms=createModelSettings({path,env});
  assert.equal(ms.list().configs.length,2);
  assert.equal(ms.resolveMonitorProvider('doubao').api_key,existing.api_key);
  ms.update({action:'delete',id:existing.id});
  assert.equal(createModelSettings({path,env}).resolveMonitorProvider('doubao'),null);
  writeFileSync(path,JSON.stringify({...saved,default_id:'doubao-env'}));
  const selected=createModelSettings({path,env});
  assert.equal(selected.list().default_id,'doubao-env');
  assert.equal(createModelSettings({path,env:{}}).resolveProvider('doubao').api_key,env.ARK_API_KEY);
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test('initial setup without a saved settings file imports Ark without auto-switching generation default',()=>{
 const dir=mkdtempSync(join(tmpdir(),'geo-ark-fresh-'));
 try{
  const path=join(dir,'models.json'),options={path,env};
  const ms=createModelSettings(options);
  assert.equal(ms.list().default_id,null);
  assert.equal(ms.resolveMonitorProvider('doubao').api_key,env.ARK_API_KEY);
  ms.update({action:'delete',id:'doubao-env'});
  assert.equal(createModelSettings(options).list().configs.length,0);
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test('model rows use identical markup and all three actions for every non-default configuration',()=>{
 const preset=providers.find(p=>p.id==='doubao');
 const row={id:'same',provider:preset.id,name:preset.name,model:env.ARK_MODEL,has_key:true};
 const context=vm.createContext({publishingTabs:[],data:{modelSettings:{providers,default_id:'other',configs:[row]}},uiText:v=>v,text:v=>String(v),platformMark:()=>'<i></i>',box:(_,html)=>html,btn:(label,act,id)=>`<button data-act="${act}" data-id="${id}">${label}</button>`,rowActions:(_, ...items)=>items.filter(Boolean).join('')});
 vm.runInContext(readFileSync(new URL('../public/pages/settings.js',import.meta.url),'utf8'),context);
 const normal=vm.runInContext('modelPanel()',context);
 context.data.modelSettings.configs=[{...row,source:'environment'}];
 assert.equal(vm.runInContext('modelPanel()',context),normal);
 assert.doesNotMatch(normal,/本机|<small>/);
 assert.match(normal,/data-act="model-default".*data-act="model-edit".*data-act="model-delete"/);
 context.data.modelSettings.default_id=row.id;
 const active=vm.runInContext('modelPanel()',context);
 assert.match(active,/默认模型/);assert.match(active,/data-act="model-edit"/);assert.doesNotMatch(active,/data-act="model-(default|delete)"/);
});

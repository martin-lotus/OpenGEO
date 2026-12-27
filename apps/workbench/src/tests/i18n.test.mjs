import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {localeScript} from '../assets.mjs';

function locale(code){
 let observer,options;
 const document={documentElement:{},body:{},querySelectorAll:()=>[]};
 const context=vm.createContext({
  document,localStorage:{getItem:()=>code},
  MutationObserver:class{constructor(fn){observer=fn;}observe(_,opts){options=opts;}}
 });
 vm.runInContext(localeScript,context);
 return {context,translate:value=>context.uiText(value),observer,options,document};
}

test('English covers monitoring metadata, model actions, schedules and feedback',()=>{
 const {translate}=locale('en');
 const cases={
  '12/14/2026, 12:38:10 · 真实网页端 · 平台默认':'12/14/2026, 12:38:10 · Website · Platform default',
  '未提及':'Not mentioned','AI 信源分析':'AI citation sources','品牌提及':'Brand mentions','按域名':'Domains','按页面':'Pages',
  '上海果真很冻龄科技 · 问题版本 1 · 第 1 次':'上海果真很冻龄科技 · Version 1 · Round 1',
  '更多操作':'More actions','当前客户端':'Current client','点击图标切换':'Click an icon to switch',
  '更换客户端':'Change client','获取接入指令':'Get connection instructions','工作目录':'Working directory',
  '每周自动写稿':'Weekly automated writing','新增排期':'Add schedule','每周一 10:00':'Every Monday at 10:00',
  '已启用':'Enabled','台北（Asia/Taipei）':'Taipei (Asia/Taipei)','仅写稿':'Writing only',
  '最近批次':'Latest batch','2026-12-14 周批次':'2026-12-14 weekly batch','已派发 17 / 17 篇':'17 / 17 dispatched',
  '编辑排期':'Edit schedule','暂停':'Pause','更早的批次（1）':'Earlier batches (1)',
  '添加模型 API':'Add model API','默认模型':'Default model','自定义 API':'Custom API',
  '设为默认':'Set as default','修改':'Edit','操作已保存':'Saved successfully',
  '测试连接':'Test connection','尚未测试':'Not tested','正在测试连接…':'Testing connection…','连接成功':'Connection successful','连接失败':'Connection failed','显示 API Key':'Show API key','保存配置':'Save configuration',
  '认证失败，请检查 API Key 和模型权限。':'Authentication failed. Check the API key and model permissions.',
  '0 条 · 1/2':'0 records · 1/2','搜索失败：请求失败':'Search failed: Request failed',
  '3 条回答，0 条待复核。':'3 answers, 0 pending review.',
  '用户名或密码不正确':'Incorrect username or password','请重新预览':'Preview again'
 };
 for(const [source,expected] of Object.entries(cases))assert.equal(translate(source),expected,source);
 assert.equal(translate('企业Qwen'),'企业Qwen');
 const zh=locale('zh-CN');
 for(const source of Object.keys(cases))assert.equal(zh.translate(source),source);
});

test('localizes updated text and textarea placeholders without rewriting protected data',()=>{
 const {observer,options}=locale('en');
 assert.equal(options.characterData,true);
 assert.ok(options.attributeFilter.includes('aria-valuetext'));
 const protectedElement={closest:()=>true};
 const original={nodeType:3,data:'未提及',parentElement:protectedElement};
 observer([{type:'characterData',target:original}]);
 assert.equal(original.data,'未提及');
 const status={nodeType:3,data:'正在搜索…',parentElement:{closest:()=>null}};
 observer([{type:'characterData',target:status}]);
 assert.equal(status.data,'Searching…');
 const child={nodeType:3,data:'未提及'};
 const attrs={placeholder:'填写真实业务或通用品类，每行一项'};
 const textarea={nodeType:1,matches:s=>s==='textarea',closest:()=>null,childNodes:[child],
  getAttribute:k=>attrs[k],setAttribute:(k,v)=>{attrs[k]=v;}};
 observer([{type:'attributes',target:textarea}]);
 assert.equal(attrs.placeholder,'Enter real business or general product categories, one per line');
 assert.equal(child.data,'未提及');
});

test('Russian and Spanish cover the existing localized messages',()=>{
 for(const code of ['ru','es']){
  const {context}=locale(code);
  const catalogs=vm.runInContext(`[englishMessages,${code==='ru'?'russianMessages':'spanishMessages'}]`,context);
  assert.deepEqual(Object.keys(catalogs[1]),Object.keys(catalogs[0]));
  assert.ok(Object.values(catalogs[1]).every(value=>value.trim()));
 }
});

test('international translations keep dynamic counts and original names',()=>{
 for(const [code,records,round] of [
  ['ru','Ответы: 3, на проверке: 0.','品牌 $& · Версия 1 · Раунд 2'],
  ['es','Respuestas: 3, pendientes de revisión: 0.','品牌 $& · Versión 1 · Ronda 2']
 ]){
  const {translate}=locale(code);
  assert.equal(translate('3 条回答，0 条待复核。'),records);
  assert.equal(translate('品牌 $& · 问题版本 1 · 第 2 次'),round);
 }
});

test('static action and form labels have localized entries',async()=>{
 const {readdirSync,readFileSync}=await import('node:fs');
 const base=new URL('../public/',import.meta.url);
 const files=['app.js','actions.js','navigation.js',...readdirSync(new URL('pages/',base)).filter(f=>f.endsWith('.js')).map(f=>'pages/'+f)];
 const translators=['en','ru','es'].map(code=>[code,locale(code).translate]);
 for(const file of files){
  const source=readFileSync(new URL(file,base),'utf8');
  const patterns=[
   /\b(?:btn|box|view|modal|saveForm|toast|searchField)\(\s*'([^'\\]+)'\s*(?=[,)])/g,
   /\b(?:F|S|T|M|K|L|J)\(\s*'[^'\\]*'\s*,\s*'([^'\\]+)'\s*(?=[,)])/g
  ];
  for(const pattern of patterns)for(const [,label] of source.matchAll(pattern)){
   if(/[\u3400-\u9fff]/.test(label))for(const [code,translate] of translators){
    assert.notEqual(translate(label),label,code+' '+file+': '+label);
   }
  }
 }
});

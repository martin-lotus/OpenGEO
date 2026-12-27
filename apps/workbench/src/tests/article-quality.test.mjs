import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import * as C from '../core.mjs';
import {evaluateArticle,similarTitles} from '../writing/article-quality.mjs';
import {prepareCreation,generateCreation} from '../creation.mjs';
import {contentRoutes,savePublishedUrl} from '../content.mjs';
import {activeTemplate,pinTemplate,templateRoutes,writingMessages} from '../writing-templates.mjs';
import {createWorkBuddy} from '../workbuddy.mjs';

const title='医美咨询师如何做好接诊复盘与团队验证？';
const body='# '+title+'\n\n接诊复盘是指依据真实沟通记录还原客户问题，并把待改进的动作落实到团队训练。\n\n## 如何验证复盘？\n\n建议先挑选3条脱敏录音，再让团队共同核对客户需求、沟通动作和后续跟进结果。\n\n1. 明确训练目标\n2. 核对记录\n\n## 常见问题\n\n### Q1：何时复盘？\n\n根据团队实际排班安排复盘时间。';

test('advisory quality checks measure prose and flag title duplication while respecting article genre',()=>{
 const report=evaluateArticle({title,body,question:title,genre:'scenario',title_history:[title.replace('？',''), '如何购买咨询工具？']});
 assert.equal(report.metrics.ordered_steps,true);assert.equal(report.metrics.number_count,1);assert.ok(report.metrics.paragraph_ready_rate>0);assert.equal(report.duplicates[0].exact,true);
 assert.ok(report.issues.some(issue=>issue.code==='title_duplicate'));
 assert.equal(similarTitles(title,['完全无关标题']).length,0);
 assert.ok(similarTitles(title,[title.replace('团队验证','团队核验')]).length);
 const faqBody='# '+title+'\n\n## 常见问题\n\n这是一个直接回应客户实际采购顾虑的完整回答，提供需要了解的条件与核验动作。';
 const faq=evaluateArticle({title,body:faqBody,genre:'faq'});assert.equal(faq.metrics.faq_share,100);assert.ok(!faq.issues.some(issue=>issue.code==='faq_share'));
 assert.ok(evaluateArticle({title,body:faqBody,genre:'product'}).issues.some(issue=>issue.code==='faq_share'));
});

test('new direct drafts use 2.4.0 history, return quality, and preserve prior template snapshots',async()=>{
 const s=C.openStore();try{
  const u=C.provisionUser(s,{username:'quality-admin',password:'quality-password-123'}),brand=C.saveBrand(s,u,{name:'质量测试品牌'}).id,other=C.saveBrand(s,u,{name:'另一测试品牌'}).id;
  savePublishedUrl(s,u,{brand_id:brand,title,public_url:'https://example.com/previous'});
  savePublishedUrl(s,u,{brand_id:other,title:'其他品牌私有标题',public_url:'https://example.com/other'});
  const q=C.saveQuestion(s,u,{brand_id:brand,text:title}),prepared=prepareCreation(s,u,{question_id:q.id,genre:'scenario',idem_key:'quality-direct'});
  const input=C.dec(C.row(s,'tasks',prepared.task_id).input_json);assert.equal(input.writing_template.version,'2.4.0');assert.deepEqual(input.title_history,[title]);
  const result=await generateCreation(s,u,prepared.id,{authorized:true},{status:()=>({enabled:true}),generate:async messages=>{
   assert.match(messages[0].content,/GEO 文章公共质量标准 2\.4\.0/);assert.deepEqual(JSON.parse(messages[1].content).title_history,[title]);
   return {model:'TEST',content:JSON.stringify({title,body,fact_ids:[],source_ids:[]})};
  }});
  assert.ok(result.quality.duplicates[0].exact);
  const checked=contentRoutes(s,u,'/api/articles/'+result.article_id+'/quality','GET',{});assert.equal(checked.article_version,1);assert.deepEqual(checked.duplicates,result.quality.duplicates);
  const old=templateRoutes(s,u,'/api/writing-templates','GET',{}).versions.find(v=>v.version==='2.3.0');assert.ok(old);
  const pinned=pinTemplate(old,'comparison');assert.equal(pinned.geo_skills.method_version,undefined);assert.doesNotMatch(writingMessages({writing_template:pinned})[0].content,/GEO 文章公共质量标准 2\.4\.0/);
  assert.equal(activeTemplate(s).version,'2.4.0');
 }finally{s.close();}
});

test('local weekly draft checker has the latest same-brand history at claim and runs without extra dependencies',()=>{
 const dir=mkdtempSync(join(tmpdir(),'geo-quality-')),dbPath=join(dir,'test.sqlite'),s=C.openStore(dbPath);
 try{
  const u=C.provisionUser(s,{username:'quality-admin',password:'quality-password-123'}),brand=C.saveBrand(s,u,{name:'质量测试品牌'}).id,q=C.saveQuestion(s,u,{brand_id:brand,text:title});
  const prepared=prepareCreation(s,u,{question_id:q.id,genre:'scenario',idem_key:'quality-local'}),bridge=createWorkBuddy(s,{dbPath,directory:join(dir,'queue')});
  const job=bridge.dispatch(u,prepared.task_id,{authorized:true});
  savePublishedUrl(s,u,{brand_id:brand,title,public_url:'https://example.com/just-published'});
  const claimed=bridge.claim(job.id),files=claimed.local_files,script=files.skills.find(item=>item.source==='methods/article-quality.mjs'),history=files.skills.find(item=>item.source==='methods/title-history.json');
  assert.ok(script&&history);assert.equal(C.hash(readFileSync(script.path)),script.hash);assert.equal(C.hash(readFileSync(history.path)),history.hash);assert.deepEqual(JSON.parse(readFileSync(history.path)),[title]);
  assert.match(readFileSync(files.instructions.path,'utf8'),/交稿质量检测/);
  const draftPath=join(dir,'draft.json');writeFileSync(draftPath,JSON.stringify({title,body}));
  const result=spawnSync(process.execPath,[script.path,files.data.path,draftPath,history.path],{encoding:'utf8'});assert.equal(result.status,0,result.stderr);assert.equal(JSON.parse(result.stdout).duplicates[0].exact,true);
 }finally{s.close();rmSync(dir,{recursive:true,force:true});}
});

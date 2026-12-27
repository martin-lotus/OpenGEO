import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import * as C from '../core.mjs';
import {skillCatalog,pinSkills,skillText,writingMethodText,intentSkillClient,skillRoutes} from '../geo-skills.mjs';
import {cleanMethodology,cleanEditorialInstructions} from '../geo-skills/methodology.mjs';
import {builtinTemplate,pinTemplate,writingMessages} from '../writing-templates.mjs';
import {createWorkBuddy} from '../workbuddy.mjs';
const obsolete=/四格式|四件套|四种格式|Four.Format|DeepSeek|豆包|千问|Kimi|元宝|Qianwen|Doubao|Yuanbao|Tongyi|\b(?:PDF|DOCX|Word|HTML|Kami|WeasyPrint|Pandoc)\b|Chain.of.Thought|Lost in the Middle/i;
test('all active methods retain detailed evidence/analysis rules without obsolete model or document-generation instructions',()=>{
 for(const {id} of skillCatalog()){const pack=pinSkills([id]),text=skillText(pack);assert.doesNotMatch(text,obsolete,id);assert.match(text,/工作步骤/,id);assert.match(text,/证据|来源/);assert.match(text,/结构化/);assert.doesNotMatch(writingMethodText(pack),obsolete);assert.ok(pack.method_files[id]);}
 for(const genre of builtinTemplate().genres){const messages=writingMessages({writing_template:pinTemplate(builtinTemplate(),genre.id,[])});assert.doesNotMatch(messages[0].content,obsolete,genre.id);assert.match(messages[0].content,/fact_ids只能/);}
});
test('clean imported custom methods at display and execution without stripping article text or evidence',()=>{
 const legacy='## 证据规则\n保留来源原句与日期。\n## 国内平台适配\nDeepSeek：强制拆解推理。\n豆包：缩短回答。\n## Four-Format Output\nAlways create PDF and DOCX.\n## 内容边界\n不能编造案例。';
 const cleaned=cleanMethodology(legacy);assert.doesNotMatch(cleaned,obsolete);assert.match(cleaned,/来源原句与日期/);assert.doesNotMatch(cleaned,/不能编造案例/);
 const t=pinTemplate(builtinTemplate(),'explainer',[]),{hash,...v}=t;v.genre.methodology=legacy;const snapshot={...v,hash:C.hash(C.enc(v))};const messages=writingMessages({writing_template:snapshot,question:'资料里提及PDF产品，正文数据不应被清洗'});assert.doesNotMatch(messages[0].content,obsolete);assert.match(messages[1].content,/PDF产品/);assert.ok(!JSON.parse(messages[1].content).writing_template.genre.methodology);
 const {hash:oldHash,...fallback}=snapshot;fallback.genre.methodology='## Four-Format Output\nAlways produce PDF and DOCX.';const fallbackMessages=writingMessages({writing_template:{...fallback,hash:C.hash(C.enc(fallback))}});assert.match(fallbackMessages[0].content,/工作台内容方法/);assert.doesNotMatch(fallbackMessages[0].content,obsolete);
});
test('intent adapter sends current task methods without extra model calls or old platform preferences',async()=>{
 let calls=0;const c=intentSkillClient({generate:async(m)=>{calls++;assert.doesNotMatch(m[0].content,obsolete);assert.match(m[0].content,/root_question_id/);assert.ok(m[0].content.endsWith('TEST当前字段'));return {content:'{}'};}});await c.generate([{role:'system',content:'TEST当前字段'}]);assert.equal(calls,1);
});
test('WorkBuddy receives only executable current methods and can return content without generating attachments',()=>{
 const dir=mkdtempSync(join(tmpdir(),'geo-current-methods-')),dbPath=join(dir,'test.sqlite'),s=C.openStore(dbPath);try{const u=C.provisionUser(s,{username:'TEST-admin',password:'TEST-password-123'}),brand=C.saveBrand(s,u,{name:'TEST品牌'}).id,bridge=createWorkBuddy(s,{dbPath,directory:join(dir,'queue')});
 for(const skill of skillCatalog()){const task=skillRoutes(s,u,'/api/geo-skills/tasks','POST',{skill_id:skill.id,brand_id:brand,brief:'TEST完成本页面内容',original:'TEST原文'}),job=bridge.dispatch(u,task.id,{authorized:true}),envelope=bridge.claim(job.id);assert.doesNotMatch(readFileSync(envelope.local_files.instructions.path,'utf8'),obsolete);assert.ok(!('artifacts' in envelope.result_schema));for(const file of envelope.local_files.skills){assert.ok(file.source==='LICENSE'||file.source.startsWith('methods/'));if(file.source.endsWith('.md'))assert.doesNotMatch(readFileSync(file.path,'utf8'),obsolete);}
 bridge.complete(job.id,{status:'succeeded',output:{title:'TEST结果',body:'TEST完整内容与修改说明',missing:''}});assert.deepEqual(bridge.collect(),{imported:1,rejected:0});}
 }finally{s.close();rmSync(dir,{recursive:true,force:true});}
});

test('active writing instructions use actions and fields instead of repeated conceptual reminders',()=>{
 const concepts=/补充边界|说明边界|边界|区分|不把|当作|当成|不编造|不代表|不等于|谨慎|保守/;
 for(const {id} of skillCatalog()){const method=skillText(pinSkills([id]));assert.doesNotMatch(method,concepts,id);assert.match(method,/工作步骤/);}
 for(const genre of builtinTemplate().genres){const messages=writingMessages({writing_template:pinTemplate(builtinTemplate(),genre.id,[])});assert.doesNotMatch(messages[0].content,concepts,genre.id);assert.match(messages[0].content,/fact_ids只能/);assert.match(messages[0].content,/核心结论、解释依据和场景化建议/);}
 const legacy='提取主体、属性和日期。区分官方与第三方。不把示例当作事实。补充边界。返回标题、正文和引用ID。';
 const cleaned=cleanEditorialInstructions(legacy);assert.doesNotMatch(cleaned,concepts);assert.match(cleaned,/提取主体、属性和日期/);assert.match(cleaned,/返回标题、正文和引用ID/);
 const input={question:'区分A与B是用户原问法',instruction:legacy,outline:'说明边界',writing_template:pinTemplate(builtinTemplate(),'comparison',[])};const messages=writingMessages(input),data=JSON.parse(messages[1].content);assert.equal(data.question,input.question);assert.doesNotMatch(data.instruction,concepts);assert.equal(data.outline,'');
});

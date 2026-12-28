import {existsSync,readFileSync} from 'node:fs';
import * as C from './core.mjs';
const files=[['product','成交天使产品知识库','product-knowledge.md'],['methodology','销售方法论库','sales-methodology.md'],['scripts','场景话术库','scenario-scripts.md'],['objections','异议处理库','objection-handling.md']];
const localRoot=new URL('../../../resources/',import.meta.url);
const exampleRoot=new URL('../../../examples/knowledge/',import.meta.url);
// Never fill a partially configured private knowledge library with demo material.
function knowledgeRoot(){
 return process.env.NODE_TEST_CONTEXT||!existsSync(localRoot)?exampleRoot:localRoot;
}
export function knowledgeCatalog(){const root=knowledgeRoot();return files.map(([id,name,file])=>{try{const content=readFileSync(new URL(file,root),'utf8');return {id,name,file,available:true,hash:C.hash(content)};}catch(e){if(e.code==='ENOENT')return {id,name,file,available:false,hash:null};throw e;}});}
export function knowledgeSnapshot(ids,{optionalExampleIds=[]}={}){
 const root=knowledgeRoot();
 return ids.flatMap(id=>{const f=files.find(f=>f[0]===id);C.need(f,'知识库不存在');let content;
 try{content=readFileSync(new URL(f[2],root),'utf8');}catch(e){
  if(e.code!=='ENOENT')throw e;
  if(root===exampleRoot&&optionalExampleIds.includes(id))return [];
  throw new C.Problem(409,'知识库文件缺失：'+f[2]+'，请恢复PPT文件或调整该类绑定');
 }
 C.need(content.length<=50000,'知识库文件过大，请整理后重试');return [{id,name:f[1],file:f[2],...(root===exampleRoot?{example:true}:{}),hash:C.hash(content),content}];
 });
}
export function validateKnowledgeIds(ids){C.need(Array.isArray(ids)&&ids.length<=files.length&&new Set(ids).size===ids.length&&ids.every(id=>files.some(f=>f[0]===id)),'知识库绑定无效');return ids;}
// Article references always resolve against an authorized task snapshot, never client-supplied text.
export function articleKnowledge(s,researchId,taskId,ids=[]){
 C.need(Array.isArray(ids)&&ids.length<=4,'知识库引用无效');if(!ids.length)return [];
 const task=s.get("SELECT input_json FROM tasks WHERE id=? AND business_ref=? AND kind='draft'",taskId,researchId);C.need(task,'知识库引用缺少关联写作任务');
 const available=C.dec(task.input_json).writing_template?.knowledge??[];
 return [...new Set(ids)].map(id=>{const doc=available.find(d=>d.id===id);C.need(doc&&C.hash(doc.content)===doc.hash,'引用了任务外或已损坏的知识库');return doc;});
}

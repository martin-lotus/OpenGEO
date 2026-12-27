import {need,txt} from './core.mjs';
export const SLOT_VERSION='geo-slots/1';
export const SLOT_DEFS={region:'A 地区/市场',role:'B 客户角色/限定',category:'C 核心产品品类',scenario:'D 机构/场景',need:'E 采购需求/阶段',angle:'F 疑问/选择角度'};
export const RULES=[
 {id:'C+F',version:1,slots:['category','angle']},
 {id:'B+C+F',version:1,slots:['role','category','angle']},
 {id:'A+C+F',version:1,slots:['region','category','angle']},
 {id:'C+D+F',version:1,slots:['category','scenario','angle']},
 {id:'C+E+F',version:1,slots:['category','need','angle']},
 {id:'C',version:1,slots:['category']},
 {id:'B+C',version:1,slots:['role','category']},
 {id:'A+C',version:1,slots:['region','category']},
 {id:'C+D',version:1,slots:['category','scenario']},
 {id:'C+E',version:1,slots:['category','need']}
].map(r=>({...r,sentence_version:'zh-purchase/1'}));
// Finite whitelist of the six semantic slots, never a user-supplied expression.
const letters={region:'A',role:'B',category:'C',scenario:'D',need:'E',angle:'F'},optional=['region','role','scenario','need','angle'];
for(let mask=0;mask<32;mask++){
 const used=new Set(['category',...optional.filter((_,i)=>mask&(1<<i))]),slots=Object.keys(letters).filter(k=>used.has(k)),key=slots.map(k=>letters[k]).join('+');
 if(!RULES.some(r=>r.id===key))RULES.push({id:key,version:1,slots,sentence_version:'zh-purchase/1'});
}

// No unverified industry datasets are bundled. Historical run snapshots stay intact.
export const PRESETS=Object.freeze([]);
export const clean=v=>String(v??'').normalize('NFKC').toLowerCase().replace(/[\p{P}\p{S}\s]/gu,'');
export function recommendedRules(g){const withAngle=g.angle.length>0,rules=withAngle?['C+F']:['C'];for(const [key,rule] of [['role','B+C'],['region','A+C'],['scenario','C+D'],['need','C+E']])if(g[key].length)rules.push(rule+(withAngle?'+F':''));const combined=Object.keys(letters).filter(k=>k==='category'||g[k].length).map(k=>letters[k]).join('+');return [...new Set([...rules,combined])];}
export function selectedRules(value=['C+F','B+C+F']){
 need(Array.isArray(value)&&value.length>0&&value.length<=RULES.length,'请选择至少一条预设组合规则');
 return [...new Set(value)].map(key=>{const r=RULES.find(r=>r.id===key);need(r,'未知组合规则');return r;});
}
export function validateGroups(value){
 need(value&&typeof value==='object'&&!Array.isArray(value),'词库格式无效');const out={};
 for(const k of Object.keys(SLOT_DEFS)){
  const a=value[k]??[];need(Array.isArray(a)&&a.length<=25,SLOT_DEFS[k]+'最多25项');
  // Keep distinct original terms: normalized duplicates are counted at candidate level.
  out[k]=[...new Set(a.map(v=>txt(v,SLOT_DEFS[k],120)))];
 }
 return out;
}
export function ruleCounts(groups,rules){return rules.map(r=>({...r,raw_combinations:r.slots.reduce((n,k)=>n*groups[k].length,1),missing:r.slots.filter(k=>!groups[k].length).map(k=>SLOT_DEFS[k])}));}
export function sentence(t,options={}){
 const c=t.category,f=t.angle||({'问题知晓':'有哪些常见问题','业务熟悉':'是什么','品牌购买':'怎么样'})[options.stage]||'如何选择';
 let question,role=t.role||'';
 if(f==='是什么'||f==='怎么样'||f==='有哪些常见问题')question=c+' '+f;
 else if(f==='如何选择')question='如何选择 '+c;
 else if(f==='有哪些适合的'){question=t.role?'有哪些适合'+t.role+'的 '+c:'有哪些适合的 '+c;role='';}
 else if(f==='采购前应该关注什么'){question='采购 '+c+' 前应该关注什么';role=t.role?t.role+'在':'';}
 else if(f==='选型时有哪些注意事项'){question='选择 '+c+' 时有哪些注意事项';role=t.role?t.role+'在':'';}
 else if(/^(如何|怎么|怎样|哪些|什么|是否|能否|哪里)/.test(f))question=f+' '+c;
 else {question=c+'，'+f;role=t.role?t.role+'选购 ':'';}
 return [t.region?'在'+t.region+'，':'',role,t.scenario?'在'+t.scenario+'场景下，':'',t.need?'针对'+t.need+'，':'',question.replace(/[?？]+$/,'')+'？'].join('');
}
// Use a bijection on the flattened product, then decode. Diagonal offsets let
// slow dimensions participate early without losing full-enumeration accuracy.
function balancedTuple(groups,rule,index){
 let n=index;const digits=[];for(const k of rule.slots){digits.push(n%groups[k].length);n=Math.floor(n/groups[k].length);}
 const terms={};for(let i=rule.slots.length-1;i>=0;i--){const k=rule.slots[i],size=groups[k].length;const lower=digits.slice(0,i).reduce((a,b)=>a+b,0);let stride=Math.max(1,Math.floor(size/2)+1);const gcd=(a,b)=>b?gcd(b,a%b):a;while(gcd(stride,size)!==1)stride++;terms[k]=groups[k][((digits[i]+lower)*stride)%size];}return terms;
}
export function enumerate(groups,rules,limit=80,options={}){
 const counts=ruleCounts(groups,rules),raw=counts.reduce((n,r)=>n+r.raw_combinations,0);
 // Work and output are independently bounded. 2,000 examined tuples never
 // imply that an unexamined Cartesian product has been fully deduplicated.
 const maxExamined=Math.min(raw,2000),positions=counts.map(()=>0),items=new Map();let examined=0;
 while(examined<maxExamined){let progressed=false;
  for(let i=0;i<rules.length&&examined<maxExamined;i++){
   if(positions[i]>=counts[i].raw_combinations)continue;progressed=true;
   const terms=balancedTuple(groups,rules[i],positions[i]++),value=sentence(terms,options),key=clean(value);
   examined++;const origin={rule_id:rules[i].id,rule_version:rules[i].version,slot_terms_snapshot:terms,sentence_version:rules[i].sentence_version,slot_schema_version:SLOT_VERSION};
   if(items.has(key))items.get(key).provenance.push(origin);
   else items.set(key,{text:value,provenance:[origin]});
  }
  if(!progressed)break;
  // For a large product stop at a full rule round once the output budget is met.
  if(raw>limit&&items.size>=limit)break;
 }
 const all=[...items.values()],rows=all.slice(0,limit);
 return {rows,counts:{raw_combinations:raw,examined,unique_generated:all.length,exact_duplicates:examined-all.length,unexamined:raw-examined,truncated:raw>examined||all.length>limit,unique_total:examined===raw?all.length:null,preview_omitted:Math.max(0,all.length-limit)},rules:counts};
}

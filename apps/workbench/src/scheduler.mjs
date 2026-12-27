import {Problem,need,role} from './core.mjs';

const defaults={total_limit:6,model_limit:2,daily_limit:0,cooldown_seconds:30};
const instances=new WeakMap();
export function schedulerFor(s,clock=Date.now){
 if(!instances.has(s))instances.set(s,createScheduler(s,clock));
 return instances.get(s);
}
export function rateError(message,response){
 const error=new Problem(429,message);
 const raw=response.headers?.get?.('retry-after')?.trim();
 if(raw){
  const seconds=/^\d+$/.test(raw)?Number(raw):(Date.parse(raw)-Date.now())/1000;
  if(Number.isFinite(seconds)&&seconds>0)error.retryAfter=Math.ceil(seconds);
 }
 return error;
}
const day=ms=>new Date(ms+8*3600000).toISOString().slice(0,10);
const identity=({provider,model})=>JSON.stringify([provider,model]);
function createScheduler(s,clock){
 const active=new Map(),waiting=new Map();
 let running=0;
 const config=()=>s.get('SELECT total_limit,model_limit,daily_limit,cooldown_seconds FROM scheduler_config')||defaults;
 function modelLimit(user,{provider,model,limit},configured=[]){
  role(user,'admin');
  need(typeof provider==='string'&&typeof model==='string'&&
   (configured.some(x=>x.provider===provider&&x.model===model)||s.get('SELECT 1 FROM scheduler_models WHERE provider=? AND model=?',provider,model)),'未找到模型',404);
  need(limit===null||(Number.isInteger(limit)&&limit>=0&&limit<=1000000),'每日请求上限无效');
  if(limit===null)s.run('DELETE FROM scheduler_limits WHERE provider=? AND model=?',provider,model);
  else s.run('INSERT OR REPLACE INTO scheduler_limits VALUES(?,?,?)',provider,model,limit);
  s.audit(user,'configure','scheduler_limit',identity({provider,model}),{limit});
  return {limit};
 }
 function configure(user,b){
  role(user,'admin');
  const {total_limit,model_limit,daily_limit,cooldown_seconds}=b;
  const valid=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
  need(valid(total_limit,1,32)&&valid(model_limit,1,total_limit)&&valid(daily_limit,0,1000000)&&valid(cooldown_seconds,1,3600),'调度参数无效，单模型并发不能超过总并发');
  s.run('INSERT OR REPLACE INTO scheduler_config VALUES(1,?,?,?,?)',total_limit,model_limit,daily_limit,cooldown_seconds);
  s.audit(user,'configure','scheduler','1',config());
  return status();
 }
 function inspect(spec,cfg=config(),r=s.get('SELECT * FROM scheduler_models WHERE provider=? AND model=?',spec.provider,spec.model)){
  const key=identity(spec),now=clock(),today=r?.day===day(now);
  const used=today?r.used:0,throttled=today?r.throttled:0;
  const seconds=Math.max(0,Math.ceil(((r?.until_ms||0)-now)/1000));
  const count=active.get(key)||0;
  const override=s.get('SELECT daily_limit FROM scheduler_limits WHERE provider=? AND model=?',spec.provider,spec.model)?.daily_limit;
  const limit=override??cfg.daily_limit;
  const state=limit&&used>=limit?'quota':seconds?'cooldown':
   count>=cfg.model_limit||running>=cfg.total_limit?'busy':'ready';
  return {provider:spec.provider,model:spec.model,limit,custom:override!==undefined,used,throttled,seconds,state,running:count,waiting:waiting.get(key)?.length||0};
 }
 function status(configured=[]){
  const cfg=config(),rows=s.all('SELECT * FROM scheduler_models ORDER BY provider,model');
  const models=new Map(rows.map(r=>[identity(r),inspect(r,cfg,r)]));
  for(const spec of configured)if(!models.has(identity(spec)))models.set(identity(spec),inspect(spec,cfg,null));
  return {config:cfg,running,day:day(clock()),models:[...models.values()]};
 }
 function reserve(spec){
  const key=identity(spec);
  s.tx(()=>{
   const {state,seconds}=inspect(spec);
   if(state!=='ready'){
    const e=new Problem(429,state==='quota'?'模型今日额度已用完，台北时间零点恢复':state==='cooldown'?'模型限流，等待 '+seconds+' 秒':'模型并发已满');
    e.deferred=true;e.state=state;e.retryAfter=seconds;throw e;
   }
   s.run(`INSERT INTO scheduler_models(provider,model,day,used) VALUES(?,?,?,1)
    ON CONFLICT(provider,model) DO UPDATE SET used=CASE WHEN day=excluded.day THEN used+1 ELSE 1 END,
    throttled=CASE WHEN day=excluded.day THEN throttled ELSE 0 END, day=excluded.day`,spec.provider,spec.model,day(clock()));
  });
  running++;active.set(key,(active.get(key)||0)+1);
 }
 async function execute(spec,send){
  reserve(spec);
  try{
   const result=await send();
   s.run('UPDATE scheduler_models SET streak=0 WHERE provider=? AND model=? AND until_ms<=?',spec.provider,spec.model,clock());
   return result;
  }catch(e){
   if(e.status===429&&!e.deferred){
    const row=s.get('SELECT streak FROM scheduler_models WHERE provider=? AND model=?',spec.provider,spec.model);
    const delay=Math.max(1,Number(e.retryAfter)||Math.min(3600,config().cooldown_seconds*2**Math.min(8,row.streak)));
    const until=Math.min(Number.MAX_SAFE_INTEGER,clock()+delay*1000);
    s.run('UPDATE scheduler_models SET streak=streak+1,throttled=throttled+1,until_ms=max(until_ms,?) WHERE provider=? AND model=?',until,spec.provider,spec.model);
    e.retryAfter=delay;
   }
   throw e;
  }finally{
   const key=identity(spec);
   running--;active.set(key,active.get(key)-1);
  }
 }
 // Interactive callers have a bounded wait. Persistent monitoring units use
 // execute() directly and return to the SQLite queue instead of holding a slot.
 async function interactive(spec,send){
  const key=identity(spec),queue=waiting.get(key)||[],ticket={};
  waiting.set(key,queue);queue.push(ticket);
  const deadline=Date.now()+60000;
  try{
   while(true){
    const info=inspect(spec);
    if(info.state==='quota'||Date.now()+info.seconds*1000>deadline)throw new Problem(429,info.state==='quota'?'模型今日额度已用完，台北时间零点恢复':'模型繁忙或冷却中，请稍后重试');
    if(queue[0]===ticket&&info.state==='ready'){
     queue.shift();
     return await execute(spec,send);
    }
    await new Promise(resolve=>setTimeout(resolve,info.seconds?500:150));
   }
  }finally{
   const index=queue.indexOf(ticket);
   if(index>=0)queue.splice(index,1);
   if(!queue.length)waiting.delete(key);
  }
 }
 return {inspect,status,configure,modelLimit,execute,interactive};
}

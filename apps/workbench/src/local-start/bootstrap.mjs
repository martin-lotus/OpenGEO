import {randomBytes,timingSafeEqual} from 'node:crypto';
import {need,Problem,provisionUser,importLegacy} from '../core.mjs';
import {readFileSync} from 'node:fs';
export function seedLegacy(store,user){const backup=JSON.parse(readFileSync(new URL('../../../../data/workspace-backup-2026-12-01.json',import.meta.url),'utf8')),initial=JSON.parse(readFileSync(new URL('../../../../data/initial-config.json',import.meta.url),'utf8'));return importLegacy(store,user,backup,initial);}
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
export function createBootstrap(store,{origin,seed=seedLegacy}={}){
 const hasUsers=()=>Boolean(store.get('SELECT 1 FROM users LIMIT 1'));
 let token=hasUsers()?null:randomBytes(32).toString('hex');
 let attempts=0,windowStart=Date.now();
 return {
  setupUrl:()=>token?origin+'/#setup='+token:origin+'/',
  async dispatch(req){
   if(new URL(req.url).pathname!=='/api/local/setup')return undefined;
   try{
    need(new URL(req.url).origin===origin,'来源无效',403);
    if(req.method==='GET')return json({required:!hasUsers(),environment:'LOCAL_SETUP',ai_requests_on_setup:false});
    need(req.method==='POST','方法不允许',405);
    need(req.headers.get('origin')===origin,'来源无效',403);
    need(!hasUsers()&&token,'初始化已关闭，请使用已有账号登录',409);
    if(Date.now()-windowStart>60000){windowStart=Date.now();attempts=0;}
    need(++attempts<=10,'请求过多，请一分钟后重试',429);
    const supplied=req.headers.get('x-geo-setup-token')||'';
    need(/^[a-f0-9]{64}$/.test(supplied)&&timingSafeEqual(Buffer.from(supplied),Buffer.from(token)),'请从双击启动后自动打开的页面初始化',403);
    const raw=await req.text();need(raw.length<=4096,'请求过大',413);
    let body;try{body=JSON.parse(raw)}catch{throw new Problem(400,'JSON 无效')}
    need(body&&typeof body==='object'&&!Array.isArray(body),'请求无效');
    need(body.password===body.confirm_password,'两次密码不一致');
    need(typeof body.seed_history==='boolean','请选择是否导入历史候选');
    const user=store.tx(()=>{
     need(!hasUsers(),'初始化已关闭',409);
     const user=provisionUser(store,{username:body.username,password:body.password,role:'admin'});
     if(body.seed_history)seed(store,user);
     return user;
    });
    token=null;
    return json({user,initialized:true},201);
   }catch(e){if(e instanceof Problem)return json({error:e.message},e.status);return json({error:'初始化失败，请检查本地服务'},500);}
  }
 };
}

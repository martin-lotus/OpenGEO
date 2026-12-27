import {schedulerFor} from './scheduler.mjs';
import {mediaBridge} from './mediasync-bridge.mjs';
import {createMediaSync} from './mediasync.mjs';
import {startLibrarySync} from './brand-library.mjs';
import {createServer} from 'node:http';
import {randomBytes,timingSafeEqual} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {openStore,provisionUser,releaseDue,importLegacy,auth} from './core.mjs';
import {createEvidenceApp} from './evidence/app.mjs';
import {runSchedules} from './monitor.mjs';
import {createWebMonitor} from './web-monitor.mjs';
import {createModelSettings} from './model-settings.mjs';
import {createWorkBuddy} from './workbuddy.mjs';
import {loadModelEnvironment} from './model-config.mjs';
import {localExecutorOptions} from './local-executor.mjs';
const modelEnv=process.env.GEO_NO_EXTERNAL_MODELS==='1'?{...process.env,GEO_ENABLE_AI:'0'}:loadModelEnvironment();
import {createBootstrap,seedLegacy} from './local-start/bootstrap.mjs';
import {localIdentity,localRevision,restartKeyPath} from './local-start/health.mjs';
import {copyDatabase} from './maintenance.mjs';
import {readFileSync,existsSync,writeFileSync,renameSync,rmSync} from 'node:fs';
const path=process.env.GEO_DB_PATH||'.local/v3.sqlite';
if(['has-admin','init-admin'].includes(process.argv[2])){
 const store=openStore(path);
 if(process.argv[2]==='has-admin'){const exists=Boolean(store.get("SELECT 1 FROM users WHERE role='admin' AND active=1"));store.close();process.exitCode=exists?0:3;}
 else{try{if(store.get("SELECT id FROM users WHERE role='admin'"))throw Error('管理员已存在');const password=process.env.GEO_ADMIN_PASSWORD||readFileSync(0,'utf8').trim();const result=store.tx(()=>{const u=provisionUser(store,{username:process.argv[3]||'admin',password});const seeded=process.argv.includes('--seed-demo',4)?seedLegacy(store,u):{questions:0};return {u,seeded}});console.log('管理员已建立:',result.u.username,'；历史候选问题:',result.seeded.questions);}catch(e){console.error(e.message);process.exitCode=1}finally{store.close();}}
}else{
 const port=Number(process.env.GEO_PORT||8787),origin='http://127.0.0.1:'+port,localSetup=process.env.GEO_LOCAL_SETUP==='1',sessionCookie=process.env.GEO_SESSION_COOKIE==='geo_prerelease_session'?'geo_prerelease_session':'geo_session';
 const revision=localRevision(),restartKey=randomBytes(32).toString('hex');
 const restartAuthorization=Buffer.from('Bearer '+restartKey);
 let keyFile;
 let mediaSync,mediaTimer,store,libraryTimer,timer,workbuddyTimer,webTimer,web,dispatch,bootstrap,closing=false;
 const server=createServer(async(req,res)=>{
  try{
   const target=new URL(req.url,origin);
   if(target.origin!==origin||req.headers.host!=='127.0.0.1:'+port){res.writeHead(400);return res.end('Invalid host')}
   if(!dispatch){res.writeHead(503);return res.end('Starting')}
   if(target.pathname==='/api/local/health'&&req.method==='GET'){
    res.writeHead(200,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
    return res.end(JSON.stringify({...localIdentity(path),revision,restarting:closing,ready:true,setup_required:!store.get('SELECT 1 FROM users LIMIT 1')}));
   }
   if(target.pathname==='/api/local/restart'&&req.method==='POST'){
    const supplied=Buffer.from(req.headers.authorization||'');
    if(!keyFile||req.headers.origin||supplied.length!==restartAuthorization.length||!timingSafeEqual(supplied,restartAuthorization)){
     res.writeHead(403);return res.end();
    }
    if(req.headers['if-match']!=='"'+revision+'"'){res.writeHead(412);return res.end();}
    if(!closing&&(web.isBusy()||store.get("SELECT 1 FROM web_monitor_units WHERE state IN ('queued','running') LIMIT 1"))){
     res.writeHead(409);return res.end();
    }
    if(!closing&&store.get("SELECT 1 FROM website_diagnostics WHERE state='running' LIMIT 1")){
     res.writeHead(409,{'Content-Type':'application/json'});return res.end(JSON.stringify({reason:'website_diagnostic_running'}));
    }
    res.writeHead(202,{'Connection':'close'});res.end();shutdown();return;
   }
   if(closing){res.writeHead(503);return res.end('Restarting');}
   let limit=2_000_000;
   if(['/api/images','/api/evidence','/api/publishing/import-markdown'].includes(target.pathname)&&req.method==='POST'&&req.headers.origin===origin){
    const actor=auth(store,new Request(target,{headers:req.headers}),sessionCookie);
    if(actor&&['admin','operator'].includes(actor.role))limit=target.pathname!=='/api/publishing/import-markdown'?7_500_000:52_000_000;
   }
   const buffers=[];let length=0;for await(const c of req){length+=c.length;if(length>limit){res.writeHead(413);return res.end()}buffers.push(c)}
   const r=new Request(target,{method:req.method,headers:req.headers,...(!['GET','HEAD'].includes(req.method)?{body:Buffer.concat(buffers)}:{})});
   const out=(bootstrap?await bootstrap.dispatch(r):undefined)??await dispatch(r);
   res.writeHead(out.status,Object.fromEntries(out.headers));res.end(Buffer.from(await out.arrayBuffer()));
  }catch{res.writeHead(500);res.end('Local server error')}
 });
 function shutdown(code=0){if(closing)return;closing=true;clearInterval(mediaTimer);mediaSync?.close();clearInterval(libraryTimer);clearInterval(timer);clearInterval(workbuddyTimer);clearInterval(webTimer);server.close(async()=>{
  await web?.close();store?.close();process.exit(code);
 });}
 server.on('error',e=>{console.error('Local listener failed:',e.code);clearInterval(timer);clearInterval(workbuddyTimer);store?.close();process.exit(1);});
 // Bind first. A denied or conflicting port does not open or migrate the database.
 server.listen(port,'127.0.0.1',async()=>{
  try{
   const existed=path!==':memory:'&&existsSync(path);store=openStore(path);
   if(existed&&!store.get("SELECT name FROM sqlite_master WHERE type='table' AND name='ei_files'")){
    const stamp=new Date().toISOString().replace(/[:.]/g,'-');
    const backup=path+'.before-evidence-'+stamp+'.sqlite';await copyDatabase(path,backup);console.log('附件迁移前私密备份已创建（本机）');
   }
   bootstrap=localSetup?createBootstrap(store,{origin}):null;
   const modelClient=createModelSettings({scheduler:schedulerFor(store),env:modelEnv,path:fileURLToPath(new URL('../../../config/.models.local.json',import.meta.url))});
   web=createWebMonitor(store,{judge:modelClient,modelSettings:modelClient,directory:path==='.local/v3.sqlite'?'.local/web-monitor':path+'.web-monitor',enabled:path!==':memory:'&&modelEnv.GEO_ENABLE_WEB_MONITOR!=='0'});
   const executorOptions=localExecutorOptions(modelEnv);
   const workbuddy=createWorkBuddy(store,{dbPath:path,...executorOptions,client:modelClient,enabled:path!==':memory:'&&executorOptions.enabled});
   const collect=()=>{try{workbuddy.tick();workbuddy.collect()}catch(e){console.error('WorkBuddy 文件回收失败：'+(e.code??e.name));}};collect();workbuddyTimer=setInterval(collect,2000);workbuddyTimer.unref();
   libraryTimer=startLibrarySync(store);
   mediaSync=createMediaSync(store,mediaBridge(path===':memory:'?null:path+'.mediasync-token'),workbuddy);
   mediaTimer=setInterval(()=>mediaSync.tick().catch(e=>console.error('草稿分发失败',e.message)),1500);
   mediaTimer.unref();
   dispatch=createEvidenceApp(store,{mediaSync,environment:'local',sessionCookie,modelClient,workbuddy,webMonitor:web});
   if(path!==':memory:'){
    const file=restartKeyPath(port,path),temporary=file+'.'+process.pid;
    try{
     writeFileSync(temporary,restartKey,{mode:0o600,flag:'wx'});
     renameSync(temporary,file);keyFile=file;
    }catch(e){rmSync(temporary,{force:true});console.error('无法登记工作台自动重启：'+e.code);}
   }
   webTimer=setInterval(()=>{web.tick().catch(e=>console.error('网页监测执行失败：'+(e.code??e.name)));},1000);webTimer.unref();
   const tick=()=>{runSchedules(store);releaseDue(store)};tick();timer=setInterval(tick,30000);timer.unref();
   console.log('GEO V3 local: '+origin);
   if(process.send)process.send({type:'ready',origin,setupUrl:bootstrap?.setupUrl()??origin+'/'});
  }catch(e){console.error('本机初始化失败：'+(e.code??e.name));shutdown(1);}
 });
 for(const sig of ['SIGINT','SIGTERM'])process.on(sig,()=>shutdown());
 if(process.send)process.on('disconnect',()=>shutdown());
}

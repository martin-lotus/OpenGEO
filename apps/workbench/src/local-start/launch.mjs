import {fork,spawn} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {setTimeout as delay} from 'node:timers/promises';
import {fileURLToPath} from 'node:url';
import {localRevision,probeLocal,restartKeyPath} from './health.mjs';
const port=Number(process.env.GEO_PORT||8787),origin='http://127.0.0.1:'+port;
const revision=localRevision();
let child=null,ready=false,stopping=false,exitStatus=0,timer;
function stop(code=0){if(stopping)return;exitStatus=code;stopping=true;if(child)child.kill('SIGTERM');else process.exitCode=code;}
function openPage(url,owned){
 if(process.env.GEO_LOCAL_NO_OPEN==='1'||process.platform!=='darwin'){
  console.log('请在浏览器中打开 / Open in your browser: '+url);
  return;
 }
 const opener=spawn('/usr/bin/open',[url],{stdio:'ignore'});
 const failed=()=>{console.error('无法打开浏览器，请访问 '+origin+'/。');if(owned)stop(1);else process.exitCode=1;};
 opener.on('error',failed);opener.on('exit',code=>{if(code)failed();});
}
function reuse(existing){
 if(!existing?.persistent||existing.restarting||existing.revision!==revision)return false;
 if(existing.setup_required){console.error('此工作台正在进行首次初始化，请在原设置页完成管理员设置后再打开。');return false;}
 ready=true;console.log('GEO V3 已在运行，复用现有服务：'+origin+'/');console.log('没有启动重复进程，也不会停止原服务；可以关闭此启动窗口。');openPage(origin+'/',false);return true;
}
async function restartIfOutdated(existing){
 if(!existing?.persistent||(existing.revision===revision&&!existing.restarting))return existing;
 if(!existing.revision)throw Error('旧版服务需要先退出。请关闭它的启动窗口，再重新打开工作台。');
 if(!existing.restarting){
  const key=readFileSync(restartKeyPath(port),'utf8');
  const response=await fetch(origin+'/api/local/restart',{
   method:'POST',headers:{Authorization:'Bearer '+key,'If-Match':'"'+existing.revision+'"'},redirect:'error',signal:AbortSignal.timeout(2000)
  }).catch(()=>null);
  if(response?.status===409){
   const reason=await response.json().catch(()=>null);
   throw Error(reason?.reason==='website_diagnostic_running'?'官网诊断正在执行，请等检测结束后重新打开工作台。':'网页采集正在执行或排队，请等采集结束后重新打开工作台。');
  }
  if(response?.status!==202){
   const current=await probeLocal(origin);
   if(!current||(current.revision===revision&&!current.restarting))return current;
   if(!current.restarting)throw Error('无法确认旧服务可安全重启。请关闭它的启动窗口，再重新打开工作台。');
  }
  console.log('检测到工作台已更新，正在重启服务。');
 }
 const deadline=Date.now()+8000;
 while(!stopping&&Date.now()<deadline){
  await delay(150);
  const current=await probeLocal(origin);
  if(!current||(current.revision===revision&&!current.restarting))return current;
 }
 throw Error('等待旧服务退出超时，请重新打开工作台。');
}
process.on('SIGINT',()=>stop());process.on('SIGTERM',()=>stop());
let existing;
try{existing=await restartIfOutdated(await probeLocal(origin));}
catch(e){console.error('GEO V3 未启动：'+(e.code?'无法读取本机重启凭据，请退出旧服务后重新打开工作台。':e.message));process.exitCode=1;}
if(!stopping&&!process.exitCode&&!reuse(existing)){
 child=fork(fileURLToPath(new URL('../server.mjs',import.meta.url)),[],{stdio:['ignore','inherit','inherit','ipc'],env:{...process.env,GEO_LOCAL_SETUP:'1'}});
 timer=setTimeout(()=>{console.error('启动超时；请检查服务输出。');stop(1);},15000);
 child.on('message',async message=>{
  if(message?.type!=='ready'||ready)return;
  try{
   const current=await probeLocal(origin);
   if(message.origin!==origin||current?.revision!==revision||current.restarting)throw Error('服务身份、版本或就绪核验失败');
   ready=true;clearTimeout(timer);console.log('GEO V3 已就绪：'+origin+'/');
   console.log('首次在网页设置管理员密码；以后按原账号登录。保留此窗口，Ctrl+C 停止。');openPage(message.setupUrl,true);
  }catch(e){console.error('本机就绪核验失败：'+e.message);stop(1);}
 });
 child.on('error',e=>{clearTimeout(timer);console.error('无法启动 Node 服务：'+e.code);process.exitCode=1;});
 child.on('exit',async(code,signal)=>{
  clearTimeout(timer);
  // Two launchers may race between the initial probe and listen(). Recheck identity.
  if(!ready&&!stopping&&reuse(await probeLocal(origin))){process.exitCode=0;return;}
  if(!ready)console.error('GEO V3 未启动。若端口占用，请检查是否为其他程序、其他数据库或旧版服务；不会强制终止或打开未核验的页面。EPERM/EACCES 表示本地监听权限被拒绝。');
  process.exitCode=stopping?exitStatus:(code??(signal?1:0));
 });
}

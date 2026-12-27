import {once} from 'node:events';
import {createRequire} from 'node:module';

import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import {id,txt,need} from './core.mjs';

const require=createRequire(import.meta.url);

// The extension initiates the connection. No separate MCP process or HTTP relay.
export function mediaBridge(file,port=9527){
 let token=file&&existsSync(file)?readFileSync(file,'utf8').trim():process.env.MEDIASYNC_TOKEN||'';
 let server,client,problem='';
 const pending=new Map();
 function start(){
  if(server||!token)return;
  problem='';
  let WebSocketServer;
  try{({WebSocketServer}=require('ws'));}catch{problem='请在 apps/workbench 安装 npm 依赖后重连';return;}
  server=new WebSocketServer({host:'127.0.0.1',port,verifyClient:({origin})=>/^(chrome|moz)-extension:\/\/[\w-]+$/.test(origin)});
  server.on('error',error=>{
   problem=error.code==='EADDRINUSE'?'9527 端口已占用，请关闭独立 MediaSync MCP 服务后重新连接':error.message;
   server=null;
  });
  server.on('connection',socket=>{
   if(client)return socket.close(1008,'One browser at a time');
   client=socket;
   // MV3 suspends idle workers. Send an application frame, not a platform query.
   // MediaSync 3.3 replies with an unsupported-method response, which needs no handler.
   const heartbeat=setInterval(()=>{
    if(socket.readyState===WebSocket.OPEN)socket.send(JSON.stringify({id:'keepalive',method:'ping',token}));
   },20000);
   heartbeat.unref();
   socket.on('error',()=>socket.terminate());
   socket.on('close',()=>{
    clearInterval(heartbeat);
    client=null;
    for(const finish of pending.values())finish({error:{message:'插件连接中断'}});
   });
   socket.on('message',bytes=>{
    let msg;try{msg=JSON.parse(bytes.toString());}catch{return;}
    pending.get(msg.id)?.(msg);
   });
  });
 }
 start();
 return {
  async port(){if(!server.address())await once(server,"listening");return server.address().port;},
  status:()=>({configured:!!token,connected:client?.readyState===WebSocket.OPEN,problem}),
  configure(value){
   if(value){
    const next=txt(value,'插件 Token',1024);
    if(file)writeFileSync(file,next,{mode:0o600});
    token=next;
   }
   start();
  },
  request(method,params){
   need(client?.readyState===WebSocket.OPEN,problem||'请打开浏览器并连接同步派插件',409);
   return new Promise((resolve,reject)=>{
    const key=id();
    const timer=setTimeout(()=>finish({error:{message:'插件请求超时'}}),method==='syncArticle'?360000:method==='listPlatforms'?180000:30000);
    function finish({result,error}){
     clearTimeout(timer);pending.delete(key);
     if(error)reject(new Error([401,403].includes(error.code)?'请检查同步派 Token':error.message));
     else resolve(result);
    }
    pending.set(key,finish);
    client.send(JSON.stringify({id:key,token,method,params}));
   });
  },
  close(){client?.terminate();server?.close();}
 };
}

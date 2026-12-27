import {readFileSync,existsSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {openStore,need} from './core.mjs';
import {createWorkBuddy} from './workbuddy.mjs';
import {loadModelEnvironment} from './model-config.mjs';
import {localExecutorOptions} from './local-executor.mjs';
let store;
try{
 const [action,directory,key,payloadPath]=process.argv.slice(2);need(['claim','complete'].includes(action)&&directory&&key,'用法：node workbuddy-cli.mjs claim|complete <队列目录> <job_id> [结果JSON路径]');
 const root=resolve(directory),binding=JSON.parse(readFileSync(join(root,'bridge.json'),'utf8'));need([1,2].includes(binding.schema_version)&&binding.directory===root,'队列绑定无效，请先启动当前安装目录中的 GEO 工作台');
 const options=localExecutorOptions(loadModelEnvironment());need(options.enabled,'本地执行已禁用',403);
 const dbPath=binding.schema_version===2?resolve(root,binding.db_relative):binding.db_path;
 need(existsSync(dbPath),'配套数据库不存在，请先启动 GEO 工作台');
 store=openStore(dbPath);store.db.exec('PRAGMA busy_timeout=5000');
 if(binding.schema_version===2)need(store.get('SELECT directory FROM local_executor_queues WHERE id=?',binding.queue_id)?.directory===root,'队列与数据库身份不匹配',409);
 const bridge=createWorkBuddy(store,{...options,directory:root,dbPath,initialize:false});
 if(action==='claim')console.log(JSON.stringify(bridge.claim(key)));
 else{need(payloadPath,'缺少结果 JSON 路径');const raw=readFileSync(payloadPath,'utf8');need(Buffer.byteLength(raw)<=500000,'结果过大');console.log(JSON.stringify(bridge.complete(key,JSON.parse(raw))));}
}catch(e){console.error(JSON.stringify({error:e.status?e.message:'本地文件操作失败，请检查路径、JSON和权限'}));process.exitCode=1;}finally{store?.close();}

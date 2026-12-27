import {need,pick,row,id} from './core.mjs';
import {saveChannel,saveAccount} from './publishing-resources.mjs';

// Only adapters whose MediaSync 3.3 submission path always creates a draft.
// Never infer permission to send from a browser-supplied platform name.
const catalog={
 zhihu:['知乎','community','https://zhuanlan.zhihu.com/write'],
 baijiahao:['百家号','media','https://baijiahao.baidu.com/builder/rc/edit?type=news&is_from_cms=1'],
 weixin:['微信公众号','social','https://mp.weixin.qq.com/'],
 xiaohongshu:['小红书','social','https://creator.xiaohongshu.com/'],
 sohu:['搜狐号','media','https://mp.sohu.com/mpfe/v4/contentManagement/news/addarticle?contentStatus=1'],
 csdn:['CSDN','industry','https://editor.csdn.net/md/'],
 juejin:['掘金','industry','https://juejin.cn/editor/drafts/new','稀土掘金'],
 weibo:['微博','social','https://weibo.com/'],
 jianshu:['简书','community','https://www.jianshu.com/writer'],
 qiehao:['企鹅号','media','https://om.qq.com/','腾讯新闻','腾讯内容开放平台'],
 netease:['网易号','media','https://mp.163.com/subscribe_v4/index.html#/article-publish'],
 'aliyun-developer':['阿里云开发者社区','industry','https://developer.aliyun.com/article/new#/'],
 'baidu-developer':['百度开发者中心','industry','https://developer.baidu.com/article/create.html'],
 tencentcloud:['腾讯云开发者社区','industry','https://cloud.tencent.com/developer/article/write-new'],
 infoq:['InfoQ','industry','https://xie.infoq.cn/draft/'],
 oschina:['开源中国','industry','https://www.oschina.net/blog/write'],
 segmentfault:['思否','industry','https://segmentfault.com/write','SegmentFault 思否','SegmentFault']
};
export const platforms=Object.fromEntries(Object.entries(catalog).map(([key,[name]])=>[key,name]));
export const draftPlatform=key=>pick(key,Object.keys(platforms),'草稿平台');

export function discoveredAccounts(items){
 const found=new Map(items.map(item=>[item.id,item]));
 return Object.entries(catalog).map(([platform,[name,,editor]])=>{
  const info=found.get(platform);
  const supported=!!info&&(!info.capabilities||info.capabilities.includes('draft'));
  const username=String(info?.username||'').trim();
  const reason=String(info?.error||'');
  const state=!supported?'unsupported':info.isAuthenticated?(username?'online':'unidentified'):
   /手动|manual/i.test(reason)?'manual':/超时|timeout|timed out/i.test(reason)?'timeout':reason?'error':'offline';
  return {platform,name,editor,username,state,reason};
 });
}

// Run inside the binding transaction so failures cannot leave orphaned resources.
export function importAccount(s,u,brand,platform,auth){
 const previous=s.get('SELECT * FROM media_targets WHERE brand_id=? AND platform=? AND identity=?',brand,platform,auth.identity);
 if(previous)return {id:previous.id,duplicate:true};
 const [name,type,editor_url,...aliases]=catalog[draftPlatform(platform)];
 const names=[name,...aliases].map(n=>n.toLowerCase());
 let channel=s.all('SELECT * FROM channels').find(c=>names.includes(c.name.toLowerCase())||c.editor_url===editor_url);
 need(channel?.status!=='paused','该渠道已暂停，请在渠道与账号中恢复',409);
 if(channel?.status!=='available')channel=saveChannel(s,u,{name,type,editor_url,...channel,status:'available'});
 const alias=auth.username;
 let account=s.get('SELECT * FROM accounts WHERE channel_id=? AND alias=?',channel.id,alias);
 need(account?.status!=='paused','该账号已暂停，请在渠道与账号中恢复',409);
 if(account){
  need(!s.get('SELECT id FROM media_targets WHERE account_id=? AND (platform<>? OR identity<>?)',account.id,platform,auth.identity),'同名账号已绑定其他身份，请改用手动绑定',409);
 }
 if(account?.status!=='available')account=saveAccount(s,u,{channel_id:channel.id,alias,...account,status:'available'});
 const key=id();
 s.run('INSERT INTO media_targets VALUES(?,?,?,?,?,?,?,0)',key,brand,account.id,channel.id,platform,auth.identity,auth.username);
 s.audit(u,'bind','media_target',key,{brand_id:brand,account_id:account.id,platform});
 return {id:key};
}

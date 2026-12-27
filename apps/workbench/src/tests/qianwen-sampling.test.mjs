import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {collectSiteChat} from '../web-sampling/site-chat.mjs';

for(const disabled of [true,false]){
 test('千问国内站发送消息按钮'+(disabled?'禁用时提前停止':'可用时只点击一次'),async()=>{
  let now=0,clicks=0,typed=0;
  const question='测试问题',url='https://www.qianwen.com/chat/test';
  const editor={innerText:question,getClientRects:()=>[{}]};
  const button={disabled,getAttribute:()=>null,getClientRects:()=>[{}]};
  const document={querySelectorAll:()=>[],querySelector:s=>s.includes('textarea')?editor:
   s.includes('button[data-session-switch-target="send-query"]')?button:null};
  const command=async(_,args)=>{
   if(args[5]==='type'){
    assert.match(args[6],/qianwen-left-panel/);assert.equal(args[7],question);typed++;
   }
   const op=args.at(-2),value=args.at(-1);
   if(op==='click'){
    assert.match(value,/button\[aria-label="发送消息"\]/);
    clicks++;
   }
   if(op==='eval'){
    if(value.includes('"step":"send"'))return vm.runInNewContext(value,{document,location:new URL(url)});
    if(value.includes('"step":"read"'))return now>60000?{answer:'完整回答',url,items:[]}:null;
    return true;
   }
  };
  const run=collectSiteChat({platform:'qwen',locale:'zh-CN',question,timeout:180},
   {command,clock:()=>now,pause:async ms=>{now+=ms;}});
  if(disabled){
   await assert.rejects(run,/发送按钮/);
   assert.ok(now<22000);
   assert.equal(clicks,0);
  }else{
   assert.equal((await run).answer.text,'完整回答');
   assert.equal(clicks,1);
  }
  assert.equal(typed,1);
 });
}

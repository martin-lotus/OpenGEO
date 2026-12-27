// Preserve upstream scripts; adapt only the CLI boundary to the pinned OpenCLI 2 runtime.
export function compatibleArgs(args,deepseekAnswerMode){
 const result=[...args],index=result[0]==='--profile'?2:0;
 if(result[index]==='browser'&&result[index+1]&&!result[index+1].startsWith('-')&&['open','bind','unbind','eval'].includes(result[index+2]))result.splice(index+1,1,'--session',result[index+1]);
 if(result[index]==='deepseek'&&result[index+1]==='ask'&&['fast','thinking'].includes(deepseekAnswerMode))result.push('--think',String(deepseekAnswerMode==='thinking'));
 return result;
}
export function compatibleOutput(stdout,args=[]){
 try{const value=JSON.parse(stdout);if(value?.ok===true&&Object.hasOwn(value,'data')){
  const index=args[0]==='--profile'?2:0;
  // Upstream preflights match the v1 human-readable doctor connection line.
  if(args[index]==='doctor')return 'Extension: '+(value.data?.extensionConnected&&value.data?.connectivity?.ok?'connected':'not connected')+'\n'+JSON.stringify(value.data)+'\n';
  return JSON.stringify(value.data)+'\n';
 }}catch{}
 return stdout;
}

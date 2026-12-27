import {appScript} from '../assets.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
import {openStore} from '../core.mjs';
import {createEvidenceApp} from '../evidence/app.mjs';
import {createBootstrap} from '../local-start/bootstrap.mjs';

test('first-run UI submits to real Request/Response handler, clears fragment and password form, then shows normal login (DOM stub)',async()=>{
 const store=openStore();try{
  const origin='http://127.0.0.1:8793',bootstrap=createBootstrap(store,{origin}),app=createEvidenceApp(store,{environment:'local'});
  const url=new URL(bootstrap.setupUrl()),nodes=new Map();let fragmentCleared=false;
  function node(key){if(!nodes.has(key))nodes.set(key,{hidden:true,disabled:false,textContent:'',value:'',listeners:{},classList:{add(){},remove(){}},addEventListener(type,fn){this.listeners[type]=fn;},elements:{username:{value:''}},reset(){this.cleared=true;}});return nodes.get(key);}
  const password=randomBytes(24).toString('hex');
  const form=new Map([['username','ui-admin'],['password',password],['confirm_password',password],['seed_history','on']]);
  const context=vm.createContext({
   document:{querySelector:node,addEventListener(){}},
   location:{hash:url.hash,pathname:'/',search:''},history:{replaceState(){fragmentCleared=true;}},
   FormData:class{get(k){return form.get(k);}has(k){return form.has(k);}},URL,URLSearchParams,Blob,setTimeout,clearTimeout,console,
   fetch:async(path,options={})=>{
    const request=new Request(origin+path,{...options,headers:{...options.headers,origin}});
    return await bootstrap.dispatch(request)??await app(request);
   }
  });
  vm.runInContext(appScript,context);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(fragmentCleared,true);assert.equal(node('#setup').hidden,false);
  await node('#setup-form').listeners.submit({preventDefault(){},target:node('#setup-form')});
  assert.equal(store.get('SELECT COUNT(*) n FROM users').n,1);
  assert.equal(node('#setup-form').cleared,true);assert.equal(node('#setup').hidden,true);assert.equal(node('#login').hidden,false);
  assert.equal(node('#login-form').elements.username.value,'ui-admin');
  assert.equal(vm.runInContext('setupToken',context),null);
 }finally{store.close();}
});

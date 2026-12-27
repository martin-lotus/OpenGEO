import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

test('account disclosure, appearance preference and narrow navigation share the same controls',()=>{
 const nodes=new Map(), events={}, stored=new Map();
 let focus;
 function $(key){
  if(!nodes.has(key))nodes.set(key,{
   focus(){focus=key;},setAttribute(k,v){this[k]=v;},
   append(node){node.parent=key;},prepend(node){node.parent=key;},after(node){node.afterKey=key;},
   showModal(){this.open=true;},close(){this.open=false;this.onclose();},
   contains(node){return node===$('#account');}
  });
  return nodes.get(key);
 }
 const media=()=>({matches:false,addEventListener(type,fn){this[type]=fn;}});
 const system=media(), narrow=media(), body={dataset:{}};
 const context=vm.createContext({$,document:{body,querySelector:$,addEventListener(k,fn){events[k]=fn;}},
  window:{matchMedia:q=>q.includes('width')?narrow:system},
  localStorage:{getItem:k=>stored.get(k),setItem:(k,v)=>stored.set(k,v)}});
 for(const file of ['theme','shell'])vm.runInContext(readFileSync(new URL('../public/'+file+'.js',import.meta.url),'utf8'),context);
 assert.equal($('#appearance').value,'system');
 system.matches=true;system.change();
 assert.equal(body.dataset.theme,'dark');
 $('#appearance').value='light';$('#appearance').onchange();system.change();
 assert.equal(body.dataset.theme,'light');
 assert.equal(stored.get('geo-theme'),'light');
 for(const width of [1440,1024,390,320,1440]){
  narrow.matches=width<=600;narrow.change();
  assert.equal($('#sidebar').parent,width<=600?'#nav-drawer':'#workspace');
  if(width<=600){$('#open-nav').onclick();assert.ok($('#nav-drawer').open);assert.equal($('.scope').parent,'.main > header');}
  $('#account').onclick();
  assert.equal($('#preferences').hidden,false);
  events.keydown({key:'Escape',preventDefault(){}});
  assert.equal(focus,'#account');
  assert.equal($('#account')['aria-expanded'],'false');
  $('#account').onclick();events.pointerdown({target:$('#brand')});
  assert.ok($('#preferences').hidden);
  if(width<=600){$('#close-nav').onclick();assert.equal($('#nav-drawer').open,false);}
 }
});

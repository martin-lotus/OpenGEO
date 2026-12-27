import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {mkdtempSync,rmSync,statSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {openStore,provisionUser} from '../core.mjs';
import {createEvidenceApp} from '../evidence/app.mjs';
import {createBootstrap} from '../local-start/bootstrap.mjs';
const origin='http://127.0.0.1:8793';
const secret=()=>randomBytes(24).toString('hex');
const setupToken=b=>new URLSearchParams(new URL(b.setupUrl()).hash.slice(1)).get('setup');
const request=(b,body,token,from=origin,method='POST')=>b.dispatch(new Request(origin+'/api/local/setup',{
 method,headers:{origin:from,'content-type':'application/json','x-geo-setup-token':token||''},...(method==='POST'?{body:JSON.stringify(body)}:{})
}));
const fields=(password,seed_history=true)=>({username:'preview-admin',password,confirm_password:password,seed_history});

test('first-run token, same-origin and password validation; one admin and candidate-only seed; normal authorization stays required',async()=>{
 const s=openStore();try{
  const b=createBootstrap(s,{origin}),token=setupToken(b),password=secret(),body=fields(password);
  assert.match(token,/^[a-f0-9]{64}$/);
  const status=await request(b,undefined,null,origin,'GET');assert.equal(status.status,200);
  assert.deepEqual(await status.json(),{required:true,environment:'LOCAL_SETUP',ai_requests_on_setup:false});
  assert.equal((await request(b,body,null)).status,403);
  assert.equal((await request(b,body,secret())).status,403);
  assert.equal((await request(b,body,token,'https://untrusted.example')).status,403);
  assert.equal((await request(b,{...body,confirm_password:'mismatch'},token)).status,400);
  assert.equal((await request(b,fields('short'),token)).status,400);
  assert.equal(s.get('SELECT COUNT(*) n FROM users').n,0);
  assert.equal((await request(b,body,token)).status,201);
  assert.equal((await request(b,body,token)).status,409);
  assert.equal(b.setupUrl(),origin+'/');
  assert.equal(s.get('SELECT COUNT(*) n FROM users').n,1);
  assert.notEqual(s.get('SELECT password_hash FROM users').password_hash,password);
  assert.equal(s.get('SELECT COUNT(*) n FROM sessions').n,0);
  assert.equal(s.get('SELECT COUNT(*) n FROM questions').n,10);
  assert.equal(s.get("SELECT COUNT(*) n FROM questions WHERE status='candidate'").n,10);
  assert.equal(s.get("SELECT COUNT(*) n FROM question_versions WHERE origin LIKE '历史候选%'").n,10);
  for(const table of ['tasks','answers','articles','publications','inquiries','batches','facts','channels','accounts'])assert.equal(s.get('SELECT COUNT(*) n FROM '+table).n,0,table);
  const app=createEvidenceApp(s,{environment:'local',sessionCookie:'geo_prerelease_session'});
  assert.equal((await app(new Request(origin+'/api/brands'))).status,401);
  const login=await app(new Request(origin+'/api/login',{method:'POST',headers:{origin},body:JSON.stringify({username:body.username,password})}));
  assert.equal(login.status,200);assert.match(login.headers.get('set-cookie'),/^geo_prerelease_session=.*HttpOnly; SameSite=Strict/);
  const cookie=login.headers.get('set-cookie').split(';')[0];
  assert.equal((await app(new Request(origin+'/api/me',{headers:{cookie:cookie.replace('geo_prerelease_session=','geo_session=')}}))).status,401);
  const call=(path,method='GET',data)=>app(new Request(origin+path,{method,headers:{origin,cookie},...(data?{body:JSON.stringify(data)}:{})}));
  assert.equal((await (await call('/api/intent/status')).json()).enabled,false);
  assert.equal((await call('/api/legacy/default','POST',{})).status,200);assert.equal(s.get("SELECT website FROM brands WHERE id='jelly'").website,'https://www.jellytech.com.cn/');
  assert.equal(s.get('SELECT COUNT(*) n FROM questions').n,10);
  assert.ok(!JSON.stringify(s.all('SELECT * FROM audit')).includes(password));
  assert.equal((await call('/api/evidence?task_id=missing')).status,404);assert.equal((await app(new Request(origin+'/api/evidence?task_id=missing',{headers:{cookie:cookie.replace('geo_prerelease_session=','geo_session=')}}))).status,401);assert.equal((await call('/api/logout','POST',{})).status,200);assert.equal((await call('/api/me')).status,401);
 }finally{s.close();}
});

test('empty workspace option persists across restart; inactive users never reopen bootstrap',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'geo-preview-bootstrap-')),path=join(dir,'preview.sqlite');let s=openStore(path);
 try{
  let b=createBootstrap(s,{origin});const password=secret();
  assert.equal((await request(b,fields(password,false),setupToken(b))).status,201);
  assert.equal(s.get('SELECT COUNT(*) n FROM brands').n,0);
  assert.equal(statSync(path).mode&0o777,0o600);
  s.run('UPDATE users SET active=0');s.close();s=openStore(path);b=createBootstrap(s,{origin});
  assert.equal((await (await request(b,undefined,null,origin,'GET')).json()).required,false);
  assert.equal(b.setupUrl(),origin+'/');assert.equal((await request(b,fields(secret()),secret())).status,409);
 }finally{s.close();rmSync(dir,{recursive:true,force:true});}
});

test('setup rate limit and revoked tokens; transaction rolls back on failed candidate seed',async()=>{
 const s=openStore();try{
  const old=createBootstrap(s,{origin}),b=createBootstrap(s,{origin}),body=fields(secret());
  assert.equal((await request(b,body,setupToken(old))).status,403);
  for(let i=0;i<9;i++)assert.equal((await request(b,body,null)).status,403);
  assert.equal((await request(b,body,setupToken(b))).status,429);
  const fresh=createBootstrap(s,{origin});
  s.db.exec("CREATE TRIGGER fail_seed BEFORE INSERT ON brands BEGIN SELECT RAISE(ABORT,'seed failure'); END");
  assert.equal((await request(fresh,body,setupToken(fresh))).status,500);
  assert.equal(s.get('SELECT COUNT(*) n FROM users').n,0);assert.equal(s.get('SELECT COUNT(*) n FROM audit').n,0);
  s.db.exec('DROP TRIGGER fail_seed');assert.equal((await request(fresh,body,setupToken(fresh))).status,201);
 }finally{s.close();}
});

test('existing users disable first-run even if no active admin; preview UI has no embedded credential',async()=>{
 const s=openStore();try{
  provisionUser(s,{username:'operator',password:secret(),role:'operator'});
  const b=createBootstrap(s,{origin});assert.equal(b.setupUrl(),origin+'/');
  assert.equal((await request(b,fields(secret()),secret())).status,409);
  const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
  assert.match(html,/id="setup-form"/);assert.match(html,/autocomplete="new-password" minlength="12"/);
  assert.doesNotMatch(html, /type="password"[^>]*value=/);
 }finally{s.close();}
});

test('setup rejects malformed JSON, invalid option/body shape, oversize body and unsupported method',async()=>{
 const s=openStore();try{
  const b=createBootstrap(s,{origin}),token=setupToken(b),body=fields(secret());
  const raw=(text,method='POST')=>b.dispatch(new Request(origin+'/api/local/setup',{method,headers:{origin,'x-geo-setup-token':token},...(method==='POST'?{body:text}:{})}));
  assert.equal((await raw('{')).status,400);
  assert.equal((await raw('null')).status,400);
  assert.equal((await raw('[]')).status,400);
  assert.equal((await request(b,{...body,seed_history:'yes'},token)).status,400);
  assert.equal((await raw('x'.repeat(4097))).status,413);
  assert.equal((await raw('', 'DELETE')).status,405);
  assert.equal(s.get('SELECT COUNT(*) n FROM users').n,0);
 }finally{s.close();}
});

// Files and metadata share SQLite transactions: a single online backup includes both.
import {DatabaseSync,backup} from 'node:sqlite';
import {existsSync,mkdirSync,chmodSync,openSync,closeSync,unlinkSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
export function verify(db){
 if(db.prepare('PRAGMA integrity_check').get().integrity_check!=='ok'||db.prepare('PRAGMA foreign_key_check').all().length)throw Error('Database integrity failure');
 let count=0;for(const r of db.prepare('SELECT sha256,size,bytes FROM ei_files').iterate()){if(r.bytes.length!==r.size||createHash('sha256').update(r.bytes).digest('hex')!==r.sha256)throw Error('Evidence hash mismatch');count++;}return {integrity:'ok',evidence_files:count};
}
export async function copyBundle(source,destination,{restore=false}={}){
 source=resolve(source);destination=resolve(destination);if(!existsSync(source))throw Error('Source does not exist');
 mkdirSync(dirname(destination),{recursive:true,mode:0o700});const lock=destination+'.lock';let claimed=false,out;
 // Exclusive reservation prevents overlapping restores/backups and never overwrites.
 const fd=openSync(lock,'wx',0o600);closeSync(fd);
 try{
  if(existsSync(destination))throw Error('Destination exists; refuse overwrite');const f=openSync(destination,'wx',0o600);closeSync(f);claimed=true;
  const input=new DatabaseSync(source,{readOnly:true});try{verify(input);await backup(input,destination);}finally{input.close();}
  chmodSync(destination,0o600);out=new DatabaseSync(destination);out.exec('PRAGMA foreign_keys=ON');
  if(restore){out.exec('BEGIN IMMEDIATE');try{out.exec('DELETE FROM sessions; DELETE FROM ei_previews;');out.exec('COMMIT');}catch(e){out.exec('ROLLBACK');throw e;}}
  return {...verify(out),destination,restored:restore,sessions_cleared:restore};
 }catch(e){out?.close();out=null;if(claimed&&existsSync(destination))unlinkSync(destination);throw e;}
 finally{out?.close();unlinkSync(lock);}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const [mode,src,dst]=process.argv.slice(2);if(!['backup','restore-new'].includes(mode)||!src||!dst){console.error('node src/backup.mjs backup|restore-new <source> <NEW destination>');process.exitCode=1;}
 else try{console.log(JSON.stringify(await copyBundle(src,dst,{restore:mode==='restore-new'})))}catch(e){console.error(e.message);process.exitCode=1;}
}

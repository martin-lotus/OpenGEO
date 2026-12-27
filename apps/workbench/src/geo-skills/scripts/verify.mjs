import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
const manifest=JSON.parse(readFileSync(new URL('../manifest.json',import.meta.url),'utf8'));
const hash=b=>createHash('sha256').update(b).digest('hex');
let checked=0;
for(const [path,digest] of Object.entries(manifest.files)){
 const bytes=readFileSync(new URL('../upstream/'+path,import.meta.url));
 if(hash(bytes)!==digest)throw Error('迁入文件校验失败：'+path);
 if(process.argv[2]&&hash(readFileSync(resolve(process.argv[2],path)))!==digest)throw Error('与下载的原文不一致：'+path);
 checked++;
}
console.log(JSON.stringify({skills:manifest.skills.length,files:checked,source_compared:Boolean(process.argv[2]),status:'passed'}));

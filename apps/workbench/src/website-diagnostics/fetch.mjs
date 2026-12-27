import {lookup} from 'node:dns/promises';
import {BlockList, isIP} from 'node:net';
import {request as httpRequest} from 'node:http';
import {request as httpsRequest} from 'node:https';
import {createGunzip, createInflate, createBrotliDecompress} from 'node:zlib';
import {Problem, need} from '../core.mjs';

const blocked = new BlockList();
for (const [address, prefix] of [
 ['0.0.0.0',8], ['10.0.0.0',8], ['100.64.0.0',10], ['127.0.0.0',8],
 ['169.254.0.0',16], ['172.16.0.0',12], ['192.0.0.0',24], ['192.0.2.0',24],
 ['192.88.99.0',24], ['192.168.0.0',16], ['198.18.0.0',15], ['198.51.100.0',24],
 ['203.0.113.0',24], ['224.0.0.0',4], ['240.0.0.0',4]
]) blocked.addSubnet(address, prefix, 'ipv4');
for (const [address, prefix] of [['2001::',23], ['2001:db8::',32], ['2002::',16], ['3fff::',20]]) {
 blocked.addSubnet(address, prefix, 'ipv6');
}
const globalV6 = new BlockList();
globalV6.addSubnet('2000::', 3, 'ipv6');
const syntheticV4 = new BlockList();
syntheticV4.addSubnet('198.18.0.0', 15, 'ipv4');

export function publicAddress(address) {
 const family = isIP(address);
 if (family === 4) return !blocked.check(address, 'ipv4');
 return family === 6 && globalV6.check(address, 'ipv6') && !blocked.check(address, 'ipv6');
}

export function websiteUrl(value) {
 need(typeof value === 'string' && value.trim() && value.length <= 2000, '请输入有效的公开网页地址');
 const raw = value.trim();
 let url;
 try { url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : 'https://' + raw); } catch {}
 need(url && ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password && !url.port, '请输入标准端口的公开 HTTP(S) 网页地址');
 const host = url.hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '').toLowerCase();
 need(host && (isIP(host) ? publicAddress(host) : host.includes('.') && !/(?:^|\.)(?:localhost|local|internal|home|lan|test|invalid)$/.test(host)), '仅支持公开互联网地址，不能访问本机或内网');
 url.hash = '';
 return url.href;
}

// Some local network proxies assign synthetic addresses in 198.18/15. Resolve
// the public name over HTTPS only in that case, then use the verified real IP.
// Do not permit connections to the synthetic or private network itself.
export async function resolveWebsiteAddresses(host, options, signal, {lookupImpl = lookup, fetchImpl = fetch} = {}) {
 const addresses = await lookupImpl(host, options);
 if (!addresses.length || !addresses.every(item => item.family === 4 && syntheticV4.check(item.address, 'ipv4'))) return addresses;
 const deadline = AbortSignal.any([signal, AbortSignal.timeout(6000)]);
 const queries = [1, 28].map(async type => {
  const endpoint = new URL('https://1.1.1.1/dns-query');
  endpoint.searchParams.set('name', host);
  endpoint.searchParams.set('type', String(type));
  const response = await fetchImpl(endpoint, {headers:{Accept:'application/dns-json'}, redirect:'error', signal:deadline});
  need(response.ok && response.body, '公开 DNS 查询失败', 502);
  const chunks = [];
  let bytes = 0;
  for await (const chunk of response.body) {
   bytes += chunk.length;
   need(bytes <= 64_000, '公开 DNS 响应过大', 502);
   chunks.push(Buffer.from(chunk));
  }
  const result = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  const question = result.Question?.[0];
  need(result.Status === 0 && question?.name?.replace(/\.$/,'').toLowerCase() === host.replace(/\.$/,'').toLowerCase() && question.type === type, '公开 DNS 无有效应答', 502);
  return (result.Answer || []).filter(item => item.type === type).map(item => ({address:item.data,family:type===1?4:6}));
 });
 try {
  const results = (await Promise.all(queries)).flat();
  need(results.length && results.every(item => publicAddress(item.address)), '公开 DNS 未返回可访问的公网地址', 502);
  return results;
 } catch {
  throw new Problem(502, '本机 DNS 返回代理虚拟地址，未能核实真实公网地址，请检查网络代理或 DNS 配置');
 }
}

async function resolvePublic(host, signal, resolve) {
 if (isIP(host)) {
  need(publicAddress(host), '网页解析到非公开网络地址');
  return {address: host, family: isIP(host)};
 }
 let addresses;
 const abort = () => signal.throwIfAborted();
 try {
  addresses = await new Promise((done, reject) => {
   const onAbort = () => reject(signal.reason);
   signal.addEventListener('abort', onAbort, {once: true});
   resolve(host, {all: true, verbatim: true}, signal).then(done, reject).finally(() => signal.removeEventListener('abort', onAbort));
   if (signal.aborted) onAbort();
  });
 } catch (error) {
  abort();
  if (error instanceof Problem) throw error;
  throw new Problem(502, '无法解析网页域名');
 }
 need(addresses?.length && addresses.every(item => publicAddress(item.address)), '网页解析到非公开网络地址');
 return addresses.find(item => item.family === 4) ?? addresses[0];
}

function responseFor(url, pinned, signal) {
 return new Promise((resolve, reject) => {
  const request = url.protocol === 'https:' ? httpsRequest : httpRequest;
  const req = request(url, {
   signal, agent: false, autoSelectFamily: false,
   lookup: (_host, options, callback) => options.all ? callback(null, [pinned]) : callback(null, pinned.address, pinned.family),
   headers: {'User-Agent': 'GEOgztWebsiteAudit/1.0', Accept: 'text/html,application/xhtml+xml,text/plain,application/xml,*/*;q=0.1', 'Accept-Encoding': 'identity'}
  }, resolve);
  req.on('error', reject);
  req.end();
 });
}

async function readBody(response, maxBytes) {
 const encoding = String(response.headers['content-encoding'] || 'identity').toLowerCase();
 const decoder = {gzip: createGunzip, deflate: createInflate, br: createBrotliDecompress}[encoding];
 if (encoding !== 'identity' && !decoder) {
  response.destroy();
  throw new Problem(502, '网站返回了暂不支持的压缩格式');
 }
 const stream = decoder ? response.pipe(decoder()) : response;
 if (decoder) response.on('error', error => stream.destroy(error));
 const chunks = [];
 let bytes = 0;
 try {
  for await (const chunk of stream) {
   bytes += chunk.length;
   need(bytes <= maxBytes, '网页响应超过检测大小上限', 413);
   chunks.push(chunk);
  }
  return Buffer.concat(chunks);
 } finally {
  response.destroy();
  if (decoder) stream.destroy();
 }
}

function decode(bytes, contentType) {
 const head = bytes.subarray(0, 4096).toString('latin1');
 const charset = /charset\s*=\s*["']?([^;\s"'<>]+)/i.exec(contentType)?.[1] || /<meta\b[^>]*charset\s*=\s*["']?([^;\s"'<>]+)/i.exec(head)?.[1] || 'utf-8';
 try { return new TextDecoder(charset).decode(bytes); } catch { return new TextDecoder().decode(bytes); }
}

// Pin every connection to a checked DNS answer, including on redirects. No browser scripts execute.
export async function fetchPublic(value, {maxBytes = 2_000_000, timeout = 12_000, resolve = resolveWebsiteAddresses, request = responseFor} = {}) {
 let current = websiteUrl(value);
 const redirects = [], signal = AbortSignal.timeout(timeout);
 try {
  for (let hop = 0; hop <= 5; hop++) {
   const url = new URL(current);
   const pinned = await resolvePublic(url.hostname.replace(/^\[|\]$/g, ''), signal, resolve);
   const response = await request(url, pinned, signal);
   const status = response.statusCode, headers = response.headers;
   if ([301, 302, 303, 307, 308].includes(status) && headers.location) {
    response.destroy();
    need(hop < 5, '网页重定向次数过多', 502);
    current = websiteUrl(new URL(headers.location, url).href);
    redirects.push(current);
    continue;
   }
   const contentType = String(headers['content-type'] || '');
   const body = status >= 200 && status < 300 ? decode(await readBody(response, maxBytes), contentType) : '';
   response.destroy();
   return {url: current, status, headers, contentType, body, redirects};
  }
 } catch (error) {
  if (error instanceof Problem) throw error;
  throw new Problem(502, signal.aborted ? '网页访问超时，请稍后复测' : '网页访问失败，请确认网址、网络和网站访问权限');
 }
}

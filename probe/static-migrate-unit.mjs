// @guards: probe/_harness.mjs, probe/_static-path.mjs, probe/_static-inventory.mjs
// 存量探针静态服务器迁移（2026-11-28 · polish3 第一批；2026-11-29 · polish4 余下 118 个分三批）的静态等价证明：
//   ① 分类表与磁盘一致：MIGRATED 不再自建 http.createServer、改走 makeStaticServer(ROOT, MIME, {exact})；
//      PWA / FAULT / DEV 仍自建（防误迁 —— 它们的缓存头、请求记录、故障注入就是门禁本体）。
//   ② 逐探针等价：从探针源码取出原 MIME 表与 opts，与"旧写法"（迁移前回调体的逐字复刻）对同一组
//      合法请求比较状态码、Content-Type、正文 —— 必须逐字节相同；
//   ③ 有意差异只在非法路径：坏编码 400、越界 403（旧写法会抛错 / 越界读盘）。
//   ④ opts 新能力：headers（缓存语义）与 onRequest（请求记录）可被未来迁移的探针显式声明。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { makeStaticServer } from './_harness.mjs';
import { STATIC_CLASSES } from './_static-inventory.mjs';

const PROBE = new URL('./', import.meta.url);
const src = (f) => fs.readFileSync(new URL(f, PROBE), 'utf8');

const TEMP = fs.mkdtempSync(path.join(os.tmpdir(), 'garden-static-migrate-'));
const ROOT = path.join(TEMP, 'root');
const FILES = {
  'index.html': '<!doctype html><title>x</title>', 'src/a.js': 'export {}', 'm.mjs': 'export default 1',
  'assets/x.glb': 'glb', 'p.png': 'png', 'd.json': '{}', 'k.ktx2': 'ktx', 'b.bin': 'bin',
  'encoded name.json': '{"e":1}', 'sw.js': 'self', 'app.webmanifest': '{}', 'Up.JS': 'upper',
};
for (const [rel, body] of Object.entries(FILES)){
  fs.mkdirSync(path.dirname(path.join(ROOT, rel)), { recursive: true });
  fs.writeFileSync(path.join(ROOT, rel), body);
}
after(() => { if (path.basename(TEMP).startsWith('garden-static-migrate-')) fs.rmSync(TEMP, { recursive: true, force: true }); });

const LEGIT = ['/', '/?q=1', '/index.html', '/src/a.js?v=2', '/m.mjs', '/assets/x.glb', '/p.png', '/d.json',
  '/k.ktx2', '/b.bin', '/encoded%20name.json', '/sw.js', '/app.webmanifest', '/Up.JS', '/missing.js', '/src', '/src/'];

/* 迁移前回调体的逐字复刻（全部已迁探针同一形状，只差 MIME 表与 404 正文；PLAIN 的形状由 isPlainLegacy 把关） */
function legacyServer(root, MIME, nf){
  return http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/') p = '/index.html';
    fs.readFile(path.join(root, p), (err, data) => {
      if (err){ if (nf === undefined) { res.writeHead(404); res.end(); } else { res.writeHead(404); res.end(nf); } return; }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(p).toLowerCase()] || 'application/octet-stream' });
      res.end(data);
    });
  });
}

function request(server, url){
  return new Promise((resolve, reject) => {
    let status = 200, headers = {};
    const res = {
      writeHead(code, fields = {}){ status = code; headers = fields; return this; },
      end(body = ''){ resolve({ status, type: headers['Content-Type'] ?? null, extra: headers, body: Buffer.isBuffer(body) ? body.toString('utf8') : String(body) }); },
    };
    try { server.emit('request', { url, method: 'GET' }, res); } catch (e){ reject(e); }
  });
}

/* 从探针源码取 MIME 字面量与 makeStaticServer 的 opts 字面量（纯数据，Function 求值） */
function literal(code, re, what, f){
  const m = code.match(re);
  assert.ok(m, f + ' 缺 ' + what);
  return Function('"use strict"; return (' + m[1] + ');')();
}

/* 普通静态旧写法的形状（空白归一后）：解码 → '/'→index.html → readFile(join(ROOT,p)) → 404 → 200+Content-Type。
   PLAIN 里的每个探针必须仍是这个形状 —— 否则它有特殊行为，应改归 FAULT / PWA，不能按普通静态迁。 */
function isPlainLegacy(code){
  const i = code.indexOf('http.createServer(');
  if (i < 0 || code.indexOf('http.createServer(', i + 1) >= 0) return false;
  let d = 0, j = i + 'http.createServer'.length;
  for (; j < code.length; j++){ if (code[j] === '(') d++; else if (code[j] === ')'){ d--; if (!d) break; } }
  const n = code.slice(i, j + 1).replace(/\s+/g, '');
  return /letp=decodeURIComponent\(\w+\.url\.split\('\?'\)\[0\]\);if\(p==='\/'\)p='\/index\.html';fs\.readFile\(path\.join\(ROOT,p\),/.test(n)
    && /\.writeHead\(404\);\w+\.end\([^)]*\);return;/.test(n)
    && /writeHead\(200,\{'Content-Type':(MIME|\(\{[^}]*\}\))\[path\.extname\(p\)\.toLowerCase\(\)\]\|\|'application\/octet-stream'\}\);\w+\.end\(\w+\);\}\);\}\)$/.test(n)
    && !/served|push|setHeader|Cache/.test(n);
}

test('① 分类表与磁盘一致（迁移的不再自建，故障/PWA/开发服务器/待迁仍自建）', () => {
  for (const f of STATIC_CLASSES.MIGRATED){
    const s = src(f);
    assert.ok(!/\bcreateServer\b/.test(s), f + ' 不应再自建服务器（任何 createServer 都不许）');
    assert.ok(!/from 'node:http'/.test(s), f + ' 不应再引 node:http');
    assert.match(s, /makeStaticServer\(ROOT, MIME, \{ mimeMode: 'exact'/, f);
    const v = s.match(/const (\w+) = makeStaticServer\(/);
    assert.ok(v, f + ' 服务器须赋给具名常量');
    assert.ok(new RegExp('listenEphemeral\\(' + v[1] + '\\b|\\b' + v[1] + '\\.listen\\(').test(s), f + ' 仍须监听（listen 语义不变）');
  }
  for (const f of STATIC_CLASSES.NATIVE){
    const s = src(f);
    assert.ok(!/http\.createServer\(/.test(s), f + ' 生来走 harness，不应自建');
    assert.ok(/makeStaticServer\(/.test(s), f + ' 应调 makeStaticServer');
  }
  for (const f of [...STATIC_CLASSES.PWA, ...STATIC_CLASSES.FAULT, ...STATIC_CLASSES.DEV])
    assert.ok(/http\.createServer\(/.test(src(f)), f + ' 属保留类，不得误迁');
  for (const f of STATIC_CLASSES.PLAIN)
    assert.ok(isPlainLegacy(src(f)), f + ' 列为待迁普通静态，但服务器形状不是普通静态（有特殊行为 ⇒ 改归 FAULT/PWA）');
  /* 普通静态 = 浏览器侧也不做故障注入 / 断网 / SW：有 page.route、setOffline、serviceWorker 的探针一律不算普通静态 */
  for (const f of [...STATIC_CLASSES.PLAIN, ...STATIC_CLASSES.MIGRATED])
    assert.ok(!/\.route\(|setOffline|serviceWorker/.test(src(f)), f + ' 有路由拦截 / 断网 / SW 语义，应归 FAULT 或 PWA');
  const all = Object.values(STATIC_CLASSES).flat();
  assert.equal(new Set(all).size, all.length, '一个探针只能属一类');
});

test('①b 分类表与 probe/*.mjs 一一对应（凡建静态服务器者恰属一类，表中每项都在盘上）', () => {
  const dir = fileURLToPath(PROBE);
  const onDisk = fs.readdirSync(dir).filter((f) => f.endsWith('.mjs') && f !== '_static-inventory.mjs')
    .filter((f) => /http\.createServer\(|makeStaticServer\(/.test(fs.readFileSync(path.join(dir, f), 'utf8'))).sort();
  const listed = Object.values(STATIC_CLASSES).flat().sort();
  assert.deepEqual(onDisk.filter((f) => !listed.includes(f)), [], '盘上有建服务器的探针未入表');
  assert.deepEqual(listed.filter((f) => !onDisk.includes(f)), [], '表中有探针不在盘上或已不建服务器');
});

for (const f of STATIC_CLASSES.MIGRATED){
  test('② 合法请求逐字节等价：' + f, async () => {
    const s = src(f);
    const MIME = literal(s, /const MIME = (\{[\s\S]*?\});/, 'MIME 表', f);
    const opts = literal(s, /makeStaticServer\(ROOT, MIME, (\{[^}]*\})\)/, 'opts', f);
    const migrated = makeStaticServer(ROOT, MIME, opts);
    const legacy = legacyServer(ROOT, MIME, opts.notFoundBody);
    for (const url of LEGIT){
      const [a, b] = await Promise.all([request(legacy, url), request(migrated, url)]);
      assert.deepEqual({ s: b.status, t: b.type, b: b.body }, { s: a.status, t: a.type, b: a.body }, f + ' ' + url);
    }
  });
}

test('③ 有意差异只在非法路径：坏编码 400、越界 403', async () => {
  const srv = makeStaticServer(ROOT, { '.html': 'text/html' }, { mimeMode: 'exact', notFoundBody: 'nf' });
  assert.equal((await request(srv, '/%E0%A4%A')).status, 400);
  assert.equal((await request(srv, '/../outside.txt')).status, 403);
  assert.throws(() => legacyServer(ROOT, {}, 'nf').emit('request', { url: '/%E0%A4%A' }, {}), URIError, '旧写法坏编码直接抛');
});

test('④ exact 只用调用方表；headers / onRequest 可声明', async () => {
  const seen = [];
  const srv = makeStaticServer(ROOT, { '.js': 'text/javascript' }, {
    mimeMode: 'exact', headers: { 'Cache-Control': 'no-store' }, onRequest: (req, r) => seen.push([req.url, r.status]),
  });
  const png = await request(srv, '/p.png');
  assert.equal(png.type, 'application/octet-stream', 'exact 模式不继承内置 .png');
  const js = await request(srv, '/src/a.js');
  assert.equal(js.extra['Cache-Control'], 'no-store');
  await request(srv, '/%00');
  assert.deepEqual(seen, [['/p.png', 200], ['/src/a.js', 200], ['/%00', 400]]);
  const merged = await request(makeStaticServer(ROOT), '/p.png');
  assert.equal(merged.type, 'image/png', '默认 merge 行为不变');
});

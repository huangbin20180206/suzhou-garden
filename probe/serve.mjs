// 零依赖静态服务器：npm run serve → http://127.0.0.1:8935
// 开发预览用；测试探针（smoke.mjs）内置了自己的服务器实例，不依赖本文件。
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveStaticPath } from './_static-path.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.argv[2]) || 8935;
/* ⚠️ 监听地址（2026-10-11 · 老黄："我手机上可以看效果吗"）：
   默认**只绑本机**（127.0.0.1）—— 开发服务不该默认暴露到局域网。
   要在手机/平板上看：`SERVE_HOST=0.0.0.0 npm run serve`（Windows PowerShell：`$env:SERVE_HOST='0.0.0.0'; npm run serve`），
   然后用本机局域网 IP 访问（脚本启动时会把它打出来）。
   ⚠️ 手机端用 http://局域网IP 打开时**不是安全上下文** ⇒ Service Worker 不会注册（浏览器规定 https/localhost 才给 SW）
   ⇒ PWA 装不了、SW 那份预缓存不生效；但本服务器对 assets/ 允许 HTTP 缓存（下面那行），
   所以模型只有第一次要下载。 */
const HOST = process.env.SERVE_HOST || '127.0.0.1';
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js':   'text/javascript',
  '.mjs':  'text/javascript',
  '.glb':  'model/gltf-binary',
  '.mp3':  'audio/mpeg',        // 雷鸣素材（2026-09-30 电闪雷鸣）——decodeAudioData 其实不看 Content-Type，
  '.png':  'image/png',         // 但按真类型发更稳（也免得将来加 <audio> 直连播放时踩坑）
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.svg':  'image/svg+xml',
};

/* ── 空闲退出（2026-12-09 · polish15）──
   老问题：`npm run serve` 有时不退出，一直占着 8935 —— 下次起预览就绑不上端口，
   还得去 PowerShell 用 Get-CimInstance 查 PID 再结束（HANDOFF-polish14 §5.4）。
   为什么会有"有时不退出"：命令行窗口被关掉时，某些 shell（尤其 Git Bash 里 Ctrl+C 后
   父进程先走）不会把信号传到 node 子进程，它就变成孤儿继续监听。
   判据不用信号，用**有没有人在访问**：连续 IDLE_MS 没有请求就自己收工。
   不影响正常使用 —— 开着页面看园子时每几秒就有请求（SW / 资产），不会误杀；
   真要长时间挂着，`SERVE_IDLE=0 npm run serve` 关掉这条。 */
const IDLE_MS = (() => {
  const v = Number(process.env.SERVE_IDLE);
  return Number.isFinite(v) && v >= 0 ? v : 30 * 60 * 1000;   // 默认 30 分钟；0 = 永不退出
})();
let _lastHit = Date.now();
const touch = () => { _lastHit = Date.now(); };
if (IDLE_MS > 0){
  /* 检查粒度取 min(60s, IDLE_MS/4)：默认 30 分钟时每 60s 看一眼（够省），
     SERVE_IDLE 设成几秒做验证时也能在两三秒内响应 —— 否则要干等 60s 才第一次检查。 */
  const iv = setInterval(() => {
    if (Date.now() - _lastHit < IDLE_MS) return;
    const idleTxt = IDLE_MS >= 60000 ? `${Math.round(IDLE_MS / 60000)} 分钟` : `${Math.round(IDLE_MS / 1000)} 秒`;
    console.log(`\n[serve] 已经 ${idleTxt}没有任何请求，自动退出（SERVE_IDLE=0 可关掉）。`);
    clearInterval(iv);
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 2000).unref();      // 有长连接挂着时 2s 后强退
  }, Math.max(250, Math.min(60 * 1000, IDLE_MS / 4)));
  iv.unref();
}

const server = http.createServer((req, res) => {
  touch();
  const resolved = resolveStaticPath(ROOT, req.url);
  if (resolved.status !== 200) { res.writeHead(resolved.status); res.end(); return; }
  const { pathname: p, file } = resolved;
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); res.end('not found'); return; }
    /* ⚠️ 2026-10-11（老黄："现在每次进项目前这个下载都要持续好久"）：**模型资产允许 HTTP 缓存**。
       原来一律 `no-cache`（开发期禁缓存、改完刷新即生效）——但这条对**代码**才有意义；
       对 assets/*.glb 这种"内容不常变的大件"等于每次进来都重下 3.5 MB。
       ⚠️ 而且 `no-cache` 在没有 ETag/Last-Modified 时是**最坏组合**：不能复用、也不能 304，
       只能整包重下。这里给资产 7 天强缓存（改模型时文件名不变 ⇒ 需要把 sw.js 的
       ASSET_CACHE 后缀 +1；`npm run check` 会盯这件事）。代码类维持 no-cache。
       ⚠️ 这条只影响**本地开发服务器**；线上是静态托管，缓存策略由那边的规则决定。 */
    const isAsset = /^\/assets\/|^\/docs\/|^\/icons\//.test(p);
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': isAsset ? 'public, max-age=604800, immutable' : 'no-cache',
    });
    res.end(data);
  });
}).listen(PORT, HOST, () => {
  console.log(`serving ${ROOT} → http://127.0.0.1:${PORT}`);
  if (HOST === '0.0.0.0'){
    try {
      for (const list of Object.values(os.networkInterfaces()))
        for (const it of list || [])
          if (it.family === 'IPv4' && !it.internal)
            console.log(`  · 手机/平板（同一 Wi-Fi）：http://${it.address}:${PORT}/index.html`);
    } catch { /* 拿不到网卡列表就算了，手动 ipconfig 查 */ }
  }
});

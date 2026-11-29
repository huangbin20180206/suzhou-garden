// 探针统一 harness（2026-09-18）。**所有浏览器探针都必须走这里，不要再自己写 launch。**
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { resolveStaticPath } from './_static-path.mjs';
//
// 为什么要有这个文件：
//  无头 Chromium 默认落到 **SwiftShader 软渲染 ≈2427ms/帧**（实测），一次
//  "等 3 帧 + 截图"要 60~90 秒，整套门禁 18 分钟。给它加 D3D11/ANGLE 参数后
//  **37ms/帧（66×）**，renderer 变成真的 GPU。
//
//  ⚠️ ANGLE 到底挑哪块 GPU **不固定**，别把某一次的观察写成前提：
//     2026-09-18 记的是 `Intel Iris Xe`（→ `GPU_TIER = 'low'`，`SUPERSAMPLE = 1.0`、
//     阴影 1024、像素预算 1920×1080×1.1）；
//     2026-09-20 实测是 `ANGLE (NVIDIA, NVIDIA GeForce RTX 4060 Laptop GPU …)`（→ `'high'`，
//     超采样 1.15、阴影 2048）。
//     同一台机器两次的**画质档不同**，于是：
//      · 几何 / 状态 / layer / 计数类断言**与档位无关** → 仍与旧基线可比；
//      · **像素类**断言（mist-guard / postcard-guard / refract-guard）的阈值**必须容忍档位差**，
//        不能当成跨档可比。探针里要报档位就打印 `GPU_NAME` / `GPU_TIER`，别假设。
//
//  唯一的行为差异是 QOS：它原来的免疫判据是 `SOFTWARE_GL`，换到真 GPU 后变 false
//  → 自适应被激活、量 12 帧就自己降档，而它会动态改 scale / 阴影尺寸。
//  这个已在 index.html 侧改成"认 `navigator.webdriver`"（被自动化驱动就免疫），
//  所以探针这边**不需要任何额外动作** —— 启动即免疫。
//
// ── 2026-10-30 平台感知（第 0 周热修 · CI 收尾③）────────────────────────
// 原来这仨参数是写死的：`--use-angle=d3d11` 是 **Windows 专属后端**，拿到 Linux
// runner 上 Chromium 会忽略它、静默回退 SwiftShader 软渲染（2.4s/帧）——
// 不是报错、是**跑得极慢**，看起来像"卡死"。同一份代码在两种系统上语义不同的东西
// 不该写死。现在按平台分流：
//   · win32  → d3d11（原行为，一位不动）
//   · linux  → vulkan（CI runner 上即便没 GPU 驱动，Chromium 也会落到
//               SwiftShader-Vulkan；比默认 GL 路径报错少）
//   · darwin → 什么都不加（Metal 是默认后端，加 ANGLE 参数反而把它顶掉）
// 软渲染回退仍是 `GARDEN_SOFT=1`（原有开关，语义不变）；新增 `GARDEN_GL=swiftshader`
// 强制软渲染，便于在**有 GPU 的机器上**复现云端的慢速基线。
export const CHROMIUM_ARGS = (() => {
  if (process.env.GARDEN_SOFT === '1') return [];
  const mode = (process.env.GARDEN_GL || '').toLowerCase();
  if (mode === 'swiftshader' || mode === 'soft') return ['--use-gl=swiftshader'];
  if (mode === 'vulkan') return ['--use-angle=vulkan', '--ignore-gpu-blocklist', '--enable-gpu-rasterization'];
  if (process.platform === 'linux')
    return ['--use-angle=vulkan', '--ignore-gpu-blocklist', '--enable-gpu-rasterization'];
  if (process.platform === 'darwin') return ['--ignore-gpu-blocklist', '--enable-gpu-rasterization'];
  return [
    '--use-angle=d3d11',
    '--ignore-gpu-blocklist',
    '--enable-gpu-rasterization',
  ];
})();
//
// 用法：
//   import { launchChromium } from './_harness.mjs';
//   const browser = await launchChromium(chromium);
//
// 回退到旧的软渲染 harness（复现历史基线用）：
//   GARDEN_SOFT=1 node probe/xxx.mjs
// 强制走某个后端（见下方平台分流）：
//   GARDEN_GL=swiftshader node probe/xxx.mjs   # 在有 GPU 的机器上复现云端慢速基线
//   GARDEN_GL=vulkan     node probe/xxx.mjs   # 指定 ANGLE 后端

/* ── 测量预算缩放（2026-11-29 · polish5）──────────────────────────────────
   SwiftShader（沙箱 / CI ubuntu 无 GPU）冷启动开园实测 160~380s，而各门写死的等待多为 60~120s
   ⇒ 还没开始判就超时（context-restore-guard 首跑即"waitForFunction 120000ms exceeded"）。
   `HARK_TIMEOUT_SCALE=6`（或 GARDEN_TIMEOUT_SCALE）把**等待上限**乘上去；缺省 1 ⇒ 真 GPU 行为逐位不变。
   ⚠️ 只缩放"最多等多久"，**不缩放判据**（帧时间、亮度、计数阈值一律不动）。 */
export const TIMEOUT_SCALE = Math.max(1, +process.env.HARK_TIMEOUT_SCALE || +process.env.GARDEN_TIMEOUT_SCALE || 1);
export const scaleMs = (ms) => Math.round(ms * TIMEOUT_SCALE);

/* ⚠️ 一律 headless:true。别用 headless:false —— 那会在使用者桌面弹出一个真窗口。 */
export function launchChromium(chromium, extra = {}){
  return chromium.launch({ headless: true, args: CHROMIUM_ARGS, ...extra });
}

/* ── 静态服务器的**单一真值**（2026-10-30 第 0 周热修 · CI 收尾④）──────────
   此前 62 个探针各自复制了同一段 `http.createServer` + MIME 表 + ROOT 解析，
   实测有 **39 种**写法差异（有的漏 .glb 的 MIME、有的把 / 单独处理、有的 404 不回
   Content-Type…）。这不会立刻坏事，但意味着"服务器行为"不是一处可以信任的东西：
   将来真要改（比如加 CSP 头、加 gzip、支持 range 请求），得改 62 遍且必然漏。
   这里把 canonical 版本收进来，新探针直接 `makeStaticServer(ROOT)`。
   ⚠️ **不强制迁移存量探针**：它们的写法差异里有几处是刻意的（pwa-cache 要模拟
      断网、`serve.mjs` 是给人用的开发服务器要允许 HTTP 缓存）。存量照旧跑，
      本函数是给新代码与日后统一用的入口。
   2026-11-28 起分批迁移：分类表见 probe/_static-inventory.mjs（PWA / 故障注入 / 开发服务器不迁），
      第一批 8 个"普通静态"探针已迁，等价证明见 probe/static-migrate-unit.mjs。
   2026-11-29（polish4）余下 118 个普通静态全部迁完（PLAIN 清空）；此后新探针一律直接用本函数，
      自建 http.createServer 只允许 PWA / FAULT / DEV 三类（static-migrate-unit ①b 会对不上表报红）。 */
export function makeStaticServer(root, mime, opts = {}){
  /* 2026-11-28（polish3 · 存量探针迁移第一批）加第三参 opts，默认值 = 旧行为逐位不变：
       mimeMode     'merge'（默认：调用方表覆盖在内置表之上）| 'exact'（只用调用方表 ——
                    存量探针各自的 MIME 表比内置表窄，.png/.json 等原来回 octet-stream，迁移后必须照旧）
       notFoundBody 404 的响应体（默认空串；存量探针有的回 'not found' / 'nf'，迁移时原样带上）
       headers      200 响应额外头（默认无；需要缓存语义的探针显式声明，不再各写一份）
       onRequest    (req, resolved) => void 请求记录钩子（每个请求在路径判定后、读盘前回调一次）
     路径边界始终走 resolveStaticPath（坏编码 400 / 越界 403），这是迁移唯一的有意差异：
     合法同源请求的状态码、Content-Type、正文与旧写法逐字节相同。 */
  const exact = opts.mimeMode === 'exact';
  const MIME = exact ? { ...(mime || {}) } : {
    '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript',
    '.glb': 'model/gltf-binary', '.webmanifest': 'application/manifest+json',
    '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
    '.css': 'text/css', '.json': 'application/json', '.mp3': 'audio/mpeg',
    ...(mime || {}),
  };
  const notFound = opts.notFoundBody ?? '';
  const extra = opts.headers || null;
  const onRequest = typeof opts.onRequest === 'function' ? opts.onRequest : null;
  const rootAbs = path.resolve(root);
  return http.createServer((req, res) => {
    const resolved = resolveStaticPath(rootAbs, req.url);
    if (onRequest) onRequest(req, resolved);
    if (resolved.status !== 200) { res.writeHead(resolved.status); res.end(); return; }
    fs.readFile(resolved.file, (err, data) => {
      if (err) { res.writeHead(404); res.end(notFound); return; }
      const type = MIME[path.extname(resolved.file).toLowerCase()] || 'application/octet-stream';
      res.writeHead(200, extra ? { 'Content-Type': type, ...extra } : { 'Content-Type': type });
      res.end(data);
    });
  });
}

/* 本地静态服务器统一走浏览器安全端口。`listen(0)` 也可能被 Windows 分到
   Chrome 的 ERR_UNSAFE_PORT 禁用端口（如 5060），表现为首跑假红、重跑却绿。 */
export async function listenEphemeral(server, host = '127.0.0.1'){
  for (let i = 0; i < 20; i++){
    const port = 40000 + ((Math.random() * 8000) | 0);
    try {
      await new Promise((resolve, reject) => {
        const onError = (e) => { server.off('listening', onListening); reject(e); };
        const onListening = () => { server.off('error', onError); resolve(); };
        server.once('error', onError);
        server.once('listening', onListening);
        server.listen(port, host);
      });
      return server.address().port;
    } catch (e) {
      if (!e || e.code !== 'EADDRINUSE') throw e;
    }
  }
  throw new Error('连续 20 次未找到可用的浏览器安全端口');
}

/* PWA 类的 `launchPersistentContext` 也走同一套参数（它有独立签名，单独包一层）。 */
export const PERSISTENT_ARGS = CHROMIUM_ARGS;

export function launchPersistent(chromium, userDataDir, extra = {}){
  return chromium.launchPersistentContext(userDataDir, { headless: true, args: PERSISTENT_ARGS, ...extra });
}

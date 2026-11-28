// 存量探针静态服务器分类（2026-11-28 · polish3 第一批迁移）。
// 分类依据：探针自带 http.createServer 回调体的形状 + 文件里是否有 page.route / setOffline / Service Worker。
//   · PWA       ：要 Service Worker / 持久上下文 / 断网语义，服务器缓存头是契约的一部分 ⇒ 不迁
//   · FAULT     ：故障注入（按路径延迟 / 改状态码 / 改写源码 / 记录请求）⇒ 不迁（各自语义就是门禁本体）
//   · DEV       ：serve.mjs 是给人用的开发服务器（七天强缓存 / no-cache / HOST 配置）⇒ 不迁
//   · MIGRATED  ：已迁到 _harness.makeStaticServer 的"普通静态"探针（本批 8 个）
//   · 其余带 http.createServer 的探针都是"普通静态"待迁（约 118 个，含 _ 前缀一次性诊断脚本），分批做。
// probe/static-migrate-unit.mjs 读本表：MIGRATED 必须不再自建服务器、FAULT/PWA 必须仍自建（防误迁）。
export const STATIC_CLASSES = {
  PWA: ['pwa-cache.mjs', 'pwa-cold-restart.mjs', 'smoke.mjs'],
  FAULT: ['basic-enter-guard.mjs', 'loading-guard.mjs', 'preload-guard.mjs', 'warmboot-guard.mjs'],
  DEV: ['serve.mjs'],
  MIGRATED: [
    'fresnel-guard.mjs', 'fixed-timestep-guard.mjs', 'pmrem-env-guard.mjs', 'desktop-quality-guard.mjs',
    'duck-guard.mjs', 'censer-guard.mjs', 'gl-warning-guard.mjs', 'longexposure-guard.mjs',
  ],
};

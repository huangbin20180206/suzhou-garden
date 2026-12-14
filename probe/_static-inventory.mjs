// 存量探针静态服务器分类（2026-11-28 · polish3 第一批迁移）。
// 分类依据：探针自带 http.createServer 回调体的形状 + 文件里是否有 page.route / setOffline / Service Worker。
//   · PWA       ：要 Service Worker / 持久上下文 / 断网语义，服务器缓存头是契约的一部分 ⇒ 不迁
//   · FAULT     ：故障注入（按路径延迟 / 改状态码 / 改写源码 / 记录请求）⇒ 不迁（各自语义就是门禁本体）
//   · DEV       ：serve.mjs 是给人用的开发服务器（七天强缓存 / no-cache / HOST 配置）⇒ 不迁
//   · MIGRATED  ：已迁到 _harness.makeStaticServer 的"普通静态"探针（本批 8 个）
//   · PLAIN     ：仍自建、形状为"普通静态"的待迁探针（2026-11-29 polish4 起显式列出，逐批移入 MIGRATED；2026-11-29 第四批后已清空，新探针不得再进本类）
//   · NATIVE    ：生来就走 makeStaticServer 的探针（不是迁移来的，单列以便"与磁盘一一对应"）
//   · INFRA     ：harness 本体与等价单测（单测里有旧写法的逐字复刻）
//   · probe/_attic/ 下的归档脚本不在本表范围（不进任何门禁）。
// probe/static-migrate-unit.mjs 读本表：MIGRATED/NATIVE 必须不再自建服务器、FAULT/PWA/DEV/PLAIN 必须仍自建（防误迁），
// 且 probe/*.mjs 里凡是建静态服务器（http.createServer( 或 makeStaticServer(）的文件恰好各属一类。
export const STATIC_CLASSES = {
  PWA: ['pwa-cache.mjs', 'pwa-cold-restart.mjs', 'smoke.mjs'],
  FAULT: ['basic-enter-guard.mjs', 'loading-guard.mjs', 'preload-guard.mjs', 'warmboot-guard.mjs'],
  DEV: ['serve.mjs'],
  INFRA: ['_harness.mjs', 'static-migrate-unit.mjs'],
  NATIVE: [
    'context-restore-guard.mjs', 'mobile-lifecycle-guard.mjs', 'perf-ab.mjs', 'postcard-season-guard.mjs', 'runtime-edge-guard.mjs',
    'stable-regression-guard.mjs', 'static-server-unit.mjs', 'walk-guard.mjs', 'walk-real-guard.mjs',
    // 2026-12-08（polish11）生来就走 makeStaticServer
    'panel-groups-guard.mjs', 'feedback-guard.mjs',
    // 2026-12-09（polish15）
    'hint-guard.mjs',
    'postcard-take-guard.mjs',
    'panel-fold-guard.mjs',
  ],
  MIGRATED: [
    // polish3（2026-11-28）第一批
    'fresnel-guard.mjs', 'fixed-timestep-guard.mjs', 'pmrem-env-guard.mjs', 'desktop-quality-guard.mjs',
    'duck-guard.mjs', 'censer-guard.mjs', 'gl-warning-guard.mjs', 'longexposure-guard.mjs',
    // polish4（2026-11-29）第二批：_ 前缀一次性诊断脚本 31 个
    '_bank-ab.mjs', '_bench-launch.mjs', '_coverage-audit.mjs', '_env-apply-diag.mjs', '_lantern-clearance.mjs',
    '_p01-anon.mjs', '_p01-attrib.mjs', '_p01-bootmarks.mjs', '_p01-callrange.mjs', '_p01-dragonfly-geomcheck.mjs',
    '_p01-hotspots.mjs', '_p02-tdz.mjs', '_probe-detect.mjs', '_program-audit.mjs', '_program-count.mjs',
    '_refract-ab.mjs', '_refract-coverage.mjs', '_refract-map-check.mjs', '_refract-perf.mjs', '_shot-calib.mjs',
    '_shot-pair.mjs', '_snow-diag.mjs', '_steps-geom-check.mjs', '_steps-refract-tex.mjs', '_sun-hook.mjs',
    '_ui-click-diag.mjs', '_ui-drawer-shot.mjs', '_ui-hover-gap.mjs', '_whitebox-locate.mjs', '_winter-willow.mjs',
    '_winter-wisteria.mjs',
    // polish4（2026-11-29）第三批：门与工具探针 a–pan 段 44 个
    'aa-progressive-guard.mjs', 'afterrain-guard.mjs', 'asset-shots.mjs', 'birds-guard.mjs', 'boot-diag.mjs',
    'camera-reach-guard.mjs', 'eyes-items2.mjs', 'eyes-items6.mjs', 'eyes-iter.mjs', 'far-tree-guard.mjs',
    'festival-guard.mjs', 'festival-lanterns-guard.mjs', 'figure-audit.mjs', 'figure-foot-guard.mjs',
    'fireworks-guard.mjs', 'glb-bind-view.mjs', 'gpu-tag.mjs', 'gtao-halfres.mjs', 'guide-guard.mjs',
    'hero-shot.mjs', 'hill-guard.mjs', 'horse-look-shots.mjs', 'horse-motion-guard.mjs', 'horse-tail-shots.mjs',
    'indoor-precip-guard.mjs', 'intro-guard.mjs', 'koi-behavior-guard.mjs', 'koi-feed.mjs', 'koi-orbit.mjs',
    'koi-ripple-guard.mjs', 'lamp-guard.mjs', 'lampvol-guard.mjs', 'layout-fingerprint.mjs', 'legibility-guard.mjs',
    'lion-guard.mjs', 'macaw-guard.mjs', 'macaw-wing-guard.mjs', 'meteor-guard.mjs', 'mist-guard.mjs',
    'mobile-panel-guard.mjs', 'nearview-clarity-guard.mjs', 'night-sky-guard.mjs', 'pageerror-guard.mjs',
    'panel-icons-guard.mjs',
    // polish4（2026-11-29）第四批：门与工具探针 pea–z 段 43 个
    'peach-form-guard.mjs', 'peach-guard.mjs', 'perch-dragonfly.mjs', 'plum-guard.mjs', 'postcard-guard.mjs',
    'postrain-guard.mjs', 'props-guard.mjs', 'random-guard.mjs', 'reel-guard.mjs', 'reflect-adaptive.mjs',
    'refract-coverage.mjs', 'refract-guard.mjs', 'ripple-bounds.mjs', 'scene-survey.mjs', 'season-demo-guard.mjs',
    'shader-guard.mjs', 'shadow-bake-guard.mjs', 'shadow-cover.mjs', 'shots-peach.mjs', 'shots-round8.mjs',
    'shots-round9.mjs', 'shots-round9b.mjs', 'sky-layer-guard.mjs', 'sound-guard.mjs', 'stele-block.mjs',
    'stele-clean.mjs', 'stele-legibility.mjs', 'stele-station.mjs', 'stele-viewpoint.mjs', 'stone-audit.mjs',
    'thunder-guard.mjs', 'touch-target-guard.mjs', 'tour-guard.mjs', 'turtle-wake-guard.mjs',
    'viewpoint-visibility.mjs', 'visit-carriage-guard.mjs', 'visual-check.mjs', 'volumetric-fog-guard.mjs',
    'weather-coverage.mjs', 'willow-audit.mjs', 'wind-audit.mjs', 'wisteria-color.mjs', 'zfight-scan.mjs',
    // 2026-12-12 复核：生来就走 makeStaticServer
    'farwater-swing-guard.mjs', 'flower-perch-guard.mjs', '_flower-support-survey.mjs',
    'yuanqian-guard.mjs',           // 2026-12-14 polish22：生来就走 makeStaticServer
    'narrow-occlusion-guard.mjs',   // 2026-12-13：生来就走 makeStaticServer
  ],
  PLAIN: [],
};

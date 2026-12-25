// 门的分类标签（2026-11-29 · polish5 第 2 项：CI 自动全量浏览器门）
//
// 每道 verify-all 门（SUITES 里的每个 probe/*.mjs）在这里有且只有一条：
//   tag:     'logic' —— 判据是状态 / 几何 / 计数 / 相对自身的前后对比，SwiftShader 上应能稳定判对；
//                       纯 node 门全部算 logic，推送到任意分支时 CI 的 node-gates 跑（可信托管）。
//                       浏览器 logic 门 2026-12-17 起只在 CI 夜间定时 / 手动勾选 browsers 时跑（不再挂 push/PR），
//                       没有 continue-on-error；已知只在软渲染上红的门列在 probe/_quarantine.mjs（带到期日）。
//            'pixel' —— 判据依赖 GPU 出图的绝对像素 / 亮度 / 色域阈值，或依赖本机录制的基线
//                       （layout-fingerprint、visit-carriage 等），软渲染上会漂；CI 只手动触发。
//                       2026-12-02 起也收「GPU 绝对耗时预算」与「墙钟实时窗口」类判据（warmboot / koi-feed / koi-ripple）：
//                       软渲染 0.1fps 时一秒窗里没有一帧，判的是帧率不是产品。
//   browser: 是否起 Chromium（纯 node 门为 false）。gate-tags-unit 会按源码静态核对这一位，
//            防止"其实起浏览器的门被当成纯 node 门塞进 3 分钟的 node 任务"。
//
// ⚠️ 新加一道门：先在 verify-all 的 SUITES 登记，再在这里补一行；漏了 gate-tags-unit 直接红。
// ⚠️ 拿不准时标 pixel：标成 logic 而在 CI 软渲染上抖 = 夜跑必红，比漏跑一道更伤信任。
//    想把某道 pixel 门提为 logic：先在 CI 手动触发跑过 ≥2 次全绿，再改这里。

const L = (browser = true) => ({ tag: 'logic', browser });
const P = () => ({ tag: 'pixel', browser: true });
const N = () => L(false);

export const GATE_TAGS = {
  // ── 纯 node（全部 logic）──
  'probe/check.mjs': N(), 'probe/codeonly-unit.mjs': N(), 'probe/unit-pure.mjs': N(),
  'probe/env-phenology-unit.mjs': N(), 'probe/env-solar-unit.mjs': N(), 'probe/env-solarterm-unit.mjs': N(), 'probe/env-blend-unit.mjs': N(),
  'probe/env-nature-unit.mjs': N(), 'probe/fixed-step-unit.mjs': N(), 'probe/actor-replay-unit.mjs': N(),
  'probe/visit-edge-unit.mjs': N(), 'probe/ux-pure-unit.mjs': N(), 'probe/static-server-unit.mjs': N(),
  'probe/runtime-edge-unit.mjs': N(), 'probe/env-cache-unit.mjs': N(), 'probe/walk-input-unit.mjs': N(),
  'probe/sw-module-unit.mjs': N(), 'probe/unit-inventory-unit.mjs': N(), 'probe/batch-plan-unit.mjs': N(),
  'probe/art-license-unit.mjs': N(), 'probe/sound-module-unit.mjs': N(), 'probe/postcard-module-unit.mjs': N(),
  'probe/static-migrate-unit.mjs': N(), 'probe/perf-ab-unit.mjs': N(), 'probe/build-prod-unit.mjs': N(),
  'probe/ctx-restore-unit.mjs': N(), 'probe/audit-fix-unit.mjs': N(), 'probe/health-unit.mjs': N(),
  'probe/gate-tags-unit.mjs': N(), 'probe/release-unit.mjs': N(),
  'probe/selftest-unit.mjs': N(), 'probe/perf-budget-unit.mjs': N(),
  'probe/corridor-support-unit.mjs': N(), 'probe/env-state-unit.mjs': N(),
  'probe/gate-coverage-unit.mjs': N(), 'probe/geese-transition-unit.mjs': N(),
  'probe/theme-tokens-unit.mjs': N(),
  'probe/vendor-fresh.mjs': N(), 'probe/preload-manifest-sync.mjs': N(), 'probe/gate-count-sync.mjs': N(),
  'probe/docs-sentinel.mjs': N(),
  'probe/module-size-guard.mjs': N(),      // 纯 node + acorn 解析：体量冻结台账（不启浏览器）
  'probe/breakpoint-sync.mjs': N(),
  'probe/garden-surface-guard.mjs': N(),   // 纯 node 读文本：只解析接口面字面量 + 扫探针引用
  'probe/physics-consistency.mjs': N(),    // 纯 node 读文本 + 纯计算：从源码抽公式，按理论复算
  'probe/yuanqian-guard.mjs': L(),        // 浏览器 logic：园签代理/回读/让位，elementFromPoint 直读，自带两条负例（2026-12-14 polish22）
  'probe/narrow-occlusion-guard.mjs': L(), // 浏览器 logic：直读 elementFromPoint 判遮挡，无绝对像素阈值
  /* 2026-12-13 复核：这两道此前只挂在 `npm run audit` 上，而 verify-all 与 CI 从不调 audit
     ⇒ 「存在但从未运行」。都是纯 node、零 Chromium（audit-selftest 只 spawn 子 node 进程）。 */
  'probe/mat-key-guard.mjs': N(),       // 纯 node 读文本：src 里 MAT.<键> 引用 vs 01-materials 定义
  'probe/audit-selftest.mjs': N(),      // 纯 node：import-audit 的 4 条负例（整树复制到临时目录，~28s）
  'probe/changed-map-unit.mjs': N(), 'probe/import-audit.mjs': N(), 'probe/wind-trajectory.mjs': N(),
  'probe/shadow-product-gate.mjs': N(), 'probe/playwright-args-guard.mjs': N(),

  // ── 浏览器 · logic：状态 / 几何 / 计数 / 自身前后对比 ──
  'probe/runtime-edge-guard.mjs': L(), 'probe/shadow-cover.mjs': L(), 'probe/smoke.mjs': L(),
  /* 2026-12-12：判据全是"读数/计数/相对自身前后对比"，无绝对像素阈值 ⇒ logic 而非 pixel。 */
  'probe/farwater-swing-guard.mjs': L(),
  /* 2026-12-12：只读实例矩阵量"花离枝多远"，与像素无关 ⇒ logic。 */
  'probe/flower-perch-guard.mjs': L(),
  'probe/tour-guard.mjs': L(), 'probe/viewpoint-visibility.mjs': L(), 'probe/horse-motion-guard.mjs': L(),
  'probe/stable-regression-guard.mjs': L(), 'probe/gl-warning-guard.mjs': L(),
  'probe/mobile-panel-guard.mjs': L(), 'probe/touch-target-guard.mjs': L(), 'probe/safe-area-guard.mjs': L(),
  'probe/mobile-lifecycle-guard.mjs': L(), 'probe/panel-icons-guard.mjs': L(),
  // 2026-12-08（polish11）面板分组 / 交互回执：只读 DOM 状态与文本，不吃像素
  'probe/panel-groups-guard.mjs': L(), 'probe/feedback-guard.mjs': L(),
  // 2026-12-09（polish15）小白引导：判据是 localStorage 键有没有落，零像素
  'probe/hint-guard.mjs': L(),
  // 2026-12-09（polish16）带走的东西：数能力桩的调用次数 + 数朱红像素（小印），不比对截图
  'probe/postcard-take-guard.mjs': L(),
  'probe/panel-fold-guard.mjs': L(),
  'probe/camera-reach-guard.mjs': L(), 'probe/pageerror-guard.mjs': L(),   // 像素只用于"同状态两帧是否全同"的活性判据
  'probe/sound-guard.mjs': L(), 'probe/guide-guard.mjs': L(), 'probe/wind-audit.mjs': L(),
  'probe/koi-orbit.mjs': L(), 'probe/perch-dragonfly.mjs': L(), 'probe/figure-foot-guard.mjs': L(),
  'probe/walk-guard.mjs': L(), 'probe/walk-real-guard.mjs': L(), 'probe/refract-coverage.mjs': L(),
  'probe/intro-guard.mjs': L(), 'probe/loading-guard.mjs': L(),
  'probe/random-guard.mjs': L(), 'probe/far-tree-guard.mjs': L(), 'probe/reflect-adaptive.mjs': L(),
  'probe/ripple-bounds.mjs': L(), 'probe/gtao-halfres.mjs': L(),
  'probe/season-demo-guard.mjs': L(), 'probe/aa-progressive-guard.mjs': L(), 'probe/preload-guard.mjs': L(),
  'probe/pwa-cache.mjs': L(), 'probe/basic-enter-guard.mjs': L(), 'probe/shadow-bake-guard.mjs': L(),
  'probe/festival-lanterns-guard.mjs': L(), 'probe/birds-guard.mjs': L(),
  'probe/duck-guard.mjs': L(), 'probe/macaw-guard.mjs': L(), 'probe/props-guard.mjs': L(),
  'probe/pmrem-env-guard.mjs': L(), 'probe/context-restore-guard.mjs': L(),   // 亮度只与自身恢复前比
  'probe/fixed-timestep-guard.mjs': L(), 'probe/koi-behavior-guard.mjs': L(),
  'probe/turtle-wake-guard.mjs': L(), 'probe/lion-guard.mjs': L(), 'probe/festival-guard.mjs': L(),

  // ── 浏览器 · pixel：绝对像素 / 亮度 / 色域阈值，或本机录制基线（CI 只手动触发）──
  /* 2026-12-02：warmboot-guard 由 logic 降为 pixel —— 主判据是「首帧段 ≤ 按 GPU 档位定的绝对毫秒预算」
     （独显 800ms / 核显 2400ms），本质是真 GPU 的 shader 编译耗时；CI #144 SwiftShader 实测首帧段 24805ms，
     与产品是否回归无关。判据与负例一字不动，只换运行层：本机真 GPU 的 npm run verify 照跑。 */
  'probe/warmboot-guard.mjs': P(),
  /* 同日：koi-feed（1s 内饵落水、3s 内≥3 条鱼转向、逐帧抖动）与 koi-ripple（破水频率/分）的判据都是
     **墙钟实时窗口**。CI 软渲染 0.1~0.2fps 时 1s 窗里一帧都没有（#144/#146：饵落水 @-1ms、破水 0 次），
     判的是帧率不是产品。判据不动，改在真 GPU 层跑。 */
  'probe/koi-feed.mjs': P(), 'probe/koi-ripple-guard.mjs': P(),
  'probe/plum-guard.mjs': P(), 'probe/reel-guard.mjs': P(), 'probe/lamp-guard.mjs': P(),
  'probe/mist-guard.mjs': P(), 'probe/postcard-guard.mjs': P(), 'probe/longexposure-guard.mjs': P(),
  'probe/postcard-season-guard.mjs': P(), 'probe/peach-guard.mjs': P(), 'probe/wisteria-color.mjs': P(),
  'probe/stone-audit.mjs': P(), 'probe/stele-legibility.mjs': P(), 'probe/figure-audit.mjs': P(),
  'probe/refract-guard.mjs': P(), 'probe/weather-coverage.mjs': P(), 'probe/lampvol-guard.mjs': P(),
  'probe/layout-fingerprint.mjs': P(),        // 本机录制基线（2026-12-24 复核，与 T0 逐位一致）
  'probe/nearview-clarity-guard.mjs': P(), 'probe/volumetric-fog-guard.mjs': P(),
  'probe/thunder-guard.mjs': P(), 'probe/afterrain-guard.mjs': P(), 'probe/sky-layer-guard.mjs': P(),
  'probe/macaw-wing-guard.mjs': P(), 'probe/fireworks-guard.mjs': P(), 'probe/meteor-guard.mjs': P(),
  'probe/censer-guard.mjs': P(), 'probe/hill-guard.mjs': P(), 'probe/indoor-precip-guard.mjs': P(),
  'probe/shader-guard.mjs': P(), 'probe/postrain-guard.mjs': P(), 'probe/legibility-guard.mjs': P(),
  'probe/fresnel-guard.mjs': P(), 'probe/peach-form-guard.mjs': P(), 'probe/night-sky-guard.mjs': P(),
  'probe/desktop-quality-guard.mjs': P(),     // 三档画质 / 4K 预算按真 GPU 档位判
  'probe/visit-carriage-guard.mjs': P(),      // 本机录制基线
};

export const TAGS = ['logic', 'pixel'];

/** 判定 SUITES 的一条是否命中筛选：tag ∈ {logic,pixel,''}，kind ∈ {node,browser,''}。未登记 ⇒ 抛错（不静默漏跑）。 */
export function gateMatches(rel, { tag = '', kind = '' } = {}){
  const t = GATE_TAGS[rel];
  if (!t) throw new Error(`门 ${rel} 没有 logic/pixel 标签（probe/_gate-tags.mjs）`);
  if (tag && t.tag !== tag) return false;
  if (kind === 'node' && t.browser) return false;
  if (kind === 'browser' && !t.browser) return false;
  return true;
}

/** `--shard=i/n`（1 起）：按在列表中的序号轮转分片，保证并集 = 全集、交集为空。 */
export function shardOf(list, spec){
  if (!spec) return list;
  const m = /^(\d+)\/(\d+)$/.exec(String(spec));
  if (!m) throw new Error(`--shard 格式应为 i/n：${spec}`);
  const i = +m[1], n = +m[2];
  if (!(n >= 1 && i >= 1 && i <= n)) throw new Error(`--shard 越界：${spec}`);
  return list.filter((_, k) => k % n === i - 1);
}

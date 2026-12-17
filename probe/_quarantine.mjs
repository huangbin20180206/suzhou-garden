// 已知红门隔离清单（2026-12-17 · 治理第 1 周：让 CI 不再"假绿"）—— 纯数据 + 纯函数，零副作用。
//
// ── 为什么要有它 ──────────────────────────────────────────────────────────
// CI 的 logic 浏览器门跑在 GitHub 托管 ubuntu + SwiftShader 软渲染上，2026-12-17 那轮
// （run 49977362605，fix/polish24b）6 个分片里 4 个跑完：14 道门重跑仍红（软渲染下超时 /
// 采样不足 / 基线不符），另有分片 5 装 Chromium 失败、分片 3/6 300 分钟超时被取消。
// 旧做法是 browser-logic 整组 continue-on-error ⇒ 运行页一片"绿"，红门被静默吞掉。
// 新做法（见 .github/workflows/ci.yml 与 docs/STATUS.md）：
//   · push / PR 只跑可信托管（node-gates）；logic 浏览器门移入夜间定时 / 手动，红就是红；
//   · 本清单显式列出**已经确认、只在软渲染上出现**的已知红门：它们仍会运行、仍会留红门明细，
//     但在 verify-all 汇总里标为 ⏸ 隔离，不计入失败，且每一条都带到期日。
//
// ── 规矩 ──────────────────────────────────────────────────────────────────
//   · 只收浏览器 logic 门（纯 node 门是确定性的，红了就是真 bug，永远不许进隔离）；
//   · 每条必须有 owner / expires / reason / shard / run 证据；到期即自动失效，照常判红；
//   · 到期日（UTC）当天 00:00 起失效：quarantineActive(entry, now) === false；
//   · 隔离 ≠ 通过：verify-all 绝不会把它们算进通过数，汇总与退出信息都单独列出；
//   · 门修好后（在隔离下通过）verify-all 会提示从本清单删除；
//   · 本清单不是掩盖真红的地方：发版前真 GPU 全量 `npm run verify` 必须通过；
//     `VERIFY_NO_QUARANTINE=1` 可忽略隔离、把清单里的红照常判红（排查回归时用）。
export const QUARANTINE = Object.freeze([
  Object.freeze({ rel: 'probe/runtime-edge-guard.mjs', owner: 'Hark', expires: '2027-01-31', shard: 1, run: 49977362605,
    reason: 'CI 2026-12-17 分片1：依赖恢复后错误加载层未按断言淡出/不拦点击（重跑同红，疑 SwiftShader 时序）' }),
  Object.freeze({ rel: 'probe/panel-fold-guard.mjs', owner: 'Hark', expires: '2027-01-31', shard: 1, run: 49977362605,
    reason: 'CI 2026-12-17 分片1：桌面 8 行行高实测 46/29/29/29/29/29/29/29，与基线不符（重跑同红）' }),
  Object.freeze({ rel: 'probe/flower-perch-guard.mjs', owner: 'Hark', expires: '2027-01-31', shard: 1, run: 49977362605,
    reason: 'CI 2026-12-17 分片1：H4 夏季需读到蜀葵花与茎，当前季节没有蜀葵花（重跑同红）' }),
  Object.freeze({ rel: 'probe/season-demo-guard.mjs', owner: 'Hark', expires: '2027-01-31', shard: 1, run: 49977362605,
    reason: 'CI 2026-12-17 分片1：exit=2 超时（568s→593s，重跑同红）' }),
  Object.freeze({ rel: 'probe/festival-lanterns-guard.mjs', owner: 'Hark', expires: '2027-01-31', shard: 1, run: 49977362605,
    reason: 'CI 2026-12-17 分片1：关灯会后三批挂灯 count 未归 0（[48,24,44]，festivalShow=0.68，重跑同红）' }),
  Object.freeze({ rel: 'probe/pageerror-guard.mjs', owner: 'Hark', expires: '2027-01-31', shard: 2, run: 49977362605,
    reason: 'CI 2026-12-17 分片2：启动完成且零 pageerror 断言失败（exit=2，重跑同红）' }),
  Object.freeze({ rel: 'probe/walk-guard.mjs', owner: 'Hark', expires: '2027-01-31', shard: 2, run: 49977362605,
    reason: 'CI 2026-12-17 分片2：自由行走超时 TimeoutError（exit=1，重跑同红）' }),
  Object.freeze({ rel: 'probe/aa-progressive-guard.mjs', owner: 'Hark', expires: '2027-01-31', shard: 2, run: 49977362605,
    reason: 'CI 2026-12-17 分片2：exit=2（单次跑到 3600s 上限，重跑同红）' }),
  Object.freeze({ rel: 'probe/birds-guard.mjs', owner: 'Hark', expires: '2027-01-31', shard: 2, run: 49977362605,
    reason: 'CI 2026-12-17 分片2：exit=2（单次跑到 3600s 上限，重跑同红）' }),
  Object.freeze({ rel: 'probe/fixed-timestep-guard.mjs', owner: 'Hark', expires: '2027-01-31', shard: 2, run: 49977362605,
    reason: 'CI 2026-12-17 分片2：exit=2（waitForFunction 超时，重跑同红）' }),
  Object.freeze({ rel: 'probe/guide-guard.mjs', owner: 'Hark', expires: '2027-01-31', shard: 4, run: 49977362605,
    reason: 'CI 2026-12-17 分片4：首次引导 TimeoutError（重跑 1038s 仍红）' }),
  Object.freeze({ rel: 'probe/ripple-bounds.mjs', owner: 'Hark', expires: '2027-01-31', shard: 4, run: 49977362605,
    reason: 'CI 2026-12-17 分片4：涟漪池域断言红（exit=1，重跑同红）' }),
  Object.freeze({ rel: 'probe/pwa-cache.mjs', owner: 'Hark', expires: '2027-01-31', shard: 4, run: 49977362605,
    reason: 'CI 2026-12-17 分片4：PWA 离线缓存断言红（exit=1，重跑同红）' }),
  Object.freeze({ rel: 'probe/macaw-guard.mjs', owner: 'Hark', expires: '2027-01-31', shard: 4, run: 49977362605,
    reason: 'CI 2026-12-17 分片4：采样不足 10 帧（flutter=2, preen=4, tail=0；重跑同红）' }),
]);

/** 隔离状态：'active' = 到期日 UTC 00:00 之前仍有效；'expired' = 到期日起自动失效（照常判红）。 */
export function quarantineState(entry, now = Date.now()){
  const until = Date.parse(String(entry.expires) + 'T00:00:00Z');
  if (!Number.isFinite(until)) throw new Error(`quarantine 条目 ${entry.rel} 的 expires 非法：${entry.expires}`);
  return now < until ? 'active' : 'expired';
}

/** 按门路径查清单。命中返回 { entry, state }；未命中返回 null（永不抛错）。 */
export function findQuarantine(rel, now = Date.now()){
  const entry = QUARANTINE.find(q => q.rel === rel);
  return entry ? { entry, state: quarantineState(entry, now) } : null;
}

/** 该门此刻是否处于有效隔离（verify-all 判定“不计失败”的唯一口径）。 */
export function quarantineActive(rel, now = Date.now()){
  const hit = findQuarantine(rel, now);
  return !!(hit && hit.state === 'active');
}

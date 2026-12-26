// 已知红门隔离清单——纯数据 + 纯函数，零副作用。
//
// ── 为什么要有它 ──────────────────────────────────────────────────────────
// CI 的 logic 浏览器门跑在 GitHub 托管 ubuntu + SwiftShader 软渲染上；历史上曾出现
// 软渲染时序、采样与基线差异，导致门红。原隔离项已在 2026-12-18 真 GPU 全量验证中全部通过，
// 因此按 docs/STATUS.md 规则销账；后续只有具备新 run 证据的真实 SwiftShader 专属红门才可入账。
//
// ── 规矩 ──────────────────────────────────────────────────────────────────
//   · 只收浏览器 logic 门（纯 node 门是确定性的，红了就是真 bug，永远不许进隔离）；
//   · 每条必须有 owner / expires / reason / shard / run 证据；到期即自动失效，照常判红；
//   · 到期日（UTC）当天 00:00 起失效：quarantineActive(entry, now) === false；
//   · 隔离 ≠ 通过：verify-all 绝不会把它们算进通过数，汇总与退出信息都单独列出；
//   · 门修好后（在隔离下通过）verify-all 会提示从本清单删除；
//   · 本清单不是掩盖真红的地方：发版前真 GPU 全量 `npm run verify` 必须通过；
//     `VERIFY_NO_QUARANTINE=1` 可忽略隔离、把清单里的红照常判红（排查回归时用）。
export const QUARANTINE = Object.freeze([]);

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

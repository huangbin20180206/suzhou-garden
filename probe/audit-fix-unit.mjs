// 质量体检修复单测（2026-11-29 · docs/QUALITY-AUDIT-2026-11-29.md 的 B2 条目）：node:test，零浏览器，<0.2s。
// 每个 describe 对应一个审计编号；全部是纯函数，不加载 three / WebGL。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lensWindScreen, parseRainWindParam } from '../src/00c-ux.js';

const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≉ ${b}`);

/* A-01：镜前雨丝风向 —— 世界风投到相机右向量 */
test('A-01 相机朝 −Z（右 = +X）时屏幕风 = 世界风 x（与旧版在默认朝向一致）', () => {
  const o = lensWindScreen(0.6, -0.8, 1, 0);
  close(o.x, 0.6); close(o.y, 0.8);       // 前向 (0,−1)：wz=−0.8 ⇒ 顺视线 +0.8
});
test('A-01 镜头转 180°（右 = −X）后屏幕风反号 —— 雨与树冠同向', () => {
  const o = lensWindScreen(1, 0, -1, 0);
  close(o.x, -1);
});
test('A-01 风沿视线吹 ⇒ 屏幕横向分量为 0（雨丝竖直）', () => {
  const o = lensWindScreen(0, -1, 1, 0);  // 风推向 −Z，相机也看 −Z
  close(o.x, 0); close(o.y, 1);
});
test('A-01 模长不变、右向量不必归一、out 复用', () => {
  const out = { x: 9, y: 9 };
  const r = lensWindScreen(Math.sin(1), -Math.cos(1), 3 * Math.cos(0.4), 3 * Math.sin(0.4), true, out);
  assert.equal(r, out);
  close(Math.hypot(out.x, out.y), 1, 1e-12);
});
test('A-01 逃生口 ?rainwind=0 与退化右向量：原样返回世界向量', () => {
  assert.equal(parseRainWindParam('?rainwind=0'), false);
  assert.equal(parseRainWindParam('?a=1&rainwind=0#x'), false);
  for (const s of ['', '?rainwind=1', '?rainwind=00', '?xrainwind=0']) assert.equal(parseRainWindParam(s), true, s);
  const off = lensWindScreen(0.3, 0.4, -1, 0, false);
  close(off.x, 0.3); close(off.y, 0.4);
  const deg = lensWindScreen(0.3, 0.4, 0, 0);
  close(deg.x, 0.3); close(deg.y, 0.4);
});
test('A-01 接线：11-loop 用投影后的向量喂 lensWeather（不再直接传 WIND.uWindVec.value）', async () => {
  const fs = await import('node:fs');
  const src = fs.readFileSync(new URL('../src/11-loop.js', import.meta.url), 'utf8');
  assert.match(src, /lensWindScreen\(_wv\.x, _wv\.y, _me\[0\], _me\[2\], RAIN_WIND\.on, _lensWindOut\)/);
  assert.doesNotMatch(src, /Math\.min\(1, ENV\.cur\.snowAmount \|\| 0\),\s*WIND\.uWindVec\.value\)/);
});

/* L-01：CDN 基址白名单 */
import { sanitizeCdnBase, parseCdnRawParam } from '../src/00c-ux.js';
test('L-01 合法 https 基址原样返回（trim 后逐字节不变）', () => {
  for (const s of ['https://cdn.example.com/sg/', 'https://cdn.example.com', 'HTTPS://CDN.example.com/a/b/', 'https://x.y:8443/p/'])
    assert.equal(sanitizeCdnBase('  ' + s + ' '), s);
  for (const s of ['http://localhost:8080/', 'http://127.0.0.1/sg/', 'http://[::1]:3000/'])
    assert.equal(sanitizeCdnBase(s), s);
});
test('L-01 非法基址一律退回纯本地（空串）', () => {
  for (const s of ['javascript:alert(1)', 'data:text/plain,x', '//evil.example/', 'http://evil.example/',
                   'https://u:p@cdn.example.com/', 'https://cdn.example.com/?x=1', 'https://cdn.example.com/#a',
                   'ftp://cdn.example.com/', 'cdn.example.com/', './assets/', 'https://', null, undefined, 42])
    assert.equal(sanitizeCdnBase(s), '', String(s));
  assert.equal(sanitizeCdnBase('   '), '');
});
test('L-01 逃生口 ?cdnraw=1 回旧行为（只 trim）', () => {
  assert.equal(parseCdnRawParam('?cdnraw=1'), true);
  for (const s of ['', '?cdnraw=0', '?cdnraw=11', '?xcdnraw=1']) assert.equal(parseCdnRawParam(s), false, s);
  assert.equal(sanitizeCdnBase(' http://evil.example/ ', { rawMode: true }), 'http://evil.example/');
});
test('L-01 接线：13-preload 在写 ASSET_CDN.base 之前过白名单', async () => {
  const fs = await import('node:fs');
  const src = fs.readFileSync(new URL('../src/13-preload.js', import.meta.url), 'utf8');
  const i = src.indexOf('sanitizeCdnBase(b, { rawMode })'), j = src.indexOf('ASSET_CDN.base = b;');
  assert.ok(i > 0 && j > i);
});

/* A-02 / L-02：冬季不出「电闪雷鸣」 */
import { weatherMutexReason, parseWxRuleParam } from '../src/12a-presets.js';
test('A-02 thunder 冬季不合法（与 storm 同口径），其余三季合法', () => {
  assert.equal(weatherMutexReason('thunder', 'winter'), weatherMutexReason('storm', 'winter'));
  assert.ok(weatherMutexReason('thunder', 'winter'));
  for (const s of ['spring', 'summer', 'autumn']) assert.equal(weatherMutexReason('thunder', s), null, s);
});
test('A-02 逃生口 ?wxrule=legacy 只认 legacy', () => {
  assert.equal(parseWxRuleParam('?wxrule=legacy'), true);
  assert.equal(parseWxRuleParam('?a=1&wxrule=legacy#x'), true);
  for (const s of ['', '?wxrule=1', '?wxrule=legacyx', '?xwxrule=legacy']) assert.equal(parseWxRuleParam(s), false, s);
});

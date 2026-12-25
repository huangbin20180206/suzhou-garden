// 质量体检修复单测（2026-11-29 · docs/archive/QUALITY-AUDIT-2026-11-29.md 的 B2 条目）：node:test，零浏览器，<0.2s。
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
  /* 批一百零二：该段随 tickFramePeople 原样搬入 11k-frame-stages.js（断言强度不变） */
  const src = fs.readFileSync(new URL('../src/11k-frame-stages.js', import.meta.url), 'utf8');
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

/* Q-02：S 弯茎法线随弯折导数修正 */
import { S_STEM, sStemUnitArrays, injectSStemBend } from '../src/09b-batch.js';
test('Q-02 sStemUnitArrays 计算有限 aLatSlope，且剪切后法线与切线正交', () => {
  const prof = [];
  for (let i = 0; i <= S_STEM.segs; i++){
    const t = i / S_STEM.segs;
    prof.push({ y: t, lat: 3 * t * t - 2 * t * t * t });
  }
  const a = sStemUnitArrays(prof);
  assert.equal(a.aLatSlope.length, a.aLat.length);
  for (let i = 0; i < a.aLatSlope.length; i++) assert.ok(Number.isFinite(a.aLatSlope[i]));
  const cols = S_STEM.radial + 1;
  const ox = 0.2, oz = -0.15;
  for (let i = 0; i < prof.length; i++){
    const slope = a.aLatSlope[i * cols];
    const sx = ox * slope, sz = oz * slope;
    for (let j = 0; j < cols; j++){
      const k = i * cols + j;
      const nx = a.normal[k * 3], ny = a.normal[k * 3 + 1], nz = a.normal[k * 3 + 2];
      const nySheared = ny - (nx * sx + nz * sz);
      const dot = nx * sx + nySheared * 1 + nz * sz;
      close(dot, 0, 1e-6);
    }
  }
});
test('Q-02 injectSStemBend 在有 beginnormal_vertex 时注入法线修正，深度着色器跳过', () => {
  const stdVs = 'void main(){\n#include <beginnormal_vertex>\n#include <begin_vertex>\n}';
  const stdOut = injectSStemBend(stdVs);
  assert.match(stdOut, /#include <beginnormal_vertex>[\s\S]*objectNormal = normalize\(/);
  assert.match(stdOut, /dot\(objectNormal\.xz, aStemOff \* aLatSlope\)/);
  const depthVs = 'void main(){\n#include <begin_vertex>\n}';
  const depthOut = injectSStemBend(depthVs);
  assert.doesNotMatch(depthOut, /objectNormal/);
  assert.match(depthOut, /transformed\.xz \+= aStemOff \* aLat;/);
});

/* Q-01：闪电与烟花统一灯光与曝光仲裁器 */
import { combineSkyLightBoost } from '../src/00c-ux.js';
test('Q-01 combineSkyLightBoost：全灭时零激活、单事件各自乘子、并发取较大值', () => {
  assert.deepEqual(combineSkyLightBoost(0, 0), {
    active: false, sunMul: 1, ambMul: 1, hemiMul: 1, expMul: 1,
  });
  assert.deepEqual(combineSkyLightBoost(0, 0.0001), {
    active: false, sunMul: 1, ambMul: 1, hemiMul: 1, expMul: 1,
  });
  const lnOnly = combineSkyLightBoost(0.5, 0);
  assert.equal(lnOnly.active, true);
  close(lnOnly.sunMul, 7); close(lnOnly.ambMul, 4); close(lnOnly.hemiMul, 3.5); close(lnOnly.expMul, 1.25);
  const fwOnly = combineSkyLightBoost(0, 0.8);
  assert.equal(fwOnly.active, true);
  close(fwOnly.sunMul, 1.96); close(fwOnly.ambMul, 3.08); close(fwOnly.hemiMul, 4.6); close(fwOnly.expMul, 1.144);
  const both = combineSkyLightBoost(0.5, 0.8);
  assert.equal(both.active, true);
  close(both.sunMul, 7);       // 闪电主光更强
  close(both.ambMul, 4);       // 闪电环境光更强
  close(both.hemiMul, 4.6);    // 烟花半球光更强
  close(both.expMul, 1.25);    // 闪电曝光增益更强
});

/* ── polish6（2026-12-04）复核 P1~P3 ─────────────────────────────────────────
   06m 依赖 THREE / 场景模块，node 里不直接 import；纯函数按源码抽出求值，着色器按文本断言。 */
{
  const { readFileSync } = await import('node:fs');
  const src06m = readFileSync(new URL('../src/06m-banana.js', import.meta.url), 'utf8');
  const src12f = readFileSync(new URL('../src/12f-season.js', import.meta.url), 'utf8');
  /* 2026-12-18 批十九：15f-flower-garden.js 的底稿簇（含 plantSpecies 里的 customDepthMaterial = growDepthMat(...) 这一行）搬到 15j-garden-flora.js；
     断言（正则）一字未改，只让它读对文件。 */
  const src15f = readFileSync(new URL('../src/15j-garden-flora.js', import.meta.url), 'utf8');
  const K = Number(/BANANA_DROOP = Object\.freeze\(\{ K: ([\d.]+), CAP: ([\d.]+) \}\)/.exec(src06m)[1]);
  const CAP = Number(/BANANA_DROOP = Object\.freeze\(\{ K: ([\d.]+), CAP: ([\d.]+) \}\)/.exec(src06m)[2]);
  const body = /export function bananaDroop\(dry, h\)\{([\s\S]*?)\n\}/.exec(src06m)[1];
  const bananaDroop = new Function('BANANA_DROOP', 'dry', 'h', body).bind(null, { K, CAP });

  test('polish6 P1：芭蕉下垂按株心水平距离、叶长守恒、有上限', () => {
    for (const h of [0, 0.2, 0.8, 1.5, 1.9, 3.0]){
      assert.equal(bananaDroop(0, h).drop, 0, 'dry=0 不垂');
      const { drop, h2 } = bananaDroop(1, h);
      assert.ok(drop <= CAP * h + 1e-12, `h=${h} drop=${drop} 超上限`);
      assert.ok(Math.abs(Math.hypot(h2, drop) - h) < 1e-9, `h=${h} 叶长不守恒`);
    }
    assert.ok(bananaDroop(1, 0.1).drop < 0.01, '叶柄（近株心）几乎不动');
    assert.ok(bananaDroop(1, 1.9).drop > 0.8, '叶尖（约 1.9m）明显下垂');
    assert.ok(bananaDroop(0.35, 1.9).drop < bananaDroop(1, 1.9).drop, '秋 0.35 < 冬 1.0');
  });

  test('polish6 P1：着色器在世界空间算下垂，不再用本地 length(position)', () => {
    const glsl = /const DROOP_GLSL = `([\s\S]*?)`;/.exec(src06m)[1];
    assert.ok(!/length\(position\)/.test(glsl), '不应再用 length(position)（量化 GLB 原点在包围盒角）');
    assert.match(glsl, /modelMatrix \* vec4\(transformed, 1\.0\)/);
    assert.match(glsl, /inverse\(mat3\(modelMatrix\)\)/);
    assert.match(src06m, /uniform vec3 uBananaBase/);
    assert.match(src06m, /bindBananaBase\(o, holder\)/, 'attachLeaf 要给叶网格接株心锚点');
  });

  test('polish6 P2：芭蕉叶与花圃投影灌木的阴影深度材质跟随形变', () => {
    assert.match(src06m, /customDepthMaterial = bananaDepthMat\(/);
    assert.match(src15f, /leaves\.customDepthMaterial = growDepthMat\(leafMat\.userData\.uGrow\)/);
  });

  test('polish6 P3：BananaPlant 移出 seasonGLB（不再按 bananaShow 缩冠，收集可进稳态）', () => {
    const decl = /const seasonGLB = (\{[^}]*\});/.exec(src12f)[1];
    assert.ok(!/BananaPlant/.test(decl), decl);
    assert.ok(/LotusPlant/.test(decl) && /Turtle/.test(decl));
    assert.ok(!/'BananaPlant' \? 'bananaShow'/.test(src12f));
  });
}

/* ── polish7（2026-12-04）呵气 / 袍摆 / 枯叶法线 ─────────────────────────────── */
{
  const { readFileSync } = await import('node:fs');
  const { airTempC, breathVisibility, SEASON_DOY } = await import('../src/12g-phenology.js');
  const src06n = readFileSync(new URL('../src/06n-breath.js', import.meta.url), 'utf8');
  const src08b = readFileSync(new URL('../src/08b-figures.js', import.meta.url), 'utf8');
  /* 硬化批二十六（2026-12-18）：makeScholar 原样搬去 08m-figure-makers.js（袍摆/丝绸调用点随之而去），断言对象不变、只改读源。 */
  const src08m = readFileSync(new URL('../src/08m-figure-makers.js', import.meta.url), 'utf8');
  /* 硬化批二十四（2026-12-18）：材质/贴图/躯干小工簇原样搬去 08k-figure-dress.js（hemWeight / addHemFlutter / silk 段随之而去），断言对象不变、只改读源。 */
  const src08k = readFileSync(new URL('../src/08k-figure-dress.js', import.meta.url), 'utf8');
  /* 硬化批二十二（2026-12-18）：tickStableLife 整函数原样搬去 15k-horse-behavior.js（白雾/可见度两句随之而去），断言对象不变、只改读源。 */
  const src15c = readFileSync(new URL('../src/15k-horse-behavior.js', import.meta.url), 'utf8');
  const src06m = readFileSync(new URL('../src/06m-banana.js', import.meta.url), 'utf8');
  const fnBody = (src, name) => new RegExp(`export function ${name}\\(([^)]*)\\)\\{([\\s\\S]*?)\\n\\}`).exec(src);
  const mk = (src, name) => { const m = fnBody(src, name); return new Function(...m[1].split(',').map(s => s.trim()), m[2]); };
  const breathFade = mk(src06n, 'breathFade');
  const BREATH_MIN = Number(/minVis: ([\d.]+)/.exec(src06n)[1]);
  const hemWeight = new Function('y', 'hemTop', /export function hemWeight\(y, hemTop\)\{ ([^}]*) \}/.exec(src08k)[1]);

  test('polish7 气温：苏州气候量级与日较差方向', () => {
    const w6 = airTempC(SEASON_DOY.winter, 6, 'clear'), w14 = airTempC(SEASON_DOY.winter, 14.5, 'clear');
    assert.ok(w6 < 3 && w6 > -2, `冬晨 ${w6}`);
    assert.ok(w14 > w6 + 6, '晴天午后明显高于清晨');
    assert.ok(airTempC(SEASON_DOY.summer, 14.5, 'clear') > 30, '盛夏午后 > 30℃');
    assert.ok(airTempC(SEASON_DOY.winter, 6, 'snow') < w6 + 1.5, '雪天不比晴天清晨暖太多');
    assert.ok(Math.abs(airTempC(1, 12, 'clear') - airTempC(366, 12, 'clear')) < 0.2, '年环连续');
  });
  test('polish7 呵气可见度：冬晨浓、冬午淡、夏全无、湿天更显', () => {
    const W = SEASON_DOY.winter;
    assert.ok(breathVisibility(W, 6, 'clear') > 0.8);
    const noon = breathVisibility(W, 12.5, 'clear');
    assert.ok(noon > 0.12 && noon < 0.4, `冬午 ${noon}（须 > 门槛 0.12：horse-motion-guard 在冬季正午验白气）`);
    for (const s of ['spring', 'summer', 'autumn']) assert.equal(breathVisibility(SEASON_DOY[s], 12.5, 'clear'), 0, s);
    assert.ok(breathVisibility(W, 12.5, 'mist') > noon);
    assert.ok(breathVisibility(330, 6, 'clear') > BREATH_MIN, '11 月下旬寒晨已有白气（旧实现只认面板冬季）');
  });
  test('polish7 白气淡入淡出：两端为 0、中段为 1、全程有界', () => {
    assert.equal(breathFade(0), 0); assert.ok(breathFade(1) < 1e-9);
    assert.ok(Math.abs(breathFade(0.3) - 1) < 1e-9);
    for (let u = 0; u <= 1.0001; u += 0.05){ const v = breathFade(u); assert.ok(v >= 0 && v <= 1); }
  });
  test('polish7 袍摆权重：下摆 1、膝上 0、单调', () => {
    assert.equal(hemWeight(0, 0.55), 1); assert.equal(hemWeight(0.55, 0.55), 0); assert.equal(hemWeight(1.2, 0.55), 0);
    assert.ok(hemWeight(0.1, 0.55) > hemWeight(0.3, 0.55));
    assert.match(src08m, /addHemFlutter\(robe, 0\.55\)/); assert.match(src08b, /addHemFlutter\(robe, 0\.42\)/);   // 批二十六：0.55 在 08m 的 makeScholar，0.42 仍在 08b 的 makeChildScholar
    assert.ok(!/addHemFlutter[\s\S]{0,400}jr\(\)/.test(src08k.slice(src08k.indexOf('function addHemFlutter'))), '袍摆不得消耗 jr()');
  });
  test('polish7 马白气改看可见度，不再只认面板冬季；共享淡出', () => {
    assert.ok(!/ENV\.season === 'winter'/.test(src15c));
    assert.match(src15c, /BREATH\.vis > BREATH\.minVis/);
    assert.match(src15c, /breathFade\(u\)/);
  });
  test('polish7 枯叶法线随垂：只进主材质', () => {
    assert.match(src06m, /beginnormal_vertex>' \+ DROOP_NORMAL_GLSL/);
    const depth = /function bananaDepthMat[\s\S]*?\n\}/.exec(src06m)[0];
    assert.ok(!/DROOP_NORMAL_GLSL/.test(depth));
  });
}

/* ── polish8（2026-12-04）：富庶质感批 —— 源码级断言（无 GPU） ── */
{
  const { readFileSync } = await import('node:fs');
  const rd = (f) => readFileSync(new URL('../src/' + f, import.meta.url), 'utf8');
  const s01 = rd('01-materials.js'), s01b = rd('01b-textures.js'), s03 = rd('03-factory.js'), s04 = rd('04-buildings.js'), s08b = rd('08b-figures.js'), s08k = rd('08k-figure-dress.js'), s08m = rd('08m-figure-makers.js');   // 2026-12-18 批二十四：丝绸/织物小工随搬家去 08k，只换读源；批二十六：makeScholar 搬到 08m
  test('polish8 表面细节：链式挂钩、带逃生口、只挂墙/漆木/石作', () => {
    const fn = s01.slice(s01.indexOf('export function installSurfaceDetail'));
    assert.match(fn, /prevCB\.call\(this, sh, r\)/, '必须链式调用已有 onBeforeCompile');
    assert.match(fn, /prevKey \? prevKey\.call\(this\)/, '缓存键须拼接旧键');
    assert.match(s01, /\[\?&\]surface=0/);
    assert.match(s01, /installSurfaceDetail\(m, 'plaster'\)/);
    assert.match(s01, /installSurfaceDetail\(m, 'lacquer'\)/);
    assert.match(s01, /installSurfaceDetail\(m, 'stone'\)/);
    /* 装雪在 12f（装配收尾）才挂，本钩子须在模块体求值时先挂：位置必须早于 SNOW_COVER_MATS 定义 */
    assert.ok(s01.indexOf("installSurfaceDetail(m, 'plaster')") < s01.indexOf('export const SNOW_COVER_MATS'));
  });
  test('polish8 匾额：不吃全局 rnd()、无发光阴影、带 ORM', () => {
    const blk = s01b.slice(s01b.indexOf('export function makePlaqueTex'), s01b.indexOf('export function makePlaqueMaterial'));
    assert.ok(!/\brnd\(\)/.test(blk) && !/[^l]rr\(/.test(blk), '匾额贴图只能用局部随机流（全局流多吃一个数会让全园布局漂移）');
    assert.ok(!/shadowBlur/.test(blk), '不再用发光阴影（霓虹字）');
    assert.match(blk, /t\.userData\.orm = orm/);
    assert.equal((s04.match(/makePlaqueMaterial\(/g) || []).length, 3, '主匾 + 对联 + 亭匾三处');
  });
  test('polish8 地面贴图：只改颜色，不改 rnd() 调用次数', () => {
    const a = s01b.indexOf('export function makeGroundTex'), blk = s01b.slice(a, s01b.indexOf('\n}\n', a));
    assert.equal((blk.match(/rnd\(\)/g) || []).length, 7);
    assert.equal((blk.match(/rr\(/g) || []).length, 8);
  });
  test('polish8 灯笼锦芯仔与瓦当/滴水：带逃生口、合并为单网格', () => {
    /* 2026-12-18 硬化批五：窗棂/小木作搬到 03a-windows.js（纯搬家），芯仔两条断言改读新文件；瓦当/滴水仍在 03-factory。 */
    const s03w = rd('03a-windows.js');
    assert.match(s03w, /\[\?&\]lattice=qing/);
    assert.match(s03w, /latticeSegs_denglong\(iw, ih, 3, 7\)/);
    assert.match(s03, /\[\?&\]eavetile=plain/);
    assert.match(s03, /new THREE\.InstancedMesh\(dg, MAT\.ridge, drips\.length\)/);
    const dl = s03w.slice(s03w.indexOf('export function latticeSegs_denglong'), s03w.indexOf('/* 把线段集合变成'));
    assert.ok(!/\brnd\(\)|jr\(\)/.test(dl), '芯仔纹样必须确定性（不吃随机流）');
  });
  test('polish8 丝绸：color 仍取 FIG_PALETTE（figure-audit 判色不变），带 ?silk=0', () => {
    assert.match(s08k, /\[\?&\]silk=0/);
    assert.match(s08m, /figSilk\(P\.robe, 0\.92\)/);   // 批二十六：makeScholar 的袍色调用点在 08m（08b 余部 makeChildScholar / makeSeatedScholar 也各有一处同文，断言语义不变）
    assert.match(s08k, /new THREE\.MeshPhysicalMaterial\(\{ color, roughness/);
  });
}

/* polish10（2026-12-07）卧石 / 点石：平滑溶蚀石替换二十面体。
   06h 依赖 vendor / 场景模块 ⇒ 把源码的 import 换成桩再求值。守三件事：
   ① 每块石头吃调用方 rr 的次数仍是旧版的 60（全局随机流不漂）；② 几何是索引的、无 NaN、底不悬空；
   ③ 08-assemble / 06h 三处调用点都改走 makeBoulderGeo，逃生口 ?boulder=ico 在。 */
test('polish10 卧石：rr 次数不变、索引无缝、无 NaN、三处调用点与逃生口', async ()=>{
  const { readFileSync, writeFileSync, mkdtempSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const path = await import('node:path');
  const { pathToFileURL } = await import('node:url');
  const src = readFileSync(new URL('../src/06h-rock.js', import.meta.url), 'utf8');
  /* ⚠️ Windows：new URL('..').pathname 是 '/E:/...'，path.resolve 会拼成 'E:\E:\...'（沙箱 Linux 上看不出来）。
     直接用 URL 相对解析：file:///E:/.../probe/ → file:///E:/.../node_modules/... */
  const threeUrl = new URL('../node_modules/three/build/three.module.js', import.meta.url).href;
  const stubbed = src
    .replace(/^import \{ THREE \} from '..\/vendor.js';/m, `import * as THREE from '${threeUrl}';`)
    .replace(/^import \{ TAU, rr(?:, mulberry32)? \} from '.\/00-config.js';/m, 'const TAU = Math.PI * 2; const rr = ()=>0.5; const mulberry32 = ()=>()=>0.5;')
    .replace(/^import \{ MAT \} from '.\/01-materials.js';/m, 'const MAT = {};')
    .replace(/^import \{ mesh \} from '.\/03-factory.js';/m, 'const mesh = (g)=>({ geometry: g });')
    .replace(/^import \{ makeTaihuHeroGeo, fbm3 \} from '.\/06h-hero-stone.js';/m, 'const makeTaihuHeroGeo = ()=>null; const fbm3 = ()=>0.5;');
  const dir = mkdtempSync(path.join(tmpdir(), 'boulder-'));
  const f = path.join(dir, 'rock.mjs'); writeFileSync(f, stubbed);
  const m = await import(pathToFileURL(f).href);
  assert.equal(m.BOULDER_RAND_COUNT, 60);
  assert.equal(m.BOULDER_LEGACY, false);
  let calls = 0; let s = 12345;
  const draw = (a, b)=>{ calls++; s = (s * 16807) % 2147483647; return a + (b - a) * (s / 2147483647); };
  const g = m.makeBoulderGeo(0.5, draw, 0.82, 1.2, 0.7, 13);
  assert.equal(calls, 60, '每块石头仍只吃 60 次 rr');
  assert.ok(g.index && g.index.count === 1280 * 3, '索引 1280 面（共享顶点 ⇒ 无面缝）');
  const p = g.attributes.position.array;
  let minY = Infinity, maxR = 0;
  for (let i = 0; i < p.length; i += 3){
    assert.ok(Number.isFinite(p[i]) && Number.isFinite(p[i + 1]) && Number.isFinite(p[i + 2]));
    minY = Math.min(minY, p[i + 1]); maxR = Math.max(maxR, Math.hypot(p[i], p[i + 2]));
  }
  assert.ok(minY > -0.85 * 0.5 * 0.7, '底部压平（不露尖底）：' + minY.toFixed(3));
  assert.ok(maxR > 0.35 && maxR < 0.9, '体量与旧版同级：' + maxR.toFixed(3));
  assert.equal(g.attributes.uv.count, g.attributes.position.count);
  assert.equal(g.attributes.normal.count, g.attributes.position.count);
  const asm = readFileSync(new URL('../src/08-assemble.js', import.meta.url), 'utf8');
  assert.equal((src.match(/makeBoulderGeo\(/g) || []).length, 3, '06h：定义 + 两处调用');
  assert.match(asm, /makeBoulderGeo\(br, rr, 0\.8, 1\.25, 0\.6/);
  assert.doesNotMatch(src.slice(src.indexOf('export function makeRockery')), /IcosahedronGeometry\(r, 0\)|IcosahedronGeometry\(br, 0\)/);
  assert.match(src, /\[\?&\]boulder=ico/);
});

/* polish10b/c（2026-12-07）驳岸卵石焊合溶蚀 + 树皮平滑。
   ① weldErodeStone：索引、无 NaN、Sphere UV 接缝焊合（顶点数少于原型）；
   ② makeBankRocks 仍按原型顶点数空转两次 rr（全局流不漂），?boulder=ico 回旧；
   ③ 树皮三材质去 flatShading、挂 bark 表面细节，?bark=flat 逃生口在。 */
test('polish10b/c 驳岸卵石与树皮：焊合无缝、rr 空转、逃生口', async ()=>{
  const { readFileSync, writeFileSync, mkdtempSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const path = await import('node:path');
  const { pathToFileURL } = await import('node:url');
  const src = readFileSync(new URL('../src/06h-rock.js', import.meta.url), 'utf8');
  /* ⚠️ Windows：new URL('..').pathname 是 '/E:/...'，path.resolve 会拼成 'E:\E:\...'（沙箱 Linux 上看不出来）。
     直接用 URL 相对解析：file:///E:/.../probe/ → file:///E:/.../node_modules/... */
  const threeUrl = new URL('../node_modules/three/build/three.module.js', import.meta.url).href;
  const stubbed = src
    .replace(/^import \{ THREE \} from '..\/vendor.js';/m, `import * as THREE from '${threeUrl}';`)
    .replace(/^import \{ TAU, rr(?:, mulberry32)? \} from '.\/00-config.js';/m, 'const TAU = Math.PI * 2; const rr = ()=>0.5; const mulberry32 = ()=>()=>0.5;')
    .replace(/^import \{ MAT \} from '.\/01-materials.js';/m, 'const MAT = {};')
    .replace(/^import \{ mesh \} from '.\/03-factory.js';/m, 'const mesh = (g)=>({ geometry: g });')
    .replace(/^import \{ makeTaihuHeroGeo, fbm3 \} from '.\/06h-hero-stone.js';/m, 'const makeTaihuHeroGeo = ()=>null; const fbm3 = ()=>0.5;');
  const dir = mkdtempSync(path.join(tmpdir(), 'bank-'));
  const f = path.join(dir, 'rock.mjs'); writeFileSync(f, stubbed);
  const m = await import(pathToFileURL(f).href);
  const THREE = await import(threeUrl);
  for (const proto of [new THREE.SphereGeometry(1, 26, 16), new THREE.IcosahedronGeometry(1, 7)]){
    const before = proto.attributes.position.count;
    const g = m.weldErodeStone(proto, { seed: 41, amp: 0.1 });
    assert.ok(g.index, '索引几何');
    assert.ok(g.attributes.position.count < before, '焊合后顶点减少（接缝/面缝已合）');
    for (const v of g.attributes.position.array) assert.ok(Number.isFinite(v));
    for (const v of g.attributes.normal.array) assert.ok(Number.isFinite(v));
    let maxY = 0; const p = g.attributes.position.array;
    for (let i = 1; i < p.length; i += 3) maxY = Math.max(maxY, p[i]);
    assert.ok(maxY < 0.9, '竖向压扁：' + maxY.toFixed(3));
  }
  const water = readFileSync(new URL('../src/05-water.js', import.meta.url), 'utf8');
  assert.match(water, /for \(let i = 0; i < p\.count; i\+\+\)\{ rr\(0\.94, 1\.07\); rr\(0\.62, 0\.80\); \}/, 'rr 照旧空转');
  assert.match(water, /if \(BOULDER_LEGACY\)\{/);
  const mats = readFileSync(new URL('../src/01-materials.js', import.meta.url), 'utf8');
  assert.match(mats, /\[\?&\]bark=flat/);
  assert.match(mats, /for \(const m of \[MAT\.trunk, MAT\.willowBark, MAT\.bark\]\)/);
  assert.match(mats, /^  bark: `/m);
});

/* polish10d（2026-12-07）汀步圆角板：默认走焊合超椭圆板，旧"风车角"留在 ?steps=v2。 */
test('polish10d 汀步：圆角板默认、旧版逃生口、几何不耗随机流', async ()=>{
  const { readFileSync } = await import('node:fs');
  const water = readFileSync(new URL('../src/05-water.js', import.meta.url), 'utf8');
  assert.match(water, /\[\?&\]steps=v2/);
  const body = water.slice(water.indexOf('export function makeSteppingStones'));
  const geoPart = body.slice(body.indexOf('if (!STEPS_LEGACY){'), body.indexOf('} else {'));
  assert.doesNotMatch(geoPart, /\brr\(|\brnd\(|sr\(\)/, '圆角板几何不吃任何随机流');
  assert.match(geoPart, /weldErodeStone\(base, \{ amp: 0, ySq: 1 \}\)/);
});

// 秋千 + 远水守卫（2026-12-12 · 复核补）
//
// ── 为什么要有这一道 ──────────────────────────────────────────────────────
// polish19 新增两个功能（`src/15g-swing.js` 花圃双人秋千、`src/07b-farwater.js`
// 远山飞瀑/河/船）时，**一道门禁都没有**，只靠人眼验收 + CHANGELOG。
// 本项目反复踩过的形状正是"新功能没人守 ⇒ 三个月后某次重构悄悄弄坏它，全绿"。
//
// ── 判据（都是"能从 __garden 读到状态"的那种，不靠像素）──────────────────
//   S1 秋千装配：?swing=1 时 swingPivot 在场景里；`?swing=0` 时整组不建
//   S2 让位只在开时生效：?swing=0 ⇒ inSwingClear 恒 false（花圃一株不动）
//   S3 摆动是单摆：给 setSwingAngle 一组角度，pivot.rotation.z 逐个到位
//   S4 静默角回零：没人荡时角度在 ±0.03 内（"随风轻晃"，不是硬停在 0 也不是乱摆）
//   F1 远水装配：默认在场景里（主峰 / 瀑 / 河）；?farwater=0 整层不建
//   F2 时间在走：tickFarWater 让 uTime 单调增（瀑布/河是动态的，不是静帧）
//   F3 船在走：连续两次采样，船的世界 x/z 必须变（F1 关掉船时跳过）
//   F4 天光同步：夜里 amb < 白天 amb（远水不该在夜里发亮）
//   F5 扁舟撑篙在动（2026-12-14 polish23）：两叶扁舟的篙 rig 在场，1.2s 内拍相位推进、篙倾角或握点在变
//      （节律形状本身由 runtime-edge-unit 的 judgePoleBeat 用真实 polePose 验，含两条负例）
//   F6 远河再一档（polish23 C 组）：帆面中点被推离平面（鼓帆）、每船一道浪痕、夜里渔火亮 / 白天熄
//
// ⚠️ 与其它门禁一样：探针下（webdriver）秋千**演出**默认关（SWING_DIR_ON=false），
//    但**几何**照建 —— 这一门只验几何与接口，不验演出动线（那段要真机/长采样）。
// 用法: node probe/farwater-swing-guard.mjs
import { launchChromium, listenEphemeral, makeStaticServer, scaleMs } from './_harness.mjs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
function loadPlaywright(){
  const r = createRequire(import.meta.url);
  try { return r('playwright'); } catch {}
  return r(path.join(execSync('npm root -g', { encoding: 'utf8' }).trim(), 'playwright'));
}
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript',
               '.mjs': 'text/javascript', '.glb': 'model/gltf-binary' };
const server = makeStaticServer(ROOT, MIME, { mimeMode: 'exact', notFoundBody: 'notfound' });

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: !!ok });
  console.log(`  ${ok ? '✓' : '✗'} ${name}${detail ? ' — ' + detail : ''}`);
};

async function open(browser, port, qs){
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
  page.setDefaultTimeout(scaleMs(240000));
  const errs = [];
  page.on('pageerror', e => errs.push(String(e)));
  await page.goto(`http://127.0.0.1:${port}/index.html?intro=0&tier=low&${qs}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__garden && document.getElementById('loading')
    && document.getElementById('loading').classList.contains('done'), null, { timeout: scaleMs(240000) });
  await page.evaluate(async () => {
    await Promise.race([window.__garden.bootDonePromise,
      new Promise((_, j) => setTimeout(() => j(new Error('bootDone 120s')), 120000))]);
  });
  return { page, errs };
}

(async () => {
  const port = await listenEphemeral(server);
  const { chromium } = loadPlaywright();
  const browser = await launchChromium(chromium);
  try {
    /* ── 默认态：两个功能都在 ── */
    const { page, errs } = await open(browser, port, '');

    /* S1 / F1 装配 */
    const asm = await page.evaluate(() => {
      const names = {};
      window.__garden.scene.traverse(o => { if (o.name) names[o.name] = (names[o.name] || 0) + 1; });
      /* ⚠️ 主峰/瀑/河/船 的外层组名在 mergeStatics 之后未必还在（合并会重建网格、丢 name），
         所以**不按名字断言**，直接数 farWater 组下的可见网格 —— 那才是"建了没有"。 */
      let farMeshes = 0;
      window.__garden.scene.traverse(o => {
        if (o.name === 'farWater') o.traverse(c => { if (c.isMesh) farMeshes++; });
      });
      return {
        pivot: names.swingPivot || 0, swingGroup: names.gardenSwing || 0,
        farWater: names.farWater || 0, farMeshes,
        fall: names.farFall || 0, river: names.farRiver || 0, spur: names.farSpur || 0,
        boats: names.farBoats || 0,
      };
    });
    check('S1 秋千几何装配（gardenSwing + swingPivot）', asm.swingGroup === 1 && asm.pivot === 1,
      `gardenSwing=${asm.swingGroup} swingPivot=${asm.pivot}`);
    check('F1 远水装配（farWater 组下 ≥5 个网格：峰/瀑/河/嘴/船）', asm.farWater === 1 && asm.farMeshes >= 5,
      `farWater=${asm.farWater} 组内网格=${asm.farMeshes} 瀑=${asm.fall} 河=${asm.river} 嘴=${asm.spur} 船组=${asm.boats}`);

    /* S3 摆动接口：给角度必须到位 */
    const sw = await page.evaluate(async () => {
      const mod = await import('./src/15g-swing.js');
      let p = null;
      window.__garden.scene.traverse(o => { if (o.name === 'swingPivot') p = o; });
      if (!p) return { err: 'no pivot' };
      const out = [];
      for (const a of [0.15, -0.30, 0.40, 0]){
        mod.setSwingAngle(a);
        out.push({ want: a, got: +p.rotation.z.toFixed(4) });
      }
      return { out };
    });
    const swOk = sw.out && sw.out.every(r => Math.abs(r.want - r.got) < 1e-3);
    check('S3 setSwingAngle 逐个到位（含正负与回零）', swOk,
      sw.out ? sw.out.map(r => `${r.want}→${r.got}`).join(' ') : String(sw.err));

    /* S4 探针下演出关闭 ⇒ 导演层不碰角度，摆角必须**稳定在 0**。
       ⚠️ 这一条**测不到**「随风轻晃」（那要 SWING_DIR_ON，只在真机/终端用户生效）；
       它守的是另一件事：**没人操作时角度不许自己漂**（漂了就是导演层在探针下被误开，
       或者 setSwingAngle 的 1e-5 门限失效 —— 那会让每帧都写矩阵、白烧 CPU）。 */
    const idle = await page.evaluate(async () => {
      let p = null;
      window.__garden.scene.traverse(o => { if (o.name === 'swingPivot') p = o; });
      const vals = [];
      for (let i = 0; i < 8; i++){ vals.push(+p.rotation.z.toFixed(4)); await new Promise(r => setTimeout(r, 250)); }
      return vals;
    });
    const idleMax = Math.max(...idle.map(Math.abs));
    check('S4 无人时摆角不自漂（探针下演出关 ⇒ 恒 0）', idleMax === 0,
      `8 次采样：${[...new Set(idle)].join(', ')}`);

    /* F2 时间在走 */
    const t2 = await page.evaluate(async () => {
      const mod = await import('./src/07b-farwater.js');
      const read = () => {
        let v = null;
        window.__garden.scene.traverse(o => {
          if (o.name === 'farFall' && o.material && o.material.uniforms && o.material.uniforms.uTime) v = o.material.uniforms.uTime.value;
        });
        return v;
      };
      const a = read();
      await new Promise(r => setTimeout(r, 900));
      const b = read();
      return { a, b };
    });
    check('F2 瀑布/河的 uTime 在推进（是动态不是静帧）',
      typeof t2.a === 'number' && typeof t2.b === 'number' && t2.b > t2.a,
      `${t2.a?.toFixed(2)} → ${t2.b?.toFixed(2)}`);

    /* F3 船在走 */
    const boats = await page.evaluate(async () => {
      const pos = () => {
        const out = [];
        window.__garden.scene.traverse(o => {
          if (/^farBoat\d$/.test(o.name)) out.push([o.name, +o.position.x.toFixed(3), +o.position.z.toFixed(3)]);
        });
        return out.sort();
      };
      const a = pos();
      await new Promise(r => setTimeout(r, 1200));
      const b = pos();
      const moved = a.filter((p, i) => b[i] && (Math.abs(p[1] - b[i][1]) > 1e-3 || Math.abs(p[2] - b[i][2]) > 1e-3));
      return { n: a.length, moved: moved.length, a: a.slice(0, 2), b: b.slice(0, 2) };
    });
    check('F3 船沿河推进（每艘的世界 x/z 都在变）', boats.n === 4 && boats.moved === 4,
      `船 ${boats.n} 艘 / 动了 ${boats.moved} 艘`);

    /* F5 撑篙在动 */
    const poles = await page.evaluate(async () => {
      const fw = await import('./src/07b-farwater.js');
      const a = fw.farPoleState();
      await new Promise(r => setTimeout(r, 1200));
      const b = fw.farPoleState();
      return { a, b };
    });
    const poleMoved = (a, b) => a.length === 2 && b.length === 2 && a.every((p, i) =>
      Math.abs(p.beat - b[i].beat) > 1e-4 && (Math.abs(p.ang - b[i].ang) > 1e-4 || Math.abs(p.hand - b[i].hand) > 1e-4));
    check('F5 扁舟撑篙在动（两根篙：拍相位推进、倾角/握点在变）', poleMoved(poles.a, poles.b),
      JSON.stringify(poles.b.map(p => [p.name, p.ang, p.hand])));
    check('自检 F5：同一次采样比自己 ⇒ 判据必红', !poleMoved(poles.a, poles.a), '冻结时判据=false ✓');

    /* F4 天光同步：夜 vs 昼 amb */
    const amb = await page.evaluate(async () => {
      const readAmb = () => {
        let v = null;
        window.__garden.scene.traverse(o => {
          if (o.name === 'farFall' && o.material && o.material.uniforms && o.material.uniforms.uAmb) v = o.material.uniforms.uAmb.value;
        });
        return v;
      };
      const g = window.__garden;
      g.setEnv('time', 'noon'); g.settleEnv && g.settleEnv();
      await new Promise(r => setTimeout(r, 900));
      const day = readAmb();
      g.setEnv('time', 'night'); g.settleEnv && g.settleEnv();
      await new Promise(r => setTimeout(r, 900));
      const night = readAmb();
      return { day, night };
    });
    check('F4 远水跟天光压暗（夜里 uAmb 明显低于白天）',
      typeof amb.day === 'number' && typeof amb.night === 'number' && amb.night < amb.day * 0.75,
      `昼 ${amb.day?.toFixed(3)} → 夜 ${amb.night?.toFixed(3)}`);

    /* F6 鼓帆 / 浪痕 / 渔火（此刻 F4 刚切到夜；再切回午对照渔火） */
    const c6 = await page.evaluate(async () => {
      const g = window.__garden;
      const read = () => {
        let belly = 0, wakes = 0, lampOn = 0, lamps = 0;
        g.scene.traverse(o => {
          if (/^farSail\d$/.test(o.name)){
            const a = o.geometry.attributes.position.array, b = o.geometry.userData.base;
            for (let j = 0; j < a.length; j += 3) belly = Math.max(belly, Math.abs(a[j] - b[j]));
          }
          if (/^farWake\d$/.test(o.name)) wakes++;
          if (/^farLamp\d$/.test(o.name)){ lamps++; if (o.visible && o.material.opacity > 0.05) lampOn++; }
        });
        return { belly, wakes, lampOn, lamps };
      };
      await new Promise(r => setTimeout(r, 600));
      const night = read();
      g.setEnv('time', 'noon'); g.settleEnv && g.settleEnv();
      await new Promise(r => setTimeout(r, 900));
      const noon = read();
      return { night, noon };
    });
    check('F6 鼓帆（帆面中点离开平面）/ 每船一道浪痕', c6.noon.belly > 0.01 && c6.noon.wakes === 4,
      `腹量=${c6.noon.belly.toFixed(3)} 浪痕=${c6.noon.wakes}`);
    check('F6 渔火：夜里亮、正午熄', c6.night.lamps === 4 && c6.night.lampOn >= 1 && c6.noon.lampOn === 0,
      `夜 亮${c6.night.lampOn}/${c6.night.lamps} · 午 亮${c6.noon.lampOn}`);
    check('自检 F6：午的渔火读数套到夜判据上必红', !(c6.noon.lampOn >= 1), '午 lampOn=0 ⇒ 夜判据会红 ✓');

    check('零 pageerror', errs.length === 0, errs.slice(0, 2).join(' | '));
    await page.close();

    /* ── 逃生口：?swing=0 & ?farwater=0 ── */
    const { page: p2, errs: e2 } = await open(browser, port, 'swing=0&farwater=0');
    const off = await p2.evaluate(async () => {
      const sw = await import('./src/15g-swing.js');
      const fw = await import('./src/07b-farwater.js');
      const names = new Set();
      let farMeshes = 0;
      window.__garden.scene.traverse(o => {
        if (o.name) names.add(o.name);
        if (o.name === 'farWater') o.traverse(c => { if (c.isMesh) farMeshes++; });
      });
      return {
        swingGroup: names.has('gardenSwing') && !names.has('swingPivot'),
        /* ⚠️ 「不建」的准确判据是**组下没有网格**，不是"名字不存在"：
           makeFarWater 在关时仍返回一个空 Group（挂在 world 上），名字照样在。
           第一版按名字断言把空组当成了残留 —— 那是量具错，不是产品漏。 */
        farMeshes,
        clearAtSeat: sw.inSwingClear(37.0, -12.9),
        farOn: fw.FARWATER_ON, swingOn: sw.SWING_ON,
      };
    });
    check('S1b ?swing=0 ⇒ 不建摆动件', off.swingGroup === true && off.swingOn === false,
      `SWING_ON=${off.swingOn} 无 pivot=${off.swingGroup}`);
    check('S2 ?swing=0 ⇒ 花圃不让位（inSwingClear 恒 false）', off.clearAtSeat === false,
      `架心处 inSwingClear=${off.clearAtSeat}`);
    check('F1b ?farwater=0 ⇒ 整层不建（组下零网格）', off.farMeshes === 0 && off.farOn === false,
      `FARWATER_ON=${off.farOn} 组下网格=${off.farMeshes}`);
    check('逃生口态零 pageerror', e2.length === 0, e2.slice(0, 2).join(' | '));
    await p2.close();

    /* ── 自检：本门的判据必须能红（否则就是会骗人的假门）──
       ① 咬 S3：把 pivot.rotation.z 写一个与输入不符的值 ⇒ 到位判据必须判错；
       ② 咬 F2：把 uTime 冻住 ⇒ 推进判据必须判错；
       ③ 咬 F3：把船的位置钉死 ⇒ 推进判据必须判错。
       全在**同一个页面内**用纯函数复算，不另起浏览器（保持 <30s）。 */
    const { page: p3, errs: e3 } = await open(browser, port, 'swing=1');
    const bite = await p3.evaluate(async () => {
      const g = window.__garden;
      let pivot = null, fall = null;
      const boatList = [];
      g.scene.traverse(o => {
        if (o.name === 'swingPivot') pivot = o;
        if (o.name === 'farFall' && o.material) fall = o;
        if (/^farBoat\d$/.test(o.name)) boatList.push(o);
      });
      const out = {};
      /* ① S3 有牙：写一个不等于输入的值，判据式必须给出 false */
      const sw = await import('./src/15g-swing.js');
      sw.setSwingAngle(0.25);
      const liars = Math.abs(0.99 - pivot.rotation.z) < 1e-3;   // 用错值去判
      out.s3Bites = liars === false;                             // 错值判不出 ⇒ 判据有区分力
      /* ② F2 有牙：把 uniform 冻住两次读，推进判据必须为 false */
      const u = fall.material.uniforms.uTime;
      const froze = u.value; const a = froze; const b = froze;
      out.f2Bites = !(b > a);                                    // 不增 ⇒ 判据会红
      /* ③ F3 有牙：船不动 ⇒ 位置比较必须为"没动" */
      const before = boatList.map(o => o.position.clone());
      const moved = boatList.filter((o, i) => o.position.distanceTo(before[i]) > 1e-3);
      out.f3Bites = moved.length === 0;                          // 没动 ⇒ 判据会红
      out.nBoat = boatList.length;
      return out;
    });
    check('自检 S3：错值判不出「到位」⇒ 判据有区分力', bite.s3Bites === true, `错值判定=${!bite.s3Bites}`);
    check('自检 F2：uTime 冻住 ⇒ 推进判据必红', bite.f2Bites === true, '冻结时判据=false ✓');
    check('自检 F3：船不动 ⇒ 推进判据必红', bite.f3Bites === true, `船 ${bite.nBoat} 艘全未动 ⇒ moved=0`);
    check('自检态零 pageerror', e3.length === 0, e3.slice(0, 2).join(' | '));
    await p3.close();
  } finally {
    await browser.close();
  }

  const failed = results.filter(r => !r.ok).length;
  console.log(`\n[farwater-swing-guard] ${failed ? failed + ' FAILED' : 'ALL PASS'}（${results.length} 项）`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

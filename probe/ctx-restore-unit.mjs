// @guards: src/00d-ctx.js, src/11-loop.js, src/02-scene.js, src/05-water.js, src/09-lights.js
// WebGL 上下文恢复协调内核（2026-11-28 · polish3）的纯逻辑：开关解析、所有者登记与顺序、
// 丢失/恢复状态机、失败隔离、多次恢复不增长、贴图清点；外加接线的静态不变量（逃生口回旧接线）。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ctxRestoreEnabled, createCtxRestore, auditTextures, CTX_OWNER_ORDER } from '../src/00d-ctx.js';

const read = (rel) => fs.readFileSync(new URL('../' + rel, import.meta.url), 'utf8');

test('开关：只有 ?ctxrestore=0 关，其余全开', () => {
  for (const s of ['', '?', '?ctxrestore=1', '?tier=high', '?xctxrestore=0', '?ctxrestore=00', '?ctxrestore=', null, undefined])
    assert.equal(ctxRestoreEnabled(s), true, String(s));
  for (const s of ['?ctxrestore=0', '?tier=high&ctxrestore=0', '?ctxrestore=0&debug=1', '?ctxrestore=0#x'])
    assert.equal(ctxRestoreEnabled(s), false, s);
});

test('所有者：重复登记直接抛；按 CTX_OWNER_ORDER 排序，未知名排最后', () => {
  const C = createCtxRestore();
  C.register('canvas', {}); C.register('extra', {}); C.register('pmrem', {}); C.register('water', {});
  assert.throws(() => C.register('pmrem', {}), /重复/);
  assert.throws(() => C.register('', {}));
  assert.deepEqual(C.owners(), ['pmrem', 'water', 'canvas', 'extra']);
  assert.deepEqual(CTX_OWNER_ORDER, ['pmrem', 'shadow', 'water', 'post', 'canvas']);
});

test('丢失：preventDefault + 暂停；重复丢失只拦不计；无丢失的恢复记 spurious 不动资源', () => {
  let calls = 0, prevented = 0;
  const C = createCtxRestore();
  C.register('pmrem', { onRestored: () => { calls++; } });
  assert.equal(C.restored(), false);
  assert.equal(calls, 0); assert.equal(C.state().spurious, 1);
  const ev = { preventDefault: () => prevented++ };
  assert.equal(C.lost(ev), true); assert.equal(C.isPaused(), true);
  assert.equal(C.lost(ev), false);
  assert.equal(prevented, 2, '每次 lost 事件都必须 preventDefault');
  assert.equal(C.state().lost, 1);
  assert.equal(C.restored(), true); assert.equal(C.isPaused(), false); assert.equal(calls, 1);
});

test('恢复：按序逐类调用；一类抛错不拖垮其它类，错误进 state 不外抛', () => {
  const seq = [];
  const C = createCtxRestore();
  C.register('post', { onRestored: () => { seq.push('post'); return { pr: 1 }; } });
  C.register('shadow', { onRestored: () => { seq.push('shadow'); throw new Error('boom'); } });
  C.register('pmrem', { onRestored: () => { seq.push('pmrem'); return 3; } });
  C.register('canvas', {});
  C.lost();
  assert.doesNotThrow(() => C.restored());
  assert.deepEqual(seq, ['pmrem', 'shadow', 'post']);
  const s = C.state();
  assert.equal(s.paused, false);
  assert.deepEqual(s.errors.map(e => [e.owner, e.phase, e.msg]), [['shadow', 'restored', 'boom']]);
  assert.deepEqual(s.runs, { pmrem: 1, shadow: 0, post: 1, canvas: 1 });
  assert.deepEqual(s.notes, { pmrem: 3, post: { pr: 1 } });
});

test('多次恢复：所有者数不变、错误表封顶、state 是快照', () => {
  const C = createCtxRestore();
  C.register('pmrem', { onRestored: () => { throw new Error('x'); } });
  C.register('water', { onRestored: () => ({ reflect: true }) });
  for (let i = 0; i < 25; i++){ C.lost(); C.restored(); }
  const s = C.state();
  assert.equal(s.lost, 25); assert.equal(s.restored, 25);
  assert.equal(s.owners.length, 2);
  assert.equal(s.errors.length, 10, '错误表封顶 10 条');
  assert.equal(s.runs.water, 25);
  s.errors.length = 0; s.runs.water = -1; s.notes.water.reflect = false;
  assert.equal(C.state().errors.length, 10); assert.equal(C.state().runs.water, 25); assert.equal(C.state().notes.water.reflect, true);
});

test('贴图清点：按类计数，源丢失的单列出来', () => {
  const tex = [
    { isCanvasTexture: true, image: { width: 64, height: 64 } },
    { isCanvasTexture: true, image: { width: 0, height: 0 }, name: 'emptyCanvas' },
    { isDataTexture: true, image: { data: new Uint8Array(4), width: 1, height: 1 } },
    { isDataTexture: true, image: {}, name: 'noData' },
    { isRenderTargetTexture: true }, { isDepthTexture: true },
    { isCompressedTexture: true, mipmaps: [{}] }, { isCompressedTexture: true, mipmaps: [], name: 'ktxGone' },
    { isTexture: true, image: { width: 512, height: 512 } }, { isTexture: true, image: null, uuid: 'u1' },
    null,
  ];
  const a = auditTextures(tex);
  assert.equal(a.total, 10);
  assert.deepEqual([a.canvas, a.data, a.renderTarget, a.compressed, a.image], [2, 2, 2, 2, 2]);
  assert.equal(a.missingSource, 4);
  assert.deepEqual(a.missing, ['emptyCanvas', 'noData', 'ktxGone', 'u1']);
});

test('接线：默认由 11-loop 协调五类所有者；?ctxrestore=0 时 02/09 回旧监听、11 保留旧分支', () => {
  const loop = read('src/11-loop.js'), sc = read('src/02-scene.js'), li = read('src/09-lights.js'), wa = read('src/05-water.js');
  for (const o of CTX_OWNER_ORDER) assert.ok(loop.includes(`CTX.register('${o}'`), '缺所有者 ' + o);
  assert.match(sc, /if \(!ctxRestoreHere\(\)\) renderer\.domElement\.addEventListener\('webglcontextrestored'/);
  assert.match(li, /if \(!ctxRestoreHere\(\)\) renderer\.domElement\.addEventListener\('webglcontextrestored'/);
  assert.ok(sc.includes('export function restoreEnvAfterContext()'));
  assert.ok(li.includes('export function invalidateShadowsAfterContext()'));
  assert.ok(wa.includes('export function invalidateWaterAfterContext()') && wa.includes('water.userData.invalidateReflect = () =>'));
  const legacy = loop.slice(loop.indexOf('  } else {', loop.indexOf('const CTX_ON')), loop.indexOf("} catch (err) { console.warn('[渲染] 上下文丢失监听挂不上"));
  assert.ok(legacy.includes('e.preventDefault();') && legacy.includes('composer.setSize(innerWidth, innerHeight);'), '旧分支逐字保留');
  assert.ok(/if \(_ctxLost\) return;/.test(loop), '丢失期间帧函数不碰 GL');
  /* 批一百零四：__GARDEN_FULL 构造搬入 11m-garden-full.js（断言不变，两卷同查） */
  const full = read('src/11m-garden-full.js');
  assert.ok(full.includes('ctxRestoreState: () => ({ on: ctx.CTX_ON, ...ctx.CTX.state() })'), '门禁读口');
});

// @guards: src/11a-walk.js, src/00c-ux.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { THREE } from '../vendor.js';
import { createWalk } from '../src/11a-walk.js';
import { viewportResetNeeded, parseLifecycleParam, createTapTracker } from '../src/00c-ux.js';

class FakeTarget {
  constructor(){ this.listeners = new Map(); this.style = {}; this.hidden = false; this.children = []; this.captures = new Set(); }
  addEventListener(type, fn){ const a = this.listeners.get(type) || []; a.push(fn); this.listeners.set(type, a); }
  dispatch(type, init = {}){
    const e = { type, target:this, pointerId:1, pointerType:'touch', button:0, clientX:0, clientY:0,
      movementX:0, movementY:0, preventDefault(){}, stopImmediatePropagation(){}, ...init };
    for (const fn of this.listeners.get(type) || []) fn(e);
    return e;
  }
  appendChild(child){ this.children.push(child); return child; }
  setPointerCapture(id){ this.captures.add(id); }
}

function fixture(opts = {}){
  const old = new Map();
  for (const key of ['document','window','matchMedia','addEventListener','innerWidth','innerHeight'])
    old.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
  const win = new FakeTarget(); win.ontouchstart = null;
  const doc = new FakeTarget(); doc.hidden = false; doc.body = new FakeTarget();
  doc.createElement = () => new FakeTarget(); doc.querySelector = () => null;
  Object.assign(globalThis, { document:doc, window:win, matchMedia:()=>({matches:true}),
    addEventListener:win.addEventListener.bind(win), innerWidth:390, innerHeight:844 });
  const canvas = new FakeTarget(), camera = new THREE.PerspectiveCamera();
  const world = new THREE.Group();
  const controls = { target:new THREE.Vector3(), enabled:true };
  const walk = createWalk({ camera, controls, world, canvas, groundHeight:()=>0, insidePond:()=>false, stop:()=>{}, ...opts });
  walk.start();
  return {
    canvas, camera, doc, win, walk,
    finish(){ walk.end(); for (const [key, descriptor] of old) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete globalThis[key];
    } },
  };
}
function movedYaw(f, downId, moveId = downId){
  f.canvas.dispatch('pointerdown', { pointerId:downId, pointerType:'touch', clientX:300, clientY:400 });
  f.canvas.dispatch('pointermove', { pointerId:moveId, pointerType:'touch', clientX:330, clientY:400 });
  f.walk.update(0);
}
function angle(a, b){ return a.angleTo(b); }

test('window blur releases a held right-zone touch look pointer', () => {
  const f = fixture();
  try {
    movedYaw(f, 7);
    const before = f.camera.quaternion.clone();
    f.win.dispatch('blur'); // 模拟切后台时无 pointerup / pointercancel
    f.canvas.dispatch('pointerdown', { pointerId:9, pointerType:'touch', clientX:300, clientY:400 });
    f.canvas.dispatch('pointermove', { pointerId:9, pointerType:'touch', clientX:330, clientY:400 });
    f.walk.update(0);
    assert.ok(angle(before, f.camera.quaternion) > 0.01, '新触摸应重新取得右区转向');
  } finally { f.finish(); }
});

test('hidden visibility releases a held right-zone touch look pointer', () => {
  const f = fixture();
  try {
    movedYaw(f, 7);
    const before = f.camera.quaternion.clone();
    f.doc.hidden = true;
    f.doc.dispatch('visibilitychange'); // 模拟切后台时未结束旧 pointer
    f.canvas.dispatch('pointerdown', { pointerId:9, pointerType:'touch', clientX:300, clientY:400 });
    f.canvas.dispatch('pointermove', { pointerId:9, pointerType:'touch', clientX:330, clientY:400 });
    f.walk.update(0);
    assert.ok(angle(before, f.camera.quaternion) > 0.01, '恢复后新触摸应可转向');
  } finally { f.finish(); }
});

test('lostpointercapture releases touch look ownership', () => {
  const f = fixture();
  try {
    movedYaw(f, 7);
    const before = f.camera.quaternion.clone();
    f.canvas.dispatch('lostpointercapture', { pointerId:7, pointerType:'touch' });
    f.canvas.dispatch('pointerdown', { pointerId:9, pointerType:'touch', clientX:300, clientY:400 });
    f.canvas.dispatch('pointermove', { pointerId:9, pointerType:'touch', clientX:330, clientY:400 });
    f.walk.update(0);
    assert.ok(angle(before, f.camera.quaternion) > 0.01, '丢失捕获后应释放旧 lookId');
  } finally { f.finish(); }
});

test('pointercancel ends right-button camera drag', () => {
  const f = fixture();
  try {
    f.canvas.dispatch('pointerdown', { pointerId:4, pointerType:'mouse', button:2 });
    f.canvas.dispatch('pointermove', { pointerId:4, pointerType:'mouse', movementX:24, movementY:0 });
    f.walk.update(0);
    const before = f.camera.quaternion.clone();
    f.canvas.dispatch('pointercancel', { pointerId:4, pointerType:'mouse', button:2 });
    f.canvas.dispatch('pointermove', { pointerId:4, pointerType:'mouse', movementX:24, movementY:0 });
    f.walk.update(0);
    assert.ok(angle(before, f.camera.quaternion) < 1e-8, '取消后鼠标移动不应继续改变视线');
  } finally { f.finish(); }
});

test('lostpointercapture ends right-button camera drag', () => {
  const f = fixture();
  try {
    f.canvas.dispatch('pointerdown', { pointerId:4, pointerType:'mouse', button:2 });
    f.canvas.dispatch('pointermove', { pointerId:4, pointerType:'mouse', movementX:24, movementY:0 });
    f.walk.update(0);
    const before = f.camera.quaternion.clone();
    f.canvas.dispatch('lostpointercapture', { pointerId:4, pointerType:'mouse', button:2 });
    f.canvas.dispatch('pointermove', { pointerId:4, pointerType:'mouse', movementX:24, movementY:0 });
    f.walk.update(0);
    assert.ok(angle(before, f.camera.quaternion) < 1e-8, '失去捕获后鼠标移动不应继续改变视线');
  } finally { f.finish(); }
});

test('right look capture loss leaves the left joystick active', () => {
  const f = fixture();
  try {
    f.canvas.dispatch('pointerdown', { pointerId:1, pointerType:'touch', clientX:100, clientY:400 });
    f.canvas.dispatch('pointermove', { pointerId:1, pointerType:'touch', clientX:100, clientY:370 });
    f.walk.update(0.1);
    const beforeZ = f.camera.position.z;
    f.canvas.dispatch('pointerdown', { pointerId:2, pointerType:'touch', clientX:300, clientY:400 });
    f.canvas.dispatch('lostpointercapture', { pointerId:2, pointerType:'touch' });
    f.canvas.dispatch('pointermove', { pointerId:1, pointerType:'touch', clientX:100, clientY:340 });
    f.walk.update(0.1);
    assert.ok(f.camera.position.z < beforeZ - 0.05, '右区丢捕获不能清除左区移动量');
  } finally { f.finish(); }
});

test('left joystick capture loss leaves the right look active', () => {
  const f = fixture();
  try {
    f.canvas.dispatch('pointerdown', { pointerId:2, pointerType:'touch', clientX:300, clientY:400 });
    f.canvas.dispatch('pointerdown', { pointerId:1, pointerType:'touch', clientX:100, clientY:400 });
    f.canvas.dispatch('lostpointercapture', { pointerId:1, pointerType:'touch' });
    const before = f.camera.quaternion.clone();
    f.canvas.dispatch('pointermove', { pointerId:2, pointerType:'touch', clientX:330, clientY:400 });
    f.walk.update(0);
    assert.ok(angle(before, f.camera.quaternion) > 0.01, '左区丢捕获不能清除右区 lookId');
  } finally { f.finish(); }
});

test('untracked pointercancel does not end active right-button drag', () => {
  const f = fixture();
  try {
    f.canvas.dispatch('pointerdown', { pointerId:4, pointerType:'mouse', button:2 });
    f.canvas.dispatch('pointermove', { pointerId:4, pointerType:'mouse', movementX:24, movementY:0 });
    f.walk.update(0);
    const before = f.camera.quaternion.clone();
    f.canvas.dispatch('pointercancel', { pointerId:99, pointerType:'touch' });
    f.canvas.dispatch('pointermove', { pointerId:4, pointerType:'mouse', movementX:24, movementY:0 });
    f.walk.update(0);
    assert.ok(angle(before, f.camera.quaternion) > 0.01, '无关 pointerId 的取消不能结束右键拖动');
  } finally { f.finish(); }
});

/* ══ 2026-11-29（polish4 · 移动端生命周期）══════════════════════════════════════
   摇杆中途被打断后不得残留位移；?lifecycle=0（lifecycle:false）逐位回旧接线。 */
function joyPush(f, id = 1){
  f.canvas.dispatch('pointerdown', { pointerId:id, pointerType:'touch', clientX:100, clientY:400 });
  f.canvas.dispatch('pointermove', { pointerId:id, pointerType:'touch', clientX:100, clientY:350 });
  f.walk.update(0.1);
}
function drift(f){ const z = f.camera.position.z; f.walk.update(0.1); f.walk.update(0.1); return Math.abs(f.camera.position.z - z); }

test('摇杆中途 pointercancel：不残留位移，新手指可重新起摇杆', () => {
  const f = fixture();
  try {
    joyPush(f);
    f.canvas.dispatch('pointercancel', { pointerId:1, pointerType:'touch' });
    assert.ok(drift(f) < 1e-9, 'cancel 后不应继续走');
    joyPush(f, 5);
    assert.ok(drift(f) > 0.05, '新手指应能重新走');
  } finally { f.finish(); }
});

test('手指拖出画布在别处抬起（窗口收到 pointerup）：摇杆释放', () => {
  const f = fixture();
  try {
    joyPush(f);
    f.win.dispatch('pointerup', { pointerId:1, pointerType:'touch' });
    assert.ok(drift(f) < 1e-9, '窗口 pointerup 应释放摇杆');
  } finally { f.finish(); }
});

test('逃生口 lifecycle:false：窗口 pointerup 不释放摇杆（旧行为，证明开关真的回旧接线）', () => {
  const f = fixture({ lifecycle:false });
  try {
    joyPush(f);
    f.win.dispatch('pointerup', { pointerId:1, pointerType:'touch' });
    assert.ok(drift(f) > 0.05, '旧接线下画布外抬起收不到');
  } finally { f.finish(); }
});

test('pagehide 释放摇杆与按键', () => {
  const f = fixture();
  try {
    joyPush(f);
    f.win.dispatch('pagehide');
    assert.ok(drift(f) < 1e-9);
  } finally { f.finish(); }
});

test('地址栏收放（只改高度几十像素）不打断摇杆；横竖屏旋转释放', () => {
  const f = fixture();
  try {
    joyPush(f);
    globalThis.innerHeight = 844 - 56; f.win.dispatch('resize');
    assert.ok(drift(f) > 0.05, '高度小变不应释放');
    globalThis.innerWidth = 844; globalThis.innerHeight = 390; f.win.dispatch('resize');
    assert.ok(drift(f) < 1e-9, '旋转应释放');
    /* 旋转后按新坐标起摇杆（左半屏判据按新宽度）仍能走、能转头 */
    joyPush(f, 3);
    assert.ok(drift(f) > 0.05, '旋转后应能重新走');
    const q = f.camera.quaternion.clone();
    f.canvas.dispatch('pointerdown', { pointerId:4, pointerType:'touch', clientX:700, clientY:200 });
    f.canvas.dispatch('pointermove', { pointerId:4, pointerType:'touch', clientX:730, clientY:200 });
    f.walk.update(0);
    assert.ok(angle(q, f.camera.quaternion) > 0.01, '旋转后应能转头');
  } finally { f.finish(); }
});

test('逃生口 lifecycle:false：任何 resize 都释放（旧行为）', () => {
  const f = fixture({ lifecycle:false });
  try {
    joyPush(f);
    globalThis.innerHeight = 844 - 56; f.win.dispatch('resize');
    assert.ok(drift(f) < 1e-9);
  } finally { f.finish(); }
});

test('多点触控：第三指被吞、不抢走/看；走的手指 cancel 后看的手指仍在', () => {
  const f = fixture();
  try {
    joyPush(f, 1);
    f.canvas.dispatch('pointerdown', { pointerId:2, pointerType:'touch', clientX:300, clientY:400 });
    const e3 = f.canvas.dispatch('pointerdown', { pointerId:3, pointerType:'touch', clientX:120, clientY:420 });
    assert.ok(e3, '第三指事件已派发');
    f.canvas.dispatch('pointermove', { pointerId:3, pointerType:'touch', clientX:120, clientY:600 });
    f.walk.update(0.1);
    const zBefore = f.camera.position.z; f.walk.update(0.1);
    assert.ok(f.camera.position.z < zBefore, '第三指不应把前进改成后退');
    f.canvas.dispatch('pointercancel', { pointerId:1, pointerType:'touch' });
    assert.ok(drift(f) < 1e-9, '走的手指取消后不残留');
    const q = f.camera.quaternion.clone();
    f.canvas.dispatch('pointermove', { pointerId:2, pointerType:'touch', clientX:340, clientY:400 });
    f.walk.update(0);
    assert.ok(angle(q, f.camera.quaternion) > 0.01, '看的手指仍有效');
  } finally { f.finish(); }
});

test('viewportResetNeeded：方向 / 宽度 / 高度大变才释放，非法尺寸保守释放', () => {
  const P = { w:390, h:844 };
  assert.equal(viewportResetNeeded(P, { w:390, h:788 }), false, '地址栏');
  assert.equal(viewportResetNeeded(P, { w:390, h:844 }), false);
  assert.equal(viewportResetNeeded(P, { w:844, h:390 }), true, '旋转');
  assert.equal(viewportResetNeeded(P, { w:400, h:844 }), true, '宽度变');
  assert.equal(viewportResetNeeded(P, { w:390, h:500 }), true, '软键盘 / 分屏');
  assert.equal(viewportResetNeeded(P, { w:391, h:844 }), false, '亚像素抖动');
  assert.equal(viewportResetNeeded(null, P), true);
  assert.equal(viewportResetNeeded(P, { w:NaN, h:1 }), true);
});

test('parseLifecycleParam：只认 lifecycle=0', () => {
  assert.equal(parseLifecycleParam(''), true);
  assert.equal(parseLifecycleParam('?lifecycle=0'), false);
  assert.equal(parseLifecycleParam('?a=1&lifecycle=0#x'), false);
  assert.equal(parseLifecycleParam('?lifecycle=00'), true);
  assert.equal(parseLifecycleParam('?lifecycle=1'), true);
});

test('createTapTracker：单指点按 / 多指作废 / cancel 清 / 旧接线复刻', () => {
  const ev = (id, x = 0, y = 0, button = 0) => ({ pointerId:id, clientX:x, clientY:y, button });
  const t = createTapTracker(true);
  t.down(ev(1, 10, 10)); assert.deepEqual(t.up(ev(1, 13, 14)), { moved:5 });
  t.down(ev(1)); t.down(ev(2)); assert.equal(t.up(ev(1)), null, '捏合不是点按');
  assert.equal(t.pressed, false);
  t.down(ev(1)); t.cancel(ev(1)); assert.equal(t.pressed, false, 'cancel 清');
  t.down(ev(1)); assert.equal(t.dragging(ev(9)), false, '别的指针不能划水');
  assert.equal(t.dragging(ev(1)), true);
  t.clear(); assert.equal(t.pressed, false, 'blur / 切后台清');
  t.down(ev(1, 0, 0, 2)); assert.equal(t.pressed, false, '右键不记');
  const old = createTapTracker(false);
  old.down(ev(1, 0, 0)); old.down(ev(2, 3, 4)); assert.deepEqual(old.up(ev(1, 3, 4)), { moved:0 }, '旧版后按覆盖先按');
  old.down(ev(1)); old.cancel(ev(1)); old.clear(); assert.equal(old.pressed, true, '旧版 cancel / clear 不理');
  assert.equal(old.dragging(ev(7)), true, '旧版不分指针');
});

// 00d-ctx: WebGL 上下文丢失 / 恢复的协调内核（2026-11-28 · polish3 第 3 批）。纯逻辑、零依赖、node 可测。
//
// 【为什么需要一个协调者】three r184 在 webglcontextrestored 里会重建全部 GL 句柄（initGLContext），
// 有 CPU 源的资源（几何、CanvasTexture、DataTexture、GLB 贴图）下次使用时自动重传；
// **没有 CPU 源、只在 GPU 里画过一次的像素**它不会重画。本项目的这类资源与所有者：
//
//   所有者（模块）           资源                                    恢复动作
//   pmrem      02-scene      PMREM 环境图（ENV_BAKE 缓存的离屏 RT）     释放旧 RT，按快照重烘当前环境（02a restore）
//   shadow     09-lights     阴影深度图（autoUpdate=false，按需重渲）    shadowMap.needsUpdate = true
//   water      05-water      Reflector 镜像 RT（按需刷新，静止 1/3 帧）  失效相机快照 ⇒ 下一帧必刷
//                            折射 RT（每帧 composer 之后渲）             refractReady=false，下一帧渲完再开 uRefractOn
//   post       10-post/11    composer 双缓冲 RT、GTAO/Bloom/深度快照 RT  每帧重画；重新下发像素比与尺寸让 RT 按视口重建
//   canvas     01b 等        CanvasTexture / DataTexture / GLB 贴图      three 从 image 自动重传；这里只清点"源已丢失"的贴图
//
// 丢失期间：preventDefault（不拦浏览器永远不会给回上下文）+ 暂停渲染（仿真照推，不碰 GL）；
// 恢复时按上表顺序逐类调用，每个所有者 try/catch 隔离 —— 一类失败不拖垮其它类，也不进循环报错。
// 多次恢复不增长资源：所有者按名字只能登记一次（重复登记直接抛），恢复动作本身只释放/置标记、不新建常驻对象。
//
// 逃生口 `?ctxrestore=0`：回到 2026-10-30 的旧接线（各模块自己挂 restored 监听），本内核不接管。

export const CTX_OWNER_ORDER = Object.freeze(['pmrem', 'shadow', 'water', 'post', 'canvas']);

/** `?ctxrestore=0` 才关；其余（缺省、=1、拼错）一律开。只认确切参数名。 */
export function ctxRestoreEnabled(search = ''){
  return !/(?:^|[?&])ctxrestore=0(?:[&#]|$)/.test(String(search || ''));
}

/** 读当前页开关（node 里没有 location ⇒ 开）。 */
export function ctxRestoreHere(){
  try { return ctxRestoreEnabled(globalThis.location ? globalThis.location.search : ''); } catch { return true; }
}

const MAX_ERRORS = 10;

export function createCtxRestore({ now = () => Date.now() } = {}){
  const owners = [];
  const st = { lost: 0, restored: 0, spurious: 0, paused: false, lastLostAt: 0, lastRestoredAt: 0,
               errors: [], runs: {}, notes: {} };
  function register(name, { onLost = null, onRestored = null } = {}){
    if (typeof name !== 'string' || !name) throw new Error('ctx owner 需要名字');
    if (owners.some(o => o.name === name)) throw new Error('ctx owner 重复登记：' + name);
    owners.push({ name, onLost, onRestored });
    owners.sort((a, b) => rank(a.name) - rank(b.name));
    st.runs[name] = 0;
  }
  function rank(name){ const i = CTX_OWNER_ORDER.indexOf(name); return i < 0 ? CTX_OWNER_ORDER.length : i; }
  function fail(owner, phase, err){
    st.errors.push({ owner, phase, msg: String(err && err.message || err) });
    if (st.errors.length > MAX_ERRORS) st.errors.shift();
  }
  /** 丢失事件：拦默认行为、暂停。重复丢失（已在暂停中）只拦不计。返回是否新进入暂停。 */
  function lost(ev){
    if (ev && typeof ev.preventDefault === 'function') ev.preventDefault();
    if (st.paused) return false;
    st.paused = true; st.lost++; st.lastLostAt = now();
    for (const o of owners){
      if (!o.onLost) continue;
      try { o.onLost(); } catch (e){ fail(o.name, 'lost', e); }
    }
    return true;
  }
  /** 恢复事件：逐类恢复，再解除暂停。没有先丢失的"恢复"只计 spurious、不动任何资源。 */
  function restored(){
    if (!st.paused){ st.spurious++; return false; }
    for (const o of owners){
      if (!o.onRestored) { st.runs[o.name]++; continue; }
      try {
        const note = o.onRestored();
        if (note !== undefined) st.notes[o.name] = note;
        st.runs[o.name]++;
      } catch (e){ fail(o.name, 'restored', e); }
    }
    st.paused = false; st.restored++; st.lastRestoredAt = now();
    return true;
  }
  return {
    register, lost, restored,
    isPaused: () => st.paused,
    owners: () => owners.map(o => o.name),
    state: () => ({ lost: st.lost, restored: st.restored, spurious: st.spurious, paused: st.paused,
                    lastLostAt: st.lastLostAt, lastRestoredAt: st.lastRestoredAt,
                    owners: owners.map(o => o.name), runs: { ...st.runs },
                    notes: JSON.parse(JSON.stringify(st.notes)), errors: st.errors.slice() }),
  };
}

/** 清点场景里的贴图（canvas 所有者的恢复动作）：three 会从 image 自动重传，
    这里只把"CPU 源已经没了"的贴图数出来 —— 那类恢复后必然是空的，需要人看。
    textures：可迭代的贴图集合（调用方遍历材质收集，去重后传入）。纯函数。 */
export function auditTextures(textures){
  const out = { total: 0, canvas: 0, data: 0, image: 0, compressed: 0, renderTarget: 0, missingSource: 0, missing: [] };
  for (const t of textures){
    if (!t) continue;
    out.total++;
    if (t.isRenderTargetTexture || t.isDepthTexture){ out.renderTarget++; continue; }
    if (t.isCompressedTexture){ out.compressed++; if (!(t.mipmaps && t.mipmaps.length)) miss(t); continue; }
    if (t.isDataTexture || t.isData3DTexture || t.isDataArrayTexture){ out.data++; if (!(t.image && t.image.data)) miss(t); continue; }
    if (t.isCanvasTexture){ out.canvas++; if (!sized(t.image)) miss(t); continue; }
    out.image++;
    if (!sized(t.image)) miss(t);
  }
  return out;
  function sized(img){ return !!img && (img.width | 0) > 0 && (img.height | 0) > 0; }
  function miss(t){ out.missingSource++; if (out.missing.length < 8) out.missing.push(t.name || t.uuid || '?'); }
}

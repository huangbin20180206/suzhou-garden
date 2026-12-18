// 纯 node 跑 16-actors 导演层用的模块解析/加载钩子（node:module register）。
// resolve：把依赖 DOM / WebGL / GLB 的 src 模块换成 probe/_actor-sim/stubs 下的桩，
//   其余（00-config、15a-shared、16a-actor-props）按原样加载。只按**文件名**匹配。
// load：给 src/16-actors.js 与 src/16s-actor-stage.js 的**内存副本**末尾补一行 export（仿真要读内部的 ACTORS/DEFS/VISIT/VISCAR/RITE/visitWeatherOK）。
//   ⚠️ 不改源码文件本身；且只追加「该副本里仍有绑定」的名字（batch40-conditional-extra）：
//   批四十把 VISCAR/RITE/visitWeatherOK 等搬去 16s-actor-stage.js 后，16-actors 只剩 import 绑定 ACTORS/DEFS/seatedDefs/VISIT，
//   无条件追加会 SyntaxError: Export 'VISCAR' is not defined in module —— 所以按源码实测逐个决定，两个模块各追加各自还持有的名字。
const STUB = {
  'vendor.js': 'vendor.mjs',
  '01-materials.js': 'materials.mjs',
  '02-scene.js': 'scene.mjs',
  '05-water.js': 'water.mjs',
  '06e-assets.js': 'assets.mjs',
  '08b-figures.js': 'figures.mjs',
  '09-lights.js': 'lights.mjs',
  '14-props.js': 'props.mjs',
  '15-stable.js': 'stable.mjs',
};
export async function resolve(spec, ctx, next){
  const base = spec.split('?')[0].split('/').pop();
  const fromStub = ctx.parentURL && ctx.parentURL.includes('/_actor-sim/stubs/');
  if (STUB[base] && !fromStub && spec.startsWith('.'))
    return { url: new URL('./stubs/' + STUB[base], import.meta.url).href, shortCircuit: true };
  return next(spec, ctx);
}
// 每个「仿真读内部」的名字 → 追加成 __名字 的导出别名；只有在该内存副本源码里确有绑定（import 绑定或顶层声明）时才追加。
const WANT = [['ACTORS', '__ACTORS'], ['DEFS', '__DEFS'], ['seatedDefs', '__seatedDefs'], ['VISIT', '__VISIT'], ['VISCAR', '__VISCAR'], ['RITE', '__RITE'], ['visitWeatherOK', '__visitWeatherOK']];
// 绑定的三种来源：① import { … } from '…'（多行也认）；② export { … } 转出子句；③ 顶层 const/let/var/function/class 声明。
const hasBinding = (source, name) => {
  const clauses = (source.match(/^(?:import|export)\s*\{[^}]*\}(?:\s*from\s*['"][^'"]+['"])?\s*;?/gm) || []).join('\n');
  return new RegExp('(^|[\\s,{])(?:' + name + ')(?=[\\s,}]|\\s+as\\s)', 'm').test(clauses)
    || new RegExp('(^|\\n)\\s*(?:export\\s+)?(?:const|let|var|function|class)\\s+' + name + '\\b').test(source);
};
export async function load(url, ctx, next){
  const r = await next(url, ctx);
  if (/\/src\/(16-actors|16s-actor-stage)\.js(\?|$)/.test(url)) {
    const src = String(r.source);
    const names = WANT.filter(([n]) => hasBinding(src, n)).map(([n, a]) => n + ' as ' + a);
    return { ...r, source: names.length ? src + '\nexport { ' + names.join(', ') + ' };\n' : src, shortCircuit: true };
  }
  return r;
}

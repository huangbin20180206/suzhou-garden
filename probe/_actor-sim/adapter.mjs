// 适配器：src/16-actors.js（内部状态的导出由 hooks.mjs 的 load 钩子补在内存副本上）。
// 批四十起 VISCAR/RITE/visitWeatherOK 定义在 src/16s-actor-stage.js（其内存副本同样由钩子补 __ 导出），这里从 16s 读；其余仍从 16-actors 读。
export async function load(){
  const config = await import('../../src/00-config.js');
  const props = await import('../../src/16a-actor-props.js');
  const M = await import('../../src/16-actors.js');
  const S = await import('../../src/16s-actor-stage.js');
  return { config, props, ACTORS: M.__ACTORS, defs: [...M.__DEFS, ...M.__seatedDefs()], actorStep: M.actorStep,
           tickActors: M.tickActors, visitWeatherOK: S.__visitWeatherOK, actorVisit: M.actorVisit, VISIT: M.__VISIT, VISCAR: S.__VISCAR, VISIT_PHASES: M.VISIT_PHASES,
           RITE: S.__RITE, VISIT_POLICY: M.VISIT_POLICY };
}

<!-- status: archived · last-verified: 2026-12-17 · owner: Hark -->

# HANDOFF 2026-12-09 · polish14（小白视角）

> 计划书：`research/polish14-viewer-plan.md`。逃生口：`?viewer=0`，全部回退，见 CHANGELOG「polish14」条目。

## 一、一句话版
站在不懂技术的观众角度改了四件事：入口找得到（「游园设置」）、引导看得懂（白话，等开场运镜结束再弹）、园里在演什么看得明白（到访字幕）、离开时有东西带走（题款节气候名、今日所遇）。3D 画面没动。

## 二、改动
| 线 | 文件 | 行数 |
|---|---|---|
| V（看得懂、找得到） | index.html、src/11-loop.js、src/12-env.js、src/13-preload.js | +58 / −7 |
| M（记得住、带得走） | src/11c-ux.js、src/11e-postcard.js | +108 |
| 版本 | sw.js CACHE v61 | — |

`src/16-actors.js` 和 `src/11d-sound.js` 没动，probe/ 下的门禁一行没改。

## 三、验证（本机局部门禁，未跑全量 verify）
check、unit:core 358/358、unit:actor 17/17、actor-replay 10/10（和基线逐帧一致）、guide 21/21、mobile-panel 68/68、
touch-target 21/21、panel-icons 6/6、feedback 14/14、pageerror 18/18、postcard-season、longexposure 6/6、gate-count-sync、smoke 57/57。

## 四、真机验收清单（门禁测不到）
1. V2：开场运镜走完时，以及中途点画面打断时，引导都要在运镜结束后才弹。自动化下不放运镜，所以 guide-guard 测不到这条。
2. V4：开场结束后弹「点一下池水试试」。
3. M2 / M3 / M5：留明信片提示、到访字幕、音景提示。这三项在门禁环境下关掉了。
4. 截图：390×844 窄屏下「游园设置」的排版松紧；明信片题款和「今日所遇」会不会压住画面。本轮没截成，因为预览服务被权限审核拦了。

## 五、注意事项 / 留给下一轮
1. `postcard-season-guard` 每次跑都会改写 `docs/gate-evidence/2026-11-16-seasons-postcard/01-seasons-quad.png` ⇒ 跑完要 `git checkout` 还原，或者改门禁，让它把图写到临时目录。
2. `?viewer=0` 的判断在 11-loop、12-env、13-preload 里各有一份，改一处要同步改另外两处。以后可以收成一个共用函数。
3. 节气按北京日期算，今日所遇按本机日期算，跨时区可能差一天。
4. `probe/serve.mjs` 有时不退出，会一直占着 8935 端口，导致预览起不来 ⇒ 用 PowerShell 的 `Get-CimInstance` 查到 PID 后结束它。
5. actor-replay 是 `node --test` 格式，结论要按 `ℹ pass/fail` 去 grep，筛 `ALL PASS` 会筛空。它已经包含在 unit:core 里。
6. mobile-panel-guard 要求触屏引导文案里写出「方印」，改文案时要保留这个词。

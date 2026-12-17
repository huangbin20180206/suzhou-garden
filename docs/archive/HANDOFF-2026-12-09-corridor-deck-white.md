<!-- status: archived · last-verified: 2026-12-17 · owner: Hark -->

# HANDOFF 2026-12-09 · 游廊地面夜里发白光

> 单点 bug 修复，非批次迭代。CHANGELOG 条目见「2026-12-09 · fix：游廊地面夜里发白光」。

## 一、一句话版
`04-buildings.js` 的游廊地面写了个不存在的材质键 `MAT.paving`，three 兜底成纯白基础材质，夜里变成发光白板。
改成就地按廊段建材质，顺手加了一道静态门禁把这个坑钉死。

## 二、提交
| 文件 | 内容 |
|---|---|
| `src/04-buildings.js` | `makeCorridor` 的 `corridorDeck` 改成按段 clone 贴图 + 设 repeat 的独立材质；补 import |
| `probe/mat-key-guard.mjs`（新增） | 全 src 的 `MAT.<键>` 引用与 01-materials 定义比对 |
| `package.json` | `audit` 串联上新门禁 |
| `CHANGELOG.md` | 本条目 |

`01-materials.js` **没有改** —— 中途加过的 `MAT.paving` 键已撤回，理由：重复贴图的 repeat 必须随廊段尺寸变，共享键做不到。

## 三、验证（局部门禁，未跑全量 verify）
check PASS；unit:core 358/358；lampvol 47/47；season-demo 23/23；smoke 57/57；mat-key-guard 通过（含负例自检）。
预览实测：上元灯夜下廊道已显现青砖纹理，四段 repeat 分别为 1.0 / 3.0 / 4.2 / 6.5。

## 四、留给下一轮
1. **`import-audit` 本来就是红的**（`11c-ux.js 用到 actorVisit 但没 import`）。已用 `git stash` 在改动前的
   代码上复现确认，与本次修复无关。它挂在 `npm run audit` 第一段，会挡住第二段 `mat-key-guard` 的输出 ——
   要么修掉那条缺 import，要么把两者拆成独立 script。
2. **门禁体系没有「材质引用存在性」这一类**。本次补的 `mat-key-guard` 覆盖 `MAT.*`，但同形状的坑还有：
   - `mesh(geo, <任何表达式>)` 传入 undefined 都同样静默变白；
   - `THREE.MeshStandardMaterial({ map: someUndefinedTex })` 也不报错。
   以后可以考虑在 `03-factory.js` 的 `mesh()` 里加一道开发态断言（`import.meta.env` 或 `?strict=1` 下抛错）。
3. 排查方法论：这次的定位路径值得复用 —— **先关掉后处理 → 再关掉全部光源 → 再逐个隐藏加性面片**，
   一路排除到"关什么都没变化"，就能断言问题在材质本身，而不是光照或后期。

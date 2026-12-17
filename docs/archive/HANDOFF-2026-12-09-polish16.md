<!-- status: archived · last-verified: 2026-12-17 · owner: Hark -->

# HANDOFF 2026-12-09 · polish16「带走的东西」

> 批次迭代。立项与任务表见 `research/polish16-plan.md`。基线 `c1b28b3`。
> 主题：明信片能"存下来"了，但还不能"带得走" —— 这一轮把这条链闭掉。

## 一、一句话版

手机点「明信片」原先**毫无反应**（iOS / 微信不支持 `<a download>`），toast 却报"已存为明信片"。
现在按能力分流：能分享文件就 share（直存相册/发微信）→ 复制到剪贴板 → 下载。
另加「分享图」按钮，和「今日所遇满 3 事」时钤的「今日」小印。

## 二、提交

| 文件 | 内容 |
|---|---|
| `src/11e-postcard.js` | `saveCaps()` / `savePostcard()` / `download()` 三条路；`pickSavePath` 与 `shouldStampToday` 纯函数导出；`sharePostcardImage`；「今日」小印绘制 |
| `src/12-env.js` | 分发链加 `data-act="shareimg"` |
| `src/11-loop.js` | `HOOKS.sharePostcardImage` 接线 |
| `index.html` | 「分享图」按钮（放在「四联」之后） |
| `eslint.config.mjs` | 白名单加 `atob` / `btoa` / `ClipboardItem`（真实浏览器内建，非"该 import 却忘了"） |
| `sw.js` | CACHE v61 → v62（`index.html` 是 SHELL 成员） |
| `probe/postcard-take-guard.mjs`（新增） | 11 项：三条存图路径 + 今日小印 + 两个逃生口 |
| `probe/postcard-module-unit.mjs` | +3 条（小印判据 / 坏输入 / 分流优先级） |
| `probe/verify-all.mjs` · `_gate-tags.mjs` · `_static-inventory.mjs` | 登记新门禁（logic / NATIVE） |
| `CHANGELOG.md` / `research/polish16-plan.md` | 本条目与立项文档 |

## 三、验证（局部门禁，未跑全量 verify）

| 门 | 结果 |
|---|---|
| `npm run check` | PASS |
| `npm run audit`（三段） | PASS |
| `npm run unit:core` | 358/358 |
| `npm run unit:light` | 237/237 |
| `npm run unit:actor` | 17/17 |
| `npm test`（smoke） | 57/57 |
| `node probe/postcard-take-guard.mjs` | 11/11（新增） |
| `node probe/postcard-guard.mjs` | 7/7（主印判据未受影响，朱砂重心 x=810/900） |
| `node probe/hint-guard.mjs` | 11/11 |
| `node probe/mobile-panel-guard.mjs` | 1440 档 0/8 行换行，面板宽 1080px |

## 四、几个值得记的判断

### 4.1 集齐规则改成「满 3 事」

原计划想写"今日所遇集齐 → 印章"，盘的时候发现**做不到**：
`logToday` 里雨和雪是 `if (/rain/...) else if (/snow/...)`，同一天只能有其一。
6 种事件的完全集在物理上不存在。用户拍板取「满 3 事」，不做"天时"这类抽象层。

### 4.2 能力判据是 `canShare({files})`，不是 `'share' in navigator`

桌面 Chrome 有 `navigator.share`，但对 files 返回 false。用它分流 → 桌面上弹系统分享面板，
比直接下载体验差得多。单测里专门有一条断言钉死这个坑：

```js
pickSavePath({ canShare: true, canShareFiles: false, canClipboardImg: false }) === 'download'
```

### 4.3 小印必须小、必须在左侧

`postcard-guard` 断言「朱砂重心 x > 画宽 60%」—— 那是给右侧题款之下的主印立的。
小印边长 `px*0.9`（主印约 `px*2.4`），放左上角「今日所遇」列表末尾：语义上贴着它标注的内容，
重心上几乎不动。实测主印重心 810/900 不变。

### 4.4 门禁判据用「理论面积」而不是拍脑袋的数字

第一版把阈值定成 600 个红像素，实测只有 165 ⇒ 假红。算一下：小印边长 = 画高/45 × 0.9，
1280×720 下约 14.4² ≈ 207 像素，还要挖掉「今」「日」两个白字。改成
`(px*0.9)² × 0.5` 做下限（实测 165 > 104），既有牙又不靠猜。

### 4.5 无头 Chromium 自带 `navigator.clipboard`

反向用例（"不能用剪贴板"）必须**显式抹掉**它，不能指望它不存在。
而且 `Navigator.prototype.clipboard` 是只有 getter 的访问器（`descriptor.set === false`），
`navigator.clipboard = {...}` 静默失败 —— 必须 `Object.defineProperty`。

## 五、留给下一轮

1. **`changed-map-unit` 在 `unit:light` 里偶发假红**：它读 `verify-all.mjs` 的源码定位表达式，
   而并行跑的其他单测进程正在临时改写文件 ⇒ 读到中间态。本轮踩到一次，单独跑与重跑都过。
   可以考虑让它先读一次快照、或与改文件的那类单测串行。
2. **`layout-fingerprint` 未重跑**（polish12 挂的第 2 轮）：竹叶 18 → 3 是合批，可能影响基线。
3. **分享链路只在真机验过判据，没在真 iOS 设备上点过**。`canShare({files})` 的行为
   iOS 15+ 与微信内置浏览器有差异，真机验收时重点看这一条。
4. **polish17 候选**：今日所遇的"回看"页面（今天逛了什么、按时间线排），
   或把「分享图」扩展到长曝/四联两条出口（当前只有普通明信片）。

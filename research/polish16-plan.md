# polish16 · 带走的东西（2026-12-09）

> **只跑局部门禁，不跑全量 verify。** 基线 `c1b28b3`。
> 主题：明信片现在能"存下来"，但不能"带得走" —— 手机上存不了、分享的是链接不是画、
> 「今日所遇」记了却没有任何回馈。这一轮把这条链闭掉。

## 0. 现状盘出来的三个缺口

| # | 缺口 | 证据 |
|---|---|---|
| A | **手机存不了图** | `takePostcard()` 走 `<a download>` + `a.click()`。iOS Safari 不支持 download 属性，点了没反应；微信内置浏览器同理。 |
| B | **分享的是链接不是画** | 「复制链接」复制的是 `#hash`（季节/时辰/机位），收链接的人在别的设备打开是同一幅景，但**拿不到图**。 |
| C | **「今日所遇」只记不回馈** | `logToday()` 写 `garden.today.v1`，明信片左上角画 3 行字就完了。用户看不出"我今天经历了什么"。 |

## 1. 边界（本轮**不做**）

| 项 | 为什么 |
|---|---|
| 云端相册 / 账号 | 项目定位是零后端静态站 |
| 朋友圈式社交分享 | 同上，且超出"带走" |
| 集齐全部 6 种 | **不可能**：`logToday` 里雨和雪是 `if / else if` 互斥的，同一天只能有其一 |
| 改 `16-actors.js` | 到访事件已经通过 `actorVisit()` 只读拿到了，不需要动 |

## 2. 任务

### 2.1 遇满 3 事 ⇒ 明信片钤「今日」小印（用户已拍板）

- 判据：`ev.length >= 3`（今日所遇去重后，最多 6 条，取前 3 画在纸上）。
- 位置：**左上角「今日所遇」那一块的末尾**，画一枚 0.9×0.9 的小方印，印文「今日」，朱文（白底红字）。
- **为什么放左侧**：`postcard-guard` 断言「朱砂重心 x > 画宽的 60%」——那是给主印（右侧题款之下）立的。
  小印放左侧既在语义上贴着它标注的内容，又不会把重心拉过去。
- 印面尺寸：主印约 `px*2.4` 见方；小印取 `px*0.9`，红像素约 1000~2000 个。
  单枚小印不足以突破 `seal.n > 100`（主印本来就有），但足以在重心上略微左拉 —— 所以小印要小。

### 2.2 手机存图：`navigator.share` 优先

- 现代移动浏览器（Chrome Android / Safari iOS 15+）支持 `navigator.canShare({ files })`。
  走这条路用户能直接"存到相册 / 发给微信"，比 `a.download` 可靠。
- 判据：先 `canShare`，再 `share`；任何一步抛错（用户取消也算）落回 `a.download`。
- **桌面不能走 share**：桌面上 `navigator.share` 存在但会弹出一个很怪的系统面板，
  体验比直接下载差。判据用**能力检测**而不是 UA 猜测：
  `navigator.canShare && navigator.canShare({ files: [file] })` —— 桌面 Chrome 对 files 返回 false。
- 逃生口 `?download=1` 强制走老路径（门禁用；也方便排查"某个浏览器 share 坏了"）。

### 2.3 分享：加一个「分享图」按钮（位置待量）

- 新按钮 `data-act="shareimg"`：生成明信片 → 能 share 就 share（带图文件），
  不能就**复制图片到剪贴板**（`ClipboardItem`），再不能就落到下载。
- **位置**：放在「四联」之后。风险是挤爆留影行 —— `mobile-panel-guard` 在 1440 档断言
  「没有一行高度 > 56px」（即不换行）。**实现后立刻量**：如果换行，就不加按钮，
  改成「明信片」按钮长按 600ms 出分享（触屏可长按，桌面可右键），并把这条写进 toast 提示。
- 不动现有「复制链接」按钮：`feedback-guard` 断言了它的文案「已复制当前景色链接」。

## 3. 门禁约束（先核过）

- `postcard-guard`：断言朱砂重心 `x > 0.6*宽`、各季节组合都能出片且钤印 ⇒ **小印必须在左侧且要小**。
- `feedback-guard`：断言「已复制当前景色链接」等文案 ⇒ 不动 `copyShareLink` 的文案。
- `mobile-panel-guard`：「留影」行宽屏不许换行 ⇒ 加按钮前先量。
- `panel-icons-guard`：新按钮若带 `data-ic` 图标，必须有配色。
- `hint-guard`（polish15 新增）：会数 localStorage 键 ⇒ 新功能别往 `garden.hint.*` 命名空间写。

## 4. 验收

- 新门禁 `probe/postcard-take-guard.mjs`：桌面环境走 `a.download`、`?download=1` 仍走老路、
  移动模拟（`canShare` 打桩）走 share、三条路都产出合法 PNG。
- 纯函数单测：`shouldStampToday(events)`（≥3 事）与 `pickSavePath(caps)`（能力分流）进 `postcard-module-unit`。
- 局部门禁：check / audit / unit / smoke / postcard-guard / hint-guard。

## 5. 逃生口

| 开关 | 回退 |
|---|---|
| `?download=1` | 强制走 `<a download>`（老路径） |
| `?stamp=0` | 不钤「今日」小印 |
| `?viewer=0` | 整条 M 线（含今日所遇与小印）全部不装 |

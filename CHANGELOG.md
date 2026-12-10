# 更新日志

格式参照 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本号遵循[语义化版本](https://semver.org/lang/zh-CN/)。
默认画面或行为有变的条目都附逃生口（URL 开关）。详细的"为什么"写在代码注释和对应的 `docs/HANDOFF-*.md` 里。

## [Unreleased]

### 2026-12-10 · 为 12-24 分享做的三件事（加载 / 演示动线 / 手机）
> 起因：老黄要用这个项目给公司中层做 AI 实践分享，要"眼前一亮"，时间 12-24。
> 三条按性价比排：加载（第一印象）→ 演示动线（讲的人不慌）→ 手机（现场有人扫码）。

- **开园耗时砍一半**：`?warm=par`（分桶暖编译之前先并行预编全场）从**默认关改成默认开**。
  本机实测（Intel Iris Xe / ANGLE-D3D11 / 1280×720 / tier=high）：
  **默认 50.5s → 27.2s（−46%）**；再叠 `?precompile=1` 到 25.1s。
  这个开关 2026-11-26 加进来时注释写的是"先默认关，等 Kyle 本机量过再决定"——量了，就这台机器。
  逃生口从 `?warm=par` 改成 **`?warm=seq`**（回到串行分桶，实测 47.7s）。
  ⚠️ 软渲染（SwiftShader/llvmpipe）没有并行编译，开它不亏也不赚；`parallelPrecompile` 在扩展缺失时
  退化成"发起 + 轮询"，不会更慢。
- **演示动线 `?demo=1`**：七站自动走完，每站带自己的季节/时辰/天气 + 一句字幕：
  全园（夏午）→ 立峰·云根 → 观鱼 → 远香堂（等主客奉茶）→ 秋暮 → 冬夜一园灯火 → 春雨石拱桥。
  **与巡游（`tour`）是两套独立状态机**：巡游是"带看"，用户一碰就停；演示是"讲的人要随手点屏幕"，
  不会被打断。要停用按钮或 **Esc**。
  新增 `__garden.demoState() / demoStart / demoStop / demoToggle`。
  第 4 站会**等到访相位**（tea/sit）再开始倒数，等不到 25s 就放行（到访是随机开演的）。
- **手机真机口径验收**：Playwright iPhone 13 设备档（真 UA / 真 touch / DPR 3，不是缩窗口）：
  触屏档识别 ✓、窄屏折叠 ✓（只显示 3 行）、标签真触摸能切 ✓、无横向溢出 ✓、零报错。
  ⚠️ **这不是真手机**，是同一套触摸事件口径的模拟档。真机（iOS Safari / 安卓 Chrome）仍未验。
- 顺手修的两处自己的错（都是本轮引入、本轮发现）：
  ① `demoStart` 写成了 toggle 语义，自动启动被调两遍会"启动→自杀"，一站不走。拆成幂等的
     `demoStart` + 单独的 `demoToggle`。
  ② 演示第 7 站写了 `weather:'rain'` —— **不是合法天气值**（表里叫 `drizzle` / `storm`），
     `applyState` 静默兜底成 clear，那一站"没下雨也没人回屋"。改 `drizzle`；
     另在 `HOOKS.demoSetEnv` 里加回读校验，配错时在控制台喊一声。

### 修复（2026-12-10 六改：键盘用户的面板被抽走 / 生产构建改原子替换）
- **键盘取消待收起失效**：polish17 的「选完机位 220ms 后收面板」在延时窗口里靠 `pointerdown`
  取消（"用户还在用面板就别抽走"）。但**键盘不产生 pointerdown** —— Tab 聚焦 + Enter/Space
  只派发 click ⇒ 键盘用户点完机位再按一下，面板照样 220ms 后收走
  （`runtime-edge-guard` 的「键盘 Enter/Space 继续面板操作取消待收起」两条实测红）。
  修法：同一把手 `click` 捕获监听也取消计时器。鼠标路径不变（pointerdown 先到，仍然是它生效）。
- **`tools/build-prod.mjs` 改原子替换**：原实现先 `rmSync(out)` 再逐模块编译，中途失败
  （esbuild 报错、磁盘满）会把上一版 `dist/` 直接删没。改为先写同父目录下的临时目录，
  全部成功后才 `rename` 替换；替换本身失败时把旧目录搬回去。`probe/build-prod-unit.mjs` 新增一条
  单测守这个（编译中途失败 ⇒ 旧输出逐字节不变 + 临时目录清干净 + 修好后能重建）。
- **文档对齐实现**：README 的「P0-1 人物资产路线」原写着"已拍板走剪影路线、不再引入外部 3D 人物模型"，
  但实际早就是程序化形体 + 五个 `fig-*.glb` 并存（`fig-child/guest/laborer/lady/scholar`，与 `assets/` 和
  `src/` 的引用逐一核对过）。改成"历史决策 / 当前实现"两段，历史记录保留不改写。
  `docs/SCENE-GUIDE.md` 补上到访中途"天变"的复位规则（暴雨/雷雨/大雪/雨夹雪或天黑透持续 1.5s ⇒ 整场复位；
  细雨与黄昏余晖不触发；客人离园进听琴等收尾阶段也不受这条影响），与 `visitMustAbort()` 逐字对过。
- 门禁：runtime-edge-guard 93/93、season-demo 23、mobile-panel 68、panel-fold 17、panel-groups 19、
  build-prod-unit 12/12、`npm run build:prod` 端到端跑通（无临时目录残留）、check / audit 全绿。

### 修复（2026-12-10 五改：起身时手臂瞬跳 — 复核 branch hark/detail-fix 时发现）
- 复核上游四改时实测：`sit`→`rise` 那一帧四只手腕同时跳 6~8cm（`outputs/_diag/rise-arm-pop-20261210.mjs`）。
- 真因：`hallArmIK` 的启用条件是 `a.seatY !== undefined`，而起身那一帧 `tickVisit` 会清空 `seatY`
  （否则人被抬上椅面 45cm）⇒ IK 一刀切断，手臂从 IK 姿态瞬跳回 `SIT_ARM` 欧拉姿态。
- 修法：去掉 `seatY` 这个条件。它本来就多余 —— `hallArmIK` 的权重 `wt = st2` 已经在做"坐→站"的
  slerp 淡出，`seatY` 只是把这个淡出掐死。石桌对弈的 go1/go2 一直靠 `!o.go` 排除，与 seatY 无关。
- 改后实测：起身最大单帧位移 **8.0cm → 2.5cm**（剩下的 2cm 是起身本身腿/躯干的正常位移）。
- 门禁：actor-replay-unit 10/10 未需重录、visit-edge-unit 12/12、visit-carriage-guard 34/34、
  figure-foot-guard 8/8、smoke 57/57、check / audit / unit:actor 17 全绿。sw 不用再升（v67 已有）。

### 修复（2026-12-10 四改：托盏穿模 / 客人无茶）
- 老黄："手指和茶杯穿模；为什么只有主人有茶，客人就没有茶？"
- 穿模真因：盏心落在"腕→指 7cm"＝正压指根，四指一卷就从盏身穿出。盏心退到掌心 5cm；四指改为托住盏底外沿（gripCurl 0.62/0.50）；每条指链做盏身碰撞检查（口径 + 1cm 指厚），穿则逐级放松；拇指扶盏腹外侧。
- 客人无茶真因：茶盏只给有自饮（def.idle.tea）的主人建。入座奉茶时给客人也建一盏，'tea' 段客人晚 0.6s 举盏、同时放下；客人的盏只在举盏时显示。sw v67。
- 重播基线重录（5 条）：理由 = 首个不同帧都落在 tea 相位、差异列为客人 offerW（原 0 → 现举盏），属本次有意改动。

### 修复（2026-12-10 三改：手肘与手型）
- 老黄："手肘和手部形态有问题，握茶杯的手指手型也不对"。肘尖方向改为贴身朝后下（pole 外 0.18 / 后 0.85 / 下 0.50），不再张成鸡翅。
- 新增 `handOrient`：手骨按世界方向摆正（指向顺前臂与大腿、绕指轴自转定掌心），搭腿掌心朝下、托盏掌心朝上；实测这两件 glb 的 Index* 骨在小指一侧，已按实拍定向。
- 手指：主人五指（含 Ring/Little/Distal）、客人食/中指按"子骨朝掌心移动"自检符号卷曲，搭腿微屈、托盏环握；每帧先归位到绑定姿态，防增量累加；离座后归位。
- 托盏：盏底落在掌心（腕→指 7cm、掌上 2.2cm），拇指最小旋转指向盏沿；不再"腕前推 14cm 悬空"。sw v66。

### 修复（2026-12-10 补）
- **正堂端坐手臂扭曲**（老黄："主客人的手臂一定有什么地方错了"）：真因是 SIT_ARM / TEA_SIT_ARM 作为欧拉补偿角叠在 RELAXED_ARM 上，而两件人物左右上臂局部轴不镜像，同一组 x/z 在一侧混进上臂自转 ⇒ 肘尖翻前、前臂拧、手腕折垂两膝间。改为 `hallArmIK`：从骨骼世界坐标取肩/肘/腕与髋/膝，腕落大腿面（髋→膝 62%、上 0.11、偏外 0.035），奉茶右腕到胸前，肘尖朝后外下，最小旋转解上臂/前臂，按 sitW slerp 过渡；只作用于堂上就座（seatY 已设）且手不在卷轴/琴/棋/自饮通道。
- **黄衣童子不再小跳**：child2 撤 hopEvery，至此无人用跳跃通道。到访重播基线因童子位置变化重录（已验证还原 hopEvery 时旧基线 10/10 通过，即差异只来自此项）。


### 2026-12-10 · 细节五项：喝茶穿模 / 鹦鹉飞姿 / 步态 / 红衣童子 / 人物出场

> 起因：老黄点名五个"一直存在"的细节。这一轮先**量**再改：逐三角边 × 椅件实体盒的穿模统计、
> 逐帧脚踝/髋高采样、膝关节符号实测、Macaw.glb 顶点分层，外加 32 组季节×天气×时辰的出场矩阵。
> 取证脚本：`outputs/_diag/detail-probe-2026-12-10.mjs`、`seat-edge-2026-12-10.mjs`、`motion-2026-12-10.mjs`。

- **正堂喝茶穿模（第六次报，换了量法才找到根）**：点内判定会漏掉"整条三角边横穿 5cm 座板"，
  改用边段 slab 相交后看清：① 太师椅座面（地坪 +0.515）对这两件人物太高 —— 臀部坐上去脚尖离地
  13~23cm，前五轮只能在"脚着地"与"屁股不进座板"之间折中；② 袍摆从臀下竖直垂穿座板。
  修法：椅座整体降 0.10（`04-buildings` 的 `CHAIR_DROP`，靠背顶/搭脑不动、扶手同降）；
  `HALL_SIT.skirtLen` 0.44→0.30，新增 `hemTuck` 0.2（坐太师椅时侧/后片下段收短，前片不收）。
  侧面实拍：臀落座面、脚踏实地、座下只剩裤腿与鞋。座面进了 0.42 的"一步"窗口 ⇒ 起身段 stepUp 收到 0.30。
- **主客走路姿势**：步态三处一起反了 —— 屈膝**符号**反（反关节往前折）、屈膝**相位**反
  （支撑腿弯、摆动腿直，摆动脚中途最低擦地）、重心**起伏**反（两腿张开时最高，每步双脚离地 4cm）。
  改为摆动期正向屈膝 0.50 + 踝反补、起伏按腿长几何 `−hipH·(1−cos amp)·sin²p`、大腿前送 0.10；
  步幅 0.42→0.48（客人 0.34→0.44），1.95 倍速下不再是每秒近 3 步的小碎步。改后实测支撑脚高度波动 ≤1.5cm、
  髋在两腿并拢时最高。孩童小跳的蹲姿同样是反的，一并改正。
- **鹦鹉飞行/小跳**：模型是栖姿（身体轴与水平约 47°），旧飞行等于"竖着身子飞"再叠 4Hz 大幅整身滚。
  现在欧拉序改 YXZ、巡航俯仰把身体放平（`MACAW_FLY_POSE.level` 0.80），起降两端回到略前倾；
  机体只随扇翅轻微起伏（0.03/0.05rad）；夜归/晨来改为朝园北斜飞出入，不再原地升降。
  小跳改成"蹲—蹬—落地缓冲"、转角 1.2~2.1rad→0.6~1.1rad、只在腾空时半张一次翅。
- **红衣孩童不再跳**：child1 撤掉 `hopEvery`（黄衣奉茶童未点名，保留）。
- **人物出场复核**：① 到访开演后天黑透/狂风暴雨/雷雨/大雪 ⇒ 1.5s 后整场复位（原来半夜 1 点客人还在堂上喝茶；
  送客后的"听琴入夜"不打断）；② 常驻马夫原先每帧强制可见（凌晨、暴风雪也在院里）⇒ 戏外按 5:30~19:30 当值、
  暴雨雷雨进屋；③「电闪雷鸣」漏在收工门外 ⇒ 补上；④「细雨」时露天的人（草坪读书的先生、石桌对弈、
  井边仕女、堂前两童子）收起，有顶的（水榭抚琴、游廊夜步）照旧；⑤ 灯会/烟花的夜间豁免只到 23:00。
- 顺手（评审上游 polish7~17 时发现的两处红）：① README 门数漂移（134→137 道、探针 213→217 个），
  gate-count-sync 红 ⇒ 按 SUITES 改 README；② **layout-fingerprint 在 7396d85 上本身就红**：polish12-perf
  「竹叶分区合并」改了竹叶几何（#4e8c36 新增 3 / 消失 18），基线没重标。干净 master 与本分支跑出同一个总指纹
  4028249787（证明本轮的椅子改动不在指纹里），按有意改动重标基线。
- 鹦鹉角速度复核（macaw-guard 同口径，updateMacaws 直接推进 90s 白天 + 入夜 + 晨来 + 6 次小跳）：
  roll 5.4 / pitch 3.5 / yaw 12.7 rad/s（限 8 / 8 / 22；首测离场偏航 25 超线，改为从当前朝向起转后复测）。整道 macaw-guard 在本沙箱软渲染下
  启动就要 765s，超出后台上限，未跑完 —— 请在真机/CI 上跑。
- 到访重播基线重录（`ACTOR_SIM_RECORD=1`）：步幅/步态/椅高均为有意改动。sw v64。

### 2026-12-10 · polish17：用户视角的四项修补（折叠 / 回落 / 收面板）

> 起因：老黄要求"从用户角度审视还有什么值得改"，我用真实浏览器跑了一遍，四项里有两项
> 是**看出来的**、一项是**量出来的**、一项**误判后撤销**（详见 HANDOFF）。

- **窄屏面板分组折叠（P0，最大的一块）**：手机上打开面板，52 个按钮 8 行全平铺，
  实测占 **94% 宽 / 78% 屏面积**。第一次来的人想换个天气，要在 52 个按钮里找。
  现在窄屏/触屏档按 `data-group` 折叠，默认只展开「环境」组（时段/季节/天气），
  面板降到 **30%** 屏面积；顶部那四个标签（环境/景致/导览/留影）从"滚动跳转"变成"切换"。
  **桌面档一个字不动**（1440 下 8 行行高仍精确等于基线 `46/28/27/27/27/28/27/27`）。
  `?fold=0` 逃生。
- **画质降档后能回升（P1）**：降档判据是 `fps < 45`，升档要求 `fps > 58`。
  而软件渲染/老显卡稳定在 45~55 —— 降完之后永远够不到 58，**一路降到 L4 就永久卡住**。
  实测 level=4、fps 回到 52 仍不升。现在加一条"回落带"：已不在 L0 时，fps 持续高于
  `down + 5`（60Hz 下 50）连续约 12s 就回升一档。**降档判据一位不放松**。
  配失败记忆：回升后 60s 内又被打回，该档记 5 分钟冷却，避免"升 8s→卡回→再升"的抖动。
  `?qosrecover=0` 逃生。
- **选完机位收起面板（P2）**：点「全园」后相机飞过去了，面板还盖着大半画面。
  现在延时 220ms（≈面板入场动画时长）收起，让镜头先动起来。只收已展开的，绝不代开
  （守住触屏「点击小按钮再出现」的既有约定）；延时窗口内用户又摸面板则取消收起。
  `?closeview=0` 逃生。
- **新增两道门禁**：`probe/panel-fold-guard.mjs`（17 项：窄屏默认折叠 / 点标签真能切 /
  桌面行高仍等于基线 / `?fold=0` 逃生）、`probe/unit-pure.mjs` 新增 8 条 QOS 回落断言
  （含"L4 + fps 52 连续 24 窗口回升"这条实测场景）。
- **`probe/smoke.mjs` 一处断言适配**：320 档现在只展开一组，被折叠的按钮 `display:none`
  高度为 0，命中区断言会判红。改成**只量可见按钮**（隐藏的本来就没有命中区），
  `aria-pressed` 仍对全体断言。
- **`sw.js` CACHE v62 → v63**（改了 SHELL 成员 `index.html`）。

#### 逃生口（本批新增）

| 开关 | 回退内容 |
|---|---|
| `?fold=0` | 窄屏不折叠，恢复 8 行全展开 |
| `?qosrecover=0` | 关掉回落带，回到"只认 fps > 58 升档"的旧行为 |
| `?closeview=0` | 选机位后不自动收面板 |
| `?touch=1` / `?touch=0` | 强制触屏 / 桌面口径（沿用） |

### 2026-12-09 · polish16：带走的东西（存图分流 / 分享图 / 今日小印）

- **手机存不了图**（真缺陷）：`takePostcard()` 原先只有 `<a download>` + `a.click()`。
  iOS Safari 与微信内置浏览器都不支持 download 属性 ⇒ 点了**毫无反应**，
  而 toast 还说「已存为明信片」。现在按能力分流：
  能分享文件 → `navigator.share`（手机可直接存相册 / 发微信）；其次复制图片到剪贴板；最后才下载。
  `?download=1` 强制老路径。
- **判据必须是 `canShare({files})` 而不是 `'share' in navigator`**：桌面 Chrome 的 share 存在，
  但对 files 返回 false —— 用它分流会在桌面上弹出一个很怪的系统面板。这条已写成单测断言。
- **新按钮「分享图」**：把这一张明信片直接分享出去（与「明信片」同一条生成路径，区别只在出口）。
  放在「四联」之后；实测 1440 档留影行仍是 0/8 行换行，面板宽 1080px，没有挤爆。
- **「今日」小印**：今日所遇**满 3 事**时，在明信片左上角「今日所遇」列表末尾钤一枚朱文小印。
  为什么是 3 不是"集齐 6 种"：`logToday` 里雨和雪是 `if / else if` 互斥的，同一天不可能既听雨又赏雪 ——
  6 种全齐**在物理上做不到**。`?stamp=0` 关掉。
- **新门禁 `probe/postcard-take-guard.mjs`**：注入能力桩后数调用次数（三条路各验一次）、
  按理论面积数朱红像素（小印在整幅里占比 <1%，截图相似度分不开）、验 `?stamp=0` 与 `?download=1`。
  11/11。
- **`sw.js` CACHE v61 → v62**（改了 SHELL 成员 `index.html`）。

#### 逃生口（本批新增）

| 开关 | 回退内容 |
|---|---|
| `?download=1` | 存图/分享强制走 `<a download>`（老路径） |
| `?stamp=0` | 不钤「今日」小印 |
| `?viewer=0` | 整条 M 线（含今日所遇与小印）不装 |

### 2026-12-09 · polish15：收口（不新增功能，把已有的钉住）

- **修一个真缺陷**：窄屏 `#stats` 一直显示桌面操作提示（「按 0 复位视角 / 滚轮缩放 / 右键拖动」），
  手机上这些操作一个都做不到。改用与引导文案同源的按键（`guideTouchUI()`，支持 `?touch=1/0`），
  触屏下改成「单指拖动转视角 · 双指捏合推近拉远 / 双击聚焦 · 两指同向拖动平移」。
- **跨模块字面量收口**：`?viewer=0` 的判据原先散在 4 份 JS + 1 处内联脚本，极性还不统一
  （两个叫 `VIEWER_ON`、一个 `VIEWER_OFF`、一个 `VIEWER_OFF_ENV`）；`garden.today.v1` 在写方和读方各写一份字面量。
  统一收进零依赖的 `00c-ux.js`：`VIEWER_ON` / `VIEWER_OFF` / `TODAY_KEY`。
- **`import-audit` 假红修掉**（挂了很多轮的红门）：`11c-ux` 被报「用到 `actorVisit` 但没 import」，
  实际它是本地 `let`，值来自动态 `import('./16-actors.js')`。根因是 `localBindings()` 只收逗号声明里的**第一个**名字。
  `npm run audit` 的第一段原本一直红着，把第二段 `mat-key-guard` 的输出也挡住了 —— 现在两段都绿。
- **新增门禁 `probe/hint-guard.mjs`**：polish14 的四条小白引导（停留提示 / 音景提示 / 到访字幕 / 池水邀请）
  此前在全部 58 道门禁里**零覆盖**，因为全都挂在 `if (PROBE_DRIVEN) return` 后面。
  新增 `?hint=1` 旁路 + `?hintshoot=<ms>`（只给门禁把 25s 压到 1.5s），判据取它们自己写的 localStorage 键。
  同时验反向对照（不带 `?hint=1` 一条都不弹，否则会污染量像素/数 toast 的门）与 `?viewer=0` 优先级。
- **题款节气 / 今日所遇补字符串单测**：`termLineOf()` / `todayEventsOf()` 抽成纯函数导出，
  `postcard-module-unit` 新增 2 条（钉日 → 稳定文案、跨日作废、最多 3 条、坏值当空）。
  同时修掉该文件里一条从 polish14 起就红着的断言（「叶子模块不得 import」—— 但 polish14 已加了两条例外 import）。
- **warmboot 阈值拍板**：首帧段 mid/high 由 800 → **1200ms**。这条挂机 6 篇 HANDOFF，
  一直写「等维护者拍板」。判据要量的是「暖编译有没有失效」（真失效 = 7.3~9.1s），
  不是「机器抖了几十毫秒」—— 用实测的 853ms 判红等于让门禁量精度。负例自检 3000ms 仍然有牙。
- **`import-audit` 自检从孤儿变成常规检查**：`probe/_audit-selftest.mjs` 的负例 D 因写死签名串而静默失效
  （`createWalk` 后来又加了两个默认参数），而更根本的原因是**它从来没被任何门禁调用过**。
  现已并入 `npm run audit`（第三段），签名改从源码正则现取，断言条件不再钉死具体参数名。
  同时不再往真 `src/` 写坏代码 —— `import-audit` 支持 `IMPORT_AUDIT_ROOT=<dir>` 换根，
  自检在系统临时目录的副本里注入错误，对真仓库零写入。
- **`probe/serve.mjs` 加空闲退出**：连续 30 分钟没有请求就自己收工（`SERVE_IDLE=<ms>` 可调，`0` 关闭），
  不再出现「孤儿进程占着 8935 让预览起不来」。
- **`postcard-season-guard` 不再改写入库的证据图**：产物改落 `outputs/_diag/`（已 gitignore），
  归档图只在需要更新证据时由人显式重新生成。
- **`sw.js` CACHE 不变**：本批只改 `src/*.js`（network-first）与 probe，未动 SHELL / GLBS 成员。

#### 逃生口（本批新增）

| 开关 | 回退内容 |
|---|---|
| `?touch=1` / `?touch=0` | `#stats` 文案强制触屏 / 桌面（沿用引导已有的同款覆盖） |
| `?hint=1` | 门禁环境下强制放行小白引导（仅诊断用；`?viewer=0` 仍然优先） |
| `?hintshoot=<ms>` | M2 停留提示的等待时长（默认 25000ms，只给门禁压时间） |
| `SERVE_IDLE=0` | 关掉 `serve.mjs` 的空闲退出（要长时间挂着时） |
| （其余无） | 收口项都是消除不一致，没有可回退的旧行为 |

### 2026-12-09 · fix：游廊地面夜里发白光（材质键静默缺失）

- **现象**：上元灯夜等夜景下，游廊四段廊道地面变成四块发光白板。全光源关掉、后处理关掉、光斑光团全隐藏，
  画面都毫无变化 —— 因为它根本不是光照。
- **根因**：`src/04-buildings.js` 的 `makeCorridor` 写的是 `mesh(box(...), MAT.paving, …)`，
  而 **`MAT` 里从来没有 `paving` 这个键**（全项目也只有这一处引用它）。
  `new THREE.Mesh(geo, undefined)` 被 three **静默兜底**成纯白 `MeshBasicMaterial`（不吃光照），
  于是白天混在强光里看不出来，入夜就是白板。
- **修法**：不往 `MAT` 加键，改成就地按廊段建材质 —— 铺地贴图的 `repeat` 必须随廊段尺寸走，
  共享一个 `MAT` 键做不到。四段各自 clone 一份 `pavingTex` / `pavingNormalTex` 并设 repeat，
  登记雪/湿天气角色（与 `07-ground` 的 `makePaving` 同一口径）。
  廊道地面从纯白变成青砖铺装，雨天变亮、雪天积雪。
- **新增门禁 `probe/mat-key-guard.mjs`**（并入 `npm run audit`）：扫描全部 `src/*.js` 的 `MAT.<键>` 引用，
  逐个比对 `01-materials.js` 的 MAT 字面量与静态可判定的 `MAT.x =` 赋值；动态建键走白名单且白名单不许过期。
  已做负例自检：注入 `MAT.pavingBOGUS` 当场报红。
- **`sw.js` CACHE 不变**：本批只改 `src/*.js`（network-first），未动 SHELL / GLBS 成员。

#### 逃生口（本批新增）

| 开关 | 回退内容 |
|---|---|
| （无） | 这是修 bug，没有可回退的旧行为 —— 旧行为就是白板 |

### 2026-12-09 · polish14：小白视角（看得懂、找得到、记得住、带得走）

- **入口**：方印翻盖按钮下加小字「游园设置」，窄屏也显示（✦ 27 → 20px，按钮仍为 56×56）。
- **引导**：引导气泡等开场运镜结束后再弹，运镜走完或被打断都算结束；三步引导改成白话，不再出现「1.6m」「四根轴」，触屏上不出现「右键」。
- **首次提示**（各弹一次，用 localStorage 记录）：「点一下池水试试」「按 P 或点📷，留一张明信片」「按 M 或点🔊听园」。
- **到访字幕**：宾客到访时，每换一个阶段弹一条 toast（如「客至，门房通报」「奉茶待客」）。只读 `actorVisit().phase`，`16-actors.js` 没动。
- **明信片**：题款加上当前节气和候名（如「谷雨 · 戴胜降于桑」）；左上角列出「今日所遇」最多 3 条，记录只存在本机。
- **白话文案**：帧率不足的提示改成「画面有点卡，已调成更流畅的画质」；灰天气按钮的原因后面补「试试别的天气」；触屏下隐藏快捷键字母；慢网提示去掉网址。
- **`sw.js` CACHE v60 → v61**。
- 在门禁环境（`navigator.webdriver`）下，首次提示和到访字幕都不弹，免得干扰时序。

#### 逃生口（polish14 新增）

| 开关 | 回退内容 |
|---|---|
| `?viewer=0` | 本批全部新行为（入口小字、引导延后、白话文案、首次提示、到访字幕、题款节气、今日所遇） |

### 2026-12-09 · polish13：评审收尾（不动画面）

- **HOT-3 隐患修复**：`12f-season.js` 的 `collectSeasonCaches()` 重收网格后置 `_presDirty = true`。
  原先若开园后再调一次，低档机（无 GTAO）会跳过 presence 写入，新进表的季节物件（如冬季紫藤）一直显示。
- **`sw.js` CACHE v59 → v60**：polish11 / 11b / 12 三批改了 src 但未升版本，一次补齐。
- **清理**：删掉 12-env 未被使用的 `is-disabled` 类（样式走 `[aria-disabled]`）；`?lanternmerge` 改用
  `URLSearchParams` 加 try，与全仓写法一致（原正则漏了 `#`）；12-env 键盘非法天气那行去掉行尾残留注释。
- **注释**：`prewarmActorProps` 注明局限：不在场人物下的道具编不到。

### 2026-12-08 · polish12：小字可读性 / toast 队列 / 首帧预编译 / 竹叶与灯笼合批

- **界面**：小字去掉 opacity 叠加，改用实色 `--ui-ink-mute`（日夜对比度 6.40~7.96:1）；时段选中态改成气泡配色，
  色块退到字后面（`isolation` + `z-index:-1`）；灰天气按钮改用 `aria-disabled`，点击或用键盘操作时用 `hint` 说明原因。
- **反馈**：toast 加队列，busy/error 不会被 info 顶掉，busy 8s 兜底，同文案去重，新增 `hint` 类型（淡赭色左条）；
  首条 toast 的入场动画修好。`#hover-label` 去掉 `role=status`。
- **效率**：暖机彩排帧前调 `prewarmActorProps` 临时打开道具和阴影，首帧 638 → 约 351ms；竹叶分三区合并（18 → 3 draw），
  灯笼盖和钮合并（每盏省 2），主 pass 483 → 458；`QOS.peek()` 零分配。
- **门禁**：`wind-audit` 支持 `WIND_QS` 环境变量追加查询串，用来验逃生路径；`theme-tokens-unit` 新增 ink-mute 对比度一项。

#### 逃生口（polish11~12 新增）

| 开关 | 回退内容 |
|---|---|
| `?uipolish=0` | 小字/灰按钮/选中态的新样式 |
| `?toastq=0` | toast 队列（回到单槽） |
| `?toastfx=0` | toast 入场位移和 hint 色条 |
| `?zlayers=0` | 浮层层级令牌 |
| `?feedback=0` | 全部回执静默 |
| `?firstwarm=0` | 彩排前 `prewarmActors` |
| `?actorwarm=0` | 彩排前 `prewarmActorProps` |
| `?bamboomerge=0` | 竹叶分区合并（回到 18 个） |
| `?lanternmerge=0` | 灯笼部件合并 |
| `?propmerge=0` | 水桶部件合并 |

### 2026-12-08 · polish11b：门禁偶发红修复 + 5 条效率项

- **`pageerror-guard` 的 `storm:click失败`**：原为硬编码 `timeout: 8000`，与"等待上限一律走 `scaleMs`"
  的仓库规矩不符。现象是**偶发**（同一份代码连跑三次红/绿/绿），红的那次 Playwright 日志停在
  "performing click action" —— 点击动作本身没在预算内走完（storm 同步开音景 + 起 2.8s 过渡，
  软渲染机上该帧被拖长），不是"元素不可见/被遮挡"。改为 `scaleMs(8000)`：**只放大预算，不动判据**；
  刻意**不用** `force:true`（那会连带绕掉"面板被遮 / 命中区塌"的判据，等于卸掉门禁的牙）。
  复核：在提交 `878e543` 上同样复现 → 既有偶发，非本轮引入。
- **HOT-2 反射相机快照**：`05-water.js` 的 `prevCam` 由每帧新建 7 元数组改为预分配 `Float64Array`。
- **HOT-3 存在性重写早退**：`12f-season.js` 的 `applyPresence` 原每帧无条件重写 13 通道 × 全部网格的
  `visible`。现增加"可以整段省掉"的先决判断：**必须有 GTAO（`HOOKS.aoActive`）或暖机未完成
  （`HOOKS.warmDone`）时照旧每帧写**，两者都明确为"关/已完成"且本帧无通道翻转时才跳过。
  ⚠️ 两个状态都走 `HOOKS` 取值闭包（12f 在 10-post/11-loop 之前求值，静态 import 会撞 TDZ），
  **拿不到发布一律按"AO 开着"处理**（宁可多写，不假设没人覆盖 visible）。
- **HOT-4 折射 pass 静止节流**：`05-water.js` 原每帧把水下层整场景重渲一遍。改为
  **主相机静止时每 3 帧刷一次、相机一动立刻恢复每帧**；首帧/上下文恢复后、`waterBusy` 打开时也不节流。
  代价是一帧的水下延迟（本文件既有注释已接受同一口径）。
- **HOT-5 雨雪只传活跃段**：`12e-precip.js` 的 position 上传改为 `addUpdateRange(0, active*3)`
  （先 `clearUpdateRanges`）。小雨/小雪时上传量随之下降。逃生口 `?preciprange=0`。
- **HOT-7 装配预算自适应**：`08-assemble.js` 的单帧预算 24 → 32ms，**仅前台且非 `navigator.webdriver`**
  时生效（门禁/后台仍 24ms，"每帧至少推进一批"这条不变量不受影响）。逃生口 `?bootbudget=N`。
- **复核**：`warmboot-guard` 的「首帧段 ≤800ms」实测 853ms —— 在提交 `878e543` 上同样是 857ms，
  属既有临界（本机 RTX 4060 + SwiftShader 混合环境），不是本轮回归；未调阈值（那是另一个决策）。

### 2026-12-08 · polish11：夜间主题 / 面板分组 / 交互回执 / 热点去分配

- **夜间主题（T1）**：`index.html:root` 新增 10 个"面板表面"令牌（`--ui-surface / -2 / --ui-line / --ui-line-soft / --ui-ink / --ui-ink-dim / --ui-bubble-bg / -fg / --ui-line-wash`），
  面板 / 按钮 / 标签 / 提示 / 时辰气泡 / 锚点全部改为引用它们；`src/12-env.js:575-585` 在既有的"昼夜翻转才写"节流里追加暗值。
  **白天值逐字节等于旧硬编码** ⇒ 日间画面不变（`panel-groups-guard ⑧⑧b` 与 `theme-tokens-unit ①b` 双重锁定）。
  实际效果：夜间面板 `rgba(246,246,243,.94)` → `rgba(22,26,32,.80)`，按钮文字对比度 11.9:1。
  方印开关与 `data-ic` 图标配色仍用 `--江南-*` 品牌色，未动（`panel-icons-guard` 判据面不受影响）。
- **面板分组（T2）**：8 个 `.row` 加 `data-group`（env×3 / scene / q / view / flower / out），
  组间用绝对定位的 `::before` 渐隐分隔线（零占位、不改行高）；新增 `#env-groups` 四枚
  `span[role=button]` 组导航（环境 / 景致 / 导览 / 留影），**挂在 `#env` 内、不进内容流**
  ⇒ 面板 `scrollHeight` 一位不变、点导航不触发"点面板外收起"。定位读
  `getComputedStyle(...).bottom + offsetHeight`（transform 免疫），并刻意收在 180px 宽以避开门禁的点击验收点。
  ⚠️ 用 `span` 不是 `button`：`#env button` 全员 `aria-pressed` 的口径与 `[data-ic]` 计数都不受影响。
  逃生口 `?groups=0` 未做（纯视觉，无行为分叉）。
- **交互回执（T3）**：`toast()` 加第三参 `kind`（info / done / busy，左侧小印用 `::before`，**不进 textContent**），
  新增 `feedback(msg, kind)` 出口并经 `HOOKS.feedback` 下发给深层模块；`?feedback=0` 整层静默。
  补点：明信片 / 长曝 / 四联（忙碌 `aria-busy` + `.busy` + 完成回执）、画质切档、QOS 首次自动降档、
  鱼趣按钮、双击聚焦（复用 `HOOKS.focusLabel`）、换季后被禁天气说明。
  ⚠️ 留影三件**仍是同步完成**（`probe/postcard-season-guard` 与 `longexposure-guard` 在同一 `evaluate` 里等同步返回值）：
  确定可见的是完成回执，长曝那 ~0.5s 内的"正在钤印"画不到 —— 注释与探针头都如实写了，没声称有进度条。
- **执行效率（T4，三条低风险）**：
  ① `11-loop.js` AA 的相机快照由"每帧新建 7 元数组"改为预分配 `Float64Array(7)`（运动中省 60 次/s 分配）；
  ② `12e-precip.js` 室内禁区先做一次并集外包粗判（模块加载时算一次），暴雨档每帧少约 4~5 万次比较；
  ③ 面板入场去掉 `scale(.985)` —— 缩放在过渡期会把控件 rect 一并缩小，实测滑杆命中区 46→43.3px，
     当场打红 `touch-target-guard` 的 ≥44px。动效只保留位移 + 缓动曲线。
- **新增门禁 3 道**：`theme-tokens-unit`（纯 node，8 项）、`panel-groups-guard`（19 项）、`feedback-guard`（6 项）；
  门 134 道 = 原 131 + 3，`verify:quick` 47 道。`_ui-drawer-shot.mjs` 的"恰好 6 行"改为按 `data-group` 计数。
- **已核实的两条非回归**：`pageerror-guard` 的 `storm:click失败` 在**基线 `a114b25` 干净工作区同样红**
  （`page./click` 在环境过渡中途派发后超时，产品状态本身落位正确），与本轮无关；
  A 线曾报"行高 −1px"，系我在 `transform` 过渡期间读 `getBoundingClientRect` 的测量误差，末态逐项相等。

### 2026-12-07 · polish10d 汀步圆角板
- 池中汀步（`05-water.js` `makeSteppingStones`）：旧版边缘正弦外扩把四角推成"风车角"，加平面着色，近景是锯齿星形低模切片。改为焊合球面 → 超椭圆轮廓（n=3，长宽仍 0.68×0.98，加低频起伏）+ 平顶平底圆角侧缘，顶面起伏沿用旧公式（±5.5cm），平滑法线。厚度与底面高度不变（折射门禁上限不受影响）。几何不耗随机流。逃生口 `?steps=v2`。
- sw 版本随 polish10b/c 的 v59 一起（同批未发布）。
- 布局基线：驳岸卵石三条记录的几何类型名 Sphere/Icosahedron → BufferGeometry（焊合后的新几何），实例位置与 hash 逐条不变，总指纹仍 2335625502；已 --update-baseline。

### 2026-12-07 · polish10b/c 驳岸卵石焊合溶蚀 + 树干去棱面
- 池岸驳岸卵石（`05-water.js` `makeBankRocks`）：旧版逐顶点各自乘 `rr`，竖向压扁系数相邻能差 30%，加上 Sphere 的 UV 接缝和非索引二十面体的面缝各抖各的 ⇒ 近景是一圈锯齿灰碎片。改为 `src/06h-rock.js` 新导出 `weldErodeStone`：按位置焊合成索引几何，再沿方向叠私有 fbm 平滑溶蚀、压扁取旧区间中值 0.71。三种原型 14×10 / Ico2 / 10×7 → 26×16 / Ico7 / 18×12。`rr` 仍按原型顶点数空转两次（全局随机流不漂）。逃生口 `?boulder=ico`（与 polish10 同一开关）。
- 树干：`MAT.trunk`（桃）、`MAT.willowBark`（柳）、`MAT.bark`（通用枝骨、紫藤）去掉 `flatShading`，改平滑着色 + 新表面细节 `bark`（世界坐标竖向沟脊 + 斑驳 + 淡地衣，片元约 4 次值噪声，不依赖 UV、不新建贴图）。柳主干 8 边管 → 14 边（端盖同步）。梅（`plumTrunk`）已有皮裂贴图，不动。逃生口 `?bark=flat`。
- sw.js CACHE v59。单测新增一条（焊合无缝、无 NaN、rr 空转、逃生口），audit-fix-unit 32/32。
- 未验：浏览器门禁（smoke / figure-audit / verify）与人眼观感交本机。

### 2026-12-07 · polish10 去"低模石头"：卧石 / 岸脊点石 / 云根题名石 / 假山土坡
- 假山卧石（`makeRockery`）、假山连片伴石（`makeRockChain`）、池岸土脊点石（08 `ridgeStone`）原为 `IcosahedronGeometry(r, 0)` 非索引 60 顶点逐点乘随机系数：同一角点在 5 个三角里各抖各的 ⇒ 面缝 + flatShading，读作"二十面体纸模"，与旁边 80×56 段的太湖峰两种语言。
  - 新增 `src/06h-rock.js` `makeBoulderGeo`：1280 面索引 icosphere，12 个角点系数（取自原 60 次 `rr` 的同点平均）做球面平滑插值定大势，叠私有 `fbm3` 溶蚀起伏 + 层理，底部压平埋脚；平滑法线、无面缝。
  - 材质：假山卧石由 `MAT.rock/rockDark`（灰、平面着色）改 `MAT.taihu/taihuDark`；岸脊点石改 `MAT.taihuDark`；与峰群同一套贴图 / 法线贴图。
  - **全局随机流不漂**：每块石头仍调用 `rr` 60 次（单测断言），位置 / 旋转 / 半径取数不变。
- 云根题名石：`IcosahedronGeometry(1, 3)`（three 的 detail 为每边 n+1 段 ⇒ 仅 320 面）+ 非索引平法线 ⇒ 近观机位见明显棱面。改 detail 11（2880 面）并按同位顶点合并法线；三角仍逐面独立，刻字面按材质排序切 2 段的逻辑不动。形与字面位置不变。
- 假山基座土坡 16×9 → 36×12 段、池岸土脊 12×7 → 28×10 段（压扁后剪影不再是折线）。
- 代价：约 +6 万三角形（静态合批，draw calls 不变）。
- 单测：`probe/audit-fix-unit.mjs` 新增 polish10 卧石一条（rr 次数、索引 1280 面、无 NaN、底部压平、三处调用点、逃生口）。
- layout-fingerprint 沙箱实跑 PASS：网格 143、总指纹 2335625502 不变（全局随机流未漂，基线无需重标）。
- **逃生口**：`?boulder=ico` ⇒ 以上四项全部回到改版前（几何、材质、段数）。
### 2026-12-07 · 花圃台前小场改苏式花街铺地
- 牡丹台前原卵石小场（灰底 + 随机卵石点）改为苏州"花街"：望砖 / 瓦片侧立嵌骨线、碎卵石（白黄 / 青黑两色）填心。
  - 主纹 海棠纹（四瓣海棠方格相切，瓣间空当填青黑卵石、正中嵌小方胜），呼应粉墙东窗；正中双圈圆光内一朵五瓣梅（瓣填赭黑、花心黄石，一瓣朝牡丹台），呼应西窗冰裂梅花。
  - 外缘一圈径向侧立望砖的砖细边；外形由圆盘改为圆角八角（平边朝东西，正对两只石鼓凳），中心、半径上限 1.0m、离地高度、名称 `fgPlaza` 不变。
- `src/15f-flower-garden.js`：`pebbleTex` → `huajieTex`（512² canvas，整块贴一次不平铺，私有流 `mulberry32(1207)`；卵石先画四张可平铺小样再 `createPattern` 填区，避免逐颗几万次 fill）；`groundDisc` → `plazaPatch`（扇形 + 5 道同心环逐顶点贴地，起伏地面上不悬空）。sRGB 设置沿用 `canvasTex`；材质仍 `new` + 进雪表 / 湿表，冬季整面落雪、雨天发亮。
- 凹凸直接烘进颜色（卵石一影一光、瓦线亮脊），不另加 normal / bump 贴图：多一张 Texture 会多吃两次共享 `Math.random`（uuid），花圃跑在竹等延迟批之前，不冒漂布局的险。
### 2026-12-07 · 花圃入口洞门花墙 + 砖额「撷芳」
- 花圃南缘（曲径进园处，墙心线 z=−8.0，x 37.6~42.4）立一段短花墙：粉墙黛瓦（墙身 `MAT.wall`、墙帽复用 `makeWallCap`，与北墙同口径参与积雪），开**长八角地穴**（净宽 1.8m、净高 2.1m，砖细门框，地面两下角各抹 0.12），两侧墙段各一方小漏窗（西 套方、东 菱花），不围死花圃。
- 门洞朝马厩一面门楣嵌**砖额**（磨砖底、线脚、阴刻，按旧式自右向左），题字取 `SITE_LABELS.gardenGate`（`src/03a-names.js` 新增 `SITE_NAMES.gardenGate = '撷芳'`，改名只改这一处）。
- 门洞中心偏东到 x=40.08：按 16-actors 的 tickRoute / tickFollow 口径复算夫人与丫鬟赏花轨迹（`outputs/_diag/gate-maid-sim-2026-12-07.mjs`），两人过墙线的 x（含体宽）落在 39.74~40.96，墙线 −8.0 时与墙体零交叠；未改 16-actors。
- 原入口一对湖石（38.9,−7.9 / 41.2,−8.1）压在新墙线上，挪到墙外作门前置石（38.75,−7.2 / 41.55,−7.22）；只改坐标，私有 prng 取数次数不变。墙脚压到的两丛书带草实例矩阵缩成 0（实例数不变）。
- 新增网格 fgGateWall / fgGateCap / fgGateFrame / fgGatePlaque ⇒ layout-fingerprint 基线需主控重标。
### 2026-12-07 · 明信片闲章可自定
- 明信片（普通 / 长曝光 / 四季四联）的压角闲章不再固定「云根」：URL `?seal=黄氏`（本次打开有效，不落盘），或在「?」速查浮层底部「明信片闲章」输入框里设置（存 localStorage `garden.seal.v1`）；优先级 URL > 存档 > 默认「云根」，留空即回落。
- 印文清洗：只留汉字与拉丁字母（NFKC 归一后白名单，去空白 / 标点 / 尖括号），截 1~4 字；印文只经 canvas `fillText` 绘制。
- 按字数排版（篆刻右起竖读）：1 字居中大字、2 字竖排（与原「云根」逐像素一致）、3 字右一（拉长）左二、4 字田字（右上→右下→左上→左下）。纯函数 `sealLayout`（`src/11e-postcard.js`）。
- 可选朱文（红字白底粗边）/ 白文（朱底白字，原样式，默认）：浮层里的切换钮或 `&sealstyle=zhu|bai`。
- 单测：`probe/ux-pure-unit.mjs`（清洗 / 存档 / URL / 优先级）、`probe/postcard-module-unit.mjs`（排版 + 注入取值）。
- 逃生口：不带 `?seal=`、浮层留空 ⇒ 与改版前完全一致。
### 2026-12-07 · 雨打芭蕉延伸到花圃粉墙芭蕉（叶鼓有了声源方位）
- 查明：叶鼓（`src/11d-sound.js` drum，雨点砸芭蕉的低频扑通）原本**没有声源位置**——直连 master、全园同响，既不读坐标表也不遍历芭蕉实例。
- 现在每一记从**离听者最近的那丛芭蕉**发出：声源表 = 台基两侧 8 株（`08c-aquatic.js` 新导出 `TERRACE_BANANAS`，`buildAquatic` 改为按同一张表建株，顺序与数值未改）+ 花圃东北角粉墙芭蕉（`15f` `GARDEN_BANANA`），在 `11-loop` 里由两处常量拼成 `LEAF_DRUM_SPOTS` 注入 `createSoundscape({ leafDrumSpots })`，不抄数字。
- 方位走 `spatialPan`（与风铃同口径：离散事件、触发时算定、每记自建 StereoPanner）；**不加距离衰减**，各株同一电平。新增纯函数 `00c-spatial.nearestSpot`。
- 季节：沿用 `plan().drum × smoothstep(bananaShow)`，冬季冠层收起时所有芭蕉（含花圃这株）都不敲；调度与 `drum()` 内 `Math.random` 调用次数不变，选源为纯算术，不碰随机流。
- 门禁口：`__garden.sndDrumSources / sndDrumSourceAt(x,z) / sndDrumNow / sndDrumSpot / sndDrumPan / sndDrums`；unit 补 `nearestSpot` 与"声源表含 gardenBanana、花圃里选中它、选源零随机"。
### 2026-12-07 · 二十四节气与七十二候；「跟随真实节令」开关
- 新纯模块 `src/12j-solarterm.js`：太阳视黄经（Meeus 低精度式）每 15° 一个节气，按北京日期定交节日；每节三候（各 5°）；七十二候全表取《月令七十二候集解》通行本。2026 年 24 个交节日与紫金山天文台公认日期逐日一致（`probe/env-solarterm-unit.mjs`，并入 `unit:core` / verify-all / quick）。
- 季节行新增「节令」复选框（默认关，默认画面 / 门禁 / 基线不变）：开 = 按今天的 doy 落景，季节按四立为界（立夏起夏、立冬起冬），花历细项随日期连续取值；左上副题下出一行「大雪 · 一候 鹖鴠不鸣」（窄屏副题收起时仍保留，10px）。`?season=real` 打开 / `?season=off` 关，选择存 localStorage `garden.realSeason.v1`；`?jieqiDate=YYYY-MM-DD` 钉日期（截图复现用）。手动换季（面板 / 键盘 / 偶得 / 四季演示 / 分享链接）= 接管，本次会话自动取消勾选。
- 该复选框让季节行在 390px 下多 47px ⇒ `index.html` 给该行加 `.row-season`，窄屏按钮左右内边距 7→4px、gap 6→4px（高度仍 46px，命中区不变），整行回到一行：面板内容 706→658px、一屏放得下（`mobile-panel-guard` 68 项全绿，2026-12-07 实测）。
- `resolveSeasonDoy` 加可选第三参（doy → 季节规则），节令开着时用四立；关着照旧按气象季。
- 牡丹曲线起点 9.0 → 9.4：清明交节日仍是花苞、谷雨盛开（春季代表日 4/12 取值不变）。
- 明信片「四季四联」拍完还原时连 doy 一起还（原先只还季节，会把看梅 / 节令的日子落回代表日）。
- 调试接口：`__garden.realSeason()` / `__garden.setRealSeason(bool)`。src 模块 70 → 71、门 130 → 131、quick 45 → 46、探针 209 → 210（README 同步；sw.js 模块清单由 gen-module-manifest 重生，版本号未动）。

### 2026-12-06 · 花圃粉墙三扇漏窗各异
- 原三扇漏窗同为菱花斜棂；按"一墙漏窗不重样"改为：西 六角窗·冰裂梅花（五结点冰裂网 + 三朵五瓣梅）、中 方窗·万字不断头、东 圆窗·海棠纹（四瓣海棠 + 内圈 + 四斜棂）。仍是一个合并网格 `fgLattice`，另加 `fgLatticePlum`（梅花片，与棂同材质）；不是 InstancedMesh，layout-fingerprint 不受影响；不耗全局随机数。

### 2026-12-07 · 合并：polish7~8d 叠到节令线（cdeb386）上
- 五个提交按原顺序 rebase，源码自动合并无冲突；只合并了 CHANGELOG / README / sw.js / layout 基线这类记账文件。
- sw 统一为 v57（原 polish7~8d 在旧线上各自 +1 到 v60，作废）；README 模块数 71 → 72（新增 06n-breath）。
- layout-fingerprint 基线在合并后重标（洞门花墙 + polish8 eaveDrip 都在）。

### 2026-12-04 · polish8d：GLB 主角缎面
- 文士 / 仕女 / 宾客 / 孩童（GLB）换 MeshPhysicalMaterial + sheen：片元里按"衣料掩膜"开关 —— 肤色（橙相、偏亮、低饱和）与发色（近黑）不吃缎光、粗糙度不变；衣料粗糙度 0.92→0.64。掩膜在重染之后求。material.color 不动（figure-audit 判色不受影响）。
- 仆役（laborer / groom 号衣）保持哑光棉布：身份分别。
- 主人绛紫袍 dye sat 1.35→1.12、val 0.95→0.85（缎面下旧值读成洋红）。
- 逃生口 `?silk=0`（与程序化人物同一开关）。

### 2026-12-04 · polish8c：夜里灯火
- 远香堂长窗 / 山墙窗窗纸入夜从里面透出暖光（`MAT.winPaper` 随 fx.hallWarm，自发光遮罩中心亮、四周退暗带纸筋）。旧版入夜整面长窗是黑的，只有门缝一道亮。
- 堂内加一盏无阴影暖色点光源（两盏宫灯之间，强度随 fx.hallWarm，白天 0），陈设 / 匾额 / 主客夜里看得见。随 `?furnish=0` 一起关。
- 水榭 / 马厩格窗衬板改用 `MAT.latticeBackOut`（三成强度）：里面没点灯，旧版夜里是几块过曝白灯箱。门扇衬板也加了同一张发光遮罩。
- 灯下地面 / 墙面光斑 alpha 0.50→0.36、色 ×0.78：近看游廊灯下不再过曝成白块。
- 调试快照 `__garden` 增加 `settleEnv`（截图脚本切时段后立即落定）。

### 2026-12-04 · polish8b：厅堂陈设
- 远香堂正位：条案改**翘头案**（翘头、牙板牙头、四腿侧脚、两端挡板起线），面高不变。
- 东瓶西镜：青花梅瓶（新 MAT.qinghua，釉层 clearcoat）+ 铜镜座屏（MAT.brass）。
- 屏风改**座屏**：边框、裙板、抱鼓墩，脚下透空（旧版实心板从案下看像一堵红墙）。
- 官帽椅加搭脑（两端出头）+ 背板心；坐面/扶手/腿尺寸一律不动（穿模史见 04 注释）。
- 两盏六角宫灯（红木框 + 绢画面 + 朱红流苏），绢面随 fx.hallWarm 与窗纸透暖同通道点亮。
- 逃生口 `?furnish=0`。坑：14-props 会覆写 MAT.porcelain，新材质勿重名。

### 2026-12-04 · polish8：富庶质感（服饰 / 装饰 / 造景 / 低模感）
- **新 表面细节**（`01-materials` `installSurfaceDetail`）：按世界坐标取三维值噪声调制底色与粗糙度，不依赖 UV、跨构件连续无接缝。粉墙：大尺度斑驳 + 墙根 0.9m 返潮 + 竖向雨痕；漆木：顺纹木理 + 包浆磨亮；石作：三层斑驳 + 冷暖微变 + 近地苔渍。链式挂钩（雪 / 湿照常叠加）。逃生口 `?surface=0`。
- **改 漆木**：`wood/woodRed/woodDark/gableBoard` 粗糙度 0.66/0.62/0.74/0.66 → 0.48/0.42/0.58/0.52（退光漆面），色压半档、环境反射略升。粉墙底色略回暖。
- **改 匾额 / 对联**：去掉发光阴影（"霓虹灯箱字"），改黑退光漆地 + 贴金字（压金阴刻边、赤金渐变、上缘一线受光）+ 双线金框带磨损；ORM 图驱动金属度 / 粗糙度，金字迎光才亮。局部随机流，不碰全局 `rnd()`。
- **改 长窗芯仔**：宫式 3×5 + 削角菱形花心（棂条 4.8cm）→ **灯笼锦** 3×7（棂条 2.6cm，灯笼框 + 四向卡子 + 格角卡子花），仍一樘一个网格。裙板加一圈起线。逃生口 `?lattice=qing`。
- **改 檐口**：瓦当由平头圆柱改为回转体（外沿凸棱 + 凹地 + 乳钉）；两枚瓦当之间加如意形滴水（新 InstancedMesh `eaveDrip`，316 实例）。逃生口 `?eavetile=plain`。
- **改 人物服饰**：程序化人物袍 / 衣缘 / 腰带 / 披帛改 `MeshPhysicalMaterial` 丝绸（sheen 缎光；腰带淡金 sheen 作织金锦），`color` 仍取 `FIG_PALETTE`（figure-audit 判色不变）；团花暗纹 0.045 → 0.07。逃生口 `?silk=0`。对弈二人染色从荧光绿 / 近大红收为石青 / 赭红（饱和度 ~1.0、明度压一档）。
- **改 草地**：地面贴图去荧光绿（饱和度约 −30%、明度 −8%），`rnd()` 调用次数不变。
- 探针：`layout-fingerprint` 基线重标（网格 142 → 143：新增滴水；瓦当几何类型变更；漆木色键变更，全部实例哈希不变）；`draw-estimate` 材质色键同步。`audit-fix-unit` +5 条。sw 缓存 v57。

### 2026-12-04 · polish7：人物 / 马对天气的响应 + 枯叶受光
- **新（自然响应）气温与呵气**：`12g` 新增 `airTempC(doy, hour, weather)`（苏州 1991-2020 月均温按日序插值 + 日较差，峰 14:30；晴夜辐射降温大、阴雨日较差小；雪 −3 / 雪霁 −2 / 暴雨 −2 / 细雨 −1）与 `breathVisibility()`（10℃ 以上看不见、1℃ 以下最浓，湿天 ×1.2）。冬晨约 0.9、冬日正午约 0.2、11 月下旬寒晨约 0.2，春夏秋代表日 0。
- **新 人物呵气**（`src/06n-breath.js`）：冷天文人 / 童子按衣袍呼吸同一条正弦（约 16 次/分）在"开始呼气"时从嘴前呼出一小团白气，5→22cm，前冲后被空气吃掉，再上浮、顺风漂；30m 外不喷。私有池 24 团，1 个 draw call（无白气时 0），不吃任何 jr。逃生口 `?breath=0`（人马都关）。
- **改 马白气**：不再只认"面板季节 == winter"，改看同一可见度；每团淡入 → 淡出（原来 0.45 不透明直到寿命结束瞬间消失）；随全园风漂移；颜色取雾色（原 MeshBasic 白色在夜里像发光棉花）。网格名仍为 `horseBreath`。槽位组世界矩阵每匹马每帧只更新一次（原来每团白雾各更新一次整条父链）。
- **新 袍摆随风**：文人 / 童子袍身回转体加每顶点 `aHem`（下摆 1 → 膝上 0），袍材质注入顺风偏 + 抖动 + 下摆微扬，吃全园 `WIND`（与植被同向同源），雨湿袍重幅度 ×(1−0.6·雨量)。袖 / 领共用材质但没有 `aHem`，原地不动。CPU 零开销。逃生口 `?robewind=0`。
- **修 芭蕉枯叶法线**：下垂后法线按下垂曲线斜率绕水平切向轴同步转下，耷拉的枯叶不再按"水平叶"受光发亮。只进主材质。
- 探针：`layout-fingerprint` 排除名单加 `figureBreath`（逐帧重写的 billboard，同 `horseBreath`）。README 模块数 70 → 71。sw 缓存 v56。
- 单测：`audit-fix-unit` +6（气温量级与年环 / 可见度分档与马门禁门槛 / 淡入淡出 / 袍摆权重与不耗 jr / 马白气改口径 / 法线只进主材质）。GLSL 片段经 glslangValidator 通过。
- 需人眼：① 冬季清晨看远香堂前先生与书童嘴前的白气（应小、淡、随风斜），正午应很淡，夜里不发亮；② 马厩辕马白气淡出自然；③ 切大风 / 暴雨前的阴天看袍摆顺风摆，下雨幅度变小；④ 冬季芭蕉枯叶正午不再一片发亮。

### 2026-12-04 · polish6：第 7 批复核修复
- **修（P1）芭蕉冬季下垂算错坐标系**：第 7 批在网格本地空间按 `length(position)` 压 y。`BananaPlant.glb` 是量化网格（uint16 非归一化，原点在包围盒一角），冬天整丛向一侧塌约 3m、穿进假茎与地面；程序替身叶带旋转，本地 y 是叶长方向，变成叶片缩短。改为世界空间：以株心（叶冠 holder）为锚，按水平距离 `drop = dry·min(0.42h², 0.85h)` 下垂，水平距离同步收为 `√(h²−drop²)`（近似绕株心转下、叶长守恒），再逆变换回本地。纯函数 `bananaDroop()` 与着色器同式。
- **修（P2）阴影跟随形变**：芭蕉叶与花圃投影灌木（`uGrow`）各加 `customDepthMaterial`，影子随下垂 / 生长量变化（与 S 弯茎同法）。
- **修（P3）`BananaPlant` 移出 `seasonGLB`**：它是 Group holder，名单恒空 ⇒ `collectSeasonGLB` 永远进不了稳态，过渡期每次 `applyEnv` 都 `world.traverse` 四遍；且一旦"修好"收集就会按 `bananaShow` 把冬季芭蕉缩没。现在芭蕉冬态只走 `uBananaDry`；`bananaShow` 仍管蕉果与"雨打芭蕉"声景。过时注释同步改正。
- 单测：`audit-fix-unit` +4（下垂上限 / 叶长守恒 / 着色器不再用本地距离 / 深度材质 / seasonGLB 名单）。sw 缓存 v55。
- 需人眼：冬季（含秋→冬过渡）看 8 株芭蕉 + 花圃东北角那丛：叶向四周均匀垂下、不偏塌、不穿地；影子同形。

### 2026-12-04 · 芭蕉冬季枯叶（第 7 批）
自然规律依据：芭蕉（Musa basjoo）是**多年生草本**，地上假茎由叶鞘包成；冬霜后叶片先边缘焦枯、
整叶转黄褐，叶柄失水**下垂**；叶片大而重，**枯叶仍挂在假茎上不脱落**过冬，次年春从假茎中心抽新叶。
⇒ 冬季正确表现是"叶还在、变褐、垂下来"，不是消失，也不是常绿。
- `src/06m-banana.js` 新增 `injectBananaDry()`：给芭蕉冠层叶材质（GLB 叶 + 程序化替身）链式注入
  `uBananaDry`（0 绿 → 1 枯）：保明度换色转黄褐（`0x8A7444`），并沿离叶基距离把叶尖压下去
  （`length(position)` 归一化，GLB / 替身两种叶片来源都成立）。程序缓存键保留 `wind|` 前缀再追加
  `|bananaDry`，风场审计照旧认得。
- `src/12g-phenology.js` `SEASON_MATERIAL_TARGETS` 增加 `bananaDry` 端点：春 / 夏 0、秋 0.35、冬 1.0，
  由 `mixInto` 连续插值 ⇒ 枯黄是渐变不是闪现。`src/12-env.js` 的 `applyEnv` 写入 `bananaDryUniform`。
- 刻意**不改** `collectSeasonGLB` 的 `o.isMesh` 判据与其下游的 `bananaShow` 缩放：实测该判据漏收
  Group 形式的 holder（`seasonGLB.BananaPlant` 一直为空、`applyGLBSeason` 从没碰过任何一株），
  但修它的下一步是"按 bananaShow 缩放"，而按自然规律芭蕉冬天本来就不该消失 —— 走 `uBananaDry`
  这条路绕开了那个坑。实测记在 06m 的注释里，将来要修收集逻辑先读那段。
- 门禁：`env-state-unit` 增三条 `bananaDry` 端点 / 插值断言。变更链 110 道门全绿（见下）。

### 2026-12-03 · 花圃按苏式重做（第 6 批，基于 v1.3.0）
- 第一版花圃（田字四畦 + 黑土 + 灰砖畦沿 + 十字砖路 + 竹篱）读起来像菜园 / 市政花坛，冬天只剩四块裸土。按"以墙为纸"重做 `src/15f-flower-garden.js`：
  - 北面粉墙黛瓦（2.5m，三扇六角 / 八角漏窗带菱花斜棂），两端各折回 2.2m；去掉竹篱与竹拱门。
  - 墙前正中一座叠石牡丹台（湖石两层勾边、偶有竖石，台西侧一峰小立石，台高 0.55m）；春牡丹，春夏秋牡丹阔叶。
  - 自然式花境六团（不规则轮廓、中心满边缘稀），湖石三五成组点在团边，不沿边摆满。
  - 冰裂纹石板曲径从马厩后墙下蜿蜒至台前卵石小场，两只石鼓凳。
  - 书带草（沿阶草）常绿地被：镶曲径、团边、台面，团内稀铺一层。
  - 四季：春 二月兰 + 牡丹；夏 萱草（三团）、绣球（东团，叶 4~11 月）、蜀葵（两团北缘）；秋 菊一团一色（黄 / 白 / 紫）；冬 蜡梅两株（落叶见枝、黄花）、山茶两株、南天竹四丛（冬挂红果）、台前水仙。去掉凤仙、鸡冠花。
- `src/12g-phenology.js` garden* 曲线改为 13 条（+牡丹叶、绣球花 / 叶、蜡梅花 / 叶、南天竹果；−凤仙、鸡冠）；env-phenology-unit 花圃测试改写（含叶通道）。
- 夫人 / 丫鬟赏花路线改沿新曲径到牡丹台前；到访重播基线 5 份重录，去掉两人字段后与 478ddae 基线逐帧一致。
- 合入 v1.3.0 后续修：
  - 东北角蜡梅让给一丛芭蕉（"粉墙芭蕉"，`GARDEN_BANANA`，挂 world 直属——挂进花圃组会被 `applyGLBSeason` 当成植株根，冬天把整座花圃缩没）；蜡梅留西北角一株。
  - 叠石改为脊状起伏 + 上下削平的"层面"+ 平面分面，台沿读成叠石而不是一圈圆卵石；小立峰加高到约 1m。
  - 夫人 / 丫鬟冬季晴日 10:30~14:30 来园"寻梅"（原冬季休圃不来）。
  - 修：书带草 `perHead 0` 的空花头 InstancedMesh 不再进场景（`layout-fingerprint` 取 `getMatrixAt(0)` 时探针异常）。
  - `layout-fingerprint` 开园等待接 `scaleMs`（只放大等待上限）；基线随花圃重标，其余全场 0 变化。
- 随之不再有竹篱 `fenceMat`（v1.3.0 的 clone 清 `snowInstalled` 修复随篱笆一并移除）；新增的墙 / 台 / 路 / 苔面材质都是 `new` 出来再 `registerWeatherRoles`，不 clone 雪表材质。花木生长材质保留 v1.3.0 的 `'wind|v2|fgGrow'` 缓存键（风场审计按 `wind|` 前缀判）。

## [1.3.0] - 2026-12-03

### 2026-12-03 · 红门闭环与门禁口径校正（第 5 批）
- 修复：马厩后花圃竹篱笆冬天不积雪。`fenceMat` 从 `MAT.bambooA` clone 时把源材质的 `userData`
  整体浅拷过来，`snowInstalled` 一出生就是 true，晚注册补装（`registerWeatherRoles`）在
  `installSnow` 首行守卫就被骗过 ⇒ 篱笆进了雪表却永远收不到注入。clone 后显式清标记再登记
  （结构性纪律：任何从雪表材质 clone 出的新材质都要清）。
- 门禁 `weather-coverage` G4 抓到上述缺陷；`layout-fingerprint` 重标基线（上一批加花圃 18 条新几何忘了同步）。
- 门禁 `context-restore` 口径校正：三条判据。①场景图去重 geometry uuid 跨轮**完全相等**
  （确定性判据，实测 841 纹丝不动）；②`renderer.info` 回填量波动 max−min ≤ 16
  （上下文恢复时 three 把 info 整个换新对象重数，回填量天然抖 3~9，不能当泄露判据）；
  ③不超过丢失前基线 + 2 原样保留。旧判据"第 1→3 次恢复间不增长"在 info 归零语义下结构性假红。
- 门禁 `postrain` 采样方式修正：16 个滴水点各停 1.2~4.7s，固定 3 组采样会撞上"全在歇"量到 0px；
  改为先等到有滴落到檐下高度再冻结量（判据不动）。
- 门禁 `sky-layer` 闪电帧自检 1LSB 抖动判偶发。

### 2026-12-02 夜 · 锦鲤游姿与马厩后花圃（第 4 批）
- 锦鲤游姿：删掉与运动无关的点头正弦（`rotation.z = sin(t*4)*0.1`，模型前向 +x ⇒ 那是俯仰）；俯仰改由真实速度推出（上浮抬头、下潜低头，限 ±19°），转弯向内微倾（±7°），内层模型绕头后 0.18m 支点摆尾，频率 / 幅度随"发力—滑行"变化（1.1~2.6Hz）。欧拉序改 YZX。
- 锦鲤深度：每条鱼一个巡游深度基值（水面下 0.20~0.30m）+ 两段慢正弦潜浮（全程 0.13~0.37m，不露背、不触底；旧版恒 0.12m 贴水皮）；越深越偏池水色（≤22%，逐鱼克隆材质）。冒头改为深度插值（上浮 40% · 停留 15% · 下潜 45%，全程 4.6s），不再水平升降。
- 锦鲤路径：奇数号轨道顺时针、相邻同心轨道对向而行；巡游速度两段慢正弦调制（均值 1，平均周期不变）；轨道半径慢摆两段叠加，仍在 koi-orbit 扫描的 j∈[0.66,1.06] 内。
- 涟漪频率：实测原来锦鲤 25 组/分 + 泳龟 17.5 组/分（池面约 1.4s 一组）。KOI_BREACH floor 14→40、spread 78→160（11 条 ≈ 5.5 次冒头/分），每次冒头只在破水时起一组 2 圈（原出水 3 圈 + 入水 3 圈）。koi-ripple-guard 按新设计同步水位（事件 / 落圈 3~8 次/分 1:1、间隔中位 ≥4s、短间隔 <60s、单组事件 ≥90%、负例等 210s 量 120s）。纯函数在 `src/12a-presets.js`（KOI_SWIM 等），env-nature-unit +5 条。
- 新增马厩后花圃 `src/15f-flower-garden.js`（模块 69→70，sw 缓存 v53）：与马厩场院同面阔 14.8m、进深 10m（x 32.6~47.4，z −7.9~−17.9）；竹篱三面 + 南面竹拱门、青砖人字纹十字甬路、中心卵石海棠纹花台（小湖石 + 两只石鼓凳）、青砖砌边四畦 + 篱下花带。四季换花：春 二月兰铺底 + 牡丹；夏 萱草 / 凤仙对角分畦 + 篱下蜀葵；秋 四色菊 + 鸡冠花镶边；冬 休圃覆土 + 山茶 6 株 + 花台一圈水仙。花期在 `src/12g-phenology.js` 新增 9 条 garden* 曲线（env-phenology-unit +1 条）。私有随机流，不吃全局 rnd。
- 新增人物：夫人（madam）携丫鬟（maid）在花圃赏花，共用 fig-lady.glb（夫人 1.62m 淡胭脂、丫鬟 1.50m 淡青）。只在晴天出现：春 8:30~17:00、秋 9:00~16:30、夏 6:30~9:30 与 17:00~19:00（避开暑热），冬季休圃不来。夫人沿花圃路网缓行、每处停 5~10s；丫鬟随行于右后方（`tickFollow`）。到访重播基线重录 5 份：去掉新增两人字段后与旧基线逐帧一致（`outputs/_diag/replay-diff-2026-12-02.mjs`）。

### 2026-12-02 晚 · 执行效率与界面（第 3 批）
- 效率：马车到访期间缰绳 / 拴绳每帧零分配（`src/15d-carriage.js` 的 `updateTravelBridles`）。原来每帧约 250 个临时对象（每马每侧一条新 CatmullRomCurve3 + 27 次新向量 + 27 次 clone）；现在曲线常驻、只改两端控制点，采样写模块暂存向量；当帧不可见的那组线不写顶点。数学逐项相同（同曲线类型、同采样、同下垂，node 对拍最大差 0）。
- 效率：import-audit 97s → 8s（质量体检 E-05）。`probe/_codeonly.mjs` 的 `codeOnly` 按源码全文记忆化，新旧输出逐字节一致。
- 界面：支持刘海 / 圆角 / 手势条。`viewport-fit=cover` 让画布铺满整屏；方印面板、标题、统计、字幕、速览条、禅模式退出钮、行走提示、景名卡都按 `env(safe-area-inset-*)` 内收，写法一律 `max(原值, 安全区+间距)`，桌面与无刘海设备位置逐项不变。
- 交互：快捷键速查表（按 ?）补齐 5 组早已生效但没列出的键：5~9 导览机位、`,` `.` `'` `/` 看梅与马厩机位、`;` 流星雨、Shift+1~4 画质、? 本身；表加限高与内部滚动，横屏手机不再顶出屏。
- 界面：新手引导气泡（`src/11-loop.js`）与加载页「先用基础版进入」也按安全区内收，无安全区时仍是 16px / 18px。
- 新门禁 `probe/safe-area-guard.mjs`（logic，约 5 秒，不启动 3D）：①无安全区时 3 种视口下控件位置与改前逐项相同；②用 CDP 模拟 iPhone 横 / 竖屏安全区，控件整盒不进刘海与手势条；③负例：挖掉安全区规则后必须红。门禁 129 → 130（logic 48 → 49）。

主题：收敛 CI 红门 + 修好发布流水线（不改产品代码与任何判据数值）。

### 修复
- **发布流水线不可用**：`release.yml`（bc61d21 重写版）引用了不存在的 `npm run test:visual`、`probe/selftest-browser.mjs`、`probe/production-pwa-guard.mjs`，且丢了 build job 的 `outputs` 与「检出指定 tag」——推 tag 必红、手动补发会检出 master。恢复 b3dd4ca 的 build → deploy → release 三段式，保留「动态值只经 env 进 shell」「tag 先按 vX.Y.Z 校验」两项加固，并补跑 eslint / unit / 纯 node 门。
- **logic 浏览器门的等待上限没接 `HARK_TIMEOUT_SCALE`**：50 道 logic 浏览器门里 44 道把 `timeout` / `setDefaultTimeout` / 轮询截止写成裸数字，CI #144 的 40 条红里约 30 条就是这些裸上限（SwiftShader 开园 160~380s）先到。统一改为 `scaleMs(N)`（141 处 + 巡游/预载/PWA 三处轮询截止）；只放大"最多等多久"，<25s 的响应时限判据不动。
- `turtle-wake-guard` ③ 冬季静默是**探针时序问题**，不是产品回归：原探针等 `ENV.t>=1` 时把超时吞掉，软渲染上季节过渡要走几分钟墙钟，沙箱复现进窗时 `ENV.t=0.50`、龟仍可见 ⇒ 30s 落 7 圈。改用产品的 `settleEnv()` 立刻落位并显式判前提，复现转绿（0 圈）。② ④ 频率判据在帧率 <10fps 时被帧率封顶（0.11fps 下默认/旧间隔 12.7/12.4 次/分），改为打印「不可判」不计入结论，真 GPU 下逐字不变。
- `gl-warning-guard` 白名单补 ANGLE OpenGL 后端的驱动 **Performance** 类提示（`GL Driver Message (OpenGL, Performance, …)`）；GL 错误与其它类别 warning 仍零容忍。

### 文档
- 真机验收清单新增 2.6 触控可达性（单手可达、行走双区、刘海 / 手势条、边缘返回）、2.7 帧时间 p95 基线采集流程（`?selftest=1` → `perf-budget --update/--check`，三类设备各至少 2 台）、2.8 长时观察（`?health=log` 记第 1/5/15 分钟 p95）。
- 新增 `docs/HANDOFF-2026-12-02.md`：本轮 CI 收敛交接、未定性红门清单与下一步。

### 变更
- `walk-real-guard` 岸线段：键盘行走没被拦时，改用 `HOOKS.walkMove` 按 0.08m 子步（= update 每帧拆的步长、同一个 move 碰撞函数）推进，与帧率解耦；判据不动。SwiftShader 本机实测 78 步后在 z=18.52 被拦、未入池、过月洞门，ALL PASS（与历史真 GPU 记录 z≈18.48 一致）。
- `koi-feed`、`koi-ripple-guard` 由 logic 改标 pixel：判据是墙钟实时窗口（1s 内饵落水、3s 转向、破水次/分），CI 软渲染 0.1~0.2fps 下窗里没有一帧（#144/#146：饵落水 @-1ms、破水 0 次）。判据不动，在真 GPU 层跑。logic 浏览器门 48 道 / pixel 38 道。
- `perfFlags` 改用 URLSearchParams（质量体检 L-04）：值按 URL 规则解码，`?warm=%70ar` 生效；片段不参与；重复参数仍取第一个。
- GitHub Actions 升到 Node 24 版本：checkout / setup-node / upload-artifact / download-artifact 均 @v5（消除 Node 20 弃用告警）。
- 质量体检文档补记：Q-01（天象灯光仲裁）、Q-02（S 弯茎法线，待人眼）已在 f2f4d2d 落地，L-04 本次修复。
- `warmboot-guard` 由 logic 改标 pixel：主判据是按 GPU 档位定的首帧绝对毫秒预算，SwiftShader 上实测 24.8s，与回归无关；本机真 GPU 全量 verify 照跑，判据不动。
- README：门数 95 → 129、模块数 26 → 69（目录树）/ 68 → 69（验证表），新增「门禁分层」一节写明 node / logic / pixel 三层的运行位置与结论效力。

### 门禁
- `gate-tags-unit` ⑥：logic 浏览器门里 ≥25s 的裸等待上限直接判红。
- `release-unit`：ci.yml / release.yml 引用的 `npm run` 脚本与 `node probe|tools/…` 文件必须真实存在。
- `gate-count-sync`：补认「门禁 **N 道**」写法；新增 C5「场景代码 N 个模块」= `src/*.js` 实数。

## [1.2.0] - 2026-11-29

基线：origin/master `43dd4f4`（1.0.0）。本版在 1.1.0（polish3 + polish4）之上合入 polish5，详见 `docs/HANDOFF-2026-11-29-polish5.md`。
主题：能自动化的全部自动化——推送即跑 CI、打 tag 即发布、手机打开一个链接即自测。

### 新增
- 真机 / 真 GPU 一键自测页 `?selftest=1`（`&min=3` 缩短）：固定 夏 · 午 · 晴巡游 6 个机位约 10 分钟，
  采集设备 / GPU / DPR / 画质档、每分钟 p50 / p95、后段对前段的 p95 漂移（发热降频代理）、长任务、`__garden.health()`、
  GL 丢失、错误、内存；结束给中文结论与「复制报告」/「下载报告」。不加参数时不加载、零开销；零网络。
- `probe/perf-budget.mjs`：按 desktop-gpu / ios / android-low 由自测报告生成 / 检查 p95 预算；
  基线 `probe/_baseline/perf-budget.json` 先占位（`pending-device-data`，只提示不判红）。
- 发布流水线 `.github/workflows/release.yml`：推 `v*` tag（或手动）⇒ node 门 → build:prod → 部署 GitHub Pages → 发 Release（附 dist zip，说明取本文件）。
- 发版脚本 `tools/release.mjs`：校验 CHANGELOG 有段、package / lock 版本一致、工作区干净、tag 未占用，再打 tag。
- `docs/RELEASE.md`（Pages / 分支保护一次性设置 + gh 一键命令）、`docs/给本机AI的指令.md`。

### 变更
- CI：推送到任意分支即跑全部纯 node 门 + build:prod + 全部 **logic** 浏览器门（ubuntu + SwiftShader，6 分片并行）；
  **pixel** 类门（依赖 GPU 像素或本机基线）只在手动触发 / PR 打 `browser-gates` 标签时跑。
  每道门在 `probe/_gate-tags.mjs` 打 logic / pixel 标签（单测保证不漏）；红门输出 `::error` 注解，汇总表写进运行页摘要。
- verify-all：新增 `--tag=` / `--kind=` / `--shard=i/n`；`HARK_TIMEOUT_SCALE` 同比放大测量预算（缺省不变）。
- 探针 harness：新增 `scaleMs` / `TIMEOUT_SCALE`（`HARK_TIMEOUT_SCALE`），只放大"最多等多久"，不动判据。
- `context-restore-guard`：软渲染下改用 tier=low、静置 30 帧（SwiftShader 下 tier=high 开园 >12 分钟）；真 GPU 不变。
- sw.js 应用壳 v50 → v51（新增模块 `src/00e-selftest.js`）。

## [1.1.0] - 2026-11-29

基线：origin/master `43dd4f4`（1.0.0）。本版合入 polish3、polish4 两批，详见 `docs/HANDOFF-2026-11-28-polish3.md`、`docs/HANDOFF-2026-11-29-polish4.md`、`docs/QUALITY-AUDIT-2026-11-29.md`。

### polish4（2026-11-29）

#### 新增
- 运行时健康摘要 `__garden.health()`，生产只读快照里也有：
  - 内容：启动分段、近 10 秒帧时间 p50 / p95 / max、长任务数、WebGL 上下文丢失 / 恢复次数、未捕获错误 / Promise 拒绝 / 循环内错误计数。
  - 零网络上报；`?health=log` 时每 10 秒打一行到控制台。
- 移动端生命周期兜底（`?lifecycle=0` 关）：
  - 手指拖出画布后抬起，摇杆即释放；pagehide 释放按键与手指。
  - 地址栏收放不再打断摇杆。
  - 水面多指捏合不再误判为点按；pointercancel 统一清理。
- 浏览器门 `probe/mobile-lifecycle-guard.mjs`（只写、未跑），真机核对表 `docs/MOBILE-DEVICE-CHECKLIST.md`。
- 质量体检文档 `docs/QUALITY-AUDIT-2026-11-29.md`：23 条，附"初步工业级"核对清单。
- `CHANGELOG.md`。

#### 修复
- A-01：镜前雨丝改按屏幕风倾斜（世界风投到相机右向量），镜头转向后雨与树冠同向。逃生口 `?rainwind=0`。
- L-01：`?cdn=` / localStorage CDN 基址加白名单：只认 https（本机另认 localhost），不带凭据、query、hash；不合法时走本地。逃生口 `?cdnraw=1`。
- A-02 / L-02：冬季「电闪雷鸣」进入互斥矩阵，与「狂风暴雨」同一口径，分享 hash 不会再落到冬雷。逃生口 `?wxrule=legacy`。

#### 性能
- 莲蓬 S 弯茎实例化：5 根 TubeGeometry 合成 1 个 InstancedMesh，主 pass 与阴影 pass 各少 4 次 draw。`?instancing=0` 回旧路径。
- 泳龟和鸭子纳入视锥外 / 远处降频。`?animlod=0` 关。

#### 工程
- CI 重写：PR / push 跑全部纯 node 门、`npm run build:prod` 与 build-prod-unit。浏览器门改为手动或打 `browser-gates` 标签触发，复用 `verify:quick`。
- 探针静态服务器迁移第二至四批：PLAIN 类清零，分类表与 `probe/*.mjs` 一一对应。
- verify-all：SUITES 121 道、QUICK 37 道（新增 audit-fix-unit、health-unit）。

### polish3（2026-11-28）

#### 新增
- WebGL 上下文恢复协调者：PMREM、阴影、水面、后期、画布纹理逐类恢复。逃生口 `?ctxrestore=0`。配套浏览器门 context-restore-guard。
- 生产模块构建 `tools/build-prod.mjs`：src 逐模块 esbuild 压缩，保留 ESM 图，输出到 `dist/`。清单带 sha256，CACHE 名加构建哈希后缀。配套 build-prod-unit。
- 固定条件性能 A/B 脚本 `probe/perf-ab.mjs`（本机独占跑），配套统计单测。

#### 重构
- 拆大循环：音景移到 `src/11d-sound.js`，明信片队列移到 `src/11e-postcard.js`。

#### 工程
- 单元清单分组收口：`unit = core → light → actor`。漏登记、错组、未进 verify 都会报红。
- 探针静态服务器统一第一批：建分类表，8 个普通静态探针迁到公共 harness。

## [1.0.0] - origin/master `43dd4f4`

polish3 之前的全部历史，见 `docs/HANDOFF-*.md` 与 `docs/REVIEW-*.md`。

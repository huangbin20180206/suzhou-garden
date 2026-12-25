/* 苏州园林 · 离线 Service Worker（P1-3 PWA）
   ⚠️ 2026-09-23 策略修正（老黄："为什么要刷两次，这难道不是你程序上的 bug 吗？" —— 是）：
   旧版对**所有同源 GET 兜底** `return hit || net`（陈旧优先），而 `src/*.js` 又**不在 SHELL
   预缓存清单**里 —— 它们的缓存只能由运行时写入，于是永远比磁盘晚**一次**：改完必须刷两次
   才看得见（第一次拿到 network-first 的新 index.html + cache-first 的旧 JS，第二次才是新 JS）。
   三处叠加：① 兜底分支把 src/*.js 也吞进"陈旧优先"；② 它们不在预缓存清单 ⇒ 缓存滞后一次；
   ③ CACHE 版本号没随内容 bump ⇒"版本升级即整体换缓存"这条保险从未触发。
   现按"改不改得动"分流：
     · 代码类（index.html / src/*.js / vendor.js / manifest）→ **network-first**，离线回退缓存。
       本项目零 CDN、本地交付，网络即本地文件，network-first 没有延迟代价；换来"改了即所见"。
     · 大件（assets/*.glb / icons / docs 封面）→ **cache-first**（版本内不变，保持秒开与离线）。
     · 导航请求 → network-first，离线回退缓存的 index.html。
   ⚠️ **只有 cache-first 的成员需要 bump**（2026-10-12 收窄措辞 —— 原话"或 SHELL 内容"说得过宽）：
      · **要 bump**：SHELL 里 **cache-first 的成员**（资产那类，当前是 `docs/cover.jpg`、`icons/garden.svg`）
        → 升 `CACHE`；`GLBS` 里的模型 → 升 `ASSET_CACHE` 后缀（两条纪律，见下方两个桶的注释）。
      · **不用 bump**：**代码类**（`index.html` / `src/*.js` / `vendor.js` / `manifest.webmanifest`）
        —— 它们走上面那条 network-first、改了即所见；`probe/check.mjs:62` 的
        `/\.(js|mjs|html|webmanifest)$/` 也把它们**显式排除**在 bump 判据之外，门禁真值就是"代码类不必 bump"。
      2026-11-27：MODULES 生成清单补齐所有 src 模块；安装写入完整新桶后才接管，更新后立即断网仍可启动。
        普通代码内容仍走 network-first；安装清单成员变化需重新生成 MODULES 并升 CACHE，保证旧桶与失败的新安装隔离。
        模型仍由独立 ASSET_CACHE 复用，不因应用换壳重新下载。 */
/* 2026-09-28 活雾批次 bump v4→v5：本轮改了 SHELL 成员 index.html（天气按钮）与 src/*.js
   （活雾/鱼平滑/雾团），按头部规矩升版，让已装 SW 的浏览器整体换新缓存。 */
/* 2026-09-29 合并时段条批次 bump v5→v6：又改了 SHELL 成员 index.html（时段/时辰合并）。 */
/* 2026-09-30 bump v6→v7：GLBS 预缓存清单移除 LotusPlant.glb（池边荷花改程序化）。 */
/* 2026-09-30 电闪雷鸣批次 bump v7→v8：又改了 SHELL 成员 index.html（新增"电闪雷鸣"天气按钮）。 */
/* 2026-09-30 撤池边大荷花批次 bump v8→v9：改了 SHELL 成员 index.html —— 内联主模块的
   import 清单里删掉已不存在的 GLB_LOTUS_STEM_H（漏改会 ESM 链接报错、页面停在加载页，
   实测正是这么炸的：check 只查语法、不查模块链接）。 */
/* 2026-09-30 荷花回归批次 bump v9→v10：GLBS 预缓存清单恢复 LotusPlant.glb
   （老黄："之前有个版本有好多株树立的荷花，虽然有点假但是至少能看"）。 */
/* 2026-09-30 补杆批次 bump v10→v11：又改了 SHELL 成员 index.html（内联主模块的
   import 清单恢复 GLB_LOTUS_STEM_H）。 */
/* 2026-09-30 合并+新场景批次 bump v11→v12：改了 SHELL 成员 index.html
   （天气行删"电闪雷鸣"、加"雨后初晴"；提示串 A S H F G → A S J F G）。 */
/* 2026-10-01 雨后痕迹批次 bump v12→v13：改了 SHELL 成员 index.html
   （内联主模块的 import 清单加 updatePostRain）。 */
/* 2026-10-02 CDN 双轨批次 bump v13→v14：src/13-preload.js 新增"CDN 可选基址
   （?cdn= / localStorage suzhou-cdn-base，默认关闭）+ 失败自动回退本地"，06/11 的
   GLB 与雷声 mp3 请求 URL 改走 assetUrl。SHELL 与 GLBS 清单未动；跨域 CDN 请求本就被
   fetch 分流第一行放行（不进 SW 缓存），本地回退路径照旧 cache-first。按交付规矩
   升一级，让已装 SW 的浏览器整体换缓存。 */
/* 2026-10-03 补鹦鹉批次 bump v14→v15：GLBS 预缓存清单补上 Macaw.glb。
   ⚠️ 这是一个**存在了两个批次才被发现**的洞（2026-10-02 加鹦鹉时只改了 13-preload、
   漏了这里），而它一直是静默的 —— check.mjs 的 PWA 判据只测"sw.js 里声明过的
   cache-first 资产有没有比 sw.js 新"，**从不比对两份清单是否同一批**，所以哪怕
   Macaw.glb 比 sw.js 新 22 小时也报不出来（它根本不在 GLBS 里、比对不到）。
   后果分场景：在线首开一切正常（.glb 走 fetch 后会被运行时写进缓存），
   **装成 PWA 后断网首开则拿不到鹦鹉**（required:false ⇒ 不阻塞开园 ⇒ 更静默）。
   本轮同时新增 probe/preload-manifest-sync.mjs 把这一类钉住（双向差集 + bytes 核对）。 */
/* 2026-10-05 陈设（竹帘升降）批次 bump v15→v16：改了 SHELL 成员 index.html
   （面板加"陈设·卷帘"一行）。src/*.js 不在 SW 缓存里，改它们不用 bump。 */
/* 2026-10-05 春节烟花批次 bump v16→v17：又改了 SHELL 成员 index.html（导览行加"看烟花"机位按钮）。 */
/* 2026-10-06 面板重排 + 时段滑块换样式批次 bump v17→v18：改了 SHELL 成员 index.html
   （老黄第 6 条反馈：灯会🏮/看烟花 并进"陈设"行、流转▸/偶得✦ 并进"导览"行、
   时段条换"细轨道 + 已过段暖色填充 + 精修圆球 + 锚点刻度点"的新样式、
   两个滑杆视觉统一）与 src/12-env.js（气泡位置改由 CSS 变量 --r 统一负责、
   音量滑杆补齐填充比例）。改 SHELL 成员必须升版，否则已装 SW 的浏览器吃旧缓存看不到新面板。 */
/* 2026-10-06 看彩虹批次 bump v18→v19：又改了 SHELL 成员 index.html
   （陈设行加「看彩虹」一键情境按钮 —— 同「看烟花」的套路：先设 暮色·雨后初晴 再飞）。 */
/* 2026-10-06 看烟花两档开关批次 bump v19→v20：又改了 SHELL 成员 index.html
   （「看烟花」由 data-view 改成 data-act 的两档开关；同时"换场景自动收起灯会/烟花"）。 */
/* 2026-10-06 面板统一批次 bump v20→v21：又改了 SHELL 成员 index.html ——
   陈设行按钮改两字名（珠帘/灯会/烟花/彩虹/鱼趣）、新增「鱼趣」与「快捷键」复选框、
   快捷键提示默认隐藏（勾选才显示）。 */
/* 2026-10-06 图标与快捷键补齐批次 bump v21→v22：又改了 SHELL 成员 index.html ——
   全部按钮加图标（data-ic + CSS ::before，不动 DOM 结构、textContent 不变）、
   提示文字补 5~9 机位 / Shift+1~4 画质。 */
/* 2026-10-07 拆分批次 bump v22→v23：src/01-materials.js 拆出 src/01b-textures.js
   （23 个程序化贴图生成器整块搬出，纯搬运逐字未改；01-materials 1412→846 行）。 */
/* 2026-10-07 手机/平板适配批次 bump v23→v24：又改了 SHELL 成员 index.html ——
   触屏档的方印 48→56px、面板按钮 40→46px、滑杆圆球 18→26px / 轨道 4→6px
   （圆球直径与轨道粗细改成 CSS 变量 --thumb/--track，三处定位公式跟着走）、
   面板加视口宽度上限并在窄窗口换行（同时收紧内边距让放大后仍一屏放得下）、
   选中锚点的色块挪到 ::before 只画下半截、触屏档隐藏面板下沿小尖角（假滚动 6~8px）；
   另 11-loop 的首次引导在触控档不再替用户把面板推开（改指方印）。 */
/* 2026-10-07 梅花"看得见"批次 bump v24→v25：改了 src/*.js（01-materials 的两份花瓣材质、
   01b-textures 的梅瓣贴图、06-vegetation 的梅花几何）—— 按头部规矩"改了 src/*.js 也要升版"，
   否则已装 SW 的浏览器会继续用旧缓存里的花瓣（老黄看到的就是"还是看不出花"）。 */
/* ⚠️ 溯源注（2026-10-12）：本行引用的「按头部规矩『改了 src/*.js 也要升版』」**已收窄** ——
   现行口径是「只有 cache-first 的成员需要 bump」（见文件头 :13 与 probe/check.mjs:62 对
   /\.(js|mjs|html|webmanifest)$/ 的排除）。本行那次升版按**当时的**规矩执行，记录保留、不改写历史；
   补记一句后果：对代码类升版并无收益（它们本就 network-first），且会连桶清掉运行期缓存的
   src/*.js，须等下一次在线加载才补回。 */
/* 2026-10-08 烟花「2027」加长 + 打散批次 bump v26→v27：改了 src/12b-sky.js ——
   老黄："燃放过程和持续时间再长一些"＋"也不用做得这么工整，能够识别出是 2027 就可以了，
   毕竟是烟花，不是无人机"。收拢 0.55→1.25s（每颗火星再各自错峰 ≤0.45s）、存活 1.5→2.4 倍、
   成形后加慢摆、每个数字各自有小倾角/大小差/落点错位。 */
/* 2026-10-08 梅花三态批次 bump v30→v31：改了 src/06-vegetation.js（花苞独立几何 makePlumBudGeo +
   三态按 60/30/10 分配 + 凋谢态 + 枝条加长 longTwig）、src/01-materials.js（新增 MAT.plumBud）、
   src/12f-season.js（花苞材质登进季节存在性）、src/12f 表与本批无关的部分不动。 */
/* 2026-10-08 花苞再缩小 + 腊梅调黄批次 bump v32→v33：改了 src/06-vegetation.js（花苞几何
   0.53→0.42 倍、实例缩放区间改成不再与花重叠、腊梅花色/枯色改成正黄）与 src/01-materials.js
   （腊梅自发光 0x96700A 琥珀金 → 0x8F8200 正黄）。 */
/* 2026-10-10 马厩真马批次 bump v34→v35：GLBS 预缓存清单补上 assets/Horse.glb
   （马厩那 6 匹马由程序化替身换成了 AI 生成的真模型；两份清单必须同一批 —— 见下方 GLBS 注释。
   本轮还改了 src/15-stable.js（马槽位 noMerge / 换马后补渲阴影 / 正脊封缝 / 墙顶到檐 / 低头吃草），
   src/*.js 不在 SW 缓存里、本不影响，但清单加了东西必须升版让已装 SW 换缓存）。 */
/* 2026-10-10 流星雨批次 bump v35→v36：改了 SHELL 成员 index.html（「陈设」行加「流星雨」按钮 +
   图标色 + 快捷键提示 `;`），并新增 src/12b-sky.js 的流星雨段（src/*.js 不在 SW 缓存里、本不影响，
   但 SHELL 成员变了必须升版，让已装 SW 的浏览器换缓存）。 */
/* 2026-10-10 bump v37→v38：改了 SHELL 成员 index.html —— 给画布加一层不透明底色
   （`#app canvas{background:#0B0E12}`；原因见 index.html 里那段注释：three r184 申请上下文时
   alpha 恒为 true ⇒ 画布"没被画到的区域"会 α=0 透出网页底色 #D8DCDA，观感就是一大块惨白）。 */
/* 2026-10-11 bump v38→v39：改了 SHELL 成员 index.html —— 三个"景"（灯会/烟花/流星雨）的
   按钮说明改成"一键开/关；可与另两个同时开"，并给「烟花」补上一直缺的 title
   （语义解耦：不再有"点灯会顺带带出烟花"这种自动联动）。 */
/* 2026-10-11 bump v39→v40 + **资产桶与版本脱钩**（老黄："现在每次进项目前这个下载都要持续好久"）：
   原来 6 个模型（3.5 MB）和 SHELL 混在同一个带版本号的桶里 ⇒ 每次升版都被 activate 删掉 ⇒
   每次改代码他都要重下 3.5 MB。现在资产放 `suzhou-garden-assets-vN`（**不带应用版本号、不被 activate 删**），
   安装时逐个"缺了才下"；升版只换应用壳。另外开发服务器对 assets/ 允许 HTTP 缓存（见 probe/serve.mjs）。 */
/* 2026-10-11 bump v40→v41：改了 SHELL 成员 index.html —— 触控档面板的间距/内边距
   （手机竖屏 390×844 上面板展开后底部要滚动 38px 才看得见最后一行，实测探针见
   outputs/_diag/panel-fit-scan.mjs；改后留 ~65px 余量）。 */
/* 2026-10-21 bump v41→v42：GLBS 预载清单加入 fig-scholar.glb / fig-lady.glb。 */
/* 2026-10-23 bump v42→v43：GLBS 预载清单加入 Rodin 三匹马。 */
/* 2026-10-31 bump v43→v44：导航分支修复（错误页/重定向/非入口页不再覆盖离线壳，入口页 5xx 回退缓存壳）
   + install 不再下载 GLB（改由页面预载结算后发 precache-assets 回填）。旧版导航分支可能已把 404/500 页
   存成 ./index.html ⇒ 升 CACHE 整桶换掉。ASSET_CACHE 不升：本批没有任何模型文件变化（资产桶内容仍有效）。
   GLBS 改由 tools/gen-asset-manifest.mjs 从 assets/manifest.json 生成。 */
/* 2026-10-31 bump v44→v45：index.html 的内联主模块迁到 src/main.js（页面唯一模块入口），
   SHELL 新增 './src/main.js' —— SHELL 清单变了 ⇒ 升 CACHE 让已装 SW 按新清单重装应用壳。
   入口进预缓存：离线时 index.html 拿得到、入口也拿得到（其余 src/*.js 仍走运行期缓存，口径不变，
   见 probe/pwa-cache.mjs 的"在线预热"注释）。ASSET_CACHE 不升：本批没有模型文件变化。 */
/* 2026-11-24 bump v45→v46（第 4 批 · 交互体验）：改了 SHELL 成员 index.html（留影行末尾加「复制链接」按钮）
   与 src/main.js 所在的模块图（新增 src/00c-ux.js / src/11c-ux.js，属运行期缓存、不进 SHELL）。
   按"改了预缓存文件或新增文件就升 CACHE"的规矩整桶换壳；ASSET_CACHE 不升：本批没有任何模型文件变化。 */
/* 2026-11-27 bump v46→v47：安装时预缓存完整 MODULES，成功前保留旧应用桶；资产桶保持 v23。 */
/* 2026-11-28 bump v47→v48（polish3 拆大循环①）：新增 src/11d-sound.js（音景从 11-loop 移出），MODULES 多一件。 */
/* 2026-11-28 bump v48→v49（polish3 拆大循环②）：新增 src/11e-postcard.js（明信片从 11-loop 移出），MODULES 多一件。 */
/* 2026-11-28 bump v49→v50（polish3 上下文恢复）：新增 src/00d-ctx.js（WebGL 上下文恢复协调内核），MODULES 多一件。 */
/* 2026-11-29 bump v50→v51（polish5 真机自测）：新增 src/00e-selftest.js（?selftest=1 时才动态加载），MODULES 多一件。 */
/* 2026-12-01 bump v51→v52：更新 docs/cover.jpg 封面图（夏晨高清纯净渲染）。 */
/* 2026-12-02 bump v52→v53：新增 src/15f-flower-garden.js（马厩后花圃）；锦鲤游姿。 */
const CACHE = 'suzhou-garden-v126';   // 2026-12-25 批一百零六至一百零八：新增 11p/11q/11r（MODULES 132→135 件）⇒ 升桶 v125→v126；   // 2026-12-25 批一百零五：新增 8 个模块（11n-boot-warm.js 等，MODULES 131→132 件）⇒ 升桶 v124→v125；   // 2026-12-25 批一百零四：CACHE v123→v124（MODULES 130 件）   // 2026-12-25 批一百零四：新增 src/11l-hover.js 与 src/11m-garden-full.js（MODULES 成员变化 128 件）⇒ 升桶 v122→v123；   // 2026-12-25 批一百零三：新增 src/12n-env-math.js（MODULES 成员变化 126 件）⇒ 升桶 v121→v122；   // 2026-12-25 批一百零二：新增 src/11k-frame-stages.js（MODULES 成员变化 125 件）⇒ 升桶 v120→v121；上一桶 v120 注释：2026-12-25 批一百零二：新增 src/16v-actor-pose-tick.js 与 src/16w-actor-pose-actions.js（MODULES 成员变化 124 件）⇒ 升桶 v119→v120；上一桶 v119 注释：2026-12-24 批一百零一：新增 src/16t-actor-carriage.js 与 src/16u-actor-visit-phases.js（MODULES 成员变化 122 件）⇒ 升桶 v118→v119；上一桶 v118 注释：2026-12-24 批一百：新增 src/06o-peach-builders.js（MODULES 成员变化 120 件）⇒ 升桶 v117→v118；上一桶 v117 注释：2026-12-18 工程治理硬化批四十四：11-loop 拆出 11j-quality（MODULES 成员变化 119 件）⇒ 升桶 v116→v117；上一桶 v116 注释：2026-12-18 工程治理硬化批四十三：11-loop 拆出 11i-fwask（MODULES 成员变化 118 件）⇒ 升桶 v115→v116；上一桶 v115 注释：2026-12-18 工程治理硬化批四十二：11-loop 拆出 11h-guide（MODULES 成员变化 117 件）⇒ 升桶 v114→v115；上一桶 v114 注释：2026-12-18 工程治理硬化批四十一：11-loop 拆出 11g-reveal（MODULES 成员变化 116 件）⇒ 升桶 v113→v114；上一桶 v113 注释：2026-12-18 工程治理硬化批四十：16-actors 拆出 16s-actor-stage（MODULES 成员变化 115 件）⇒ 升桶 v112→v113；上一桶 v112 注释：2026-12-18 工程治理硬化批三十九：16-actors 拆出 16r-actor-rite（MODULES 成员变化 114 件）⇒ 升桶 v111→v112；上一桶 v111 注释：2026-12-18 工程治理硬化批三十八：16-actors 拆出 16q-actor-probe（MODULES 成员变化 113 件）⇒ 升桶 v110→v111；上一桶 v110 注释：2026-12-18 工程治理硬化批三十七：16-actors 拆出 16p-actor-homing（MODULES 成员变化 112 件）⇒ 升桶 v109→v110；上一桶 v109 注释：2026-12-18 工程治理硬化批三十六：16-actors 拆出 16o-actor-fidget（MODULES 成员变化 111 件）⇒ 升桶 v108→v109；上一桶 v108 注释：2026-12-18 工程治理硬化批三十五：16-actors 拆出 16n-actor-visit（MODULES 成员变化 110 件）⇒ 升桶 v107→v108；上一桶 v107 注释：2026-12-18 工程治理硬化批三十四：16-actors 拆出 16m-actor-pose（MODULES 成员变化 109 件）⇒ 升桶 v106→v107；上一桶 v106 注释：2026-12-18 工程治理硬化批三十三：16-actors 拆出 16l-actor-car（MODULES 成员变化 108 件）⇒ 升桶 v105→v106；上一桶 v105 注释：2026-12-18 工程治理硬化批三十二：16-actors 拆出 16k-actor-pair（MODULES 成员变化 107 件）⇒ 升桶 v104→v105；上一桶 v104 注释：2026-12-18 工程治理硬化批三十一：16-actors 拆出 16j-actor-route（MODULES 成员变化 106 件）⇒ 升桶 v103→v104；上一桶 v103 注释：2026-12-18 工程治理硬化批三十：16-actors 拆出 16i-actor-roster（MODULES 成员变化 105 件）⇒ 升桶 v102→v103；上一桶 v102 注释：2026-12-18 工程治理硬化批二十九：16-actors 拆出 16h-actor-load（MODULES 成员变化 104 件）⇒ 升桶 v101→v102；上一桶 v101 注释：2026-12-18 工程治理硬化批二十八：16-actors 拆出 16g-actor-swing（MODULES 成员变化 103 件）⇒ 升桶 v100→v101；上一桶 v100 注释：2026-12-18 工程治理硬化批二十七：16-actors 拆出 16f-actor-groom（MODULES 成员变化 102 件）⇒ 升桶 v99→v100；上一桶 v99 注释：2026-12-18 工程治理硬化批二十六：08b-figures 拆出 08m-figure-makers（MODULES 成员变化 101 件）⇒ 升桶 v98→v99；上一桶 v98 注释：2026-12-18 工程治理硬化批二十五：08b-figures 拆出 08l-figure-watchers（MODULES 成员变化 100 件）⇒ 升桶 v97→v98；上一桶 v97 注释：2026-12-18 工程治理硬化批二十四：08b-figures 拆出 08k-figure-dress（MODULES 成员变化 99 件）⇒ 升桶 v96→v97；上一桶 v96 注释：批二十三 08b-figures→08j-figure-acts；v95 批二十二 15c-horse-life→15k-horse-behavior；v94 批二十一 06l-orchard→06o-peach-tree；v93 批二十 12b-sky→12m-meteors；v92 批十九 15f→15j-garden-flora；v91 批十八 08-assemble→08i-hero-stale；v90 批十七 08c-aquatic→08h-aquatic-fauna；v89 批十六 14-props→14a-props-craft；v88 批十五 01-materials→01a-surface；v87 批十四 12a-presets→12l-time-season；v86 批十三；v85 批十二；v84 批十一 15e→15i
/* 资产桶：**故意不带应用版本号**（它要跨应用版本存活，否则每次升版用户都得重下模型）；
   但它**自己带一个版本后缀** —— 改了任何一个模型文件就必须把这个后缀 +1，否则用户会一直
   吃旧的那份（`npm run check` 会替你盯着：GLBS 里的文件比 sw.js 新就报红）。 */
const ASSET_CACHE = 'suzhou-garden-assets-v23';  // 2026-10-30 资产压缩批次：18 个 GLB 经 gltfpack -cc 重打（11.21→5.25MB，-53%）⇒ 升桶
const SHELL = [
  './',
  './index.html',
  './src/main.js',          // 页面唯一模块入口（2026-10-31 由 index.html 内联主模块迁出）；network-first，改它不用 bump
  './manifest.webmanifest',
  './icons/garden.svg',
  './vendor.js',
  './docs/cover.jpg',       // 水墨封面：loading 层要离线可见，归入应用壳
];
const MODULES = [
  /* <module-manifest:src> 由 tools/gen-module-manifest.mjs 从 src/*.js 生成，勿手改 */
  './src/00-config.js',
  './src/00a-quality.js',
  './src/00b-fixedstep.js',
  './src/00c-spatial.js',
  './src/00c-ux.js',
  './src/00d-ctx.js',
  './src/00e-selftest.js',
  './src/01-materials.js',
  './src/01a-surface.js',
  './src/01b-textures.js',
  './src/01c-textures-flora.js',
  './src/02-scene.js',
  './src/02a-env-cache.js',
  './src/03-factory.js',
  './src/03a-names.js',
  './src/03a-windows.js',
  './src/04-buildings.js',
  './src/04a-hall-furnishing.js',
  './src/05-water.js',
  './src/06-vegetation.js',
  './src/06a-rng.js',
  './src/06b-atmos.js',
  './src/06c-organs.js',
  './src/06d-corridor.js',
  './src/06e-assets.js',
  './src/06f-ripple.js',
  './src/06g-koi.js',
  './src/06h-hero-stone.js',
  './src/06h-rock.js',
  './src/06i-trees.js',
  './src/06j-herbs.js',
  './src/06j-mist.js',
  './src/06k-willow.js',
  './src/06l-orchard.js',
  './src/06m-banana.js',
  './src/06n-breath.js',
  './src/06o-peach-builders.js',
  './src/06o-peach-tree.js',
  './src/07-ground.js',
  './src/07b-farwater.js',
  './src/08-assemble.js',
  './src/08b-figures.js',
  './src/08c-aquatic.js',
  './src/08d-tour.js',
  './src/08e-birds.js',
  './src/08f-macaw.js',
  './src/08g-walk-cam.js',
  './src/08h-aquatic-fauna.js',
  './src/08i-hero-stale.js',
  './src/08j-figure-acts.js',
  './src/08k-figure-dress.js',
  './src/08l-figure-watchers.js',
  './src/08m-figure-makers.js',
  './src/09-lights.js',
  './src/09b-batch.js',
  './src/10-post.js',
  './src/11-loop.js',
  './src/11a-walk.js',
  './src/11b-vista.js',
  './src/11c-feedback.js',
  './src/11c-ux.js',
  './src/11d-sound.js',
  './src/11e-postcard.js',
  './src/11f-yuanqian.js',
  './src/11g-reveal.js',
  './src/11h-guide.js',
  './src/11i-fwask.js',
  './src/11j-quality.js',
  './src/11k-frame-stages.js',
  './src/11l-hover.js',
  './src/11m-garden-full.js',
  './src/11n-boot-warm.js',
  './src/11p-postcard-preview.js',
  './src/11q-pond-pointer.js',
  './src/11r-koi-tune.js',
  './src/12-env.js',
  './src/12a-presets.js',
  './src/12b-sky.js',
  './src/12c-festival.js',
  './src/12d-lantern.js',
  './src/12e-precip.js',
  './src/12f-season.js',
  './src/12g-phenology.js',
  './src/12h-solar.js',
  './src/12i-ambient.js',
  './src/12j-solarterm.js',
  './src/12k-gates.js',
  './src/12l-time-season.js',
  './src/12m-meteors.js',
  './src/12n-env-math.js',
  './src/12o-env-ui.js',
  './src/12p-env-controls.js',
  './src/12q-env-reel.js',
  './src/13-preload.js',
  './src/14-props.js',
  './src/14a-props-craft.js',
  './src/15-stable.js',
  './src/15a-shared.js',
  './src/15b-horse-rig.js',
  './src/15c-horse-life.js',
  './src/15d-carriage.js',
  './src/15e-stable.js',
  './src/15f-flower-garden.js',
  './src/15g-swing.js',
  './src/15h-horse-skin.js',
  './src/15i-stable-road.js',
  './src/15j-garden-flora.js',
  './src/15k-horse-behavior.js',
  './src/16-actors.js',
  './src/16a-actor-props.js',
  './src/16b-artistic-note.js',
  './src/16c-actor-ik.js',
  './src/16d-actor-finish.js',
  './src/16e-actor-defs.js',
  './src/16f-actor-groom.js',
  './src/16g-actor-swing.js',
  './src/16h-actor-load.js',
  './src/16i-actor-roster.js',
  './src/16j-actor-route.js',
  './src/16k-actor-pair.js',
  './src/16l-actor-car.js',
  './src/16m-actor-pose.js',
  './src/16n-actor-visit.js',
  './src/16o-actor-fidget.js',
  './src/16p-actor-homing.js',
  './src/16q-actor-probe.js',
  './src/16r-actor-rite.js',
  './src/16s-actor-stage.js',
  './src/16t-actor-carriage.js',
  './src/16u-actor-visit-phases.js',
  './src/16v-actor-pose-tick.js',
  './src/16w-actor-pose-actions.js',
  './src/2b-wind.js',
  './src/art-license.js',
  './src/main.js',
  /* </module-manifest:src> */
];
const GLBS = [
  /* <asset-manifest:precache> 由 tools/gen-asset-manifest.mjs 从 assets/manifest.json 生成，勿手改（改 JSON 后跑 --write） */
  './assets/koi.glb',
  './assets/stone-lantern.glb',
  './assets/stone-lion-male.glb',
  './assets/stone-lion-female.glb',
  './assets/BananaPlant.glb',
  './assets/lotus-bloom.glb',
  './assets/lotus-bud.glb',
  './assets/lotus-pod.glb',
  './assets/Turtle.glb',
  './assets/Macaw.glb',
  './assets/horse-camargue.glb',
  './assets/horse-mongolian.glb',
  './assets/horse-criollo-saddle.glb',
  './assets/fig-scholar.glb',
  './assets/fig-lady.glb',
  './assets/fig-laborer.glb',
  './assets/fig-child.glb',
  './assets/fig-guest.glb',
  /* </asset-manifest:precache> */
];
/* GLBS 与 src/13-preload.js 的 PRELOAD_MANIFEST 是同一批资产的两个投影 —— 2026-10-31 起两段都由
   tools/gen-asset-manifest.mjs 从 assets/manifest.json 生成（precache=true 的件进这里），
   门禁 preload-manifest-sync 校验 清单 ↔ 磁盘 ↔ 生成段 三者一致；不要手改上面的生成段。
   懒加载件（HorseTinker / boulder-hero / thunder.mp3）不进这里，离线用到时靠运行期缓存。
   改了模型文件 ⇒ 升 ASSET_CACHE 后缀（check.mjs 盯着）。
   （2026-09-27 起的"两处都要改"沿革：只加 sw.js 不加 13 ⇒ 重复下载；只加 13 不加 sw.js ⇒
   PWA 断网首开缺件 —— 现在由生成器 + 门禁从结构上消掉。） */

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    /* ① 应用壳：整批预缓存（版本内不变，升版就是换这一桶） */
    /* addAll 写入新版本桶；失败时不接管，旧桶仍由旧 worker 使用。 */
    await (await caches.open(CACHE)).addAll([...new Set([...SHELL, ...MODULES])]);
    /* ② 模型资产**不在 install 里下载**（2026-10-31）：SW 在页面 load 事件后才注册，那时页面的 GLB
       往往还在下载 ⇒ 旧版在这里逐个 `ac.add(GLBS)` 会让首访把同一批资产下两遍，慢网下还和页面抢带宽。
       现改由页面预载段全部结算后发 `precache-assets` 消息，见下方 message 监听里的回填。
       （2026-10-11 那条"资产桶与版本脱钩、缺了才下、单件失败不拦安装"的纪律原样保留在回填里。） */
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        /* ⚠️ 两个前缀**分开**清理（2026-10-11 InfraBot 补漏）：
           · 应用壳桶 `suzhou-garden-vN`      → 只留当前 CACHE，旧壳全删（升版 = 换壳）；
           · 资产桶   `suzhou-garden-assets-vN` → 只留当前 ASSET_CACHE。
           ① 为什么**不**删资产桶本身：它名字里**不含应用版本号**，所以改代码升 CACHE 时
              它压根不落进任何被删前缀 ⇒ 用户不必为一行代码重下 3.5 MB（老黄 2026-10-11 的诉求）。
           ② 资产桶改版时先保留旧桶作为离线回退：新 worker 尚未收到页面回填消息时，立即断网仍可读到
              已缓存模型。仅当当前桶全部 GLB 均回填成功后，才由 backfillAssets 回收旧资产桶；
              失败或离线时旧桶继续保留，避免更新过程先删后补造成离线空窗。 */
        keys.filter((k) => k.startsWith('suzhou-garden-v') && k !== CACHE)
          .map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

/* 资产回填（2026-10-31）：页面预载段全部结算后由 src/13-preload.js 发来 `precache-assets`。
   · 只补资产桶里缺的件（已有 ⇒ 这一次网络都不发）；**串行**，不和页面后续请求抢带宽；
   · `cache: 'reload'` ⇒ 资产版本迁移时绕过开发服务器的 immutable HTTP 缓存，避免把旧模型字节复制到新桶；
     页面已开园后串行补齐，不阻塞首屏；
   · 只收 200（错误页/部分响应不进桶）；单件失败不影响其它件，运行期 fetch 还有机会补；
   · 多个标签页同时发消息时共用同一轮回填。 */
let backfilling = null;
const assetFetches = new Map();
async function fetchFreshAsset(request, bucket){
  const key = new URL(request.url).href;
  const pending = assetFetches.get(key);
  if (pending) return pending;
  const task = (async () => {
    try {
      // URL 文件名保持稳定且开发服务器标 immutable；cache:'reload' 防止新资产桶复制旧 HTTP 缓存字节。
      const res = await fetch(new Request(request, { cache:'reload' }));
      if (res && res.status === 200) await bucket.put(request, res.clone());
      return res;
    } finally { assetFetches.delete(key); }
  })();
  assetFetches.set(key, task);
  return task;
}
async function backfillAssets(){
  const ac = await caches.open(ASSET_CACHE);
  let complete = true;
  for (const u of GLBS){
    try {
      if (await ac.match(u)) continue;
      const res = await fetchFreshAsset(new Request(u, { cache:'reload' }), ac);
      if (!res || res.status !== 200) complete = false;
    } catch { complete = false; /* 离线/单件失败：保留旧资产桶，等下次回填 */ }
  }
  if (complete){
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith('suzhou-garden-assets-v') && k !== ASSET_CACHE)
      .map(k => caches.delete(k)));
  }
}
self.addEventListener('message', (e) => {
  if (!e.data || e.data.type !== 'precache-assets') return;
  if (!backfilling) backfilling = backfillAssets().finally(() => { backfilling = null; });
  e.waitUntil(backfilling);
});

/* 应用入口页：scope 根或 index.html。只有它的导航响应才配覆盖离线壳。 */
function isShellNav(url){
  const root = new URL('./', self.registration.scope).pathname;
  return url.pathname === root || url.pathname === root + 'index.html';
}

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;          // 零 CDN 约束：跨域一律不拦
  if (e.request.method !== 'GET') return;

  // 导航请求：网络优先，离线回退缓存页
  if (e.request.mode === 'navigate') {
    const shell = isShellNav(url);
    e.respondWith(
      fetch(e.request)
        .then((res) => {
          /* 2026-10-31：旧版对任何响应（含 404/500/重定向）都 put 成 ./index.html ⇒ 服务器一次出错
             就把离线壳换成了错误页。现在只有「res.ok + 非重定向 + 确是入口页」才覆盖：
             · 非 200 不存；· 重定向过的响应不存（用它回应导航会被浏览器判网络错误）；
             · 同 scope 下的其它页面（如 probe/*.html）不存，免得把别的页面当成离线壳。 */
          if (shell && res.ok && res.status === 200 && !res.redirected) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put('./index.html', copy)).catch(() => {});
            return res;
          }
          /* 入口页 5xx：有缓存壳就用缓存壳（服务器临时出错时仍能开园），没有才把错误页交给浏览器 */
          if (shell && res.status >= 500) {
            return caches.match('./index.html', { ignoreSearch: true }).then((hit) => hit || res);
          }
          return res;
        })
        .catch(() => caches.match('./index.html', { ignoreSearch: true }))
    );
    return;
  }

  /* 大件（版本内不变）→ cache-first；其余（代码）→ network-first。理由见头部注释。
     ⚠️ `caches.match` 默认搜**所有**桶 ⇒ 资产桶（无版本号）里的命中同样找得到。
     命中资产直接返回，不碰网络；未命中的资产写进**资产桶**（不是版本桶，否则下次升版又丢）。 */
  const isAsset = url.pathname.endsWith('.glb')
               || url.pathname.includes('/icons/')
               || url.pathname.includes('/docs/');
  e.respondWith((async () => {
    const bucketName = isAsset ? (url.pathname.endsWith('.glb') ? ASSET_CACHE : CACHE) : CACHE;
    const bucket = await caches.open(bucketName);
    const hit = await bucket.match(e.request);
    if (hit && isAsset) return hit;                  // 只读当前桶，避免资产升级命中旧桶
    const legacyHit = isAsset && url.pathname.endsWith('.glb')
      ? await caches.match(e.request, { ignoreSearch:false }) : undefined;
    try {
      const res = isAsset && url.pathname.endsWith('.glb')
        ? await fetchFreshAsset(e.request, bucket)
        : await fetch(e.request);
      if (res && res.status === 200 && !(isAsset && url.pathname.endsWith('.glb'))) {
        const copy = res.clone();
        bucket.put(e.request, copy).catch(() => {});
      }
      return res;
    } catch { return hit || legacyHit || Response.error(); }          // 离线：优先当前桶，升级过渡期回退旧资产桶
  })());
});

<!-- status: active · last-verified: 2026-12-17 · owner: Hark -->

# 发布与部署（GitHub Pages + Release）

2026-11-29 · polish5 起。流水线文件：`.github/workflows/release.yml`；发版脚本：`tools/release.mjs`。

## 零、平时怎么发版（设置好之后只有这三步）

```bash
# 1. 改 CHANGELOG.md 加 "## [x.y.z] - 日期" 段；package.json 与 package-lock.json 版本改成 x.y.z；提交
npm version x.y.z --no-git-tag-version      # 一次改好 package.json + lock
git commit -am "chore(release): x.y.z"

# 2. 校验并打 tag（CHANGELOG 有段、版本一致、工作区干净、tag 未占用；任何一条不过就不打）
node tools/release.mjs

# 3. 推 tag ⇒ Actions 自动：node 门 → build:prod → 部署 Pages → 发 Release（附 dist zip，说明取 CHANGELOG）
git push origin vx.y.z
```

部署完成后，Actions 运行页的摘要里会写出 Pages 地址，以及真机自测链接 `<Pages 地址>?selftest=1`。

手动重发：Actions → Release → Run workflow。`tag` 留空则只把所选分支部署到 Pages；填 `v1.2.0` 则检出该 tag 部署并发（或补发）Release。

---

## 一、一次性设置 ①：把 Pages 的来源改成 GitHub Actions（只做一次）

不做这一步，部署那一步会报 `Get Pages site failed` / `Not Found`。

1. 浏览器打开仓库主页，点顶部最右边的 **⚙ Settings**（需要管理员权限）。
2. 左侧栏往下找 **Code and automation** 分组，点 **Pages**。
3. 右侧 **Build and deployment** 一栏里，**Source** 下拉框默认是 "Deploy from a branch"，
   点开改成 **GitHub Actions**。
4. 再到左侧 **Environments** → 点 **github-pages**（第一次部署后才出现；没有就先跳过，第一次推 tag 若报
   "not allowed to deploy" 再回来做）→ **Deployment branches and tags** 选 "Selected branches and tags"
   → **Add deployment branch or tag rule**，类型选 **Tag**，填 `v*` → 保存；再加一条 Branch `master`。
5. 不需要点保存，选完即生效；页面顶部不会立刻出现地址，等第一次发布跑完才会显示
   "Your site is live at https://<用户名>.github.io/<仓库名>/"。

（私有仓库用 Pages 需要付费方案；公开仓库免费。）

## 二、一次性设置 ②：分支保护——CI 不绿不许合并到 master

1. **⚙ Settings** → 左侧 **Code and automation** → **Branches**。
2. 点 **Add branch ruleset**（新界面）或 **Add classic branch protection rule**（旧界面，二选一即可，下面按旧界面写）。
3. **Branch name pattern** 填 `master`。
4. 勾选 **Require status checks to pass before merging**，再勾 **Require branches to be up to date before merging**。
5. 在出现的搜索框里依次搜并添加这些检查（必须先在任意分支上跑过一次 CI，名字才搜得到）：
   - `纯 node 门 + 生产构建`
   - `浏览器 logic 门 · 分片 1` … `浏览器 logic 门 · 分片 6`
6. 拉到底点 **Create** / **Save changes**。

不勾 "Do not allow bypassing" 的话，管理员仍可强推（留一道急救口）。

## 三、给本机 AI 的一键命令（gh CLI，已 `gh auth login` 且有仓库管理员权限）

在仓库目录里执行，等价于上面两节：

```bash
REPO="$(gh repo view --json nameWithOwner -q .nameWithOwner)"

# ① Pages 来源 = GitHub Actions（已开过 Pages 时第一条会报 409，此时执行第二条改来源）
gh api -X POST "repos/$REPO/pages" -f build_type=workflow \
  || gh api -X PUT "repos/$REPO/pages" -f build_type=workflow
gh api "repos/$REPO/pages" -q '.html_url + "  build_type=" + .build_type'

# ①b 允许 v* tag 部署到 github-pages 环境（环境默认只放行默认分支，推 tag 部署会被拒）
gh api -X PUT "repos/$REPO/environments/github-pages" --input - <<'JSON'
{ "deployment_branch_policy": { "protected_branches": false, "custom_branch_policies": true } }
JSON
gh api -X POST "repos/$REPO/environments/github-pages/deployment-branch-policies" -f name='master' -f type=branch || true
gh api -X POST "repos/$REPO/environments/github-pages/deployment-branch-policies" -f name='v*' -f type=tag || true

# ② master 分支保护：要求 CI 通过（检查名必须与 ci.yml 的 job name 一致）
gh api -X PUT "repos/$REPO/branches/master/protection" --input - <<'JSON'
{
  "required_status_checks": {
    "strict": true,
    "contexts": [
      "纯 node 门 + 生产构建",
      "浏览器 logic 门 · 分片 1",
      "浏览器 logic 门 · 分片 2",
      "浏览器 logic 门 · 分片 3",
      "浏览器 logic 门 · 分片 4",
      "浏览器 logic 门 · 分片 5",
      "浏览器 logic 门 · 分片 6"
    ]
  },
  "enforce_admins": false,
  "required_pull_request_reviews": null,
  "restrictions": null
}
JSON
gh api "repos/$REPO/branches/master/protection" -q '.required_status_checks.contexts'
```

说明：
- `enforce_admins: false`：管理员仍能直接 push（本项目是单人仓库，直接推 master 的流程保留）；
  想彻底强制，改成 `true`。
- `required_pull_request_reviews: null`：不要求 PR 评审（没有第二个评审人）。
- 若 `logic` 浏览器门在 CI 上首跑有不稳的，先只保留 `纯 node 门 + 生产构建` 一项，等 logic 门连续绿两次再加回。

## 四、CI 与发布的关系

| 工作流 | 触发 | 跑什么 |
|---|---|---|
| `ci.yml` | 推送到任意分支 / PR / 手动 | 纯 node 门 + build:prod；全部 logic 浏览器门（6 分片，SwiftShader）；pixel 浏览器门只在手动勾选或 PR 打 `browser-gates` 标签时跑 |
| `release.yml` | 推送 `v*` tag / 手动 | 纯 node 门 → build:prod → 部署 Pages → gh release create |

发布流水线**不重跑浏览器门**：tag 打在已经过 CI 的提交上（分支保护保证 master 上的提交都绿过）。

## 五、常见报错

| 报错 | 原因 | 处理 |
|---|---|---|
| `Get Pages site failed` / `HttpError: Not Found` | 没做第一节 | 按第一节改 Source |
| `tag vX 与 package.json 版本 Y 不一致` | tag 打错了提交 | `git tag -d vX && git push origin :refs/tags/vX`，在正确提交上重跑 `node tools/release.mjs` |
| `CHANGELOG.md 里没有 [x.y.z] 段` | 漏写更新日志 | 补段、提交、再打 tag |
| `Branch "vX" is not allowed to deploy to github-pages` | Pages 环境默认只允许默认分支 | Settings → Environments → github-pages → Deployment branches and tags，加规则 `v*` |
## 六、小步发布与回滚（2026-12-17 工程治理起）

- **PR / 提交粒度上限（软约束，评审用）**：一次改动约 **≤15 个文件、≤600 行 diff**（纯搬家的模块拆分与文档瘦身可按批次分开提交，拆分的每一批单独可回滚）。超了先拆成"纯搬家 / 行为修改 / 文档同步"几笔 —— 混在一笔里出问题时分不清是谁的锅。
- **小步发布节奏**：`[Unreleased]` 里每条改动自带"怎么验"；攒够一个可讲的改动就发一个 patch 版本（`x.y.Z`），不攒大版本。发版仍是上面的三步：改版本 → `node tools/release.mjs` → 推 tag；**不要**手工改 `dist/` 或 `sw.js` 的缓存桶来"顺便发布"。
- **发布说明只读主文件**：`CHANGELOG.md` 只保留 `[Unreleased]` 的最近滚动窗口与最近两版（当前 1.3.0 / 1.2.0）；`tools/release.mjs --notes <ver>` 只解析主文件，更早的说明见 `docs/archive/CHANGELOG-2026-12.md` 与 `docs/archive/CHANGELOG-1.1.0-and-older.md`（归档只读，不再改动）。
- **回滚**：线上出问题优先 `git revert <commit>`（纯搬家批次回滚 = 把新文件删掉、把 import 行换回原声明，行为基线不用动）；Pages 部署可在 Actions 里对上一个好提交重跑 `release.yml`；PWA 客户端若缓存了坏版本，`sw.js` 的 `CACHE` 桶名一升就会清旧桶（改 `MODULES` 成员变化时本来就要升）。回滚后照常跑 `node probe/verify-all.mjs --changed` 与 `npm run check` 确认引用没断。

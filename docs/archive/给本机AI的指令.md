<!-- status: superseded · last-verified: 2026-12-17 · owner: Hark -->

# 给本机 AI 的指令（suzhou-garden · polish5 · v1.2.0）

> 交给你（Kyle 本机的 AI 助手）照做即可。每一步都是可直接执行的命令；任何一步失败就**停下**，
> 把那一步的完整输出贴给 Kyle，让他转给 Hark。不要自行改代码、不要强推、不要跳步。
>
> 前提：本机已装 git、Node 22、GitHub CLI（`gh`），并已 `gh auth login`（账号对仓库有管理员权限）。
> 下面 `$PKG` 是解压出来的 `suzhou-garden-polish5-20261129/` 目录，`$REPO_DIR` 是本机仓库目录。

## 0. 设变量

```bash
PKG=/path/to/suzhou-garden-polish5-20261129        # ← 改成实际解压路径
REPO_DIR=/path/to/suzhou-garden                     # ← 改成本机仓库路径
cd "$REPO_DIR"
REPO="$(gh repo view --json nameWithOwner -q .nameWithOwner)"; echo "$REPO"
```

## 1. 导入 bundle

```bash
git fetch origin
git status --porcelain            # 必须为空；不为空先停下问 Kyle
git cat-file -e 43dd4f4^{commit} && echo "基线 43dd4f4 在本地 ✓"
git bundle verify "$PKG/hark-polish5.bundle"
git fetch "$PKG/hark-polish5.bundle" hark/polish5:hark/polish5
git log --oneline origin/master..hark/polish5 | wc -l   # 应与「导入说明.md」里的提交数一致
```

## 2. rebase 到最新 origin/master

```bash
git checkout hark/polish5
git rebase origin/master
# 若有冲突：git rebase --abort，停下，把 `git status` 输出贴给 Kyle
npm ci --include=dev
npm run unit && node probe/verify-all.mjs --kind=node   # 本机先跑一遍纯 node 门（约 3~5 分钟）
```

## 3. 推分支并等 CI

```bash
git push -u origin hark/polish5
sleep 20
RUN_ID="$(gh run list --branch hark/polish5 --workflow CI --limit 1 --json databaseId -q '.[0].databaseId')"
gh run watch "$RUN_ID" --exit-status --interval 60     # 纯 node 门约 5 分钟；logic 浏览器门 6 分片并行，可能要 1~3 小时
echo "CI 结果：$?"
```

CI **不是全绿**时，停下，执行下面两条，把输出全部贴给 Kyle（他转给 Hark）：

```bash
gh run view "$RUN_ID"                       # 每个 job 的结果 + 红门注解（::error 那几行）
gh run view "$RUN_ID" --log-failed | tail -n 300
```

## 4. 全绿 ⇒ 合并 master 并推送

```bash
git checkout master
git pull --ff-only origin master
git merge --ff-only hark/polish5
git push origin master
```

## 5. 一次性设置：Pages 来源 + 发布环境放行 tag + master 分支保护

详见仓库里的 `docs/RELEASE.md` 第三节；命令如下（只需执行一次）：

```bash
gh api -X POST "repos/$REPO/pages" -f build_type=workflow \
  || gh api -X PUT "repos/$REPO/pages" -f build_type=workflow
gh api -X PUT "repos/$REPO/environments/github-pages" --input - <<'JSON'
{ "deployment_branch_policy": { "protected_branches": false, "custom_branch_policies": true } }
JSON
gh api -X POST "repos/$REPO/environments/github-pages/deployment-branch-policies" -f name='master' -f type=branch || true
gh api -X POST "repos/$REPO/environments/github-pages/deployment-branch-policies" -f name='v*' -f type=tag || true
gh api -X PUT "repos/$REPO/branches/master/protection" --input - <<'JSON'
{
  "required_status_checks": {
    "strict": true,
    "contexts": [
      "纯 node 门 + 生产构建",
      "浏览器 logic 门 · 分片 1", "浏览器 logic 门 · 分片 2", "浏览器 logic 门 · 分片 3",
      "浏览器 logic 门 · 分片 4", "浏览器 logic 门 · 分片 5", "浏览器 logic 门 · 分片 6"
    ]
  },
  "enforce_admins": false,
  "required_pull_request_reviews": null,
  "restrictions": null
}
JSON
gh api "repos/$REPO/pages" -q '.build_type'                                     # 应输出 workflow
gh api "repos/$REPO/branches/master/protection" -q '.required_status_checks.contexts | length'   # 应输出 7
```

如果 `gh api .../pages` 报 403 / 404（私有仓库未开 Pages 权限等），停下，把输出贴给 Kyle。

## 6. 打 v1.2.0 tag 触发发布

```bash
git checkout master
node tools/release.mjs            # 校验 CHANGELOG 有 1.2.0 段、版本一致、工作区干净，然后打 tag
git push origin v1.2.0
sleep 20
REL_ID="$(gh run list --workflow Release --limit 1 --json databaseId -q '.[0].databaseId')"
gh run watch "$REL_ID" --exit-status --interval 30     # 约 5~10 分钟
```

失败时同第 3 步：`gh run view "$REL_ID"` 与 `gh run view "$REL_ID" --log-failed | tail -n 300` 贴给 Kyle。

## 7. 把地址告诉 Kyle

```bash
URL="$(gh api "repos/$REPO/pages" -q .html_url)"
echo "园林网址：$URL"
echo "手机自测：${URL}?selftest=1"
gh release view v1.2.0 --json url -q .url
```

把上面三行原样告诉 Kyle。他之后只需要：用手机打开「手机自测」链接，等 10 分钟，点「复制报告」，粘贴给 Hark。

# wt-pylon-solver

正式部署平台：Cloudflare Pages（`https://<Cloudflare 项目名>.pages.dev/`；实际域名以 Cloudflare 项目为准）。

wt-pylon-solver 现为纯静态站点：Python 只在构建阶段从 War Thunder Datamine 生成飞机挂载 JSON；浏览器直接读取 JSON，并在 Web Worker 中完成求解。线上不需要 Flask、VPS、Docker 或其他常驻后端。

## 本地开发

安装 Python 数据生成依赖：

```bash
python -m pip install -r requirements.txt
```

只生成正在测试的飞机即可；不指定本地 Datamine 时会从 GitHub 按需读取：

```bash
python build_static_data.py su_34 f_15e
```

然后启动前端：

```bash
cd frontend
npm install
npm run dev
```

`frontend/public/data/*.json`、`frontend/.icon-source/`、`frontend/src/generated/icon-atlas.ts` 和 `frontend/public/icons/` 下的图集都是生成物，不提交到 Git。无本地 Datamine 时图标使用回退字符。构建还会生成 `data/aircraft-index.json`：只包含成功生成的飞机 ID，以及从 Datamine `lang/units.csv` 读取的中英文名称。

飞机选择支持中文、英文和 Datamine ID 搜索，可按十大科技树系别筛选；系别读取 Datamine 的 `wpcost.blkx` 中 `country` 字段，原始名称中的国籍装饰字符和零宽空格在构建阶段清理。选择建议项即加载，也可输入完整 ID 后按 Enter。若有多个同名结果，请从列表中选择。目录暂时不可用时，可在“全部”系别下直接输入 ID。空搜索优先列出最近使用的飞机。

最近 8 个成功加载的飞机 ID 保存在本站的 `localStorage`（`wt_recent_aircraft`）。首次读取旧版 Cookie 时会迁移并删除它。再次打开页面会自动加载上次使用的飞机。清除本站的本地存储即可移除记录。挂载配置和搜索词不会持久化。

“高级条件”中可修改最多返回方案数及最大超伤。取消勾选会暂停对应的新增数量条件，重新勾选后恢复。切换飞机会清空候选项、固定配置、数值修改和数量条件。方案表保留常用列，选择一行可查看其余指标。

## 本地完整构建

如果已经有 War-Thunder-Datamine 的本地 checkout：

```bash
python build_static_data.py --all --clean --datamine-root /path/to/War-Thunder-Datamine
cd frontend
npm install
npm run typecheck
node --experimental-strip-types --test tests/*.test.mjs
npm run build
```

最终静态站点输出到根目录 `dist/`，可以直接交给任何静态托管平台。

## Cloudflare Pages（推荐公开访问域名）

此仓库已为 Cloudflare Pages 的 **Git integration（GitHub）** 准备构建脚本。部署时使用 `*.pages.dev` 域名，网址不包含 GitHub 用户名；GitHub 仓库本身仍是公开的。

1. 在 [Cloudflare Workers & Pages](https://dash.cloudflare.com/) 创建 **Pages → Connect to Git → GitHub** 项目，并授权 `Hg-Spark/wt-pylon-solver`。
2. 选择 `main` 作为生产分支，Framework preset 选 **None**；Root directory 留空（仓库根目录）。
3. 设置 **Build command**：`bash scripts/build_cloudflare_pages.sh`。
4. 设置 **Build output directory**：`dist`。Python 3.12 和 Node 22 由根目录的 `.python-version`、`.node-version` 指定。
5. 点击部署。完成后使用 Cloudflare 实际分配的 `<项目名>.pages.dev` 域名（项目名可能被占用）。

构建脚本从 War Thunder Datamine 拉取必要数据及被引用的原始 PNG，使用 `spritesmith` 合并图标，使用 `sharp` 输出无损 WebP 图集，坐标索引生成在 `frontend/src/generated/icon-atlas.ts`，由 Vite 打包进 `app.js`，浏览器不再单独请求索引。图集文件名包含内容哈希，浏览器打开挂点菜单或预览时共用同一张图集，不再逐张请求图标；部署产物不保留原始 PNG。构建过程中仍运行 Vue/TypeScript 类型检查及已有求解器测试。Cloudflare Git 集成连接 `main` 后，推送会自动构建和部署。

**每日更新 Datamine（可选）：** Cloudflare Pages 项目中进入 **Settings → Builds → Add deploy hook**，选择 `main` 并复制部署钩子 URL。在 GitHub 仓库 **Settings → Secrets and variables → Actions** 新增 Repository secret：`CF_PAGES_DEPLOY_HOOK`，值填入完整 URL。未配置该 Secret 时自动跳过。请勿将该 URL 提交到 Git。

定时任务每天比较 `scripts/datamine-paths.txt` 中列出的上游目录和文件的 Git 哈希。首次运行、缓存失效或内容变化时会触发构建。手动运行工作流会跳过比较，直接请求构建。缓存记录的是钩子已接受的请求，若后续 Cloudflare 构建失败，可在修复后手动重试。通过构建脚本发布时，页头显示上游提交日期和版本链接。

Cloudflare 连接及首次项目创建须由 Cloudflare 账户所有者完成。本仓库不再维护 GitHub Pages 部署工作流；如果 GitHub Pages 以前已开启，需在仓库设置中手动停用，以免保留历史站点。

## 静态数据结构

载入新飞机时默认不选择任何候选挂载。挂载库的树展开和复选框使用 PrimeVue Tree，后台求解的线程 RPC 使用 Comlink；挂点前置依赖、互斥约束及求解器逻辑保持不变。初始固定挂载使用已有前置依赖和互斥规则检查；自由挂点仍由求解器决定。方案结果显示武器种类数和合并后的全部挂载数量。

每架飞机一个 `data/<aircraft>.json`。武器数据只保存一次；挂点只保存 `option_id` 引用，避免旧 API 结构在每个挂点下重复整份武器对象。静态数据只包含 UI/求解器需要的字段。

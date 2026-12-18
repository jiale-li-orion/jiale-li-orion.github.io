# Orion

一套面向单人创作的双语静态出版系统。读者可以按时间读最新文章，按书序读一卷，也可以跟随一个想法的前因与后续进入同一篇文章。正文只出版一次。

## 启动

使用 Node 26 和 npm。公开仓库运行 `npm ci`、`npm run build` 即可构建根路径空站，运行 `npm run dev` 可本机查看。公开仓库只包含引擎、正式视觉资源、通用测试和静态站点。本机写作、带数据的样本和设计工具需要另行保留的私人工作台文件。

| 命令 | 用途 |
| --- | --- |
| `./orion start` | 启动回环服务并打开 Studio |
| `./orion demo` | 用可编辑的隔离样本打开 Studio |
| `./orion preview` | 查看样本网站 |
| `./orion empty` | 查看无文章、经历和想法的固定三卷 |
| `./orion atelier` | 调整实际页面、图形和动效，比较与恢复配置 |
| `./orion serve` | 只启动服务，打印本机入口 |
| `./orion status`、`./orion stop` | 查看和结束本机实例 |
| `npm run build` | 从正式内容生成并检查 `dist/`，不更新 `docs/` |
| `npm run empty`、`npm run fixtures` | 在不同的本机临时目录构建空站或隔离样本 |

默认地址为 [Studio](http://127.0.0.1:4323/studio/)、[样本站](http://127.0.0.1:4323/atelier/fixtures/)、[Atelier](http://127.0.0.1:4323/atelier/)。`ORION_PORT` 可指定端口。服务仅绑定 IPv4 回环，三小时空闲自动退出。工作预览与候选预览使用同端口的 localhost 来源。不要把本机服务反向代理到公网。

## 写作

- **文章**　直接输入标题和正文。停顿时自动保存，Ctrl / ⌘ + S 立即保存。支持 Markdown 源码、公式、代码、表格、脚注、图片和本地注册演示。拖动导读线或用方向键调整，Latest 截取原文前缀。
- **书架**　固定三卷 Research、Engineering、Writing。编辑序言、章与可选小节，添加或移动收录。跨卷复用同一篇文章。移除收录只改该卷。
- **轨迹**　按 Ctrl / ⌘ + Shift + Y 快记，Ctrl / ⌘ + Enter 保存。可以独立记录，稍后再关联经历或前驱。展开为文章会新建与原想法关联的草稿。快捷键可调整。
- **双语**　在对象上核对译稿。未配置服务时可手写，按需生成只发送主动选择的文本给本机兼容服务。已审核字段记录源摘要。任一必要字段缺失、过期或未确认时，该对象在目标语言页面完整回退到原文。
- **上线**　工作预览包括本地草稿。上线时勾选要替换的对象，检查两种语言、页面增减及关联，确认才推送。已有文章直接修改并再次上线。删除本地稿不会删除线上文章。样本允许演练预览，禁止上线。

## 代码地图

| 所有者 | 入口与职责 |
| --- | --- |
| 内容模型 | [类型](src/domain/model.ts)、[形状校验](src/domain/schema.ts)、[引用校验](src/domain/validate.ts)。文章、块、收录、想法均有稳定身份 |
| 文稿 | [Markdown](src/content-engine/markdown.ts)、[安全编排](src/content-engine/render.ts)、[译文选择](src/content-engine/translation.ts)。一次解析正文与跨块脚注，导读和全文共享结果 |
| 存储 | [文件适配](src/publication/storage.ts) 管理本机工作稿、正式快照和受管媒体。临时文件与目标同目录，写入成功后替换 |
| 出版 | [选择](src/domain/selection.ts) 在上次成功快照上合并显式选择。[公开投影](src/domain/project.ts) 裁剪隐藏端点和空目录后再计算语言与关系 |
| 知识关系 | [索引](src/relationships/index.ts) 按语言和版本组织时间、收录、思想前后关系、反向引用和月份首项 |
| 页面 | [路由](src/publication/routes.ts)、[阅读模型](src/publication/reading.ts)、[静态入口](src/pages)、[四组页面组件](src/views)。页面只接收投影 |
| 视觉与渲染 | [设计参数](src/design-system/appearance.mjs)、[共享书封](src/views/library/BookCover.astro)、[演示注册表](src/contracts/figures.ts)。布面为三档原图，文字为真实排版 |
| 动效 | [导航与挂载](src/site/navigation.ts)、[页面转场](src/site/page-transition.ts)、[轨迹绘制](src/views/trajectory/stream.ts)、[图形运行时](src/graphics/figures/mount-figures.ts)。换页中止旧监听、观察器与图形实例 |
| 阅读 | [标签页历史](src/site/navigation-history.ts)、[进度与书签](src/browser/reading-state.ts)、[阅读控件](src/views/reader/controls.ts)。先验证实际来路，再选择文末目标 |
| 本机工具 | `workbench/server.mjs` 分流 Studio、Atelier 和预览。Studio 管理写作命令，Atelier 的画布直接加载生产模板 |
| 发布与检查 | [构建目标](src/contracts/workspace.mjs)、[产物检查](scripts/check.ts)、本地发布适配器、本机 Git 传输 |

## 存储和恢复

| 路径 | 归属及清理规则 |
| --- | --- |
| `.local/state/workspace.json` | 当前单会话工作稿。连同媒体备份；未编辑前无需创建 |
| `content/workspace.json`、`content/media/` | 私有内容仓库内的发布版本与图片。初次没有快照时只导入原站点的品牌名，不推断作者是否允许公开个人资料 |
| `.local/state/` | 工作稿、外观、快照、本机翻译设置、上次成功记录及未完成发布。不要清理。服务密钥只从本机环境读取 |
| `.local/fixtures/` | 独立样本的可编辑副本与起始快照。停服后移走该目录，下次启动可重新生成 |
| `public/` | 经批准的静态资源和字体许可。不得放私有素材 |
| `dist/`、`.local/build/` | 可重建输出。运行中不删除。`docs/` 是单独管理的 Pages 线上目录 |
| `workbench/studio/`、`workbench/atelier/` | 仅本机保留的工作台。不要随公开源码上传 |

锁定作者与站点两个仓库的分支和远端。上线前需要配置 Git 与 GitHub CLI。未处理的本地提交、远端前进或未经确认的候选变化会阻止上线。Git 推送包含分支历史，不能靠只暂存某个目录保护私有源码。

若一侧推送失败，或 Pages 还没有给出同一提交的成功结果，保留未完成记录。重新打开上线查看上次待完成的版本，再核对后重试。期间的新编辑不会被并入该快照。两个仓库有独立回执。服务无权自动回退远端。

## 验证

- `npm run typecheck` 运行 TypeScript 严格检查和 Astro 检查，`npm run lint` 运行 ESLint。
- `npm test` 检查内容、投影、图形和公开边界。本机执行 `node --test workbench/studio/tests/*.test.ts` 补查翻译适配器。
- 安装 Python Playwright 和 Chromium 后运行 `python3 tests/studio/verify.py`。独立临时工作区使用文件协议 Git 仓库、模拟的 GitHub 身份与部署回执，不读取真实内容。可按组运行，如 `python3 tests/studio/verify.py library reader studio release`。
- `capture` 记录 1440、768、390 像素布局，`motion` 录制真实翻盖和路径交接，`performance` 记录独立浏览器上下文的资源、渲染和十轮往返。证据留在 `.local/rebuild/visuals/`，不进入公开产物。

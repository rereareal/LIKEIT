# LIKEIT 架构说明

## 一、整体定位

LIKEIT 是一个面向 Coding Agent 创作与本地极简演讲的 Markdown 超集幻灯片系统。
整体采用「**TypeScript 渲染核 + Go 单文件 CLI**」的双层分离架构：

- **前端（`web/`）**：负责语法解析、块插件渲染、三栏工作台与播放器运行时，构建为纯静态产物；
- **后端（`cli/`）**：通过 `//go:embed` 将前端产物及离线三方依赖打入单个可执行文件，负责目录发现、HTTP 服务、SSE 热更新、语法校验与离线单文件导出。

## 二、目录职责

- **`web/src/parser/`**
  无 DOM 依赖的纯解析层：负责 `---` 分页切分（忽略代码块内分隔符）、`:::` 嵌套块展开、`|||` 分栏切分与图表数据解析。
- **`web/src/blocks/`**
  插件化块注册表（`BlockRegistry`）与内置块实现（`chapter`、`toc`、`cols`、`card`、`cards`、`timeline`、`badges`、`bars`、`pie`、`tabs`、`note`/`tip`/`warn`）。
- **`web/src/runtime/`**
  播放器与工作台运行时：三栏列表与实时预览（`picker.ts`）、章节大纲收集与填充（`outline.ts`）、四季与星夜生成式艺术画布（`artBackdrop.ts`）、字体与纹理切换（`appearance.ts`）、SSE 热更新（`liveReload.ts`）及主题/Mermaid 懒加载。
- **`web/vendor/`**
  本地化静态依赖（marked、highlight.js、KaTeX、Mermaid），保证断网与导出单文件时完整可用。
- **`cli/`**（Go 1.27 单二进制 CLI）
  - `discover.go`：递归扫描指定目录（默认 `./likeit`）中的 `*.likeit.md` 并按子目录分组；
  - `server.go`：内嵌静态服务、`/api/decks` 元数据接口与基于目录快照的 `/api/events` SSE 热更新；
  - `tui.go` / `ui.go`：终端 TTY 交互式可折叠树形界面（Bubble Tea + Lipgloss + Nerd Font）；
  - `check.go`：面向 Coding Agent 的静态语法校验器；
  - `build.go`：按需内嵌 KaTeX/Mermaid 并将相对路径图片转为 Data URI，导出独立 HTML。
- **`skill/SKILL.md`**
  面向 Coding Agent 的写作规范、排版密度约束与自检闭环指南。

## 三、构建与扩展流

1. 前端使用 **Oxlint** 检查代码质量，**TypeScript** 做类型校验，**Rolldown**（基于 Oxc）打包为单份 `web/dist/slides.js` 与 `web/dist/slides.css`，并同步至 `cli/embed/viewer/`；
2. Go 编译器将 `cli/embed/viewer/` 与 `cli/embed/spec.md` 一并嵌入 `bin/likeit`；
3. 新增语法块时，仅需在 `web/src/blocks/` 注册处理器并在 `cli/check.go` 的 `knownBlocks` 登记块名，执行 `make` 即可完成全量更新。

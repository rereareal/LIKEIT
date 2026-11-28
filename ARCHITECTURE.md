# LIKEIT 架构说明

## 一、整体定位

LIKEIT 是一个面向 Coding Agent 创作与本地极简演讲的 Markdown 超集幻灯片系统。
仓库以 **Node.js + TypeScript** 为主体，同时保留 `cli/` 作为可选的 **Go 单文件二进制分发**包装层：

- **前端源码与资源（`src/`）**：包含语法解析、块插件注册表、三栏工作台、播放器运行时以及离线三方依赖；
- **脚本与服务入口（`scripts/`）**：`server.mjs` 在启动时通过 Rolldown（Oxc）内存打包前端，直接提供预览、SSE 热更新、`check` 与 `spec`，不在磁盘残留 `dist/` 目录；
- **可选 Go 发行版（`cli/`）**：执行 `pnpm build:bin` 时临时生成嵌入资源并编译为单个 `bin/likeit` 可执行文件，随后自动清理中间产物。

## 二、目录结构

```text
.
├── package.json          # 项目配置与统一入口脚本
├── tsconfig.json         # TypeScript 配置
├── src/                  # 前端源码与静态资源
│   ├── index.html        # 页面骨架
│   ├── slides.css        # 基础幻灯片样式
│   ├── main.ts           # 播放器入口
│   ├── parser/           # 无 DOM 依赖的纯解析层（分页、::: 块、||| 分栏）
│   ├── blocks/           # 插件化 BlockRegistry 与内置排版块
│   ├── runtime/          # 三栏工作台、章节大纲、生成式艺术画布、热更新
│   ├── styles/           # 工作台与主题样式
│   └── vendor/           # 离线静态依赖（marked、highlight.js、KaTeX、Mermaid）
├── tests/                # 单元测试
├── scripts/              # Node 入口与构建调度脚本
│   ├── server.mjs        # 默认 Node CLI（内存打包 + HTTP/SSE + check + spec）
│   ├── build.mjs         # Go 二进制专用的静态资源打包脚本
│   └── task.mjs          # build:bin / test:cli / clean 任务调度
├── cli/                  # [可选] Go 1.27 单二进制发行版（TUI + check + build）
├── skills/               # Agent Skills 标准包（skills/likeit/SKILL.md）
├── likeit/               # 默认讲稿目录（含 example.likeit.md 完整语法示例）
├── README.md
└── ARCHITECTURE.md
```

## 三、开发与扩展

1. 本地使用只需 `pnpm install` + `pnpm start`，修改 `src/` 后重启即可生效；
2. 需要发布独立二进制时运行 `pnpm build:bin`，编译完成后仅保留 `bin/likeit`，无临时构建目录残留；
3. 新增语法块时，在 `src/blocks/` 注册处理器并在校验器中登记块名即可。

# LIKEIT

面向 Coding Agent 创作与极简演讲的 Markdown 幻灯片工具。基于 **Node.js + TypeScript** 开箱即用（`*.likeit.md`），同时保留可选的 **Go 单文件二进制分发**（带交互式终端 TUI 与单文件 HTML 导出）。

## 特性

- **零构建直接运行**：`pnpm install` 后运行 `pnpm start` 即可内存打包并启动预览服务，无冗余构建产物。
- **三栏工作台与折叠分组**：默认读取 `./likeit` 目录（可用 `--dir` 指定），按子文件夹自动分组，支持右侧实时页面预览与章节大纲联动。
- **四季星夜艺术主题**：内置五套非重复生成式艺术背景与五套人文排版字体，放映翻页时可自动流转纹理。
- **实时热更新**：基于 SSE 监听目录变更，Agent 修改讲稿保存后浏览器自动停留在当前页刷新。
- **Agent 友好闭环**：提供 [skills/likeit/SKILL.md](skills/likeit/SKILL.md)、`spec` 语法速查与 `check` 静态校验。
- **可选单二进制发行（Go）**：通过 `pnpm build:bin` 将前端资源与离线依赖内嵌进单个 `bin/likeit` 可执行文件，额外提供 Nerd Font 交互式 TUI 与 `build` 单文件 HTML 导出。

## 快速开始

```bash
pnpm install             # 安装依赖
pnpm start               # 启动预览（自动读取 ./likeit/ 下的示例讲稿）
```

常用命令：

```bash
pnpm start -- check                    # 静态校验 ./likeit/ 下的讲稿语法
pnpm start -- spec                     # 输出精简语法规范
pnpm test                              # 运行 Oxlint、类型检查与单元测试
```

### 可选：编译独立 Go 二进制分发

如果目标机器没有 Node 环境，或希望使用终端交互式 TUI 与单文件 HTML 导出（需安装 Go 1.27+）：

```bash
pnpm build:bin           # 编译单文件二进制至 bin/likeit（自动清理临时嵌入产物）
./bin/likeit             # 启动交互式 TUI
./bin/likeit build likeit/example.likeit.md -o out.html
```

## 播放快捷键

| 按键 | 作用 |
| --- | --- |
| `→` `↓` `空格` / 滚轮 | 下一页 |
| `←` `↑` / 滚轮 | 上一页 |
| `F` | 全屏 |
| `O` | 缩略图概览 |
| `T` | 目录面板 |
| `M` | 等比 / 拉伸 切换 |
| `D` | 深色 / 浅色 切换 |
| `L` | 返回三栏列表页 |

## 文档与 Agent 集成

- 完整语法示例：[likeit/example.likeit.md](likeit/example.likeit.md)
- 系统架构说明：[ARCHITECTURE.md](ARCHITECTURE.md)
- Agent Skill：将 [skills/likeit/SKILL.md](skills/likeit/SKILL.md) 安装到你的 Agent 全局 skills 目录（或通过 `npx skills add`）即可直接使用。

# LIKEIT

面向 Coding Agent 创作与极简演讲的 Markdown 幻灯片工具。用 `*.likeit.md` 编写，单个 Go 二进制即可实现交互式浏览、实时热更新、静态语法校验与离线单文件导出。

## 特性

- **单二进制零依赖**：Go 通过 `//go:embed` 内嵌全部前端播放器与本地化依赖（marked、highlight.js、KaTeX、Mermaid）。
- **三栏工作台与折叠分组**：默认读取 `./likeit` 目录（可用 `--dir` 指定），按子文件夹自动分组，支持右侧实时页面预览与章节大纲联动。
- **交互式终端界面**：在终端运行 `likeit` 启动 Nerd Font 装饰的可折叠树形 TUI，支持直接打开浏览器、就地校验与导出。
- **四季星夜艺术主题**：内置五套非重复生成式艺术背景与五套人文排版字体，放映翻页时可自动流转纹理。
- **实时热更新**：基于 SSE 监听目录变更，Agent 修改讲稿保存后浏览器自动停留在当前页刷新。
- **Agent 友好闭环**：提供 [skill/SKILL.md](skill/SKILL.md)、`likeit spec` 语法速查与 `likeit check` 静态校验。
- **单文件导出**：`likeit build` 将讲稿、样式、脚本与相对路径图片打包为独立 HTML，离线双击即可放映。

## 快速开始

### 构建

```bash
cd web && pnpm install
cd .. && make
```

构建产物位于 `bin/likeit`，可放入 `PATH`（如 `~/.local/bin/likeit`）全局使用。

### 常用命令

```bash
likeit                                    # 浏览 ./likeit 下的所有 *.likeit.md
likeit --dir .                            # 浏览当前目录（例如预览根目录下的 example.likeit.md）
likeit check example.likeit.md            # 静态校验讲稿语法
likeit build example.likeit.md -o out.html
likeit spec                               # 输出精简语法规范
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

- 完整语法示例：[example.likeit.md](example.likeit.md)
- 系统架构说明：[ARCHITECTURE.md](ARCHITECTURE.md)
- Agent Skill：将 [skill/SKILL.md](skill/SKILL.md) 安装到你的 Agent 全局 skills 目录即可直接使用。

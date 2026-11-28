# LIKEIT

面向 Coding Agent 创作与极简演讲的 Markdown 幻灯片工具

---

## 目录

::: toc pages
:::

---

::: chapter 基础排版与结构
用最简洁的纯文本语法组织一页讲稿
:::

---

## 为什么选择 LIKEIT

::: cards 3
### Agent 优先
内置 `SKILL.md` 与 `likeit check`，AI 生成后可自动校验语法闭环

|||

### 单二进制分发
Go `embed` 内嵌全部前端资源，零依赖运行，自带 SSE 实时热更新

|||

### 插件化扩展
`BlockRegistry` 解耦解析与渲染，新增排版语法无需改动核心引擎
:::

::: tip
保存 `.likeit.md` 后，浏览器会自动停留在当前页刷新预览。
:::

---

## 提示框与状态标签

::: cols 1.2fr 1fr
::: note
**普通说明（note）**：适合补充背景上下文与设计约定。
:::

::: tip
**最佳实践（tip）**：适合强调推荐做法与关键收益。
:::

::: warn
**注意事项（warn）**：适合提示边界条件、兼容性或潜在风险。
:::

|||

::: card 状态标签（badges）
::: badges
ok 语法校验通过
info 支持深浅色切换
warn 注意单页密度
bad 禁止未闭合块
:::

支持在同一页中自由嵌套卡片、分栏与标签。
:::
:::

---

::: chapter 数据、流程与交互
图表、时间线、公式与多标签选项卡
:::

---

## 柱状图与环形图

::: cols 1fr 1fr
::: bars 启动耗时对比
Likeit Go CLI | 12ms
传统前端脚手架 | 480ms
:::

|||

::: pie 讲稿内容构成
核心观点 | 50
架构图示 | 30
代码示例 | 20
:::
:::

---

## 流程图与时间线

::: cols 1.3fr 1fr
```mermaid
flowchart LR
  A[Coding Agent] -->|编写 *.likeit.md| B[likeit check]
  B -->|校验通过| C[likeit 本地服务]
  C -->|SSE 热更新| D[浏览器放映]
  C -->|likeit build| E[单文件 HTML]
```

|||

::: timeline
1. **需求与大纲**：确定章节结构与每页要点
2. **编写与自检**：生成讲稿并运行 `likeit check`
3. **预览与交付**：浏览器全屏放映或导出单文件 HTML
:::
:::

---

## 选项卡与公式代码

::: tabs 交互式选项卡 | 代码与公式示例
放映时可直接点击标签切换内容，页面会自动重新计算字号与排版。

|||

支持代码高亮与 KaTeX 数学公式，如 $E = mc^2$：

```go
func main() {
    fmt.Println("Hello, LIKEIT!")
}
```
:::

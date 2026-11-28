package main

import (
	"fmt"
	"os"

	"github.com/charmbracelet/lipgloss"
	"github.com/mattn/go-isatty"
)

// Nerd Font 图标（Material Design / Octicons 常用字形）
const (
	iconBrand      = "󰐨"
	iconFolderOpen = "󰝰"
	iconFolderShut = "󰉋"
	iconFile       = "󰈙"
	iconGlobe      = "󰖟"
	iconReload     = "󰑐"
	iconCheck      = "󰄬"
	iconError      = "󰅖"
	iconBuild      = "󰆓"
	iconChevronR   = ""
	iconChevronD   = ""
)

var (
	styleBrand  = lipgloss.NewStyle().Bold(true).Foreground(lipgloss.Color("#8B5CF6"))
	styleTitle  = lipgloss.NewStyle().Bold(true).Foreground(lipgloss.Color("#E5E7EB"))
	styleMuted  = lipgloss.NewStyle().Foreground(lipgloss.Color("#6B7280"))
	styleDim    = lipgloss.NewStyle().Foreground(lipgloss.Color("#9CA3AF"))
	styleAccent = lipgloss.NewStyle().Foreground(lipgloss.Color("#A78BFA"))
	styleOK     = lipgloss.NewStyle().Foreground(lipgloss.Color("#10B981"))
	styleWarn   = lipgloss.NewStyle().Foreground(lipgloss.Color("#F59E0B"))
	styleErr    = lipgloss.NewStyle().Foreground(lipgloss.Color("#EF4444"))
	styleKey    = lipgloss.NewStyle().Bold(true).Foreground(lipgloss.Color("#C4B5FD"))
	styleRowSel = lipgloss.NewStyle().Bold(true).Foreground(lipgloss.Color("#FFFFFF")).Background(lipgloss.Color("#4C1D95"))
	styleBox    = lipgloss.NewStyle().Border(lipgloss.RoundedBorder()).BorderForeground(lipgloss.Color("#374151")).Padding(0, 1)
)

func isTerminal() bool {
	fd := os.Stdout.Fd()
	return isatty.IsTerminal(fd) || isatty.IsCygwinTerminal(fd)
}

func printHelp() {
	if !isTerminal() {
		fmt.Printf(`Likeit v%s

Usage:
  likeit [name] [flags]
  likeit check [target]
  likeit build <file> [-o output.html]
  likeit spec

Flags:
  --dir <path>    Deck directory (default ./likeit)
  --port <num>    Server port (default 8000)
  --no-open       Do not open browser automatically
  -h, --help      Show help
`, version)
		return
	}

	header := styleBrand.Render(iconBrand+" LIKEIT") + " " + styleMuted.Render("v"+version)
	cmd := func(c, desc string) string {
		return "  " + styleAccent.Width(24).Render(c) + styleDim.Render(desc)
	}
	flag := func(f, desc string) string {
		return "  " + styleKey.Width(18).Render(f) + styleDim.Render(desc)
	}

	fmt.Println()
	fmt.Println("  " + header)
	fmt.Println()
	fmt.Println("  " + styleMuted.Render("命令"))
	fmt.Println(cmd("likeit [name]", "启动交互式列表或打开讲稿"))
	fmt.Println(cmd("likeit check [target]", "校验讲稿语法"))
	fmt.Println(cmd("likeit build <file>", "导出独立 HTML"))
	fmt.Println(cmd("likeit spec", "输出语法规范"))
	fmt.Println()
	fmt.Println("  " + styleMuted.Render("选项"))
	fmt.Println(flag("--dir <path>", "讲稿目录（默认 ./likeit）"))
	fmt.Println(flag("--port <num>", "监听端口（默认 8000）"))
	fmt.Println(flag("--no-open", "不自动打开浏览器"))
	fmt.Println(flag("-h, --help", "显示帮助"))
	fmt.Println()
}

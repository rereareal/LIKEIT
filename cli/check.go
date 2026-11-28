package main

import (
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
)

var knownBlocks = map[string]bool{
	"chapter":  true,
	"toc":      true,
	"cols":     true,
	"grid":     true,
	"card":     true,
	"cards":    true,
	"timeline": true,
	"badges":   true,
	"bars":     true,
	"pie":      true,
	"donut":    true,
	"tabs":     true,
	"note":     true,
	"tip":      true,
	"warn":     true,
}

var (
	reFence     = regexp.MustCompile(`^\s*(?:` + "```" + `+|~~~+)`)
	reOpenBlock = regexp.MustCompile(`^:::\s*([a-zA-Z][\w-]*)(?:\s+(.*))?\s*$`)
	reCloseBlk  = regexp.MustCompile(`^:::\s*$`)
	reSlideSep  = regexp.MustCompile(`^\s*---+\s*$`)
	reChartRow  = regexp.MustCompile(`^(.*?)[|｜]([^|｜]*)$`)
	reNonNum    = regexp.MustCompile(`[^0-9.\-]`)
)

type CheckIssue struct {
	File    string
	Line    int
	Message string
}

type openBlockFrame struct {
	kind      string
	line      int
	bodyLines []string
}

func checkDeckContent(filePath, content string) []CheckIssue {
	var issues []CheckIssue
	lines := strings.Split(strings.ReplaceAll(content, "\r\n", "\n"), "\n")

	if strings.TrimSpace(content) == "" {
		return []CheckIssue{{File: filePath, Line: 1, Message: "文件内容为空"}}
	}

	inFence := false
	fenceChar := byte(0)
	var stack []openBlockFrame

	for i, line := range lines {
		lineNo := i + 1

		if m := reFence.FindString(line); m != "" {
			trimmed := strings.TrimSpace(m)
			ch := trimmed[0]
			if !inFence {
				inFence = true
				fenceChar = ch
			} else if ch == fenceChar {
				inFence = false
			}
			if len(stack) > 0 {
				stack[len(stack)-1].bodyLines = append(stack[len(stack)-1].bodyLines, line)
			}
			continue
		}
		if inFence {
			if len(stack) > 0 {
				stack[len(stack)-1].bodyLines = append(stack[len(stack)-1].bodyLines, line)
			}
			continue
		}

		if reSlideSep.MatchString(line) && len(stack) > 0 {
			top := stack[len(stack)-1]
			issues = append(issues, CheckIssue{
				File:    filePath,
				Line:    lineNo,
				Message: fmt.Sprintf("分页符 --- 出现在未闭合的 ::: %s（第 %d 行）内部", top.kind, top.line),
			})
			stack = nil
			continue
		}

		if reCloseBlk.MatchString(line) {
			if len(stack) == 0 {
				issues = append(issues, CheckIssue{
					File:    filePath,
					Line:    lineNo,
					Message: "多余的闭合标记 :::（没有对应的开始块）",
				})
				continue
			}
			frame := stack[len(stack)-1]
			stack = stack[:len(stack)-1]
			issues = append(issues, validateBlockBody(filePath, frame)...)
			continue
		}

		if m := reOpenBlock.FindStringSubmatch(line); m != nil {
			kind := strings.ToLower(m[1])
			if !knownBlocks[kind] {
				issues = append(issues, CheckIssue{
					File:    filePath,
					Line:    lineNo,
					Message: fmt.Sprintf("未知语法块 ::: %s", kind),
				})
			}
			stack = append(stack, openBlockFrame{kind: kind, line: lineNo})
			continue
		}

		if len(stack) > 0 {
			stack[len(stack)-1].bodyLines = append(stack[len(stack)-1].bodyLines, line)
		}
	}

	if inFence {
		issues = append(issues, CheckIssue{
			File:    filePath,
			Line:    len(lines),
			Message: "存在未闭合的代码块（``` 或 ~~~）",
		})
	}

	for _, frame := range stack {
		issues = append(issues, CheckIssue{
			File:    filePath,
			Line:    frame.line,
			Message: fmt.Sprintf("未闭合的语法块 ::: %s（缺少对应的 :::）", frame.kind),
		})
	}

	return issues
}

func validateBlockBody(filePath string, frame openBlockFrame) []CheckIssue {
	var issues []CheckIssue
	switch frame.kind {
	case "bars", "pie", "donut":
		validRows := 0
		for _, raw := range frame.bodyLines {
			t := strings.TrimSpace(raw)
			if t == "" {
				continue
			}
			m := reChartRow.FindStringSubmatch(t)
			if m == nil || strings.TrimSpace(m[1]) == "" {
				continue
			}
			numStr := reNonNum.ReplaceAllString(strings.TrimSpace(m[2]), "")
			if v, err := strconv.ParseFloat(numStr, 64); err == nil && (frame.kind == "bars" || v > 0) {
				validRows++
			}
		}
		if validRows == 0 {
			issues = append(issues, CheckIssue{
				File:    filePath,
				Line:    frame.line,
				Message: fmt.Sprintf("::: %s 缺少有效的「标签 | 数值」数据行", frame.kind),
			})
		}
	case "badges":
		nonEmpty := 0
		for _, raw := range frame.bodyLines {
			if strings.TrimSpace(raw) != "" {
				nonEmpty++
			}
		}
		if nonEmpty == 0 {
			issues = append(issues, CheckIssue{
				File:    filePath,
				Line:    frame.line,
				Message: "::: badges 内容为空，需要「ok / info / warn / bad + 文字」",
			})
		}
	}
	return issues
}

func runCheck(target string, defaultDir string) int {
	var files []string

	if target != "" {
		info, err := os.Stat(target)
		if err != nil {
			fmt.Fprintf(os.Stderr, "错误：找不到 %s：%v\n", target, err)
			return 1
		}
		if info.IsDir() {
			decks, err := discoverDecks(target)
			if err != nil {
				fmt.Fprintf(os.Stderr, "错误：扫描目录失败：%v\n", err)
				return 1
			}
			for _, d := range decks {
				files = append(files, filepath.Join(target, filepath.FromSlash(d.Path)))
			}
		} else {
			files = append(files, target)
		}
	} else {
		decks, err := discoverDecks(defaultDir)
		if err != nil {
			fmt.Fprintf(os.Stderr, "错误：扫描目录失败：%v\n", err)
			return 1
		}
		for _, d := range decks {
			files = append(files, filepath.Join(defaultDir, filepath.FromSlash(d.Path)))
		}
	}

	if len(files) == 0 {
		fmt.Printf("未找到 %s 文件。\n", "*"+deckExt)
		return 0
	}

	totalIssues := 0
	for _, f := range files {
		data, err := os.ReadFile(f)
		if err != nil {
			fmt.Fprintf(os.Stderr, "%s:1: 无法读取文件：%v\n", f, err)
			totalIssues++
			continue
		}
		issues := checkDeckContent(f, string(data))
		for _, iss := range issues {
			fmt.Fprintf(os.Stderr, "%s:%d: %s\n", iss.File, iss.Line, iss.Message)
			totalIssues++
		}
	}

	if totalIssues > 0 {
		fmt.Fprintf(os.Stderr, "\n%s 共 %d 个文件，发现 %d 个问题\n", styleErr.Render(iconError), len(files), totalIssues)
		return 1
	}

	fmt.Printf("%s 共 %d 个文件，校验通过\n", styleOK.Render(iconCheck), len(files))
	return 0
}

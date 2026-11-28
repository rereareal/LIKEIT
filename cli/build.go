package main

import (
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io/fs"
	"mime"
	"os"
	"path/filepath"
	"regexp"
	"strings"
)

var (
	reMdImage   = regexp.MustCompile(`(!\[[^\]]*\]\()([^)\s]+)(\))`)
	reHasMath   = regexp.MustCompile(`(\$\$|\\\(|\\\[|\$[^$\n]+\$)`)
	reHasMermaid = regexp.MustCompile("(?m)^\\s*```\\s*mermaid\\b")
)

func readEmbeddedText(vfs fs.FS, path string) (string, error) {
	b, err := fs.ReadFile(vfs, path)
	if err != nil {
		return "", err
	}
	return string(b), nil
}

// inlineRelativeImages 把 Markdown 中指向本地相对路径的图片转成 data URI，确保导出单文件完全离线可用。
func inlineRelativeImages(md, mdDir string) string {
	return reMdImage.ReplaceAllStringFunc(md, func(match string) string {
		parts := reMdImage.FindStringSubmatch(match)
		if len(parts) != 4 {
			return match
		}
		src := parts[2]
		lower := strings.ToLower(src)
		if strings.HasPrefix(lower, "http://") ||
			strings.HasPrefix(lower, "https://") ||
			strings.HasPrefix(lower, "data:") ||
			strings.HasPrefix(lower, "/") {
			return match
		}

		imgPath := filepath.Join(mdDir, filepath.FromSlash(src))
		data, err := os.ReadFile(imgPath)
		if err != nil {
			return match
		}
		ct := mime.TypeByExtension(filepath.Ext(imgPath))
		if ct == "" {
			ct = "application/octet-stream"
		}
		b64 := base64.StdEncoding.EncodeToString(data)
		return parts[1] + "data:" + ct + ";base64," + b64 + parts[3]
	})
}

func readFileBytes(path string) ([]byte, error) {
	return os.ReadFile(path)
}

func runBuild(inputFile, outputFile string) int {
	if outputFile == "" {
		absIn, err := filepath.Abs(inputFile)
		if err != nil {
			fmt.Fprintf(os.Stderr, "%s %v\n", styleErr.Render(iconError), err)
			return 1
		}
		outputFile = trimDeckExt(filepath.Base(absIn)) + ".html"
	}
	if err := buildStandaloneHTML(inputFile, outputFile); err != nil {
		fmt.Fprintf(os.Stderr, "%s %v\n", styleErr.Render(iconError), err)
		return 1
	}
	fmt.Printf("%s 已导出 → %s\n", styleOK.Render(iconBuild), outputFile)
	return 0
}

func buildStandaloneHTML(inputFile, outputFile string) error {
	absIn, err := filepath.Abs(inputFile)
	if err != nil {
		return err
	}
	rawBytes, err := os.ReadFile(absIn)
	if err != nil {
		return fmt.Errorf("无法读取 %s：%w", inputFile, err)
	}

	md := inlineRelativeImages(string(rawBytes), filepath.Dir(absIn))
	title := extractTitle(absIn, trimDeckExt(filepath.Base(absIn)))

	vfs := viewerFS()
	hljsCSS, err := readEmbeddedText(vfs, "vendor/highlight-github.css")
	if err != nil {
		return err
	}
	slidesCSS, err := readEmbeddedText(vfs, "slides.css")
	if err != nil {
		return err
	}
	markedJS, err := readEmbeddedText(vfs, "vendor/marked.min.js")
	if err != nil {
		return err
	}
	hljsJS, err := readEmbeddedText(vfs, "vendor/highlight.min.js")
	if err != nil {
		return err
	}
	slidesJS, err := readEmbeddedText(vfs, "slides.js")
	if err != nil {
		return err
	}

	var extraCSS strings.Builder
	var extraJS strings.Builder

	if reHasMath.MatchString(md) {
		if katexCSS, err := readEmbeddedText(vfs, "vendor/katex/katex.min.css"); err == nil {
			extraCSS.WriteString("<style>\n" + katexCSS + "\n</style>\n")
		}
		if katexJS, err := readEmbeddedText(vfs, "vendor/katex/katex.min.js"); err == nil {
			extraJS.WriteString("<script>\n" + katexJS + "\n</script>\n")
		}
		if autoRenderJS, err := readEmbeddedText(vfs, "vendor/katex/auto-render.min.js"); err == nil {
			extraJS.WriteString("<script>\n" + autoRenderJS + "\n</script>\n")
		}
	}

	if reHasMermaid.MatchString(md) {
		if mermaidJS, err := readEmbeddedText(vfs, "vendor/mermaid/mermaid.min.js"); err == nil {
			extraJS.WriteString("<script>\n" + mermaidJS + "\n</script>\n")
		}
	}

	mdJSON, err := json.Marshal(md)
	if err != nil {
		return err
	}
	safeJSON := strings.ReplaceAll(string(mdJSON), "</", "<\\/")

	var html strings.Builder
	html.WriteString("<!doctype html>\n<html lang=\"zh-CN\">\n<head>\n<meta charset=\"utf-8\">\n")
	html.WriteString("<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n")
	html.WriteString("<title>" + escapeHTMLText(title) + "</title>\n")
	html.WriteString(`<script>try{if(localStorage.getItem('likeit-theme')==='dark'){document.documentElement.dataset.theme='dark';}}catch{}</script>` + "\n")
	html.WriteString("<style>\n" + hljsCSS + "\n</style>\n")
	html.WriteString(extraCSS.String())
	html.WriteString("<style>\n" + slidesCSS + "\n</style>\n")
	html.WriteString("</head>\n<body>\n")
	html.WriteString(`<canvas id="ambient-bg" aria-hidden="true"></canvas>
<div id="picker" hidden></div>
<div id="stage"><div id="deck"></div></div>
<div id="hud"><span id="pageno"></span></div>
<div id="hint">← → 翻页 · T 目录 · F 全屏 · O 概览 · M 缩放 · D 深色</div>
<div id="controls">
  <button id="toc-toggle" class="icon-btn" type="button" title="目录（T）" aria-label="目录"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></svg></button>
  <button id="fit-toggle" class="icon-btn" type="button" title="切换等比 / 拉伸（M）" aria-label="切换填充方式"></button>
  <button id="theme-toggle" class="icon-btn" type="button" title="切换深色 / 浅色模式（D）" aria-label="切换深色模式"></button>
</div>
<div id="toc-panel" hidden>
  <div class="toc-card" role="dialog" aria-modal="true" aria-label="目录">
    <header class="toc-card-head">
      <span class="toc-card-title">目录</span>
      <button id="toc-close" type="button" aria-label="关闭目录">×</button>
    </header>
    <div id="toc-body" class="toc-card-body"></div>
  </div>
</div>
<div id="error" hidden><h2>渲染失败</h2><p id="error-msg"></p></div>
`)
	html.WriteString("<script>window.__LIKEIT_STANDALONE__ = true; window.__LIKEIT_EMBEDDED_MD__ = " + safeJSON + ";</script>\n")
	html.WriteString("<script>\n" + markedJS + "\n</script>\n")
	html.WriteString("<script>\n" + hljsJS + "\n</script>\n")
	html.WriteString(extraJS.String())
	html.WriteString("<script>\n" + slidesJS + "\n</script>\n")
	html.WriteString("</body>\n</html>\n")

	if err := os.WriteFile(outputFile, []byte(html.String()), 0o644); err != nil {
		return fmt.Errorf("写入 %s 失败：%w", outputFile, err)
	}
	return nil
}

func escapeHTMLText(s string) string {
	r := strings.NewReplacer("&", "&amp;", "<", "&lt;", ">", "&gt;", `"`, "&quot;")
	return r.Replace(s)
}

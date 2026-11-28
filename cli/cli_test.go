package main

import (
	"os"
	"path/filepath"
	"testing"
)

func TestDiscoverDecksGroupingAndSorting(t *testing.T) {
	dir := t.TempDir()
	files := map[string]string{
		"welcome.likeit.md":        "# 欢迎使用\n",
		"arch/overview.likeit.md":  "# 系统架构\n",
		"arch/storage.likeit.md":   "# 存储设计\n",
		"weekly/w01.likeit.md":     "# 第一周复盘\n",
		"ignored.md":               "# 普通文档不应被扫描\n",
		".hidden/secret.likeit.md": "# 隐藏目录不应被扫描\n",
	}
	for rel, content := range files {
		full := filepath.Join(dir, filepath.FromSlash(rel))
		if err := os.MkdirAll(filepath.Dir(full), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(full, []byte(content), 0o644); err != nil {
			t.Fatal(err)
		}
	}

	decks, err := discoverDecks(dir)
	if err != nil {
		t.Fatal(err)
	}
	if len(decks) != 4 {
		t.Fatalf("expected 4 decks, got %d: %+v", len(decks), decks)
	}
	if decks[0].Group != "" || decks[0].Title != "欢迎使用" {
		t.Fatalf("expected root deck first, got %+v", decks[0])
	}
	if decks[1].Group != "arch" || decks[2].Group != "arch" || decks[3].Group != "weekly" {
		t.Fatalf("unexpected grouping order: %+v", decks)
	}
}

func TestCheckDeckContent(t *testing.T) {
	valid := "# 封面\n\n---\n\n## 内容\n\n::: cols 1fr 1fr\n左\n|||\n右\n:::\n"
	if issues := checkDeckContent("ok.likeit.md", valid); len(issues) != 0 {
		t.Fatalf("expected no issues, got %+v", issues)
	}

	broken := "## 坏例子\n\n::: unknown\nhi\n:::\n\n::: card 未闭合\n内容\n"
	issues := checkDeckContent("bad.likeit.md", broken)
	if len(issues) != 2 {
		t.Fatalf("expected 2 issues, got %d: %+v", len(issues), issues)
	}
}

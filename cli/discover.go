package main

import (
	"bufio"
	"io/fs"
	"os"
	"path/filepath"
	"sort"
	"strings"
)

const deckExt = ".likeit.md"

type DeckItem struct {
	Path     string `json:"path"`     // 相对路径（统一用 / 分隔）
	Name     string `json:"name"`     // 文件名
	Group    string `json:"group"`    // 子文件夹路径，根目录为 ""
	Title    string `json:"title"`    // 文档首个 # 标题或去后缀文件名
	Subtitle string `json:"subtitle"` // 首页副标题/首段摘要，用于画廊 16:9 封面卡预览
	Slides   int    `json:"slides"`   // 总页数
}

type DeckListResponse struct {
	Root  string     `json:"root"`
	Decks []DeckItem `json:"decks"`
}

func isDeckFile(name string) bool {
	return strings.HasSuffix(strings.ToLower(name), deckExt) && !strings.HasPrefix(name, ".")
}

func trimDeckExt(name string) string {
	lower := strings.ToLower(name)
	if strings.HasSuffix(lower, deckExt) {
		return name[:len(name)-len(deckExt)]
	}
	return name
}

func extractTitle(fullPath, fallback string) string {
	title, _, _ := extractDeckMeta(fullPath, fallback)
	return title
}

func extractDeckMeta(fullPath, fallback string) (title string, subtitle string, slideCount int) {
	title = fallback
	slideCount = 1

	f, err := os.Open(fullPath)
	if err != nil {
		return title, "", slideCount
	}
	defer f.Close()

	scanner := bufio.NewScanner(f)
	inFence := false
	fenceChar := byte(0)
	inFirstSlide := true
	foundTitle := false
	hasContent := false

	for scanner.Scan() {
		line := scanner.Text()
		trimmed := strings.TrimSpace(line)

		if strings.HasPrefix(trimmed, "```") || strings.HasPrefix(trimmed, "~~~") {
			ch := trimmed[0]
			if !inFence {
				inFence = true
				fenceChar = ch
			} else if ch == fenceChar {
				inFence = false
			}
			hasContent = true
			continue
		}
		if inFence {
			continue
		}

		if reSlideSep.MatchString(line) {
			inFirstSlide = false
			slideCount++
			continue
		}

		if trimmed == "" {
			continue
		}
		hasContent = true

		if !foundTitle && strings.HasPrefix(trimmed, "# ") {
			t := strings.TrimSpace(strings.TrimPrefix(trimmed, "# "))
			if t != "" {
				title = t
				foundTitle = true
			}
			continue
		}

		if inFirstSlide && foundTitle && subtitle == "" && !strings.HasPrefix(trimmed, ":::") && !strings.HasPrefix(trimmed, "![") {
			sub := strings.TrimLeft(trimmed, "#> ")
			if sub != "" {
				subtitle = sub
			}
		}
	}

	if !hasContent {
		slideCount = 0
	}
	return title, subtitle, slideCount
}

// discoverDecks 递归扫描指定目录（默认 ./likeit）中的所有 *.likeit.md，
// 跳过隐藏目录/文件，按「根目录优先 + 子目录字母序 + 文件名字母序」排序。
func discoverDecks(root string) ([]DeckItem, error) {
	info, err := os.Stat(root)
	if err != nil {
		if os.IsNotExist(err) {
			return []DeckItem{}, nil
		}
		return nil, err
	}
	if !info.IsDir() {
		return []DeckItem{}, nil
	}

	var decks []DeckItem
	err = filepath.WalkDir(root, func(p string, d fs.DirEntry, walkErr error) error {
		if walkErr != nil {
			return nil
		}
		name := d.Name()
		if p != root && strings.HasPrefix(name, ".") {
			if d.IsDir() {
				return filepath.SkipDir
			}
			return nil
		}
		if d.IsDir() {
			return nil
		}
		if !isDeckFile(name) {
			return nil
		}

		rel, err := filepath.Rel(root, p)
		if err != nil {
			return nil
		}
		relSlash := filepath.ToSlash(rel)
		dir := filepath.ToSlash(filepath.Dir(rel))
		if dir == "." {
			dir = ""
		}

		title, subtitle, slides := extractDeckMeta(p, trimDeckExt(name))
		decks = append(decks, DeckItem{
			Path:     relSlash,
			Name:     name,
			Group:    dir,
			Title:    title,
			Subtitle: subtitle,
			Slides:   slides,
		})
		return nil
	})
	if err != nil {
		return nil, err
	}

	sort.Slice(decks, func(i, j int) bool {
		gi, gj := decks[i].Group, decks[j].Group
		if gi != gj {
			if gi == "" {
				return true
			}
			if gj == "" {
				return false
			}
			return strings.ToLower(gi) < strings.ToLower(gj)
		}
		return strings.ToLower(decks[i].Name) < strings.ToLower(decks[j].Name)
	})

	return decks, nil
}

// findDeck 按精确相对路径、精确文件名或模糊前缀/包含匹配查找讲稿。
func findDeck(root, query string) (matched *DeckItem, candidates []DeckItem, err error) {
	decks, err := discoverDecks(root)
	if err != nil {
		return nil, nil, err
	}

	q := strings.TrimSpace(filepath.ToSlash(query))
	qLower := strings.ToLower(q)
	qWithExt := qLower
	if !strings.HasSuffix(qWithExt, deckExt) {
		qWithExt += deckExt
	}

	for i := range decks {
		pLower := strings.ToLower(decks[i].Path)
		nLower := strings.ToLower(decks[i].Name)
		if pLower == qLower || pLower == qWithExt || nLower == qLower || nLower == qWithExt {
			return &decks[i], nil, nil
		}
	}

	needle := strings.ToLower(trimDeckExt(q))
	var matches []DeckItem
	for _, d := range decks {
		stemPath := strings.ToLower(trimDeckExt(d.Path))
		stemName := strings.ToLower(trimDeckExt(d.Name))
		if strings.HasPrefix(stemName, needle) || strings.Contains(stemPath, needle) {
			matches = append(matches, d)
		}
	}

	if len(matches) == 1 {
		return &matches[0], nil, nil
	}
	return nil, matches, nil
}

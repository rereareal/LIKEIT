package main

import (
	"fmt"
	"net/url"
	"path/filepath"
	"strings"
	"time"

	tea "github.com/charmbracelet/bubbletea"
)

type tuiRowKind int

const (
	rowGroup tuiRowKind = iota
	rowDeck
)

type tuiRow struct {
	kind  tuiRowKind
	group string
	count int
	deck  DeckItem
}

type reloadTickMsg struct {
	decks []DeckItem
	at    time.Time
}

type tuiModel struct {
	root      string
	baseURL   string
	decks     []DeckItem
	collapsed map[string]bool
	rows      []tuiRow
	cursor    int
	status    string
	statusOK  bool
	lastSync  time.Time
	reloadCh  chan struct{}
	width     int
}

func newTUIModel(root, baseURL string, decks []DeckItem, reloadCh chan struct{}) tuiModel {
	m := tuiModel{
		root:      root,
		baseURL:   baseURL,
		decks:     decks,
		collapsed: make(map[string]bool),
		reloadCh:  reloadCh,
		width:     76,
	}
	m.rebuildRows()
	return m
}

func (m *tuiModel) hasSubfolders() bool {
	for _, d := range m.decks {
		if d.Group != "" {
			return true
		}
	}
	return false
}

func (m *tuiModel) rebuildRows() {
	m.rows = nil
	if len(m.decks) == 0 {
		m.cursor = 0
		return
	}

	if !m.hasSubfolders() {
		for _, d := range m.decks {
			m.rows = append(m.rows, tuiRow{kind: rowDeck, deck: d})
		}
	} else {
		type grp struct {
			name  string
			items []DeckItem
		}
		var groups []grp
		idxMap := make(map[string]int)
		for _, d := range m.decks {
			i, ok := idxMap[d.Group]
			if !ok {
				i = len(groups)
				idxMap[d.Group] = i
				groups = append(groups, grp{name: d.Group})
			}
			groups[i].items = append(groups[i].items, d)
		}

		for _, g := range groups {
			m.rows = append(m.rows, tuiRow{
				kind:  rowGroup,
				group: g.name,
				count: len(g.items),
			})
			if !m.collapsed[g.name] {
				for _, d := range g.items {
					m.rows = append(m.rows, tuiRow{kind: rowDeck, group: g.name, deck: d})
				}
			}
		}
	}

	if m.cursor >= len(m.rows) {
		m.cursor = max(0, len(m.rows)-1)
	}
}

func waitForReloadCmd(root string, ch chan struct{}) tea.Cmd {
	return func() tea.Msg {
		<-ch
		decks, _ := discoverDecks(root)
		return reloadTickMsg{decks: decks, at: time.Now()}
	}
}

func (m tuiModel) Init() tea.Cmd {
	return waitForReloadCmd(m.root, m.reloadCh)
}

func (m tuiModel) Update(msg tea.Msg) (tea.Model, tea.Cmd) {
	switch msg := msg.(type) {
	case tea.WindowSizeMsg:
		if msg.Width > 0 {
			m.width = msg.Width
		}
		return m, nil

	case reloadTickMsg:
		m.decks = msg.decks
		m.lastSync = msg.at
		m.rebuildRows()
		return m, waitForReloadCmd(m.root, m.reloadCh)

	case tea.KeyMsg:
		switch msg.String() {
		case "q", "ctrl+c", "esc":
			return m, tea.Quit

		case "up", "k":
			if m.cursor > 0 {
				m.cursor--
			}
		case "down", "j":
			if m.cursor < len(m.rows)-1 {
				m.cursor++
			}
		case "left", "h":
			if len(m.rows) > 0 {
				r := m.rows[m.cursor]
				if r.kind == rowGroup {
					m.collapsed[r.group] = true
					m.rebuildRows()
				} else if m.hasSubfolders() {
					m.collapsed[r.group] = true
					m.rebuildRows()
				}
			}
		case "right", "l":
			if len(m.rows) > 0 && m.rows[m.cursor].kind == rowGroup {
				m.collapsed[m.rows[m.cursor].group] = false
				m.rebuildRows()
			}
		case " ":
			if len(m.rows) > 0 && m.rows[m.cursor].kind == rowGroup {
				g := m.rows[m.cursor].group
				m.collapsed[g] = !m.collapsed[g]
				m.rebuildRows()
			}
		case "enter":
			if len(m.rows) == 0 {
				return m, nil
			}
			r := m.rows[m.cursor]
			if r.kind == rowGroup {
				m.collapsed[r.group] = !m.collapsed[r.group]
				m.rebuildRows()
			} else {
				u := m.baseURL + "?src=" + url.QueryEscape("decks/"+r.deck.Path)
				openBrowser(u)
				m.status = fmt.Sprintf("%s 已打开 %s", iconGlobe, r.deck.Title)
				m.statusOK = true
			}
		case "o":
			openBrowser(m.baseURL)
			m.status = fmt.Sprintf("%s 已在浏览器打开列表页", iconGlobe)
			m.statusOK = true
		case "c":
			m.runInlineCheck()
		case "b":
			m.runInlineBuild()
		}
	}
	return m, nil
}

func (m *tuiModel) runInlineCheck() {
	if len(m.rows) == 0 {
		return
	}
	r := m.rows[m.cursor]
	var targets []string
	label := "全部讲稿"
	if r.kind == rowDeck {
		targets = []string{filepath.Join(m.root, filepath.FromSlash(r.deck.Path))}
		label = r.deck.Name
	} else {
		for _, d := range m.decks {
			if d.Group == r.group {
				targets = append(targets, filepath.Join(m.root, filepath.FromSlash(d.Path)))
			}
		}
		if r.group != "" {
			label = r.group
		} else {
			label = "根目录"
		}
	}

	totalIssues := 0
	var firstErr string
	for _, f := range targets {
		data, err := readFileBytes(f)
		if err != nil {
			totalIssues++
			if firstErr == "" {
				firstErr = err.Error()
			}
			continue
		}
		issues := checkDeckContent(filepath.Base(f), string(data))
		totalIssues += len(issues)
		if firstErr == "" && len(issues) > 0 {
			firstErr = fmt.Sprintf("%s:%d %s", issues[0].File, issues[0].Line, issues[0].Message)
		}
	}

	if totalIssues == 0 {
		m.status = fmt.Sprintf("%s %s 校验通过", iconCheck, label)
		m.statusOK = true
	} else {
		m.status = fmt.Sprintf("%s 发现 %d 个问题（%s）", iconError, totalIssues, firstErr)
		m.statusOK = false
	}
}

func (m *tuiModel) runInlineBuild() {
	if len(m.rows) == 0 || m.rows[m.cursor].kind != rowDeck {
		m.status = fmt.Sprintf("%s 请先选中一份讲稿再导出", iconBuild)
		m.statusOK = false
		return
	}
	d := m.rows[m.cursor].deck
	inPath := filepath.Join(m.root, filepath.FromSlash(d.Path))
	outName := trimDeckExt(d.Name) + ".html"
	code := buildStandaloneHTML(inPath, outName)
	if code == nil {
		m.status = fmt.Sprintf("%s 已导出 → %s", iconBuild, outName)
		m.statusOK = true
	} else {
		m.status = fmt.Sprintf("%s 导出失败：%v", iconError, code)
		m.statusOK = false
	}
}

func (m tuiModel) View() string {
	var b strings.Builder

	header := styleBrand.Render(iconBrand+"  L I K E I T") + "   " +
		styleAccent.Render(iconGlobe+" "+m.baseURL)
	if !m.lastSync.IsZero() {
		header += "  " + styleOK.Render(iconReload+" "+m.lastSync.Format("15:04:05"))
	}

	b.WriteString("\n  " + header + "\n\n")

	if len(m.rows) == 0 {
		b.WriteString("  " + styleMuted.Render("目录下暂无 *.likeit.md 讲稿，添加后会自动出现。") + "\n\n")
	} else {
		var list strings.Builder
		for i, r := range m.rows {
			selected := i == m.cursor
			var line string
			if r.kind == rowGroup {
				name := r.group
				if name == "" {
					name = "根目录"
				}
				chev, folder := iconChevronD, iconFolderOpen
				if m.collapsed[r.group] {
					chev, folder = iconChevronR, iconFolderShut
				}
				raw := fmt.Sprintf(" %s %s %s  %s ", chev, folder, name, fmt.Sprintf("(%d)", r.count))
				if selected {
					line = styleRowSel.Render(raw)
				} else {
					line = " " + styleMuted.Render(chev) + " " + styleAccent.Render(folder) + " " +
						styleTitle.Render(name) + " " + styleMuted.Render(fmt.Sprintf("(%d)", r.count))
				}
			} else {
				indent := " "
				if m.hasSubfolders() {
					indent = "    "
				}
				stem := trimDeckExt(r.deck.Name)
				if selected {
					raw := fmt.Sprintf("%s%s %s  %s ", indent, iconFile, r.deck.Title, stem)
					line = styleRowSel.Render(raw)
				} else {
					line = indent + styleMuted.Render(iconFile) + " " +
						r.deck.Title + "  " + styleMuted.Render(stem)
				}
			}
			list.WriteString(line + "\n")
		}
		b.WriteString(styleBox.Width(min(max(m.width-4, 48), 88)).Render(strings.TrimRight(list.String(), "\n")))
		b.WriteString("\n\n")
	}

	if m.status != "" {
		st := styleOK.Render(m.status)
		if !m.statusOK {
			st = styleErr.Render(m.status)
		}
		b.WriteString("  " + st + "\n\n")
	}

	hints := []string{
		styleKey.Render("↑↓") + styleMuted.Render(" 移动"),
		styleKey.Render("Enter") + styleMuted.Render(" 打开/折叠"),
		styleKey.Render("o") + styleMuted.Render(" 列表页"),
		styleKey.Render("c") + styleMuted.Render(" 校验"),
		styleKey.Render("b") + styleMuted.Render(" 导出HTML"),
		styleKey.Render("q") + styleMuted.Render(" 退出"),
	}
	b.WriteString("  " + strings.Join(hints, styleMuted.Render("  ·  ")) + "\n")

	return b.String()
}

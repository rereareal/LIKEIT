package main

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io/fs"
	"mime"
	"net"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"path"
	"path/filepath"
	"runtime"
	"sort"
	"strings"
	"sync"
	"time"

	tea "github.com/charmbracelet/bubbletea"
)

type sseHub struct {
	mu      sync.Mutex
	clients map[chan struct{}]struct{}
}

func newSSEHub() *sseHub {
	return &sseHub{clients: make(map[chan struct{}]struct{})}
}

func (h *sseHub) subscribe() chan struct{} {
	ch := make(chan struct{}, 1)
	h.mu.Lock()
	h.clients[ch] = struct{}{}
	h.mu.Unlock()
	return ch
}

func (h *sseHub) unsubscribe(ch chan struct{}) {
	h.mu.Lock()
	delete(h.clients, ch)
	h.mu.Unlock()
	close(ch)
}

func (h *sseHub) broadcast() {
	h.mu.Lock()
	defer h.mu.Unlock()
	for ch := range h.clients {
		select {
		case ch <- struct{}{}:
		default:
		}
	}
}

func snapshotDir(root string) string {
	var entries []string
	_ = filepath.WalkDir(root, func(p string, d fs.DirEntry, err error) error {
		if err != nil {
			return nil
		}
		if p != root && strings.HasPrefix(d.Name(), ".") {
			if d.IsDir() {
				return filepath.SkipDir
			}
			return nil
		}
		if d.IsDir() {
			return nil
		}
		info, err := d.Info()
		if err != nil {
			return nil
		}
		rel, _ := filepath.Rel(root, p)
		entries = append(entries, fmt.Sprintf("%s|%d|%d", filepath.ToSlash(rel), info.Size(), info.ModTime().UnixNano()))
		return nil
	})
	sort.Strings(entries)
	sum := sha256.Sum256([]byte(strings.Join(entries, "\n")))
	return hex.EncodeToString(sum[:])
}

func startWatcher(root string, hub *sseHub) {
	last := snapshotDir(root)
	go func() {
		ticker := time.NewTicker(300 * time.Millisecond)
		defer ticker.Stop()
		for range ticker.C {
			cur := snapshotDir(root)
			if cur != last {
				last = cur
				hub.broadcast()
			}
		}
	}()
}

func serveDeckFile(w http.ResponseWriter, r *http.Request, deckRoot, relURLPath string) {
	cleaned := path.Clean("/" + relURLPath)
	relOS := filepath.FromSlash(strings.TrimPrefix(cleaned, "/"))
	absTarget := filepath.Join(deckRoot, relOS)

	absRoot, err := filepath.Abs(deckRoot)
	if err != nil {
		http.Error(w, "Internal error", http.StatusInternalServerError)
		return
	}
	absTarget, err = filepath.Abs(absTarget)
	if err != nil || (absTarget != absRoot && !strings.HasPrefix(absTarget, absRoot+string(os.PathSeparator))) {
		http.Error(w, "Forbidden", http.StatusForbidden)
		return
	}

	data, err := os.ReadFile(absTarget)
	if err != nil {
		http.Error(w, "Not found", http.StatusNotFound)
		return
	}

	ct := mime.TypeByExtension(strings.ToLower(filepath.Ext(absTarget)))
	if ct == "" {
		if strings.HasSuffix(strings.ToLower(absTarget), ".md") {
			ct = "text/markdown; charset=utf-8"
		} else {
			ct = "application/octet-stream"
		}
	}
	w.Header().Set("Content-Type", ct)
	w.Header().Set("Cache-Control", "no-store")
	_, _ = w.Write(data)
}

func runServe(deckRoot string, deckQuery string, port int, openBrowserFlag bool) int {
	absRoot, err := filepath.Abs(deckRoot)
	if err != nil {
		fmt.Fprintf(os.Stderr, "错误：无效目录 %s：%v\n", deckRoot, err)
		return 1
	}

	var initialPath string
	if deckQuery != "" {
		found, matches, err := findDeck(absRoot, deckQuery)
		if err != nil {
			fmt.Fprintf(os.Stderr, "错误：%v\n", err)
			return 1
		}
		if found != nil {
			initialPath = found.Path
		} else if len(matches) > 1 {
			fmt.Fprintf(os.Stderr, "\n  「%s」匹配到多份，请说得更具体一点：\n\n", deckQuery)
			for _, m := range matches {
				fmt.Fprintf(os.Stderr, "    %-32s  %s\n", trimDeckExt(m.Path), m.Title)
			}
			fmt.Fprintln(os.Stderr)
			return 1
		} else {
			fmt.Fprintf(os.Stderr, "\n  在 %s 中找不到「%s」\n", absRoot, deckQuery)
			all, _ := discoverDecks(absRoot)
			if len(all) > 0 {
				fmt.Fprintln(os.Stderr, "\n  可用的幻灯片：")
				for _, d := range all {
					fmt.Fprintf(os.Stderr, "    %-32s  %s\n", trimDeckExt(d.Path), d.Title)
				}
				fmt.Fprintln(os.Stderr)
			} else {
				fmt.Fprintf(os.Stderr, "  该目录下还没有 *%s 文件。\n\n", deckExt)
			}
			return 1
		}
	}

	hub := newSSEHub()
	startWatcher(absRoot, hub)

	vfs := viewerFS()
	staticServer := http.FileServer(http.FS(vfs))

	mux := http.NewServeMux()
	mux.HandleFunc("/api/decks", func(w http.ResponseWriter, r *http.Request) {
		decks, err := discoverDecks(absRoot)
		if err != nil {
			decks = []DeckItem{}
		}
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		w.Header().Set("Cache-Control", "no-store")
		_ = json.NewEncoder(w).Encode(DeckListResponse{
			Root:  absRoot,
			Decks: decks,
		})
	})

	mux.HandleFunc("/api/events", func(w http.ResponseWriter, r *http.Request) {
		flusher, ok := w.(http.Flusher)
		if !ok {
			http.Error(w, "Streaming unsupported", http.StatusInternalServerError)
			return
		}
		w.Header().Set("Content-Type", "text/event-stream")
		w.Header().Set("Cache-Control", "no-cache")
		w.Header().Set("Connection", "keep-alive")
		_, _ = fmt.Fprint(w, ": connected\n\n")
		flusher.Flush()

		ch := hub.subscribe()
		defer hub.unsubscribe(ch)

		for {
			select {
			case <-r.Context().Done():
				return
			case <-ch:
				_, _ = fmt.Fprint(w, "event: reload\ndata: 1\n\n")
				flusher.Flush()
			}
		}
	})

	mux.HandleFunc("/decks/", func(w http.ResponseWriter, r *http.Request) {
		rel := strings.TrimPrefix(r.URL.Path, "/decks/")
		serveDeckFile(w, r, absRoot, rel)
	})

	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		staticServer.ServeHTTP(w, r)
	})

	addr := fmt.Sprintf(":%d", port)
	ln, err := net.Listen("tcp", addr)
	if err != nil {
		fmt.Fprintf(os.Stderr, "%s 端口 %d 启动失败：%v\n", styleErr.Render(iconError), port, err)
		return 1
	}

	baseURL := fmt.Sprintf("http://localhost:%d/", port)
	query := ""
	if initialPath != "" {
		query = "?src=" + url.QueryEscape("decks/"+initialPath)
	}
	targetURL := baseURL + query

	srv := &http.Server{Handler: mux}

	// 交互式 TUI 模式：在终端直接以可折叠树浏览、打开、校验与导出
	if initialPath == "" && isTerminal() {
		go func() { _ = srv.Serve(ln) }()
		defer srv.Close()

		decks, _ := discoverDecks(absRoot)
		reloadCh := hub.subscribe()
		defer hub.unsubscribe(reloadCh)

		p := tea.NewProgram(newTUIModel(absRoot, baseURL, decks, reloadCh), tea.WithAltScreen())
		if _, err := p.Run(); err != nil {
			fmt.Fprintf(os.Stderr, "%s TUI 启动失败：%v\n", styleErr.Render(iconError), err)
			return 1
		}
		return 0
	}

	// 非交互模式或指定了单个讲稿
	fmt.Printf("\n  %s   %s\n", styleBrand.Render(iconBrand+" L I K E I T"), styleAccent.Render(iconGlobe+" "+targetURL))
	if initialPath != "" {
		fmt.Printf("  %s %s\n", styleMuted.Render(iconFile), styleDim.Render(initialPath))
	}
	fmt.Println()

	if openBrowserFlag {
		openBrowser(targetURL)
	}

	if err := srv.Serve(ln); err != nil && err != http.ErrServerClosed {
		fmt.Fprintf(os.Stderr, "%s 服务异常退出：%v\n", styleErr.Render(iconError), err)
		return 1
	}
	return 0
}

func openBrowser(u string) {
	var cmd *exec.Cmd
	switch runtime.GOOS {
	case "darwin":
		cmd = exec.Command("open", u)
	case "windows":
		cmd = exec.Command("cmd", "/c", "start", "", u)
	default:
		cmd = exec.Command("xdg-open", u)
	}
	_ = cmd.Start()
}

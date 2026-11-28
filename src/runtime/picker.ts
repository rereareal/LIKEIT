import { splitSlides } from '../parser/slides.ts';
import { fillOutline, type ChapterEntry, type Outline, type PageEntry } from './outline.ts';

export interface DeckItem {
  path: string;
  name: string;
  group: string;
  title: string;
  subtitle?: string;
  slides?: number;
}

export type SlideHtmlRenderer = (md: string) => string;

const COLLAPSE_KEY = 'likeit-picker-collapsed';
const ALL_GROUP = '__all__';

const ICON_ALL =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>';
const ICON_FOLDER =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z"/></svg>';
const ICON_CHEVRON =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>';

function loadCollapsed(): Set<string> {
  try {
    const raw = localStorage.getItem(COLLAPSE_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

function saveCollapsed(set: Set<string>): void {
  try {
    localStorage.setItem(COLLAPSE_KEY, JSON.stringify([...set]));
  } catch { /* 忽略 */ }
}

export function openDeck(relPath: string, page?: number): void {
  const hash = page && page > 1 ? `#${page}` : '';
  location.href = `${location.pathname}?src=${encodeURIComponent('decks/' + relPath)}${hash}`;
}

let eventsBound = false;
let allDecks: DeckItem[] = [];
let visibleDecks: DeckItem[] = [];
let currentQuery = '';
let activeGroup = ALL_GROUP;
let selectedPath = '';
let previewParts: string[] = [];
let previewOutline: Outline = { chapters: [], loose: [] };
let previewChapterByPage: Array<{ title: string; num: string } | null> = [];
let previewPageIdx = 0;
let renderSlideFn: SlideHtmlRenderer = md => (window.marked ? window.marked.parse(md) : md);
const mdCache = new Map<string, string>();

function groupLabel(g: string): string {
  if (g === ALL_GROUP) return '全部讲稿';
  return g || '根目录';
}

function stripChapterPrefix(raw: string): string {
  const cleaned = raw
    .replace(/^第\s*[一二三四五六七八九十百零\d]+\s*[章节部分回讲]\s*[：:、.\s-]*/, '')
    .replace(/^[一二三四五六七八九十]+\s*[、.．:：]\s*/, '')
    .replace(/^\d{1,2}\s*[、.．:：-]\s*/, '')
    .trim();
  return cleaned || raw.trim();
}

interface OutlineNode {
  index: number;
  label: string;
  kind: 'cover' | 'toc' | 'chapter' | 'page';
  chapterNum?: string;
}

function classifySlide(raw: string, index: number): Omit<OutlineNode, 'chapterNum'> {
  const lines = raw.split(/\r?\n/).map(l => l.trim()).filter(Boolean);

  for (const l of lines) {
    const ch = l.match(/^:::\s*chapter\s+(.+)$/i);
    if (ch) {
      return { index, label: stripChapterPrefix(ch[1]), kind: 'chapter' };
    }
    if (/^:::\s*toc\b/i.test(l)) {
      return { index, label: '目录', kind: 'toc' };
    }
  }

  // 第一页且内容简短（仅标题与副标题/引语）视为封面
  if (index === 0 && lines.length <= 3 && /^#\s+/.test(lines[0] ?? '')) {
    return { index, label: '封面', kind: 'cover' };
  }

  for (const l of lines) {
    const h = l.match(/^#{1,3}\s+(.+)$/);
    if (h) return { index, label: h[1].trim(), kind: 'page' };
  }
  return { index, label: `第 ${index + 1} 页`, kind: 'page' };
}

function buildPreviewOutline(parts: string[]): {
  outline: Outline;
  chapterByPage: Array<{ title: string; num: string } | null>;
} {
  const chapters: ChapterEntry[] = [];
  const loose: PageEntry[] = [];
  const chapterByPage: Array<{ title: string; num: string } | null> = [];
  let current: ChapterEntry | null = null;

  parts.forEach((raw, i) => {
    const info = classifySlide(raw, i);
    if (info.kind === 'chapter') {
      current = {
        title: info.label,
        index: i,
        num: String(chapters.length + 1).padStart(2, '0'),
        pages: [],
      };
      chapters.push(current);
      chapterByPage.push({ title: current.title, num: current.num });
      return;
    }

    if (info.kind === 'cover' || info.kind === 'toc') {
      chapterByPage.push(null);
      return;
    }

    const entry: PageEntry = { title: info.label, index: i };
    if (current) {
      current.pages.push(entry);
      chapterByPage.push({ title: current.title, num: current.num });
    } else {
      loose.push(entry);
      chapterByPage.push(null);
    }
  });

  return { outline: { chapters, loose }, chapterByPage };
}

function isCoverElement(body: HTMLElement): boolean {
  const kids = [...body.children];
  if (!kids.length || kids[0].tagName !== 'H1') return false;
  return (
    kids.length <= 3 &&
    kids.every(n => ['H1', 'H2', 'P', 'BLOCKQUOTE'].includes(n.tagName))
  );
}

function rescalePreviewCanvas(): void {
  const wrap = document.getElementById('ws-preview-stage-wrap');
  const canvas = wrap?.querySelector<HTMLElement>('.ws-live-canvas');
  if (!wrap || !canvas) return;
  const scale = wrap.clientWidth / 1280;
  canvas.style.transform = `scale(${scale})`;
}

function renderPreviewSlide(pageIndex: number): void {
  const stageEl = document.getElementById('ws-preview-stage');
  const playBtn = document.getElementById('ws-preview-play');
  const outlineEl = document.getElementById('ws-preview-outline');
  if (!stageEl || !previewParts.length) return;

  previewPageIdx = Math.max(0, Math.min(previewParts.length - 1, pageIndex));
  const raw = previewParts[previewPageIdx];

  // 高亮当前预览页对应的大纲条目
  outlineEl?.querySelectorAll<HTMLElement>('.ws-outline-item').forEach(el => {
    el.classList.toggle('active', Number(el.dataset.pageIndex) === previewPageIdx);
  });

  if (playBtn && selectedPath) {
    playBtn.onclick = () => openDeck(selectedPath, previewPageIdx + 1);
  }
  stageEl.onclick = () => {
    if (selectedPath) openDeck(selectedPath, previewPageIdx + 1);
  };

  // 用真实 1280×720 幻灯片结构渲染并等比缩放到右侧 16:9 框内
  stageEl.innerHTML = '';
  const canvas = document.createElement('div');
  canvas.className = 'ws-live-canvas';

  const section = document.createElement('section');
  section.className = 'slide active';

  const inner = document.createElement('div');
  inner.className = 'slide-inner';

  const body = document.createElement('div');
  body.className = 'slide-body';
  try {
    body.innerHTML = renderSlideFn(raw);
  } catch {
    body.textContent = raw;
  }

  const divider = body.querySelector('.chapter-divider');
  const isChapter = Boolean(divider && body.children.length === 1);
  const cover = isCoverElement(body);
  const chapMeta = previewChapterByPage[previewPageIdx] ?? null;

  if (cover) section.classList.add('cover');
  if (isChapter) {
    section.classList.add('chapter');
    if (chapMeta) {
      section.dataset.chapterNum = chapMeta.num;
      section.dataset.chapterTitle = chapMeta.title;
      const numEl = divider?.querySelector('.chapter-num');
      if (numEl) numEl.textContent = chapMeta.num;
      const heading = divider?.querySelector('h2');
      if (heading) heading.textContent = chapMeta.title;
    }
  }

  // 填充页内 ::: toc 目录占位
  body.querySelectorAll<HTMLElement>('[data-toc]').forEach(box => {
    fillOutline(box, previewOutline, { pages: box.hasAttribute('data-toc-pages') });
  });

  if (!cover && !isChapter) {
    const h = body.querySelector('h1, h2, h3');
    if (h) {
      const head = document.createElement('header');
      head.className = 'slide-head';
      head.style.setProperty('--p', ((previewPageIdx + 1) / previewParts.length) * 100 + '%');
      const box = document.createElement('div');
      box.className = 'head-text';
      if (chapMeta) {
        const ch = document.createElement('span');
        ch.className = 'head-chapter';
        ch.textContent = chapMeta.title;
        box.appendChild(ch);
      }
      const title = document.createElement('span');
      title.className = 'head-title';
      title.textContent = h.textContent?.trim() ?? '';
      box.appendChild(title);
      const num = document.createElement('span');
      num.className = 'head-num';
      num.textContent = `${previewPageIdx + 1} / ${previewParts.length}`;
      head.append(box, num);
      h.remove();
      inner.appendChild(head);
    }
  }

  inner.appendChild(body);
  section.appendChild(inner);
  canvas.appendChild(section);
  stageEl.appendChild(canvas);

  // 自动缩字号以防目录或内容溢出 1280×720 预览画布
  let fs = 26;
  body.style.setProperty('--fs', fs + 'px');
  while (fs > 14 && (body.scrollHeight > body.clientHeight + 1 || body.scrollWidth > body.clientWidth + 1)) {
    fs -= 1;
    body.style.setProperty('--fs', fs + 'px');
  }

  rescalePreviewCanvas();
}

async function selectDeck(deck: DeckItem | null): Promise<void> {
  const emptyEl = document.getElementById('ws-preview-empty');
  const bodyEl = document.getElementById('ws-preview-body');
  const titleEl = document.getElementById('ws-preview-title');
  const pagesEl = document.getElementById('ws-preview-pages');
  const outlineEl = document.getElementById('ws-preview-outline');
  if (!emptyEl || !bodyEl || !titleEl || !outlineEl) return;

  if (!deck) {
    selectedPath = '';
    previewParts = [];
    emptyEl.hidden = false;
    bodyEl.hidden = true;
    return;
  }

  selectedPath = deck.path;
  emptyEl.hidden = true;
  bodyEl.hidden = false;

  titleEl.textContent = deck.title;

  document.querySelectorAll<HTMLElement>('.ws-row').forEach(row => {
    row.classList.toggle('is-selected', row.dataset.path === deck.path);
  });

  let md = mdCache.get(deck.path);
  if (md === undefined) {
    try {
      const res = await fetch('decks/' + deck.path, { cache: 'no-store' });
      if (!res.ok) return;
      md = await res.text();
      mdCache.set(deck.path, md);
    } catch {
      return;
    }
  }
  if (selectedPath !== deck.path) return;

  previewParts = splitSlides(md);
  const built = buildPreviewOutline(previewParts);
  previewOutline = built.outline;
  previewChapterByPage = built.chapterByPage;
  previewPageIdx = 0;
  if (pagesEl) pagesEl.textContent = `${previewParts.length} 页`;

  outlineEl.innerHTML = '';

  let chapterSeq = 0;
  let currentSubList: HTMLDivElement | null = null;

  const makeOutlineBtn = (
    pageIndex: number,
    prefixText: string,
    labelText: string,
    extraClass: string,
  ): HTMLButtonElement => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `ws-outline-item ${extraClass}` + (pageIndex === 0 ? ' active' : '');
    btn.dataset.pageIndex = String(pageIndex);

    if (prefixText) {
      const prefix = document.createElement('span');
      prefix.className = 'ws-outline-num';
      prefix.textContent = prefixText;
      btn.appendChild(prefix);
    }

    const text = document.createElement('span');
    text.className = 'ws-outline-text';
    text.textContent = labelText;

    const pg = document.createElement('span');
    pg.className = 'ws-outline-page';
    pg.textContent = String(pageIndex + 1);

    btn.append(text, pg);
    btn.addEventListener('click', () => renderPreviewSlide(pageIndex));
    btn.addEventListener('dblclick', () => openDeck(deck.path, pageIndex + 1));
    return btn;
  };

  previewParts.forEach((part, i) => {
    const info = classifySlide(part, i);

    if (info.kind === 'cover' || info.kind === 'toc') {
      currentSubList = null;
      outlineEl.appendChild(makeOutlineBtn(i, '', info.label, `is-${info.kind}`));
      return;
    }

    if (info.kind === 'chapter') {
      chapterSeq += 1;
      const chapNum = String(chapterSeq).padStart(2, '0');
      const group = document.createElement('div');
      group.className = 'ws-outline-chapter';
      group.appendChild(makeOutlineBtn(i, chapNum, info.label, 'is-chapter'));

      currentSubList = document.createElement('div');
      currentSubList.className = 'ws-outline-children';
      group.appendChild(currentSubList);
      outlineEl.appendChild(group);
      return;
    }

    const row = makeOutlineBtn(i, '·', info.label, currentSubList ? 'is-child' : 'is-page');
    if (currentSubList) currentSubList.appendChild(row);
    else outlineEl.appendChild(row);
  });

  renderPreviewSlide(0);
}

function renderSidebar(): void {
  const nav = document.getElementById('studio-nav');
  if (!nav) return;

  nav.innerHTML = '';

  const groups: string[] = [];
  const seen = new Set<string>();
  for (const d of allDecks) {
    const key = d.group || '';
    if (!seen.has(key)) {
      seen.add(key);
      groups.push(key);
    }
  }

  const makeItem = (key: string, label: string, isFolder: boolean): HTMLButtonElement => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ws-nav-item' + (activeGroup === key ? ' active' : '');

    const icon = document.createElement('span');
    icon.className = 'ws-nav-icon';
    icon.innerHTML = isFolder ? ICON_FOLDER : ICON_ALL;

    const text = document.createElement('span');
    text.className = 'ws-nav-label';
    text.textContent = label;

    btn.append(icon, text);
    btn.addEventListener('click', () => {
      activeGroup = key;
      renderSidebar();
      drawList();
    });
    return btn;
  };

  nav.appendChild(makeItem(ALL_GROUP, '全部讲稿', false));

  if (groups.length > 0) {
    const sep = document.createElement('div');
    sep.className = 'ws-nav-sep';
    sep.textContent = '分组';
    nav.appendChild(sep);

    for (const g of groups) {
      nav.appendChild(makeItem(g, groupLabel(g), true));
    }
  }
}

function drawList(): void {
  const subEl = document.getElementById('picker-sub');
  const groupsEl = document.getElementById('picker-groups');
  const actionsEl = document.getElementById('picker-actions');
  const headingEl = document.getElementById('studio-active-title');
  if (!subEl || !groupsEl) return;

  groupsEl.innerHTML = '';

  const q = currentQuery.trim().toLowerCase();
  const decks = allDecks.filter(d => {
    if (activeGroup !== ALL_GROUP && (d.group || '') !== activeGroup) return false;
    if (!q) return true;
    return (
      d.title.toLowerCase().includes(q) ||
      (d.subtitle ?? '').toLowerCase().includes(q) ||
      d.name.toLowerCase().includes(q) ||
      d.group.toLowerCase().includes(q)
    );
  });

  visibleDecks = decks;
  if (headingEl) headingEl.textContent = groupLabel(activeGroup);

  if (!allDecks.length) {
    subEl.textContent = '暂无讲稿，放入 *.likeit.md 即可出现';
    subEl.hidden = false;
    if (actionsEl) actionsEl.hidden = true;
    void selectDeck(null);
    return;
  }

  if (!decks.length) {
    subEl.textContent = q ? `未找到匹配「${currentQuery}」的讲稿` : '该分组下暂无讲稿';
    subEl.hidden = false;
    if (actionsEl) actionsEl.hidden = true;
    void selectDeck(null);
    return;
  }

  subEl.hidden = true;

  const groupMap = new Map<string, DeckItem[]>();
  for (const d of decks) {
    const key = d.group || '';
    const arr = groupMap.get(key) ?? [];
    arr.push(d);
    groupMap.set(key, arr);
  }

  const showGroupedSections = activeGroup === ALL_GROUP && groupMap.size > 1;
  const collapsed = loadCollapsed();

  const renderRows = (items: DeckItem[]): HTMLDivElement => {
    const list = document.createElement('div');
    list.className = 'ws-rows';

    for (const deck of items) {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'ws-row';
      row.dataset.path = deck.path;

      const main = document.createElement('div');
      main.className = 'ws-row-main';

      const title = document.createElement('span');
      title.className = 'ws-row-title';
      title.textContent = deck.title;
      main.appendChild(title);

      if (deck.subtitle) {
        const sub = document.createElement('span');
        sub.className = 'ws-row-sub';
        sub.textContent = deck.subtitle;
        main.appendChild(sub);
      }

      const file = document.createElement('span');
      file.className = 'ws-row-file';
      file.textContent = deck.name.replace(/\.likeit\.md$/i, '');

      row.append(main, file);
      // 单击选中并在右栏预览，双击才进入放映
      row.addEventListener('click', () => { void selectDeck(deck); });
      row.addEventListener('dblclick', () => openDeck(deck.path));
      list.appendChild(row);
    }

    return list;
  };

  if (!showGroupedSections) {
    groupsEl.appendChild(renderRows(decks));
    if (actionsEl) actionsEl.hidden = true;
  } else {
    const detailsList: HTMLDetailsElement[] = [];

    for (const [groupName, items] of groupMap.entries()) {
      const details = document.createElement('details');
      details.className = 'ws-group';
      details.open = q ? true : !collapsed.has(groupName);
      details.dataset.group = groupName;

      const summary = document.createElement('summary');
      summary.className = 'ws-group-head';

      const chev = document.createElement('span');
      chev.className = 'ws-chev';
      chev.innerHTML = ICON_CHEVRON;

      const label = document.createElement('span');
      label.className = 'ws-group-name';
      label.textContent = groupLabel(groupName);

      summary.append(chev, label);
      details.append(summary, renderRows(items));

      details.addEventListener('toggle', () => {
        if (q) return;
        if (details.open) collapsed.delete(groupName);
        else collapsed.add(groupName);
        saveCollapsed(collapsed);
      });

      detailsList.push(details);
      groupsEl.appendChild(details);
    }

    if (actionsEl) {
      actionsEl.hidden = false;
      const expandBtn = document.getElementById('picker-expand-all');
      const collapseBtn = document.getElementById('picker-collapse-all');
      if (expandBtn) {
        expandBtn.onclick = () => {
          detailsList.forEach(d => { d.open = true; });
          collapsed.clear();
          saveCollapsed(collapsed);
        };
      }
      if (collapseBtn) {
        collapseBtn.onclick = () => {
          detailsList.forEach(d => {
            d.open = false;
            collapsed.add(d.dataset.group ?? '');
          });
          saveCollapsed(collapsed);
        };
      }
    }
  }

  const keep = decks.find(d => d.path === selectedPath) ?? decks[0];
  void selectDeck(keep);
}

export async function renderPicker(renderSlide?: SlideHtmlRenderer): Promise<void> {
  if (renderSlide) renderSlideFn = renderSlide;
  const pickerEl = document.getElementById('picker');
  if (!pickerEl) return;
  pickerEl.hidden = false;
  mdCache.clear();

  try {
    const res = await fetch('/api/decks', { cache: 'no-store' });
    const payload = await res.json();
    if (Array.isArray(payload)) {
      allDecks = payload;
    } else if (payload && Array.isArray(payload.decks)) {
      allDecks = payload.decks;
    }
  } catch {
    allDecks = [];
  }

  if (activeGroup !== ALL_GROUP && !allDecks.some(d => (d.group || '') === activeGroup)) {
    activeGroup = ALL_GROUP;
  }

  renderSidebar();
  drawList();

  if (!eventsBound) {
    eventsBound = true;
    const searchInput = document.getElementById('picker-search') as HTMLInputElement | null;
    searchInput?.addEventListener('input', () => {
      currentQuery = searchInput.value;
      drawList();
    });

    window.addEventListener('resize', rescalePreviewCanvas, { passive: true });

    window.addEventListener('keydown', e => {
      if (!document.body.classList.contains('is-picker')) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const activeTag = (document.activeElement as HTMLElement | null)?.tagName;
      if (activeTag === 'INPUT') {
        if (e.key === 'Escape' && searchInput) {
          searchInput.value = '';
          currentQuery = '';
          searchInput.blur();
          drawList();
        }
        return;
      }

      if (e.key === '/') {
        e.preventDefault();
        searchInput?.focus();
        return;
      }

      if (e.key === 'Enter' && selectedPath) {
        e.preventDefault();
        openDeck(selectedPath, previewPageIdx + 1);
        return;
      }

      if (e.key === 'ArrowDown' || e.key === 'j') {
        if (!visibleDecks.length) return;
        e.preventDefault();
        const cur = visibleDecks.findIndex(d => d.path === selectedPath);
        const next = visibleDecks[Math.min(visibleDecks.length - 1, cur + 1)];
        if (next) void selectDeck(next);
      } else if (e.key === 'ArrowUp' || e.key === 'k') {
        if (!visibleDecks.length) return;
        e.preventDefault();
        const cur = visibleDecks.findIndex(d => d.path === selectedPath);
        const prev = visibleDecks[Math.max(0, cur - 1)];
        if (prev) void selectDeck(prev);
      }
    });
  }
}

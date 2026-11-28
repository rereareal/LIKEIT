import { registerBuiltinBlocks } from './blocks/builtin.ts';
import { BlockRegistry } from './blocks/registry.ts';
import { splitSlides } from './parser/slides.ts';
import type { MarkdownEngine } from './parser/blocks.ts';
import { initAppearance } from './runtime/appearance.ts';
import { initCanvasFX } from './runtime/canvasFx.ts';
import { connectLiveReload } from './runtime/liveReload.ts';
import { renderMermaid } from './runtime/mermaid.ts';
import { collectOutline, fillOutline } from './runtime/outline.ts';
import { renderPicker } from './runtime/picker.ts';
import { initTheme } from './runtime/theme.ts';

declare global {
  interface Window {
    marked?: MarkdownEngine;
    hljs?: { highlightElement(el: Element): void };
    renderMathInElement?: (el: Element, opts: Record<string, unknown>) => void;
    __LIKEIT_EMBEDDED_MD__?: string;
    __LIKEIT_STANDALONE__?: boolean;
  }
}

const registry = new BlockRegistry();
registerBuiltinBlocks(registry);

const deck = document.getElementById('deck')!;
const pageno = document.getElementById('pageno')!;
const hud = document.getElementById('hud')!;
const fitToggle = document.getElementById('fit-toggle') as HTMLButtonElement;
const themeToggle = document.getElementById('theme-toggle') as HTMLButtonElement | null;
const tocPanel = document.getElementById('toc-panel');
const tocBody = document.getElementById('toc-body')!;
const picker = document.getElementById('picker')!;

let slides: HTMLElement[] = [];
let idx = 0;
let baseUrl: string | null = null;
let pickerMode = false;
let currentSrc: string | null = null;

const FIT_KEY = 'likeit-fit';
let fitMode: 'contain' | 'stretch' = 'contain';
try {
  if (localStorage.getItem(FIT_KEY) === 'stretch') fitMode = 'stretch';
} catch { /* 忽略 */ }

const theme = initTheme(themeToggle);
const appearance = initAppearance();
const canvasFx = initCanvasFX();

function getMarkdownEngine(): MarkdownEngine {
  if (window.marked) return window.marked;
  return {
    parse: md => md,
    parseInline: md => md,
  };
}

function isCover(body: HTMLElement): boolean {
  const kids = [...body.children];
  if (!kids.length || kids[0].tagName !== 'H1') return false;
  return (
    kids.length <= 3 &&
    kids.every(n => ['H1', 'H2', 'P', 'BLOCKQUOTE'].includes(n.tagName))
  );
}

function enhance(body: HTMLElement): void {
  body.querySelectorAll('pre code').forEach(el => {
    try { window.hljs?.highlightElement(el); } catch { /* 忽略 */ }
  });

  if (window.renderMathInElement) {
    try {
      window.renderMathInElement(body, {
        delimiters: [
          { left: '$$', right: '$$', display: true },
          { left: '$', right: '$', display: false },
          { left: '\\[', right: '\\]', display: true },
          { left: '\\(', right: '\\)', display: false },
        ],
        throwOnError: false,
      });
    } catch { /* 忽略 */ }
  }
}

function wrapLongCode(body: HTMLElement): void {
  body.querySelectorAll('pre').forEach(pre => {
    const code = pre.querySelector('code');
    if (!code || pre.classList.contains('diagram-error')) return;
    pre.classList.remove('wrap');
    if (code.scrollWidth > pre.clientWidth + 1) pre.classList.add('wrap');
  });
}

function fit(section: HTMLElement): void {
  const body = section.querySelector<HTMLElement>('.slide-body');
  if (!body) return;
  const MAX = 26;
  const MIN = 14;

  wrapLongCode(body);
  body.style.setProperty('--fs', MAX + 'px');

  let fs = MAX;
  while (fs > MIN) {
    const tooTall = body.scrollHeight > body.clientHeight + 1;
    const tooWide = body.scrollWidth > body.clientWidth + 1;
    if (!tooTall && !tooWide) break;
    fs -= 1;
    body.style.setProperty('--fs', fs + 'px');
    wrapLongCode(body);
  }
}

function addHeader(section: HTMLElement, body: HTMLElement, index: number, total: number): void {
  const h = body.querySelector('h1, h2, h3');
  if (!h) return;

  const text = h.textContent?.trim() ?? '';
  h.remove();

  const head = document.createElement('header');
  head.className = 'slide-head';
  head.style.setProperty('--p', ((index + 1) / total) * 100 + '%');

  const box = document.createElement('div');
  box.className = 'head-text';

  if (section.dataset.chapterTitle) {
    const ch = document.createElement('span');
    ch.className = 'head-chapter';
    ch.textContent = section.dataset.chapterTitle;
    box.appendChild(ch);
  }

  const title = document.createElement('span');
  title.className = 'head-title';
  title.textContent = text;
  box.appendChild(title);

  const num = document.createElement('span');
  num.className = 'head-num';
  num.textContent = `${index + 1} / ${total}`;

  head.append(box, num);
  section.querySelector('.slide-inner')?.prepend(head);
}

/* ---------- 目录面板 ---------- */

function isTocOpen(): boolean {
  return Boolean(tocPanel && !tocPanel.hidden);
}

function openToc(): void {
  if (!tocPanel || !slides.length) return;
  tocPanel.hidden = false;
  updateTocActive(true);
}

function closeToc(): void {
  if (tocPanel) tocPanel.hidden = true;
}

function toggleToc(): void {
  if (isTocOpen()) closeToc();
  else openToc();
}

function updateTocActive(scroll = false): void {
  if (!tocPanel || tocPanel.hidden) return;
  const current = String(idx + 1);
  let active: HTMLElement | null = null;
  tocBody.querySelectorAll<HTMLElement>('a[data-goto]').forEach(a => {
    const on = a.dataset.goto === current;
    a.classList.toggle('active', on);
    if (on) active = a;
  });
  if (scroll && active) (active as HTMLElement).scrollIntoView?.({ block: 'center' });
}

/* ---------- 构建幻灯片 ---------- */

function build(md: string, mdUrl: string | null = null, preserveIndex?: number): void {
  baseUrl = mdUrl;
  closeToc();
  deck.innerHTML = '';
  slides = [];
  idx = 0;

  let parts: string[];
  try {
    parts = splitSlides(md);
  } catch {
    parts = [md];
  }
  if (!parts.length) return;

  const engine = getMarkdownEngine();

  parts.forEach((src, i) => {
    const section = document.createElement('section');
    section.className = 'slide';
    section.dataset.page = String(i + 1);

    const inner = document.createElement('div');
    inner.className = 'slide-inner';

    const body = document.createElement('div');
    body.className = 'slide-body';
    try {
      body.innerHTML = registry.renderMarkdown(src, engine);
    } catch {
      body.textContent = src;
    }

    inner.appendChild(body);
    section.appendChild(inner);
    deck.appendChild(section);
    if (isCover(body)) section.classList.add('cover');
    slides.push(section);
  });

  const total = slides.length;
  const outline = collectOutline(slides);

  deck.querySelectorAll<HTMLElement>('[data-toc]').forEach(box => {
    fillOutline(box, outline, { pages: box.hasAttribute('data-toc-pages') });
  });
  fillOutline(tocBody, outline, { pages: true });

  slides.forEach((section, i) => {
    const body = section.querySelector<HTMLElement>('.slide-body')!;
    if (!section.classList.contains('cover') && !section.classList.contains('chapter')) {
      addHeader(section, body, i, total);
    }

    const resolvedBase = baseUrl;
    if (resolvedBase) {
      body.querySelectorAll<HTMLImageElement>('img').forEach(img => {
        const src = img.getAttribute('src') || '';
        if (!src || /^(https?:|data:|blob:|\/)/i.test(src)) return;
        try { img.src = new URL(src, resolvedBase).href; } catch { /* 保持原样 */ }
      });
    }

    enhance(body);
    fit(section);

    body.querySelectorAll<HTMLImageElement>('img').forEach(img => {
      if (img.complete) return;
      const refit = () => fit(section);
      img.addEventListener('load', refit, { once: true });
      img.addEventListener('error', refit, { once: true });
    });
  });

  void renderAllDiagrams();

  const title = slides[0].querySelector('.head-title, h1')?.textContent?.trim();
  if (title) document.title = title;

  const errorEl = document.getElementById('error');
  if (errorEl) errorEl.hidden = true;
  picker.hidden = true;
  pickerMode = false;
  document.body.classList.remove('is-picker');
  canvasFx.setActive(isOverview());
  hud.style.display = '';
  fitToggle.style.display = '';
  const listBtn = document.getElementById('list-toggle');
  if (listBtn) listBtn.style.display = window.__LIKEIT_STANDALONE__ ? 'none' : '';
  const tocBtn = document.getElementById('toc-toggle');
  if (tocBtn) tocBtn.style.display = '';
  const hint = document.getElementById('hint');
  if (hint) hint.style.display = '';

  const start = preserveIndex !== undefined
    ? preserveIndex
    : parseInt(location.hash.slice(1), 10) - 1;
  go(Number.isFinite(start) ? start : 0);
  rescale();
}

async function renderAllDiagrams(): Promise<void> {
  for (const section of slides) {
    const body = section.querySelector<HTMLElement>('.slide-body');
    if (!body) continue;
    const changed = await renderMermaid(body);
    if (changed) fit(section);
  }
}

/* ---------- 导航与缩放 ---------- */

function go(i: number, push = true): void {
  if (!slides.length) return;
  const nextIdx = Math.max(0, Math.min(slides.length - 1, i));
  const dir = nextIdx >= idx ? 'next' : 'prev';
  idx = nextIdx;

  deck.dataset.dir = dir;
  slides.forEach((s, k) => {
    s.classList.toggle('active', k === idx);
    s.classList.toggle('is-before', k < idx);
    s.classList.toggle('is-after', k > idx);
  });

  pageno.textContent = `${idx + 1} / ${slides.length}`;
  const bare = slides[idx]?.classList.contains('cover') || slides[idx]?.classList.contains('chapter');
  hud.style.visibility = bare ? 'visible' : 'hidden';

  appearance.setTextureForSlide(idx);
  updateTocActive();
  if (push) history.replaceState(null, '', '#' + (idx + 1));
}

const next = () => go(idx + 1);
const prev = () => go(idx - 1);

function rescale(): void {
  const sx = innerWidth / 1280;
  const sy = innerHeight / 720;

  deck.classList.toggle('is-stretch', fitMode === 'stretch');
  if (fitMode === 'stretch') {
    deck.style.setProperty('--sx', String(sx));
    deck.style.setProperty('--sy', String(sy));
  } else {
    const s = Math.min(sx, sy);
    deck.style.setProperty('--sx', String(s));
    deck.style.setProperty('--sy', String(s));
  }
}

const ICON_FIT_CONTAIN =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>';
const ICON_FIT_STRETCH =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7"/></svg>';

function updateFitLabel(): void {
  fitToggle.innerHTML = fitMode === 'stretch' ? ICON_FIT_STRETCH : ICON_FIT_CONTAIN;
  fitToggle.title = fitMode === 'stretch'
    ? '当前：拉伸铺满，点击切回等比（M）'
    : '当前：等比留白，点击切换拉伸（M）';
}

function toggleFit(): void {
  fitMode = fitMode === 'stretch' ? 'contain' : 'stretch';
  try { localStorage.setItem(FIT_KEY, fitMode); } catch { /* 忽略 */ }
  updateFitLabel();
  rescale();
}

function isOverview(): boolean {
  return document.body.classList.contains('overview');
}

function toggleOverview(): void {
  const on = document.body.classList.toggle('overview');
  canvasFx.setActive(on || pickerMode);
  if (on) {
    closeToc();
    slides[idx]?.scrollIntoView?.({ block: 'nearest' });
  } else {
    rescale();
  }
}

function toggleFullscreen(): void {
  if (document.fullscreenElement) {
    document.exitFullscreen?.();
  } else {
    document.documentElement.requestFullscreen?.().catch(() => {});
  }
}

/* ---------- 交互事件 ---------- */

window.addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;

  if (e.key === 'd' || e.key === 'D') {
    e.preventDefault();
    theme.toggle();
    return;
  }

  if (pickerMode) return;

  if (isTocOpen()) {
    if (e.key === 'Escape' || e.key === 't' || e.key === 'T') {
      e.preventDefault();
      closeToc();
    }
    return;
  }

  if ((e.key === 'Enter' || e.key === ' ') && (e.target as HTMLElement | null)?.closest?.('.tab-btn')) {
    return;
  }

  switch (e.key) {
    case 'ArrowRight':
    case 'ArrowDown':
    case 'PageDown':
    case ' ':
    case 'Enter':
      e.preventDefault();
      if (!isOverview()) next();
      break;
    case 'ArrowLeft':
    case 'ArrowUp':
    case 'PageUp':
    case 'Backspace':
      e.preventDefault();
      if (!isOverview()) prev();
      break;
    case 'Home':
      go(0);
      break;
    case 'End':
      go(slides.length - 1);
      break;
    case 'f':
    case 'F':
      toggleFullscreen();
      break;
    case 'o':
    case 'O':
      toggleOverview();
      break;
    case 'm':
    case 'M':
      toggleFit();
      break;
    case 't':
    case 'T':
      e.preventDefault();
      toggleToc();
      break;
    case 'l':
    case 'L':
      if (!window.__LIKEIT_STANDALONE__) {
        location.href = location.pathname;
      }
      break;
    case 'Escape':
      if (isTocOpen()) closeToc();
      else if (document.fullscreenElement) document.exitFullscreen?.();
      else if (isOverview()) toggleOverview();
      break;
  }
});

window.addEventListener('hashchange', () => {
  const n = parseInt(location.hash.slice(1), 10);
  if (Number.isFinite(n) && n - 1 !== idx) go(n - 1, false);
});

window.addEventListener('resize', () => {
  if (!isOverview()) rescale();
});
document.addEventListener('fullscreenchange', rescale);

fitToggle.addEventListener('click', toggleFit);
document.getElementById('list-toggle')?.addEventListener('click', () => {
  if (!window.__LIKEIT_STANDALONE__) location.href = location.pathname;
});
document.getElementById('toc-toggle')?.addEventListener('click', toggleToc);
document.getElementById('hint')?.addEventListener('click', e => {
  const chip = (e.target as HTMLElement | null)?.closest<HTMLElement>('[data-hint]');
  if (!chip) return;
  switch (chip.dataset.hint) {
    case 'toc': toggleToc(); break;
    case 'overview': toggleOverview(); break;
    case 'fullscreen': toggleFullscreen(); break;
    case 'list':
      if (!window.__LIKEIT_STANDALONE__) location.href = location.pathname;
      break;
  }
});
document.getElementById('toc-close')?.addEventListener('click', closeToc);
tocPanel?.addEventListener('click', e => {
  if (e.target === tocPanel) closeToc();
});

document.addEventListener('click', e => {
  const link = (e.target as HTMLElement | null)?.closest<HTMLElement>('[data-goto]');
  if (!link) return;
  e.preventDefault();
  const n = parseInt(link.dataset.goto ?? '', 10);
  if (Number.isFinite(n)) go(n - 1);
  if (isTocOpen()) closeToc();
});

deck.addEventListener('click', e => {
  const target = e.target as HTMLElement | null;
  if (isOverview()) {
    const section = target?.closest<HTMLElement>('.slide');
    if (!section) return;
    go(slides.indexOf(section));
    toggleOverview();
    return;
  }

  const btn = target?.closest<HTMLElement>('.tab-btn');
  if (!btn) return;
  const tabs = btn.closest('.tabs');
  if (!tabs) return;

  const index = btn.dataset.tab;
  tabs.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b === btn));
  tabs.querySelectorAll<HTMLElement>('.tab-pane').forEach(p => {
    p.classList.toggle('active', p.dataset.pane === index);
  });

  const section = btn.closest<HTMLElement>('.slide');
  if (section) fit(section);
});

let touchX = 0;
let touchY = 0;
window.addEventListener('touchstart', e => {
  touchX = e.touches[0].clientX;
  touchY = e.touches[0].clientY;
}, { passive: true });

window.addEventListener('touchend', e => {
  const dx = e.changedTouches[0].clientX - touchX;
  const dy = e.changedTouches[0].clientY - touchY;
  if (isOverview() || isTocOpen() || pickerMode) return;
  if (Math.abs(dx) < 45 || Math.abs(dx) < Math.abs(dy)) return;
  if (dx < 0) next();
  else prev();
}, { passive: true });

const WHEEL_STEP = 40;
const GESTURE_GAP = 120;
let wheelAcc = 0;
let lastWheelAt = 0;
let flippedInGesture = false;

window.addEventListener('wheel', e => {
  if (isOverview() || isTocOpen() || pickerMode || e.ctrlKey) return;
  e.preventDefault();

  const now = performance.now();
  if (now - lastWheelAt > GESTURE_GAP) {
    wheelAcc = 0;
    flippedInGesture = false;
  }
  lastWheelAt = now;
  if (flippedInGesture) return;

  wheelAcc += e.deltaY;
  if (Math.abs(wheelAcc) < WHEEL_STEP) return;

  if (wheelAcc > 0) next();
  else prev();
  flippedInGesture = true;
}, { passive: false });

window.addEventListener('dragover', e => e.preventDefault());
window.addEventListener('drop', async e => {
  e.preventDefault();
  const file = e.dataTransfer?.files?.[0];
  if (!file) return;
  build(await file.text(), null);
});

/* ---------- 启动与热更新 ---------- */

async function enterPicker(): Promise<void> {
  pickerMode = true;
  document.body.classList.add('is-picker');
  canvasFx.setActive(true);
  closeToc();
  hud.style.display = 'none';
  fitToggle.style.display = 'none';
  const listBtn = document.getElementById('list-toggle');
  if (listBtn) listBtn.style.display = 'none';
  const tocBtn = document.getElementById('toc-toggle');
  if (tocBtn) tocBtn.style.display = 'none';
  const hint = document.getElementById('hint');
  if (hint) hint.style.display = 'none';
  await renderPicker(md => registry.renderMarkdown(md, getMarkdownEngine()));
}

async function loadFromUrl(src: string, preserveIndex?: number): Promise<void> {
  try {
    const res = await fetch(src, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    build(await res.text(), new URL(src, location.href).href, preserveIndex);
  } catch (err) {
    const msgEl = document.getElementById('error-msg');
    if (msgEl) {
      msgEl.textContent =
        `无法加载 ${src}（${err instanceof Error ? err.message : String(err)}）。`;
    }
    const errEl = document.getElementById('error');
    if (errEl) errEl.hidden = false;
    pageno.textContent = '';
  }
}

async function boot(): Promise<void> {
  if (typeof window.__LIKEIT_EMBEDDED_MD__ === 'string') {
    build(window.__LIKEIT_EMBEDDED_MD__, null);
    updateFitLabel();
    rescale();
    return;
  }

  const src = new URLSearchParams(location.search).get('src');
  currentSrc = src;

  if (!src) {
    await enterPicker();
  } else {
    await loadFromUrl(src);
    updateFitLabel();
    rescale();
  }

  connectLiveReload(() => {
    if (pickerMode) {
      void renderPicker(md => registry.renderMarkdown(md, getMarkdownEngine()));
    } else if (currentSrc) {
      void loadFromUrl(currentSrc, idx);
    }
  });
}

void boot();

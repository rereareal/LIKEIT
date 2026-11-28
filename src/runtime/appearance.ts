import { initArtBackdrop } from './artBackdrop.ts';

/**
 * appearance.ts —— 四季与星夜艺术纹理 + 5 套字体方案
 * 翻页时支持按页切换不同纹理主题，也可随时手动点击切换。
 */

const TEXTURE_KEY = 'likeit-texture';
const FONT_KEY = 'likeit-font';

export const TEXTURES = ['spring', 'summer', 'autumn', 'winter', 'starry'] as const;
export type TextureId = (typeof TEXTURES)[number];

export const TEXTURE_LABELS: Record<TextureId, string> = {
  spring: '春 · 折枝落樱',
  summer: '夏 · 荷风流云',
  autumn: '秋 · 疏枫银杏',
  winter: '冬 · 寒梅霜雪',
  starry: '夜 · 群星星轨',
};

export const FONTS = ['editorial', 'wenkai', 'fangsong', 'humanist', 'serif'] as const;
export type FontId = (typeof FONTS)[number];

export const FONT_LABELS: Record<FontId, string> = {
  editorial: '编辑混排（衬线标题 + 人文正文）',
  wenkai: '文楷书卷（霞鹜文楷 / 楷体）',
  fangsong: '公文仿宋（仿宋 / 宋体）',
  humanist: '现代人文（MiSans / Optima / 苹方）',
  serif: '画册全衬线（思源宋体 / Georgia）',
};

let toastTimer: number | null = null;

function showToast(text: string): void {
  let el = document.getElementById('likeit-toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'likeit-toast';
    document.body.appendChild(el);
  }
  el.textContent = text;
  el.classList.add('show');
  if (toastTimer !== null) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    el?.classList.remove('show');
  }, 1500);
}

export interface AppearanceController {
  nextTexture(notify?: boolean): void;
  setTextureForSlide(pageIndex: number): void;
  cycleFont(): void;
}

export function initAppearance(): AppearanceController {
  const backdrop = initArtBackdrop();

  let texture: TextureId = 'spring';
  try {
    const saved = localStorage.getItem(TEXTURE_KEY);
    if (saved && (TEXTURES as readonly string[]).includes(saved)) {
      texture = saved as TextureId;
    }
  } catch { /* 忽略 */ }

  let font: FontId = 'editorial';
  try {
    const saved = localStorage.getItem(FONT_KEY);
    if (saved && (FONTS as readonly string[]).includes(saved)) {
      font = saved as FontId;
    }
  } catch { /* 忽略 */ }

  const applyTexture = (t: TextureId, notify = false, persist = true) => {
    texture = t;
    document.documentElement.dataset.texture = t;
    backdrop.redraw(t);
    if (persist) {
      try { localStorage.setItem(TEXTURE_KEY, t); } catch { /* 忽略 */ }
    }
    document.querySelectorAll<HTMLElement>('[data-action="texture"]').forEach(btn => {
      btn.title = `主题纹理：${TEXTURE_LABELS[t]}（点击切换）`;
    });
    if (notify) showToast(TEXTURE_LABELS[t]);
  };

  const applyFont = (f: FontId, notify = false) => {
    font = f;
    document.documentElement.dataset.font = f;
    try { localStorage.setItem(FONT_KEY, f); } catch { /* 忽略 */ }
    document.querySelectorAll<HTMLElement>('[data-action="font"]').forEach(btn => {
      btn.title = `字体：${FONT_LABELS[f]}（点击切换）`;
    });
    if (notify) showToast(`字体 · ${FONT_LABELS[f]}`);
  };

  const nextTexture = (notify = true) => {
    const others = TEXTURES.filter(t => t !== texture);
    const next = others[Math.floor(Math.random() * others.length)];
    applyTexture(next, notify, true);
  };

  // 放映翻页时：每切一页自动换一种四季/星夜纹理（不弹 toast 打扰观看）
  const setTextureForSlide = (pageIndex: number) => {
    const next = TEXTURES[Math.abs(pageIndex) % TEXTURES.length];
    applyTexture(next, false, false);
  };

  const cycleFont = () => {
    const idx = FONTS.indexOf(font);
    const next = FONTS[(idx + 1) % FONTS.length];
    applyFont(next, true);
  };

  applyTexture(texture, false, false);
  applyFont(font, false);

  document.addEventListener('click', e => {
    const btn = (e.target as HTMLElement | null)?.closest<HTMLElement>('[data-action]');
    if (!btn) return;
    if (btn.dataset.action === 'texture') nextTexture(true);
    else if (btn.dataset.action === 'font') cycleFont();
  });

  return { nextTexture, setTextureForSlide, cycleFont };
}

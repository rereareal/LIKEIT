const THEME_KEY = 'likeit-theme';

export type ThemeMode = 'light' | 'dark';

const ICON_MOON =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>';
const ICON_SUN =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>';

export function initTheme(toggleBtn: HTMLButtonElement | null): {
  toggle: () => void;
  current: () => ThemeMode;
} {
  let mode: ThemeMode = 'light';
  try {
    if (localStorage.getItem(THEME_KEY) === 'dark') mode = 'dark';
  } catch { /* 隐私模式下忽略 */ }

  const apply = () => {
    document.documentElement.dataset.theme = mode;
    if (!toggleBtn) return;
    const dark = mode === 'dark';
    toggleBtn.innerHTML = dark ? ICON_SUN : ICON_MOON;
    toggleBtn.setAttribute('aria-label', dark ? '切换浅色模式' : '切换深色模式');
    toggleBtn.title = dark ? '切换浅色模式（D）' : '切换深色模式（D）';
  };

  const toggle = () => {
    mode = mode === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem(THEME_KEY, mode); } catch { /* 忽略 */ }
    apply();
  };

  apply();
  toggleBtn?.addEventListener('click', toggle);

  return { toggle, current: () => mode };
}

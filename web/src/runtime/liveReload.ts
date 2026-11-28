/**
 * 订阅 Go CLI 的 SSE `/api/events`，文件变动时无感热更新当前幻灯片或选择页。
 */
export function connectLiveReload(onReload: () => void): void {
  if (typeof EventSource === 'undefined') return;
  if (location.protocol === 'file:') return;

  let es: EventSource | null = null;
  let timer: number | null = null;

  const start = () => {
    es = new EventSource('/api/events');
    es.addEventListener('reload', () => {
      onReload();
    });
    es.onerror = () => {
      es?.close();
      es = null;
      if (timer !== null) window.clearTimeout(timer);
      timer = window.setTimeout(start, 2000);
    };
  };

  start();
}

declare global {
  interface Window {
    mermaid?: {
      initialize(cfg: Record<string, unknown>): void;
      render(id: string, graph: string): Promise<{ svg: string }>;
    };
  }
}

let mermaidReady: Promise<NonNullable<Window['mermaid']>> | null = null;

function loadMermaid(): Promise<NonNullable<Window['mermaid']>> {
  if (mermaidReady) return mermaidReady;
  if (window.mermaid) {
    initMermaid(window.mermaid);
    mermaidReady = Promise.resolve(window.mermaid);
    return mermaidReady;
  }

  mermaidReady = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'vendor/mermaid/mermaid.min.js';
    s.onload = () => {
      try {
        if (!window.mermaid) throw new Error('mermaid unavailable');
        initMermaid(window.mermaid);
        resolve(window.mermaid);
      } catch (e) {
        reject(e);
      }
    };
    s.onerror = reject;
    document.head.appendChild(s);
  });
  return mermaidReady;
}

function initMermaid(mermaid: NonNullable<Window['mermaid']>): void {
  mermaid.initialize({
    startOnLoad: false,
    theme: 'base',
    fontFamily: getComputedStyle(document.body).fontFamily,
    themeVariables: {
      primaryColor: '#ffffff',
      primaryTextColor: '#1f2937',
      primaryBorderColor: '#e3ddf0',
      lineColor: '#b8b0cb',
      secondaryColor: '#fbfaff',
      tertiaryColor: '#ffffff',
      edgeLabelBackground: '#ffffff',
      clusterBkg: '#fbfaff',
      clusterBorder: '#e3ddf0',
      fontSize: '20px',
    },
    flowchart: {
      curve: 'basis',
      padding: 14,
      nodeSpacing: 52,
      rankSpacing: 62,
      useMaxWidth: true,
    },
  });
}

export async function renderMermaid(body: HTMLElement): Promise<boolean> {
  const blocks = [...body.querySelectorAll<HTMLElement>('pre > code.language-mermaid')];
  if (!blocks.length) return false;

  let mermaid: NonNullable<Window['mermaid']>;
  try {
    mermaid = await loadMermaid();
  } catch {
    return false;
  }

  for (const code of blocks) {
    const pre = code.parentElement;
    if (!pre) continue;
    const graph = code.textContent ?? '';
    try {
      const { svg } = await mermaid.render('mmd-' + Math.random().toString(36).slice(2), graph);
      const box = document.createElement('div');
      box.className = 'diagram';
      box.innerHTML = svg;
      box.querySelectorAll('.node rect, .node .label-container').forEach(r => {
        r.setAttribute('rx', '10');
        r.setAttribute('ry', '10');
      });
      pre.replaceWith(box);
    } catch (err) {
      pre.classList.add('diagram-error');
      pre.title = '图表语法错误：' + (err instanceof Error ? err.message : String(err));
    }
  }
  return true;
}

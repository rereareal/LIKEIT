import { escapeHtml, parseChartRows, splitColumns } from '../parser/blocks.ts';
import type { BlockContext, BlockRegistry } from './registry.ts';

function chartTitle(arg: string, ctx: BlockContext): string {
  return arg ? `<div class="chart-title">${ctx.renderInline(arg)}</div>` : '';
}

function renderBars(arg: string, body: string, ctx: BlockContext): string {
  const rows = parseChartRows(body);
  if (!rows.length) return `<p class="muted">图表需要「标签 | 数值」形式的行。</p>`;

  const max = Math.max(...rows.map(r => r.value), 1);
  const bars = rows.map(r => {
    const width = (r.value / max) * 100;
    return (
      `<div class="bar-row">` +
        `<span class="bar-label">${escapeHtml(r.label)}</span>` +
        `<span class="bar-track"><span class="bar-fill" style="width:${width.toFixed(1)}%"></span></span>` +
        `<span class="bar-value">${escapeHtml(r.raw)}</span>` +
      `</div>`
    );
  }).join('');

  return `<div class="chart bars">${chartTitle(arg, ctx)}${bars}</div>`;
}

function renderPie(arg: string, body: string, ctx: BlockContext): string {
  const rows = parseChartRows(body).filter(r => r.value > 0);
  if (!rows.length) return `<p class="muted">图表需要「标签 | 数值」形式的行。</p>`;

  const total = rows.reduce((s, r) => s + r.value, 0);
  let acc = 0;
  const stops: string[] = [];
  rows.forEach((r, i) => {
    const start = acc;
    acc += (r.value / total) * 100;
    stops.push(`var(--chart-${(i % 6) + 1}) ${start.toFixed(2)}% ${acc.toFixed(2)}%`);
  });

  const legend = rows.map((r, i) => {
    const pct = Math.round((r.value / total) * 100);
    return (
      `<li>` +
        `<span class="swatch" style="background:var(--chart-${(i % 6) + 1})"></span>` +
        `<span class="legend-label">${escapeHtml(r.label)}</span>` +
        `<span class="legend-value">${pct}%</span>` +
      `</li>`
    );
  }).join('');

  return (
    `<div class="chart pie">${chartTitle(arg, ctx)}` +
      `<div class="pie-wrap">` +
        `<div class="pie-ring" style="background:conic-gradient(${stops.join(', ')})"></div>` +
        `<ul class="pie-legend">${legend}</ul>` +
      `</div>` +
    `</div>`
  );
}

function renderBadges(_arg: string, body: string): string {
  const items: string[] = [];
  for (const line of body.split(/\r?\n/)) {
    const t = line.trim();
    if (!t) continue;
    const m = t.match(/^(ok|info|warn|bad)\s+(.+)$/i);
    const tone = m ? m[1].toLowerCase() : 'info';
    const label = m ? m[2].trim() : t;
    if (!label) continue;
    items.push(`<span class="badge ${tone}">${escapeHtml(label)}</span>`);
  }

  if (!items.length) return `<p class="muted">状态标签需要「ok / info / warn / bad + 文字」。</p>`;
  return `<div class="badges">${items.join('')}</div>`;
}

function renderTabs(arg: string, body: string, ctx: BlockContext): string {
  const labels = arg ? arg.split(/[|｜]/).map(s => s.trim()) : [];
  const panes = splitColumns(body).map(c => c.trim()).filter(Boolean);

  const buttons = panes.map((_, i) =>
    `<button type="button" class="tab-btn${i === 0 ? ' active' : ''}" data-tab="${i}">${escapeHtml(labels[i] || `选项卡 ${i + 1}`)}</button>`
  ).join('');

  const contents = panes.map((p, i) =>
    `<div class="tab-pane${i === 0 ? ' active' : ''}" data-pane="${i}">${ctx.renderMarkdown(p)}</div>`
  ).join('');

  return `<div class="tabs"><div class="tab-bar">${buttons}</div><div class="tab-body">${contents}</div></div>`;
}

/**
 * 注册 Likeit 所有内置排版块。
 * 以后新增语法只需在此处（或独立文件）调用 registry.register(...)。
 */
export function registerBuiltinBlocks(registry: BlockRegistry): void {
  registry.register({
    name: 'toc',
    render: arg => {
      const pages = /^pages$/i.test(arg) ? ' data-toc-pages' : '';
      return `<div class="toc" data-toc${pages}></div>`;
    },
  });

  registry.register({
    name: 'chapter',
    render: (arg, body, ctx) => {
      const title = arg ? ctx.renderInline(arg) : '';
      const sub = body.trim() ? ctx.renderMarkdown(body.trim()) : '';
      return (
        `<div class="chapter-divider">` +
          `<span class="chapter-num"></span>` +
          `<h2>${title}</h2>` +
          sub +
        `</div>`
      );
    },
  });

  registry.register({
    name: 'cols',
    aliases: ['grid'],
    render: (arg, body, ctx) => {
      const style = arg ? ` style="grid-template-columns:${escapeHtml(arg)}"` : '';
      const inner = splitColumns(body)
        .map(c => `<div class="col">${ctx.renderMarkdown(c.trim())}</div>`)
        .join('');
      return `<div class="cols"${style}>${inner}</div>`;
    },
  });

  registry.register({
    name: 'card',
    render: (arg, body, ctx) => {
      const title = arg ? `<div class="card-title">${ctx.renderInline(arg)}</div>` : '';
      return `<div class="card">${title}${ctx.renderMarkdown(body.trim())}</div>`;
    },
  });

  registry.register({
    name: 'cards',
    render: (arg, body, ctx) => {
      const cells = splitColumns(body).map(c => c.trim()).filter(Boolean);
      const cols = arg
        ? (/^\d+$/.test(arg) ? `repeat(${arg}, minmax(0, 1fr))` : escapeHtml(arg))
        : `repeat(${cells.length || 2}, minmax(0, 1fr))`;
      const inner = cells
        .map(c => `<div class="card">${ctx.renderMarkdown(c)}</div>`)
        .join('');
      return `<div class="cards" style="grid-template-columns:${cols}">${inner}</div>`;
    },
  });

  registry.register({
    name: 'timeline',
    render: (_arg, body, ctx) => `<div class="timeline">${ctx.renderMarkdown(body.trim())}</div>`,
  });

  registry.register({
    name: 'badges',
    render: renderBadges,
  });

  registry.register({
    name: 'bars',
    render: renderBars,
  });

  registry.register({
    name: 'pie',
    aliases: ['donut'],
    render: renderPie,
  });

  registry.register({
    name: 'tabs',
    render: renderTabs,
  });

  for (const kind of ['note', 'tip', 'warn'] as const) {
    registry.register({
      name: kind,
      render: (_arg, body, ctx) => `<div class="callout ${kind}">${ctx.renderMarkdown(body.trim())}</div>`,
    });
  }
}

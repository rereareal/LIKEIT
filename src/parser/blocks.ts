export interface MarkdownEngine {
  parse(md: string): string;
  parseInline(md: string): string;
}

export interface ChartRow {
  label: string;
  raw: string;
  value: number;
}

export function escapeHtml(s: string): string {
  return String(s).replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[c] || c));
}

/**
 * 通用 ::: 块展开器：识别任意 `::: <kind> [arg]` 并支持任意层级嵌套，
 * 代码块（``` / ~~~）内部的 ::: 会被原样保留。
 */
export function expandBlocks(
  md: string,
  render: (kind: string, arg: string, body: string) => string,
  hold: (html: string) => string = html => html,
): string {
  const lines = md.split(/\r?\n/);
  const out: string[] = [];
  let inFence = false;
  let fenceChar = '';

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    const fence = line.match(/^\s*(```+|~~~+)/);
    if (fence) {
      if (!inFence) {
        inFence = true;
        fenceChar = fence[1][0];
      } else if (fence[1][0] === fenceChar) {
        inFence = false;
      }
      out.push(line);
      continue;
    }
    if (inFence) {
      out.push(line);
      continue;
    }

    const open = line.match(/^:::\s*([a-zA-Z][\w-]*)(?:\s+(.*))?\s*$/);
    if (!open) {
      out.push(line);
      continue;
    }

    const kind = open[1].toLowerCase();
    const arg = (open[2] || '').trim();

    let depth = 1;
    let j = i + 1;
    let innerFence = false;
    let innerFenceChar = '';

    for (; j < lines.length; j++) {
      const inner = lines[j];
      const f = inner.match(/^\s*(```+|~~~+)/);
      if (f) {
        if (!innerFence) {
          innerFence = true;
          innerFenceChar = f[1][0];
        } else if (f[1][0] === innerFenceChar) {
          innerFence = false;
        }
        continue;
      }
      if (innerFence) continue;

      if (/^:::\s*$/.test(inner)) {
        depth--;
        if (depth === 0) break;
      } else if (/^:::\s*[a-zA-Z][\w-]*/.test(inner)) {
        depth++;
      }
    }

    const body = lines.slice(i + 1, j).join('\n');
    out.push(hold(render(kind, arg, body)));
    i = j;
  }

  return out.join('\n');
}

/**
 * 按独占一行的 ||| 分栏；代码块和嵌套 ::: 块里的 ||| 不算分隔符。
 */
export function splitColumns(body: string): string[] {
  const out: string[] = [];
  let cur: string[] = [];
  let fence = false;
  let fenceChar = '';
  let depth = 0;

  for (const line of body.split(/\r?\n/)) {
    const f = line.match(/^\s*(```+|~~~+)/);
    if (f) {
      if (!fence) {
        fence = true;
        fenceChar = f[1][0];
      } else if (f[1][0] === fenceChar) {
        fence = false;
      }
    }

    if (!fence) {
      if (/^:::\s*$/.test(line)) {
        if (depth > 0) depth--;
      } else if (/^:::\s*[a-zA-Z][\w-]*/.test(line)) {
        depth++;
      } else if (depth === 0 && /^\s*\|\|\|\s*$/.test(line)) {
        out.push(cur.join('\n'));
        cur = [];
        continue;
      }
    }

    cur.push(line);
  }

  out.push(cur.join('\n'));
  return out;
}

/**
 * 图表数据：每行「标签 | 数值」，数值可以是 40、40%、3.5h。
 */
export function parseChartRows(body: string): ChartRow[] {
  const rows: ChartRow[] = [];
  for (const line of body.split(/\r?\n/)) {
    const t = line.trim();
    if (!t) continue;
    const m = t.match(/^(.*?)[|｜]([^|｜]*)$/);
    if (!m) continue;

    const label = m[1].trim();
    const raw = m[2].trim();
    if (!label) continue;

    const num = parseFloat(raw.replace(/[^0-9.-]/g, ''));
    rows.push({ label, raw, value: Number.isFinite(num) && num > 0 ? num : 0 });
  }
  return rows;
}

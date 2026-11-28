/**
 * 按独占一行的 --- 分页；代码块（``` 或 ~~~）内部的 --- 不算分页符。
 */
export function splitSlides(md: string): string[] {
  const out: string[] = [];
  let cur: string[] = [];
  let inFence = false;
  let fenceChar = '';

  for (const line of md.split(/\r?\n/)) {
    const fence = line.match(/^\s*(```+|~~~+)/);
    if (fence) {
      if (!inFence) {
        inFence = true;
        fenceChar = fence[1][0];
      } else if (fence[1][0] === fenceChar) {
        inFence = false;
      }
      cur.push(line);
      continue;
    }

    if (!inFence && /^\s*---+\s*$/.test(line)) {
      out.push(cur.join('\n'));
      cur = [];
      continue;
    }

    cur.push(line);
  }

  out.push(cur.join('\n'));
  return out.filter(s => s.trim() !== '');
}

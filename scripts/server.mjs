#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { dirname, extname, join, normalize, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { rolldown } from 'rolldown';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = join(root, 'src');
const specPath = join(root, 'cli', 'embed', 'spec.md');
const DECK_EXT = '.likeit.md';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.pdf': 'application/pdf',
};

const KNOWN_BLOCKS = new Set([
  'chapter', 'toc', 'cols', 'grid', 'card', 'cards',
  'timeline', 'badges', 'bars', 'pie', 'donut', 'tabs',
  'note', 'tip', 'warn',
]);

function printHelp() {
  console.log(`
  LIKEIT

  用法:
    likeit [name] [flags]      启动本地预览服务（支持热更新）
    likeit check [target]      校验讲稿语法
    likeit spec                输出精简语法规范

  选项:
    --dir <path>    讲稿目录（默认 ./likeit）
    --port <num>    监听端口（默认 8000）
    --no-open       不自动打开浏览器
    -h, --help      显示帮助
`);
}

function isDeckFile(name) {
  return name.toLowerCase().endsWith(DECK_EXT) && !name.startsWith('.');
}

function trimDeckExt(name) {
  return name.toLowerCase().endsWith(DECK_EXT) ? name.slice(0, -DECK_EXT.length) : name;
}

function extractDeckMeta(filePath, fallback) {
  let title = fallback;
  let subtitle = '';
  let slides = 1;

  let text = '';
  try {
    text = readFileSync(filePath, 'utf8');
  } catch {
    return { title, subtitle, slides };
  }

  let inFence = false;
  let fenceChar = '';
  let inFirstSlide = true;
  let foundTitle = false;
  let hasContent = false;

  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    const fence = trimmed.match(/^(```+|~~~+)/);
    if (fence) {
      if (!inFence) {
        inFence = true;
        fenceChar = fence[1][0];
      } else if (fence[1][0] === fenceChar) {
        inFence = false;
      }
      hasContent = true;
      continue;
    }
    if (inFence) continue;

    if (/^\s*---+\s*$/.test(line)) {
      inFirstSlide = false;
      slides++;
      continue;
    }

    if (!trimmed) continue;
    hasContent = true;

    if (!foundTitle && trimmed.startsWith('# ')) {
      const t = trimmed.slice(2).trim();
      if (t) {
        title = t;
        foundTitle = true;
      }
      continue;
    }

    if (inFirstSlide && foundTitle && !subtitle && !trimmed.startsWith(':::') && !trimmed.startsWith('![')) {
      const sub = trimmed.replace(/^[#>\s]+/, '').trim();
      if (sub) subtitle = sub;
    }
  }

  if (!hasContent) slides = 0;
  return { title, subtitle, slides };
}

function discoverDecks(deckRoot) {
  if (!existsSync(deckRoot)) return [];
  let st;
  try {
    st = statSync(deckRoot);
  } catch {
    return [];
  }
  if (!st.isDirectory()) return [];

  const decks = [];
  const walk = dir => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith('.')) continue;
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile() && isDeckFile(entry.name)) {
        const rel = relative(deckRoot, full).split(sep).join('/');
        const dirPart = dirname(rel);
        const group = dirPart === '.' ? '' : dirPart;
        const meta = extractDeckMeta(full, trimDeckExt(entry.name));
        decks.push({
          path: rel,
          name: entry.name,
          group,
          title: meta.title,
          subtitle: meta.subtitle,
          slides: meta.slides,
        });
      }
    }
  };
  walk(deckRoot);

  decks.sort((a, b) => {
    if (a.group !== b.group) {
      if (a.group === '') return -1;
      if (b.group === '') return 1;
      return a.group.toLowerCase().localeCompare(b.group.toLowerCase());
    }
    return a.name.toLowerCase().localeCompare(b.name.toLowerCase());
  });
  return decks;
}

function findDeck(deckRoot, query) {
  const decks = discoverDecks(deckRoot);
  const q = query.trim().replace(/\\/g, '/').toLowerCase();
  const qWithExt = q.endsWith(DECK_EXT) ? q : q + DECK_EXT;

  for (const d of decks) {
    const p = d.path.toLowerCase();
    const n = d.name.toLowerCase();
    if (p === q || p === qWithExt || n === q || n === qWithExt) {
      return { found: d, matches: [] };
    }
  }

  const needle = trimDeckExt(q);
  const matches = decks.filter(d => {
    const stemPath = trimDeckExt(d.path.toLowerCase());
    const stemName = trimDeckExt(d.name.toLowerCase());
    return stemName.startsWith(needle) || stemPath.includes(needle);
  });

  if (matches.length === 1) return { found: matches[0], matches: [] };
  return { found: null, matches };
}

function checkDeckContent(filePath, content) {
  const issues = [];
  if (!content.trim()) {
    return [{ file: filePath, line: 1, message: '文件内容为空' }];
  }

  const lines = content.split(/\r?\n/);
  let inFence = false;
  let fenceChar = '';
  const stack = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const lineNo = i + 1;
    const fence = line.match(/^\s*(```+|~~~+)/);
    if (fence) {
      if (!inFence) {
        inFence = true;
        fenceChar = fence[1][0];
      } else if (fence[1][0] === fenceChar) {
        inFence = false;
      }
      continue;
    }
    if (inFence) continue;

    if (/^\s*---+\s*$/.test(line) && stack.length > 0) {
      const top = stack[stack.length - 1];
      issues.push({
        file: filePath,
        line: lineNo,
        message: `分页符 --- 出现在未闭合的 ::: ${top.kind}（第 ${top.line} 行）内部`,
      });
      stack.length = 0;
      continue;
    }

    if (/^:::\s*$/.test(line)) {
      if (stack.length === 0) {
        issues.push({ file: filePath, line: lineNo, message: '多余的闭合标记 :::（没有对应的开始块）' });
      } else {
        stack.pop();
      }
      continue;
    }

    const open = line.match(/^:::\s*([a-zA-Z][\w-]*)(?:\s+(.*))?\s*$/);
    if (open) {
      const kind = open[1].toLowerCase();
      if (!KNOWN_BLOCKS.has(kind)) {
        issues.push({ file: filePath, line: lineNo, message: `未知语法块 ::: ${kind}` });
      }
      stack.push({ kind, line: lineNo });
    }
  }

  if (inFence) {
    issues.push({ file: filePath, line: lines.length, message: '存在未闭合的代码块（``` 或 ~~~）' });
  }
  for (const frame of stack) {
    issues.push({ file: filePath, line: frame.line, message: `未闭合的语法块 ::: ${frame.kind}（缺少对应的 :::）` });
  }
  return issues;
}

function runCheck(args) {
  let dir = './likeit';
  let target = '';
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '-h' || a === '--help') {
      printHelp();
      return 0;
    } else if (a === '--dir' && i + 1 < args.length) {
      dir = args[++i];
    } else if (a.startsWith('--dir=')) {
      dir = a.slice('--dir='.length);
    } else if (!a.startsWith('-')) {
      target = a;
    }
  }

  const files = [];
  if (target) {
    if (!existsSync(target)) {
      console.error(`错误：找不到 ${target}`);
      return 1;
    }
    if (statSync(target).isDirectory()) {
      for (const d of discoverDecks(target)) files.push(join(target, d.path));
    } else {
      files.push(target);
    }
  } else {
    for (const d of discoverDecks(dir)) files.push(join(dir, d.path));
  }

  if (!files.length) {
    console.log(`未找到 *${DECK_EXT} 文件。`);
    return 0;
  }

  let total = 0;
  for (const f of files) {
    const issues = checkDeckContent(f, readFileSync(f, 'utf8'));
    for (const iss of issues) {
      console.error(`${iss.file}:${iss.line}: ${iss.message}`);
      total++;
    }
  }
  if (total > 0) {
    console.error(`\n发现 ${total} 个问题。`);
    return 1;
  }
  console.log(`校验通过（共 ${files.length} 个文件）。`);
  return 0;
}

function snapshotDir(dir) {
  if (!existsSync(dir)) return '';
  const entries = [];
  const walk = cur => {
    for (const entry of readdirSync(cur, { withFileTypes: true })) {
      if (entry.name.startsWith('.')) continue;
      const full = join(cur, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else {
        const st = statSync(full);
        entries.push(`${relative(dir, full)}|${st.size}|${st.mtimeMs}`);
      }
    }
  };
  walk(dir);
  entries.sort();
  return createHash('sha256').update(entries.join('\n')).digest('hex');
}

let cachedSlidesJS = '';
let cachedSlidesCSS = '';

async function bundleViewerInMemory() {
  const bundle = await rolldown({
    input: join(srcDir, 'main.ts'),
  });
  const { output } = await bundle.generate({
    format: 'iife',
    minify: true,
  });
  await bundle.close();
  cachedSlidesJS = output[0].code;

  const baseCSS = readFileSync(join(srcDir, 'slides.css'), 'utf8');
  const workspaceCSS = readFileSync(join(srcDir, 'styles', 'workspace.css'), 'utf8');
  cachedSlidesCSS = `${baseCSS}\n${workspaceCSS}`;
}

function serveSafeFile(res, base, relPath) {
  let rel = decodeURIComponent(relPath);
  if (rel.endsWith('/')) rel += 'index.html';
  const file = resolve(join(base, normalize(rel)));
  if (file !== base && !file.startsWith(base + sep)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }
  try {
    const data = readFileSync(file);
    res.writeHead(200, {
      'Content-Type': MIME[extname(file).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    res.end(data);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
  }
}

function openBrowser(url) {
  const [cmd, cmdArgs] =
    process.platform === 'darwin' ? ['open', [url]]
    : process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]]
    : ['xdg-open', [url]];
  try {
    const child = spawn(cmd, cmdArgs, { stdio: 'ignore', detached: true });
    child.on('error', () => {});
    child.unref();
  } catch { /* 忽略 */ }
}

async function runServe(args) {
  let dir = './likeit';
  let port = Number(process.env.PORT) || 8000;
  let open = true;
  let deck = '';

  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '-h' || a === '--help') {
      printHelp();
      return;
    } else if (a === '--no-open') {
      open = false;
    } else if (a === '--dir' && i + 1 < args.length) {
      dir = args[++i];
    } else if (a.startsWith('--dir=')) {
      dir = a.slice('--dir='.length);
    } else if (a === '--port' && i + 1 < args.length) {
      port = Number(args[++i]) || port;
    } else if (a.startsWith('--port=')) {
      port = Number(a.slice('--port='.length)) || port;
    } else if (a.startsWith('-')) {
      console.error(`不认识的参数：${a}（使用 --help 查看用法）`);
      process.exit(1);
    } else {
      deck = a;
    }
  }

  await bundleViewerInMemory();
  const absRoot = resolve(dir);
  let initialPath = '';

  if (deck) {
    const { found, matches } = findDeck(absRoot, deck);
    if (found) {
      initialPath = found.path;
    } else if (matches.length > 1) {
      console.error(`\n  「${deck}」匹配到多份：\n`);
      for (const m of matches) console.error(`    ${trimDeckExt(m.path)}  ${m.title}`);
      process.exit(1);
    } else {
      console.error(`\n  在 ${absRoot} 中找不到「${deck}」`);
      process.exit(1);
    }
  }

  const sseClients = new Set();
  let lastSnap = snapshotDir(absRoot);
  setInterval(() => {
    const cur = snapshotDir(absRoot);
    if (cur !== lastSnap) {
      lastSnap = cur;
      for (const client of sseClients) {
        client.write('event: reload\ndata: 1\n\n');
      }
    }
  }, 350).unref();

  const server = createServer((req, res) => {
    const { pathname } = new URL(req.url, 'http://localhost');

    if (pathname === '/api/decks') {
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end(JSON.stringify({ root: absRoot, decks: discoverDecks(absRoot) }));
      return;
    }

    if (pathname === '/api/events') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      });
      res.write(': connected\n\n');
      sseClients.add(res);
      req.on('close', () => sseClients.delete(res));
      return;
    }

    if (pathname === '/slides.js') {
      res.writeHead(200, {
        'Content-Type': 'text/javascript; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end(cachedSlidesJS);
      return;
    }

    if (pathname === '/slides.css') {
      res.writeHead(200, {
        'Content-Type': 'text/css; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end(cachedSlidesCSS);
      return;
    }

    if (pathname === '/decks' || pathname.startsWith('/decks/')) {
      serveSafeFile(res, absRoot, pathname.slice('/decks'.length));
      return;
    }

    serveSafeFile(res, srcDir, pathname);
  });

  server.listen(port, () => {
    const query = initialPath ? `?src=${encodeURIComponent('decks/' + initialPath)}` : '';
    const url = `http://localhost:${port}/${query}`;
    console.log(`\n  L I K E I T  →  ${url}\n`);
    if (open) openBrowser(url);
  });
}

const args = process.argv.slice(2);
if (args[0] === '--') args.shift();
const cmd = args[0];

if (cmd === '-h' || cmd === '--help' || cmd === 'help') {
  printHelp();
} else if (cmd === 'spec') {
  process.stdout.write(readFileSync(specPath, 'utf8'));
} else if (cmd === 'check') {
  process.exit(runCheck(args.slice(1)));
} else if (cmd === 'serve') {
  void runServe(args.slice(1));
} else {
  void runServe(args);
}

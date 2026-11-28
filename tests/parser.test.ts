import test from 'node:test';
import assert from 'node:assert/strict';
import { splitSlides } from '../src/parser/slides.ts';
import { expandBlocks, parseChartRows, splitColumns } from '../src/parser/blocks.ts';
import { BlockRegistry } from '../src/blocks/registry.ts';
import { registerBuiltinBlocks } from '../src/blocks/builtin.ts';

const stubMarkdown = {
  parse: (md: string) => `<p>${md.trim()}</p>`,
  parseInline: (md: string) => md,
};

test('splitSlides ignores --- inside fenced code blocks', () => {
  const md = [
    '# Page 1',
    '```yaml',
    '---',
    'a: 1',
    '```',
    '---',
    '# Page 2',
  ].join('\n');

  const slides = splitSlides(md);
  assert.equal(slides.length, 2);
  assert.match(slides[0], /a: 1/);
  assert.match(slides[1], /Page 2/);
});

test('expandBlocks supports nested ::: blocks and ignores fences', () => {
  const md = [
    '::: cols 1fr 1fr',
    '::: card Left',
    'hello',
    ':::',
    '|||',
    '```md',
    '::: card NotABlock',
    ':::',
    '```',
    ':::',
  ].join('\n');

  const seen: string[] = [];
  expandBlocks(md, (kind, arg, body) => {
    seen.push(`${kind}:${arg}`);
    return `[${kind}:${body.length}]`;
  });

  assert.deepEqual(seen, ['cols:1fr 1fr']);
});

test('splitColumns ignores ||| inside nested ::: blocks and code fences', () => {
  const body = [
    '::: cards 2',
    'A',
    '|||',
    'B',
    ':::',
    '|||',
    'Right col',
  ].join('\n');

  const cols = splitColumns(body);
  assert.equal(cols.length, 2);
  assert.match(cols[0], /cards 2/);
  assert.equal(cols[1].trim(), 'Right col');
});

test('parseChartRows parses values with units and full-width pipes', () => {
  const rows = parseChartRows('TypeScript | 40%\nGo｜3.5h\nEmpty | ');
  assert.equal(rows.length, 3);
  assert.deepEqual(rows[0], { label: 'TypeScript', raw: '40%', value: 40 });
  assert.deepEqual(rows[1], { label: 'Go', raw: '3.5h', value: 3.5 });
  assert.equal(rows[2].value, 0);
});

test('BlockRegistry renders built-in blocks and warns on unknown blocks', () => {
  const registry = new BlockRegistry();
  registerBuiltinBlocks(registry);

  assert.ok(registry.has('cols'));
  assert.ok(registry.has('donut'));

  const html = registry.renderMarkdown('::: card Title\nBody\n:::', stubMarkdown);
  assert.match(html, /class="card"/);
  assert.match(html, /class="card-title">Title/);

  const unknownHtml = registry.renderMarkdown('::: mystery\nfoo\n:::', stubMarkdown);
  assert.match(unknownHtml, /未知语法块/);
  assert.match(unknownHtml, /mystery/);
});

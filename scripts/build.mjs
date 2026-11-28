import { rolldown } from 'rolldown';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = resolve(root, 'src');
const outDir = resolve(root, 'cli', 'embed', 'viewer');

await rm(outDir, { recursive: true, force: true });
await mkdir(outDir, { recursive: true });

const bundle = await rolldown({
  input: resolve(srcDir, 'main.ts'),
});

await bundle.write({
  file: resolve(outDir, 'slides.js'),
  format: 'iife',
  minify: true,
});
await bundle.close();

const baseCSS = await readFile(resolve(srcDir, 'slides.css'), 'utf8');
const workspaceCSS = await readFile(resolve(srcDir, 'styles', 'workspace.css'), 'utf8');
await writeFile(resolve(outDir, 'slides.css'), `${baseCSS}\n${workspaceCSS}`, 'utf8');

await cp(resolve(srcDir, 'index.html'), resolve(outDir, 'index.html'));
await cp(resolve(srcDir, 'vendor'), resolve(outDir, 'vendor'), { recursive: true });

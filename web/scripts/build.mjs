import { rolldown } from 'rolldown';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const distDir = resolve(root, 'dist');
const cliEmbedDir = resolve(root, '..', 'cli', 'embed', 'viewer');

await rm(distDir, { recursive: true, force: true });
await mkdir(distDir, { recursive: true });

const bundle = await rolldown({
  input: resolve(root, 'src', 'main.ts'),
});

await bundle.write({
  file: resolve(distDir, 'slides.js'),
  format: 'iife',
  minify: true,
});
await bundle.close();

const baseCSS = await readFile(resolve(root, 'slides.css'), 'utf8');
const workspaceCSS = await readFile(resolve(root, 'src', 'styles', 'workspace.css'), 'utf8');
await writeFile(resolve(distDir, 'slides.css'), `${baseCSS}\n${workspaceCSS}`, 'utf8');

await cp(resolve(root, 'index.html'), resolve(distDir, 'index.html'));
await cp(resolve(root, 'vendor'), resolve(distDir, 'vendor'), { recursive: true });

await rm(cliEmbedDir, { recursive: true, force: true });
await mkdir(cliEmbedDir, { recursive: true });
await cp(distDir, cliEmbedDir, { recursive: true });

console.log('Built Likeit viewer with Rolldown (Oxc) → web/dist & cli/embed/viewer');

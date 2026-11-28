import { spawnSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const cliDir = join(root, 'cli');
const embedViewerDir = join(cliDir, 'embed', 'viewer');
const binDir = join(root, 'bin');

const isWin = process.platform === 'win32';
const goBin = 'go';
const binaryName = isWin ? 'likeit.exe' : 'likeit';

function run(cmd, args, cwd = root) {
  const res = spawnSync(cmd, args, { cwd, stdio: 'inherit' });
  if (res.error) {
    console.error(`Failed to run ${cmd}: ${res.error.message}`);
    process.exit(1);
  }
  if (res.status !== 0) {
    process.exit(res.status ?? 1);
  }
}

function withEmbedViewer(fn) {
  run(process.execPath, [join(root, 'scripts', 'build.mjs')], root);
  try {
    fn();
  } finally {
    rmSync(embedViewerDir, { recursive: true, force: true });
  }
}

function clean() {
  rmSync(binDir, { recursive: true, force: true });
  rmSync(embedViewerDir, { recursive: true, force: true });
}

const task = process.argv[2];

switch (task) {
  case 'clean':
    clean();
    break;
  case 'build:bin':
    withEmbedViewer(() => {
      mkdirSync(binDir, { recursive: true });
      run(goBin, ['build', '-o', join(binDir, binaryName), '.'], cliDir);
    });
    break;
  case 'test:cli':
    withEmbedViewer(() => {
      run(goBin, ['test', './...'], cliDir);
    });
    break;
  default:
    console.error(`Unknown task: ${task}`);
    process.exit(1);
}

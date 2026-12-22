// Runs the two test groups side by side.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const run = (file) => new Promise((resolve) => {
  const child = spawn(process.execPath, [fileURLToPath(new URL(file, import.meta.url))], { stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  child.stdout.on('data', (d) => (out += d));
  child.stderr.on('data', (d) => (out += d));
  child.on('close', (code) => { console.log(`--- ${file}\n${out}`); resolve(code); });
});
const codes = await Promise.all(['./unit.mjs', './e2e.mjs'].map(run));
process.exit(codes.some((c) => c !== 0) ? 1 : 0);

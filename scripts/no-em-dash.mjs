import fs from 'node:fs';
import path from 'node:path';

const TARGETS = ['src', 'public', 'README.md', 'index.html'];
const SKIP_DIRS = new Set(['node_modules', 'dist', '.git']);
const TEXT_EXT = new Set([
  '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs',
  '.json', '.html', '.md', '.css', '.svg', '.webmanifest', '.txt', '.xml',
]);

const violations = [];

function scanFile(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (!TEXT_EXT.has(ext)) return;
  const content = fs.readFileSync(filePath, 'utf8');
  const lines = content.split(/\r?\n/);
  lines.forEach((line, idx) => {
    if (/[\u2014\u2013]/.test(line)) {
      violations.push(`${filePath}:${idx + 1}: ${line.trim().slice(0, 120)}`);
    }
  });
}

function walk(entry) {
  if (!fs.existsSync(entry)) return;
  const stat = fs.statSync(entry);
  if (stat.isFile()) {
    scanFile(entry);
    return;
  }
  for (const ent of fs.readdirSync(entry, { withFileTypes: true })) {
    if (SKIP_DIRS.has(ent.name)) continue;
    const next = path.join(entry, ent.name);
    if (ent.isDirectory()) walk(next);
    else if (ent.isFile()) scanFile(next);
  }
}

for (const target of TARGETS) {
  walk(target);
}

if (violations.length > 0) {
  console.error(`Found ${violations.length} em/en dash violation(s):`);
  violations.forEach((v) => console.error('  ' + v));
  process.exit(1);
}

console.log('no-em-dash: 0 violations found in src/, public/, README.md, and index.html.');

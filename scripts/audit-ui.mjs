import { readdir, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import yaml from 'js-yaml';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FORBIDDEN = new Map([
  ['\u2014', 'em dash'],
  ['\u2013', 'en dash'],
  ['\u00B7', 'middle dot'],
  ['\u2022', 'bullet'],
  ['\u2012', 'figure dash'],
  ['\u2015', 'horizontal bar'],
  ['\u2027', 'hyphenation point'],
  ['\u2219', 'bullet operator'],
  ['\u22C5', 'dot operator'],
  ['\u30FB', 'katakana middle dot'],
]);
const DISGUISED = /&(mdash|ndash|middot|bull|centerdot|sdot);|&#(8212|8211|183|8226|x2014|x2013|xb7|x2022);|\\u(2014|2013|00b7|2022)|\\(2014|2013|00b7|b7|2022)\b/i;

const UI_ROOTS = ['src', 'index.html', 'public', 'data', 'capacitor.config.ts', 'vite.config.ts', 'resources/android/java', 'scripts/configure-android.mjs'];
const TEXT_FILE = /\.(tsx?|css|html|json|svg|java|mjs|webmanifest)$/;

async function walk(target) {
  const entries = await readdir(target, { withFileTypes: true }).catch(() => null);
  if (!entries) return [target];
  const nested = await Promise.all(entries.map((entry) => walk(path.join(target, entry.name))));
  return nested.flat();
}

const failures = [];
const files = [];
for (const item of UI_ROOTS) {
  const target = path.join(root, item);
  if (existsSync(target)) files.push(...(await walk(target)).filter((file) => TEXT_FILE.test(file)));
}

for (const file of files) {
  const name = path.relative(root, file);
  const lines = (await readFile(file, 'utf8')).split('\n');
  lines.forEach((line, index) => {
    for (const [char, label] of FORBIDDEN) {
      const column = line.indexOf(char);
      if (column !== -1) failures.push(`${name}:${index + 1} contains a ${label}: ${line.slice(Math.max(0, column - 30), column + 30).trim()}`);
    }
    if (DISGUISED.test(line)) failures.push(`${name}:${index + 1} contains an escaped dash or dot`);
  });
}

const jsonFiles = ['package.json', 'tsconfig.json', ...files.map((file) => path.relative(root, file)).filter((file) => file.endsWith('.json'))];
for (const file of jsonFiles) {
  try {
    JSON.parse(await readFile(path.join(root, file), 'utf8'));
  } catch (error) {
    failures.push(`${file} is not valid JSON: ${error.message}`);
  }
}

const workflowDir = path.join(root, '.github', 'workflows');
const workflows = existsSync(workflowDir) ? (await readdir(workflowDir)).filter((file) => /\.ya?ml$/.test(file)) : [];
for (const file of workflows) {
  try {
    const parsed = yaml.load(await readFile(path.join(workflowDir, file), 'utf8'));
    const jobs = Object.values(parsed?.jobs ?? {});
    if (jobs.length === 0 || jobs.some((job) => !job.steps?.length)) failures.push(`${file} has a job without steps`);
  } catch (error) {
    failures.push(`${file} is not valid YAML: ${error.message}`);
  }
}

if (failures.length > 0) {
  console.error(`[audit] ${failures.length} problems\n  ${failures.slice(0, 50).join('\n  ')}`);
  process.exit(1);
}
console.log(`[audit] ${files.length} UI files are free of dashes and dots, ${jsonFiles.length} JSON files and ${workflows.length} workflows are valid`);

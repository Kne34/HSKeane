import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';

const FILE = 'manifest.json';

async function versionOf(dir) {
  const digest = createHash('sha256');
  for (const file of (await readdir(dir)).filter((name) => name.endsWith('.json') && name !== FILE).sort()) {
    digest.update(file).update(await readFile(path.join(dir, file)));
  }
  return digest.digest('hex').slice(0, 12);
}

export async function writeManifest(dir, content) {
  const manifest = { version: await versionOf(dir), ...content };
  await writeFile(path.join(dir, FILE), JSON.stringify(manifest, null, 2));
  return manifest;
}

export async function readManifest(dir) {
  return JSON.parse(await readFile(path.join(dir, FILE), 'utf8'));
}

export async function addExtras(dir, extras) {
  const { version: _previous, ...manifest } = await readManifest(dir);
  return writeManifest(dir, { ...manifest, extras: [...new Set([...(manifest.extras ?? []), ...extras])].sort() });
}

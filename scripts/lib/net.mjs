import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const ATTEMPTS_PER_URL = 4;
const TIMEOUT_MS = 120_000;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export class SourceError extends Error {}

async function download(url) {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { 'user-agent': 'hskeane-dataset-builder' },
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.length === 0) throw new Error('empty response');
  return buffer;
}

export async function fetchSource({ name, urls, validate }, { cacheDir, log }) {
  await mkdir(cacheDir, { recursive: true });
  const key = createHash('sha1').update(urls[0]).digest('hex').slice(0, 12);
  const cached = path.join(cacheDir, `${key}-${path.basename(new URL(urls[0]).pathname)}`);

  if (existsSync(cached)) {
    log(`cached   ${name}`);
    return readFile(cached);
  }

  const failures = [];
  for (const url of urls) {
    for (let attempt = 1; attempt <= ATTEMPTS_PER_URL; attempt += 1) {
      try {
        const buffer = await download(url);
        validate?.(buffer);
        await writeFile(cached, buffer);
        log(`fetched  ${name} (${(buffer.length / 1024).toFixed(0)} KB)`);
        return buffer;
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        failures.push(`${url} attempt ${attempt}: ${reason}`);
        log(`retry    ${name}, attempt ${attempt} failed: ${reason}`);
        if (/HTTP 40[34]/.test(reason)) break;
        await wait(1000 * 2 ** (attempt - 1));
      }
    }
  }
  throw new SourceError(`Could not fetch ${name}.\n  ${failures.join('\n  ')}`);
}

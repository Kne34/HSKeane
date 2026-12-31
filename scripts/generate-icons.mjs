import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PAPER = '#F4EFE6';
const SEAL = '#B84A39';
const INK = '#FFFDF9';
const VIEW = 512;

const STROKES = [
  'M146 128C158 121 178 125 192 139C201 148 204 160 202 176C198 232 198 296 203 356C205 377 195 391 179 391C164 391 155 379 156 361C160 299 160 236 156 184C155 166 151 153 141 145C133 138 137 133 146 128Z',
  'M313 113C326 106 347 111 361 126C370 135 373 148 371 164C367 234 367 304 369 372C370 402 360 425 347 436C340 442 334 438 333 428C329 384 329 246 325 172C324 153 319 139 308 131C300 124 304 118 313 113Z',
  'M186 262C232 257 282 247 326 234C335 231 343 233 347 240C352 249 347 259 335 262C290 273 236 284 190 289C178 290 171 285 171 276C171 268 177 263 186 262Z',
];

const mark = (fill) => STROKES.map((d) => `<path d="${d}" fill="${fill}"/>`).join('');

const sealShape = ({ size, frame }) => {
  const offset = (VIEW - size) / 2;
  const radius = size * 0.085;
  const inset = size * 0.052;
  const hairline = size * 0.016;
  const outer = `<rect x="${offset}" y="${offset}" width="${size}" height="${size}" rx="${radius}" fill="${SEAL}"/>`;
  const inner = frame
    ? `<rect x="${offset + inset}" y="${offset + inset}" width="${size - inset * 2}" height="${size - inset * 2}" rx="${radius * 0.55}" fill="none" stroke="${INK}" stroke-width="${hairline}"/>`
    : '';
  const scale = (size / VIEW) * 1.02;
  const shift = (VIEW - VIEW * scale) / 2;
  return `${outer}${inner}<g transform="translate(${shift - 0.5 * scale} ${shift - 18 * scale}) scale(${scale})">${mark(INK)}</g>`;
};

const svg = (body, background = '') =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${VIEW} ${VIEW}" width="${VIEW}" height="${VIEW}">${background}${body}</svg>\n`;

const paper = (radius) => `<rect width="${VIEW}" height="${VIEW}" rx="${radius}" fill="${PAPER}"/>`;

const FULL = svg(sealShape({ size: 356, frame: true }), paper(112));
const SQUARE = svg(sealShape({ size: 356, frame: true }), paper(0));
const ROUND = svg(sealShape({ size: 316, frame: true }), paper(256));
const MASKABLE = svg(sealShape({ size: 292, frame: true }), paper(0));
const FOREGROUND = svg(sealShape({ size: 262, frame: true }));
const SPLASH = svg(sealShape({ size: 236, frame: true }));

const monochrome = () => {
  const size = 262;
  const offset = (VIEW - size) / 2;
  const scale = (size / VIEW) * 1.02;
  const shift = (VIEW - VIEW * scale) / 2;
  return svg(
    `<defs><mask id="cut"><rect width="${VIEW}" height="${VIEW}" fill="#fff"/><g transform="translate(${shift - 0.5 * scale} ${shift - 18 * scale}) scale(${scale})">${mark('#000')}</g></mask></defs><rect x="${offset}" y="${offset}" width="${size}" height="${size}" rx="${size * 0.085}" fill="#000" mask="url(#cut)"/>`,
  );
};

const render = async (source, size, file, { solid = false } = {}) => {
  const target = path.join(root, file);
  await mkdir(path.dirname(target), { recursive: true });
  const image = sharp(Buffer.from(source), { density: (72 * size * 2) / VIEW }).resize(size, size);
  if (solid) image.flatten({ background: PAPER }).removeAlpha();
  await image.png({ compressionLevel: 9 }).toFile(target);
};

const write = async (source, file) => {
  const target = path.join(root, file);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, source);
};

await write(FULL, 'public/icons/icon.svg');
await write(FOREGROUND, 'assets/icon-foreground.svg');
await write(monochrome(), 'assets/icon-monochrome.svg');
await render(FULL, 192, 'public/icons/icon-192.png');
await render(FULL, 512, 'public/icons/icon-512.png');
await render(MASKABLE, 512, 'public/icons/icon-maskable-512.png', { solid: true });
await render(SQUARE, 180, 'public/icons/apple-touch-icon.png', { solid: true });

const DENSITIES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
const res = 'resources/android/res';
for (const [density, factor] of Object.entries(DENSITIES)) {
  await render(FULL, 48 * factor, `${res}/mipmap-${density}/ic_launcher.png`);
  await render(ROUND, 48 * factor, `${res}/mipmap-${density}/ic_launcher_round.png`);
  await render(FOREGROUND, 108 * factor, `${res}/mipmap-${density}/ic_launcher_foreground.png`);
  await render(monochrome(), 108 * factor, `${res}/mipmap-${density}/ic_launcher_monochrome.png`);
}
await render(SPLASH, 864, `${res}/drawable-xxhdpi/ic_splash.png`);
console.log('[icons] PWA and Android icons written');

import { fetchSource } from './net.mjs';
import { LEVELS, READINGS_SOURCE, wordlistSource } from './sources.mjs';
import { parseCsv } from './text.mjs';
import { normaliseNumeric, splitSyllables } from './pinyin.mjs';
import { partsFromOfficial } from './definitions.mjs';

const HAN = /\p{Script=Han}/u;
const levelNumber = (label) => (label === '7-9' ? 7 : Number(label));

function expandOfficialRows(rows) {
  const expanded = [];
  for (const row of rows) {
    const variants = row.Variants ? JSON.parse(row.Variants).filter((item) => !item.Example) : [row];
    const listedHere = new Set();
    for (const variant of variants) {
      const hanzi = variant.Simplified.replace(/[…\d]/g, '');
      if (listedHere.has(hanzi)) continue;
      listedHere.add(hanzi);
      if (!hanzi || [...hanzi].some((char) => !HAN.test(char)) || hanzi === '〇') continue;
      const hint = /\[([^\]]+)\]/.exec(variant.CEDICT ?? row.CEDICT ?? '');
      expanded.push({
        hanzi,
        traditional: (variant.Traditional ?? row.Traditional).split('|'),
        pinyin: variant.Pinyin ?? row.Pinyin,
        parts: partsFromOfficial(variant.POS ?? row.POS),
        level: levelNumber(row.Level),
        hint: hint ? normaliseNumeric(hint[1]) : null,
      });
    }
  }
  return expanded;
}

function collectSyllables(wordlists) {
  const known = new Set(['m', 'n', 'ng', 'hm', 'o', 'ei', 'lo', 'yo']);
  for (const list of wordlists.values()) {
    for (const entry of list) {
      for (const form of entry.forms) {
        for (const item of normaliseNumeric(form.transcriptions.numeric ?? '')) {
          const letters = item.replace(/\d$/, '');
          if (letters !== 'r' && /^[a-zü]+$/.test(letters)) known.add(letters);
        }
      }
    }
  }
  return known;
}


const CONTEXTUAL =
  '得 地 还 长 为 着 了 只 种 发 便 乐 数 差 背 倒 处 传 弹 调 间 量 占 转 结 将 尽 难 强 切 曲 散 省 系 兴 与 载 折 盛 待 担 供 落'.split(' ');

export async function loadLexicon(edition, context) {
  const wordlists = new Map();
  for (const level of LEVELS) {
    wordlists.set(level, JSON.parse((await fetchSource(wordlistSource(edition, level), context)).toString('utf8')));
  }
  const official = expandOfficialRows(parseCsv((await fetchSource(READINGS_SOURCE, context)).toString('utf8').replace(/^\uFEFF/, '')));
  const known = collectSyllables(wordlists);
  const unread = [];
  for (const row of official) {
    row.syllables = splitSyllables(row.pinyin, [...row.hanzi].length, known, row.hint);
    if (!row.syllables && row.level <= 5) unread.push(`${row.hanzi} ${row.pinyin}`);
  }

  const lexicon = new Map();
  for (const row of official) {
    if (!row.syllables) continue;
    const previous = lexicon.get(row.hanzi);
    if (!previous) lexicon.set(row.hanzi, { level: row.level, syllables: row.syllables, parts: row.parts, ambiguous: false });
    else if (previous.syllables.join(' ') !== row.syllables.join(' ')) previous.ambiguous = true;
  }
  for (const char of CONTEXTUAL) {
    const item = lexicon.get(char);
    if (item) item.ambiguous = true;
  }
  if (edition !== '2021') {
    const listed = new Map([...wordlists].flatMap(([level, list]) => list.map((entry) => [entry.simplified, level])));
    for (const [hanzi, item] of lexicon) item.level = listed.get(hanzi) ?? 7;
  }
  return { wordlists, official, lexicon, unread };
}

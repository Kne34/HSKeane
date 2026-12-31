const MARKS = {
  a: 'āáǎà',
  e: 'ēéěè',
  i: 'īíǐì',
  o: 'ōóǒò',
  u: 'ūúǔù',
  ü: 'ǖǘǚǜ',
  n: '\u0000ńňǹ',
  m: '\u0000ḿ\u0000\u0000',
};

const TONE_BY_CHAR = new Map();
for (const [base, row] of Object.entries(MARKS)) {
  [...row].forEach((char, index) => {
    if (char !== '\u0000') TONE_BY_CHAR.set(char, { base, tone: index + 1 });
  });
}

export const stripTones = (text) =>
  [...text.normalize('NFC')]
    .map((char) => {
      const hit = TONE_BY_CHAR.get(char.toLowerCase());
      if (!hit) return char;
      return char === char.toLowerCase() ? hit.base : hit.base.toUpperCase();
    })
    .join('');

export const toneOf = (syllable) => {
  for (const char of syllable.normalize('NFC').toLowerCase()) {
    const hit = TONE_BY_CHAR.get(char);
    if (hit) return hit.tone;
  }
  return 5;
};

export const toPlain = (text) => stripTones(text).toLowerCase().replace(/ü/g, 'u');

export const toNumeric = (syllable) => `${stripTones(syllable).toLowerCase()}${toneOf(syllable)}`;

export const normaliseNumeric = (numeric) =>
  numeric
    .toLowerCase()
    .replace(/u:/g, 'ü')
    .replace(/v/g, 'ü')
    .split(/\s+/)
    .filter(Boolean);

export const numericToMarked = (numeric) => {
  const match = /^([a-zü]+)([1-5])$/.exec(numeric);
  if (!match) return numeric;
  const [, letters, digit] = match;
  const tone = Number(digit);
  if (tone === 5) return letters;
  const target = /[ae]/.test(letters)
    ? letters.search(/[ae]/)
    : letters.includes('ou')
      ? letters.indexOf('o')
      : Math.max(...[...letters].map((char, index) => ('iouü'.includes(char) ? index : -1)));
  if (target < 0) return letters;
  return letters.slice(0, target) + MARKS[letters[target]][tone - 1] + letters.slice(target + 1);
};

export function splitSyllables(pinyin, characterCount, knownSyllables, hint) {
  const chunks = pinyin
    .normalize('NFC')
    .replace(/[()（）∥…]/g, ' ')
    .split(/[\s'’-]+/)
    .filter(Boolean);
  const joined = chunks.join('');
  const plain = stripTones(joined).toLowerCase();

  if (hint && hint.map((item) => item.replace(/\d$/, '')).join('') === plain) {
    const parts = [];
    let cursor = 0;
    for (const item of hint) {
      const length = item.replace(/\d$/, '').length;
      const text = joined.slice(cursor, cursor + length);
      cursor += length;
      if (item === 'r5' && parts.length > 0) parts[parts.length - 1] += text;
      else parts.push(text);
    }
    if (parts.every((part) => [...part].filter((char) => TONE_BY_CHAR.has(char.toLowerCase())).length <= 1)) return parts;
  }

  const boundaries = new Set();
  let offset = 0;
  for (const chunk of chunks) {
    offset += chunk.length;
    boundaries.add(offset);
  }

  const solutions = [];
  const walk = (start, parts) => {
    if (start === plain.length) {
      solutions.push(parts);
      return;
    }
    for (let end = Math.min(plain.length, start + 7); end > start; end -= 1) {
      if ([...boundaries].some((edge) => edge > start && edge < end)) continue;
      const piece = plain.slice(start, end);
      const isErhua = piece.length > 2 && piece.endsWith('r') && knownSyllables.has(piece.slice(0, -1));
      if (!knownSyllables.has(piece) && !isErhua) continue;
      const marked = joined.slice(start, end);
      const markCount = [...marked].filter((char) => TONE_BY_CHAR.has(char.toLowerCase())).length;
      if (markCount > 1) continue;
      walk(end, [...parts, marked]);
    }
  };
  walk(0, []);
  if (solutions.length === 0) return null;
  solutions.sort((a, b) => {
    const distance = Math.abs(a.length - characterCount) - Math.abs(b.length - characterCount);
    if (distance !== 0) return distance;
    const toneless = (parts) => parts.filter((part) => toneOf(part) === 5).length;
    return toneless(a) - toneless(b);
  });
  return solutions[0];
}

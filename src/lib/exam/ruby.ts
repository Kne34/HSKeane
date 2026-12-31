export interface Ruby {
  hanzi: string;
  pinyin: string;
}

const PUNCTUATION: Record<string, string> = { '。': '.', '，': ',', '？': '?', '！': '!', '、': ',', '：': ':', '；': ';' };

export function splitToken(token: string): Ruby {
  const [hanzi = '', pinyin = ''] = token.split('|');
  return { hanzi, pinyin };
}

export const spaceNames = (syllables: readonly string[]): string[] =>
  syllables.map((syllable, index) => (/^\p{Lu}/u.test(syllables[index + 1] ?? '') ? `${syllable} ` : syllable));

export const plainText = (tokens: readonly string[]): string => tokens.map((token) => splitToken(token).hanzi).join('');

export function pinyinParts(tokens: readonly string[]): string[] {
  const parts: string[] = [];
  for (const token of tokens) {
    const { hanzi, pinyin } = splitToken(token);
    if (!pinyin) {
      const mark = PUNCTUATION[hanzi] ?? hanzi;
      const last = parts.length - 1;
      if (last >= 0) parts[last] = `${(parts[last] ?? '').trimEnd()}${mark} `;
      continue;
    }
    const syllables = spaceNames(pinyin.split(' '));
    syllables.forEach((syllable, index) => parts.push(index === syllables.length - 1 ? `${syllable} ` : syllable));
  }
  const last = parts.length - 1;
  if (last >= 0) parts[last] = (parts[last] ?? '').trimEnd();
  return parts;
}

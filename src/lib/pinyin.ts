const TONE_ROWS: readonly [string, string][] = [
  ['a', 'āáǎà'],
  ['e', 'ēéěè'],
  ['i', 'īíǐì'],
  ['o', 'ōóǒò'],
  ['u', 'ūúǔù'],
  ['ü', 'ǖǘǚǜ'],
];

const MARKS = new Map<string, { base: string; tone: number }>();
for (const [base, row] of TONE_ROWS) {
  [...row].forEach((char, index) => MARKS.set(char, { base, tone: index + 1 }));
}
MARKS.set('ń', { base: 'n', tone: 2 });
MARKS.set('ň', { base: 'n', tone: 3 });
MARKS.set('ǹ', { base: 'n', tone: 4 });

export function toneOf(syllable: string): number {
  for (const char of syllable.normalize('NFC').toLowerCase()) {
    const mark = MARKS.get(char);
    if (mark) return mark.tone;
  }
  return 5;
}

export function normalisePinyin(text: string): string {
  return [...text.normalize('NFC').toLowerCase()]
    .map((char) => MARKS.get(char)?.base ?? char)
    .join('')
    .replace(/ü|u:/g, 'u')
    .replace(/([ln])v/g, '$1u')
    .replace(/[^a-z]/g, '');
}

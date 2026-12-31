const ASIDE = /\s*[([][^)\]]*[)\]]\s*/g;
const LABEL = /^(fig|lit|abbr|esp|usu|also|classifier|CL|variant of|see also|see)\b[.:]?\s*/i;
const MAXIMUM_LENGTH = 38;

const FILLER = new Set(
  'to a an the of one ones sb sth someone something somebody be being is are get have has make do for in on at with and or as by from into up out it its very not no that this etc more used'.split(' '),
);

function primarySenses(meaning: string): string[] {
  return meaning
    .replace(ASIDE, ' ')
    .split(/\s*[;/]\s*/)
    .map((sense) => sense.replace(LABEL, '').replace(/\bfig\.\s*/gi, '').replace(/\bsb\b/g, 'someone').replace(/\bsth\b/g, 'something').replace(/\s+/g, ' ').replace(/^[\s,.:]+|[\s,.:]+$/g, ''))
    .filter(Boolean);
}

export function conciseGloss(meanings: readonly string[]): string {
  for (const meaning of meanings) {
    const senses = primarySenses(meaning);
    const first = senses[0];
    if (!first) continue;
    const second = senses[1];
    const pair = second ? `${first}; ${second}` : first;
    if (pair.length <= MAXIMUM_LENGTH) return pair;
    if (first.length <= MAXIMUM_LENGTH) return first;
    const clause = first.split(/,\s*/)[0] ?? first;
    if (clause.length <= MAXIMUM_LENGTH) return clause;
    return clause.slice(0, clause.lastIndexOf(' ', MAXIMUM_LENGTH)).trim();
  }
  return meanings[0]?.replace(/[()[\]]/g, '').trim() ?? '';
}

export const rootGloss = (meaning: string): string => conciseGloss([meaning]).split(/\s*[,;]\s*/)[0] ?? '';

const stem = (word: string): string => (word.length > 4 ? word.replace(/(ing|ness|ful|ly|ed|es|s)$/, '') : word);

export function keywords(text: string): Set<string> {
  const words = text.toLowerCase().replace(/['\u2019]/g, '').match(/[a-z]+/g) ?? [];
  const content = words.filter((word) => !FILLER.has(word)).map(stem);
  return new Set(content.length > 0 ? content : words);
}

export function sharesMeaning(a: readonly string[], b: readonly string[]): boolean {
  const known = keywords(a.join(' '));
  for (const word of keywords(b.join(' '))) if (known.has(word)) return true;
  return false;
}

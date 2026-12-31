import { cleanEnglish } from './text.mjs';
import { normaliseNumeric, toNumeric } from './pinyin.mjs';

const DISCARD =
  /^(surname|variant of|old variant|erhua variant|also written|also pr\.|abbr\. for|see also|see |used in |Japanese variant|(\(|)Taiwan pr|\((variant|old|archaic|Internet slang|dialect|slang|vulgar|computing|Chinese chess|in data)|CL:)|slang\)|prostitut|penis|\bpussy\b|vagina|euphemism|equivalent (of|to)$|colloquial pr\.|a girl who|(place|person|given) name|\bcounty\b|\bdistrict\b.*(in|of) .*city/i;

const PARTS_OF_SPEECH = {
  N: 'noun',
  V: 'verb',
  Adj: 'adjective',
  Adv: 'adverb',
  Pron: 'pronoun',
  Num: 'numeral',
  M: 'measure word',
  Prep: 'preposition',
  Conj: 'conjunction',
  Aux: 'particle',
  Int: 'interjection',
  Prefix: 'prefix',
  Suffix: 'suffix',
  Phonetic: 'onomatopoeia',
};

const PARTS_BY_CODE = {
  n: 'noun', ng: 'noun', nr: 'proper noun', ns: 'place name', nt: 'proper noun', nz: 'proper noun',
  v: 'verb', vn: 'verb', vd: 'verb', vg: 'verb',
  a: 'adjective', ad: 'adjective', an: 'adjective', ag: 'adjective', b: 'adjective', z: 'adjective',
  d: 'adverb', dg: 'adverb', r: 'pronoun', rg: 'pronoun', m: 'numeral', mg: 'numeral', q: 'measure word',
  p: 'preposition', c: 'conjunction', u: 'particle', y: 'particle', e: 'interjection', o: 'onomatopoeia',
  h: 'prefix', k: 'suffix', t: 'time word', tg: 'time word', f: 'location word', s: 'location word',
  i: 'idiom', l: 'phrase', j: 'abbreviation',
};

export const partsFromOfficial = (code) => [...new Set(code.split('/').map((item) => PARTS_OF_SPEECH[item.trim()]).filter(Boolean))];

export const partsFromCodes = (codes) => [...new Set((codes ?? []).map((item) => PARTS_BY_CODE[item]).filter(Boolean))].slice(0, 3);

const plain = (numeric) => numeric.map((item) => item.replace(/\d$/, '')).join('');

export function matchingForms(entry, syllables, traditional) {
  const wanted = syllables.map(toNumeric);
  const wantedPlain = wanted.map((item) => item.replace(/\d$/, '')).join('');
  const scored = entry.forms.map((form, index) => {
    const raw = form.transcriptions.numeric ?? '';
    const numeric = normaliseNumeric(raw);
    const folded = plain(numeric);
    let score = 0;
    if (numeric.join(' ') === wanted.join(' ')) score += 8;
    else if (folded === wantedPlain) score += 5;
    if (traditional.includes(form.traditional)) score += 2;
    if (/^[A-Z]/.test(form.transcriptions.pinyin ?? '') && !/^[A-Z]/.test(syllables[0])) score -= 6;
    return { form, index, score };
  });
  scored.sort((a, b) => b.score - a.score || a.index - b.index);
  const best = scored[0]?.score ?? 0;
  return scored.filter((item) => item.score === best).map((item) => item.form);
}

const RARE_LABEL =
  /^\((?=[^)]*\b(literary|classical|archaic|old|Buddhism|Buddhist|math|math\.|mathematics|sports|sport|politics|chemistry|chem|physics|dialect|slang|computing|computer|tennis|volleyball|chess|philosophy|Internet|military|music|biology|linguistics|grammar|law|medicine|anatomy|honorific|respectful|polite|courteous|fig|euphemism|derog|derogatory|offensive|vulgar|Tw|Taiwan|HK|Cantonese|loanword|onom|used as|used for|Japanese|traditional|theater|mahjong|cards|gambling|crime|botany|geology|astronomy|printing|stock|finance)\b)[^)]*\)/i;

const UNSUITABLE = /\b(erotic|boob\w*|breasts?|sexual\w*|sex|prostitut\w*|brothel|penis|vagina|genital\w*|concubine|vulgar|gigolo|masturbat\w*|intercourse|orgasm|ransom|devotee|gay|lesbian|homosexual)\b/i;

const LABEL = /^\((coll\.|coll|bound form|specifier|pronoun|adverb|informal|noun|verb|adjective|particle|preposition|conjunction|intensifier|lit\.|formal|spoken|modal particle|noun suffix|adverb of degree)\)\s*/i;

const expand = (text) =>
  text
    .replace(/\bsb's\b/g, "someone's")
    .replace(/\bsb\b/g, 'someone')
    .replace(/\bsth\b/g, 'something')
    .replace(/\betc\)/g, 'etc.)')
    .replace(/\(i\.e\. /g, '(')
    .replace(/\bclassifiers? (for|indicating)\b/g, 'measure word for')
    .replace(/\betc$/g, 'etc.');

const tidy = (meaning) =>
  expand(cleanEnglish(meaning))
    .replace(/\s*\((abbr\.|Tw|PRC|HK|loanword|also written|also pr\.|pr\.|Taiwan pr\.|colloquial pr\.|old pr\.)[^)]*\)/g, '')
    .replace(/[\p{Script=Han}|]+\s?\[[^\]]*\]/gu, '')
    .replace(/\s*\([^)]*[\p{Script=Han}][^)]*\)/gu, '')
    .replace(/\s*[\p{Script=Han}]+$/u, '')
    .replace(LABEL, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

const shorten = (meaning) => {
  const senses = tidy(meaning)
    .split(/\s*;\s*/)
    .map((item) => item.trim())
    .filter(Boolean);
  const kept = [];
  let length = 0;
  for (const sense of senses) {
    if (kept.length > 0 && (length + sense.length > 44 || kept.length === 3)) break;
    kept.push(sense);
    length += sense.length + 2;
  }
  return kept.join('; ');
};

const stem = (text) => text.toLowerCase().replace(/^(to be |to |the |an? )/, '').replace(/[^a-z ]/g, '').trim();

export function conciseMeanings(forms) {
  const all = forms.flatMap((form) => form.meanings).map((meaning) => meaning.trim());
  const usable = all.filter((meaning) => !DISCARD.test(meaning) && !UNSUITABLE.test(meaning));
  const common = usable.filter((meaning) => !RARE_LABEL.test(meaning));
  const source = common.length > 0 ? common : usable.length > 0 ? usable : all;
  const result = [];
  const stems = new Set();
  for (const meaning of source) {
    const short = shorten(meaning);
    if (!short || (result.length > 0 && short.length > 72)) continue;
    const keys = short.split(';').map(stem);
    if (keys.every((key) => stems.has(key))) continue;
    keys.forEach((key) => stems.add(key));
    result.push(short);
    if (result.length === 3) break;
  }
  return result;
}

export function characterGloss(definition) {
  if (!definition) return null;
  const senses = cleanEnglish(definition)
    .split(/\s*[;]\s*/)
    .map((item) => item.trim())
    .filter((item) => item && !/^(surname|KangXi|radical|rad\.)/i.test(item));
  const kept = [];
  for (const sense of senses) {
    if (kept.join(', ').length + sense.length > 44 && kept.length > 0) break;
    kept.push(sense);
    if (kept.length === 3) break;
  }
  return kept.join('; ') || null;
}

import { cleanEnglish } from './text.mjs';
import { componentMeaning, directParts, layoutLabel } from './radicals.mjs';

const TYPES = { pictographic: 'pictographic', ideographic: 'ideographic', pictophonetic: 'phonosemantic' };
const ALSO_SOUND = /[;,.]?\s*(\p{Script=Han})\s+(?:also\s+)?provides the pronunciation(?: and meaning)?/u;

export const cleanHint = (text) => cleanEnglish(text.replace(/\u00a0/g, ' ').replace(/couryard/g, 'courtyard'));

export function shortDefinition(definition) {
  if (!definition) return null;
  const senses = cleanEnglish(definition)
    .split(/\s*[;,]\s*/)
    .filter((item) => item && !/^(surname|KangXi|radical|rad\.)/i.test(item));
  return [...new Set(senses)].slice(0, 3).join(', ') || null;
}

export function describeCharacter(entry, characters) {
  const { decomposition, radical, etymology } = entry;
  const type = TYPES[etymology?.type] ?? null;
  const meaningOf = (component) => componentMeaning(component, decomposition) ?? shortDefinition(characters.get(component)?.definition)?.split(', ')[0] ?? null;
  const record = {
    definition: shortDefinition(entry.definition),
    pinyin: entry.pinyin?.slice(0, 3) ?? [],
    radical,
    radicalMeaning: meaningOf(radical),
    structure: layoutLabel(decomposition),
    parts: directParts(decomposition).map((part) => ({ part, meaning: meaningOf(part) })),
  };
  if (!type) return record;

  record.type = type;
  let hint = etymology.hint ? cleanHint(etymology.hint) : null;
  let sound = etymology.phonetic ?? null;
  if (type === 'phonosemantic') {
    if (etymology.semantic) record.meaningPart = { part: etymology.semantic, meaning: meaningOf(etymology.semantic) ?? hint };
    hint = null;
  } else if (hint) {
    const stated = ALSO_SOUND.exec(hint);
    if (stated) {
      sound = stated[1];
      hint = hint.replace(ALSO_SOUND, '').trim();
    }
  }
  if (sound) record.soundPart = { part: sound, pinyin: characters.get(sound)?.pinyin?.[0] ?? null };
  if (hint) record.hint = hint;
  return record;
}

import { pinyin as readPinyin } from 'pinyin-pro';
import * as OpenCC from 'opencc-js';
import { cleanEnglish, hasForbiddenPunctuation } from './text.mjs';
import { stripTones, toneOf } from './pinyin.mjs';

const HAN = /\p{Script=Han}/u;
const ALLOWED = /^[\p{Script=Han}，。？！、：；“”]+$/u;
const PUNCTUATION = { '，': ',', '。': '.', '？': '?', '！': '!', '、': ',', '：': ':', '；': ';', '“': '"', '”': '"' };
const NAMES = ['汤姆', '玛丽', '约翰', '杰克', '汤米', '鲍勃', '比尔', '肯', '迈克', '露西', '爱丽丝', '南希', '吉姆', '简', '波士顿', '布莱恩', '乔治', '珍'];

const UNSUITABLE =
  /\b(sex\w*|naked|nude|rape\w*|murder\w*|kill\w*|suicid\w*|die[ds]?|dying|dead|death\w*|corpse|blood\w*|gun|guns|shot|shoot\w*|bomb\w*|terror\w*|weapon\w*|hell|damn\w*|bastard|idiot\w*|stupid\w*|shit|fuck\w*|bitch\w*|whore|slut|prostitut\w*|breast\w*|virgin|condom|penis|vagina|orgasm|porn\w*|gay|lesbian|homosexual\w*|nazi\w*|hitler|slave\w*|jew\w*|muslim\w*|islam\w*|christian\w*|allah|jesus|god|communis\w*|dictator\w*|taiwan\w*|tibet\w*|xinjiang|falun|protest\w*|drunk\w*|drug|drugs|heroin|cocaine|cancer|hate|hates|ugly|fat|crap|pee|poop|urin\w*|fart\w*|torture\w*|hang(?:ed)?|knife|stab\w*|divorc\w*|affair|mistress|pregnan\w*|abortion|devil|satan|algeria\w*|israel\w*|palestin\w*|esperanto|tatoeba|useless|disgusting|shame\w*|ass|beautiful legs|make love|steal|physically stronger|war)\b/i;

const UNSUITABLE_HANZI = /杀|死|妓|奸|性交|毒|枪|炸|恐怖|裸|上帝|耶稣|纳粹|共产|国民党|台独|法轮|习近平|毛泽东|江泽民|特朗普|奥巴马|普京|尸|鬼|混蛋|笨蛋|傻|屁|屎|尿|妈的|该死|真理子/;
const PEOPLE = /\b(trump|obama|putin|clinton|bush|merkel|mao|chiang|xi jinping|stalin|lenin)\b/i;

const hash = (text) => {
  let value = 2166136261;
  for (const char of text) value = Math.imul(value ^ char.codePointAt(0), 16777619);
  return value >>> 0;
};

export function loadSentencePairs(buffers) {
  const toSimplified = OpenCC.Converter({ from: 'tw', to: 'cn' });
  const seen = new Map();
  for (const buffer of buffers) {
    for (const line of buffer.toString('utf8').split('\n')) {
      const [, script, english, chinese] = line.split('\t');
      if (!chinese || (script !== 'cmn_Hans' && script !== 'cmn_Hant')) continue;
      const hanzi = (script === 'cmn_Hant' ? toSimplified(chinese) : chinese)
        .trim()
        .replace(/,/g, '，')
        .replace(/\?/g, '？')
        .replace(/!/g, '！')
        .replace(/\s+/g, '');
      if (!ALLOWED.test(hanzi) || hasForbiddenPunctuation(hanzi)) continue;
      if (!/[。？！]$/.test(hanzi)) continue;
      const length = [...hanzi].filter((char) => HAN.test(char)).length;
      if (length < 4 || length > 28) continue;
      const translation = cleanEnglish(english);
      if (UNSUITABLE_HANZI.test(hanzi) || PEOPLE.test(translation)) continue;
      if (UNSUITABLE.test(translation) || translation.length > 110 || !/^["A-Z0-9]/.test(translation)) continue;
      if (/[&()[\]{}<>/\\*]/.test(translation)) continue;
      const previous = seen.get(hanzi);
      if (previous) continue;
      seen.set(hanzi, { hanzi, english: translation, length, converted: script === 'cmn_Hant' });
    }
  }
  return [...seen.values()];
}

const FUNCTION_WORDS = {
  这个: ['zhè', 'ge'],
  那个: ['nà', 'ge'],
  哪个: ['nǎ', 'ge'],
};

const DEFAULT_READINGS = {
  都: 'dōu', 好: 'hǎo', 没: 'méi', 行: 'xíng', 重: 'zhòng', 教: 'jiāo', 要: 'yào', 应: 'yīng', 空: 'kōng', 几: 'jǐ', 少: 'shǎo',
  和: 'hé', 看: 'kàn', 干: 'gàn', 相: 'xiāng', 号: 'hào', 更: 'gèng', 当: 'dāng', 分: 'fēn', 假: 'jiǎ', 中: 'zhōng', 正: 'zhèng',
};

const PLACES = new Set(
  '上海 香港 澳门 天津 重庆 广州 深圳 南京 西安 杭州 成都 美国 英国 法国 德国 日本 韩国 俄国 俄罗斯 加拿大 澳大利亚 意大利 西班牙 印度 泰国 越南 新加坡 巴西 墨西哥 埃及 瑞士 瑞典 荷兰 希腊 土耳其 欧洲 亚洲 非洲 美洲 东京 京都 大阪 纽约 伦敦 巴黎 罗马 柏林 波士顿 芝加哥 莫斯科 首尔 天安门 长城 长江 黄河 英语 法语 日语 德语 英文 日文 法文 圣诞节'.split(' '),
);

const SUBJECT_LIKE = /(我|你|他|她|它|们|您|人|就|都|也|还|可|总|只|真|又|己|姆|丽|才|今天|明天|现在)$/;
const NOUN_GROUND = /(这|那|块|扫|土|此|该|满|当|的|在|到|种|下|整|买|卖|产|落|倒|着|个|片|各|每|某|两|随|外|内|本)$/;

function readInContext(char, previous, next, isVerb) {
  switch (char) {
    case '得':
      return SUBJECT_LIKE.test(previous) || !HAN.test(previous) ? 'děi' : 'de';
    case '地':
      return previous === '' || NOUN_GROUND.test(previous) || !HAN.test(next) ? 'dì' : 'de';
    case '过':
      return isVerb(previous) ? 'guo' : 'guò';
    case '长':
      return /^(得|大|高|成|出)/.test(next) ? 'zhǎng' : null;
    case '还':
      return /^(给|钱|清|债|书|我|你|他|她|了|掉)/.test(next) ? 'huán' : 'hái';
    case '着':
      return /^(睡|找|猜|点|够)$/.test(previous) ? 'zháo' : 'zhe';
    case '了':
      return previous === '不' || (previous === '得' && !HAN.test(next)) ? 'liǎo' : 'le';
    case '只':
      return isCounter(previous) ? 'zhī' : 'zhǐ';
    default:
      return DEFAULT_READINGS[char] ?? null;
  }
}

const isCounter = (token) => /^[一二两三四五六七八九十百千几半这那每某哪]+$/.test(token);

export class SentenceReader {
  constructor(lexicon) {
    this.lexicon = lexicon;
    for (const [word, syllables] of Object.entries(FUNCTION_WORDS)) lexicon.set(word, { level: 1, syllables, ambiguous: false });
    this.segmenter = new Intl.Segmenter('zh', { granularity: 'word' });
  }

  cover(token) {
    if (this.lexicon.has(token) || [...token].length === 1) return [token];
    const chars = [...token];
    const parts = [];
    let index = 0;
    while (index < chars.length) {
      let size = chars.length - index;
      while (size > 1 && !this.lexicon.has(chars.slice(index, index + size).join(''))) size -= 1;
      const part = chars.slice(index, index + size).join('');
      if (size === 1 && !this.lexicon.has(part)) return [token];
      parts.push(part);
      index += size;
    }
    return parts;
  }

  segment(hanzi) {
    const raw = [...this.segmenter.segment(hanzi)].map((item) => item.segment);
    const merged = [];
    for (let index = 0; index < raw.length; index += 1) {
      let span = 1;
      for (let size = 4; size > 1; size -= 1) {
        const joined = raw.slice(index, index + size).join('');
        if (index + size <= raw.length && [...joined].length > 1 && this.lexicon.has(joined)) {
          span = size;
          break;
        }
      }
      merged.push(raw.slice(index, index + span).join(''));
      index += span - 1;
    }
    const tokens = [];
    const fragments = new Set();
    for (const token of merged) {
      const parts = HAN.test(token) ? this.cover(token) : [token];
      if (parts.length > 1) {
        parts.forEach((part, index) => {
          const siblings = parts.filter((_, other) => other !== index);
          if (!siblings.every((sibling) => isCounter(sibling) || sibling === '个')) fragments.add(part);
        });
      }
      tokens.push(...parts);
    }
    return { tokens, fragments };
  }

  readTokens(hanzi, tokens, forced = new Map()) {
    const contextual = readPinyin(hanzi, { type: 'array', toneSandhi: false });
    let cursor = 0;
    return tokens.map((token, position) => {
      const chars = [...token];
      const slice = contextual.slice(cursor, cursor + chars.length);
      cursor += chars.length;
      if (!HAN.test(token)) return { token, syllables: null };
      const official = forced.get(token) ?? this.lexicon.get(token)?.syllables;
      const single = chars.length > 1 || this.lexicon.get(token)?.ambiguous !== true;
      const usable = official && (forced.has(token) || single);
      const inContext =
        chars.length === 1 && !forced.has(token) ? readInContext(token, tokens[position - 1] ?? '', tokens[position + 1] ?? '', (item) => this.lexicon.get(item)?.parts?.includes('verb') === true) : null;
      const syllables = inContext ? [inContext] : usable ? [...official] : foldErhua(chars, slice);
      if (NAMES.includes(token) || PLACES.has(token)) syllables[0] = capitalise(syllables[0]);
      return { token, syllables };
    });
  }

  read(hanzi, tokens, forced = new Map()) {
    return layOut(this.readTokens(hanzi, tokens, forced));
  }

  ruby(hanzi, tokens, forced = new Map()) {
    return this.readTokens(hanzi, tokens, forced).map(({ token, syllables }) => (syllables ? `${token}|${syllables.join(' ')}` : token));
  }
}

function layOut(items) {
  const parts = [];
  let openQuote = false;
  for (const { token, syllables } of items) {
    if (!syllables) {
      for (const char of token) {
        const mark = PUNCTUATION[char] ?? char;
        if (char === '“') {
          openQuote = true;
          parts.push({ text: '"', glue: true });
        } else {
          if (char === '”') openQuote = false;
          const last = parts[parts.length - 1];
          if (last) last.text = last.text.trimEnd() + mark + ' ';
        }
      }
      continue;
    }
    syllables.forEach((text, index) => {
      const separated = index > 0 && /^[aeo]/.test(stripTones(text)) ? `'${text}` : text;
      parts.push({ text: index === syllables.length - 1 ? `${separated} ` : separated });
    });
  }
  const glued = [];
  for (const part of parts) {
    const last = glued[glued.length - 1];
    if (last?.glue) glued[glued.length - 1] = { text: last.text + part.text };
    else glued.push(part);
  }
  const texts = glued.map((part) => part.text);
  texts.forEach((text, index) => {
    if (index === 0 || /[.?!]"? $/.test(texts[index - 1])) texts[index] = capitalise(text);
  });
  texts[texts.length - 1] = texts[texts.length - 1].trimEnd();
  return openQuote ? null : texts;
}

const capitalise = (text) => text.replace(/\p{L}/u, (char) => char.toUpperCase());

function foldErhua(chars, syllables) {
  const result = [];
  chars.forEach((char, index) => {
    if (char === '儿' && index > 0 && index === chars.length - 1 && !['女', '婴', '幼', '胎', '孤'].includes(chars[index - 1])) {
      result[result.length - 1] += 'r';
    } else {
      result.push(syllables[index]);
    }
  });
  return result;
}

export function indexSentences(pairs, reader) {
  const byWord = new Map();
  for (const pair of pairs) {
    const { tokens, fragments } = reader.segment(pair.hanzi);
    if (tokens.includes('子')) continue;
    let level = 1;
    let names = 0;
    for (const token of tokens) {
      if (!HAN.test(token)) continue;
      if (NAMES.includes(token)) {
        names += 1;
        continue;
      }
      level = Math.max(level, reader.lexicon.get(token)?.level ?? 9);
    }
    const record = { ...pair, tokens, fragments, level, names, uses: 0 };
    for (const token of new Set(tokens)) {
      if (!HAN.test(token)) continue;
      if (!byWord.has(token)) byWord.set(token, []);
      byWord.get(token).push(record);
    }
  }
  return byWord;
}

function usagePenalty(record, word) {
  let penalty = record.fragments.has(word.hanzi) ? 5 : 0;
  const position = record.tokens.indexOf(word.hanzi);
  const previous = record.tokens[position - 1] ?? '';
  const next = record.tokens[position + 1] ?? '';
  const isNoun = word.partOfSpeech.includes('noun') && !word.partOfSpeech.includes('measure word');
  if (isNoun && [...word.hanzi].length === 1 && isCounter(previous) && HAN.test(next) && next !== '的') penalty += 4;
  return penalty;
}

const cost = (record, word) =>
  usagePenalty(record, word) +
  Math.max(0, record.level - word.hskLevel) * 3 +
  Math.max(0, 6 - record.length) * 1.2 +
  Math.max(0, record.length - 13) * 0.6 +
  record.names * 1.5 +
  record.uses * 4 +
  (record.converted ? 0.8 : 0) +
  (hash(record.hanzi) % 100) / 200;

export function pickSentence(word, byWord, reader) {
  const candidates = byWord.get(word.hanzi) ?? [];
  const ranked = [...candidates].sort((a, b) => cost(a, word) - cost(b, word));
  for (const record of ranked.slice(0, 12)) {
    const forced = new Map([[word.hanzi, word.syllables]]);
    const parts = reader.read(record.hanzi, record.tokens, forced);
    if (!parts) continue;
    record.uses += 1;
    return {
      hanzi: record.hanzi,
      pinyin: parts.join(''),
      pinyinParts: parts,
      tokens: reader.ruby(record.hanzi, record.tokens, forced),
      english: record.english,
      source: 'tatoeba',
    };
  }
  return null;
}

const PATTERNS = [
  { hanzi: (word) => `“${word}”是什么意思？`, tokens: (word) => ['“', word, '”', '是', '什么', '意思', '？'], english: (word) => `What does "${word}" mean?` },
  { hanzi: (word) => `我今天学了“${word}”这个词。`, tokens: (word) => ['我', '今天', '学', '了', '“', word, '”', '这个', '词', '。'], english: (word) => `Today I learned the word "${word}".` },
  { hanzi: (word) => `请用“${word}”说一个句子。`, tokens: (word) => ['请', '用', '“', word, '”', '说', '一', '个', '句子', '。'], english: (word) => `Please say a sentence with "${word}".` },
];

export function patternSentence(word, reader) {
  const pattern = PATTERNS[hash(word.hanzi) % PATTERNS.length];
  const hanzi = pattern.hanzi(word.hanzi);
  const forced = new Map([
    [word.hanzi, word.syllables],
    ['了', ['le']],
  ]);
  const parts = reader.read(hanzi, pattern.tokens(word.hanzi), forced);
  const tokens = reader.ruby(hanzi, pattern.tokens(word.hanzi), forced);
  return { hanzi, pinyin: parts.join(''), pinyinParts: parts, tokens, english: pattern.english(word.hanzi), source: 'pattern' };
}

export function curatedSentence(word, curated, reader) {
  const tokens = curated.words.split(' ').flatMap((token) => {
    const match = /^([^，。？！、：；“”]*)([，。？！、：；“”]*)$/u.exec(token);
    return match ? [match[1], match[2]].filter(Boolean) : [token];
  });
  const hanzi = tokens.join('');
  const forced = new Map([[word.hanzi, word.syllables]]);
  for (const [token, syllables] of Object.entries(curated.readings ?? {})) forced.set(token, syllables.split(' '));
  const parts = reader.read(hanzi, tokens, forced);
  return { hanzi, pinyin: parts.join(''), pinyinParts: parts, tokens: reader.ruby(hanzi, tokens, forced), english: curated.english, source: 'curated' };
}

export const describeReading = (syllables) => syllables.map((item) => `${stripTones(item)}${toneOf(item)}`).join(' ');

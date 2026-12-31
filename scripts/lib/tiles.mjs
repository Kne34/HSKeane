const HAN = /\p{Script=Han}/u;
const FINAL = /^[。？！]$/;
const ATTACH_BEFORE = new Set(['的', '地', '得', '了', '着', '过', '吗', '呢', '吧', '啊', '们', '上', '里', '下', '外', '中']);
const ATTACH_AFTER = new Set(['不', '没', '很', '太', '别', '第', '最', '更']);
const COUNTERS = /^(一|二|两|三|四|五|六|七|八|九|十|百|千|万|半|几|这|那|哪|每|某|多少)+$/;
const TIME = new Set(['今天', '明天', '昨天', '后天', '前天', '现在', '今年', '明年', '去年', '上午', '下午', '晚上', '早上', '中午', '最近', '以前', '以后', '周末', '有时候', '有时', '刚才', '平时', '每天', '常常', '后来', '将来', '目前', '当时']);
const FLOATING = new Set(['也许', '可能', '其实', '当然', '突然', '终于', '最后', '为什么', '怎么', '难道', '到底', '果然', '忽然', '显然', '幸亏', '大概', '恐怕']);
const SUBJECTS = new Set(['我', '你', '您', '他', '她', '它', '我们', '你们', '他们', '她们', '大家', '咱们']);
const SYMMETRICAL = new Set(['和', '跟', '与', '或', '或者', '还是', '是', '等于', '像', '一样', '同', '及', '以及', '又', '越', '一边', '比', '等']);
const FUNCTION_WORDS = new Set(
  [...'我你您他她它在有对给把被从到会能要想让叫也都就才再还用去来很太不没更最每这那的地得了着过吗呢吧啊们请别为跟向往离只真'],
);
const BOUND_NOUNS = new Set([...'人家员队机费者品学馆店厅室场站车票节路市国话语声力性化率感子头会号案类']);
const UNRELIABLE = /^(一会|晚会|中号|个人|说说|才能)$/;

function boundariesAreReliable(tokens) {
  return tokens.every((token, index) => {
    if (UNRELIABLE.test(token)) return false;
    const next = tokens[index + 1];
    if (!next) return true;
    if (UNRELIABLE.test(token + next) || token === next || next.startsWith(token)) return false;
    if ([...next].length === 1 && BOUND_NOUNS.has(next) && next !== '会' && !COUNTERS.test(token) && token !== '的') return false;
    if ([...token].length === 1 && [...next].length === 1) return FUNCTION_WORDS.has(token) || FUNCTION_WORDS.has(next);
    return true;
  });
}

export function splitTiles(tokens, lexicon) {
  const end = tokens.at(-1);
  const body = tokens.slice(0, -1);
  if (!FINAL.test(end) || body.some((token) => !HAN.test(token) || SYMMETRICAL.has(token)) || !boundariesAreReliable(body)) return null;
  if (body.filter((token) => SUBJECTS.has(token)).length > 1) return null;

  const isMeasure = (token) => lexicon.get(token)?.parts?.includes('measure word') === true;
  const tiles = [];
  let glueNext = false;
  body.forEach((token, index) => {
    const previous = body[index - 1] ?? '';
    const joins = glueNext || ATTACH_BEFORE.has(token) || (isMeasure(token) && COUNTERS.test(previous)) || (COUNTERS.test(token) && COUNTERS.test(previous));
    if (joins && tiles.length > 0) tiles[tiles.length - 1].push(token);
    else tiles.push([token]);
    glueNext = ATTACH_AFTER.has(token);
  });

  if (tiles.length < 4 || tiles.length > 6) return null;
  const texts = tiles.map((tile) => tile.join(''));
  if (new Set(texts).size !== texts.length || texts.some((text) => [...text].length > 6)) return null;
  if (tiles.slice(1).some((tile) => /^(这|那)/.test(tile[0]))) return null;

  const partsOf = (tile) => lexicon.get(tile[0])?.parts ?? [];
  const onlyNoun = (tile) => tile.length === 1 && partsOf(tile).length > 0 && partsOf(tile).every((part) => part === 'noun');
  if (tiles.some((tile, index) => index > 0 && onlyNoun(tile) && onlyNoun(tiles[index - 1]))) return null;
  if (texts.some((text) => !TIME.has(text) && /[月年天周点]$|小时|时间|分钟|后$|前$/.test(text))) return null;
  if (texts.includes('什么') && texts.includes('都')) return null;

  const movable = (text) => TIME.has(text) || FLOATING.has(text);
  const positions = texts.flatMap((text, index) => (movable(text) ? [index] : []));
  if (positions.length > 1 || positions.some((index) => index > 1)) return null;
  const alternates = [];
  if (positions.length === 1) {
    const other = positions[0] === 0 ? 1 : 0;
    if (!SUBJECTS.has(texts[other])) return null;
    alternates.push([1, 0, ...texts.slice(2).map((_, index) => index + 2)]);
  }
  const verbAt = positions.length === 1 ? 2 : 1;
  const leads = /^(请|别)/.test(texts[0]) || ['verb', 'adverb', 'preposition'].some((part) => partsOf(tiles[verbAt] ?? []).includes(part)) || ATTACH_AFTER.has(tiles[verbAt]?.[0]);
  if (!leads) return null;
  if (positions.length === 0 && !SUBJECTS.has(texts[0]) && !/^(请|别)/.test(texts[0])) {
    return null;
  }
  return { sizes: tiles.map((tile) => tile.length), alternates };
}

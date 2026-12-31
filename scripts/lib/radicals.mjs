export const RADICAL_MEANINGS = {
  氵: 'water', 水: 'water', 氺: 'water', 冫: 'ice', 忄: 'heart and emotion', 心: 'heart and mind', 口: 'mouth and speech', 囗: 'enclosure',
  讠: 'speech', 言: 'speech', 木: 'wood and trees', 扌: 'hand', 手: 'hand', 爫: 'hand', 爪: 'claw', 攵: 'action', 攴: 'action', 又: 'hand', 寸: 'hand, inch',
  火: 'fire', 灬: 'fire', 日: 'sun and time', 曰: 'to say', 月: 'moon', '⺼': 'flesh and body', 肉: 'flesh', 目: 'eye', 罒: 'net', 见: 'to see', 足: 'foot', 疋: 'foot',
  艹: 'plants', 钅: 'metal', 金: 'metal', 女: 'woman', 门: 'gate', 走: 'to run or walk', 辶: 'movement', 廴: 'long stride', 彳: 'step', 行: 'to go',
  雨: 'rain and weather', 贝: 'shell and money', 亻: 'person', 人: 'person', 入: 'to enter', 儿: 'legs', 纟: 'silk and thread', 糸: 'silk and thread', 幺: 'thread',
  土: 'earth', 士: 'scholar', 宀: 'roof', 冖: 'cover', 穴: 'cave', 广: 'building', 厂: 'cliff', 户: 'door', 尸: 'body', '⺮': 'bamboo', 竹: 'bamboo',
  刂: 'knife', 刀: 'knife', 斤: 'axe', 戈: 'spear', 弓: 'bow', 矢: 'arrow', 矛: 'spear', 弋: 'tethered arrow', 干: 'shield', 殳: 'weapon', 巾: 'cloth', 衤: 'clothing', 衣: 'clothing',
  禾: 'grain', 米: 'rice', 麦: 'wheat', 食: 'food', 饣: 'food', 酉: 'wine jar', 皿: 'dish', 豆: 'bean', 瓜: 'melon', 甘: 'sweet', 香: 'fragrant', 麻: 'hemp', 黍: 'millet',
  大: 'big', 小: 'small', '⺌': 'small', 力: 'strength', 石: 'stone', 山: 'mountain', 田: 'field', 里: 'village', 王: 'jade', 玉: 'jade', 页: 'head', 首: 'head', 车: 'vehicle', 舟: 'boat',
  犭: 'animal', 犬: 'dog', 马: 'horse', 牛: 'ox', 羊: 'sheep', '⺷': 'sheep', 豕: 'pig', 虫: 'insect', 鱼: 'fish', 鸟: 'bird', 隹: 'bird', 羽: 'feather', 飞: 'to fly', 虍: 'tiger', 虎: 'tiger', 鼠: 'mouse', 龙: 'dragon', 豸: 'beast', 角: 'horn', 毛: 'hair', 皮: 'skin', 革: 'leather', 牙: 'tooth', 齿: 'teeth', 骨: 'bone', 血: 'blood',
  子: 'child', 父: 'father', 母: 'mother', 老: 'old', 耂: 'old', 身: 'body', 耳: 'ear', 舌: 'tongue', 鼻: 'nose', 自: 'self', 面: 'face', 臣: 'minister', 欠: 'to yawn or lack', 疒: 'illness', 歹: 'death', 鬼: 'ghost', 示: 'spirit', 礻: 'spirit', 卜: 'divination',
  立: 'to stand', 止: 'to stop', 至: 'to arrive', 比: 'to compare', 用: 'to use', 生: 'life', 文: 'writing', 工: 'work', 方: 'square, direction', 斗: 'ladle', 片: 'slice', 丬: 'plank', 几: 'table', 匚: 'box', 匸: 'hiding place', 凵: 'container', 冂: 'border', 缶: 'jar', 瓦: 'tile', 网: 'net', 支: 'branch', 夕: 'evening', 辛: 'bitter', 艮: 'stubborn', 非: 'not', 无: 'without', 而: 'and', 色: 'color', 青: 'green or blue', 黄: 'yellow', 黑: 'black', 白: 'white', 音: 'sound', 鼓: 'drum', 气: 'air', 风: 'wind', 高: 'tall', 长: 'long', 齐: 'even', 民: 'people', 己: 'self', 巳: 'snake', 匕: 'spoon', 勹: 'wrap', 卩: 'seal', '㔾': 'seal', 廾: 'two hands', 夂: 'to go', 夊: 'to go slowly', 彐: 'snout', 肀: 'brush', 彡: 'pattern', 癶: 'footsteps', 舛: 'contrary', 尢: 'lame', 覀: 'cover', 西: 'west', 釆: 'to distinguish',
  一: 'one', 二: 'two', 八: 'eight, to divide', 十: 'ten',
  丨: 'vertical stroke', 丶: 'dot', 丿: 'slanting stroke', 亅: 'hook', 乙: 'bent stroke', 乚: 'bent stroke', 乛: 'bent stroke', 亠: 'lid', 丷: 'two dots', 厶: 'private', '⺊': 'divination', '⺀': 'two dots',
};

const HILL_OR_TOWN = '阝';

export function componentMeaning(component, decomposition) {
  if (component === HILL_OR_TOWN) return decomposition?.startsWith(`⿰${HILL_OR_TOWN}`) ? 'hill' : 'town';
  return RADICAL_MEANINGS[component] ?? null;
}

const LAYOUTS = {
  '⿰': 'Left / Right', '⿱': 'Top / Bottom', '⿲': 'Left / Middle / Right', '⿳': 'Top / Middle / Bottom', '⿴': 'Enclosed',
  '⿵': 'Partly enclosed', '⿶': 'Partly enclosed', '⿷': 'Partly enclosed', '⿸': 'Partly enclosed', '⿹': 'Partly enclosed', '⿺': 'Partly enclosed', '⿻': 'Single structure',
};

export const layoutLabel = (decomposition) => LAYOUTS[[...(decomposition ?? '')][0]] ?? 'Single structure';

export function directParts(decomposition) {
  const symbols = [...(decomposition ?? '')];
  const read = (index) => {
    const symbol = symbols[index];
    if (!LAYOUTS[symbol]) return { end: index + 1, leaf: symbol };
    const count = symbol === '⿲' || symbol === '⿳' ? 3 : 2;
    const children = [];
    let cursor = index + 1;
    for (let child = 0; child < count && cursor < symbols.length; child += 1) {
      const node = read(cursor);
      children.push(node);
      cursor = node.end;
    }
    return { end: cursor, children };
  };
  const tree = symbols.length > 0 ? read(0) : null;
  return (tree?.children ?? []).flatMap((node) => (node.leaf && node.leaf !== '？' ? [node.leaf] : []));
}

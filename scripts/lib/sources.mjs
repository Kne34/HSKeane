const github = (repo, commit, file) => [
  `https://raw.githubusercontent.com/${repo}/${commit}/${file}`,
  `https://cdn.jsdelivr.net/gh/${repo}@${commit}/${file}`,
];

const isJson = (buffer) => {
  JSON.parse(buffer.toString('utf8'));
};

const startsWith = (prefix) => (buffer) => {
  if (!buffer.subarray(0, 400).toString('utf8').replace(/^\uFEFF/, '').startsWith(prefix)) {
    throw new Error(`unexpected content, wanted it to start with ${prefix}`);
  }
};

const HSK_REPO = 'drkameleon/complete-hsk-vocabulary';
const HSK_COMMIT = 'ca50123cd46c251820c2969a9657879a550df292';

export const LEVELS = [1, 2, 3, 4, 5];

export const EDITIONS = {
  2021: { key: 'new', title: 'HSK 3.0 standard, 2021 word list', minimumEntries: 4200 },
  2026: { key: 'newest', title: 'HSK 3.0 exam syllabus, 2026 word list', minimumEntries: 3300 },
};

export const wordlistSource = (edition, level) => ({
  name: `HSK 3.0 ${EDITIONS[edition].key}-${level} vocabulary`,
  urls: github(HSK_REPO, HSK_COMMIT, `wordlists/exclusive/${EDITIONS[edition].key}/${level}.json`),
  validate: isJson,
});

export const READINGS_SOURCE = {
  name: 'official HSK 3.0 readings',
  urls: github('ivankra/hsk30', '4ff9e3915ce87baaecd7ebe263085573a4ea3192', 'hsk30.csv'),
  validate: startsWith('ID,Simplified'),
};

export const CHARACTER_SOURCE = {
  name: 'Make Me a Hanzi character definitions',
  urls: github('skishore/makemeahanzi', '00a40192cc20ebf7d44fcd2978fba3a72cee798a', 'dictionary.txt'),
  validate: startsWith('{"character"'),
};

export const SENTENCE_SOURCES = ['dev/eng-zho/dev.txt', 'test/eng-zho/test.txt'].map((file) => ({
  name: `Tatoeba sentence pairs (${file.split('/')[0]})`,
  urls: github('Helsinki-NLP/Tatoeba-Challenge', '0a284469be4d596cecc128a02ac43b0f1bd1ceed', `data/${file}`),
  validate: startsWith('eng\t'),
}));

export const FONT_SOURCE = {
  name: 'LXGW WenKai GB typeface',
  urls: github('lxgw/LxgwWenkaiGB', '8b36fb73ccc1df2a7c21329bf62ca21cbe54e97a', 'fonts/TTF/LXGWWenKaiGB-Regular.ttf'),
  validate: (buffer) => {
    if (buffer.readUInt32BE(0) !== 0x00010000) throw new Error('not a TrueType font');
  },
};

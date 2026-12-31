import { useEffect, useId, useState } from 'react';
import { loadCharacterOrigin } from '../data/dataset';
import { loadWordOrigins } from '../data/packs';
import { conciseGloss, rootGloss } from '../lib/exam/gloss';
import { toneOf } from '../lib/pinyin';
import { openOverlay } from '../state/navigation';
import type { CharacterOrigin, Word, WordOriginEntry } from '../types';
import { Icon } from './Icon';
import { Hanzi, Pinyin } from './Text';

export function useWordOrigin(hanzi: string): WordOriginEntry | null {
  const [entry, setEntry] = useState<WordOriginEntry | null>(null);
  useEffect(() => {
    let active = true;
    void loadWordOrigins().then((origins) => {
      if (active) setEntry(origins?.get(hanzi) ?? null);
    });
    return () => {
      active = false;
    };
  }, [hanzi]);
  return entry;
}

export function WordOrigin({ word, open, onToggle }: { word: Word; open?: boolean; onToggle?: (open: boolean) => void }) {
  const [shown, setShown] = useState(false);
  const entry = useWordOrigin(word.hanzi);
  const panel = useId();
  const visible = open ?? shown;
  const toggle = (): void => (onToggle ? onToggle(!visible) : setShown(!visible));
  const single = [...word.hanzi].length === 1;
  return (
    <section className="origin">
      <button type="button" className="details-toggle" aria-expanded={visible} aria-controls={panel} onClick={toggle}>
        <span>{entry || !single ? 'Why It Means This' : 'Word Origin'}</span>
        <Icon name="down" size={18} />
      </button>
      <div id={panel} hidden={!visible}>
        {visible ? <OriginNote word={word} entry={entry} /> : null}
      </div>
    </section>
  );
}

function OriginNote({ word, entry }: { word: Word; entry: WordOriginEntry | null }) {
  const chars = [...word.hanzi];
  const [selected, setSelected] = useState<number | null>(chars.length === 1 ? 0 : null);
  const loan = entry?.originTag === 'Loanword' && entry.literal.startsWith('sound of');
  return (
    <div className="origin-note">
      {chars.length > 1 ? (
        <div className="formula" role="group" aria-label="How the characters combine">
          {chars.map((char, index) => (
            <span key={index} className="formula-part">
              {index > 0 ? <span className="formula-sign">+</span> : null}
              <button type="button" className="formula-tile" aria-pressed={selected === index} aria-label={`About ${char}`} onClick={() => setSelected(selected === index ? null : index)}>
                <Hanzi>{char}</Hanzi>
                <small>{entry?.parts[index] ?? rootGloss(word.characterBreakdown[index]?.meaning ?? '')}</small>
              </button>
            </span>
          ))}
          <span className="formula-part formula-whole">
            <span className="formula-sign">=</span>
            <span className="formula-tile">
              <Hanzi>{word.hanzi}</Hanzi>
              <small>{rootGloss(conciseGloss(word.meanings))}</small>
            </span>
          </span>
        </div>
      ) : null}
      {selected !== null ? <CharacterNote key={selected} char={chars[selected] ?? ''} position={selected} word={word} /> : null}
      {entry ? (
        <div className="origin-text">
          <p className="origin-literal">
            <span>{loan ? 'Copies the' : 'Literally'}</span> {entry.literal}
          </p>
          <p>{entry.why}</p>
          <span className="chip chip-warm">{entry.originTag}</span>
        </div>
      ) : null}
    </div>
  );
}

const FORMATION: Record<NonNullable<CharacterOrigin['type']>, { label: string; hanzi: string }> = {
  pictographic: { label: 'Pictographic', hanzi: '象形' },
  ideographic: { label: 'Ideographic', hanzi: '指事' },
  phonosemantic: { label: 'Phono-semantic', hanzi: '形声' },
};

const INDICATIVE = new Set('一二三上下本末中寸甘血');

function CharacterNote({ char, position, word }: { char: string; position: number; word: Word }) {
  const [origin, setOrigin] = useState<CharacterOrigin | null | undefined>(undefined);
  useEffect(() => {
    let active = true;
    void loadCharacterOrigin(char).then((found) => {
      if (active) setOrigin(found);
    });
    return () => {
      active = false;
    };
  }, [char]);

  if (origin === undefined) return null;
  const formation = origin?.type ? FORMATION[origin.type] : null;
  const combined = origin?.type === 'ideographic' && origin.parts.length > 1 && !INDICATIVE.has(char);
  return (
    <div className="character-note">
      <div className="chips">
        {formation ? (
          <span className="chip">
            {formation.label} <Hanzi>{combined ? '会意' : formation.hanzi}</Hanzi>
          </span>
        ) : null}
        {origin ? <span className="chip">{origin.structure}</span> : null}
      </div>
      <dl>
        {origin?.definition ? (
          <div>
            <dt>
              <Hanzi>{char}</Hanzi>
            </dt>
            <dd>{origin.definition}</dd>
          </div>
        ) : null}
        {origin?.meaningPart ? (
          <div>
            <dt>Meaning part</dt>
            <dd>
              <Hanzi>{origin.meaningPart.part}</Hanzi> {origin.meaningPart.meaning}
            </dd>
          </div>
        ) : origin && origin.radical !== char ? (
          <div>
            <dt>Radical</dt>
            <dd>
              <Hanzi>{origin.radical}</Hanzi> {origin.radicalMeaning}
            </dd>
          </div>
        ) : null}
        {origin?.soundPart ? (
          <div>
            <dt>Sound part</dt>
            <dd>
              <Hanzi>{origin.soundPart.part}</Hanzi>{' '}
              {origin.soundPart.pinyin ? (
                <>
                  <Pinyin parts={[origin.soundPart.pinyin]} /> <span className="tone-name">{toneOf(origin.soundPart.pinyin) === 5 ? 'neutral tone' : `tone ${toneOf(origin.soundPart.pinyin)}`}</span>
                </>
              ) : null}
            </dd>
          </div>
        ) : null}
        {origin?.hint ? (
          <div>
            <dt>Hint</dt>
            <dd>{origin.hint}</dd>
          </div>
        ) : null}
      </dl>
      <button type="button" className="button button-quiet" onClick={() => openOverlay({ type: 'write', id: word.id, position })}>
        <Icon name="brush" size={18} />
        Stroke order
      </button>
    </div>
  );
}

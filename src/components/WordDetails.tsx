import { useId, useState } from 'react';
import type { Word } from '../types';
import { AudioButtons } from './Audio';
import { Icon } from './Icon';
import { Hanzi, Pinyin } from './Text';

export function Meanings({ word }: { word: Word }) {
  return (
    <div className="meanings">
      {word.partOfSpeech.length > 0 ? (
        <div className="chips">
          {word.partOfSpeech.map((part) => (
            <span key={part} className="chip">
              {part}
            </span>
          ))}
        </div>
      ) : null}
      {word.meanings.length === 1 ? (
        <p className="meaning-single">{word.meanings[0]}</p>
      ) : (
        <ol className="meaning-list">
          {word.meanings.map((meaning) => (
            <li key={meaning}>{meaning}</li>
          ))}
        </ol>
      )}
    </div>
  );
}

export function Example({ word }: { word: Word }) {
  const sentence = word.exampleSentence;
  const [before, ...rest] = sentence.hanzi.split(word.hanzi);
  return (
    <section className="example" aria-label="Example sentence">
      <p className="example-hanzi">
        <span lang="zh-CN" className="hanzi">
          {before}
          {rest.length > 0 ? <mark>{word.hanzi}</mark> : null}
          {rest.join(word.hanzi)}
        </span>
      </p>
      <Pinyin parts={sentence.pinyinParts} className="example-pinyin" />
      <p className="example-english">{sentence.english}</p>
      <AudioButtons text={sentence.hanzi} label="the example sentence" compact />
    </section>
  );
}

export function Characters({ word, onSelect }: { word: Word; onSelect?: () => void }) {
  return (
    <ul className="characters" aria-label="Characters in this word">
      {word.characterBreakdown.map((item, index) => {
        const content = (
          <>
            <Hanzi className="character-glyph">{item.char}</Hanzi>
            <span className="character-text">
              <Pinyin parts={[item.pinyin]} />
              <span>{item.meaning}</span>
            </span>
          </>
        );
        return (
          <li key={`${item.char}-${index}`}>
            {onSelect ? (
              <button type="button" className="character-row" onClick={onSelect} aria-label={`Write ${item.char}`}>
                {content}
                <Icon name="brush" size={18} />
              </button>
            ) : (
              <div className="character-row">{content}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function ExpandableDetails({ word }: { word: Word }) {
  const [open, setOpen] = useState(false);
  const panel = useId();
  return (
    <div className="details">
      <button type="button" className="details-toggle" aria-expanded={open} aria-controls={panel} onClick={() => setOpen(!open)}>
        <span>{open ? 'Hide characters' : 'Character meanings'}</span>
        <Icon name="down" size={18} />
      </button>
      <div id={panel} hidden={!open}>
        <Characters word={word} />
      </div>
    </div>
  );
}

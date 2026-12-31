import { AudioButtons } from '../components/Audio';
import { PageBar } from '../components/Controls';
import { Icon } from '../components/Icon';
import { Hanzi, LevelSeal, Pinyin, wordParts } from '../components/Text';
import { Characters, Example, Meanings } from '../components/WordDetails';
import { Writing } from '../components/Writing';
import { statusOf } from '../lib/srs';
import { formatDue } from '../lib/time';
import { goBack, openOverlay } from '../state/navigation';
import { recordStudy, toggleBookmark, useApp } from '../state/store';
import type { Word, WordStatus } from '../types';

const STATUS: Record<WordStatus, string> = { new: 'New', learning: 'Learning', due: 'Due', mastered: 'Mastered' };

export function WordPage({ word }: { word: Word }) {
  const record = useApp((state) => state.records.get(word.id));
  const saved = useApp((state) => state.bookmarks.has(word.id));
  const now = Date.now();
  const status = statusOf(record, now);
  const write = (): void => openOverlay({ type: 'write', id: word.id });

  return (
    <div className="page">
      <PageBar onClose={goBack}>
        <span className="page-bar-level">
          <LevelSeal level={word.hskLevel} />
          HSK {word.hskLevel}
        </span>
        <button type="button" className="icon-button save-button" aria-pressed={saved} aria-label={saved ? 'Remove from saved words' : 'Save this word'} onClick={() => toggleBookmark(word.id)}>
          <Icon name="bookmark" filled={saved} />
        </button>
      </PageBar>
      <div className="page-scroll">
        <div className="specimen">
          <Hanzi className={`specimen-hanzi length-${Math.min(5, [...word.hanzi].length)}`}>{word.hanzi}</Hanzi>
          <Pinyin parts={wordParts(word.pinyin)} className="specimen-pinyin" />
          <AudioButtons text={word.hanzi} label={word.hanzi} />
        </div>
        <Meanings word={word} />
        <p className="review-line">
          <span className={`status status-${status}`}>{STATUS[status]}</span>
          <span>{record ? formatDue(record.due, now) : 'Not studied yet'}</span>
        </p>
        <h2 className="section-label">In a sentence</h2>
        <Example word={word} />
        <h2 className="section-label">{word.characterBreakdown.length > 1 ? 'Characters' : 'Character'}</h2>
        <Characters word={word} onSelect={write} />
        <button type="button" className="button button-outline" onClick={write}>
          <Icon name="brush" size={20} />
          Practice writing
        </button>
      </div>
    </div>
  );
}

export function WritePage({ word }: { word: Word }) {
  return (
    <div className="page">
      <PageBar title="Writing" onClose={goBack} />
      <div className="page-scroll">
        <p className="write-prompt">
          <Pinyin parts={wordParts(word.pinyin)} />
          <span>{word.meanings[0]}</span>
        </p>
        <Writing word={word} initialMode="watch" onFinished={() => recordStudy(word.id)} />
      </div>
    </div>
  );
}

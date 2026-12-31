import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '../components/Icon';
import { Hanzi, LevelSeal, Pinyin, wordParts } from '../components/Text';
import { MINIMUM_WORDS, wordsInScope } from '../lib/exam/build';
import { statusOf } from '../lib/srs';
import { useNow } from '../lib/useNow';
import { openOverlay } from '../state/navigation';
import { toggleBookmark, useApp } from '../state/store';
import { HSK_LEVELS, type DrillScope, type HskLevel, type WordStatus } from '../types';

const ROW_HEIGHT = 76;
const OVERSCAN = 8;
const STATUS_LABEL: Record<WordStatus, string> = { new: '', learning: 'Learning', due: 'Due', mastered: 'Mastered' };

const memory: { text: string; level: HskLevel | null; saved: boolean; scroll: number } = { text: '', level: null, saved: false, scroll: 0 };

export function Library() {
  const now = useNow();
  const index = useApp((state) => state.index);
  const records = useApp((state) => state.records);
  const bookmarks = useApp((state) => state.bookmarks);
  const [text, setText] = useState(memory.text);
  const [level, setLevel] = useState<HskLevel | null>(memory.level);
  const [saved, setSaved] = useState(memory.saved);
  const query = useDeferredValue(text);
  const list = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ top: memory.scroll, height: 800 });

  const words = useApp((state) => state.words);
  const quizScope: DrillScope = saved ? 'saved' : (level ?? 'all');
  const quizCount = useMemo(() => wordsInScope(quizScope, { words, records, bookmarks, now }).length, [quizScope, words, records, bookmarks, now]);
  const results = useMemo(() => index.search({ text: query, level, only: saved ? bookmarks : null }), [index, query, level, saved, bookmarks]);

  useEffect(() => {
    const element = list.current;
    if (!element) return undefined;
    element.scrollTop = memory.scroll;
    const measure = (): void => setView({ top: element.scrollTop, height: element.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const reset = (change: Partial<typeof memory>): void => {
    Object.assign(memory, change, { scroll: 0 });
    if (list.current) list.current.scrollTop = 0;
  };

  const first = Math.max(0, Math.floor(view.top / ROW_HEIGHT) - OVERSCAN);
  const last = Math.min(results.length, Math.ceil((view.top + view.height) / ROW_HEIGHT) + OVERSCAN);

  return (
    <div className="screen library">
      <header className="library-head">
        <h1>Library</h1>
        <div className="search">
          <Icon name="search" size={20} />
          <input
            type="search"
            value={text}
            placeholder="Hanzi, pinyin or English"
            aria-label="Search the dictionary"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="search"
            onChange={(event) => {
              setText(event.target.value);
              reset({ text: event.target.value });
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') event.currentTarget.blur();
            }}
          />
          {text ? (
            <button
              type="button"
              className="icon-button"
              aria-label="Clear search"
              onClick={() => {
                setText('');
                reset({ text: '' });
              }}
            >
              <Icon name="close" size={18} />
            </button>
          ) : null}
        </div>
        <div className="filters" role="group" aria-label="Filter by level">
          <button
            type="button"
            aria-pressed={level === null}
            onClick={() => {
              setLevel(null);
              reset({ level: null });
            }}
          >
            All
          </button>
          {HSK_LEVELS.map((item) => (
            <button
              key={item}
              type="button"
              aria-pressed={level === item}
              aria-label={`HSK level ${item}`}
              onClick={() => {
                setLevel(item);
                reset({ level: item });
              }}
            >
              {item}
            </button>
          ))}
          <button
            type="button"
            className="filter-saved"
            aria-pressed={saved}
            onClick={() => {
              setSaved(!saved);
              reset({ saved: !saved });
            }}
          >
            <Icon name="bookmark" size={16} filled={saved} />
            Saved
          </button>
        </div>
        <div className="result-line">
          <p className="result-count" aria-live="polite">
            {results.length.toLocaleString('en')} {results.length === 1 ? 'word' : 'words'}
          </p>
          {!text ? (
            <button type="button" className="text-button" disabled={quizCount < MINIMUM_WORDS} onClick={() => openOverlay({ type: 'exam', mode: 'practice', scope: quizScope })}>
              {quizCount < MINIMUM_WORDS ? `Save ${MINIMUM_WORDS} words to quiz` : saved && level !== null ? 'Quiz saved words' : 'Quiz this list'}
            </button>
          ) : null}
        </div>
      </header>

      <div
        ref={list}
        className="results"
        onScroll={(event) => {
          memory.scroll = event.currentTarget.scrollTop;
          setView({ top: event.currentTarget.scrollTop, height: event.currentTarget.clientHeight });
        }}
      >
        {results.length === 0 ? (
          <p className="empty">{saved && !text ? 'No saved words yet. Use the bookmark on any word to keep it here.' : 'No words match this search.'}</p>
        ) : null}
        <ul style={{ height: results.length * ROW_HEIGHT }}>
          {results.slice(first, last).map((word, position) => {
            const status = statusOf(records.get(word.id), now);
            const marked = bookmarks.has(word.id);
            return (
              <li key={word.id} style={{ transform: `translateY(${(first + position) * ROW_HEIGHT}px)`, height: ROW_HEIGHT }}>
                <button type="button" className="entry" onClick={() => openOverlay({ type: 'word', id: word.id })}>
                  <Hanzi className="entry-hanzi">{word.hanzi}</Hanzi>
                  <span className="entry-text">
                    <span className="entry-top">
                      <Pinyin parts={wordParts(word.pinyin)} />
                      {status !== 'new' ? <span className={`status status-${status}`}>{STATUS_LABEL[status]}</span> : null}
                    </span>
                    <span className="entry-meaning">{word.meanings.join('; ')}</span>
                  </span>
                  <LevelSeal level={word.hskLevel} />
                </button>
                <button type="button" className="icon-button entry-save" aria-pressed={marked} aria-label={marked ? `Remove ${word.hanzi} from saved words` : `Save ${word.hanzi}`} onClick={() => toggleBookmark(word.id)}>
                  <Icon name="bookmark" size={20} filled={marked} />
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

import { statusOf } from '../lib/srs';
import { openOverlay } from '../state/navigation';
import { useApp } from '../state/store';
import type { Word, WordStatus } from '../types';
import { Icon } from './Icon';
import { Hanzi, Pinyin, wordParts } from './Text';

const STATUS: Record<WordStatus, string> = { new: 'New', learning: 'Learning', due: 'Due', mastered: 'Mastered' };

export function LessonWords({ words, missed, now }: { words: readonly Word[]; missed: readonly string[]; now: number }) {
  const records = useApp((state) => state.records);
  return (
    <ul className="pack-words" aria-label="Words">
      {words.map((word) => {
        const wrong = missed.includes(word.id);
        return (
          <li key={word.id}>
            <button type="button" className="pack-word" onClick={() => openOverlay({ type: 'word', id: word.id })}>
              <Hanzi className="pack-word-hanzi">{word.hanzi}</Hanzi>
              <span className="pack-word-text">
                <Pinyin parts={wordParts(word.pinyin)} />
                <span>{word.meanings[0]}</span>
              </span>
              <span className="pack-word-status" data-missed={wrong}>
                {wrong ? 'Missed' : STATUS[statusOf(records.get(word.id), now)]}
              </span>
              <Icon name="forward" size={18} />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

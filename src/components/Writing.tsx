import { useState } from 'react';
import type { Word } from '../types';
import { Icon } from './Icon';
import { Hanzi } from './Text';
import { WritingPad, type WritingMode } from './WritingPad';

const MODES: readonly { mode: WritingMode; label: string }[] = [
  { mode: 'watch', label: 'Watch' },
  { mode: 'trace', label: 'Trace' },
  { mode: 'memory', label: 'Memory' },
];

export function Writing({ word, initialMode, initialPosition = 0, onFinished }: { word: Word; initialMode: WritingMode; initialPosition?: number; onFinished?: () => void }) {
  const chars = [...word.hanzi];
  const [position, setPosition] = useState(initialPosition);
  const [mode, setMode] = useState<WritingMode>(initialMode);
  const [replay, setReplay] = useState(0);
  const [done, setDone] = useState<ReadonlySet<number>>(new Set());
  const char = chars[position] ?? word.hanzi;

  const complete = (): void => {
    const next = new Set(done).add(position);
    setDone(next);
    if (next.size === chars.length) {
      onFinished?.();
      return;
    }
    window.setTimeout(() => {
      setPosition((current) => (current === position ? (current + 1) % chars.length : current));
    }, 900);
  };

  return (
    <div className="writing">
      {chars.length > 1 ? (
        <div className="writing-chars" role="group" aria-label="Choose a character">
          {chars.map((item, index) => (
            <button
              key={`${item}-${index}`}
              type="button"
              className="writing-char"
              aria-pressed={index === position}
              data-done={done.has(index)}
              onClick={() => setPosition(index)}
            >
              <Hanzi>{item}</Hanzi>
            </button>
          ))}
        </div>
      ) : null}
      <WritingPad key={`${char}-${position}`} char={char} mode={mode} replay={replay} onComplete={complete} />
      <div className="writing-controls">
        <div className="segmented" role="group" aria-label="Writing mode">
          {MODES.map((item) => (
            <button key={item.mode} type="button" aria-pressed={mode === item.mode} onClick={() => setMode(item.mode)}>
              {item.label}
            </button>
          ))}
        </div>
        <button type="button" className="icon-button" aria-label={mode === 'watch' ? 'Play the strokes again' : 'Start this character again'} onClick={() => setReplay(replay + 1)}>
          <Icon name="replay" />
        </button>
      </div>
    </div>
  );
}

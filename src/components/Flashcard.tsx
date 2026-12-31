import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { speech } from '../lib/speech';
import { previewIntervals, RATINGS } from '../lib/srs';
import { formatInterval } from '../lib/time';
import { getState, useApp } from '../state/store';
import type { Rating, Word } from '../types';
import { AudioButtons } from './Audio';
import { Hanzi, LevelSeal, Pinyin, wordParts } from './Text';
import { Example, ExpandableDetails, Meanings } from './WordDetails';
import { WordOrigin } from './WordOrigin';

const LABELS: Record<Rating, string> = { again: 'Again', hard: 'Hard', good: 'Good', easy: 'Easy' };
const SWIPE_DISTANCE = 90;
const DRAG_START = 10;

export function Flashcard({ word, onRate }: { word: Word; onRate: (rating: Rating) => void }) {
  const [flipped, setFlipped] = useState(false);
  const [offset, setOffset] = useState(0);
  const [leaving, setLeaving] = useState<Rating | null>(null);
  const origin = useRef<{ x: number; y: number; dragging: boolean } | null>(null);
  const autoplay = useApp((state) => state.settings.autoplay);
  const [intervals] = useState(() => previewIntervals(getState().records.get(word.id), Date.now()));

  const flip = (): void => {
    setFlipped((current) => {
      if (!current && autoplay && speech.available) speech.speak(word.hanzi);
      return !current;
    });
  };

  const rate = (rating: Rating): void => {
    if (leaving) return;
    setLeaving(rating);
    window.setTimeout(() => onRate(rating), 180);
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === ' ' && !(event.target instanceof HTMLButtonElement)) {
        event.preventDefault();
        flip();
      }
      const rating = RATINGS[Number(event.key) - 1];
      if (flipped && rating) rate(rating);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const onPointerDown = (event: PointerEvent<HTMLDivElement>): void => {
    if ((event.target as Element).closest('button')) return;
    origin.current = { x: event.clientX, y: event.clientY, dragging: false };
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>): void => {
    const start = origin.current;
    if (!start) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (!start.dragging && Math.abs(dx) > DRAG_START && Math.abs(dx) > Math.abs(dy)) {
      start.dragging = true;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    if (start.dragging && flipped) setOffset(dx);
  };

  const onPointerUp = (event: PointerEvent<HTMLDivElement>): void => {
    const start = origin.current;
    origin.current = null;
    if (!start) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (!start.dragging) {
      if (Math.abs(dx) < DRAG_START && Math.abs(dy) < DRAG_START) flip();
      return;
    }
    if (!flipped) {
      flip();
      return;
    }
    if (dx > SWIPE_DISTANCE) rate('good');
    else if (dx < -SWIPE_DISTANCE) rate('again');
    else setOffset(0);
  };

  const cancelDrag = (): void => {
    origin.current = null;
    setOffset(0);
  };

  const shift = leaving && offset !== 0 ? Math.sign(offset) * 420 : offset;
  const intent = offset > SWIPE_DISTANCE ? 'good' : offset < -SWIPE_DISTANCE ? 'again' : undefined;

  return (
    <>
      <div className="step-body card-stage">
        <div
          className="card"
          data-flipped={flipped}
          data-intent={intent}
          data-leaving={leaving !== null}
          data-dragging={offset !== 0 && !leaving}
          style={{ transform: `translateX(${shift}px) rotate(${shift / 40}deg)` }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={cancelDrag}
        >
          <div className="card-inner">
            <div className="card-face card-front" aria-hidden={flipped}>
              <span className="card-seal">
                <LevelSeal level={word.hskLevel} />
              </span>
              <Hanzi className={`specimen-hanzi length-${Math.min(5, [...word.hanzi].length)}`}>{word.hanzi}</Hanzi>
              <span className="card-hint">Tap to turn over</span>
            </div>
            <div className="card-face card-back" aria-hidden={!flipped} inert={!flipped}>
              <div className="card-scroll">
                <div className="card-word">
                  <Hanzi className="card-word-hanzi">{word.hanzi}</Hanzi>
                  <Pinyin parts={wordParts(word.pinyin)} className="specimen-pinyin" />
                </div>
                <AudioButtons text={word.hanzi} label={word.hanzi} />
                <Meanings word={word} />
                <Example word={word} />
                <ExpandableDetails word={word} />
                <WordOrigin word={word} />
              </div>
            </div>
          </div>
        </div>
      </div>
      <footer className="step-actions">
        {flipped ? (
          <div className="ratings" role="group" aria-label="How well did you know it?">
            {RATINGS.map((rating) => (
              <button key={rating} type="button" className={`rating rating-${rating}`} data-active={intent === rating} onClick={() => rate(rating)}>
                <span>{LABELS[rating]}</span>
                <small>{formatInterval(intervals[rating])}</small>
              </button>
            ))}
          </div>
        ) : (
          <button type="button" className="button button-primary" onClick={flip}>
            Show answer
          </button>
        )}
      </footer>
    </>
  );
}

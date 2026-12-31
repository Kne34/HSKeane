import HanziWriter from 'hanzi-writer';
import { useEffect, useRef, useState } from 'react';
import { loadStroke } from '../data/dataset';
import { useApp } from '../state/store';

export type WritingMode = 'watch' | 'trace' | 'memory';

interface WritingPadProps {
  char: string;
  mode: WritingMode;
  replay?: number;
  onComplete?: (mistakes: number) => void;
}

const PAD_SIZE = 300;

export function WritingPad({ char, mode, replay = 0, onComplete }: WritingPadProps) {
  const host = useRef<HTMLDivElement>(null);
  const finished = useRef(onComplete);
  const theme = useApp((state) => state.settings.theme);
  const [strokes, setStrokes] = useState({ total: 0, drawn: 0, missing: false });
  finished.current = onComplete;

  useEffect(() => {
    const element = host.current;
    if (!element) return undefined;
    let active = true;
    let writer: HanziWriter | null = null;
    const holdPage = (event: TouchEvent): void => {
      if (event.cancelable) event.preventDefault();
    };
    if (mode !== 'watch') element.addEventListener('touchmove', holdPage, { passive: false });
    const token = (name: string): string => getComputedStyle(element).getPropertyValue(name).trim();

    void loadStroke(char).then((data) => {
      if (!active) return;
      if (!data) {
        setStrokes({ total: 0, drawn: 0, missing: true });
        return;
      }
      setStrokes({ total: data.strokes.length, drawn: 0, missing: false });
      element.replaceChildren();
      writer = HanziWriter.create(element, char, {
        width: PAD_SIZE,
        height: PAD_SIZE,
        padding: 22,
        charDataLoader: () => data,
        showCharacter: false,
        showOutline: mode !== 'memory',
        strokeColor: token('--ink'),
        outlineColor: token('--outline'),
        drawingColor: token('--ink'),
        highlightColor: token('--terracotta'),
        highlightCompleteColor: token('--jade'),
        drawingWidth: 34,
        drawingFadeDuration: 260,
        strokeFadeDuration: 320,
        strokeAnimationSpeed: 1.1,
        delayBetweenStrokes: 260,
      });

      if (mode === 'watch') {
        void writer.animateCharacter();
        return;
      }
      void writer.quiz({
        leniency: 1.15,
        showHintAfterMisses: mode === 'trace' ? 2 : 3,
        highlightOnComplete: true,
        onCorrectStroke: (stroke) => {
          if (active) setStrokes((current) => ({ ...current, drawn: stroke.strokeNum + 1 }));
        },
        onComplete: (summary) => {
          if (active) finished.current?.(summary.totalMistakes);
        },
      });
    });

    return () => {
      active = false;
      element.removeEventListener('touchmove', holdPage);
      writer?.cancelQuiz();
      element.replaceChildren();
    };
  }, [char, mode, replay, theme]);

  return (
    <div className="pad-block">
      <div className="pad" data-mode={mode}>
        <svg className="pad-grid" viewBox="0 0 300 300" aria-hidden="true">
          <path d="M0 0 300 300M300 0 0 300" className="pad-diagonal" />
          <path d="M150 0V300M0 150H300" className="pad-cross" />
        </svg>
        <div ref={host} className="pad-ink" role="img" aria-label={mode === 'watch' ? `Stroke order for ${char}` : `Writing area for ${char}`} />
        {strokes.missing ? <p className="pad-missing">No stroke data for this character.</p> : null}
      </div>
      <p className="pad-count" aria-live="polite">
        {strokes.total === 0
          ? ' '
          : mode === 'watch'
            ? `${strokes.total} ${strokes.total === 1 ? 'stroke' : 'strokes'}`
            : `Stroke ${Math.min(strokes.drawn + 1, strokes.total)} of ${strokes.total}`}
      </p>
    </div>
  );
}

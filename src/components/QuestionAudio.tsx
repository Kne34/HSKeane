import { useEffect, useRef, useState } from 'react';
import { plainText } from '../lib/exam/ruby';
import type { Speaker, SpokenLine } from '../lib/exam/model';
import { NORMAL_RATE, SLOW_RATE, speech } from '../lib/speech';
import { useVoiceStatus } from './Audio';
import { Icon } from './Icon';
import { RubyLine } from './RubyLine';

export const PLAY_LIMIT = 2;

const TURN_LABEL: Record<Speaker, string> = { A: 'A', B: 'B', Q: 'Question', N: '' };

export function QuestionAudio({
  lines,
  plays,
  onPlay,
  limited,
  autoplay = false,
  pinyin,
}: {
  lines: readonly SpokenLine[];
  plays: number;
  onPlay: () => void;
  limited: boolean;
  autoplay?: boolean;
  pinyin: boolean;
}) {
  const status = useVoiceStatus();
  const [turn, setTurn] = useState<number | null>(null);
  const started = useRef(false);

  const play = (rate: number): void => {
    onPlay();
    speech.speakTurns(
      lines.map((line) => ({ text: plainText(line.tokens), voicing: line.speaker === 'B' ? 'second' : 'first' })),
      rate,
      setTurn,
    );
  };

  useEffect(() => {
    if (autoplay && !started.current) {
      started.current = true;
      play(NORMAL_RATE);
    }
  });

  useEffect(() => () => speech.stop(), []);

  if (status === 'missing') {
    return (
      <div className="script" role="group" aria-label="Script">
        <p className="script-note">No Mandarin voice on this device, so read the script instead.</p>
        {lines.map((line, index) => (
          <p key={index} className="script-line">
            {TURN_LABEL[line.speaker] ? <span className="speaker-tag">{TURN_LABEL[line.speaker]}</span> : null}
            <RubyLine tokens={line.tokens} pinyin={pinyin} />
          </p>
        ))}
      </div>
    );
  }

  const spent = limited && plays >= PLAY_LIMIT;
  const playing = turn !== null;
  return (
    <div className="listen exam-listen">
      <button type="button" className="listen-main" aria-label={spent ? 'No plays left' : 'Play the recording'} disabled={spent || (limited && playing)} data-playing={playing} onClick={() => play(NORMAL_RATE)}>
        <Icon name="speaker" size={40} />
      </button>
      {lines.length > 1 ? (
        <ol className="turns" aria-hidden="true">
          {lines.map((line, index) => (
            <li key={index} data-active={turn === index}>
              {TURN_LABEL[line.speaker]}
            </li>
          ))}
        </ol>
      ) : null}
      {limited ? (
        <p className="plays" aria-live="polite">
          <span className="pips" aria-hidden="true">
            {Array.from({ length: PLAY_LIMIT }, (_, index) => (
              <span key={index} data-used={index < plays} />
            ))}
          </span>
          {Math.min(plays, PLAY_LIMIT)} / {PLAY_LIMIT} plays
        </p>
      ) : (
        <button type="button" className="button button-quiet" onClick={() => play(SLOW_RATE)}>
          Play slowly
        </button>
      )}
    </div>
  );
}

export function ReplayButtons({ lines }: { lines: readonly SpokenLine[] }) {
  const status = useVoiceStatus();
  if (status === 'missing') return null;
  const play = (rate: number): void =>
    speech.speakTurns(
      lines.map((line) => ({ text: plainText(line.tokens), voicing: line.speaker === 'B' ? 'second' : 'first' })),
      rate,
      () => undefined,
    );
  return (
    <div className="audio audio-compact">
      <button type="button" className="audio-button" aria-label="Play the recording at normal speed" onClick={() => play(NORMAL_RATE)}>
        <Icon name="speaker" size={18} />
        <span>Normal</span>
        <span className="audio-rate">1.0x</span>
      </button>
      <button type="button" className="audio-button" aria-label="Play the recording slowly" onClick={() => play(SLOW_RATE)}>
        <Icon name="speaker" size={18} />
        <span>Slow</span>
        <span className="audio-rate">0.65x</span>
      </button>
    </div>
  );
}

import { pinyinParts, spaceNames, splitToken } from '../lib/exam/ruby';
import type { Line } from '../lib/exam/model';
import { Pinyin } from './Text';

interface Cell {
  index: number;
  hanzi: string;
  pinyin: string;
  tail: string;
}

function cellsOf(tokens: readonly string[]): Cell[] {
  const cells: Cell[] = [];
  tokens.forEach((token, index) => {
    const { hanzi, pinyin } = splitToken(token);
    const previous = cells.at(-1);
    if (!token.includes('|') && previous) previous.tail += hanzi;
    else cells.push({ index, hanzi, pinyin, tail: '' });
  });
  return cells;
}

export interface BlankSpot {
  index: number;
  char?: string;
  charPinyin?: string;
  filled?: string;
  revealed?: boolean;
}

function Blank({ spot, hanzi }: { spot: BlankSpot; hanzi: string }) {
  const [before = '', after = ''] = spot.char ? hanzi.split(spot.char, 2) : [];
  return (
    <>
      {before}
      <span className="blank" data-revealed={spot.revealed} data-single={spot.char !== undefined} role="img" aria-label={spot.filled ?? 'blank'}>
        {spot.filled ?? ''}
      </span>
      {after}
    </>
  );
}

export function RubyLine({ tokens, pinyin, plain = true, blank, className = '' }: { tokens: readonly string[]; pinyin: boolean; plain?: boolean; blank?: BlankSpot; className?: string }) {
  return (
    <span lang="zh-CN" className={`ruby-line hanzi ${pinyin || blank?.charPinyin ? 'ruby-tall' : ''} ${className}`}>
      {cellsOf(tokens).map((cell) => {
        const spot = blank?.index === cell.index ? blank : undefined;
        const above = spot ? spot.charPinyin : pinyin ? cell.pinyin : undefined;
        return (
          <span key={cell.index} className="ruby-cell">
            {above ? <Pinyin parts={spaceNames(above.split(' '))} className="ruby-pinyin" plain={plain} /> : null}
            <span className="ruby-base">
              {spot ? <Blank spot={spot} hanzi={cell.hanzi} /> : cell.hanzi}
              {cell.tail}
            </span>
          </span>
        );
      })}
    </span>
  );
}

export function StudyLine({ line, label }: { line: Line; label?: string }) {
  return (
    <div className="study-line">
      {label ? <span className="speaker-tag">{label}</span> : null}
      <div>
        <p lang="zh-CN" className="hanzi study-hanzi">
          {line.tokens.map((token) => splitToken(token).hanzi).join('')}
        </p>
        <Pinyin parts={pinyinParts(line.tokens)} className="study-pinyin" />
        {line.english ? <p className="study-english">{line.english}</p> : null}
      </div>
    </div>
  );
}

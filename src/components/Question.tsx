import { useState } from 'react';
import { isCorrect, isDrawn, NOT_WRITTEN } from '../lib/exam/grade';
import type { Option, Question, Response, Responses } from '../lib/exam/model';
import { plainText, splitToken } from '../lib/exam/ruby';
import { toneOf } from '../lib/pinyin';
import { useApp } from '../state/store';
import { Icon } from './Icon';
import { QuestionAudio } from './QuestionAudio';
import { RubyLine, type BlankSpot } from './RubyLine';
import { Hanzi, Pinyin, wordParts } from './Text';
import { WritingPad } from './WritingPad';

export const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'] as const;

const TASK: Record<Question['kind'], string> = {
  verify: 'Listen. Does the statement match?',
  dialogue: 'Listen to the dialogue, then answer the question.',
  match: 'Listen, then choose the match.',
  bank: 'Choose the right word for each blank.',
  reply: 'Match each line with its reply.',
  judge: 'Read the text. Is the statement true?',
  passage: 'Read the passage and choose the statement that matches.',
  cloze: 'Which word fills the blank?',
  meaning: 'What does this word mean?',
  tone: 'Which tones are right?',
  order: 'Put the tiles in order.',
  character: 'Write the missing character.',
};

const TASK_HANZI: Partial<Record<Question['kind'], string>> = { bank: '选词填空', order: '连词成句', character: '写汉字' };

export function TaskLine({ question }: { question: Question }) {
  const hanzi = TASK_HANZI[question.kind];
  return (
    <h2 className="task">
      {question.kind === 'match' && !question.options?.[0]?.text && question.options?.[0]?.tokens?.length === 1 ? 'Listen, then choose the word you hear.' : TASK[question.kind]}
      {hanzi ? <Hanzi className="task-hanzi">{hanzi}</Hanzi> : null}
    </h2>
  );
}

export interface QuestionViewProps {
  question: Question;
  response: Response | undefined;
  onRespond: (response: Response | undefined) => void;
  revealed: boolean;
  pinyin: boolean;
  plays: number;
  onPlay: () => void;
  limited: boolean;
  autoplay: boolean;
}

export function QuestionView(props: QuestionViewProps) {
  const { question, response, onRespond, revealed, pinyin, plays, onPlay, limited, autoplay } = props;
  const drawn = isDrawn(question);
  return (
    <div className="exam-question">
      <TaskLine question={question} />
      {question.audio ? <QuestionAudio lines={question.audio} plays={plays} onPlay={onPlay} limited={limited} autoplay={autoplay} pinyin={pinyin} /> : null}
      {question.claim ? <p className="claim">{question.claim}</p> : null}
      {question.prompt && question.kind !== 'order' ? <Prompt question={question} response={response} revealed={revealed} pinyin={pinyin} /> : null}
      {question.statement ? (
        <p className="claim claim-hanzi">
          <RubyLine tokens={question.statement.tokens} pinyin={pinyin} />
        </p>
      ) : null}
      {question.kind === 'verify' || question.kind === 'judge' ? <TrueFalse question={question} response={response} onRespond={onRespond} revealed={revealed} /> : null}
      {question.options ? <Options question={question} response={response} onRespond={onRespond} revealed={revealed} pinyin={pinyin} /> : null}
      {question.kind === 'order' ? <Reorder question={question} response={response} onRespond={onRespond} revealed={revealed} pinyin={pinyin} hint={!limited} /> : null}
      {drawn ? <Dictation question={question} response={response} onRespond={onRespond} canSkip={!limited} /> : null}
    </div>
  );
}

function Prompt({ question, response, revealed, pinyin }: { question: Question; response: Response | undefined; revealed: boolean; pinyin: boolean }) {
  const prompt = question.prompt;
  if (!prompt) return null;
  const single = question.kind === 'meaning' || question.kind === 'tone';
  if (single) {
    const { hanzi, pinyin: reading } = splitToken(prompt.tokens[0] ?? '');
    return (
      <div className="specimen specimen-short">
        <Hanzi className={`specimen-hanzi length-${Math.min(5, [...hanzi].length)}`}>{hanzi}</Hanzi>
        {pinyin && reading ? <Pinyin parts={wordParts(reading)} className="specimen-pinyin" plain /> : null}
      </div>
    );
  }
  const blank = blankFor(question, response, revealed);
  const showEnglish = (question.kind === 'cloze' || question.kind === 'character') && prompt.english;
  return (
    <div className={question.kind === 'passage' ? 'passage' : 'prompt'}>
      <RubyLine tokens={prompt.tokens} pinyin={pinyin} {...(blank ? { blank } : {})} />
      {showEnglish ? <p className="prompt-english">{prompt.english}</p> : null}
    </div>
  );
}

export function blankFor(question: Question, response: Response | undefined, revealed: boolean): BlankSpot | undefined {
  if (question.blank === undefined) return undefined;
  const chosen = typeof response === 'number' ? question.options?.[response]?.tokens : undefined;
  const right = question.char ?? splitToken(question.prompt?.tokens[question.blank] ?? '').hanzi;
  const filled = revealed || (isDrawn(question) && response !== undefined) ? right : chosen ? plainText(chosen) : undefined;
  return {
    index: question.blank,
    ...(question.char ? { char: question.char } : {}),
    ...(question.charPinyin ? { charPinyin: question.charPinyin } : {}),
    ...(filled ? { filled } : {}),
    revealed,
  };
}

type Mark = 'correct' | 'wrong' | 'rest' | 'chosen' | undefined;

function markOf(index: number, question: Question, response: Response | undefined, revealed: boolean): Mark {
  if (!revealed) return response === index ? 'chosen' : undefined;
  if (index === question.answer) return 'correct';
  return response === index ? 'wrong' : 'rest';
}

function TrueFalse({ question, response, onRespond, revealed }: { question: Question; response: Response | undefined; onRespond: (response: Response) => void; revealed: boolean }) {
  return (
    <div className="true-false" role="group" aria-label="True or false">
      {[1, 0].map((value) => (
        <button key={value} type="button" className="option truth" data-result={markOf(value, question, response, revealed)} aria-pressed={response === value} aria-disabled={revealed} onClick={() => !revealed && onRespond(value)}>
          <Icon name={value === 1 ? 'check' : 'close'} size={26} />
          <span>{value === 1 ? 'True' : 'False'}</span>
        </button>
      ))}
    </div>
  );
}

export function OptionContent({ option, pinyin, colored = false }: { option: Option; pinyin: boolean; colored?: boolean }) {
  if (option.pinyin) {
    return (
      <span lang="zh-Latn-pinyin" className="pinyin option-pinyin">
        {option.pinyin.split(' ').map((syllable, index) => (
          <span key={index} className={colored ? `tone-${toneOf(syllable)}` : undefined}>
            {index > 0 ? ' ' : ''}
            {syllable}
          </span>
        ))}
      </span>
    );
  }
  if (option.tokens) return <RubyLine tokens={option.tokens} pinyin={pinyin} className="option-line" />;
  return <span>{option.text}</span>;
}

function Options({ question, response, onRespond, revealed, pinyin }: { question: Question; response: Response | undefined; onRespond: (response: Response) => void; revealed: boolean; pinyin: boolean }) {
  const toneColors = useApp((state) => state.settings.toneColors);
  const heardWord = question.kind === 'match' && question.options?.every((option) => option.tokens?.length === 1);
  return (
    <div className="exam-options" role="group" aria-label="Answers">
      {question.options?.map((option, index) => (
        <button
          key={index}
          type="button"
          className="option exam-option"
          data-result={markOf(index, question, response, revealed)}
          aria-pressed={response === index}
          aria-disabled={revealed}
          onClick={() => !revealed && onRespond(index)}
        >
          <span className="letter">{LETTERS[index]}</span>
          <OptionContent option={option} pinyin={pinyin && (!heardWord || revealed)} colored={revealed && toneColors} />
        </button>
      ))}
    </div>
  );
}

function Reorder({
  question,
  response,
  onRespond,
  revealed,
  pinyin,
  hint,
}: {
  question: Question;
  response: Response | undefined;
  onRespond: (response: Response | undefined) => void;
  revealed: boolean;
  pinyin: boolean;
  hint: boolean;
}) {
  const placed = Array.isArray(response) ? response : [];
  const tiles = question.tiles ?? [];
  const set = (next: number[]): void => onRespond(next.length > 0 ? next : undefined);
  const result = revealed ? (isCorrect(question, response) ? 'correct' : 'wrong') : undefined;
  return (
    <div className="reorder">
      {hint && question.prompt?.english ? <p className="prompt-english">{question.prompt.english}</p> : null}
      <div className="answer-line" data-result={result} role="group" aria-label="Your sentence">
        {placed.map((tile, position) => (
          <span key={tile} className="placed">
            <button type="button" className="tile" aria-label={`Remove ${plainText(tiles[tile] ?? [])}`} disabled={revealed} onClick={() => set(placed.filter((_, index) => index !== position))}>
              <RubyLine tokens={tiles[tile] ?? []} pinyin={pinyin} />
            </button>
            {position === placed.length - 1 ? <span className="end-mark hanzi">{question.end}</span> : null}
          </span>
        ))}
        {placed.length === 0 ? <span className="end-mark hanzi">{question.end}</span> : null}
      </div>
      <div className="tile-pool" role="group" aria-label="Tiles" hidden={revealed}>
        {tiles.map((tile, index) => (
          <button key={index} type="button" className="tile" data-used={placed.includes(index)} disabled={revealed || placed.includes(index)} onClick={() => set([...placed, index])}>
            <RubyLine tokens={tile} pinyin={pinyin} />
          </button>
        ))}
      </div>
      {!revealed ? (
        <div className="reorder-tools">
          <button type="button" className="button button-quiet" disabled={placed.length === 0} onClick={() => set(placed.slice(0, -1))}>
            <Icon name="undo" size={18} />
            Undo
          </button>
          <button type="button" className="button button-quiet" disabled={placed.length === 0} onClick={() => set([])}>
            Clear
          </button>
        </div>
      ) : null}
    </div>
  );
}

function Dictation({ question, response, onRespond, canSkip }: { question: Question; response: Response | undefined; onRespond: (response: Response) => void; canSkip: boolean }) {
  const [attempt, setAttempt] = useState(0);
  if (!question.char) return null;
  if (response !== undefined) {
    return (
      <p className="written">
        <Hanzi className="written-glyph">{question.char}</Hanzi>
        <span>{response === NOT_WRITTEN ? 'Not written' : 'Character written'}</span>
      </p>
    );
  }
  return (
    <div className="dictation">
      <WritingPad char={question.char} mode="memory" replay={attempt} onComplete={(mistakes) => onRespond(mistakes)} />
      <div className="reorder-tools">
        <button type="button" className="button button-quiet" onClick={() => setAttempt(attempt + 1)}>
          <Icon name="replay" size={18} />
          Start over
        </button>
        {canSkip ? (
          <button type="button" className="button button-quiet" onClick={() => onRespond(NOT_WRITTEN)}>
            Show me
          </button>
        ) : null}
      </div>
    </div>
  );
}

export interface GroupViewProps {
  questions: readonly Question[];
  firstNumber: number;
  responses: Responses;
  onAssign: (changes: Record<string, Response | undefined>) => void;
  revealed: boolean;
  pinyin: boolean;
}

export function GroupView({ questions, firstNumber, responses, onAssign, revealed, pinyin }: GroupViewProps) {
  const [active, setActive] = useState(() => Math.max(0, questions.findIndex((question) => responses[question.id] === undefined)));
  const lead = questions[0];
  if (!lead) return null;
  const options = lead.options ?? [];
  const holder = (option: number): number => questions.findIndex((question) => responses[question.id] === option);

  const assign = (option: number): void => {
    const current = questions[active];
    if (!current || revealed) return;
    const holding = holder(option);
    if (holding === active) {
      onAssign({ [current.id]: undefined });
      return;
    }
    const changes: Record<string, Response | undefined> = { [current.id]: option };
    const other = questions[holding];
    if (other) changes[other.id] = responses[current.id];
    onAssign(changes);
    const answered = (question: Question): boolean => (question.id in changes ? changes[question.id] : responses[question.id]) !== undefined;
    const following = [...questions.keys()].map((step) => (active + step) % questions.length).find((index) => !answered(questions[index] as Question));
    if (following !== undefined) setActive(following);
  };

  const bank = (
    <div className={lead.kind === 'bank' ? 'bank' : 'bank bank-lines'} role="group" aria-label={lead.kind === 'bank' ? 'Word bank' : 'Replies'}>
      {options.map((option, index) => {
        const held = holder(index);
        return (
          <button key={index} type="button" className="bank-item" data-used={held >= 0} data-active={held === active && !revealed} disabled={revealed} onClick={() => assign(index)}>
            <span className="letter">{LETTERS[index]}</span>
            <OptionContent option={option} pinyin={pinyin} />
          </button>
        );
      })}
    </div>
  );

  const rows = (
    <ol className="group-rows">
      {questions.map((question, index) => {
        const response = responses[question.id];
        const correct = isCorrect(question, response);
        const blank = blankFor(question, response, revealed);
        const letter = typeof response === 'number' ? LETTERS[response] : '';
        return (
          <li key={question.id}>
            <button type="button" className="group-row" aria-pressed={index === active && !revealed} data-result={revealed ? (correct ? 'correct' : 'wrong') : undefined} onClick={() => setActive(index)}>
              <span className="row-number">{String(firstNumber + index).padStart(2, '0')}</span>
              <RubyLine tokens={question.prompt?.tokens ?? []} pinyin={pinyin} {...(blank ? { blank } : {})} />
              <span className="slot" aria-label={letter ? `Answer ${letter}` : 'No answer yet'}>
                {letter}
              </span>
            </button>
            {revealed ? (
              <p className={`row-note ${correct ? 'verdict-correct' : 'verdict-wrong'}`}>
                {correct ? 'Correct' : `Answer ${LETTERS[question.answer]}`}
                <span>{question.prompt?.english}</span>
              </p>
            ) : null}
          </li>
        );
      })}
    </ol>
  );

  return (
    <div className="exam-question">
      <TaskLine question={lead} />
      {lead.kind === 'bank' ? (
        <>
          {bank}
          {rows}
        </>
      ) : (
        <>
          {rows}
          {bank}
        </>
      )}
    </div>
  );
}

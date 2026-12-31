import { isCorrect, isDrawn, joinTiles, NOT_WRITTEN } from '../lib/exam/grade';
import { conciseGloss } from '../lib/exam/gloss';
import { SECTION_LABEL, type Option, type Question, type Response } from '../lib/exam/model';
import { plainText } from '../lib/exam/ruby';
import { openOverlay } from '../state/navigation';
import { toggleBookmark, useApp } from '../state/store';
import type { Word } from '../types';
import { Icon } from './Icon';
import { LETTERS } from './Question';
import { ReplayButtons } from './QuestionAudio';
import { StudyLine } from './RubyLine';
import { Hanzi, Pinyin, wordParts } from './Text';
import { WordOrigin } from './WordOrigin';

const SPEAKER = { A: 'A', B: 'B', Q: 'Question', N: undefined } as const;

export function AnswerNote({ question }: { question: Question }) {
  return (
    <>
      <Explanation question={question} />
      <WordNotes ids={question.wordIds} compact />
    </>
  );
}

function Explanation({ question }: { question: Question }) {
  const lines = question.audio ?? [];
  const wordOnly = question.wordIds.length === 1 && question.audio?.length === 1 && question.audio[0]?.tokens.length === 1;
  return (
    <div className="explanation">
      {!wordOnly ? lines.map((line, index) => <StudyLine key={index} line={line} {...(SPEAKER[line.speaker] ? { label: SPEAKER[line.speaker] as string } : {})} />) : null}
      {question.prompt && question.prompt.english ? <StudyLine line={question.prompt} /> : null}
      {question.statement ? <StudyLine line={question.statement} label="Statement" /> : null}
      {question.why && !question.prompt?.english && !(lines.length === 1 && !wordOnly) ? <p className="why">{question.why}</p> : null}
    </div>
  );
}

export function WordNotes({ ids, compact = false }: { ids: readonly string[]; compact?: boolean }) {
  const byId = useApp((state) => state.byId);
  const words = ids.flatMap((id) => byId.get(id) ?? []);
  if (words.length === 0) return null;
  return (
    <ul className="word-notes" aria-label="Words in this question">
      {(compact ? words.slice(0, 1) : words).map((word) => (
        <WordNote key={word.id} word={word} full={!compact} />
      ))}
    </ul>
  );
}

function WordNote({ word, full }: { word: Word; full: boolean }) {
  const saved = useApp((state) => state.bookmarks.has(word.id));
  return (
    <li>
      <div className="word-note">
        <button type="button" className="word-note-main" aria-label={`Open ${word.hanzi}`} onClick={() => openOverlay({ type: 'word', id: word.id })}>
          <Hanzi className="word-note-hanzi">{word.hanzi}</Hanzi>
          <span>
            <Pinyin parts={wordParts(word.pinyin)} />
            <span className="word-note-meaning">{full ? word.meanings.join('; ') : conciseGloss(word.meanings)}</span>
          </span>
        </button>
        <button type="button" className="icon-button" aria-pressed={saved} aria-label={saved ? `Remove ${word.hanzi} from saved words` : `Save ${word.hanzi}`} onClick={() => toggleBookmark(word.id)}>
          <Icon name="bookmark" size={20} filled={saved} />
        </button>
      </div>
      <WordOrigin word={word} />
    </li>
  );
}

function optionText(option: Option | undefined): string {
  if (!option) return '';
  return option.tokens ? plainText(option.tokens) : (option.text ?? option.pinyin ?? '');
}

function answerText(question: Question, response: Response | undefined): string {
  if (response === undefined) return 'No answer';
  if (question.kind === 'verify' || question.kind === 'judge') return response === 1 ? 'True' : 'False';
  if (Array.isArray(response)) return `${joinTiles(question, response)}${question.end ?? ''}`;
  if (isDrawn(question)) return response === NOT_WRITTEN ? 'Not written' : isCorrect(question, response) ? 'Written from memory' : 'Too many strokes missed';
  return `${LETTERS[response] ?? ''} ${optionText(question.options?.[response])}`;
}

function rightText(question: Question): string {
  if (question.kind === 'verify' || question.kind === 'judge') return question.answer === 1 ? 'True' : 'False';
  if (question.kind === 'order') return (question.accepted ?? []).map((text) => `${text}${question.end ?? ''}`).slice(0, 2).join(' / ');
  if (isDrawn(question)) return question.char ?? '';
  return `${LETTERS[question.answer] ?? ''} ${optionText(question.options?.[question.answer])}`;
}

export function ReviewCard({ question, response, number }: { question: Question; response: Response | undefined; number: number }) {
  const correct = isCorrect(question, response);
  return (
    <article className="review-card" data-correct={correct}>
      <header>
        <span className="row-number">{String(number).padStart(2, '0')}</span>
        <span>{SECTION_LABEL[question.section].english}</span>
        <span className={`review-mark ${correct ? 'verdict-correct' : 'verdict-wrong'}`}>
          <Icon name={correct ? 'check' : 'close'} size={18} />
          {correct ? 'Correct' : 'Missed'}
        </span>
      </header>
      {question.claim ? <p className="claim">{question.claim}</p> : null}
      {question.audio ? <ReplayButtons lines={question.audio} /> : null}
      <Explanation question={question} />
      <dl className="answers">
        {!correct ? (
          <div>
            <dt>Your answer</dt>
            <dd className="verdict-wrong">{answerText(question, response)}</dd>
          </div>
        ) : null}
        <div>
          <dt>{correct ? 'Your answer' : 'Right answer'}</dt>
          <dd className="verdict-correct">{rightText(question)}</dd>
        </div>
      </dl>
      {question.why && (question.kind === 'dialogue' || question.kind === 'passage') ? <p className="why">{question.why}</p> : null}
      <WordNotes ids={question.wordIds} />
    </article>
  );
}

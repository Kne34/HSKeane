import { toneOf } from '../lib/pinyin';
import { useApp } from '../state/store';
import type { HskLevel } from '../types';

export function Hanzi({ children, className = '' }: { children: string; className?: string }) {
  return (
    <span lang="zh-CN" className={`hanzi ${className}`}>
      {children}
    </span>
  );
}

export function Pinyin({ parts, className = '', plain = false }: { parts: readonly string[]; className?: string; plain?: boolean }) {
  const colored = useApp((state) => state.settings.toneColors) && !plain;
  return (
    <span lang="zh-Latn-pinyin" className={`pinyin ${className}`}>
      {parts.map((part, index) => (
        <span key={index} className={colored ? `tone-${toneOf(part)}` : undefined}>
          {part}
        </span>
      ))}
    </span>
  );
}

export const wordParts = (pinyin: string): string[] =>
  pinyin.split(' ').map((syllable, index, all) => (index < all.length - 1 ? `${syllable} ` : syllable));

const NUMERALS: Record<HskLevel, string> = { 1: '一', 2: '二', 3: '三', 4: '四', 5: '五' };

export function LevelSeal({ level, size = 'small' }: { level: HskLevel; size?: 'small' | 'large' }) {
  return (
    <span className={`seal seal-${size}`} role="img" aria-label={`HSK ${level}`}>
      <span lang="zh-CN" className="hanzi" aria-hidden="true">
        {NUMERALS[level]}
      </span>
    </span>
  );
}

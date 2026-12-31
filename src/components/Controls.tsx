import type { ReactNode } from 'react';
import { HSK_LEVELS, type HskLevel } from '../types';
import { Icon } from './Icon';
import { LevelSeal } from './Text';

export function LevelPicker({ value, onChange }: { value: HskLevel; onChange: (level: HskLevel) => void }) {
  return (
    <div className="level-picker" role="group" aria-label="HSK level">
      {HSK_LEVELS.map((level) => (
        <button key={level} type="button" className="level-option" aria-pressed={level === value} aria-label={`HSK level ${level}`} onClick={() => onChange(level)}>
          <LevelSeal level={level} />
          <span>HSK {level}</span>
        </button>
      ))}
    </div>
  );
}

export function Meter({ value, total, label }: { value: number; total: number; label: string }) {
  const share = total > 0 ? Math.min(1, value / total) : 0;
  return (
    <div className="meter" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={total} aria-valuenow={Math.min(value, total)}>
      <span style={{ transform: `scaleX(${share})` }} />
    </div>
  );
}

export function PageBar({ title, onClose, icon = 'back', children }: { title?: string; onClose: () => void; icon?: 'back' | 'close'; children?: ReactNode }) {
  return (
    <header className="page-bar">
      <button type="button" className="icon-button" aria-label={icon === 'back' ? 'Back' : 'Close'} onClick={onClose}>
        <Icon name={icon} />
      </button>
      <div className="page-bar-middle">{title ? <h1>{title}</h1> : children}</div>
      <div className="page-bar-end">{title ? children : null}</div>
    </header>
  );
}

export function Toggle({ label, detail, checked, onChange }: { label: string; detail?: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="setting">
      <span className="setting-text">
        <span>{label}</span>
        {detail ? <small>{detail}</small> : null}
      </span>
      <input type="checkbox" role="switch" className="switch" checked={checked} onChange={(event) => onChange(event.target.checked)} />
    </label>
  );
}

export function Choice<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="setting setting-stacked">
      <span className="setting-text">{label}</span>
      <div className="segmented" role="group" aria-label={label}>
        {options.map((option) => (
          <button key={option.value} type="button" aria-pressed={option.value === value} onClick={() => onChange(option.value)}>
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

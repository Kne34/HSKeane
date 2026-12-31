import { useSyncExternalStore } from 'react';
import { NORMAL_RATE, SLOW_RATE, speech, type VoiceStatus } from '../lib/speech';
import { Icon } from './Icon';

export const useVoiceStatus = (): VoiceStatus => useSyncExternalStore(speech.subscribe, speech.getStatus);

export function AudioButtons({ text, label, compact = false }: { text: string; label: string; compact?: boolean }) {
  const status = useVoiceStatus();
  if (status === 'missing') return null;
  return (
    <div className={`audio ${compact ? 'audio-compact' : ''}`}>
      <button type="button" className="audio-button" aria-label={`Play ${label} at normal speed`} onClick={() => speech.speak(text, NORMAL_RATE)}>
        <Icon name="speaker" size={compact ? 18 : 20} />
        <span>Normal</span>
        <span className="audio-rate">1.0x</span>
      </button>
      <button type="button" className="audio-button" aria-label={`Play ${label} slowly`} onClick={() => speech.speak(text, SLOW_RATE)}>
        <Icon name="speaker" size={compact ? 18 : 20} />
        <span>Slow</span>
        <span className="audio-rate">0.65x</span>
      </button>
    </div>
  );
}

export function VoiceNotice() {
  const status = useVoiceStatus();
  if (status === 'ready' || status === 'checking') return null;
  const message =
    status === 'missing'
      ? 'This device has no Mandarin voice, so audio is off and listening questions use reading instead.'
      : 'The Mandarin voice on this device needs a connection. Download the offline voice to use audio anywhere.';
  return (
    <div className="notice" role="status">
      <p>{message}</p>
      {speech.canInstall ? (
        <button type="button" className="button button-quiet" onClick={() => void speech.openInstall()}>
          Install Mandarin voice
        </button>
      ) : null}
      <button type="button" className="button button-quiet" onClick={() => void speech.prepare()}>
        Check again
      </button>
    </div>
  );
}

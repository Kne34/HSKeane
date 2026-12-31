import { Capacitor } from '@capacitor/core';
import { TextToSpeech } from '@capacitor-community/text-to-speech';
import { isMainlandMandarin } from './voices';
import { FIRST_PITCH, SECOND_PITCH, TURN_PAUSE, WebSpeaker, type Utterance } from './webSpeaker';

export type VoiceStatus = 'checking' | 'ready' | 'online' | 'missing';

export const NORMAL_RATE = 1;
export const SLOW_RATE = 0.65;

const LANGUAGE = 'zh-CN';
const PROBE_ATTEMPTS = 10;
const PROBE_DELAY = 400;

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

class Speech {
  private status: VoiceStatus = 'checking';
  private readonly listeners = new Set<() => void>();
  private nativeVoice: number | undefined;
  private nativeSecond: number | undefined;
  private turns = 0;
  private web: WebSpeaker | null = null;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  readonly getStatus = (): VoiceStatus => this.status;

  get available(): boolean {
    return this.status === 'ready' || this.status === 'online';
  }

  async prepare(): Promise<void> {
    this.setStatus('checking');
    this.setStatus(Capacitor.isNativePlatform() ? await this.probeNative() : await this.probeWeb());
  }

  speak(text: string, rate: number = NORMAL_RATE): void {
    this.turns += 1;
    if (!Capacitor.isNativePlatform()) {
      this.web?.speak(text, rate);
      return;
    }
    const options = { text, lang: LANGUAGE, rate, pitch: 1, volume: 1 };
    TextToSpeech.speak(this.nativeVoice === undefined ? options : { ...options, voice: this.nativeVoice }).catch(() => {
      this.setStatus('missing');
    });
  }

  speakTurns(lines: readonly Utterance[], rate: number, onTurn: (index: number | null) => void): void {
    if (Capacitor.isNativePlatform()) void this.speakNativeTurns(lines, rate, onTurn);
    else if (this.web) this.web.speakTurns(lines, rate, onTurn);
    else onTurn(null);
  }

  stop(): void {
    this.turns += 1;
    if (Capacitor.isNativePlatform()) TextToSpeech.stop().catch(() => undefined);
    else this.web?.stop();
  }

  get canInstall(): boolean {
    return Capacitor.getPlatform() === 'android';
  }

  async openInstall(): Promise<void> {
    await TextToSpeech.openInstall().catch(() => undefined);
  }

  private async speakNativeTurns(lines: readonly Utterance[], rate: number, onTurn: (index: number | null) => void): Promise<void> {
    this.turns += 1;
    const turn = this.turns;
    const conversation = lines.some((line) => line.voicing === 'second');
    for (const [index, line] of lines.entries()) {
      if (index > 0) await wait(TURN_PAUSE);
      if (turn !== this.turns) return;
      onTurn(index);
      const other = line.voicing === 'second';
      const voice = other ? (this.nativeSecond ?? this.nativeVoice) : this.nativeVoice;
      const pitch = !conversation || this.nativeSecond !== undefined ? 1 : other ? SECOND_PITCH : FIRST_PITCH;
      const options = { text: line.text, lang: LANGUAGE, rate, pitch, volume: 1 };
      try {
        await TextToSpeech.speak(voice === undefined ? options : { ...options, voice });
      } catch {
        if (turn === this.turns) this.setStatus('missing');
        break;
      }
    }
    if (turn === this.turns) onTurn(null);
  }

  private setStatus(status: VoiceStatus): void {
    if (status === this.status) return;
    this.status = status;
    this.listeners.forEach((listener) => listener());
  }

  private async probeNative(): Promise<VoiceStatus> {
    for (let attempt = 0; attempt < PROBE_ATTEMPTS; attempt += 1) {
      try {
        const { supported } = await TextToSpeech.isLanguageSupported({ lang: LANGUAGE });
        if (supported) {
          const { voices } = await TextToSpeech.getSupportedVoices();
          const local = voices.findIndex((voice) => isMainlandMandarin(voice.lang) && voice.localService);
          this.nativeVoice = local >= 0 ? local : undefined;
          const second = voices.findIndex((voice, index) => index !== local && isMainlandMandarin(voice.lang) && voice.localService && voice.voiceURI !== voices[local]?.voiceURI);
          this.nativeSecond = local >= 0 && second >= 0 ? second : undefined;
          const known = voices.some((voice) => isMainlandMandarin(voice.lang));
          return local >= 0 || !known ? 'ready' : 'online';
        }
      } catch {
        this.nativeVoice = undefined;
      }
      await wait(PROBE_DELAY);
    }
    return 'missing';
  }

  private async probeWeb(): Promise<VoiceStatus> {
    if (typeof speechSynthesis === 'undefined') return 'missing';
    this.web ??= new WebSpeaker(speechSynthesis, (status) => this.setStatus(status));
    return this.web.probe();
  }
}

export const speech = new Speech();

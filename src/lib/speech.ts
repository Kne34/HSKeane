import { Capacitor } from '@capacitor/core';
import { TextToSpeech } from '@capacitor-community/text-to-speech';

export type VoiceStatus = 'checking' | 'ready' | 'online' | 'missing';

export const NORMAL_RATE = 1;
export const SLOW_RATE = 0.65;

const LANGUAGE = 'zh-CN';
const PROBE_ATTEMPTS = 10;
const PROBE_DELAY = 400;

const isMainland = (lang: string): boolean => /^(zh|cmn)([-_](Hans|CN|Hans[-_]CN))?$/i.test(lang.replace(/-u-.*$/, ''));
const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

class Speech {
  private status: VoiceStatus = 'checking';
  private readonly listeners = new Set<() => void>();
  private nativeVoice: number | undefined;
  private webVoice: SpeechSynthesisVoice | null = null;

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
    if (Capacitor.isNativePlatform()) {
      const options = { text, lang: LANGUAGE, rate, pitch: 1, volume: 1 };
      TextToSpeech.speak(this.nativeVoice === undefined ? options : { ...options, voice: this.nativeVoice }).catch(() => {
        this.setStatus('missing');
      });
      return;
    }
    if (typeof speechSynthesis === 'undefined') return;
    speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = LANGUAGE;
    utterance.rate = rate;
    if (this.webVoice) utterance.voice = this.webVoice;
    speechSynthesis.speak(utterance);
  }

  stop(): void {
    if (Capacitor.isNativePlatform()) {
      TextToSpeech.stop().catch(() => undefined);
    } else if (typeof speechSynthesis !== 'undefined') {
      speechSynthesis.cancel();
    }
  }

  get canInstall(): boolean {
    return Capacitor.getPlatform() === 'android';
  }

  async openInstall(): Promise<void> {
    await TextToSpeech.openInstall().catch(() => undefined);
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
          const local = voices.findIndex((voice) => isMainland(voice.lang) && voice.localService);
          this.nativeVoice = local >= 0 ? local : undefined;
          const known = voices.some((voice) => isMainland(voice.lang));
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
    for (let attempt = 0; attempt < PROBE_ATTEMPTS; attempt += 1) {
      const voices = speechSynthesis.getVoices().filter((voice) => isMainland(voice.lang));
      const local = voices.find((voice) => voice.localService);
      this.webVoice = local ?? voices[0] ?? null;
      if (local) return 'ready';
      if (voices.length > 0) return 'online';
      await wait(PROBE_DELAY);
    }
    return 'missing';
  }
}

export const speech = new Speech();

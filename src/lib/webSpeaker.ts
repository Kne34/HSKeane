import { pickMandarinVoice, pickSecondVoice } from './voices';

export type WebVoiceStatus = 'ready' | 'online' | 'missing';

export type Voicing = 'first' | 'second';

export interface Utterance {
  text: string;
  voicing: Voicing;
}

export const RESTART_DELAY = 150;
export const TURN_PAUSE = 500;
export const SECOND_PITCH = 0.82;
export const FIRST_PITCH = 1.08;

const LANGUAGE = 'zh-CN';
const PROBE_ATTEMPTS = 10;
const PROBE_DELAY = 400;
const PRIMER_LIFETIME = 800;
const TURN_CHECK = 250;
const SLOWEST_CHARACTER = 420;

const isAppleMobile = (): boolean =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

export class WebSpeaker {
  private readonly synth: SpeechSynthesis;
  private readonly onStatus: (status: WebVoiceStatus) => void;
  private voice: SpeechSynthesisVoice | null = null;
  private second: SpeechSynthesisVoice | null = null;
  private turns = 0;
  private current: SpeechSynthesisUtterance | null = null;
  private primer: { utterance: SpeechSynthesisUtterance; startedAt: number } | null = null;
  private primed = false;
  private quietUntil = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private watcher: ReturnType<typeof setInterval> | undefined;
  private attached = false;

  constructor(synth: SpeechSynthesis, onStatus: (status: WebVoiceStatus) => void) {
    this.synth = synth;
    this.onStatus = onStatus;
  }

  async probe(): Promise<WebVoiceStatus> {
    this.attach();
    for (let attempt = 0; attempt < PROBE_ATTEMPTS; attempt += 1) {
      const status = this.refreshVoice();
      if (status) return status;
      await new Promise((resolve) => setTimeout(resolve, PROBE_DELAY));
    }
    return this.synth.getVoices().length === 0 && isAppleMobile() ? 'ready' : 'missing';
  }

  speak(text: string, rate: number): void {
    clearTimeout(this.timer);
    this.refreshVoice();
    const utterance = this.compose(text, rate, this.voice);

    this.stop();
    const wait = this.quietUntil - Date.now();
    if (wait > 0) this.timer = setTimeout(() => this.play(utterance), wait);
    else this.play(utterance);
  }

  speakTurns(lines: readonly Utterance[], rate: number, onTurn: (index: number | null) => void): void {
    clearTimeout(this.timer);
    this.refreshVoice();
    const conversation = lines.some((line) => line.voicing === 'second');
    const utterances = lines.map((line) => {
      const other = line.voicing === 'second';
      const utterance = this.compose(line.text, rate, other ? (this.second ?? this.voice) : this.voice);
      if (conversation && !this.second) utterance.pitch = other ? SECOND_PITCH : FIRST_PITCH;
      return utterance;
    });

    this.stop();
    const turn = this.turns;
    const begin = (index: number): void => {
      if (turn !== this.turns) return;
      const utterance = utterances[index];
      if (!utterance) {
        onTurn(null);
        return;
      }
      onTurn(index);
      const finish = this.play(utterance, () => {
        if (turn !== this.turns) return;
        if (index + 1 === utterances.length) onTurn(null);
        else this.timer = setTimeout(() => begin(index + 1), TURN_PAUSE);
      });
      this.watch(turn, utterance, rate, finish);
    };
    const wait = this.quietUntil - Date.now();
    if (wait > 0) this.timer = setTimeout(() => begin(0), wait);
    else begin(0);
  }

  stop(): void {
    this.turns += 1;
    clearTimeout(this.timer);
    clearInterval(this.watcher);
    this.current = null;
    if (!this.busy || this.primerRunning) return;
    this.primer = null;
    this.synth.cancel();
    this.quietUntil = Date.now() + RESTART_DELAY;
  }

  readonly prime = (): void => {
    if (this.primed) return;
    this.primed = true;
    document.removeEventListener('click', this.prime);
    if (this.current && this.busy) return;
    const utterance = new SpeechSynthesisUtterance(' ');
    utterance.lang = LANGUAGE;
    utterance.volume = 0;
    const finish = (): void => {
      if (this.primer?.utterance === utterance) this.primer = null;
    };
    utterance.onend = finish;
    utterance.onerror = finish;
    this.primer = { utterance, startedAt: Date.now() };
    this.synth.speak(utterance);
  };

  private get busy(): boolean {
    return this.synth.speaking || this.synth.pending;
  }

  private get primerRunning(): boolean {
    return this.primer !== null && Date.now() - this.primer.startedAt < PRIMER_LIFETIME;
  }

  private compose(text: string, rate: number, voice: SpeechSynthesisVoice | null): SpeechSynthesisUtterance {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = voice?.lang.replace(/_/g, '-') ?? LANGUAGE;
    utterance.rate = rate;
    if (voice) utterance.voice = voice;
    return utterance;
  }

  private watch(turn: number, utterance: SpeechSynthesisUtterance, rate: number, finish: () => void): void {
    clearInterval(this.watcher);
    const longest = Date.now() + 2000 + ([...utterance.text].length * SLOWEST_CHARACTER) / rate;
    this.watcher = setInterval(() => {
      if (turn !== this.turns || this.current !== utterance) {
        clearInterval(this.watcher);
        return;
      }
      if (this.busy || Date.now() < longest) return;
      clearInterval(this.watcher);
      finish();
    }, TURN_CHECK);
  }

  private play(utterance: SpeechSynthesisUtterance, onDone?: () => void): () => void {
    let done = false;
    const finish = (): void => {
      if (done) return;
      done = true;
      if (this.current === utterance) this.current = null;
      onDone?.();
    };
    utterance.onend = finish;
    utterance.onerror = finish;
    this.current = utterance;
    if (this.synth.paused) this.synth.resume();
    this.synth.speak(utterance);
    return finish;
  }

  private refreshVoice(): WebVoiceStatus | null {
    this.voice = pickMandarinVoice(this.synth.getVoices()) ?? this.voice;
    this.second = pickSecondVoice(this.synth.getVoices(), this.voice);
    if (!this.voice) return null;
    return this.voice.localService ? 'ready' : 'online';
  }

  private attach(): void {
    if (this.attached) return;
    this.attached = true;
    const onVoices = (): void => {
      const status = this.refreshVoice();
      if (status) this.onStatus(status);
    };
    if (typeof this.synth.addEventListener === 'function') this.synth.addEventListener('voiceschanged', onVoices);
    else this.synth.onvoiceschanged = onVoices;
    document.addEventListener('click', this.prime);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') this.stop();
      else if (this.synth.paused) this.synth.resume();
    });
  }
}

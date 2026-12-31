import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isMainlandMandarin, pickMandarinVoice, pickSecondVoice, type VoiceLike } from '../src/lib/voices';
import { RESTART_DELAY, TURN_PAUSE, WebSpeaker, type Utterance, type WebVoiceStatus } from '../src/lib/webSpeaker';

describe('voice matching', () => {
  it('accepts every spelling of mainland Mandarin', () => {
    for (const lang of ['zh-CN', 'zh_CN', 'zh-Hans', 'zh-Hans-CN', 'zh_CN_#Hans', 'cmn-Hans-CN', 'zh', 'zh-CN-u-ca-gregory']) {
      expect(isMainlandMandarin(lang), lang).toBe(true);
    }
  });

  it('rejects other regions, dialects and languages', () => {
    for (const lang of ['zh-TW', 'zh-HK', 'zh_Hant', 'yue-HK', 'zh-CN-liaoning', 'ja-JP', 'en-US', '']) {
      expect(isMainlandMandarin(lang), lang).toBe(false);
    }
  });

  it('prefers natural local voices over novelty and online ones', () => {
    const voices: VoiceLike[] = [
      { lang: 'en-US', name: 'Samantha', localService: true },
      { lang: 'zh-CN', name: 'Eddy', voiceURI: 'com.apple.eloquence.zh-CN.Eddy', localService: true },
      { lang: 'zh-CN', name: 'Online', localService: false },
      { lang: 'zh_CN', name: '', voiceURI: 'com.apple.voice.compact.zh-CN.Tingting', localService: true },
    ];
    expect(pickMandarinVoice(voices)?.voiceURI).toContain('Tingting');
    expect(pickMandarinVoice(voices.slice(0, 2))?.name).toBe('Eddy');
    expect(pickMandarinVoice(voices.slice(0, 1))).toBeNull();
  });

  it('offers a second natural voice only when one exists on the device', () => {
    const first: VoiceLike = { lang: 'zh-CN', name: 'Tingting', voiceURI: 'tingting', localService: true };
    const second: VoiceLike = { lang: 'zh-CN', name: 'Lili', voiceURI: 'lili', localService: true };
    const online: VoiceLike = { lang: 'zh-CN', name: 'Cloud', voiceURI: 'cloud', localService: false };
    const novelty: VoiceLike = { lang: 'zh-CN', name: 'Grandpa', voiceURI: 'com.apple.eloquence.zh-CN.Grandpa', localService: true };
    expect(pickSecondVoice([first, second], first)?.name).toBe('Lili');
    expect(pickSecondVoice([first, online, novelty], first)).toBeNull();
    expect(pickSecondVoice([first], null)).toBeNull();
  });
});

class FakeUtterance {
  lang = '';
  rate = 1;
  pitch = 1;
  volume = 1;
  voice: unknown = null;
  onend: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(readonly text: string) {}
}

class FakeSafari {
  voices: VoiceLike[] = [];
  heard: string[] = [];
  utterances: FakeUtterance[] = [];
  queue: FakeUtterance[] = [];
  paused = false;
  unlocked = false;
  inGesture = false;
  cancelledAt = -Infinity;
  onvoiceschanged: (() => void) | null = null;

  get speaking(): boolean {
    return this.queue.length > 0;
  }

  get pending(): boolean {
    return this.queue.length > 1;
  }

  getVoices(): VoiceLike[] {
    return this.voices;
  }

  speak(utterance: FakeUtterance): void {
    if (this.inGesture) this.unlocked = true;
    if (!this.unlocked || Date.now() - this.cancelledAt < 100) return;
    this.utterances.push(utterance);
    if (utterance.text.trim()) this.heard.push(utterance.text);
    this.queue.push(utterance);
    setTimeout(() => {
      if (!this.queue.includes(utterance)) return;
      this.queue = this.queue.filter((item) => item !== utterance);
      utterance.onend?.();
    }, utterance.text.trim() ? 600 : 20);
  }

  cancel(): void {
    this.queue = [];
    this.cancelledAt = Date.now();
  }

  resume(): void {
    this.paused = false;
  }
}

describe('speech on iOS Safari', () => {
  let safari: FakeSafari;
  let page: EventTarget & { visibilityState?: string };
  let statuses: WebVoiceStatus[];
  let speaker: WebSpeaker;

  const tap = (action?: () => void): void => {
    safari.inGesture = true;
    action?.();
    page.dispatchEvent(new Event('click'));
    safari.inGesture = false;
  };

  beforeEach(() => {
    vi.useFakeTimers({ now: 10_000 });
    safari = new FakeSafari();
    page = new EventTarget();
    page.visibilityState = 'visible';
    statuses = [];
    vi.stubGlobal('document', page);
    vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', maxTouchPoints: 5 });
    vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance);
    speaker = new WebSpeaker(safari as unknown as SpeechSynthesis, (status) => statuses.push(status));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('speaks inside the tap, without waiting', () => {
    void speaker.probe();
    tap(() => speaker.speak('你好', 1));
    expect(safari.heard).toEqual(['你好']);
  });

  it('lets later automatic playback through after any first tap', () => {
    void speaker.probe();
    speaker.speak('太早', 1);
    expect(safari.heard).toEqual([]);
    vi.advanceTimersByTime(1000);
    tap();
    vi.advanceTimersByTime(1000);
    speaker.speak('水', 1);
    expect(safari.heard).toEqual(['水']);
  });

  it('does not lose the slow replay when it interrupts the normal one', () => {
    void speaker.probe();
    tap(() => speaker.speak('朋友', 1));
    vi.advanceTimersByTime(200);
    tap(() => speaker.speak('朋友', 0.65));
    expect(safari.heard).toEqual(['朋友']);
    vi.advanceTimersByTime(RESTART_DELAY);
    expect(safari.heard).toEqual(['朋友', '朋友']);
    expect(safari.utterances.at(-1)?.rate).toBe(0.65);
  });

  it('survives stopping one card and starting the next in the same moment', () => {
    void speaker.probe();
    tap(() => speaker.speak('一', 1));
    vi.advanceTimersByTime(100);
    speaker.stop();
    speaker.speak('二', 1);
    vi.advanceTimersByTime(RESTART_DELAY);
    expect(safari.heard).toEqual(['一', '二']);
  });

  it('plays only the last word after quick repeated taps', () => {
    void speaker.probe();
    tap(() => speaker.speak('一', 1));
    vi.advanceTimersByTime(50);
    for (const word of ['二', '三', '四']) tap(() => speaker.speak(word, 1));
    vi.advanceTimersByTime(RESTART_DELAY);
    expect(safari.heard).toEqual(['一', '四']);
  });

  it('never cancels an idle queue', () => {
    const cancel = vi.spyOn(safari, 'cancel');
    void speaker.probe();
    speaker.stop();
    tap(() => speaker.speak('山', 1));
    expect(cancel).not.toHaveBeenCalled();
  });

  it('picks up voices that arrive late', async () => {
    const probe = speaker.probe();
    await vi.advanceTimersByTimeAsync(500);
    safari.voices = [{ lang: 'zh_CN', name: 'Tingting', localService: true }];
    safari.onvoiceschanged?.();
    expect(statuses).toEqual(['ready']);
    await vi.advanceTimersByTimeAsync(500);
    expect(await probe).toBe('ready');
    tap(() => speaker.speak('月亮', 1));
    expect(safari.utterances.at(-1)).toMatchObject({ lang: 'zh-CN', voice: safari.voices[0] });
  });

  it('trusts the system voice when iOS reports an empty list', async () => {
    const probe = speaker.probe();
    await vi.advanceTimersByTimeAsync(5000);
    expect(await probe).toBe('ready');
  });

  it('reports a missing voice when other voices exist but none is Mandarin', async () => {
    safari.voices = [{ lang: 'en-US', name: 'Samantha', localService: true }];
    const probe = speaker.probe();
    await vi.advanceTimersByTimeAsync(5000);
    expect(await probe).toBe('missing');
  });

  const dialogue: Utterance[] = [
    { text: '你去哪儿？', voicing: 'first' },
    { text: '我去学校。', voicing: 'second' },
    { text: '他去哪儿？', voicing: 'first' },
  ];

  it('plays a dialogue in order with a pause between speakers', () => {
    void speaker.probe();
    const turns: (number | null)[] = [];
    tap(() => speaker.speakTurns(dialogue, 1, (turn) => turns.push(turn)));
    expect(safari.heard).toEqual(['你去哪儿？']);
    vi.advanceTimersByTime(600 + TURN_PAUSE - 20);
    expect(safari.heard).toHaveLength(1);
    vi.advanceTimersByTime(40);
    expect(safari.heard).toHaveLength(2);
    vi.advanceTimersByTime(3000);
    expect(safari.heard).toEqual(dialogue.map((line) => line.text));
    expect(turns).toEqual([0, 1, 2, null]);
  });

  it('changes the pitch between speakers when there is one voice, and the voice when there are two', () => {
    safari.voices = [{ lang: 'zh-CN', name: 'Tingting', voiceURI: 'tingting', localService: true }];
    void speaker.probe();
    tap(() => speaker.speakTurns(dialogue, 1, () => undefined));
    vi.advanceTimersByTime(5000);
    const [a, b] = safari.utterances.filter((item) => item.text.trim());
    expect((a?.pitch ?? 0) - (b?.pitch ?? 0)).toBeGreaterThan(0.15);

    safari.utterances = [];
    safari.voices.push({ lang: 'zh-CN', name: 'Lili', voiceURI: 'lili', localService: true });
    tap(() => speaker.speakTurns(dialogue, 1, () => undefined));
    vi.advanceTimersByTime(5000);
    expect(safari.utterances.map((item) => (item.voice as VoiceLike).name)).toEqual(['Tingting', 'Lili', 'Tingting']);
    expect(safari.utterances.every((item) => item.pitch === 1)).toBe(true);
  });

  it('stops the rest of a dialogue when it is interrupted', () => {
    void speaker.probe();
    tap(() => speaker.speakTurns(dialogue, 1, () => undefined));
    vi.advanceTimersByTime(700);
    speaker.stop();
    vi.advanceTimersByTime(5000);
    expect(safari.heard).toEqual(['你去哪儿？']);
  });

  it('moves on when the browser never reports the end of a line', () => {
    void speaker.probe();
    const speak = safari.speak.bind(safari);
    safari.speak = (utterance) => {
      utterance.onend = null;
      speak(utterance);
    };
    const turns: (number | null)[] = [];
    tap(() => speaker.speakTurns(dialogue.slice(0, 2), 1, (turn) => turns.push(turn)));
    vi.advanceTimersByTime(30_000);
    expect(turns.at(-1)).toBeNull();
  });
});

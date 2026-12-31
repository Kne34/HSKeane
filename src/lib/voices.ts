const NOVELTY = /eloquence|\b(eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley)\b/i;

export interface VoiceLike {
  lang: string;
  name?: string;
  voiceURI?: string;
  localService?: boolean;
}

export function isMainlandMandarin(lang: string): boolean {
  const tag = lang
    .toLowerCase()
    .replace(/[_#]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/-u-.*$/, '');
  return /^(zh|cmn)(-(hans|cn|hans-cn|cn-hans))?$/.test(tag);
}

function quality(voice: VoiceLike): number {
  const label = `${voice.name ?? ''} ${voice.voiceURI ?? ''}`;
  let points = voice.localService ? 100 : 0;
  if (/premium/i.test(label)) points += 40;
  else if (/enhanced/i.test(label)) points += 30;
  if (/ting-?ting/i.test(label)) points += 10;
  if (NOVELTY.test(label)) points -= 50;
  return points;
}

export function pickMandarinVoice<T extends VoiceLike>(voices: readonly T[]): T | null {
  const candidates = voices.filter((voice) => isMainlandMandarin(voice.lang));
  return candidates.reduce<T | null>((best, voice) => (best === null || quality(voice) > quality(best) ? voice : best), null);
}

export function pickSecondVoice<T extends VoiceLike>(voices: readonly T[], first: T | null): T | null {
  if (!first) return null;
  const others = voices.filter((voice) => voice.voiceURI !== first.voiceURI && voice.name !== first.name && (voice.localService === true || first.localService !== true));
  const second = pickMandarinVoice(others);
  return second && !NOVELTY.test(`${second.name ?? ''} ${second.voiceURI ?? ''}`) ? second : null;
}

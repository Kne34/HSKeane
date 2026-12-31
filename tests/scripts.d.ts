declare module '*/lib/etymology.mjs' {
  import type { CharacterOrigin } from '../src/types';

  interface SourceCharacter {
    character: string;
    definition?: string;
    pinyin?: string[];
    decomposition?: string;
    radical?: string;
    etymology?: { type: string; hint?: string; semantic?: string; phonetic?: string };
  }

  export function cleanHint(text: string): string;
  export function shortDefinition(definition: string | undefined): string | null;
  export function describeCharacter(entry: SourceCharacter, characters: Map<string, SourceCharacter>): CharacterOrigin;
}

declare module '*/lib/radicals.mjs' {
  export function componentMeaning(component: string, decomposition: string): string | null;
  export function directParts(decomposition: string): string[];
  export function layoutLabel(decomposition: string): string;
}

declare module '*/lib/tiles.mjs' {
  export function splitTiles(tokens: string[], lexicon: Map<string, { parts: string[] }>): { sizes: number[]; alternates: number[][] } | null;
}

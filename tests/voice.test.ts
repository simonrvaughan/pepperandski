import { describe, expect, it } from 'vitest';
import { examplePhrase, textLang } from '../src/services/voice';
import { phraseText } from '../src/services/navigation';

describe('voice styles', () => {
  it('French-accent English writes English text', () => {
    expect(textLang('en-FR')).toBe('en-GB');
    expect(textLang('fr-FR')).toBe('fr-FR');
  });
  it('example uses real names marked for French pronunciation', () => {
    const p = examplePhrase('en-FR');
    expect(phraseText(p)).toMatch(/^In 150 metres, take the Bruyères 1 chairlift up/);
    expect(p.parts.filter((x) => x.name).map((x) => x.text)).toEqual(['Bruyères 1', 'Montagnette', 'Mont de la Chambre']);
  });
});

import { voiceScore } from '../src/services/voice';
describe('voice ranking', () => {
  const v = (name: string, lang: string) => ({ name, lang, localService: true });
  it('prefers natural voices over robotic novelty voices', () => {
    expect(voiceScore(v('Thomas', 'fr-FR'), 'fr-FR')).toBeGreaterThan(voiceScore(v('Eddy (French (France))', 'fr-FR'), 'fr-FR'));
    expect(voiceScore(v('Audrey (Premium)', 'fr-FR'), 'fr-FR')).toBeGreaterThan(voiceScore(v('Thomas', 'fr-FR'), 'fr-FR'));
    expect(voiceScore(v('Amélie', 'fr-CA'), 'fr-FR')).toBeLessThan(voiceScore(v('Thomas', 'fr-FR'), 'fr-FR'));
    expect(voiceScore(v('Daniel', 'en-GB'), 'fr-FR')).toBe(-1000);
  });
});

describe('default voice', () => {
  it('prefers Moira for English', () => {
    const v = (name: string, lang: string) => ({ name, lang, localService: true });
    expect(voiceScore(v('Moira', 'en-IE'), 'en-GB')).toBeGreaterThan(voiceScore(v('Daniel', 'en-GB'), 'en-GB'));
  });
});
